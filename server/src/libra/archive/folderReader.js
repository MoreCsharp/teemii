/**
 * 图片目录读取器（把“直接包含图片的文件夹”当成一话直读）
 *
 * 很多本地库是解压好的目录结构：<root>/<系列>/<第01话>/001.jpg ...
 * 这里让目录与归档共用同一套接口（listEntries / openEntryStream / readEntryHead），
 * 上层 archive/index.js 无需区分“归档里的条目”和“目录里的文件”。
 *
 * 约定：
 *  - 只列目录内“直接包含”的文件，不递归（递归由扫描器 walkArchives 负责决定哪一层是一话）
 *  - 目录内的 ComicInfo.xml 同样会被列出，由 index.js 的 readComicInfo 读取
 *  - openEntryStream 只允许读取该目录下的直接子文件，拒绝 ../ 越界
 */
const fs = require('fs')
const fsp = require('fs').promises
const path = require('path')

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'avif', 'jxl']

function isImageFileName (name) {
  const ext = path.extname(String(name || '')).toLowerCase().slice(1)
  return IMAGE_EXTENSIONS.includes(ext)
}

/**
 * 目录是否是“直接包含图片文件”的图片目录。
 * 不含任何直接图片则返回 false（由调用方决定是否才是真正的章节目录）。
 * @param {string} dirPath
 * @returns {Promise<boolean>}
 */
async function isImageDirectory (dirPath) {
  let entries
  try {
    entries = await fsp.readdir(dirPath, { withFileTypes: true })
  } catch (_) {
    return false
  }
  let images = 0
  for (const e of entries) {
    if (e.name.startsWith('.')) continue
    if (e.isFile() && isImageFileName(e.name)) {
      images++
      if (images > 0) return true
    }
  }
  return false
}

/**
 * 列出目录内所有直接文件。
 * @param {string} dirPath
 * @returns {Promise<Array<{name: string, size: number}>>}
 */
async function listEntries (dirPath) {
  let entries
  try {
    entries = await fsp.readdir(dirPath, { withFileTypes: true })
  } catch (e) {
    throw new Error(`无法读取图片目录 ${dirPath}: ${e.message}`)
  }

  const out = []
  const files = entries.filter(e => !e.name.startsWith('.') && (e.isFile() || e.isSymbolicLink()))

  // 并发 stat，避免一话上百页时逐个串行拖慢
  const stats = await Promise.all(files.map(async (e) => {
    const full = path.join(dirPath, e.name)
    const st = await fsp.stat(full).catch(() => null)
    if (!st || !st.isFile()) return null
    return { name: e.name, size: st.size }
  }))

  for (const s of stats) {
    if (s) out.push(s)
  }
  return out
}

/** 校验条目名：必须是该目录的直接子文件，且真实路径仍在目录内 */
function resolveEntryPath (dirPath, entryName) {
  const base = path.resolve(dirPath)
  const name = String(entryName || '')
  if (!name || name.includes('\0')) throw new Error(`非法条目名: ${entryName}`)

  const full = path.resolve(base, name)
  if (full !== path.join(base, path.basename(name)) || path.dirname(full) !== base) {
    throw new Error(`条目不在图片目录内: ${entryName}`)
  }
  return full
}

/**
 * 打开目录内某个文件的读取流。
 * @param {string} dirPath 图片目录
 * @param {string} entryName 文件名（目录内直接子文件）
 * @returns {Promise<import('stream').Readable>}
 */
async function openEntryStream (dirPath, entryName) {
  const full = resolveEntryPath(dirPath, entryName)
  let st
  try {
    st = await fsp.stat(full)
  } catch (e) {
    throw new Error(`图片文件不存在: ${entryName} (${e.code || e.message})`)
  }
  if (!st.isFile()) throw new Error(`不是文件: ${entryName}`)
  return fs.createReadStream(full)
}

/**
 * 读取单个条目的前 n 个字节（用于魔数嗅探）。
 * @param {string} dirPath
 * @param {string} entryName
 * @param {number} n
 * @returns {Promise<Buffer>}
 */
async function readEntryHead (dirPath, entryName, n = 32) {
  const stream = await openEntryStream(dirPath, entryName)
  return await new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0)
    let settled = false
    const done = (fn, arg) => {
      if (settled) return
      settled = true
      fn(arg)
    }
    stream.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      if (buf.length >= n) {
        stream.destroy()
        done(resolve, buf.subarray(0, n))
      }
    })
    stream.on('end', () => done(resolve, buf))
    stream.on('close', () => done(resolve, buf))
    stream.on('error', (e) => done(reject, e))
  })
}

module.exports = {
  // 目录没有扩展名概念，mediaTypes 留空：由 index.js 按“是否目录”分派
  mediaTypes: [],
  isImageFileName,
  isImageDirectory,
  listEntries,
  openEntryStream,
  readEntryHead
}
