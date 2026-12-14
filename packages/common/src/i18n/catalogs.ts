import { getNormalizedLanguageKeys } from "./languages.js";
import { resolveFormattingLocale, resolveMessageLanguage } from "./locale.js";
import type { MessageCatalog } from "./runtime.js";

export type CatalogFiles = Iterable<
  readonly [filename: string, catalog: MessageCatalog]
>;

/** Index catalog files by the locale keys understood by Matrix Web i18n. */
export function indexCatalogFiles(
  files: CatalogFiles,
): Record<string, MessageCatalog> {
  const catalogs: Record<string, MessageCatalog> = {};
  for (const [filename, catalog] of files) {
    const language = filename
      .split("/")
      .pop()!
      .replace(/\.json$/, "");
    const languageKeys = getNormalizedLanguageKeys(language);
    languageKeys.forEach((key, index) => {
      // Exact catalog keys take priority over regional fallback keys.
      if (index === 0 || !Object.hasOwn(catalogs, key)) {
        catalogs[key] = catalog;
      }
    });
  }
  return catalogs;
}

/** Select a catalog and formatting locale from the available catalog map. */
export function selectCatalog(
  clientLanguage: string | null | undefined,
  browserLanguages: readonly string[],
  catalogs: Readonly<Record<string, MessageCatalog>>,
) {
  const { languagePreference, messageLanguage } = resolveMessageLanguage(
    clientLanguage,
    browserLanguages,
    Object.keys(catalogs),
  );

  return {
    languagePreference,
    messageLanguage,
    locale: resolveFormattingLocale(languagePreference, messageLanguage),
    catalog: catalogs[messageLanguage],
  };
}
