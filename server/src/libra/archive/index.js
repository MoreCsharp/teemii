/**
 * 归档读取统一入口
 *
 * 设计原则（对照 Komga 的 DivinaExtractor）：
 *  - listPages：只列目录，不解压，得到页清单
 *  - openPageStream：按需取单页，每次都重新打开归档，不留长驻句柄
 *
 * 支持范围：
 *  - zip/cbz（yauzl）、rar/cbr（官方 unrar）、7z/cb7（7z 或 bsdtar）
 *  - 纯图片目录（folderReader）：本地库里“一话就是一个图片文件夹”的情况
 */
const fs = require('fs')
const path = require('path')
const zipReader = require('./zipReader')
const rarReader = require('./rarReader')
const sevenZipReader = require('./sevenZipReader')
const folderReader = require('./folderReader')

const READERS = [zipReader, rarReader, sevenZipReader]

// 与 Teemii 原来的导入逻辑保持一致，另加 avif
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'avif', 'jxl']

const COMPIC_INFO_NAMES = ['comicinfo.xml']

/** 路径是否是一个存在的目录（纯图片目录按“一话”直读） */
function isDirectory (targetPath) {
  try {
    return fs.statSync(targetPath).isDirectory()
  } catch (_) {
    return false
  }
}

/** 按扩展名分派到对应读取器；目录走 folderReader */
function getReader (archivePath) {
  if (isDirectory(archivePath)) return folderReader

  const ext = path.extname(archivePath).toLowerCase()
  const reader = READERS.find(r => r.mediaTypes.includes(ext))
  if (!reader) throw new Error(`Unsupported archive type: ${ext}`)
  return reader
}

/** 是否是受支持的归档文件 */
function isArchive (filePath) {
  if (!filePath) return false
  const ext = path.extname(filePath).toLowerCase()
  return READERS.some(r => r.mediaTypes.includes(ext))
}

/** 是否是可直读的普通图片文件（磁盘上的文件） */
function isImageFile (filePath) {
  if (!filePath) return false
  return isImageEntry(filePath)
}

/** 支持的归档扩展名（用于扫描时筛选文件） */
function archiveExtensions () {
  return READERS.flatMap(r => r.mediaTypes)
}

/** 条目名是否像图片（按扩展名粗筛，真正读页时再用魔数确认） */
function isImageEntry (entryName) {
  const ext = path.extname(String(entryName || '')).toLowerCase().slice(1)
  return IMAGE_EXTENSIONS.includes(ext)
}

/**
 * 魔数嗅探，返回 mime 或 null。
 * 不信任扩展名，参考 Komga 用内容判定。
 */
function detectImageMime (buf) {
  if (!buf || buf.length < 12) return null
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg'
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png'
  if (buf.subarray(0, 6).toString('ascii').match(/^GIF8[79]a$/)) return 'image/gif'
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp'
  if (buf.subarray(0, 2).toString('ascii') === 'BM') return 'image/bmp'
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii')
    if (brand.startsWith('avif')) return 'image/avif'
    if (brand.startsWith('heic') || brand.startsWith('mif1')) return 'image/heic'
  }
  if (buf[0] === 0xFF && buf[1] === 0x0A) return 'image/jxl'
  return null
}

/** 扩展名 → mime（魔数嗅探失败时的兜底） */
function mimeFromExtension (entryName) {
  const ext = path.extname(String(entryName || '')).toLowerCase().slice(1)
  const map = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    avif: 'image/avif',
    jxl: 'image/jxl'
  }
  return map[ext] || null
}

// 自然序：page2 排在 page10 前面，而不是字典序
const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/**
 * 列出归档（或图片目录）里的页（已按自然序排序）。
 * @param {string} archivePath 归档绝对路径 或 图片目录绝对路径
 * @returns {Promise<Array<{name: string, size: number|null, index: number, mime: string|null}>>}
 */
async function listPages (archivePath) {
  const reader = getReader(archivePath)
  const entries = await reader.listEntries(archivePath)

  return entries
    .filter(e => isImageEntry(e.name))
    .sort((a, b) => naturalCollator.compare(a.name, b.name))
    .map((e, index) => ({
      name: e.name,
      size: e.size,
      index,
      mime: mimeFromExtension(e.name)
    }))
}

/**
 * 在归档（或图片目录）里查找 ComicInfo.xml（数字漫画的标准本地元数据文件）。
 * @param {string} archivePath 归档绝对路径 或 图片目录绝对路径
 * @returns {Promise<string|null>} xml 文本
 */
async function readComicInfo (archivePath) {
  const reader = getReader(archivePath)
  const entries = await reader.listEntries(archivePath)
  const hit = entries.find(e => COMPIC_INFO_NAMES.includes(path.basename(e.name).toLowerCase()))
  if (!hit) return null

  const stream = await reader.openEntryStream(archivePath, hit.name)
  return await new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const finish = (fn, arg) => {
      if (settled) return
      settled = true
      fn(arg)
    }
    stream.on('data', (c) => {
      chunks.push(c)
      size += c.length
      // ComicInfo.xml 都很小，超过 1MB 说明不对
      if (size > 1024 * 1024) {
        stream.destroy()
        finish(reject, new Error('ComicInfo.xml 过大（>1MB）'))
      }
    })
    stream.on('end', () => finish(resolve, Buffer.concat(chunks).toString('utf8')))
    stream.on('close', () => finish(resolve, Buffer.concat(chunks).toString('utf8')))
    stream.on('error', (e) => finish(reject, e))
  })
}

/**
 * 打开归档（或图片目录）内某一页的数据流。
 * @param {string} archivePath 归档绝对路径 或 图片目录绝对路径
 * @param {string} entryName 条目名（目录内为文件名）
 */
async function openPageStream (archivePath, entryName) {
  return await getReader(archivePath).openEntryStream(archivePath, entryName)
}

module.exports = {
  getReader,
  isDirectory,
  isArchive,
  archiveExtensions,
  isImageFile,
  isImageEntry,
  detectImageMime,
  mimeFromExtension,
  listPages,
  readComicInfo,
  openPageStream,
  rarReader,
  sevenZipReader,
  folderReader
}
