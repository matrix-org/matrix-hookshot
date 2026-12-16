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
 * Resolution rules:
 * - A valid client language wins. Try its normalized catalog candidates from
 *   the shared language helper. Two-part tags can fall back to their language
 *   key; longer tags require an exact catalog. If none exists, use English
 *   without checking the browser.
 * - If the client value is missing or invalid, check browser preferences in
 *   order and try the same candidates for each preference.
 * - If no preference matches, use English. Never choose a different regional
 *   catalog as a sibling.
 *
 * `languagePreference` uses standard spelling for the client language, or is
 * the browser preference that matched a catalog. If no browser preference
 * matches, it is the first valid browser preference, or English if none is
 * valid. `messageLanguage` keeps the catalog's spelling and is also used for
 * formatting. The English fallback is always `en`, so `availableLanguages`
 * should include `en`.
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
  if (clientPreference) {
    // An explicit client language wins, even when its catalog is unavailable.
    return {
      languagePreference: clientPreference,
      messageLanguage: findCatalog(clientPreference, available) ?? "en",
    };
  }

  // Without a usable client language, try the browser preferences in order.
  const preferences = browserLanguages
    .map(normalizeLanguage)
    .filter((value) => value !== undefined);
  for (const preference of preferences) {
    const messageLanguage = findCatalog(preference, available);
    if (messageLanguage) {
      return { languagePreference: preference, messageLanguage };
    }
  }
  return {
    languagePreference: resolveLanguagePreference(undefined, preferences),
    messageLanguage: "en",
  };
}
