import { indexCatalogFiles, selectCatalog } from "../../src/i18n/catalogs.js";
import type { MessageCatalog } from "../../src/i18n/runtime.js";
import type { ImportGlobFunction } from "vite";

declare global {
  interface ImportMeta {
    glob: ImportGlobFunction;
  }
}

const files = import.meta.glob<MessageCatalog>(
  "../../src/i18n/strings/*.json",
  {
    eager: true,
    import: "default",
  },
);

const catalogs = indexCatalogFiles(Object.entries(files));

function getBrowserLanguages(): readonly string[] {
  if (typeof navigator === "undefined") return [];
  return navigator.languages?.length
    ? navigator.languages
    : [navigator.language];
}

/** Select a bundled catalog for the viewer's language preferences. */
export function selectBrowserCatalog(
  clientLanguage: string | null | undefined,
  browserLanguages: readonly string[] = getBrowserLanguages(),
) {
  return selectCatalog(clientLanguage, browserLanguages, catalogs);
}
