const Worker = require('./Worker')
const fs = require('fs')
const { orm } = require('../../loaders/sequelize')
const { logger } = require('../../loaders/logger')
const EntityJobService = require('../services/EntityJobService')

/**
 * Maintenance Job.
 */
class MaintenanceWorker extends Worker {
  processJob (job) {
    logger.info('Processing maintenance job.')
    return MaintenanceWorker.#execute()
  }

  static async #execute () {
    // cleaning jobs
    await EntityJobService.deleteOrphanEntityJobs()
    await EntityJobService.deleteAllJobs('pending')
    await EntityJobService.deleteAllJobs('processing')
    await EntityJobService.deleteAllJobs('backlog')

    // cleanup files
    await MaintenanceWorker.#cleanupFiles()

    // reset state of chapters that are staled (state 1 or 2) since 10 minutes
    const staleBefore = new Date(new Date() - 10 * 60 * 1000)
    await orm.chapter.update(
      { state: 0 },
      {
        where: {
          state: [1, 2],
          updatedAt: {
            [orm.Sequelize.Op.lt]: staleBefore
          }
        }
      }
    )
  }

  /**
   * 检查磁盘上的文件/归档是否还存在。
   *
   * 直读式记录（archivePath 非空）的 path 形如 "/xxx/vol1.cbz#001.jpg"，
   * 直接 existsSync(path) 永远为 false，因此必须检查 archivePath。
   * 按归档去重后逐个同步检查（existsSync 是同步的），避免原来 forEach 未 await
   * 造成的 N 个并发 UPDATE 打爆 SQLite。
   */
  static async #cleanupFiles () {
    const files = await orm.file.findAll({
      attributes: ['id', 'path', 'archivePath'],
      raw: true
    })

    // 启用中的扫描目录：只有属于启用目录的归档才允许被“复活”。
    // 已移除目录的漫画即使磁盘文件还在，也必须保持隐藏。
    let enabledRoots = []
    try {
      const roots = await orm.sourceRoot.findAll({ where: { enabled: true }, raw: true })
      enabledRoots = roots.map(r => r.path).filter(Boolean)
    } catch (e) {
      logger.warn({ err: e }, 'Maintenance: 读取扫描目录失败，跳过直读归档复位')
    }

    // 属于启用目录的归档路径集合（按 archiveState.rootPath 归属判断）
    const liveArchivePaths = new Set()
    if (enabledRoots.length) {
      try {
        const states = await orm.archiveState.findAll({
          attributes: ['path', 'rootPath'],
          raw: true
        })
        for (const st of states) {
          if (st.path && enabledRoots.includes(st.rootPath)) liveArchivePaths.add(st.path)
        }
      } catch (e) {
        logger.warn({ err: e }, 'Maintenance: 读取归档状态失败')
      }
    }

    const archiveExists = new Map()
    const archiveGone = new Set()
    const plainPresent = []
    const plainGone = []

    // 直读式记录：只处理「属于启用目录 / 已不存在于任何启用目录」的归档，
    // 其余（已移除目录但磁盘文件还在）一律不碰，交由下面的 missing 逻辑强制保持隐藏。
    const archiveGoneOutside = new Set()

    for (const F of files) {
      if (F.archivePath) {
        let ok = archiveExists.get(F.archivePath)
        if (ok === undefined) {
          try {
            ok = fs.existsSync(F.archivePath)
          } catch (e) {
            ok = false
          }
          archiveExists.set(F.archivePath, ok)
          if (!ok) archiveGone.add(F.archivePath)
        }
        // 不属于任何启用目录：不能复活
        if (!liveArchivePaths.has(F.archivePath)) {
          archiveGoneOutside.add(F.archivePath)
        }
        continue
      }
      if (F.path && !F.path.includes('#') && fs.existsSync(F.path)) {
        plainPresent.push(F.id)
      } else {
        plainGone.push(F.id)
      }
    }

    // 旧落盘式记录：文件存在 -> 复位 isDeleted；文件消失 -> 标记 isDeleted
    if (plainPresent.length) {
      await orm.file.update(
        { isDeleted: 0, isMissing: false },
        { where: { id: plainPresent } }
      )
    }
    if (plainGone.length) {
      await orm.file.update(
        { isDeleted: 1 },
        { where: { id: plainGone } }
      )
    }

    // 直读式记录：归档消失（磁盘不存在 或 不属于任何启用目录）-> isMissing: true / isDeleted: 1
    const hiddenArchivePaths = Array.from(new Set([...archiveGone, ...archiveGoneOutside]))
    if (hiddenArchivePaths.length) {
      await orm.file.update(
        { isMissing: true, isDeleted: 1 },
        { where: { archivePath: hiddenArchivePaths } }
      )
      // 对应章节也要标 isDeleted 并重算 chapterCount
      await MaintenanceWorker.#markChaptersDeletedForArchives(hiddenArchivePaths)
    }

    // 只有“属于启用目录且磁盘上确实存在”的直读归档才复位
    const liveArchivePathsArr = Array.from(liveArchivePaths).filter(p => archiveExists.get(p) === true)
    if (liveArchivePathsArr.length) {
      await orm.file.update(
        { isDeleted: 0, isMissing: false },
        { where: { archivePath: liveArchivePathsArr } }
      )
    }
  }

  /**
   * 直读归档被隐藏后，同步把仅属于这些归档的章节标 isDeleted，并重算漫画章节数。
   * @param {string[]} archivePaths
   */
  static async #markChaptersDeletedForArchives (archivePaths) {
    if (!archivePaths || !archivePaths.length) return
    const pages = await orm.file.findAll({
      attributes: ['chapterId', 'mangaId'],
      where: { archivePath: archivePaths },
      raw: true
    })
    if (!pages.length) return

    const chapterIds = [...new Set(pages.map(p => p.chapterId).filter(Boolean))]
    const mangaIds = [...new Set(pages.map(p => p.mangaId).filter(Boolean))]

    for (const cid of chapterIds) {
      /* eslint-disable no-await-in-loop */
      const alive = await orm.file.count({ where: { chapterId: cid, isMissing: false } })
      if (alive === 0) {
        await orm.chapter.update(
          { isDeleted: true, updatedAt: new Date() },
          { where: { id: cid } }
        )
      }
      /* eslint-enable no-await-in-loop */
    }

    for (const mid of mangaIds) {
      /* eslint-disable no-await-in-loop */
      const chapterCount = await orm.chapter.count({ where: { mangaId: mid, isDeleted: false } })
      await orm.manga.update({ chapterCount, updatedAt: new Date() }, { where: { id: mid } })
      /* eslint-enable no-await-in-loop */
    }
  }
}

module.exports = MaintenanceWorker
