/// <reference types="vitest/config" />

import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@catalogs": resolve("packages/common/src/i18n/strings") },
  },
  test: {
    setupFiles: ["tests/setup.ts"],
    typecheck: {
      enabled: true,
    },
    include: [
      "tests/**/*.spec.ts",
      "packages/common/tests/**/*.spec.ts",
      "web/tests/**/*.spec.ts",
      "scripts/i18n/**/*.spec.mjs",
    ],
  },
});
