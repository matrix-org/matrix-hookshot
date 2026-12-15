import { indexCatalogFiles, selectCatalog } from "../../src/i18n/catalogs.js";
import type { MessageCatalog } from "../../src/i18n/runtime.js";
import type { ImportGlobFunction } from "vite";

declare global {
  interface ImportMetaEnv {
    MODE: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
    glob: ImportGlobFunction;
  }
}

const publishedFiles = import.meta.glob<MessageCatalog>(
  "../../src/i18n/strings/*.json",
  {
    eager: true,
    import: "default",
  },
);

const draftFiles =
  import.meta.env.MODE === "development"
    ? import.meta.glob<MessageCatalog>("../../src/i18n/drafts/*.json", {
        eager: true,
        import: "default",
      })
    : {};

// Draft catalogs override published catalogs with the same locale.
// This applies only in development.
const catalogs = indexCatalogFiles([
  ...Object.entries(publishedFiles),
  ...Object.entries(draftFiles),
]);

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
