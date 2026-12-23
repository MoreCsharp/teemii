// libvips 的向量化(SIMD)重采样在本机 CPU 上会输出全白图像（sharp 0.33.1 自带 libvips 8.15）。
// 实测：resize 纯色图 -> 均值 [255,255,255]；加上 VIPS_NOVECTOR=1 -> 正确 [47,90,160]。
// 必须在 sharp 被 require 之前设置，故放在入口第一行。
process.env.VIPS_NOVECTOR = process.env.VIPS_NOVECTOR || '1'

require('dotenv').config()
const loaders = require('./src/loaders/index.js')
const fs = require('fs')
const path = require('path')
const { configManager } = require('./src/loaders/configManager.js')
const { startDatabase, createDefaultJobs } = require('./src/services/setupService')
const { logger } = require('./src/loaders/logger')
const { backup } = require('./src/services/backupService')
const { LOGS_DIR } = require('./src/loaders/configManager')

async function startServer () {
  try {
    await configManager.loadConfig()
    await logger.initialize(LOGS_DIR)

    const packageJsonPath = path.join(__dirname, 'package.json')
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, { encoding: 'utf8' }))
    const version = packageJson.version
    const name = packageJson.name
    const author = packageJson.author

    await backup()

    await loaders.load()
    const dbReady = await startDatabase({ path: configManager.get('databasePath') })
    if (!dbReady) {
      console.error('Database is not ready')
    } else {
      await createDefaultJobs()
    }

    logger.log('-----------------------------------')
    logger.log(`${name} v${version} (c) ${author}`)
    logger.log(`Environment: ${process.env.NODE_ENV}`)
    logger.log('server started successfully')
    logger.log('-----------------------------------')
  } catch (e) {
    // reporter.captureException(e)
    logger.error({ err: e }, 'Failed to start the server:')
  }
}

process.on('unhandledRejection', (reason, promise) => {
  // reporter.captureException(reason)
  console.error('Unhandled Rejection at:', promise, 'reason:', reason)
})

startServer().catch(error => {
  // reporter.captureException(error)
  console.error('Unhandled error occurred during server start:', error)
})
