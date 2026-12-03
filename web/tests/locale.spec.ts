import { describe, expect, it } from "vitest";
import { resolveLocale } from "../utils/locale";

describe("widget locale resolution", () => {
  it("prefers and canonicalizes the client language", () => {
    expect(resolveLocale("fr-ca", ["de-DE"])).toBe("fr-CA");
  });

  it("uses valid client locales independently of message catalogs", () => {
    expect(resolveLocale("ja-JP", ["en"])).toBe("ja-JP");
  });

  it("uses the first valid browser preference when the client value is invalid", () => {
    expect(resolveLocale("en_US", ["not_a_locale", "sv-se", "de-DE"])).toBe(
      "sv-SE",
    );
  });

  it("treats an unsubstituted placeholder as unavailable", () => {
    expect(
      resolveLocale("$org.matrix.msc2873.client_language", ["fr-FR"]),
    ).toBe("fr-FR");
  });

  it("uses browser preferences when the client value is missing", () => {
    expect(resolveLocale(null, ["de-DE"])).toBe("de-DE");
    expect(resolveLocale("", ["de-DE"])).toBe("de-DE");
  });

  it("falls back to English when no valid locale is available", () => {
    expect(resolveLocale()).toBe("en");
    expect(resolveLocale("en_US", ["not_a_locale", ""])).toBe("en");
  });
});
