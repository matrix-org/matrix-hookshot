import { getNormalizedLanguageKeys } from "./languages.js";
import { resolveFormattingLocale, resolveMessageLanguage } from "./locale.js";
import type { MessageCatalog } from "./runtime.js";

export type CatalogFiles = Iterable<
  readonly [filename: string, catalog: MessageCatalog]
>;

/**
 * Index each catalog by its normalized filename, as Element Web does.
 * Apply language fallback when selecting a catalog, not when indexing it.
 * This prevents a regional catalog from matching a different region.
 */
export function indexCatalogFiles(
  files: CatalogFiles,
): Record<string, MessageCatalog> {
  const catalogs: Record<string, MessageCatalog> = {};
  for (const [filename, catalog] of files) {
    const language = filename
      .split("/")
      .pop()!
      .replace(/\.json$/, "");
    const [key] = getNormalizedLanguageKeys(language);
    catalogs[key] = catalog;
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
