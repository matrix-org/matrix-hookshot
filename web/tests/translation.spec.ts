import { h } from "preact";
import render from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import english from "../../i18n/en.json";
import french from "./fixtures/catalogs/fr.json";
import {
  TranslationProvider,
  useTranslation,
} from "../i18n/TranslationProvider";

describe("widget translation API", () => {
  it("renders a catalog message through the provider", () => {
    function Example() {
      const { t } = useTranslation("common.widget");
      return h("span", {}, t("room_config.integrations"));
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

  it("formats arguments and plurals using the supplied catalog and locale", () => {
    const catalog = {
      example: {
        greeting: "Bonjour {name}",
        count: "{count, plural, one {# élément} other {# éléments}}",
        number: "{value, number}",
      },
    };
    function Example() {
      const { t, locale } = useTranslation("example");
      return h(
        "span",
        {},
        `${locale}: ${t("greeting", { name: "Sam" })}: ${t("count", { count: 2 })} / ${t("number", { value: 1234.5 })}`,
      );
    }
    expect(
      render(
        h(TranslationProvider, { catalog, locale: "fr-FR" }, h(Example, {})),
      ),
    ).toBe("<span>fr-FR: Bonjour Sam: 2 éléments / 1\u202f234,5</span>");
  });

  it("renders reorderable rich text with interpolated and plural messages", () => {
    const catalog = {
      example: {
        summary:
          "{name} has {count, plural, one {# item} other {# items}}. <link>View items</link>",
      },
    };
    function Example() {
      const { rich } = useTranslation("example");
      return h(
        "p",
        {},
        rich("summary", {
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

  it("falls back to English for a missing message in an incomplete catalog", () => {
    function Example() {
      const { t } = useTranslation("common.widget.room_config");
      return h(
        "span",
        {},
        `${t("integrations")} / ${t("browse_integrations")}`,
      );
    }
    expect(
      render(
        h(
          TranslationProvider,
          { catalog: french, locale: "fr" },
          h(Example, {}),
        ),
      ),
    ).toBe("<span>Intégrations / Browse integrations</span>");
  });

  it("preserves empty translations and reports formatting errors", () => {
    function Empty() {
      return h("span", {}, useTranslation("example").t("empty"));
    }
    function MissingValue() {
      return h("span", {}, useTranslation("example").t("greeting"));
    }
    const catalog = { example: { empty: "", greeting: "Hello {name}" } };
    expect(
      render(h(TranslationProvider, { catalog, locale: "en" }, h(Empty, {}))),
    ).toBe("<span></span>");
    expect(() =>
      render(
        h(TranslationProvider, { catalog, locale: "en" }, h(MissingValue, {})),
      ),
    ).toThrow();
  });

  it("keeps message lookup within the requested scope", () => {
    const catalog = {
      common: { widget: { action: { save: "Save" } } },
      openproject: { widget: { action: { save: "Save project" } } },
    };
    function Example() {
      const { t } = useTranslation("openproject.widget");
      const { t: common } = useTranslation("common.widget");
      return h("span", {}, `${t("action.save")} / ${common("action.save")}`);
    }
    expect(
      render(h(TranslationProvider, { catalog, locale: "en" }, h(Example, {}))),
    ).toBe("<span>Save project / Save</span>");

    function Missing() {
      const { t } = useTranslation("common.widget");
      return h("span", {}, t("action.missing"));
    }
    expect(() =>
      render(h(TranslationProvider, { catalog, locale: "en" }, h(Missing, {}))),
    ).toThrow("Unknown translation message: common.widget.action.missing");
  });

  it("reports missing providers and message IDs", () => {
    function Example() {
      useTranslation("common.widget");
      return null;
    }
    expect(() => render(h(Example, {}))).toThrow(
      "TranslationProvider is missing",
    );
  });
});
