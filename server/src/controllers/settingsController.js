const schedulerManager = require('../libra/schedulers/SchedulerManager')
const { logger } = require('../loaders/logger')
let setupService = null
try {
  setupService = require('../services/setupService')
} catch (e) {
  logger.warn({ err: e }, 'setupService 不可用，设置页不显示本地扫描定时任务')
}

module.exports = class SettingsController {
  /**
   * Handle requests to get the list of schedulers.
   *
   * @param {object} req - The request object.
   * @param {object} res - The response object to send the schedulers data.
   */
  async getSchedulers (req, res) {
    try {
      const schedulers = schedulerManager.listSchedulers()

      const schedulersSerializable = Object.entries(schedulers).reduce((acc, [key, scheduler]) => {
        acc[key] = {
          name: scheduler?.name,
          cronPattern: scheduler?.cronPattern,
          lastRun: scheduler?.lastRun,
          nextRun: scheduler?.getNextRun ? scheduler.getNextRun() : undefined,
          lastLog: scheduler?.queue?.lastProcessedMessage
        }
        return acc
      }, {})

      // 本地库目录扫描是内置 CronJob（不走 SchedulerManager），单独补进去
      try {
        if (setupService && typeof setupService.getLocalScanSchedulerInfo === 'function') {
          const localScan = setupService.getLocalScanSchedulerInfo()
          if (localScan) {
            schedulersSerializable[localScan.name || 'localScanScheduler'] = {
              name: localScan.name || 'localScanScheduler',
              cronPattern: localScan.cronPattern,
              lastRun: localScan.lastRun,
              nextRun: localScan.nextRun,
              lastLog: undefined
            }
          }
        }
      } catch (e) {
        logger.warn({ err: e }, 'Failed to get localScanScheduler info')
      }

      res.status(200).json(schedulersSerializable)
    } catch (e) {
      logger.error({ err: e }, 'Failed to get schedulers')
      // Send a generic error message
      res.status(500).send('Unable to retrieve scheduler information')
    }
  }
}
