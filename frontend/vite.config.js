import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  const catalogMode = loadEnv(mode, projectRoot, 'VITE_').VITE_CATALOG_MODE
  const catalogModule = catalogMode === 'production'
    ? './src/data/verifiedCatalog.js'
    : './src/data/developmentCatalog.js'

  return {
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
    },
  }
})
