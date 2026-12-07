/// <reference types="vitest/config" />

import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  resolve: { alias: { '@catalogs': resolve('i18n') } },
  test: {
    setupFiles: ['tests/setup.ts'],
    typecheck: {
      enabled: true,
    },
    include: ['tests/**/*.spec.ts', 'web/tests/**/*.spec.ts', 'scripts/i18n/**/*.spec.mjs'],
  },
})
