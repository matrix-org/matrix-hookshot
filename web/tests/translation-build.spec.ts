import { describe, expect, it } from "vitest";
import { build } from "vite";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

describe("widget translation build", () => {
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
        common: { widget: { room_config: { integrations: "Intégrations" } } },
      },
    });
  }, 30000);
});
