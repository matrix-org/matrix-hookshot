# OpenProject

Setting up Hookshot for OpenProject requires setting up webhooks, and configuring an OAuth2 application so that users may login.

### OpenProject

Set up OpenProject to send Webhook requests to hookshot, following [the documentation](https://www.openproject.org/docs/system-admin-guide/api-and-webhooks/#webhooks). Please note the following:

1. The payload URL will be the address of your [`webhooks` listener](https://matrix-org.github.io/matrix-hookshot/latest/setup.html#listeners-configuration), with the path of `/openproject/webhook`.
2. The secret **must** be set, and must match the value of `webhook.secret` below.
3. Hookshot currently uses the "Work packages" events, although more will follow in the future.
4. You may enable as many projects as you like, but Hookshot must be configured to route the projects via it's connections principle.

You must also setup an OAuth application, following [the documentation](https://www.openproject.org/docs/system-admin-guide/authentication/oauth-applications/). Please note the following:

1. The Redirect URL will be the address of your [`webhooks` listener](https://matrix-org.github.io/matrix-hookshot/latest/setup.html#listeners-configuration), with the path of `/openproject/oauth`.
2. Only the scope `api_v3` is used.
3. Confidential access should be enabled.
4. Do not set a Client Credentials User ID.

Please keep a record of the Client ID and Client Secret to be used in the next step.

### Hookshot

You can now set some configuration in the bridge `config.yml`:

```yaml
openProject:
  baseUrl: https://your-open-project.com
  webhook:
    secret: secrettoken
  oauth:
    clientId: foo
    clientSecret: bar
    redirectUri: https://example.com/openproject/oauth/
```

### Timeline commands

Use the connection's configured command prefix for timeline commands. The
project picker sets it to `!openproject <project-identifier>` by default, so a
connection for `demo-project` uses `!openproject demo-project timeline add <id>`
and `!openproject demo-project timeline remove <id>`. If the connection prefix
is configured as `!openproject`, omit the project identifier.

Alternatively, reply to a work package activity message with `!openproject
timeline add` or `!openproject timeline remove`. Removal also works when
replying to a work package anchor. The shorthand uses the first word of the
configured command prefix, such as `!openproject` in the example above.

Adding requires the sender to be logged in to OpenProject and the work package
to belong to the connected project. Removing marks an existing timeline anchor
inactive, does not change the work package in OpenProject, and does not require
an OpenProject login. Removing an ID with no active anchor is an idempotent
no-op. Both commands require the sender to have Hookshot command permission for
OpenProject.

The room configuration's event choices control which OpenProject changes send
activity messages to the room. These are display-only `m.notice` messages; the
separate automatic-anchor choice controls whether a work package gets a
replaceable timeline card. Activity messages continue when automatic anchors
are disabled or a card has been removed. When a card is active, an activity
message links back to its original timeline event.

Active timeline anchors are stored by Hookshot. Without a `cache` configuration,
Hookshot uses in-memory storage and loses active anchor records when it restarts.
Configure Redis to preserve anchors across restarts, for example:

```yaml
cache:
  redisUri: redis://localhost:6379
```

### Account connection

The OpenProject Element Web module can let a user link accounts from an active
timeline anchor. Configure the selected OpenProject bot and the matching
OpenProject origin in Element Web's config (typically `config.json`):

```json
{
  "org.matrix.matrix-hookshot": {
    "integrationBots": {
      "openproject": "@hookshot:example.org"
    },
    "openProjectBaseUrl": "https://your-open-project.com"
  }
}
```

### Completion status and closing work packages

In the room's OpenProject connection settings, an editor can choose a
**Completion Status**. This is the status that the `close` command will set for
work packages in that connection's project. Choose a closed status that represents
completed work for your project; other closed statuses may represent outcomes such
as rejection. The selection is stored by status ID, so renaming the status in
OpenProject keeps the connection's selection.

Use the connection's command prefix followed by `close` and a work package ID.
For example, with the default prefix for `demo-project`:

```text
!openproject demo-project close 123
!openproject demo-project close 123 "Finished in release"
```

If you include a comment, Hookshot adds it only after the status change
succeeds. If adding the comment then fails, Hookshot reports that the work
package was closed but the comment was not added.

### Work package connection status

The OpenProject Element Web module can show whether a user's OpenProject account is connected on supported work package cards. Enable the [client integration API](../advanced/client-integration.md) and follow its homeserver and appservice registration requirements. Configure Element Web with the Matrix user ID of Hookshot's selected OpenProject bot:

```json
{
  "org.matrix.matrix-hookshot": {
    "integrationBots": {
      "openproject": "@hookshot:example.org"
    }
  }
}
```

Use the dedicated OpenProject service bot if one is configured; otherwise use the main bot. The selected bot must be in the room. Supported work-package cards sent by that bot show whether the viewer's OpenProject account is connected or the check is unavailable. The user can retry an unavailable check. Assign and Done actions are not yet available.

## Next steps

If you have followed these steps correctly, OpenProject should now be configured 🥳.

You can now follow the guide on [authenticating with OpenProject](../usage/auth.md#openproject).
