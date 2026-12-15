import { copyFile, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(
  new URL("../../packages/common/package.json", import.meta.url),
);
const { IntlMessageFormat } = require("intl-messageformat");
const cli = createRequire(import.meta.url).resolve(
  "@formatjs/cli/bin/formatjs",
);

/** Check that a catalog has nested objects, string leaves and snake_case keys. */
export function validateKeys(catalog, prefix = "") {
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog))
    throw new Error(`${prefix || "catalog"} must be an object`);
  for (const [key, value] of Object.entries(catalog)) {
    if (!/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(key))
      throw new Error(`Invalid catalog key: ${key}`);
    if (typeof value === "string") {
      try {
        new IntlMessageFormat(value, "en");
      } catch (error) {
        throw new Error(
          `Invalid ICU message at ${prefix ? `${prefix}.` : ""}${key}: ${error.message}`,
        );
      }
    } else validateKeys(value, prefix ? `${prefix}.${key}` : key);
  }
}

export async function validateCatalogs(root) {
  const files = { strings: [], drafts: [] };
  for (const catalogDirectory of ["strings", "drafts"]) {
    const directory = new URL(`${catalogDirectory}/`, root);
    for (const file of (await readdir(directory)).filter((file) =>
      file.endsWith(".json"),
    )) {
      try {
        validateKeys(
          JSON.parse(await readFile(new URL(file, directory), "utf8")),
        );
        files[catalogDirectory].push(fileURLToPath(new URL(file, directory)));
      } catch (error) {
        throw new Error(`${catalogDirectory}/${file}: ${error.message}`);
      }
    }
  }
  await verifyCatalogs(root, files);
}

/** Compare published and draft catalogs separately against English. */
async function verifyCatalogs(root, files) {
  const source = fileURLToPath(new URL("strings/en_EN.json", root));

  function verify(paths, label) {
    const result = spawnSync(
      process.execPath,
      [
        cli,
        "verify",
        ...paths,
        "--source-locale",
        "en_EN",
        "--structural-equality",
        "--extra-keys",
      ],
      { encoding: "utf8" },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(
        `Catalog verification failed for ${label}:\n${result.stderr || result.stdout}`,
      );
    }
  }

  verify(files.strings, "published catalogs");
  if (!files.drafts.length) return;

  // Give an English draft a distinct name so it cannot replace the source.
  const englishDraft = fileURLToPath(new URL("drafts/en_EN.json", root));
  if (!files.drafts.includes(englishDraft)) {
    return verify([source, ...files.drafts], "draft catalogs");
  }
  const directory = await mkdtemp(join(tmpdir(), "hookshot-i18n-verify-"));
  try {
    let name = "draft-en_EN.json";
    while (files.drafts.some((file) => basename(file) === name))
      name = `_${name}`;
    const renamed = join(directory, name);
    await copyFile(englishDraft, renamed);
    verify(
      [
        source,
        ...files.drafts.filter((file) => file !== englishDraft),
        renamed,
      ],
      "draft catalogs",
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function main() {
  const root = new URL("../../packages/common/src/i18n/", import.meta.url);
  await validateCatalogs(root);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
