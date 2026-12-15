import * as React from "react";
import { selectBrowserCatalog } from "@matrix-hookshot/common/i18n/browser-catalogs";
import { createTranslator } from "@matrix-hookshot/common/i18n/runtime";
import type {
  MessageCatalog,
  Translation as CommonTranslation,
} from "@matrix-hookshot/common/i18n/runtime";
import english from "@matrix-hookshot/common/i18n/en_EN.json";

type Translation = CommonTranslation<React.ReactNode>;

const TranslationContext = React.createContext<Translation | undefined>(
  undefined,
);

/** Supplies translations using the Element client's language when available. */
export function TranslationProvider({
  clientLanguage,
  children,
}: {
  clientLanguage?: string | null;
  children?: React.ReactNode;
}) {
  const selected = selectBrowserCatalog(clientLanguage);
  const translation = React.useMemo(
    () =>
      createTranslator<React.ReactNode>(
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

/** Access messages by their full catalog key. */
export function useTranslation(): Translation {
  const translation = React.useContext(TranslationContext);
  if (!translation) throw new Error("TranslationProvider is missing");
  return translation;
}

export type { MessageCatalog, Translation };
