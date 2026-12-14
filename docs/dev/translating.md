# Message catalogs

Each language has one source catalog in this directory: `en_EN.json` is the English source, and translations follow Element Web's filename convention, such as `sv.json`, `de_DE.json`, or `pt_BR.json`. Keep the same nested keys in each file. A translation may omit messages; unknown keys are errors. The widget build discovers the catalogs, and missing messages fall back to English.

Organize messages by scope and consumer, then by feature. Use snake_case keys:

```text
common.widget                Common widget messages
common.bridge                Common bridge messages
common.bridge_module         Common messages shared by bridge and modules
common.module                Common module messages
<integration>.widget         Integration-specific widget messages
<integration>.bridge         Integration-specific bridge messages
<integration>.bridge_module  Integration messages shared by bridge and modules
<integration>.module         Integration-specific module messages
```

Reserve `common` for shared messages and use each integration name as a top-level key. Add a section when it has messages. Put a message in a `bridge_module` section only when the bridge and module use the same meaning and placeholder contract. Other shared wording can need different translations when its context differs.

Write English messages in ICU MessageFormat, and preserve existing wording when moving text out of the widget. Arguments such as `{name}`, plural and select expressions, and rich-text tags such as `<link>...</link>` use FormatJS ICU syntax. Preserve argument and tag names and kinds in translations, including those in plural or select branches; plural categories may differ by language.

Widget components choose an explicit scope and use message keys relative to it:

```tsx
const { t } = useTranslation("openproject.widget");
const { t: common } = useTranslation("common.widget");

return (
  <button>
    {common("action.save")}: {t("repository.select")}
  </button>
);
```

For interpolation, pass values as the second argument, for example `t("greeting", { name })`. `TranslationProvider` supplies the catalog and formatting locale and caches message formatters. The widget and OAuth entry points initialize the provider before rendering. The `t` API returns plain text. Use the `locale` returned by `useTranslation` for locale-aware formatting. For messages containing rich-text tags, use `rich` and provide a function for each tag. Keep the whole sentence in the catalog so translations can reorder its parts:

```json
{ "help": "Read the <link>help page</link> for more information." }
```

```tsx
rich("help", { link: (chunks) => <a href="/help">{chunks}</a> });
```

Run `pnpm run validate-i18n` after editing catalogs. It checks catalog keys and compares translated messages with English for structural compatibility. The widget build runs this validation too, without a translation service. Run `pnpm run i18n:extract` to regenerate the English catalog from literal `t()` calls, and `pnpm run i18n:sort` to sort all catalogs. Keep extraction aligned with the full-key calls described in the development handover. The Vite catalog plugin discovers every JSON file in this directory at build time and bundles it into the widget. Restart the dev server after adding or removing a catalog. Missing translated messages use the English source.
