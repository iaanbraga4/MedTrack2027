import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: { __VERSAO__: JSON.stringify('teste') },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['fake-indexeddb/auto'],
    testTimeout: 20000,
  },
})
