import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => ({
  esbuild: { jsx: 'automatic' },
  server: {
    proxy: {
      '/api': {
        target: loadEnv(mode, process.cwd(), '').TRIPPLAN_BACKEND_URL || 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/api(?=\/|$)/, ''),
      },
    },
  },
}))
