import { describe, expect, it } from "vitest";
import { build, createServer } from "vite";
import { join, resolve } from "node:path";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import { catalogBuildFixture } from "./fixtures/catalog-build";

describe("widget translation build", () => {
  it("preserves the module artifact when rebuilding the widget", async () => {
    const outputDir = await mkdtemp(join(tmpdir(), "hookshot-widget-build-"));
    const moduleArtifact = join(outputDir, "modules", "example", "index.js");
    try {
      await mkdir(join(outputDir, "modules", "example"), { recursive: true });
      await writeFile(moduleArtifact, "existing module");
      await promisify(execFile)("pnpm", [
        "build:web:dev",
        "--outDir",
        outputDir,
        "--logLevel",
        "silent",
      ]);
      expect(await readFile(moduleArtifact, "utf8")).toBe("existing module");
    } finally {
      await rm(outputDir, { recursive: true, force: true });
    }
  }, 60000);

  it("discovers draft catalogs in the development server", async () => {
    const fixture = await catalogBuildFixture();
    try {
      const server = await createServer({
        configFile: false,
        logLevel: "silent",
        server: { middlewareMode: true },
        appType: "custom",
      });
      try {
        const catalogs = await server.ssrLoadModule(fixture.entry);
        expect(
          catalogs.selectBrowserCatalog("zz-ZZ", []).catalog.common.widget
            .config.integrations,
        ).toBe("Draft only: integrations");
      } finally {
        await server.close();
      }
    } finally {
      await fixture.cleanup();
    }
  }, 30000);

  it("replaces a published catalog with the draft for the same locale", async () => {
    const fixture = await catalogBuildFixture();
    try {
      const server = await createServer({
        configFile: false,
        logLevel: "silent",
        server: { middlewareMode: true },
        appType: "custom",
      });
      try {
        const catalogs = await server.ssrLoadModule(fixture.entry);
        expect(catalogs.selectBrowserCatalog("qaa-QA", []).catalog).toEqual({
          message: "Draft",
        });
      } finally {
        await server.close();
      }
    } finally {
      await fixture.cleanup();
    }
  }, 30000);

  it("discovers published catalogs and excludes draft catalogs", async () => {
    const fixture = await catalogBuildFixture();
    const outputDir = join(fixture.directory, "output");
    try {
      await build({
        configFile: false,
        logLevel: "silent",
        build: {
          outDir: outputDir,
          emptyOutDir: true,
          lib: {
            entry: fixture.entry,
            formats: ["es"],
            fileName: "catalogs",
          },
        },
      });
      const bundlePath = resolve(outputDir, "catalogs.mjs");
      const bundle = await import(pathToFileURL(bundlePath).href);

      expect(bundle.selectBrowserCatalog("en", [])).toMatchObject({
        messageLanguage: "en",
        locale: "en",
        catalog: {
          common: { widget: { config: { integrations: "Integrations" } } },
        },
      });
      expect(bundle.selectBrowserCatalog("zz-ZZ", []).messageLanguage).toBe(
        "en",
      );
      expect(await readFile(bundlePath, "utf8")).not.toContain(
        "Draft only: integrations",
      );
    } finally {
      await fixture.cleanup();
    }
  }, 30000);

  it("includes draft catalogs in a development build", async () => {
    const fixture = await catalogBuildFixture();
    const outputDir = join(fixture.directory, "output");
    try {
      await build({
        configFile: false,
        mode: "development",
        logLevel: "silent",
        build: {
          outDir: outputDir,
          emptyOutDir: true,
          lib: {
            entry: fixture.entry,
            formats: ["es"],
            fileName: "catalogs",
          },
        },
      });
      const bundle = await import(
        pathToFileURL(resolve(outputDir, "catalogs.mjs")).href
      );
      expect(
        bundle.selectBrowserCatalog("zz-ZZ", []).catalog.common.widget.config
          .integrations,
      ).toBe("Draft only: integrations");
    } finally {
      await fixture.cleanup();
    }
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
