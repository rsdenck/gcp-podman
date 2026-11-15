import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/app/',
  build: {
    outDir: '../containers/gcp-sim-web/static/app',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: undefined
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
      '/health': 'http://localhost:8080',
      '/compute': 'http://localhost:8080',
      '/storage': 'http://localhost:8080',
      '/container': 'http://localhost:8080',
      '/bigquery': 'http://localhost:8080',
      '/aiplatform': 'http://localhost:8080',
      '/v2': 'http://localhost:8080',
      '/iam': 'http://localhost:8080',
      '/billing': 'http://localhost:8080',
      '/cloudresourcemanager': 'http://localhost:8080'
    }
  }
})