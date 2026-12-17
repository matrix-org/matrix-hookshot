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
  const exact = available.get(preference.toLowerCase());
  if (exact || preference.split("-").length !== 2) return exact;

  const baseLanguage = new Intl.Locale(preference).language;
  return available.get(baseLanguage);
}

/**
 * Choose the message catalog and locale for a widget viewer.
 *
 * The widget runs in an iframe. Hookshot passes the host Matrix client's
 * `org.matrix.msc2873.client_language` value in the `clientLanguage` URL
 * parameter. `availableLanguages` lists the message catalogs shipped by the
 * widget.
 *
 * A valid client language is the only preference tried. If it is missing or
 * invalid, try browser preferences in order. Use English if none matches.
 *
 * Both sources use the same catalog lookup. Try the exact tag first. A
 * two-part tag like `fr-CA` can fall back to its base language (`fr`).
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
