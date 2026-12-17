# OpenProject Element Web module

This package provides the OpenProject work-package message renderer for
Element Web runtime modules.

## Element Web compatibility

The module supports Element Web module API v2:

```text
^2.0.0
```

It is configured in
[`contrib/docker/element/config.json`](../../../contrib/docker/element/config.json)
and is loaded from:

```text
/modules/v1/static/openproject.js
```

## Build and deployment

Build the application and module together from the repository root:

```sh
pnpm build:dev
```

For production, run `pnpm build`. See the [development setup guide](../../../docs/dev/setup.md) for more build options.

The module artifact will be published at:

```text
public/modules/openproject/element-web/index.js
```
