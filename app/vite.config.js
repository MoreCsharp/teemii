import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'
import dotenv from 'dotenv'
dotenv.config()

// 开发(server)与生产预览(preview)共用同一套后端代理配置
// 注意：默认值走 localhost，可用 VITE_API_HOST / VITE_SOCKET_IO_URL 覆盖
const apiTarget = process.env.VITE_API_HOST || 'http://localhost:3000'
const socketTarget = process.env.VITE_SOCKET_IO_URL || 'http://localhost:1555'

const proxy = {
  '/api': {
    target: apiTarget,
    changeOrigin: true
  },
  '/socket.io': {
    target: socketTarget,
    ws: true,
    changeOrigin: true
  }
}

export default {
  preview: {
    port: process.env.VITE_APP_PORT || 8080,
    // 必须显式监听所有网卡，否则默认只绑 ::1，局域网访问不到
    host: true,
    // preview 默认不带代理，构建产物要连后端必须显式声明
    proxy
  },
  server: {
    port: process.env.VITE_APP_PORT,
    host: true,
    proxy
  },
  resolve: {
    // eslint-disable-next-line no-undef
    alias: [{ find: '@', replacement: resolve(__dirname, './src') }]
  },
  build: {
    rollupOptions: {
      output: {
        format: 'es'
      }
    }
  },
  plugins: [vue()]
}
