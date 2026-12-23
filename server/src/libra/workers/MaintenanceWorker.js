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

    const archiveExists = new Map()
    const archiveGone = new Set()
    const plainPresent = []
    const plainGone = []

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

    // 直读式记录：归档消失的标记 isMissing；归档仍存在的复位 isDeleted/isMissing
    const goneArchivePaths = Array.from(archiveGone)
    if (goneArchivePaths.length) {
      await orm.file.update(
        { isMissing: true },
        { where: { archivePath: goneArchivePaths } }
      )
    }

    const liveArchiveWhere = {
      archivePath: {
        [orm.Sequelize.Op.ne]: null,
        ...(goneArchivePaths.length ? { [orm.Sequelize.Op.notIn]: goneArchivePaths } : {})
      }
    }
    await orm.file.update(
      { isDeleted: 0, isMissing: false },
      { where: liveArchiveWhere }
    )
  }
}

module.exports = MaintenanceWorker
