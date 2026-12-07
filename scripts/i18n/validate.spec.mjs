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

test("preserves select options and placeholders within their branches", () => {
  const english = {
    message:
      "{gender, select, male {Mr {name}} female {Ms <link>profile</link>} other {Hello}}",
  };
  validateCatalogs(english, {
    message:
      "{gender, select, other {Bonjour} female {<link>profil</link> Mme} male {{name} M.}}",
  });
  for (const message of [
    "{gender, select, male {Mr} female {Ms <link>profile</link>} other {Hello {name}}}",
    "{gender, select, male {Mr {name}} other {Ms <link>profile</link>}}",
    "{gender, select, male {Mr {name}} female {Ms} other {<link>profile</link>}}",
  ]) {
    assert.throws(
      () => validateCatalogs(english, { message }),
      /incompatible.*branches/,
    );
  }
});

test("checks plural categories, exact selectors, offsets and nested branches", () => {
  const english = {
    message:
      "{count, plural, offset:1 =0 {Nobody} one {{name} and # other} other {{name} and # others}}",
  };
  validateCatalogs(english, {
    message:
      "{count, plural, offset:1 =0 {Personne} few {{name} et # autres} other {{name} et # autres}}",
  });
  for (const message of [
    "{count, plural, offset:1 =0 {Nobody} banana {{name} and #} other {{name} and #}}",
    "{count, plural, offset:1 one {{name} and #} other {{name} and #}}",
    "{count, plural, =0 {Nobody} one {{name} and #} other {{name} and #}}",
    "{count, plural, offset:1 =0 {{name}} one {# other} other {{name} and #}}",
  ]) {
    assert.throws(
      () => validateCatalogs(english, { message }),
      /invalid plural selector|incompatible.*branches/,
    );
  }
  assert.throws(
    () => validateCatalogs({ message: "{n, plural, nope {#} other {#}}" }, {}),
    /invalid plural selector/,
  );

  const nested = {
    message:
      "{gender, select, male {{count, plural, one {{name}} other {{name}}}} other {Hello}}",
  };
  assert.throws(
    () =>
      validateCatalogs(nested, {
        message:
          "{gender, select, male {{count, plural, one {Hi} other {{name}}}} other {Hello}}",
      }),
    /incompatible.*branches/,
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
