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
  it("uses the client language before browser preferences", () => {
    function Example() {
      const translation = useTranslation();
      return h(
        "span",
        {},
        `${translation.locale}: ${translation.t("common|widget|config|integrations")}`,
      );
    }

    expect(
      render(
        h(
          TranslationProvider,
          { clientLanguage: "fr-CA", browserLanguages: ["en"] },
          h(Example, {}),
        ),
      ),
    ).toBe("<span>fr-CA: Intégrations</span>");
  });

  it("requires a catalog and locale to be supplied together", () => {
    expect(() => render(h(TranslationProvider, { catalog: {} }))).toThrow(
      "catalog and locale must be provided together",
    );
    expect(() => render(h(TranslationProvider, { locale: "en" }))).toThrow(
      "catalog and locale must be provided together",
    );
  });
});
