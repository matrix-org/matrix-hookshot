import { createContext } from "preact";
import type { ComponentChildren } from "preact";
import { useContext, useMemo } from "preact/hooks";
import { IntlMessageFormat } from "intl-messageformat";
import type { FormatXMLElementFn, PrimitiveType } from "intl-messageformat";
import english from "../../i18n/en.json";

export interface MessageCatalog {
  readonly [key: string]: string | MessageCatalog;
}

export interface Translation {
  readonly locale: string;
  t(id: string, values?: Record<string, PrimitiveType>): string;
  rich(
    id: string,
    values: Record<
      string,
      PrimitiveType | FormatXMLElementFn<ComponentChildren>
    >,
  ): ComponentChildren;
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
    // Reuse parsed ICU messages until the catalog or formatting locale changes.
    const formatters = new Map<string, IntlMessageFormat>();
    const formatterFor = (id: string) => {
      let formatter = formatters.get(id);
      if (!formatter) {
        // Message IDs are dotted paths through the nested catalog.
        const lookup = (source: MessageCatalog) => {
          let message: string | MessageCatalog = source;
          for (const key of id.split(".")) {
            if (typeof message === "string" || !Object.hasOwn(message, key)) {
              return undefined;
            }
            message = message[key];
          }
          return typeof message === "string" ? message : undefined;
        };
        // Translations may be incomplete; unknown English IDs remain errors.
        const message = lookup(catalog) ?? lookup(english);
        if (message === undefined) {
          throw new Error(`Unknown translation message: ${id}`);
        }
        formatter = new IntlMessageFormat(message, locale);
        formatters.set(id, formatter);
      }
      return formatter;
    };
    return {
      locale,
      t(id, values) {
        const result = formatterFor(id).format(values);
        if (typeof result !== "string") {
          throw new Error(`Translation message is not plain text: ${id}`);
        }
        return result;
      },
      rich(id, values) {
        return formatterFor(id).format<ComponentChildren>(values);
      },
    };
  }, [catalog, locale]);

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
      t: (id: string, values?: Record<string, PrimitiveType>) =>
        translation.t(`${scope}.${id}`, values),
      rich: (
        id: string,
        values: Record<
          string,
          PrimitiveType | FormatXMLElementFn<ComponentChildren>
        >,
      ) => translation.rich(`${scope}.${id}`, values),
    }),
    [translation, scope],
  );
}
