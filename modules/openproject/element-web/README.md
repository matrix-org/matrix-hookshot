# OpenProject Element Web module

This package provides the OpenProject work-package message renderer for Element Web runtime modules.

## Element Web compatibility

The module requires Element Web module API version 2.6.0 or later within major version 2 (`^2.6.0`).

It is configured in [`contrib/docker/element/config.json`](../../../contrib/docker/element/config.json) and is loaded from:

```text
/modules/v1/static/openproject.js
```

## Connection status

To show connection status on work-package cards, enable Hookshot's client integration API and configure Element Web with the selected OpenProject bot. See the [OpenProject setup guide](../../../docs/setup/openproject.md#work-package-connection-status) for configuration and prerequisites.

The module checks supported work-package anchor events sent by that bot. An anchor is the initial full work-package event in the room. Other work-package messages use the existing renderer without the connection check.

The card shows whether the viewer's OpenProject account is connected or the check is unavailable. The user can retry an unavailable check. Assign and Done actions are not yet available.

## Build and deployment

Build the application and module together:

```sh
pnpm build
```

The module artifact will be published at:

```text
public/modules/openproject/element-web/index.js
```

## Configure for account connection

To show **Connect my account** on active OpenProject anchor cards, add the
selected bot and the trusted OpenProject origin to Element Web's configuration
under `org.matrix.matrix-hookshot`:

```json
{
  "org.matrix.matrix-hookshot": {
    "integrationBots": {
      "openproject": "@hookshot:example.org"
    },
    "openProjectBaseUrl": "https://projects.example.org"
  }
}
```
