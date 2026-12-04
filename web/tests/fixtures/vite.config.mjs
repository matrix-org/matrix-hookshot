import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [preact()],
  build: {
    outDir: resolve("node_modules/.cache/widget-i18n-fixture"),
    emptyOutDir: true,
    lib: {
      entry: resolve("web/tests/fixtures/translation-entry.tsx"),
      formats: ["es"],
      fileName: "translation",
    },
  },
});
