import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [preact()],
  resolve: { alias: { "@catalogs": resolve("web/tests/fixtures/catalogs") } },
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
