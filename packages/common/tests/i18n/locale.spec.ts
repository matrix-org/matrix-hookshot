import { describe, expect, it } from "vitest";
import {
  resolveFormattingLocale,
  resolveLanguagePreference,
  resolveMessageLanguage,
} from "../../src/i18n/locale.js";

describe("locale resolution", () => {
  it("prefers and canonicalizes the client language", () => {
    expect(resolveLanguagePreference("fr-ca", ["de-DE"])).toBe("fr-CA");
  });

  it("uses valid client locales independently of message catalogs", () => {
    expect(resolveLanguagePreference("ja-JP", ["en"])).toBe("ja-JP");
  });

  it("uses the first valid browser preference when the client value is invalid", () => {
    expect(
      resolveLanguagePreference("en_US", ["not_a_locale", "sv-se", "de-DE"]),
    ).toBe("sv-SE");
  });

  it("treats an unsubstituted placeholder as unavailable", () => {
    expect(
      resolveLanguagePreference("$org.matrix.msc2873.client_language", [
        "fr-FR",
      ]),
    ).toBe("fr-FR");
  });

  it("uses browser preferences when the client value is missing", () => {
    expect(resolveLanguagePreference(null, ["de-DE"])).toBe("de-DE");
    expect(resolveLanguagePreference("", ["de-DE"])).toBe("de-DE");
  });

  it("falls back to English when no valid locale is available", () => {
    expect(resolveLanguagePreference()).toBe("en");
    expect(resolveLanguagePreference("en_US", ["not_a_locale", ""])).toBe("en");
  });
});

describe("message language selection", () => {
  it("falls back to the client base language and does not use a regional sibling", () => {
    expect(resolveMessageLanguage("en-US", ["en-GB"], ["en", "en-GB"])).toEqual(
      {
        languagePreference: "en-US",
        messageLanguage: "en",
      },
    );
    expect(resolveMessageLanguage("fr-CA", ["fr"], ["en", "fr"])).toEqual({
      languagePreference: "fr-CA",
      messageLanguage: "fr",
    });
    expect(
      resolveMessageLanguage("fr-CA", ["de"], ["en", "de", "fr-FR"]),
    ).toEqual({
      languagePreference: "fr-CA",
      messageLanguage: "en",
    });
    expect(resolveMessageLanguage("zh-Hant-TW", [], ["en", "zh"])).toEqual({
      languagePreference: "zh-Hant-TW",
      messageLanguage: "zh",
    });
  });

  it("selects an exact client catalog case-insensitively", () => {
    expect(resolveMessageLanguage("fr-ca", [], ["en", "fr", "fr-CA"])).toEqual({
      languagePreference: "fr-CA",
      messageLanguage: "fr-CA",
    });
  });

  it("tries browser languages in order, with a base language fallback", () => {
    expect(
      resolveMessageLanguage(
        null,
        ["de-DE", "fr-CA", "en-GB"],
        ["en", "fr", "en-GB"],
      ),
    ).toEqual({
      languagePreference: "fr-CA",
      messageLanguage: "fr",
    });
    expect(
      resolveMessageLanguage(null, ["fr-CA"], ["en", "fr", "fr-CA"]),
    ).toEqual({
      languagePreference: "fr-CA",
      messageLanguage: "fr-CA",
    });
  });

  it("matches browser locales with scripts and extensions exactly", () => {
    expect(
      resolveMessageLanguage(null, ["zh-Hant-TW", "fr"], ["en", "zh", "fr"]),
    ).toEqual({ languagePreference: "fr", messageLanguage: "fr" });
    expect(
      resolveMessageLanguage(null, ["zh-Hant-TW"], ["en", "zh", "zh-Hant-TW"]),
    ).toEqual({
      languagePreference: "zh-Hant-TW",
      messageLanguage: "zh-Hant-TW",
    });
    expect(
      resolveMessageLanguage(null, ["fr-CA-u-nu-latn"], ["en", "fr"]),
    ).toEqual({ languagePreference: "fr-CA-u-nu-latn", messageLanguage: "en" });
  });

  it("does not choose a sibling regional browser catalog", () => {
    expect(
      resolveMessageLanguage(null, ["zh-Hant-TW"], ["en", "zh-Hant-HK"]),
    ).toEqual({ languagePreference: "zh-Hant-TW", messageLanguage: "en" });
  });

  it("falls back to the base catalog for a client locale with a script", () => {
    expect(resolveMessageLanguage("zh-Hant-TW", ["zh"], ["en", "zh"])).toEqual({
      languagePreference: "zh-Hant-TW",
      messageLanguage: "zh",
    });
  });

  it("falls back to English when no browser language matches", () => {
    expect(
      resolveMessageLanguage(
        "$org.matrix.msc2873.client_language",
        ["sv-SE"],
        ["en", "en-GB"],
      ),
    ).toEqual({
      languagePreference: "sv-SE",
      messageLanguage: "en",
    });
  });
});

describe("formatting locale", () => {
  it.each([
    ["en-GB", "en", "en-GB"],
    ["en-US", "en", "en-US"],
    ["fr-CA", "fr", "fr-CA"],
    ["zh-Hant-TW", "zh", "zh-Hant-TW"],
    ["fr-CA", "en", "en"],
    ["sv-SE", "en", "en"],
    ["invalid_locale", "fr", "fr"],
    ["", "en", "en"],
    ["fr-CA", "invalid_locale", "en"],
  ])(
    "uses %s with message language %s as %s",
    (preference, language, expected) => {
      expect(resolveFormattingLocale(preference, language)).toBe(expected);
    },
  );

  it("does not replace a valid unsupported client preference with a browser preference", () => {
    const preference = resolveLanguagePreference("fr-CA", ["en-GB"]);
    expect(preference).toBe("fr-CA");
    expect(resolveFormattingLocale(preference, "en")).toBe("en");
  });
});
