import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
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
});
