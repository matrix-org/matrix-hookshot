import { createContext } from "preact";
import type { ComponentChildren } from "preact";
import { useContext, useMemo } from "preact/hooks";
import { IntlMessageFormat } from "intl-messageformat";
import type { PrimitiveType } from "intl-messageformat";

export interface MessageCatalog {
  readonly [key: string]: string | MessageCatalog;
}

export interface Translation {
  t(id: string, values?: Record<string, PrimitiveType>): string;
}

const TranslationContext = createContext<Translation | undefined>(undefined);

/** Supplies a catalog and formatting locale to translated components. */
export function TranslationProvider({
  catalog,
  locale,
  children,
}: {
  catalog: MessageCatalog;
  locale: string;
  children?: ComponentChildren;
}) {
  const translation = useMemo<Translation>(() => {
    const formatters = new Map<string, IntlMessageFormat>();
    return {
      t(id, values) {
        let formatter = formatters.get(id);
        if (!formatter) {
          let message: string | MessageCatalog = catalog;
          for (const key of id.split(".")) {
            if (typeof message === "string" || !Object.hasOwn(message, key)) {
              throw new Error(`Unknown translation message: ${id}`);
            }
            message = message[key];
          }
          if (typeof message !== "string") {
            throw new Error(`Unknown translation message: ${id}`);
          }
          formatter = new IntlMessageFormat(message, locale);
          formatters.set(id, formatter);
        }
        const result = formatter.format(values);
        if (typeof result !== "string") {
          throw new Error(`Translation message is not plain text: ${id}`);
        }
        return result;
      },
    };
  }, [catalog, locale]);

  return (
    <TranslationContext.Provider value={translation}>
      {children}
    </TranslationContext.Provider>
  );
}

/** Access messages relative to an explicit catalog scope. */
export function useTranslation(scope: string): Translation {
  const translation = useContext(TranslationContext);
  if (!translation) throw new Error("TranslationProvider is missing");
  return useMemo(
    () => ({
      t: (id: string, values?: Record<string, PrimitiveType>) =>
        translation.t(`${scope}.${id}`, values),
    }),
    [translation, scope],
  );
}
