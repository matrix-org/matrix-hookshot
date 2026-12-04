import { test } from "vitest";
import { strict as assert } from "node:assert";
import { validateCatalogs } from "./validate.mjs";

const source = {
  area: {
    greeting: "Hello {name}",
    count: "{count, plural, one {# item} other {# items}}",
    link: "<link>Open</link>",
  },
};
test("accepts incomplete catalogs and locale-specific plural branches", () => {
  validateCatalogs(source, {
    area: { count: "{count, plural, one {#} few {#} other {#}}" },
  });
});
test("rejects malformed source and translated ICU", () => {
  assert.throws(
    () => validateCatalogs({ area: { broken: "{name" } }, {}),
    /en: area.broken/,
  );
  assert.throws(
    () => validateCatalogs(source, { area: { greeting: "{name" } }),
    /area.greeting/,
  );
});
test("rejects missing, renamed, and incompatible placeholders and tags", () => {
  for (const message of ["Hello", "Hello {user}", "Hello {name, number}"]) {
    assert.throws(
      () => validateCatalogs(source, { area: { greeting: message } }),
      /incompatible placeholders/,
    );
  }
  assert.throws(
    () => validateCatalogs(source, { area: { link: "<other>Open</other>" } }),
    /incompatible placeholders/,
  );
  assert.throws(
    () => validateCatalogs(source, { area: { extra: "Extra" } }),
    /unknown message/,
  );
});

test("requires snake_case catalog keys", () => {
  for (const key of [
    "roomConfig",
    "browseIntegrations",
    "bad.key",
    "bad key",
  ]) {
    assert.throws(
      () => validateCatalogs({ [key]: "Message" }, {}),
      /Invalid catalog key/,
    );
  }
  validateCatalogs({ room_config: { browse_integrations: "Browse" } }, {});
});
