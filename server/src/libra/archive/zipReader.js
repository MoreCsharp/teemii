/**
 * ZIP/CBZ 归档读取器
 *
 * 设计参考 Komga 的 ZipExtractor：
 *  - 列条目只读中央目录（yauzl 打开时一次性解析，之后遍历是内存操作）
 *  - 读取单个条目时按需打开该条目的数据流，绝不整包解压
 */
const yauzl = require('yauzl')

/**
 * 列出归档内所有非目录条目。
 * @param {string} archivePath 归档绝对路径
 * @returns {Promise<Array<{name: string, size: number}>>}
 */
function listEntries (archivePath) {
  return new Promise((resolve, reject) => {
    yauzl.open(archivePath, { lazyEntries: true, autoClose: true }, (err, zip) => {
      if (err) return reject(err)

      const entries = []

      zip.on('entry', (entry) => {
        // 目录条目以 / 结尾，跳过
        if (!/\/$/.test(entry.fileName)) {
          entries.push({ name: entry.fileName, size: entry.uncompressedSize })
        }
        zip.readEntry()
      })

      zip.on('end', () => resolve(entries))
      zip.on('error', reject)
      zip.readEntry()
    })
  })
}

/**
 * 打开归档内单个条目的可读流。
 * 调用方负责消费流；流结束后归档句柄会自动关闭。
 *
 * @param {string} archivePath 归档绝对路径
 * @param {string} entryName 条目名
 * @returns {Promise<import('stream').Readable>}
 */
function openEntryStream (archivePath, entryName) {
  return new Promise((resolve, reject) => {
    // autoClose 必须为 false：句柄要活到调用方读完流为止
    yauzl.open(archivePath, { lazyEntries: true, autoClose: false }, (err, zip) => {
      if (err) return reject(err)

      let settled = false

      const fail = (e) => {
        if (settled) return
        settled = true
        try { zip.close() } catch (_) {}
        reject(e)
      }

      zip.on('entry', (entry) => {
        if (entry.fileName !== entryName) return zip.readEntry()

        zip.openReadStream(entry, (streamErr, stream) => {
          if (streamErr) return fail(streamErr)
          if (settled) return stream.destroy()
          settled = true
          // 流读完后释放归档句柄
          stream.on('close', () => { try { zip.close() } catch (_) {} })
          stream.on('error', () => { try { zip.close() } catch (_) {} })
          resolve(stream)
        })
      })

      zip.on('end', () => fail(new Error(`Entry not found in archive: ${entryName}`)))
      zip.on('error', fail)
      zip.readEntry()
    })
  })
}

/**
 * 读取单个条目的前 n 个字节（用于魔数嗅探）。
 * @param {string} archivePath 归档绝对路径
 * @param {string} entryName 条目名
 * @param {number} n 读取字节数
 * @returns {Promise<Buffer>}
 */
async function readEntryHead (archivePath, entryName, n = 32) {
  const stream = await openEntryStream(archivePath, entryName)
  return await new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0)
    stream.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      if (buf.length >= n) {
        stream.destroy()
        resolve(buf.subarray(0, n))
      }
    })
    stream.on('end', () => resolve(buf))
    stream.on('error', reject)
  })
}

module.exports = { mediaTypes: ['.zip', '.cbz'], listEntries, openEntryStream, readEntryHead }
