import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

/** Check that a catalog has nested objects, string leaves and snake_case keys. */
export function validateKeys(catalog, prefix = "") {
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog))
    throw new Error(`${prefix || "catalog"} must be an object`);
  for (const [key, value] of Object.entries(catalog)) {
    if (!/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(key))
      throw new Error(`Invalid catalog key: ${key}`);
    if (typeof value !== "string")
      validateKeys(value, prefix ? `${prefix}.${key}` : key);
  }
}

async function main() {
  const directory = new URL(
    "../../packages/common/src/i18n/strings/",
    import.meta.url,
  );
  for (const file of (await readdir(directory)).filter((file) =>
    file.endsWith(".json"),
  )) {
    try {
      validateKeys(
        JSON.parse(await readFile(new URL(file, directory), "utf8")),
      );
    } catch (error) {
      throw new Error(`${file}: ${error.message}`);
    }
  }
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
