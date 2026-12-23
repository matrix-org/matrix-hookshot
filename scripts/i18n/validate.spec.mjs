import { test } from "vitest";
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { validateKeys } from "./validate.mjs";

test("requires nested objects with snake_case catalog keys", () => {
  validateKeys({ room_config: { browse_integrations: "Browse" } });
  for (const key of ["roomConfig", "bad.key", "bad key"]) {
    assert.throws(
      () => validateKeys({ [key]: "Message" }),
      /Invalid catalog key/,
    );
  }
  for (const value of [null, [], 42]) {
    assert.throws(() => validateKeys({ section: value }), /must be an object/);
  }
});

test("FormatJS validates translated placeholders and allows partial catalogs", () => {
  const directory = mkdtempSync(join(tmpdir(), "hookshot-i18n-"));
  const require = createRequire(import.meta.url);
  const cli = require.resolve("@formatjs/cli/bin/formatjs");
  const write = (locale, messages) =>
    writeFileSync(join(directory, `${locale}.json`), JSON.stringify(messages));
  const verify = () =>
    spawnSync(
      process.execPath,
      [
        cli,
        "verify",
        join(directory, "*.json"),
        "--source-locale",
        "en",
        "--structural-equality",
        "--extra-keys",
      ],
      { encoding: "utf8" },
    );
  try {
    write("en", { area: { greeting: "Hello {name}", other: "Other" } });
    write("fr", { area: { greeting: "Bonjour {name}" } });
    assert.equal(verify().status, 0);
    write("fr", { area: { greeting: "Bonjour {user}" } });
    assert.equal(verify().status, 1);
    write("fr", { area: { extra: "Extra" } });
    assert.equal(verify().status, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
