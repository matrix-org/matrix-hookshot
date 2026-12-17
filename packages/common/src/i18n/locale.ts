import { getNormalizedLanguageKeys } from "./languages.js";

/** Example: Convert `fr-ca` to `fr-CA`. Return `undefined` for invalid values. */
function normalizeLanguage(
  candidate: string | null | undefined,
): string | undefined {
  if (!candidate) return undefined;
  try {
    return Intl.getCanonicalLocales(candidate)[0];
  } catch {
    // Ignore invalid values, including an unsubstituted URL placeholder.
    return undefined;
  }
}

/** Resolve the viewer's preferred language, independently of message catalogs. */
export function resolveLanguagePreference(
  clientLanguage?: string | null,
  browserLanguages: readonly string[] = [],
): string {
  for (const candidate of [clientLanguage, ...browserLanguages]) {
    const locale = normalizeLanguage(candidate);
    if (locale) return locale;
  }
  return "en";
}

function findCatalog(
  preference: string,
  available: ReadonlyMap<string, string>,
): string | undefined {
  const candidates = getNormalizedLanguageKeys(preference).map((key) =>
    key.toLowerCase(),
  );

  for (const candidate of candidates) {
    const catalog = available.get(candidate);
    if (catalog) return catalog;
  }
  return undefined;
}

/**
 * Choose the message catalog for a viewer.
 *
 * The widget receives `clientLanguage` from the host client in its URL. The
 * module receives it from the host API. `availableLanguages` lists the
 * bundled message catalogs.
 *
 * A valid client language is the only preference tried. If it is missing or
 * invalid, try browser preferences in order. Use English if none matches.
 *
 * Both sources use the shared language helper to get catalog candidates.
 * A two-part tag like `fr-CA` can fall back to its base language (`fr`).
 *
 * `languagePreference` uses standard spelling for the client language, or is
 * the browser preference that matched a catalog. If no browser preference
 * matches, it is the first valid browser preference, or English if none is
 * valid. `messageLanguage` keeps the catalog's spelling. The English fallback
 * is always `en`, so `availableLanguages` should include `en`.
 */
export function resolveMessageLanguage(
  clientLanguage: string | null | undefined,
  browserLanguages: readonly string[],
  availableLanguages: readonly string[],
): { languagePreference: string; messageLanguage: string } {
  const available = new Map(
    availableLanguages.map((language) => [language.toLowerCase(), language]),
  );

  const clientPreference = normalizeLanguage(clientLanguage);
  const preferences = clientPreference
    ? [clientPreference]
    : browserLanguages
        .map(normalizeLanguage)
        .filter((tag) => tag !== undefined);
  for (const preference of preferences) {
    const messageLanguage = findCatalog(preference, available);
    if (messageLanguage) {
      return { languagePreference: preference, messageLanguage };
    }
  }
  return {
    languagePreference: preferences[0] ?? "en",
    messageLanguage: "en",
  };
}
