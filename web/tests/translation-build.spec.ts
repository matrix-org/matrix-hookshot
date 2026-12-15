import { describe, expect, it } from "vitest";
import { build } from "vite";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

describe("widget translation build", () => {
  it("bundles the production catalog loader with the English catalog", async () => {
    const outputDir = resolve("node_modules/.cache/browser-catalogs-fixture");
    await build({
      configFile: false,
      logLevel: "silent",
      build: {
        outDir: outputDir,
        emptyOutDir: true,
        lib: {
          entry: resolve("packages/common/vite/i18n/catalogs.ts"),
          formats: ["es"],
          fileName: "catalogs",
        },
      },
    });
    const bundle = await import(
      pathToFileURL(resolve(outputDir, "catalogs.mjs")).href
    );

    expect(bundle.selectBrowserCatalog("en", [])).toMatchObject({
      messageLanguage: "en",
      locale: "en",
      catalog: {
        common: { widget: { config: { integrations: "Integrations" } } },
      },
    });
  }, 30000);

  it("bundles the provider and selects catalogs from viewer languages", async () => {
    await build({
      configFile: "web/tests/fixtures/vite.config.mjs",
      logLevel: "silent",
    });
    const bundle = await import(
      pathToFileURL(
        resolve("node_modules/.cache/widget-i18n-fixture/translation.mjs"),
      ).href
    );
    expect(bundle.TranslationProvider).toBeTypeOf("function");
    expect(bundle.selectWebCatalog("fr-CA", ["en"])).toMatchObject({
      languagePreference: "fr-CA",
      messageLanguage: "fr",
      locale: "fr-CA",
      catalog: {
        common: { widget: { config: { integrations: "Intégrations" } } },
      },
    });
  }, 30000);
});
