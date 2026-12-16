# Message catalogs

Each language has one catalog in `packages/common/src/i18n/strings/`. `en_EN.json` is the English source. Translations follow Element Web's filename convention, such as `sv.json`, `de_DE.json`, or `pt_BR.json`. Keep the same nested keys in each file. A translation may omit messages; unknown keys are errors. Missing translated messages fall back to English.

The widget and module use the client's language when it is valid. They try the normalized catalog candidates provided by Element Web's language helper, then fall back to English. Two-part tags such as `fr-CA` and `zh-Hant` can fall back to their base language; longer tags such as `zh-Hant-TW` require an exact catalog. Browser languages are checked in order only when the client language is missing or invalid, using the same candidate rules for each preference. Formatting uses the selected catalog's locale, so selecting `fr` also uses `fr` for date and number formatting. A regional preference does not select a sibling regional catalog, such as `pt-BR` for `pt-PT`.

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

Write English messages in ICU MessageFormat, and preserve existing wording when moving text out of the components. Arguments such as `{name}`, plural and select expressions, and rich-text tags such as `<link>...</link>` use FormatJS ICU syntax. Preserve argument and tag names and kinds in translations, including those in plural or select branches; plural categories may differ by language.

```tsx
const { t } = useTranslation();

return (
  <button>
    {t("common|widget|action|save")}:{" "}
    {t("openproject|widget|repository|select")}
  </button>
);
```

For interpolation, pass values as the second argument, for example `t("common|widget|greeting", { name })`. Use `|` between path parts, and pass the full key to each call. `TranslationProvider` supplies the catalog and formatting locale and caches message formatters. The widget and OAuth entry points initialize the provider before rendering. The `t` API returns plain text. Use the `locale` returned by `useTranslation()` for locale-aware formatting. For messages containing rich-text tags, use `rich` and provide a function for each tag. Keep the whole sentence in the catalog so translations can reorder its parts:

```json
{ "help": "Read the <link>help page</link> for more information." }
```

```tsx
const { rich } = useTranslation();

rich("common|widget|help", { link: (chunks) => <a href="/help">{chunks}</a> });
```

Run these commands from the repository root:

- `pnpm run validate-i18n` checks published and draft catalog keys and ICU syntax, and compares their messages with English using FormatJS. Full development and production builds run this validation.
- `pnpm run i18n:sort` sorts the catalogs in place.
- `pnpm run i18n:compare <source> <target>` checks whether two files are identical. File paths are relative to `packages/common`.
- `pnpm run i18n:rekey 'old|key' 'new|key'` moves a key in each catalog that contains it. Add `--copy` to keep the old key. Update call sites separately.
- `pnpm run i18n:extract` runs the Matrix generator on production sources. It writes the generated English catalog only if every discovered key has an unchanged English message and every catalog message is used. Add English messages, including ICU plural messages, and their call sites before running it. If it reports an unused message, check its call sites or remove it deliberately. Review and sort the output after extraction.

For catalog extraction to work, get `t` and `rich` from `useTranslation()` in components as shown above, and write the full key in each call, such as `t("common|widget|config|loading")`.

An invalid draft can cause a production build to fail validation even though the draft will not be included in the output.

The widget and module browser builds use Vite to discover the shared JSON catalogs and bundle them. Restart the widget dev server after adding or removing a catalog. The bridge provider uses the English catalog by default and can accept a catalog explicitly.

Put draft catalogs in `packages/common/src/i18n/drafts/`. Development builds include them. If a draft has the same locale as a published catalog, it replaces the whole published catalog. Messages missing from the draft fall back to English. `pnpm build` and Docker builds exclude drafts from browser assets. See the [development setup guide](./setup.md) for the build and run commands.

When a draft is reviewed and ready to publish, move it into `packages/common/src/i18n/strings/`, replacing any published catalog for the same locale, and run `pnpm validate-i18n`. A production build will discover it automatically.

After the initial development build, run `pnpm build:web:dev` to rebuild the widget or `pnpm build:modules:dev` to rebuild the modules. Refresh the widget or reload Element Web to see changes. You can also use `pnpm dev:web` for widget development; restart it after adding or removing a catalog. Restart the bridge after changing its published English catalog.
