import { h } from "preact";
import render from "preact-render-to-string";
import { describe, expect, it, vi } from "vitest";
import {
  TranslationProvider,
  useTranslation,
} from "../i18n/TranslationProvider";

vi.mock(
  "@matrix-hookshot/common/i18n/browser-catalogs",
  () => import("./fixtures/browser-catalogs"),
);

describe("widget translation selection", () => {
  it("selects the client language's catalog before browser preferences", () => {
    function CatalogMessage() {
      return useTranslation().t("common|widget|config|integrations");
    }

    expect(
      render(
        h(
          TranslationProvider,
          { clientLanguage: "fr-CA", browserLanguages: ["en"] },
          h(CatalogMessage, {}),
        ),
      ),
    ).toBe("Intégrations");
  });

  it("requires a catalog and catalog locale to be supplied together", () => {
    expect(() => render(h(TranslationProvider, { catalog: {} }))).toThrow(
      "catalog and catalogLocale must be provided together",
    );
    expect(() =>
      render(h(TranslationProvider, { catalogLocale: "en" })),
    ).toThrow("catalog and catalogLocale must be provided together");
  });
});
