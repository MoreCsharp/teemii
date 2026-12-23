/**
 * 本地库扫描服务（直读式）
 *
 * 与旧导入流程的区别：
 *  - 不解压、不复制。扫描只在数据库里登记"哪个压缩包里的哪个条目是第几页"，
 *    磁盘上永远只有用户目录里的那一份原始文件。
 *  - 增量：archiveState 记录 size + mtimeMs，没变化就跳过，不重复解析。
 *  - 文件消失只隐藏不删记录（用户要求：数据保留）。
 *
 * 扫描粒度：
 *  - 归档所在的目录名 = 系列名（<root>/<系列>/xxx.cbz 这种常见结构）
 *  - 平铺结构（<root>/xxx.cbz）则从文件名解析系列名
 *  - 章/卷号优先取 ComicInfo.xml，其次从文件名解析
 *  - 纯图片目录（<root>/<系列>/<第01话>/*.jpg）也当作一话直读
 */
const fs = require('fs').promises
const fsSync = require('fs')
const path = require('path')
const { Op } = require('sequelize')
const { orm } = require('../loaders/sequelize')
const ar = require('../libra/archive')
const { logger } = require('../loaders/logger')
const FileInfoExtractor = require('./fileInfoExtractorService')
const { configManager } = require('../loaders/configManager')
const sharp = require('sharp')
const { v4: uuidv4 } = require('uuid')

const extractor = new FileInfoExtractor()

/** 当前是否正在扫描（内存态，供状态接口展示） */
let running = null

function isRunning () {
  return running
}

/** 生成 slug，保留中日韩字符 */
function slugify (str) {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5\u3040-\u30ff-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'untitled'
}

/** 把 "A, B；C" 这类文本拆成去重字符串数组 */
function splitList (value) {
  if (!value) return []
  const parts = Array.isArray(value) ? value : String(value).split(/[,;，；]/)
  const seen = new Set()
  const out = []
  for (const p of parts) {
    const s = String(p || '').trim()
    if (!s) continue
    const key = s.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
  }
  return out
}

/**
 * 解析 ComicInfo.xml（数字漫画标准元数据，纯本地、不联网）
 * 结构扁平，用简单正则足够，不引入 XML 依赖。
 * @param {string|null} xml
 */
function parseComicInfo (xml) {
  if (!xml) return null
  const pick = (tag) => {
    const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'))
    return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : null
  }
  const info = {
    series: pick('Series'),
    title: pick('Title'),
    volume: pick('Volume'),
    number: pick('Number'),
    writer: pick('Writer'),
    summary: pick('Summary'),
    year: pick('Year'),
    languageIso: pick('LanguageISO'),
    publisher: pick('Publisher'),
    genre: pick('Genre'),
    tags: pick('Tags')
  }
  const hasAny = Object.values(info).some(v => v)
  return hasAny ? info : null
}

// ---------------------------------------------------------------- 根目录管理

async function listRoots () {
  return await orm.sourceRoot.findAll({ order: [['createdAt', 'ASC']] })
}

async function addRoot (rootPath) {
  if (!rootPath) throw new Error('路径不能为空')
  const abs = path.resolve(rootPath)

  const st = await fs.stat(abs).catch(() => null)
  if (!st) throw new Error(`目录不存在: ${abs}`)
  if (!st.isDirectory()) throw new Error(`不是目录: ${abs}`)

  const [row, created] = await orm.sourceRoot.findOrCreate({
    where: { path: abs },
    defaults: { path: abs, enabled: true, autoScan: true, createdAt: new Date(), updatedAt: new Date() }
  })
  if (!created) {
    await row.update({ enabled: true, updatedAt: new Date() })
  }
  logger.info(`本地库: ${created ? '新增' : '已存在并重新启用'}扫描目录 ${abs}`)
  return row
}

async function setRoot (id, patch) {
  const row = await orm.sourceRoot.findByPk(id)
  if (!row) throw new Error('扫描目录不存在')
  const allowed = {}
  for (const k of ['enabled', 'autoScan']) {
    if (patch[k] !== undefined) allowed[k] = !!patch[k]
  }
  await row.update({ ...allowed, updatedAt: new Date() })
  return row
}

async function removeRoot (id, { purge = false } = {}) {
  const row = await orm.sourceRoot.findByPk(id)
  if (!row) throw new Error('扫描目录不存在')

  const states = await orm.archiveState.findAll({ where: { rootPath: row.path } })
  const statePaths = states.map(s => s.path).filter(Boolean)

  if (purge) {
    // 彻底清除该目录下的归档登记、页记录，并清理由此产生的孤儿章节/漫画
    if (statePaths.length) {
      const pages = await orm.file.findAll({
        attributes: ['chapterId', 'mangaId'],
        where: { archivePath: statePaths },
        raw: true
      })
      const chapterIds = [...new Set(pages.map(p => p.chapterId).filter(Boolean))]
      const mangaIds = [...new Set(pages.map(p => p.mangaId).filter(Boolean))]

      // 只删属于被移除目录的页，避免同一部漫画分散在多个目录时误删其它目录的章节
      await orm.file.destroy({ where: { archivePath: statePaths } })

      for (const chapterId of chapterIds) {
        /* eslint-disable no-await-in-loop */
        const left = await orm.file.count({ where: { chapterId } })
        if (left === 0) {
          await orm.chapter.destroy({ where: { id: chapterId } })
          await removeFileQuietly(path.join(configManager.get('storagePath') || '', 'chapter-covers', `${chapterId}.webp`))
        }
        /* eslint-enable no-await-in-loop */
      }

      for (const mangaId of mangaIds) {
        /* eslint-disable no-await-in-loop */
        const leftChapters = await orm.chapter.count({ where: { mangaId } })
        if (leftChapters === 0) {
          await orm.manga.destroy({ where: { id: mangaId } })
          for (const dir of ['covers', 'posters', 'banners']) {
            await removeFileQuietly(path.join(configManager.get('storagePath') || '', dir, `${mangaId}.webp`))
          }
        } else {
          await refreshChapterCount(mangaId)
        }
        /* eslint-enable no-await-in-loop */
      }
    }

    await orm.archiveState.destroy({ where: { rootPath: row.path } })
    await row.destroy()
    logger.info(`本地库: 已移除扫描目录并清理索引 ${row.path}`)
    return true
  }

  // 仅移除目录：保留阅读进度等数据，但立刻从书架/首页隐藏
  if (statePaths.length) {
    await orm.archiveState.update(
      { status: 'missing', note: '扫描目录已移除', scannedAt: new Date() },
      { where: { rootPath: row.path } }
    )
    await orm.file.update({ isMissing: true }, { where: { archivePath: statePaths } })
    for (const state of states) {
      /* eslint-disable no-await-in-loop */
      await syncChaptersForArchive(state, { missing: true })
      /* eslint-enable no-await-in-loop */
    }
  }
  await row.destroy()
  logger.info(`本地库: 已移除扫描目录（保留数据） ${row.path}`)
  return true
}

/** 静默删除缓存图，失败忽略 */
async function removeFileQuietly (filePath) {
  if (!filePath) return
  try {
    await fs.rm(filePath, { force: true })
  } catch (e) {
    logger.warn(`本地库: 清理缓存图失败 ${filePath}: ${e.message}`)
  }
}

/** 自然序比较（数字按数值大小） */
function naturalCompare (a, b) {
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

/**
 * 浏览服务器上的目录（供前端选择扫描目录）。
 * @param {string} dirPath 默认 '/'
 * @returns {Promise<{current: string, parent: string|null, directories: Array<{name: string, path: string}>}>}
 */
async function browseDirectories (dirPath) {
  const abs = path.resolve(dirPath || '/')

  let st
  try {
    st = await fs.stat(abs)
  } catch (e) {
    throw new Error(`目录不存在: ${abs}`)
  }
  if (!st.isDirectory()) throw new Error(`不是目录: ${abs}`)

  let entries
  try {
    entries = await fs.readdir(abs, { withFileTypes: true })
  } catch (e) {
    throw new Error(`无法读取目录: ${abs} (${e.code || e.message})`)
  }

  const directories = []
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    let isDir = entry.isDirectory()
    if (!isDir && entry.isSymbolicLink()) {
      /* eslint-disable no-await-in-loop */
      const lst = await fs.stat(path.join(abs, entry.name)).catch(() => null)
      /* eslint-enable no-await-in-loop */
      isDir = !!(lst && lst.isDirectory())
    }
    if (!isDir) continue
    const child = path.join(abs, entry.name)
    try {
      await fs.access(child, fsSync.constants.R_OK | fsSync.constants.X_OK)
    } catch (e) {
      continue // 权限不足，跳过
    }
    directories.push({ name: entry.name, path: child })
  }

  directories.sort((a, b) => naturalCompare(a.name, b.name))

  const parent = abs === path.dirname(abs) ? null : path.dirname(abs)
  return { current: abs, parent, directories }
}

// ------------------------------------------------------------------ 目录遍历

/**
 * 递归收集目录下所有归档文件与纯图片目录。
 *
 * 判定规则（核心：别把含子归档的父目录错当图片目录）：
 *  - 只有“直接包含图片文件”的目录才是候选；
 *  - 判定前先把子目录递归完。若子目录已经产出了归档 / 一话，说明当前目录只是系列容器
 *    （例如 <系列>/<第01话>/*.jpg + <系列>/01.cbz），当前目录不能再被当成一话；
 *  - 叶子目录直接含图片、子树里没有任何归档或图片子目录时，才记为一话，并不再向下递归。
 *
 * 图片目录的 size / mtimeMs 用于增量检测：
 *  - size = 目录内图片总字节数 + 图片张数（增删图片即使总字节不变也能被检出）
 *  - mtimeMs = 图片里最新的 mtime
 *
 * @param {string} rootPath
 * @returns {Promise<Array<{path: string, size: number, mtimeMs: number, kind: 'archive'|'folder'}>>}
 */
async function walkArchives (rootPath) {
  const found = []

  /**
   * @param {string} dir
   * @returns {Promise<boolean>} 该子树内是否找到了归档文件（用来区分“系列容器目录”和“章节目录”）
   */
  async function walk (dir) {
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch (e) {
      logger.warn(`扫描时无法读取目录 ${dir}: ${e.message}`)
      return false
    }

    const files = []
    const subdirs = []
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) subdirs.push(full)
      else if (entry.isFile()) files.push({ name: entry.name, full })
    }

    const archiveFiles = files.filter(f => ar.isArchive(f.name))
    const imageFiles = files.filter(f => ar.isImageFile(f.name))

    let hasArchive = false
    for (const f of archiveFiles) {
      /* eslint-disable no-await-in-loop */
      const st = await fs.stat(f.full).catch(() => null)
      /* eslint-enable no-await-in-loop */
      if (st) {
        found.push({ path: f.full, size: st.size, mtimeMs: Math.round(st.mtimeMs), kind: 'archive' })
        hasArchive = true
      }
    }

    // 先递归子目录：只有“自身或子树里存在归档”才需要区分，纯散图目录不会打断一话判定
    const childResults = []
    let hasChildMedia = false
    for (const sd of subdirs) {
      /* eslint-disable no-await-in-loop */
      const childFound = await walk(sd)
      /* eslint-enable no-await-in-loop */
      childResults.push({ dir: sd, foundAny: childFound })
      if (childFound) hasChildMedia = true
    }

    const hasMediaInTree = hasArchive || hasChildMedia

    // 直接包含图片的目录 = 一话。以下情况不把它当一话：
    //  - 本目录里还有归档（它是系列目录，不是某一话）
    //  - 子目录已经产出了归档或一话（它是系列容器，不是某一话）
    if (imageFiles.length > 0) {
      if (hasMediaInTree) return true

      let size = 0
      let mtimeMs = 0
      for (const f of imageFiles) {
        /* eslint-disable no-await-in-loop */
        const st = await fs.stat(f.full).catch(() => null)
        /* eslint-enable no-await-in-loop */
        if (!st) continue
        size += st.size
        if (st.mtimeMs > mtimeMs) mtimeMs = st.mtimeMs
      }
      // 图片数量参与 size 计算：增删图片即使总字节不变也能被增量检测发现
      found.push({
        path: dir,
        size: size + imageFiles.length,
        mtimeMs: Math.round(mtimeMs),
        kind: 'folder'
      })
      return true
    }

    return hasArchive || hasChildMedia
  }

  await walk(rootPath)
  return found
}

// ------------------------------------------------------------------ 单包处理

/** 去后缀文件名（用于章节号撞车时的兜底标签） */
function baseNameWithoutExt (archivePath) {
  if (ar.isDirectory(archivePath)) return path.basename(archivePath)
  const base = path.basename(archivePath, path.extname(archivePath))
  return base.replace(/_/g, ' ').trim() || path.basename(archivePath)
}

/** 推断系列名：ComicInfo > 所在目录名 > 文件名解析 */
function resolveSeries (archivePath, rootPath, comicInfo) {
  if (comicInfo?.series) return comicInfo.series

  const rel = path.relative(rootPath, archivePath)
  const dir = path.dirname(rel)
  if (dir && dir !== '.') return path.basename(dir)

  const base = path.basename(archivePath, path.extname(archivePath))
  const info = extractor.extractInfoFromFileName(archivePath)
  if (info.series && info.series !== 'Unknown') return info.series
  return base
}

/**
 * 推断章节号：ComicInfo.Number > ComicInfo.Volume > 文件名卷号 > 文件名章节号
 * > 去掉扩展名后的文件名（目录则用目录名）。
 * 最后一级兜底很重要：以前硬编码 '1' 会让同一部漫画的所有“无编号”归档
 * 都撞到第一章上互相覆盖。
 */
function resolveChapterLabel (archivePath, comicInfo) {
  if (comicInfo?.number) return String(comicInfo.number)
  if (comicInfo?.volume) return String(comicInfo.volume)

  const info = extractor.extractInfoFromFileName(archivePath)
  if (info.volume && info.volume !== 'Unknown') return String(info.volume)
  if (info.chapter && info.chapter !== 'Unknown') return String(info.chapter)

  return baseNameWithoutExt(archivePath)
}

/**
 * 解决同一 manga 下的章节号撞车：
 * 同一个 mangaId 下，如果 chapterLabel 已被“另一个不同 archivePath”的归档占用，
 * 则该章节就属于那个归档——不能覆盖它。这里换用去后缀文件名，必要时追加序号。
 *
 * @param {string} mangaId
 * @param {string} label 期望的章节号
 * @param {string} archivePath 当前归档路径
 * @returns {Promise<string>} 最终可用的章节号
 */
async function resolveUniqueChapterLabel (mangaId, label, archivePath) {
  const base = baseNameWithoutExt(archivePath)

  const isTakenByOther = async (candidate) => {
    // archiveState 不记录章节号，用 file 表反查：该章节的页属于哪些归档
    const otherPages = await orm.file.count({
      where: {
        mangaId,
        chapterNumber: candidate,
        archivePath: { [Op.ne]: archivePath }
      }
    })
    if (otherPages > 0) return true

    // 补充：同一批扫描里，另一个归档可能已登记在同一 mangaId 下但页还没写完（或归档暂时无页），
    // 用 archiveState 里的 mangaId 兜底判断归属，避免同批两个归档都落到同一章节号。
    const otherState = await orm.archiveState.findOne({
      where: { path: { [Op.ne]: archivePath }, mangaId, status: { [Op.ne]: 'missing' } },
      attributes: ['path']
    })
    if (!otherState) return false

    // 只有“该章节标签确实由另一个已登记归档产生”才算占用：检查同 mangaId 下是否已有
    // 别的归档用了这个标签。章节标签没有存档，退一步看该标签的章节是否已存在且其页不属于当前归档。
    const chapter = await orm.chapter.findOne({ where: { mangaId, chapter: candidate } })
    if (!chapter) return false
    const own = await orm.file.count({ where: { chapterId: chapter.id, archivePath } })
    return own === 0
  }

  // 先判断原 label 是否被其他归档占用
  const taken = await isTakenByOther(label)
  if (!taken) return label

  // 依次尝试：去后缀文件名 -> 去后缀文件名-2 -> -3 ...
  let candidate = base
  let n = 1
  while (await isTakenByOther(candidate)) {
    n++
    candidate = `${base}-${n}`
    if (n > 500) break // 极端情况兜底，防止死循环
  }
  logger.warn(`本地库: 章节号 "${label}" 已被其他归档占用，改用 "${candidate}" (${archivePath})`)
  return candidate
}

/**
 * 扫描单个归档并登记到数据库。
 * @param {{path: string, size: number, mtimeMs: number, kind?: string}} file 归档文件信息
 * @param {string} rootPath 所属扫描根目录
 * @param {{force?: boolean}} options
 * @returns {Promise<{status: string, reason?: string, pageCount?: number, mangaId?: string}>}
 */
async function processArchive (file, rootPath, { force = false } = {}) {
  const prev = await orm.archiveState.findOne({ where: { path: file.path } })

  // 增量：文件没变就跳过（force=true 时强制重扫）
  if (!force && prev && prev.status === 'ready' &&
      Number(prev.size) === file.size && Number(prev.mtimeMs) === file.mtimeMs) {
    return { status: 'skipped', mangaId: prev.mangaId, pageCount: prev.pageCount }
  }

  let pages
  try {
    pages = await ar.listPages(file.path)
  } catch (e) {
    logger.error(`解析归档失败 ${file.path}: ${e.message}`)
    await upsertState(file, rootPath, { status: 'error', note: e.message })
    return { status: 'error', reason: e.message }
  }

  if (!pages.length) {
    await upsertState(file, rootPath, { status: 'error', note: '归档内没有找到图片条目', pageCount: 0 })
    return { status: 'error', reason: 'no image entries' }
  }

  let comicInfo = null
  try {
    comicInfo = parseComicInfo(await ar.readComicInfo(file.path))
  } catch (e) {
    logger.warn(`读取 ComicInfo.xml 失败 ${file.path}: ${e.message}`)
  }

  const series = resolveSeries(file.path, rootPath, comicInfo)
  const year = Number(comicInfo?.year || extractor.extractYear(path.basename(file.path))) || null
  // slug 只由系列名决定：不再拼年份，避免同一部漫画不同年份的卷被拆成多本
  const slug = slugify(series)
  const rawChapterLabel = resolveChapterLabel(file.path, comicInfo)

  const writers = splitList(comicInfo?.writer)
  const publishers = splitList(comicInfo?.publisher)
  const genres = splitList(comicInfo?.genre)
  const tags = splitList(comicInfo?.tags)
  const summary = comicInfo?.summary || null

  // --- manga ---
  // 先按新 slug 查，兼容旧数据（旧 slug 形如 "xxx-(2019)"）再按 canonicalTitle 查
  let manga = await orm.manga.findOne({ where: { slug } })
  if (!manga) {
    manga = await orm.manga.findOne({ where: { canonicalTitle: series } })
  }
  if (!manga) {
    manga = await orm.manga.create({
      slug,
      canonicalTitle: series,
      primaryAltTitle: series,
      titles: { en: series },
      altTitles: comicInfo?.title ? { en: comicInfo.title } : {},
      genres,
      tags,
      authors: writers,
      publishers,
      synopsis: summary ? { en: summary } : {},
      description: summary ? { en_us: summary, en: summary } : {},
      coverImage: {},
      bannerImage: {},
      posterImage: {},
      externalIds: {},
      externalLinks: {},
      startYear: year,
      chapterCount: 0,
      volumeCount: 0,
      state: 2,
      monitor: false,
      bookmark: false,
      readed: false,
      readProgress: 0,
      chapterNumbersResetOnNewVolume: false,
      originalLanguage: comicInfo?.languageIso || null,
      createdAt: new Date(),
      updatedAt: new Date()
    })
    logger.info(`本地库: 新建漫画 "${series}" (${slug})`)
  } else {
    // 已有漫画：补齐空缺的作者/简介/标签（不覆盖已有值）
    const patch = {}
    const curAuthors = normalizeNameArray(manga.authors)
    if (!curAuthors.length && writers.length) patch.authors = writers
    const curPublishers = normalizeNameArray(manga.publishers)
    if (!curPublishers.length && publishers.length) patch.publishers = publishers
    const curGenres = normalizeNameArray(manga.genres)
    if (!curGenres.length && genres.length) patch.genres = genres
    const curTags = normalizeNameArray(manga.tags)
    if (!curTags.length && tags.length) patch.tags = tags
    const curDesc = manga.description && typeof manga.description === 'object' ? manga.description : {}
    const curSyn = manga.synopsis && typeof manga.synopsis === 'object' ? manga.synopsis : {}
    if (summary && !curDesc.en_us && !curDesc.en && !curSyn.en) {
      patch.description = { ...curDesc, en_us: summary, en: summary }
      patch.synopsis = { ...curSyn, en: summary }
    }
    if (Object.keys(patch).length) {
      patch.updatedAt = new Date()
      await manga.update(patch)
    }
  }

  // --- chapter ---
  const chapterLabel = await resolveUniqueChapterLabel(manga.id, rawChapterLabel, file.path)
  let chapter = await orm.chapter.findOne({ where: { mangaId: manga.id, chapter: chapterLabel } })
  const chapterData = {
    mangaId: manga.id,
    chapter: chapterLabel,
    volume: comicInfo?.volume ? Number(comicInfo.volume) : null,
    pages: pages.length,
    titles: comicInfo?.title ? { en: comicInfo.title } : {},
    langAvailable: comicInfo?.languageIso ? [comicInfo.languageIso] : [],
    state: 3,
    isDeleted: false,
    updatedAt: new Date()
  }
  if (!chapter) {
    chapter = await orm.chapter.create({ ...chapterData, createdAt: new Date() })
  } else {
    await chapter.update(chapterData)
  }

  // --- 页记录（直读式：归档路径 + 条目名，不落盘）---
  // 用事务 + bulkCreate 取代逐页串行 findOrCreate/update
  const now = new Date()
  const rows = pages.map(page => ({
    id: uuidv4(),
    mangaId: manga.id,
    chapterId: chapter.id,
    chapterNumber: chapterLabel,
    pageNumber: page.index + 1,
    relativePath: `${file.path}#${page.name}`,
    path: `${file.path}#${page.name}`,
    archivePath: file.path,
    entryName: page.name,
    mimeType: page.mime,
    fileName: page.name,
    source: 'local',
    format: path.extname(page.name).slice(1).toLowerCase(),
    type: 'image',
    size: page.size || 0,
    state: 2,
    isMissing: false,
    isDeleted: false,
    createdAt: now,
    updatedAt: now
  }))

  const pageLabel = ar.isDirectory(file.path) ? '目录' : '归档'
  await orm.sequelize.transaction(async (t) => {
    // 先清掉该章节下的旧页（同章节可能换过归档），再整批写入新页，避免页序号错位
    await orm.file.destroy({
      where: { mangaId: manga.id, chapterId: chapter.id },
      transaction: t
    })
    await orm.file.bulkCreate(rows, { transaction: t })
  })

  // --- 统计 ---
  const chapterCount = await orm.chapter.count({ where: { mangaId: manga.id, isDeleted: false } })
  await manga.update({ chapterCount, updatedAt: new Date() })

  // --- 封面/海报/banner：从本包第一页生成（原版是外部源站下载的，现已改为本地生成）---
  try {
    await generateAssets(manga, file.path, pages[0].name)
  } catch (e) {
    logger.warn(`生成本地封面失败 (${pageLabel}) ${file.path}: ${e.message}`)
  }

  await upsertState(file, rootPath, {
    status: 'ready',
    note: null,
    pageCount: pages.length,
    mangaId: manga.id
  })

  return { status: 'imported', pageCount: pages.length, mangaId: manga.id, series, chapter: chapterLabel }
}

/** 把历史格式 [{ name: 'x' }] 或字符串数组归一为字符串数组 */
function normalizeNameArray (value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    const name = item && typeof item === 'object' ? item.name : item
    if (typeof name === 'string' && name.trim()) out.push(name.trim())
  }
  return out
}

/**
 * 读取归档内某个条目的完整内容（用于生成封面）
 */
async function readEntryBuffer (archivePath, entryName, maxBytes = 30 * 1024 * 1024) {
  const stream = await ar.openPageStream(archivePath, entryName)
  return await new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const done = (fn, arg) => {
      if (settled) return
      settled = true
      fn(arg)
    }
    stream.on('data', (c) => {
      size += c.length
      if (size > maxBytes) {
        try { stream.destroy() } catch (_) {}
        return done(reject, new Error('entry too large'))
      }
      chunks.push(c)
    })
    stream.on('end', () => done(resolve, Buffer.concat(chunks)))
    stream.on('close', () => done(resolve, Buffer.concat(chunks)))
    stream.on('error', (e) => done(reject, e))
  })
}

/**
 * 用归档的第一页生成封面/海报/banner。
 *
 * 原版的这些图是从外部源站下载的，删掉 agent 后就没了，前端只能拿到 404 占位图。
 * 这里改为从漫画首页就地生成，尺寸与格式保持与原版一致：
 *   covers|posters 480x720、banners 1440x403，webp 无损，attention 智能裁剪。
 * 已存在则跳过，避免每次扫描重复生成（force=true 时强制覆盖）。
 *
 * @param {object} manga
 * @param {string} archivePath 归档路径 或 图片目录
 * @param {string} firstPageEntry 第一页条目名
 * @param {{force?: boolean}} options
 * @returns {Promise<boolean>} 是否新生成
 */
async function generateAssets (manga, archivePath, firstPageEntry, { force = false } = {}) {
  const storagePath = configManager.get('storagePath')
  if (!storagePath) return false

  const coverPath = path.join(storagePath, 'covers', `${manga.id}.webp`)
  if (!force && fsSync.existsSync(coverPath)) return false

  const buf = await readEntryBuffer(archivePath, firstPageEntry)

  const targets = [
    { dir: 'covers', width: 480, height: 720 },
    { dir: 'posters', width: 480, height: 720 },
    { dir: 'banners', width: 1440, height: 403 }
  ]

  for (const t of targets) {
    const dir = path.join(storagePath, t.dir)
    await fs.mkdir(dir, { recursive: true })
    await sharp(buf)
      .resize({
        width: t.width,
        height: t.height,
        fit: 'cover',
        position: 'attention',
        kernel: 'cubic'
      })
      .toFormat('webp', { lossless: true })
      .toFile(path.join(dir, `${manga.id}.webp`))
  }

  // 主色（详情页封面光晕用），失败不影响主流程
  try {
    const Vibrant = require('node-vibrant')
    const palette = await Vibrant.from(buf).getPalette()
    if (palette?.Vibrant?.hex) {
      await manga.update({ color: palette.Vibrant.hex, updatedAt: new Date() })
    }
  } catch (e) {
    logger.warn(`生成主色失败 ${manga.id}: ${e.message}`)
  }

  logger.info(`本地库: 已从首页生成封面/海报/banner (${manga.slug})`)
  return true
}

async function upsertState (file, rootPath, extra) {
  const payload = {
    path: file.path,
    rootPath,
    size: file.size,
    mtimeMs: file.mtimeMs,
    scannedAt: new Date(),
    updatedAt: new Date(),
    ...extra
  }
  const [row] = await orm.archiveState.findOrCreate({
    where: { path: file.path },
    defaults: { ...payload, createdAt: new Date() }
  })
  await row.update(payload)
  return row
}

/** 重算某部漫画的章节数（只计未删除章节） */
async function refreshChapterCount (mangaId) {
  if (!mangaId) return
  const chapterCount = await orm.chapter.count({ where: { mangaId, isDeleted: false } })
  await orm.manga.update({ chapterCount, updatedAt: new Date() }, { where: { id: mangaId } })
}

/**
 * 归档消失 / 恢复时，同步章节的 isDeleted。
 *  - 消失：该归档的页全部 isMissing=true；仅属于该归档的章节（没有任何 isMissing=false 页）
 *    标 isDeleted=true，并重算 manga.chapterCount。
 *  - 恢复：该归档的页 isMissing=false；这些页对应的章节恢复 isDeleted=false，并重算 chapterCount。
 */
async function syncChaptersForArchive (state, { missing }) {
  const pages = await orm.file.findAll({
    attributes: ['chapterId', 'mangaId', 'chapterNumber'],
    where: { archivePath: state.path }
  })
  if (!pages.length) return

  const chapterIds = [...new Set(pages.map(p => p.chapterId))]
  const mangaId = state.mangaId || pages[0].mangaId

  if (missing) {
    for (const cid of chapterIds) {
      /* eslint-disable no-await-in-loop */
      const alive = await orm.file.count({
        where: { chapterId: cid, isMissing: false }
      })
      if (alive === 0) {
        await orm.chapter.update(
          { isDeleted: true, updatedAt: new Date() },
          { where: { id: cid, mangaId } }
        )
      }
      /* eslint-enable no-await-in-loop */
    }
  } else {
    // 归档恢复：只恢复“该归档自己的页所对应的章节”，不误伤别的归档章节
    const labels = [...new Set(pages.map(p => p.chapterNumber).filter(Boolean))]
    for (const label of labels) {
      /* eslint-disable no-await-in-loop */
      await orm.chapter.update(
        { isDeleted: false, updatedAt: new Date() },
        { where: { mangaId, chapter: label } }
      )
      /* eslint-enable no-await-in-loop */
    }
  }

  await refreshChapterCount(mangaId)
}

// ------------------------------------------------------------------ 扫描入口

/**
 * 扫描一个根目录。
 * @param {string} rootPath
 * @param {{force?: boolean}} options
 */
async function scanRoot (rootPath, { force = false } = {}) {
  const started = Date.now()
  const wasRunning = running
  running = { mode: 'scan', startedAt: new Date().toISOString(), rootPath, total: 0, done: 0 }
  try {
    return await doScanRoot(rootPath, started, { force })
  } finally {
    running = wasRunning
  }
}

async function doScanRoot (rootPath, started, { force = false } = {}) {
  const archives = await walkArchives(rootPath)
  logger.info(`本地库: 扫描 ${rootPath}，发现 ${archives.length} 个归档/图片目录`)

  if (running && running.mode === 'scan' && running.rootPath === rootPath) {
    running.total = archives.length
    running.done = 0
  } else {
    running = {
      mode: 'scan',
      startedAt: new Date(started || Date.now()).toISOString(),
      rootPath,
      total: archives.length,
      done: 0
    }
  }

  const result = { rootPath, total: archives.length, imported: 0, skipped: 0, failed: 0, missing: 0, pages: 0 }

  for (const file of archives) {
    try {
      const r = await processArchive(file, rootPath, { force })
      if (r.status === 'imported') result.imported++
      else if (r.status === 'skipped') result.skipped++
      else result.failed++
      if (r.pageCount) result.pages += r.pageCount
    } catch (e) {
      logger.error(`本地库: 处理 ${file.path} 出错: ${e.message}`)
      result.failed++
    }
    if (running && running.mode === 'scan') running.done++
  }

  // 消失的归档：隐藏但保留数据（同时把只属于它的章节标 isDeleted，重算 chapterCount）
  const seen = new Set(archives.map(a => a.path))
  const known = await orm.archiveState.findAll({ where: { rootPath } })
  for (const state of known) {
    if (!seen.has(state.path) && state.status !== 'missing') {
      await state.update({ status: 'missing', note: '文件已从磁盘消失', scannedAt: new Date() })
      await orm.file.update({ isMissing: true }, { where: { archivePath: state.path } })
      await syncChaptersForArchive(state, { missing: true })
      result.missing++
      logger.info(`本地库: 归档消失，已隐藏（数据保留） ${state.path}`)
    } else if (seen.has(state.path) && state.status === 'missing') {
      // 文件又回来了：恢复页与章节
      await orm.file.update({ isMissing: false }, { where: { archivePath: state.path } })
      await orm.file.update({ isDeleted: false }, { where: { archivePath: state.path } })
      await syncChaptersForArchive(state, { missing: false })
    }
  }

  result.durationMs = Date.now() - started
  logger.info(`本地库: ${rootPath} 扫描完成 ${JSON.stringify(result)}`)
  return result
}

/** 扫描所有启用（且开启自动扫描）的根目录 */
async function scanAll ({ onlyAuto = false, force = false } = {}) {
  const where = { enabled: true }
  if (onlyAuto) where.autoScan = true

  const roots = await orm.sourceRoot.findAll({ where })
  const results = []

  for (const root of roots) {
    try {
      const r = await scanRoot(root.path, { force })
      await root.update({
        lastScanAt: new Date(),
        lastScanResult: JSON.stringify({ ...r, durationMs: undefined }),
        updatedAt: new Date()
      })
      results.push(r)
    } catch (e) {
      logger.error(`本地库: 扫描 ${root.path} 失败: ${e.message}`)
      await root.update({ lastScanAt: new Date(), lastScanResult: `error: ${e.message}`, updatedAt: new Date() })
      results.push({ rootPath: root.path, error: e.message })
    }
  }

  return {
    roots: results.length,
    archives: results.reduce((n, r) => n + (r.total || 0), 0),
    imported: results.reduce((n, r) => n + (r.imported || 0), 0),
    skipped: results.reduce((n, r) => n + (r.skipped || 0), 0),
    failed: results.reduce((n, r) => n + (r.failed || 0), 0),
    missing: results.reduce((n, r) => n + (r.missing || 0), 0),
    detail: results
  }
}

/**
 * 重建全部封面：遍历所有未缺失的漫画，取其第一话第一页重新生成 covers/posters/banners + 主色。
 * 运行期间设置 running = { mode: 'rebuild-covers', startedAt, total, done }，结束后恢复。
 * @param {{force?: boolean}} options
 * @returns {Promise<{total: number, generated: number, skipped: number, failed: number}>}
 */
async function rebuildCovers ({ force = true } = {}) {
  const wasRunning = running
  const stats = { total: 0, generated: 0, skipped: 0, failed: 0 }
  running = { mode: 'rebuild-covers', startedAt: new Date().toISOString(), total: 0, done: 0 }
  try {
    // 未缺失的漫画：存在至少一条 isMissing=false 的页
    const mangas = await orm.manga.findAll({ order: [['createdAt', 'ASC']] })
    stats.total = mangas.length
    running.total = mangas.length

    for (const manga of mangas) {
      /* eslint-disable no-await-in-loop */
      try {
        // 取该漫画第一话的第一页（按章节自然序 + pageNumber）
        const chapters = await orm.chapter.findAll({
          where: { mangaId: manga.id, isDeleted: false },
          order: [orm.Sequelize.literal('CAST(chapter AS FLOAT) ASC')]
        })
        let firstPage = null
        for (const ch of chapters) {
          const page = await orm.file.findOne({
            where: { chapterId: ch.id, isMissing: false },
            order: [['pageNumber', 'ASC']]
          })
          if (page) {
            firstPage = page
            break
          }
        }

        if (!firstPage || !firstPage.archivePath || !firstPage.entryName) {
          stats.skipped++
        } else if (!fsSync.existsSync(firstPage.archivePath)) {
          stats.skipped++
        } else {
          const existed = fsSync.existsSync(path.join(configManager.get('storagePath') || '', 'covers', `${manga.id}.webp`))
          const generated = await generateAssets(manga, firstPage.archivePath, firstPage.entryName, { force })
          if (generated) stats.generated++
          else if (existed) stats.skipped++
          else stats.skipped++
        }
      } catch (e) {
        stats.failed++
        logger.warn(`本地库: 重建封面失败 ${manga.slug}: ${e.message}`)
      }
      running.done++
      /* eslint-enable no-await-in-loop */
    }

    return stats
  } finally {
    running = wasRunning
  }
}

/**
 * 扫描状态概览（分页 + 真实统计）。
 * counts 用 SQL GROUP BY 计算全局准确值（含 total）。
 * @param {{page?: number, size?: number, filterStatus?: string, search?: string}} options
 */
async function status ({ page = 1, size = 50, filterStatus = '', search = '' } = {}) {
  const roots = await orm.sourceRoot.findAll({ order: [['createdAt', 'ASC']] })

  // 全局状态计数：SQL GROUP BY
  const grouped = await orm.archiveState.findAll({
    attributes: ['status', [orm.Sequelize.fn('COUNT', orm.Sequelize.col('id')), 'count']],
    group: ['status'],
    raw: true
  })
  const counts = { ready: 0, error: 0, missing: 0, total: 0 }
  for (const row of grouped) {
    const n = Number(row.count) || 0
    if (counts[row.status] === undefined) counts[row.status] = 0
    counts[row.status] += n
    counts.total += n
  }

  // 过滤条件
  const where = {}
  if (filterStatus) where.status = filterStatus
  if (search) {
    where[Op.or] = [
      { path: { [Op.like]: `%${search}%` } },
      { note: { [Op.like]: `%${search}%` } }
    ]
  }

  const pageNum = Math.max(1, Number(page) || 1)
  const sizeNum = Math.min(500, Math.max(1, Number(size) || 50))

  const totalItems = await orm.archiveState.count({ where })
  const totalPages = Math.max(1, Math.ceil(totalItems / sizeNum) || 1)
  const safePage = Math.min(pageNum, totalPages)

  const states = await orm.archiveState.findAll({
    where,
    order: [['scannedAt', 'DESC']],
    limit: sizeNum,
    offset: (safePage - 1) * sizeNum
  })

  return {
    roots: roots.map(r => ({ ...r.dataValues })),
    counts,
    archives: states.map(s => ({
      path: s.path,
      status: s.status,
      pageCount: s.pageCount,
      note: s.note,
      scannedAt: s.scannedAt,
      size: s.size
    })),
    pagination: {
      page: safePage,
      size: sizeNum,
      totalItems,
      totalPages
    }
  }
}

module.exports = {
  listRoots,
  addRoot,
  setRoot,
  removeRoot,
  walkArchives,
  browseDirectories,
  processArchive,
  scanRoot,
  scanAll,
  rebuildCovers,
  status,
  isRunning,
  parseComicInfo,
  slugify,
  generateAssets
}
