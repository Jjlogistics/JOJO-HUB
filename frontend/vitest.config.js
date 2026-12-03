import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@active-catalog': resolve(projectRoot, './src/data/developmentCatalog.js'),
    },
  },
  plugins: [react()],
  test: {
    // Vitest reads `testTimeout`, not `timeout`; using the wrong key silently
    // falls back to the 5s default and makes heavy page renders flaky.
    testTimeout: 30000,
    hookTimeout: 30000,
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    fileParallelism: false,
    sequence: {
      shuffle: false,
    },
    concurrent: false,
  },
})