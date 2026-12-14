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
  allowBaseLanguage: boolean,
): string | undefined {
  const exact = available.get(preference.toLowerCase());
  if (exact || !allowBaseLanguage) return exact;

  const baseLanguage = new Intl.Locale(preference).language.toLowerCase();
  return available.get(baseLanguage);
}

/**
 * Choose the message catalog and formatting preference for a widget viewer.
 *
 * The widget runs in an iframe. Hookshot passes the host Matrix client's
 * `org.matrix.msc2873.client_language` value in the `clientLanguage` URL
 * parameter. `availableLanguages` lists the message catalogs shipped by the
 * widget.
 *
 * Resolution rules:
 * - A valid client language wins. Try its exact catalog, then its base
 *   language. If neither exists, use English without checking the browser.
 * - If the client value is missing or invalid, check browser preferences in
 *   order. For a language tag with exactly one subtag (for example, `fr-CA`),
 *   try the exact catalog, then the base language (`fr`). Tags with multiple
 *   subtags must match exactly (for example, `zh-Hant-TW`).
 * - If no preference matches, use English. Never choose a different regional
 *   catalog as a sibling.
 *
 * `languagePreference` uses standard spelling for the client language, or is
 * the browser preference that matched a catalog. If no browser preference
 * matches, it is the first valid browser preference, or English if none is
 * valid. Callers use it with `messageLanguage` to choose a formatting locale.
 * `messageLanguage` keeps the catalog's spelling. The English fallback is
 * always `en`, so `availableLanguages` should include `en`.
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
      messageLanguage: findCatalog(clientPreference, available, true) ?? "en",
    };
  }

  // Without a usable client language, try the browser preferences in order.
  const preferences = browserLanguages
    .map(normalizeLanguage)
    .filter((value) => value !== undefined);
  for (const preference of preferences) {
    // Only strip a single subtag on fallback. Multiple subtags can distinguish
    // locale variants, so those preferences require an exact catalog.
    const allowBaseLanguage = preference.split("-").length === 2;
    const messageLanguage = findCatalog(
      preference,
      available,
      allowBaseLanguage,
    );
    if (messageLanguage) {
      return { languagePreference: preference, messageLanguage };
    }
  }
  return {
    languagePreference: resolveLanguagePreference(undefined, preferences),
    messageLanguage: "en",
  };
}

/** Use the viewer's locale when it matches the selected message language. */
export function resolveFormattingLocale(
  languagePreference: string,
  messageLanguage: string,
): string {
  let selectedLocale: Intl.Locale;
  try {
    selectedLocale = new Intl.Locale(messageLanguage);
  } catch {
    return "en";
  }
  try {
    const preference = new Intl.Locale(languagePreference);
    if (preference.language === selectedLocale.language) {
      return preference.toString();
    }
  } catch {
    // Use the selected message language for an invalid preference.
  }
  return selectedLocale.toString();
}
