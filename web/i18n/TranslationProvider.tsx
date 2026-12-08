import { createContext } from "preact";
import type { ComponentChildren } from "preact";
import { useContext, useMemo } from "preact/hooks";
import { createIntl, createIntlCache } from "@formatjs/intl";
import type { FormatXMLElementFn, PrimitiveType } from "intl-messageformat";
import english from "../../i18n/en.json";

/** A nested catalog of ICU messages, addressed by dotted paths. */
export interface MessageCatalog {
  /** A message or a nested group of messages. */
  readonly [key: string]: string | MessageCatalog;
}

/** Access to localized messages and the locale used to format them. */
export interface Translation {
  /** The locale used for formatting message values. */
  readonly locale: string;
  /** Format a plain-text message with optional ICU values. */
  t(id: string, values?: Record<string, PrimitiveType>): string;
  /** Format a message with values and rich-text tag handlers. */
  rich(
    id: string,
    values: Record<
      string,
      PrimitiveType | FormatXMLElementFn<ComponentChildren>
    >,
  ): ComponentChildren;
}

const TranslationContext = createContext<Translation | undefined>(undefined);

function flattenCatalog(
  catalog: MessageCatalog,
  prefix = "",
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(catalog).flatMap(([key, value]) => {
      const id = prefix ? `${prefix}.${key}` : key;
      return typeof value === "string"
        ? [[id, value]]
        : Object.entries(flattenCatalog(value, id));
    }),
  );
}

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
    // Merge English first so incomplete translations fall back per message.
    const messages = { ...flattenCatalog(english), ...flattenCatalog(catalog) };
    const intl = createIntl<ComponentChildren>(
      {
        locale,
        messages,
        fallbackOnEmptyString: false,
        onError: (error) => {
          throw error;
        },
      },
      createIntlCache(),
    );
    const requireMessage = (id: string) => {
      if (!Object.hasOwn(messages, id)) {
        throw new Error(`Unknown translation message: ${id}`);
      }
    };
    return {
      locale,
      t(id, values) {
        requireMessage(id);
        const result = intl.formatMessage({ id }, values);
        if (typeof result !== "string") {
          throw new Error(`Translation message is not plain text: ${id}`);
        }
        return result;
      },
      rich(id, values) {
        requireMessage(id);
        return intl.formatMessage({ id }, values);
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
