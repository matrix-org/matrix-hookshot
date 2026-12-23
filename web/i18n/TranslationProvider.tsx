import { createContext } from "preact";
import type { ComponentChildren } from "preact";
import { useContext, useMemo } from "preact/hooks";
import { selectBrowserCatalog } from "@matrix-hookshot/common/i18n/browser-catalogs";
import { createTranslator } from "@matrix-hookshot/common/i18n/runtime";
import type {
  MessageCatalog,
  Translation as CommonTranslation,
} from "@matrix-hookshot/common/i18n/runtime";
import english from "@matrix-hookshot/common/i18n/en_EN.json";

export type { MessageCatalog };
export type Translation = CommonTranslation<ComponentChildren>;

/** Select a bundled catalog for the viewer's language preferences. */
export function selectWebCatalog(
  clientLanguage: string | null | undefined,
  browserLanguages?: readonly string[],
) {
  return selectBrowserCatalog(clientLanguage, browserLanguages);
}

const TranslationContext = createContext<Translation | undefined>(undefined);

/** Selects a catalog and supplies translations to child components. */
export function TranslationProvider({
  catalog,
  catalogLocale,
  clientLanguage,
  browserLanguages,
  children,
}: {
  catalog?: MessageCatalog;
  catalogLocale?: string;
  clientLanguage?: string | null;
  browserLanguages?: readonly string[];
  children?: ComponentChildren;
}) {
  const selected = useMemo(() => {
    if (catalog !== undefined || catalogLocale !== undefined) {
      if (catalog === undefined || catalogLocale === undefined) {
        throw new Error("catalog and catalogLocale must be provided together");
      }
      return { catalog, catalogLocale };
    }
    return selectWebCatalog(clientLanguage, browserLanguages);
  }, [catalog, catalogLocale, clientLanguage, browserLanguages]);

  const translation = useMemo(
    () => createTranslator<ComponentChildren>(selected, english),
    [selected],
  );

  return (
    <TranslationContext.Provider value={translation}>
      {children}
    </TranslationContext.Provider>
  );
}

export function useTranslation(): Translation {
  const translation = useContext(TranslationContext);
  if (!translation) throw new Error("TranslationProvider is missing");
  return translation;
}
