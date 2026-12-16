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

function Example() {
  const translation = useTranslation();
  return React.createElement(
    "span",
    null,
    `${translation.locale}: ${translation.t("common|widget|config|integrations")} / ${translation.t("common|widget|config|browse_integrations")}`,
  );
}

describe("module translation provider", () => {
  it("uses the selected catalog locale and falls back to English for missing messages", () => {
    expect(
      renderToStaticMarkup(
        React.createElement(
          TranslationProvider,
          { clientLanguage: "fr-CA" },
          React.createElement(Example),
        ),
      ),
    ).toBe("<span>fr: Intégrations / Browse integrations</span>");
  });

  it("reports a missing provider", () => {
    expect(() => renderToStaticMarkup(React.createElement(Example))).toThrow(
      "TranslationProvider is missing",
    );
  });
});
