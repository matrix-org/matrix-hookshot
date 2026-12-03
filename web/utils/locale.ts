/** Resolve the locale used for formatting, independently of message catalogs. */
export function resolveLocale(
  clientLanguage?: string | null,
  browserLanguages: readonly string[] = [],
): string {
  for (const candidate of [clientLanguage, ...browserLanguages]) {
    if (!candidate) continue;
    try {
      const [locale] = Intl.getCanonicalLocales(candidate);
      if (locale) return locale;
    } catch {
      // Ignore invalid values, including an unsubstituted URL placeholder.
    }
  }
  return "en";
}
