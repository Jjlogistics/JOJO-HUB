import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveCatalogModule } from './src/data/catalogMode.js'
import { assertProductionApiBaseUrl } from './src/utils/apiTargetConfig.js'

const projectRoot = dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode, command }) => {
  const isTest = mode === 'test' || command === 'test'
  const frontendEnv = loadEnv(mode, projectRoot, 'VITE_')
  const catalogMode = frontendEnv.VITE_CATALOG_MODE
  const apiBaseUrl = frontendEnv.VITE_API_BASE_URL?.trim()
  const apiProxyTarget = apiBaseUrl
  if (!isTest && command === 'serve' && !apiProxyTarget) {
    throw new Error('VITE_API_BASE_URL must be set to the backend URL before starting the frontend.')
  }
  assertProductionApiBaseUrl(mode, apiBaseUrl)
  const catalogModule = resolveCatalogModule(
    mode,
    catalogMode,
    isTest,
    command === 'build',
  )

  return {
    define: mode === 'production'
      ? { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiBaseUrl || '') }
      : {},
    server: {
      proxy: {
        ...(apiProxyTarget ? {
          '/api': {
            target: apiProxyTarget,
            changeOrigin: true,
          },
        } : {}),
      },
    },
    resolve: {
      alias: {
        '@active-catalog': resolve(projectRoot, catalogModule),
      },
    },
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] })
    ],
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.js'],
      css: false,
      fileParallelism: false,
      include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'],
      env: {
        VITE_CATALOG_MODE: 'development',
      },
    },
    build: {
      assetsInlineLimit: 0,
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            if (!id.includes('node_modules')) return undefined

            // Keep large, independently cacheable dependency families out of
            // one monolithic vendor chunk. These are dependency boundaries,
            // not route-specific application chunks, so runtime behavior is
            // unchanged while the browser can load only the family needed by
            // a route.
            if (id.includes('/flag-icons/') || id.includes('\\flag-icons\\')) return 'flags'
            if (id.includes('/libphonenumber-js/') || id.includes('\\libphonenumber-js\\')) return 'phone'
            if (id.includes('/lucide-react/') || id.includes('\\lucide-react\\')) return 'icons'
            if (id.includes('/i18next/') || id.includes('\\i18next\\') ||
              id.includes('/react-i18next/') || id.includes('\\react-i18next\\')) {
              return 'i18n'
            }
            return 'vendor'
          },
        },
      },
    },
  }
})
