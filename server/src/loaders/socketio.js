const express = require('express')
const { createServer } = require('http')
const { Server } = require('socket.io')
const { logger } = require('./logger')
const cors = require('cors')

class SocketIOLoader {
  constructor () {
    this.app = express()
    this.app.use(cors())
  }

  emit (event, data) {
    this.io.compress(true).emit(event, data)
  }

  get socket () {
    return this.io
  }

  /**
   * 初始化 Socket.IO。
   *
   * 默认单端口托管：复用 Express 的 httpServer（EXPRESS_PORT），与 /api、前端静态资源同端口。
   * 若显式设置了不同的 SOCKET_IO_PORT（且不等于 EXPRESS_PORT），保持旧行为单独监听。
   *
   * @param {import('http').Server} [sharedHttpServer] Express 创建并已监听的 http server
   */
  initialize (sharedHttpServer) {
    logger.info({ cors: process.env.CORS_ORIGIN }, 'SocketIOLoader: initializing')

    const socketPort = process.env.SOCKET_IO_PORT ? String(process.env.SOCKET_IO_PORT) : null
    const expressPort = String(process.env.EXPRESS_PORT || 3000)
    const useShared = !!sharedHttpServer && (!socketPort || socketPort === expressPort)

    if (useShared) {
      this.httpServer = sharedHttpServer
      this.io = new Server(this.httpServer, {
        cors: {
          origin: '*',
          methods: ['GET', 'POST']
        }
      })
      logger.info(`Socket.io 复用 Express 端口 ${expressPort}`)
    } else {
      this.httpServer = createServer(this.app)
      this.io = new Server(this.httpServer, {
        cors: {
          origin: '*',
          methods: ['GET', 'POST']
        }
      })
      const PORT = socketPort || expressPort
      try {
        this.httpServer.listen(PORT, '0.0.0.0', () => {
          logger.info(`Socket.io server listening on port ${PORT}`)
        })
      } catch (e) {
        logger.error({ err: e })
      }
    }

    this.io.on('connection', (socket) => {
      logger.trace('SocketIO: connection')
      socket.on('disconnect', () => {
        logger.trace('client disconnected')
      })
    })
  }
}

const socketIOLoader = new SocketIOLoader()

module.exports = { socketIOLoader }
