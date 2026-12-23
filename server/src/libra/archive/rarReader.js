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
 *
 * 并发控制（本地库直读场景下，前端一次浏览会并发请求多页缩略图/首页）：
 *  - 打开大 CBR 时若不加限制，一次可以瞬间拉起上百个 unrar 进程把机器拖死。
 *    所有子进程调用统一经信号量限流，默认上限 4，可用 TEEMII_UNRAR_CONCURRENCY 覆盖。
 *  - 槽位在“子进程退出 + 流关闭”后才归还；调用方提前 close/destroy 返回流时，
 *    主动 kill 子进程并归还槽位，避免僵尸进程和槽位泄漏。
 */
const { spawn } = require('child_process')
const { logger } = require('../../loaders/logger')

const UNRAR_BIN = process.env.TEEMII_UNRAR_BIN || 'unrar'

/** 并发上限（默认 4，可用 TEEMII_UNRAR_CONCURRENCY 覆盖；非法值回落默认） */
function resolveConcurrency () {
  const raw = Number(process.env.TEEMII_UNRAR_CONCURRENCY)
  if (!Number.isFinite(raw) || raw < 1) return 4
  return Math.floor(raw)
}

/**
 * 极简 FIFO 信号量。
 *  - acquire() 返回幂等的 release 回调（重复调用不会多还槽位）
 *  - 槽位在 release 时直接转交给下一个等待者，不发散 Promise 链
 */
class Semaphore {
  constructor (max) {
    this.max = Math.max(1, Number(max) || 1)
    this.active = 0
    this.queue = []
  }

  get pending () {
    return this.queue.length
  }

  acquire () {
    if (this.active < this.max) {
      this.active++
      return Promise.resolve(this._makeRelease())
    }
    return new Promise((resolve) => {
      this.queue.push(() => resolve(this._makeRelease()))
    })
  }

  _makeRelease () {
    let released = false
    return () => {
      if (released) return
      released = true
      const next = this.queue.shift()
      if (next) {
        // 槽位直接转交给下一个等待者，active 保持不变
        next()
      } else {
        this.active--
      }
    }
  }
}

/** 全局并发闸门（懒创建，便于 env 在 require 之后再设置） */
let semaphore = null
function getSemaphore () {
  if (!semaphore) semaphore = new Semaphore(resolveConcurrency())
  return semaphore
}

/** 探测 unrar 是否可用（启动时调用一次，用于给出明确提示） */
function checkSupport () {
  return new Promise((resolve) => {
    const p = spawn(UNRAR_BIN, ['-inul'])
    p.on('error', () => resolve(false))
    p.on('close', () => resolve(true))
  })
}

function missingBinaryError (e) {
  if (e && e.code === 'ENOENT') {
    return new Error(`rar 读取需要官方 unrar，未找到可执行文件 '${UNRAR_BIN}'`)
  }
  return e
}

/**
 * 列出归档内所有条目。
 * @param {string} archivePath 归档绝对路径
 * @returns {Promise<Array<{name: string, size: number|null}>>}
 */
async function listEntries (archivePath) {
  const release = await getSemaphore().acquire()
  try {
    return await new Promise((resolve, reject) => {
      const p = spawn(UNRAR_BIN, ['lb', archivePath])
      let out = ''
      let err = ''
      let settled = false

      const done = (fn, arg) => {
        if (settled) return
        settled = true
        fn(arg)
      }

      p.stdout.on('data', (d) => { out += d.toString('utf8') })
      p.stderr.on('data', (d) => { err += d.toString('utf8') })
      p.on('error', (e) => done(reject, missingBinaryError(e)))

      p.on('close', (code) => {
        const names = out.split('\n').map(s => s.trim()).filter(s => s && !s.endsWith('/'))
        if (code !== 0 && names.length === 0) {
          return done(reject, new Error(`unrar lb failed (${code}): ${err.trim() || out.trim()}`))
        }
        done(resolve, names.map(name => ({ name, size: null })))
      })
    })
  } finally {
    release()
  }
}

/**
 * 打开单个条目的数据流（unrar 子进程的 stdout）。
 *
 * 返回的流同时承担“槽位租约”：
 *  - 子进程正常退出 + 流读完 -> 归还槽位
 *  - 调用方提前 close/destroy -> 主动 kill 子进程，等子进程退出后归还槽位
 *  - spawn 失败 / 取页失败 -> 销毁流并归还槽位
 *
 * @param {string} archivePath 归档绝对路径
 * @param {string} entryName 条目名
 * @returns {Promise<import('stream').Readable>}
 */
async function openEntryStream (archivePath, entryName) {
  const release = await getSemaphore().acquire()

  return await new Promise((resolve, reject) => {
    let proc
    try {
      // 不用 shell，参数以数组传递；归档名可能以 - 开头，用 -- 终止开关解析
      proc = spawn(UNRAR_BIN, ['p', '-inul', '--', archivePath, entryName])
    } catch (e) {
      release()
      return reject(missingBinaryError(e))
    }

    let resolved = false // promise 是否已结算
    let finished = false // 子进程是否已退出
    let streamClosed = false // 返回流是否已关闭（读完或提前销毁）
    let slotReleased = false
    let stderr = ''

    const releaseSlot = () => {
      if (slotReleased) return
      slotReleased = true
      release()
    }

    // 子进程退出 + 流关闭，两件事都发生了才能还槽位
    const maybeRelease = () => {
      if (finished && streamClosed) releaseSlot()
    }

    const killChild = () => {
      // 已经退出就什么都不用做
      if (proc.exitCode !== null || proc.signalCode !== null) return
      try { proc.kill('SIGTERM') } catch (_) {}
      // 给 unrar 一点收尾时间，仍不退出就强杀
      const timer = setTimeout(() => {
        try {
          if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL')
        } catch (_) {}
      }, 2000)
      if (timer.unref) timer.unref()
      proc.once('close', () => clearTimeout(timer))
    }

    const stream = proc.stdout

    proc.on('error', (e) => {
      finished = true
      streamClosed = true
      const err = missingBinaryError(e)
      if (!resolved) {
        resolved = true
        try { stream.destroy() } catch (_) {}
        releaseSlot()
        reject(err)
      } else {
        try { stream.destroy(err) } catch (_) {}
        releaseSlot()
      }
    })

    // 一旦 stderr 有内容说明取页失败，但要在流真正结束时才能确定
    proc.stderr.on('data', (d) => { stderr += d.toString('utf8') })

    proc.on('close', (code) => {
      finished = true
      if (code !== 0) {
        logger.warn(`unrar p 退出码 ${code} (${entryName}): ${stderr.trim().slice(0, 200)}`)
        if (!stream.readableEnded && !streamClosed) {
          try { stream.destroy(new Error(`unrar p failed (${code})`)) } catch (_) {}
        }
      }
      maybeRelease()
    })

    // 读完了（正常结束）：不杀子进程，等它自己退出后由 close 归还槽位
    stream.once('end', () => {
      streamClosed = true
      maybeRelease()
    })

    // 流关闭：若子进程尚未退出，说明调用方提前关闭/销毁了流，主动 kill 掉
    stream.once('close', () => {
      if (!streamClosed) {
        streamClosed = true
        killChild()
      }
      maybeRelease()
    })

    // 流报错（例如 unrar 失败时我们 destroy(err)）：同样需要杀掉子进程
    stream.once('error', () => {
      if (!streamClosed) {
        streamClosed = true
        killChild()
      }
      maybeRelease()
    })

    if (!resolved) {
      resolved = true
      resolve(stream)
    }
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
    let settled = false
    const done = (fn, arg) => {
      if (settled) return
      settled = true
      fn(arg)
    }
    stream.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      if (buf.length >= n) {
        try { stream.destroy() } catch (_) {}
        done(resolve, buf.subarray(0, n))
      }
    })
    stream.on('end', () => done(resolve, buf))
    stream.on('close', () => done(resolve, buf))
    stream.on('error', (e) => done(reject, e))
  })
}

module.exports = {
  mediaTypes: ['.rar', '.cbr'],
  checkSupport,
  listEntries,
  openEntryStream,
  readEntryHead,
  getSemaphore,
  Semaphore
}
