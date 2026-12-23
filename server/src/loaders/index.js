const { logger } = require('./logger.js')
const ExpressLoader = require('./express.js')
const { socketIOLoader } = require('./socketio')
const { configManager } = require('./configManager')

/**
 * 加载器入口。
 *
 * 本地库改造后不再加载任何外部依赖：
 *  - 移除 agents（外部源站适配器）
 *  - 移除 realm（上游 MongoDB Atlas 云同步，该服务早已下线）
 *  - 移除 reporter（Sentry 遥测上报）
 *  - 移除 openai（原用于 AI 推荐）
 */
async function load () {
  try {
    logger.info('✓ Config Initialized. Setup completed: ' + configManager.setupCompleted)

    const express = new ExpressLoader()
    logger.info({ express: express.App }, '✓ Express Initialized')

    // 单端口托管：Socket.IO 复用 Express 的 httpServer（除非显式配置了不同的 SOCKET_IO_PORT）
    socketIOLoader.initialize(express.httpServer)
  } catch (e) {
    logger.error({ err: e }, 'Principal loader face an issue.')
    throw e
  }
}

module.exports = { load }
