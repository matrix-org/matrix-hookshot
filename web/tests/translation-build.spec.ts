import { describe, expect, it } from "vitest";
import { build } from "vite";

describe("widget translation build", () => {
  it("discovers and bundles catalogs and selects the formatting locale", async () => {
    const result = await build({
      configFile: "web/tests/fixtures/vite.config.mjs",
      logLevel: "silent",
      build: { write: false },
    });
    const builds = Array.isArray(result) ? result : [result];
    const chunk = builds
      .flatMap((output) => ("output" in output ? output.output : []))
      .find((item) => item.fileName === "translation.mjs");
    expect(chunk?.type).toBe("chunk");
    if (!chunk || chunk.type !== "chunk")
      throw new Error("Missing translation bundle");
    const bundle = await import(
      /* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(chunk.code).toString("base64")}`
    );
    expect(bundle.selectWebCatalog("fr", ["en"])).toMatchObject({
      messageLanguage: "fr",
      locale: "fr",
      catalog: {
        common: { widget: { room_config: { integrations: "Intégrations" } } },
      },
    });
    expect(bundle.selectWebCatalog(null, ["fr-CA"])).toMatchObject({
      languagePreference: "fr-CA",
      messageLanguage: "fr",
      locale: "fr-CA",
    });
    expect(bundle.selectWebCatalog("fr-CA", ["en"])).toMatchObject({
      languagePreference: "fr-CA",
      messageLanguage: "fr",
      locale: "fr-CA",
    });
    expect(bundle.selectWebCatalog(null, ["de-DE"])).toMatchObject({
      messageLanguage: "en",
      locale: "en",
    });
  }, 30000);

  it("bundles the Preact translation provider", async () => {
    const result = await build({
      configFile: "web/tests/fixtures/vite.config.mjs",
      logLevel: "silent",
      build: {
        write: false,
        lib: {
          entry: "web/i18n/TranslationProvider.tsx",
          formats: ["es"],
          fileName: "provider",
        },
      },
    });
    const builds = Array.isArray(result) ? result : [result];
    expect(
      builds.some(
        (output) =>
          "output" in output &&
          output.output.some((item) => item.fileName === "provider.mjs"),
      ),
    ).toBe(true);
  }, 30000);
});
