/**
 * RAR/CBR 归档读取器
 *
 * 走官方 unrar 命令行（Debian non-free 的 unrar 包）。
 *
 * 为什么不用别的方案（都是实测踩过的坑）：
 *  - unrar-free：Debian 上它已被改成 libarchive 包装，实测列出 RAR5 时给出的条目是错的
 *    （列出了一个包里根本不存在的文件），会静默读错页，必须避开。
 *  - bsdtar（libarchive）：列出/取页在普通 RAR4/RAR5 上没问题，但明确报
 *    "RAR solid archive support unavailable" —— solid 压缩的 cbr 在野生资源里很常见。
 *  - node-unrar-js：能力够（支持 solid/RAR5），但把整包读进 WASM 内存，
 *    按页读取时内存开销不可接受，仅作最后兜底。
 *
 * 命令约定（实测通过）：
 *  列表  unrar lb <archive>            每行一个条目名，输出干净
 *  取页  unrar p -inul <archive> <entry>  stdout 为纯文件数据，消息被 -inul 抑制
 *  注意  lb 不能加 -inul，否则连列表本身也被抑制掉（会得到空输出）
 */
const { spawn } = require('child_process')
const { logger } = require('../../loaders/logger')

const UNRAR_BIN = process.env.TEEMII_UNRAR_BIN || 'unrar'

/** 探测 unrar 是否可用（启动时调用一次，用于给出明确提示） */
function checkSupport () {
  return new Promise((resolve) => {
    const p = spawn(UNRAR_BIN, ['-inul'])
    p.on('error', () => resolve(false))
    p.on('close', () => resolve(true))
  })
}

/**
 * 列出归档内所有条目。
 * @param {string} archivePath 归档绝对路径
 * @returns {Promise<Array<{name: string, size: number|null}>>}
 */
function listEntries (archivePath) {
  return new Promise((resolve, reject) => {
    const p = spawn(UNRAR_BIN, ['lb', archivePath])
    let out = ''
    let err = ''

    p.stdout.on('data', (d) => { out += d.toString('utf8') })
    p.stderr.on('data', (d) => { err += d.toString('utf8') })
    p.on('error', (e) => reject(e.code === 'ENOENT'
      ? new Error(`rar 读取需要官方 unrar，未找到可执行文件 '${UNRAR_BIN}'`)
      : e))

    p.on('close', (code) => {
      const names = out.split('\n').map(s => s.trim()).filter(s => s && !s.endsWith('/'))
      if (code !== 0 && names.length === 0) {
        return reject(new Error(`unrar lb failed (${code}): ${err.trim() || out.trim()}`))
      }
      resolve(names.map(name => ({ name, size: null })))
    })
  })
}

/**
 * 打开单个条目的数据流（unrar 子进程的 stdout）。
 * @param {string} archivePath 归档绝对路径
 * @param {string} entryName 条目名
 * @returns {Promise<import('stream').Readable>}
 */
function openEntryStream (archivePath, entryName) {
  return new Promise((resolve, reject) => {
    // 不用 shell，参数以数组传递；归档名可能以 - 开头，用 -- 终止开关解析
    const p = spawn(UNRAR_BIN, ['p', '-inul', '--', archivePath, entryName])

    p.on('error', (e) => reject(e.code === 'ENOENT'
      ? new Error(`rar 读取需要官方 unrar，未找到可执行文件 '${UNRAR_BIN}'`)
      : e))

    // 一旦 stderr 有内容说明取页失败，但要在流真正结束时才能确定
    let stderr = ''
    p.stderr.on('data', (d) => { stderr += d.toString('utf8') })

    p.on('close', (code) => {
      if (code !== 0) {
        logger.warn(`unrar p 退出码 ${code} (${entryName}): ${stderr.trim().slice(0, 200)}`)
        if (!p.stdout.readableEnded) p.stdout.destroy(new Error(`unrar p failed (${code})`))
      }
    })

    resolve(p.stdout)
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

module.exports = {
  mediaTypes: ['.rar', '.cbr'],
  checkSupport,
  listEntries,
  openEntryStream,
  readEntryHead
}
