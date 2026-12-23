import { describe, expect, it } from "vitest";
import { TranslationProvider } from "../../src/i18n/TranslationProvider";

describe("bridge translation provider", () => {
  it("defaults to English", () => {
    const translation = new TranslationProvider();

    expect(translation.locale).toBe("en");
    expect(translation.t("common|widget|config|integrations")).toBe(
      "Integrations",
    );
  });

  it("uses the supplied catalog and locale", () => {
    const translation = new TranslationProvider({
      catalog: {
        example: { amount: "{value, number}" },
      },
      catalogLocale: "fr-FR",
    });

    expect(translation.locale).toBe("fr-FR");
    expect(translation.t("example|amount", { value: 1234.5 })).toBe(
      "1\u202f234,5",
    );
  });
});
