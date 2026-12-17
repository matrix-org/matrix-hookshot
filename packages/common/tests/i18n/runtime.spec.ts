import { describe, expect, it } from "vitest";
import english from "../../src/i18n/strings/en_EN.json" with { type: "json" };
import { createTranslator } from "../../src/i18n/runtime.js";

describe("common translation runtime", () => {
  it("formats messages using the catalog locale when the resolved locale differs", () => {
    const catalog = {
      example: {
        count: "{count, plural, one {# élément} other {# éléments}}",
        number: "{value, number}",
      },
    };
    const translation = createTranslator(
      { catalog, catalogLocale: "fr-FR", resolvedLocale: "en-GB" },
      english,
    );

    expect(translation.t("example|count", { count: 0 })).toBe("0 élément");
    expect(translation.t("example|number", { value: 1234.5 })).toBe(
      "1\u202f234,5",
    );
  });

  it("uses English for messages missing from a translated catalog", () => {
    const french = {
      common: { widget: { config: { integrations: "Intégrations" } } },
    };
    const translation = createTranslator(
      { catalog: french, catalogLocale: "fr" },
      english,
    );

    expect(translation.t("common|widget|config|integrations")).toBe(
      "Intégrations",
    );
    expect(translation.t("common|widget|config|browse_integrations")).toBe(
      "Browse integrations",
    );
  });

  it("preserves empty messages", () => {
    const translation = createTranslator(
      { catalog: { example: { empty: "" } }, catalogLocale: "en" },
      english,
    );

    expect(translation.t("example|empty")).toBe("");
  });

  it("reports missing interpolation values", () => {
    const translation = createTranslator(
      {
        catalog: { example: { greeting: "Hello {name}" } },
        catalogLocale: "en",
      },
      english,
    );

    expect(() => translation.t("example|greeting")).toThrow(
      /"name" was not provided/,
    );
  });

  it("reports unknown message IDs", () => {
    const translation = createTranslator(
      { catalog: {}, catalogLocale: "en" },
      english,
    );

    expect(() => translation.t("example|unknown")).toThrow(
      "Unknown translation message: example|unknown",
    );
  });
});
