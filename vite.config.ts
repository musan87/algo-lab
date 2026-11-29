import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 单文件构建：所有 js/css 内联进 index.html，双击即开、断网可用
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    target: 'es2020',
    assetsInlineLimit: 100 * 1024 * 1024,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 5000,
  },
  // host 显式绑定 IPv4：Windows 下 localhost 默认解析到 ::1，会导致 127.0.0.1 不可达
  server: { port: 3200, strictPort: true, host: '127.0.0.1' },
})
