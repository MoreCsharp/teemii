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
    publisher: pick('Publisher')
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

  if (purge) {
    // 彻底清除该目录下的归档登记与页记录
    const states = await orm.archiveState.findAll({ where: { rootPath: row.path } })
    for (const s of states) {
      await orm.file.destroy({ where: { archivePath: s.path } })
      await orm.chapter.destroy({ where: { mangaId: s.mangaId } })
    }
    await orm.archiveState.destroy({ where: { rootPath: row.path } })
  }
  await row.destroy()
  return true
}

// ------------------------------------------------------------------ 目录遍历

/** 递归收集目录下所有归档文件 */
async function walkArchives (rootPath) {
  const found = []

  async function walk (dir) {
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch (e) {
      logger.warn(`扫描时无法读取目录 ${dir}: ${e.message}`)
      return
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(full)
      } else if (entry.isFile() && ar.isArchive(full)) {
        const st = await fs.stat(full).catch(() => null)
        if (st) found.push({ path: full, size: st.size, mtimeMs: Math.round(st.mtimeMs) })
      }
    }
  }

  await walk(rootPath)
  return found
}

// ------------------------------------------------------------------ 单包处理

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

/** 推断章节号：ComicInfo.Number > ComicInfo.Volume > 文件名卷号 > 文件名章节号 > 1 */
function resolveChapterLabel (archivePath, comicInfo) {
  if (comicInfo?.number) return String(comicInfo.number)
  if (comicInfo?.volume) return String(comicInfo.volume)

  const info = extractor.extractInfoFromFileName(archivePath)
  if (info.volume && info.volume !== 'Unknown') return String(info.volume)
  if (info.chapter && info.chapter !== 'Unknown') return String(info.chapter)
  return '1'
}

/**
 * 扫描单个归档并登记到数据库。
 * @param {{path: string, size: number, mtimeMs: number}} file 归档文件信息
 * @param {string} rootPath 所属扫描根目录
 * @returns {Promise<{status: string, reason?: string, pageCount?: number, mangaId?: string}>}
 */
async function processArchive (file, rootPath) {
  const prev = await orm.archiveState.findOne({ where: { path: file.path } })

  // 增量：文件没变就跳过
  if (prev && prev.status === 'ready' &&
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
  const slug = `${slugify(series)}-(${year || 'unknown'})`
  const chapterLabel = resolveChapterLabel(file.path, comicInfo)

  // --- manga ---
  let manga = await orm.manga.findOne({ where: { slug } })
  if (!manga) {
    manga = await orm.manga.create({
      slug,
      canonicalTitle: series,
      primaryAltTitle: series,
      titles: { en: series },
      altTitles: comicInfo?.title ? { en: comicInfo.title } : {},
      genres: [],
      tags: [],
      authors: comicInfo?.writer ? [{ name: comicInfo.writer }] : [],
      publishers: comicInfo?.publisher ? [{ name: comicInfo.publisher }] : [],
      synopsis: comicInfo?.summary ? { en: comicInfo.summary } : {},
      description: {},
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
  }

  // --- chapter ---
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

  // --- 页记录（直读式：归档路径 + 条目名，不落盘） ---
  for (const page of pages) {
    const row = {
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
      updatedAt: new Date()
    }
    const [existing] = await orm.file.findOrCreate({
      where: { mangaId: manga.id, chapterId: chapter.id, pageNumber: row.pageNumber },
      defaults: { ...row, createdAt: new Date() }
    })
    await existing.update(row)
  }

  // 归档被替换后页数变少时，清掉多余的旧页
  await orm.file.destroy({
    where: {
      mangaId: manga.id,
      chapterId: chapter.id,
      pageNumber: { [Op.gt]: pages.length }
    }
  })

  // --- 统计 ---
  const chapterCount = await orm.chapter.count({ where: { mangaId: manga.id, isDeleted: false } })
  await manga.update({ chapterCount, updatedAt: new Date() })

  // --- 封面/海报/banner：从本包第一页生成（原版是外部源站下载的，现已改为本地生成）---
  try {
    await generateAssets(manga, file.path, pages[0].name)
  } catch (e) {
    logger.warn(`生成本地封面失败 ${file.path}: ${e.message}`)
  }

  await upsertState(file, rootPath, {
    status: 'ready',
    note: null,
    pageCount: pages.length,
    mangaId: manga.id
  })

  return { status: 'imported', pageCount: pages.length, mangaId: manga.id, series, chapter: chapterLabel }
}

/**
 * 读取归档内某个条目的完整内容（用于生成封面）
 */
async function readEntryBuffer (archivePath, entryName, maxBytes = 30 * 1024 * 1024) {
  const stream = await ar.openPageStream(archivePath, entryName)
  return await new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    stream.on('data', (c) => {
      size += c.length
      if (size > maxBytes) {
        stream.destroy()
        return reject(new Error('entry too large'))
      }
      chunks.push(c)
    })
    stream.on('end', () => resolve(Buffer.concat(chunks)))
    stream.on('error', reject)
  })
}

/**
 * 用归档的第一页生成封面/海报/banner。
 *
 * 原版的这些图是从外部源站下载的，删掉 agent 后就没了，前端只能拿到 404 占位图。
 * 这里改为从漫画首页就地生成，尺寸与格式保持与原版一致：
 *   covers|posters 480x720、banners 1440x403，webp 无损，attention 智能裁剪。
 * 已存在则跳过，避免每次扫描重复生成。
 *
 * @returns {Promise<boolean>} 是否新生成
 */
async function generateAssets (manga, archivePath, firstPageEntry) {
  const storagePath = configManager.get('storagePath')
  if (!storagePath) return false

  const coverPath = path.join(storagePath, 'covers', `${manga.id}.webp`)
  if (fsSync.existsSync(coverPath)) return false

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

// ------------------------------------------------------------------ 扫描入口

/**
 * 扫描一个根目录。
 */
async function scanRoot (rootPath) {
  const started = Date.now()
  const wasRunning = running
  running = { startedAt: new Date().toISOString(), rootPath }
  try {
    return await doScanRoot(rootPath, started)
  } finally {
    running = wasRunning
  }
}

async function doScanRoot (rootPath, started) {
  const archives = await walkArchives(rootPath)
  logger.info(`本地库: 扫描 ${rootPath}，发现 ${archives.length} 个归档`)

  const result = { rootPath, total: archives.length, imported: 0, skipped: 0, failed: 0, missing: 0, pages: 0 }

  for (const file of archives) {
    try {
      const r = await processArchive(file, rootPath)
      if (r.status === 'imported') result.imported++
      else if (r.status === 'skipped') result.skipped++
      else result.failed++
      if (r.pageCount) result.pages += r.pageCount
    } catch (e) {
      logger.error(`本地库: 处理 ${file.path} 出错: ${e.message}`)
      result.failed++
    }
  }

  // 消失的归档：隐藏但保留数据
  const seen = new Set(archives.map(a => a.path))
  const known = await orm.archiveState.findAll({ where: { rootPath } })
  for (const state of known) {
    if (!seen.has(state.path) && state.status !== 'missing') {
      await state.update({ status: 'missing', note: '文件已从磁盘消失', scannedAt: new Date() })
      await orm.file.update({ isMissing: true }, { where: { archivePath: state.path } })
      result.missing++
      logger.info(`本地库: 归档消失，已隐藏（数据保留） ${state.path}`)
    } else if (seen.has(state.path) && state.status === 'missing') {
      // 文件又回来了
      await orm.file.update({ isMissing: false }, { where: { archivePath: state.path } })
    }
  }

  result.durationMs = Date.now() - started
  logger.info(`本地库: ${rootPath} 扫描完成 ${JSON.stringify(result)}`)
  return result
}

/** 扫描所有启用（且开启自动扫描）的根目录 */
async function scanAll ({ onlyAuto = false } = {}) {
  const where = { enabled: true }
  if (onlyAuto) where.autoScan = true

  const roots = await orm.sourceRoot.findAll({ where })
  const results = []

  for (const root of roots) {
    try {
      const r = await scanRoot(root.path)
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

/** 扫描状态概览 */
async function status () {
  const roots = await orm.sourceRoot.findAll({ order: [['createdAt', 'ASC']] })
  const states = await orm.archiveState.findAll({ order: [['scannedAt', 'DESC']], limit: 500 })

  const counts = { ready: 0, error: 0, missing: 0 }
  for (const s of states) counts[s.status] = (counts[s.status] || 0) + 1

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
    }))
  }
}

module.exports = {
  listRoots,
  addRoot,
  setRoot,
  removeRoot,
  walkArchives,
  processArchive,
  scanRoot,
  scanAll,
  status,
  isRunning,
  parseComicInfo,
  slugify
}
