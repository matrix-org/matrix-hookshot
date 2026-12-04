import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parse, TYPE } from "@formatjs/icu-messageformat-parser";

// Collect the runtime arguments from every branch, including rich-text tags.
function argumentsFor(message) {
  const args = new Map();
  function add(name, kind) {
    const kinds = args.get(name) ?? new Set();
    kinds.add(kind);
    args.set(name, kinds);
  }
  function visit(elements) {
    for (const element of elements) {
      switch (element.type) {
        case TYPE.argument:
          add(element.value, "argument");
          break;
        case TYPE.number:
          add(element.value, "number");
          break;
        case TYPE.date:
          add(element.value, "date");
          break;
        case TYPE.time:
          add(element.value, "time");
          break;
        case TYPE.select:
        case TYPE.plural:
          add(
            element.value,
            element.type === TYPE.select ? "select" : element.pluralType,
          );
          for (const option of Object.values(element.options))
            visit(option.value);
          break;
        case TYPE.tag:
          add(element.value, "tag");
          visit(element.children);
          break;
      }
    }
  }
  visit(parse(message));
  return [...args]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, kinds]) => [name, [...kinds].sort()]);
}

function flatten(catalog, prefix = "") {
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog))
    throw new Error(`${prefix || "catalog"} must be an object`);
  const messages = {};
  for (const [key, value] of Object.entries(catalog)) {
    if (!/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(key))
      throw new Error(`Invalid catalog key: ${key}`);
    const id = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") messages[id] = value;
    else Object.assign(messages, flatten(value, id));
  }
  return messages;
}

export function validateCatalogs(source, translation, name = "catalog") {
  const english = flatten(source);
  const messages = flatten(translation);
  const sourceArguments = {};
  for (const [id, message] of Object.entries(english)) {
    try {
      sourceArguments[id] = argumentsFor(message);
    } catch (error) {
      throw new Error(`en: ${id}: ${error.message}`);
    }
  }
  for (const [id, message] of Object.entries(messages)) {
    if (!Object.hasOwn(english, id))
      throw new Error(`${name}: unknown message ${id}`);
    let args;
    try {
      args = argumentsFor(message);
    } catch (error) {
      throw new Error(`${name}: ${id}: ${error.message}`);
    }
    if (JSON.stringify(args) !== JSON.stringify(sourceArguments[id])) {
      throw new Error(
        `${name}: ${id}: incompatible placeholders (expected ${JSON.stringify(sourceArguments[id])}, got ${JSON.stringify(args)})`,
      );
    }
  }
}

async function main() {
  const directory = new URL("../../i18n/", import.meta.url);
  const english = JSON.parse(
    await readFile(new URL("en.json", directory), "utf8"),
  );
  for (const file of (await readdir(directory))
    .filter((file) => file.endsWith(".json"))
    .sort()) {
    const catalog = JSON.parse(
      await readFile(new URL(file, directory), "utf8"),
    );
    validateCatalogs(english, catalog, file);
    console.log(`Validated ${file}`);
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
