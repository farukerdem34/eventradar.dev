import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootEnvDir = path.resolve(__dirname, '..')

function createProxyConfig(target) {
  const base = { target, changeOrigin: true, secure: false }
  return {
    '^/(events/|kategoriler(?:/|$)|sehirler(?:/|$)|robots\\.txt$)': base,
    '/api': base,
    '/sitemap.xml': base,
    '/media': base,
    '/health': base,
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = {
    ...loadEnv(mode, rootEnvDir, ''),
    ...loadEnv(mode, process.cwd(), ''),
    ...process.env,
  }

  const devApiTarget = env.VITE_API_TARGET || 'http://backend:8000'
  const previewApiTarget = env.VITE_PREVIEW_API_TARGET || devApiTarget

  return {
    envDir: rootEnvDir,
    plugins: [react()],
    server: {
      port: 3000,
      host: '0.0.0.0',
      // Allow external domain access via Nginx reverse proxy
      allowedHosts: ['eventradar.dev', 'www.eventradar.dev'],
      proxy: createProxyConfig(devApiTarget),
    },
    preview: {
      // Lets `vite preview` (and the prerender PoC script that runs on top
      // of it — see docs/adr/0006-prerender-poc.md) reach a real backend the
      // same way the dev server does. Override for local runs outside
      // Docker, e.g. VITE_PREVIEW_API_TARGET=http://localhost:8000
      proxy: createProxyConfig(previewApiTarget),
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      chunkSizeWarningLimit: 500,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            query: ['react-query'],
            ui: ['date-fns', 'react-hot-toast'],
          },
        },
      },
    },
  }
})
