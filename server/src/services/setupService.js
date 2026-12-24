const { ormConnect, ormSync, ormMarkAllMigrationsApplied } = require('../loaders/orm')
const { logger } = require('../loaders/logger')
const os = require('./osService')
const path = require('path')
const queueManager = require('../libra/queues/QueueManager')
const MaintenanceWorker = require('../libra/workers/MaintenanceWorker')
const ComputeReadingWorker = require('../libra/workers/ComputeReadingWorker')
const { QueueMode } = require('../libra/queues/Queue')
const { configManager, BACKUP_DIR, LOGS_DIR, CONFIG_DIR, TEMP_DIR, SQLITE_DIR, MEDIAS_DIR } = require('../loaders/configManager')
const libraryScan = require('./libraryScanService')
const { CronJob } = require('cron')

/** 本地库定时扫描（增量，开销很小；具体间隔可后续做成偏好项） */
const LOCAL_SCAN_CRON = process.env.TEEMII_SCAN_CRON || '*/10 * * * *'
let localScanJob = null

function startLocalScanScheduler () {
  if (localScanJob) return localScanJob
  localScanJob = new CronJob(LOCAL_SCAN_CRON, async () => {
    try {
      if (libraryScan.isRunning()) return
      const result = await libraryScan.scanAll({ onlyAuto: true })
      if (result.imported || result.missing) {
        logger.info(`本地库: 定时扫描完成，新增 ${result.imported}，跳过 ${result.skipped}，失败 ${result.failed}，消失 ${result.missing}`)
      }
    } catch (e) {
      logger.error({ err: e }, '本地库: 定时扫描出错')
    }
  }, null, true)
  logger.info(`本地库: 定时扫描已启动，cron = ${LOCAL_SCAN_CRON}`)
  return localScanJob
}

/**
 * 给设置页用的定时扫描任务信息（与 SchedulerManager 返回结构对齐）。
 */
function getLocalScanSchedulerInfo () {
  let nextRun = null
  try {
    if (localScanJob) {
      nextRun = typeof localScanJob.nextDate === 'function'
        ? localScanJob.nextDate().toJSDate()
        : localScanJob.nextDate
    }
  } catch (e) {
    nextRun = null
  }
  return {
    name: 'localScanScheduler',
    cronPattern: LOCAL_SCAN_CRON,
    lastRun: localScanJob?.lastDate ? localScanJob.lastDate() : null,
    nextRun
  }
}

async function createDefaultJobs () {
  try {
    const computeReadJob = {
      for: 'computeReadingQueue',
      options: {
        maxRetries: 1,
        retryInterval: 1000 * 5, // 5 seconds
        timeout: 1000 * 60 * 10 // 10 minutes
      },
      payload: {},
      entityId: null
    }

    const maintenanceJob = {
      for: 'maintenanceQueue',
      options: {
        maxRetries: 1,
        retryInterval: 1000 * 5, // 5 seconds
        timeout: 1000 * 60 * 10 // 10 minutes
      },
      payload: {},
      entityId: null
    }

    // workers
    const maintenanceWorker = new MaintenanceWorker('MaintenanceWorker')
    const computeReadingWorker = new ComputeReadingWorker('ComputeReadingWorker')

    // queues
    await queueManager.setupQueueWithSchedulerWithJob('maintenanceQueue', maintenanceWorker, 'maintenanceScheduler', '*/11 * * * *', maintenanceJob)
    await queueManager.setupQueueWithSchedulerWithJob('computeReadingQueue', computeReadingWorker, 'computeReadingScheduler', '*/9 * * * *', computeReadJob)

    await queueManager.runImmediateJob('maintenanceQueue', maintenanceJob)

    // 本地库：目录扫描定时任务（手动触发走 /api/v1/library/scan）
    startLocalScanScheduler()
  } catch (e) {
    logger.error({ err: e }, 'createDefaultJobs error')
    throw e
  }
}

async function createStorage (options) {
  if (!options.path) {
    throw Error('No storage path provided')
  }
  try {
    const publicStorage = path.join(process.cwd(), 'public')
    configManager.set('publicStorage', publicStorage)

    await os.mkdir(options.path)
    await os.mkdir(path.join(options.path, 'mangas'))
    await os.mkdir(path.join(options.path, 'covers'))
    await os.mkdir(path.join(options.path, 'posters'))
    await os.mkdir(path.join(options.path, 'banners'))
    await os.mkdir(path.join(options.path, 'chapter-covers'))

    await os.mkdir(BACKUP_DIR)
    await os.mkdir(LOGS_DIR)
    await os.mkdir(CONFIG_DIR)
    await os.mkdir(TEMP_DIR)

    logger.info('✓ Storage Initialized')
  } catch (e) {
    logger.error({ err: e }, 'setupStorage error')
    throw e
  }
}

async function checkValidPath (options) {
  if (!options.path) {
    throw Error('No path provided')
  }
  let success = false
  try {
    // try to create the folder and delete it
    await os.mkdir(options.path)
    await os.rmdir(options.path)
    success = true
    return success
  } catch (e) {
    logger.error({ err: e }, 'checkValidPath error')
    throw e
  }
}

async function createDatabase (options) {
  if (!options.path) {
    throw Error('No database path provided')
  }
  try {
    await ormConnect(options.path)
    await ormSync()
    await ormMarkAllMigrationsApplied()
    logger.info('✓ Database Initialized')
    return true
  } catch (error) {
    console.error('createDatabase error', error)
    throw error
  }
}

/**
 * 首次启动自动初始化（无需前端向导）：
 * 创建数据目录、初始化 SQLite 数据库、生成加密密钥并落盘默认配置。
 */
async function autoInitialize () {
  const services = require('./index')

  await os.mkdir(SQLITE_DIR)
  await createStorage({ path: MEDIAS_DIR })
  configManager.set('storagePath', MEDIAS_DIR)

  const dbFullPath = path.join(SQLITE_DIR, 'teemii.db')
  await createDatabase({ path: dbFullPath })
  configManager.set('databasePath', dbFullPath)

  await configManager.loadSecretKey()
  await services.preferences.initializeUserPreferences()
  await configManager.saveConfig()
  configManager.setSetupCompleted(true)

  logger.info('✓ First launch auto-initialization completed')
  return true
}

async function startDatabase (options) {
  if (!options.path) {
    logger.warn('No database path provided')
    logger.warn('if it\'s the first launch, consider it as normal')
    return false
  }
  try {
    await ormConnect(options.path)
    logger.info('✓ Database Initialized')
    return true
  } catch (e) {
    logger.error({ err: e }, 'loadDatabase error')
    throw e
  }
}

module.exports = {
  createStorage,
  createDatabase,
  startDatabase,
  autoInitialize,
  createDefaultJobs,
  checkValidPath,
  getLocalScanSchedulerInfo
}
