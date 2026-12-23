import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import process from 'node:process'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.API_PROXY_TARGET || 'http://127.0.0.1:5000'
  const proxy = { '/api': target, '/hello': target }
  return { plugins: [react()], server: { proxy }, preview: { proxy } }
})
