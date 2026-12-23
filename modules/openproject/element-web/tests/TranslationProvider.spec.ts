import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { build } from "vite";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { catalogBuildFixture } from "../../../../web/tests/fixtures/catalog-build";
import {
  TranslationProvider,
  useTranslation,
} from "../src/i18n/TranslationProvider";

vi.mock(
  "@matrix-hookshot/common/i18n/browser-catalogs",
  () => import("../../../../web/tests/fixtures/browser-catalogs"),
);

function ResolvedLocale() {
  return useTranslation().locale;
}

describe("module translation provider", () => {
  it("exposes the full client locale", () => {
    expect(
      renderToStaticMarkup(
        React.createElement(
          TranslationProvider,
          { clientLanguage: "fr-CA" },
          React.createElement(ResolvedLocale),
        ),
      ),
    ).toBe("fr-CA");
  });

  it("uses English for a missing message in the French catalog", () => {
    function Messages() {
      const { t } = useTranslation();
      return React.createElement(
        "span",
        null,
        `${t("common|widget|config|integrations")} / ${t("common|widget|config|browse_integrations")}`,
      );
    }

    expect(
      renderToStaticMarkup(
        React.createElement(
          TranslationProvider,
          { clientLanguage: "fr-CA" },
          React.createElement(Messages),
        ),
      ),
    ).toBe("<span>Intégrations / Browse integrations</span>");
  });

  it("reports a missing provider", () => {
    expect(() =>
      renderToStaticMarkup(React.createElement(ResolvedLocale)),
    ).toThrow("TranslationProvider is missing");
  });

  it("bundles published catalogs and excludes draft catalogs", async () => {
    const fixture = await catalogBuildFixture();
    const outputDir = await mkdtemp(join(tmpdir(), "hookshot-module-build-"));
    try {
      await build({
        configFile: resolve("vite.config.ts"),
        logLevel: "silent",
        resolve: {
          alias: {
            "@matrix-hookshot/common/i18n/browser-catalogs": fixture.entry,
          },
        },
        build: { outDir: outputDir, emptyOutDir: true },
      });
      const bundle = await readFile(join(outputDir, "index.js"), "utf8");
      expect(bundle).toContain("Integrations");
      expect(bundle).toContain("Published only");
      expect(bundle).not.toContain("Draft only: integrations");
    } finally {
      await fixture.cleanup();
      await rm(outputDir, { recursive: true, force: true });
    }
  }, 30000);
});
