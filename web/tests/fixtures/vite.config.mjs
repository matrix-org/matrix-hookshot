import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [preact()],
  resolve: {
    alias: {
      "@matrix-hookshot/common/i18n/browser-catalogs": resolve(
        "web/tests/fixtures/browser-catalogs.ts",
      ),
    },
  },
  build: {
    outDir: resolve("node_modules/.cache/widget-i18n-fixture"),
    emptyOutDir: true,
    lib: {
      entry: resolve("web/i18n/TranslationProvider.tsx"),
      formats: ["es"],
      fileName: "translation",
    },
  },
});
