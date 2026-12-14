import { createContext } from "preact";
import type { ComponentChildren } from "preact";
import { useContext, useMemo } from "preact/hooks";
import {
  indexCatalogFiles,
  selectCatalog,
} from "@matrix-hookshot/common/i18n/catalogs";
import { createTranslator } from "@matrix-hookshot/common/i18n/runtime";
import type {
  MessageCatalog,
  Translation as CommonTranslation,
} from "@matrix-hookshot/common/i18n/runtime";
import english from "@matrix-hookshot/common/i18n/en_EN.json";

export type { MessageCatalog };
export type Translation = CommonTranslation<ComponentChildren>;

const files = import.meta.glob<MessageCatalog>("@catalogs/*.json", {
  eager: true,
  import: "default",
});
const catalogs = indexCatalogFiles(Object.entries(files));

function getBrowserLanguages(): readonly string[] {
  if (typeof navigator === "undefined") return [];
  return navigator.languages?.length
    ? navigator.languages
    : [navigator.language];
}

/** Select a bundled catalog for the viewer's language preferences. */
export function selectWebCatalog(
  clientLanguage: string | null | undefined,
  browserLanguages?: readonly string[],
) {
  return selectCatalog(
    clientLanguage,
    browserLanguages ?? getBrowserLanguages(),
    catalogs,
  );
}

const TranslationContext = createContext<Translation | undefined>(undefined);

/** Selects a catalog and supplies translations to child components. */
export function TranslationProvider({
  catalog,
  locale,
  clientLanguage,
  browserLanguages,
  children,
}: {
  catalog?: MessageCatalog;
  locale?: string;
  clientLanguage?: string | null;
  browserLanguages?: readonly string[];
  children?: ComponentChildren;
}) {
  const selected = useMemo(() => {
    if (catalog !== undefined || locale !== undefined) {
      if (catalog === undefined || locale === undefined) {
        throw new Error("catalog and locale must be provided together");
      }
      return { catalog, locale };
    }
    return selectWebCatalog(clientLanguage, browserLanguages);
  }, [catalog, locale, clientLanguage, browserLanguages]);

  const translation = useMemo<Translation>(
    () =>
      createTranslator<ComponentChildren>(
        selected.catalog,
        english,
        selected.locale,
      ),
    [selected.catalog, selected.locale],
  );

  return (
    <TranslationContext.Provider value={translation}>
      {children}
    </TranslationContext.Provider>
  );
}

function useTranslationContext(): Translation {
  const translation = useContext(TranslationContext);
  if (!translation) throw new Error("TranslationProvider is missing");
  return translation;
}

/** Access messages relative to an explicit catalog scope. */
export function useTranslation(scope: string): Translation {
  const translation = useTranslationContext();
  return useMemo(
    () => ({
      locale: translation.locale,
      t: (id: string, values?: Parameters<Translation["t"]>[1]) =>
        translation.t(`${scope}.${id}`, values),
      rich: (id: string, values: Parameters<Translation["rich"]>[1]) =>
        translation.rich(`${scope}.${id}`, values),
    }),
    [translation, scope],
  );
}
