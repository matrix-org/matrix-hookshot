import { h } from "preact";
import render from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import english from "@matrix-hookshot/common/i18n/en_EN.json";
import draft from "./fixtures/drafts/zz_ZZ.json";
import {
  TranslationProvider,
  useTranslation,
} from "../i18n/TranslationProvider";

describe("web translation provider", () => {
  it("renders a catalog message through the provider", () => {
    function Example() {
      const translation = useTranslation();
      return h("span", {}, translation.t("common|widget|config|integrations"));
    }
    expect(
      render(
        h(
          TranslationProvider,
          { catalog: english, locale: "en" },
          h(Example, {}),
        ),
      ),
    ).toBe("<span>Integrations</span>");
  });

  it("renders an explicit draft catalog and falls back to English", () => {
    function Example() {
      const translation = useTranslation();
      return h(
        "span",
        {},
        `${translation.t("common|widget|config|integrations")} / ${translation.t("common|widget|config|browse_integrations")}`,
      );
    }
    const output = render(
      h(
        TranslationProvider,
        { catalog: draft, locale: "sv-SE" },
        h(Example, {}),
      ),
    );
    expect(output).toBe(
      "<span>Draft only: integrations / Browse integrations</span>",
    );
  });

  it("renders reorderable rich text with interpolated and plural messages", () => {
    const catalog = {
      example: {
        summary:
          "{name} has {count, plural, one {# item} other {# items}}. <link>View items</link>",
      },
    };
    function Example() {
      const translation = useTranslation();
      return h(
        "p",
        {},
        translation.rich("example|summary", {
          name: "Sam",
          count: 2,
          link: (chunks) => h("a", { href: "/items" }, chunks),
        }),
      );
    }
    expect(
      render(h(TranslationProvider, { catalog, locale: "en" }, h(Example, {}))),
    ).toBe('<p>Sam has 2 items. <a href="/items">View items</a></p>');
  });

  it("looks up messages by their complete catalog key", () => {
    const catalog = {
      common: { widget: { action: { save: "Save" } } },
      openproject: { widget: { action: { save: "Save project" } } },
    };
    function Example() {
      const translation = useTranslation();
      return h(
        "span",
        {},
        `${translation.t("openproject|widget|action|save")} / ${translation.t("common|widget|action|save")}`,
      );
    }
    expect(
      render(h(TranslationProvider, { catalog, locale: "en" }, h(Example, {}))),
    ).toBe("<span>Save project / Save</span>");

    function Missing() {
      const translation = useTranslation();
      return h("span", {}, translation.t("common|widget|action|missing"));
    }
    expect(() =>
      render(h(TranslationProvider, { catalog, locale: "en" }, h(Missing, {}))),
    ).toThrow("Unknown translation message: common|widget|action|missing");
  });

  it("reports missing providers and message IDs", () => {
    function Example() {
      useTranslation();
      return null;
    }
    expect(() => render(h(Example, {}))).toThrow(
      "TranslationProvider is missing",
    );
  });
});
