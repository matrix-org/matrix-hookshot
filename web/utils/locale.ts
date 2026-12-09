function canonicalizeLanguage(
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
    const locale = canonicalizeLanguage(candidate);
    if (locale) return locale;
  }
  return "en";
}

/**
 * Select a message language from the available catalogs.
 *
 * A valid client language takes precedence over browser preferences. Its exact
 * catalog is tried before its base language, ignoring case. If neither exists,
 * messages fall back to English; browser preferences are not considered. If the
 * client value is missing or invalid, browser preferences are checked in order. For each
 * two-part preference, the exact catalog is tried before its base language.
 * When both parts are identical, only the base language is tried. Other tags
 * are matched exactly. A different regional catalog is never selected as a
 * sibling. If no preference matches, messages fall back to English.
 *
 * The returned languagePreference is the canonical client language or the
 * browser preference that matched a catalog. If no browser preference matches,
 * it is the first valid browser preference, or English if none is valid.
 * Callers can use it with messageLanguage to select a formatting locale.
 * The returned messageLanguage retains the catalog's spelling, except for
 * the English fallback, which is always `en`. The available catalogs should
 * therefore include `en`.
 */
export function resolveMessageLanguage(
  clientLanguage: string | null | undefined,
  browserLanguages: readonly string[],
  availableLanguages: readonly string[],
): { languagePreference: string; messageLanguage: string } {
  const available = new Map(
    availableLanguages.map((language) => [language.toLowerCase(), language]),
  );
  const clientPreference = canonicalizeLanguage(clientLanguage);
  if (clientPreference) {
    return {
      languagePreference: clientPreference,
      messageLanguage:
        available.get(clientPreference.toLowerCase()) ??
        available.get(
          new Intl.Locale(clientPreference).language.toLowerCase(),
        ) ??
        "en",
    };
  }

  const preferences = browserLanguages
    .map(canonicalizeLanguage)
    .filter((value) => value !== undefined);
  for (const preference of preferences) {
    const parts = preference.toLowerCase().split("-");
    const candidates =
      parts.length === 2 && parts[0] === parts[1]
        ? [parts[0]]
        : parts.length === 2
          ? [preference.toLowerCase(), parts[0]]
          : [preference.toLowerCase()];
    for (const candidate of candidates) {
      const messageLanguage = available.get(candidate);
      if (messageLanguage)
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
