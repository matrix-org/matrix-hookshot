import { createIntl, createIntlCache } from "@formatjs/intl";
import { KEY_SEPARATOR } from "matrix-web-i18n";
import type { FormatXMLElementFn, PrimitiveType } from "intl-messageformat";

/** A nested catalog of ICU messages, addressed by pipe-separated paths. */
export interface MessageCatalog {
  /** A message or a nested group of messages. */
  readonly [key: string]: string | MessageCatalog;
}

/** Separator used for full message keys derived from nested catalog paths. */
export const CATALOG_KEY_SEPARATOR = KEY_SEPARATOR;

/** Access to localized messages and the resolved locale. */
export interface Translation<RichText> {
  /** The resolved locale for standalone dates and numbers. */
  readonly locale: string;
  /** Format a plain-text message with optional ICU values. */
  t(id: string, values?: Record<string, PrimitiveType>): string;
  /** Format a message with values and rich-text tag handlers. */
  rich(
    id: string,
    values: Record<string, PrimitiveType | FormatXMLElementFn<RichText>>,
  ): string | RichText | (string | RichText)[];
}

function flattenCatalog(
  catalog: MessageCatalog,
  prefix = "",
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(catalog).flatMap(([key, value]) => {
      const id = prefix ? `${prefix}${CATALOG_KEY_SEPARATOR}${key}` : key;
      return typeof value === "string"
        ? [[id, value]]
        : Object.entries(flattenCatalog(value, id));
    }),
  );
}

/** Create a FormatJS translator with per-message English fallback. */
export function createTranslator<RichText>(
  {
    catalog,
    catalogLocale,
    resolvedLocale = catalogLocale,
  }: {
    catalog: MessageCatalog;
    catalogLocale: string;
    resolvedLocale?: string;
  },
  english: MessageCatalog,
): Translation<RichText> {
  const messages = { ...flattenCatalog(english), ...flattenCatalog(catalog) };
  const intl = createIntl<RichText>(
    {
      locale: catalogLocale,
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
    locale: resolvedLocale,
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
}
