import {
  resolveFormattingLocale,
  resolveMessageLanguage,
} from "../utils/locale";
import type { MessageCatalog } from "./TranslationProvider";

// Vite eagerly includes every catalog, using the filename as the language tag.
const files = import.meta.glob<MessageCatalog>("@catalogs/*.json", {
  eager: true,
  import: "default",
});
const catalogs = Object.fromEntries(
  Object.entries(files).map(([path, catalog]) => [
    path
      .split("/")
      .pop()!
      .replace(/\.json$/, ""),
    catalog,
  ]),
);

/** Select messages and formatting using the same discovered catalog registry. */
export function selectWebCatalog(
  clientLanguage: string | null | undefined,
  browserLanguages: readonly string[],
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
