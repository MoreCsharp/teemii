/**
 * 7Z/CB7 归档读取器
 *
 * 外部工具优先顺序：7z / 7zz / 7za -> bsdtar（libarchive）
 *  - 7z 系：列表用 `7z l -slt <archive>`（输出带 Path/Size/Attributes 等字段，解析稳定）；
 *    取页用 `7z e -so <archive> <entry>`（stdout 为纯文件数据；`-pn` 禁用密码提示，防止交互卡死）。
 *  - bsdtar 兜底：Debian 自带的 bsdtar 基于 libarchive，7z 支持通常已编译进来。
 *    列表 `bsdtar -tf <archive>` 只有名字（size 为 null），取页 `bsdtar -xOf <archive> <entry>`。
 *    注意 bsdtar 的 7z 支持不是所有发行版都有，所以只在 7z 不可用时才用它，
 *    并且真正用之前先探测一次能力。
 *  - 两者都没有时抛出可读错误（提示安装命令），不要静默读错。
 *
 * 与 rarReader 一样：所有子进程经信号量限流（默认 4，TEEMII_7Z_CONCURRENCY 覆盖），
 * 返回流被提前 close/destroy 时主动 kill 子进程并归还槽位。
 */
const { spawn } = require('child_process')
const { logger } = require('../../loaders/logger')

const SEVEN_ZIP_CANDIDATES = [
  process.env.TEEMII_7Z_BIN,
  '7z',
  '7zz',
  '7za'
].filter(Boolean)

const BSDTAR_BIN = process.env.TEEMII_BSDTAR_BIN || 'bsdtar'

/** 并发上限（默认 4，可用 TEEMII_7Z_CONCURRENCY 覆盖） */
function resolveConcurrency () {
  const raw = Number(process.env.TEEMII_7Z_CONCURRENCY)
  if (!Number.isFinite(raw) || raw < 1) return 4
  return Math.floor(raw)
}

/** 极简 FIFO 信号量，release 幂等 */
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
        next()
      } else {
        this.active--
      }
    }
  }
}

let semaphore = null
function getSemaphore () {
  if (!semaphore) semaphore = new Semaphore(resolveConcurrency())
  return semaphore
}

/** 跑一个命令，收集 stdout/stderr 与退出码（经信号量限流） */
async function execFile (bin, args, { maxBuffer = 64 * 1024 * 1024 } = {}) {
  const release = await getSemaphore().acquire()
  try {
    return await new Promise((resolve, reject) => {
      let proc
      try {
        proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
      } catch (e) {
        return reject(e)
      }
      const out = []
      let outLen = 0
      let err = ''
      let settled = false
      const done = (fn, arg) => {
        if (settled) return
        settled = true
        fn(arg)
      }
      proc.stdout.on('data', (d) => {
        outLen += d.length
        if (outLen > maxBuffer) {
          try { proc.kill('SIGKILL') } catch (_) {}
          return done(reject, new Error(`${bin} 输出超过 ${maxBuffer} 字节上限`))
        }
        out.push(d)
      })
      proc.stderr.on('data', (d) => { err += d.toString('utf8') })
      proc.on('error', (e) => done(reject, e))
      proc.on('close', (code) => {
        done(resolve, { code, stdout: Buffer.concat(out), stderr: err })
      })
    })
  } finally {
    release()
  }
}

/** 命令是否存在（不依赖 shell 的 which） */
async function probeBinary (bin, args = ['--help']) {
  try {
    const p = spawn(bin, args, { stdio: 'ignore' })
    return await new Promise((resolve) => {
      p.on('error', () => resolve(false))
      p.on('close', () => resolve(true))
    })
  } catch (_) {
    return false
  }
}

/** 解析 `7z l -slt` 输出为条目列表 */
function parseSlt (text) {
  const entries = []
  let cur = null
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    if (/^--$/.test(line)) {
      // 分隔线：归档头信息结束 / 条目块之间
      continue
    }
    const m = line.match(/^([A-Za-z][A-Za-z0-9 ]*?) = (.*)$/)
    if (!m) continue
    const key = m[1].trim()
    const value = m[2]
    if (key === 'Path') {
      if (cur) entries.push(cur)
      cur = { name: value, size: null, isDir: false }
    } else if (cur && key === 'Size') {
      const n = Number(value)
      cur.size = Number.isFinite(n) ? n : null
    } else if (cur && key === 'Attributes') {
      // 目录首字符是 D（drwxr-xr-x）
      cur.isDir = /^D/.test(value)
    } else if (cur && key === 'Folder') {
      if (value === '+') cur.isDir = true
    }
  }
  if (cur) entries.push(cur)
  // 7z 在块开头会输出归档本身的 Path（例如 "Listing archive: ..." 之外的第一段），
  // 其 Attributes 不是 D 也不是文件；靠 size/isDir 粗筛掉明显不是条目的记录
  return entries
}

/** 探测可用的 7z 实现 */
let backendCache = null
async function detectBackend () {
  if (backendCache) return backendCache

  for (const bin of SEVEN_ZIP_CANDIDATES) {
    /* eslint-disable no-await-in-loop */
    if (await probeBinary(bin, ['i'])) {
      backendCache = { kind: '7z', bin }
      return backendCache
    }
    /* eslint-enable no-await-in-loop */
  }

  if (await probeBinary(BSDTAR_BIN, ['--version'])) {
    backendCache = { kind: 'bsdtar', bin: BSDTAR_BIN }
    return backendCache
  }

  backendCache = null
  return null
}

/** 清空探测缓存（测试/替换工具后调用） */
function resetBackendCache () {
  backendCache = null
}

async function requireBackend () {
  const backend = await detectBackend()
  if (!backend) {
    throw new Error(
      '7z/cb7 读取需要系统安装 7z（如 Debian/Ubuntu: apt install 7zip 或 p7zip-full），' +
      `或提供支持 7z 的 bsdtar（当前未检测到 '${BSDTAR_BIN}'）`
    )
  }
  return backend
}

/** 探测工具是否可用（给启动日志用） */
async function checkSupport () {
  return (await detectBackend()) !== null
}

/**
 * 列出归档内所有条目。
 * @param {string} archivePath
 * @returns {Promise<Array<{name: string, size: number|null}>>}
 */
async function listEntries (archivePath) {
  const backend = await requireBackend()
  const args = backend.kind === '7z'
    ? ['l', '-slt', '-pdummy', '--', archivePath]
    : ['-tf', archivePath]

  const res = await execFile(backend.bin, args)
  if (res.code !== 0) {
    const msg = res.stderr.toString('utf8').trim() || res.stdout.toString('utf8').trim()
    throw new Error(`${backend.bin} 列出 7z 失败 (${res.code}): ${msg.slice(0, 300)}`)
  }

  const text = res.stdout.toString('utf8')
  if (backend.kind === '7z') {
    return parseSlt(text)
      .filter(e => e.name && !e.isDir && !e.name.endsWith('/'))
      .map(e => ({ name: e.name, size: e.size }))
  }

  return text
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(s => s && !s.endsWith('/'))
    .map(name => ({ name, size: null }))
}

/**
 * 打开单个条目的数据流（外部工具子进程的 stdout）。
 * 与 rarReader 相同的“槽位租约”语义：流关闭/销毁时主动 kill 子进程并归还槽位。
 *
 * @param {string} archivePath
 * @param {string} entryName
 * @returns {Promise<import('stream').Readable>}
 */
async function openEntryStream (archivePath, entryName) {
  const backend = await requireBackend()
  const release = await getSemaphore().acquire()

  return await new Promise((resolve, reject) => {
    const args = backend.kind === '7z'
      ? ['e', '-so', '-pn', '--', archivePath, entryName]
      : ['-xOf', archivePath, entryName]

    let proc
    try {
      proc = spawn(backend.bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      release()
      return reject(e)
    }

    let resolved = false
    let finished = false
    let streamClosed = false
    let slotReleased = false
    let stderr = ''

    const releaseSlot = () => {
      if (slotReleased) return
      slotReleased = true
      release()
    }
    const maybeRelease = () => {
      if (finished && streamClosed) releaseSlot()
    }
    const killChild = () => {
      if (proc.exitCode !== null || proc.signalCode !== null) return
      try { proc.kill('SIGTERM') } catch (_) {}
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
      if (!resolved) {
        resolved = true
        try { stream.destroy() } catch (_) {}
        releaseSlot()
        reject(e)
      } else {
        try { stream.destroy(e) } catch (_) {}
        releaseSlot()
      }
    })

    proc.stderr.on('data', (d) => { stderr += d.toString('utf8') })

    proc.on('close', (code) => {
      finished = true
      if (code !== 0) {
        logger.warn(`${backend.bin} 取页退出码 ${code} (${entryName}): ${stderr.trim().slice(0, 200)}`)
        if (!stream.readableEnded && !streamClosed) {
          try { stream.destroy(new Error(`${backend.bin} 取页失败 (${code})`)) } catch (_) {}
        }
      }
      maybeRelease()
    })

    stream.once('end', () => {
      streamClosed = true
      maybeRelease()
    })
    stream.once('close', () => {
      if (!streamClosed) {
        streamClosed = true
        killChild()
      }
      maybeRelease()
    })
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
 * 读取单个条目的前 n 个字节。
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
  mediaTypes: ['.7z', '.cb7'],
  checkSupport,
  detectBackend,
  resetBackendCache,
  listEntries,
  openEntryStream,
  readEntryHead,
  getSemaphore,
  Semaphore
}
