import { test } from "vitest";
import { strict as assert } from "node:assert";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { validateCatalogs, validateKeys } from "./validate.mjs";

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

test("validates keys in published and draft catalogs", async () => {
  const root = mkdtempSync(join(tmpdir(), "hookshot-catalogs-"));
  const strings = join(root, "strings");
  const drafts = join(root, "drafts");
  mkdirSync(strings);
  mkdirSync(drafts);
  writeFileSync(
    join(strings, "en_EN.json"),
    JSON.stringify({ area: { greeting: "Hello" } }),
  );
  writeFileSync(
    join(drafts, "sv.json"),
    JSON.stringify({ area: { greeting: "Hej" } }),
  );
  try {
    await validateCatalogs(pathToFileURL(`${root}/`));
    writeFileSync(
      join(drafts, "sv.json"),
      JSON.stringify({ "bad.key": "Hej" }),
    );
    await assert.rejects(validateCatalogs(pathToFileURL(`${root}/`)), {
      message: "drafts/sv.json: Invalid catalog key: bad.key",
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("verifies published and draft catalogs with the same locale independently", async () => {
  const directory = mkdtempSync(join(tmpdir(), "hookshot-i18n-"));
  const strings = join(directory, "strings");
  const drafts = join(directory, "drafts");
  mkdirSync(strings);
  mkdirSync(drafts);
  const root = pathToFileURL(`${directory}/`);
  const write = (dir, locale, messages) =>
    writeFileSync(join(dir, `${locale}.json`), JSON.stringify(messages));
  try {
    write(strings, "en_EN", {
      area: { greeting: "Hello {name}", other: "Other" },
    });
    write(strings, "fr", { area: { greeting: "Bonjour {name}" } });
    write(drafts, "fr", { area: { greeting: "Salut {name}" } });
    await validateCatalogs(root);

    write(strings, "fr", { area: { greeting: "Bonjour {wrong}" } });
    await assert.rejects(validateCatalogs(root), /Catalog verification failed/);
    write(strings, "fr", { area: { greeting: "Bonjour {name}" } });
    write(drafts, "fr", { area: { greeting: "Salut {wrong}" } });
    await assert.rejects(validateCatalogs(root), /Catalog verification failed/);
    write(drafts, "fr", { area: { extra: "Extra" } });
    await assert.rejects(validateCatalogs(root), /Catalog verification failed/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("checks an English draft against the published English catalog", async () => {
  const directory = mkdtempSync(join(tmpdir(), "hookshot-i18n-"));
  const strings = join(directory, "strings");
  const drafts = join(directory, "drafts");
  mkdirSync(strings);
  mkdirSync(drafts);
  try {
    writeFileSync(
      join(strings, "en_EN.json"),
      JSON.stringify({ greeting: "Hello {name}" }),
    );
    writeFileSync(
      join(drafts, "en_EN.json"),
      JSON.stringify({ greeting: "Hi {wrong}" }),
    );
    await assert.rejects(
      validateCatalogs(pathToFileURL(`${directory}/`)),
      /Catalog verification failed/,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("rejects malformed ICU messages in the source and drafts", async () => {
  const directory = mkdtempSync(join(tmpdir(), "hookshot-i18n-"));
  const strings = join(directory, "strings");
  const drafts = join(directory, "drafts");
  mkdirSync(strings);
  mkdirSync(drafts);
  try {
    const root = pathToFileURL(`${directory}/`);
    writeFileSync(
      join(strings, "en_EN.json"),
      JSON.stringify({ greeting: "Hello {name" }),
    );
    await assert.rejects(
      validateCatalogs(root),
      /strings\/en_EN.json: Invalid ICU message/,
    );
    writeFileSync(
      join(strings, "en_EN.json"),
      JSON.stringify({ greeting: "Hello {name}" }),
    );
    writeFileSync(
      join(drafts, "fr.json"),
      JSON.stringify({ greeting: "Bonjour {name" }),
    );
    await assert.rejects(
      validateCatalogs(root),
      /drafts\/fr.json: Invalid ICU message/,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
