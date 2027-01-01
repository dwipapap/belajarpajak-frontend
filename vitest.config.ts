import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { defineConfig } from 'vitest/config'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(rootDir, 'app')

export default defineConfig({
  resolve: {
    alias: {
      '~': appDir,
      '@': appDir
    }
  },
  test: {
    include: ['tests/**/*.prop.test.ts'],
    environment: 'node'
  }
})
