import { describe, expect, it } from "vitest";
import english from "../../src/i18n/strings/en_EN.json" with { type: "json" };
import { createTranslator } from "../../src/i18n/runtime.js";

describe("common translation runtime", () => {
  it("formats values, plurals, and numbers using the selected locale", () => {
    const catalog = {
      example: {
        greeting: "Bonjour {name}",
        count: "{count, plural, one {# élément} other {# éléments}}",
        number: "{value, number}",
      },
    };
    const translation = createTranslator(catalog, english, "fr-FR");

    expect(translation.t("example.greeting", { name: "Sam" })).toBe(
      "Bonjour Sam",
    );
    expect(translation.t("example.count", { count: 2 })).toBe("2 éléments");
    expect(translation.t("example.number", { value: 1234.5 })).toBe(
      "1\u202f234,5",
    );
  });

  it("uses English for messages missing from a translated catalog", () => {
    const french = {
      common: { widget: { room_config: { integrations: "Intégrations" } } },
    };
    const translation = createTranslator(french, english, "fr");

    expect(translation.t("common.widget.room_config.integrations")).toBe(
      "Intégrations",
    );
    expect(translation.t("common.widget.room_config.browse_integrations")).toBe(
      "Browse integrations",
    );
  });

  it("preserves empty messages and reports missing or invalid messages", () => {
    const translation = createTranslator(
      { example: { empty: "", greeting: "Hello {name}" } },
      english,
      "en",
    );

    expect(translation.t("example.empty")).toBe("");
    expect(() => translation.t("example.greeting")).toThrow();
    expect(() => translation.t("example.unknown")).toThrow(
      "Unknown translation message: example.unknown",
    );
  });
});
