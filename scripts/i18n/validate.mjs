import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parse, TYPE } from "@formatjs/icu-messageformat-parser";

// Collect the runtime arguments from every branch, including rich-text tags.
function argumentsFor(elements) {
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
          for (const [selector, option] of Object.entries(element.options)) {
            if (
              element.type === TYPE.plural &&
              !/^(zero|one|two|few|many|other|=-?\d+)$/.test(selector)
            )
              throw new Error(`invalid plural selector ${selector}`);
            visit(option.value);
          }
          break;
        case TYPE.tag:
          add(element.value, "tag");
          visit(element.children);
          break;
      }
    }
  }
  visit(elements);
  return [...args]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, kinds]) => [name, [...kinds].sort()]);
}

// Compare placeholders within each branch, while allowing messages and tags to
// be reordered. Choices nested inside tags still belong to the same scope.
function scopeFor(elements) {
  const args = new Map();
  const choices = [];
  function add(name, kind) {
    const kinds = args.get(name) ?? new Set();
    kinds.add(kind);
    args.set(name, kinds);
  }
  function visit(items) {
    for (const item of items) {
      switch (item.type) {
        case TYPE.argument:
          add(item.value, "argument");
          break;
        case TYPE.number:
        case TYPE.date:
        case TYPE.time:
          add(item.value, ["number", "date", "time"][item.type - TYPE.number]);
          break;
        case TYPE.select:
        case TYPE.plural:
          add(
            item.value,
            item.type === TYPE.select ? "select" : item.pluralType,
          );
          choices.push(item);
          break;
        case TYPE.tag:
          add(item.value, "tag");
          visit(item.children);
          break;
      }
    }
  }
  visit(elements);
  return {
    args: JSON.stringify(
      [...args]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, kinds]) => [name, [...kinds].sort()]),
    ),
    choices,
  };
}

function compatibleBranches(source, translation) {
  const expected = scopeFor(source);
  const actual = scopeFor(translation);
  if (
    expected.args !== actual.args ||
    expected.choices.length !== actual.choices.length
  )
    return false;

  function compatibleChoice(left, right) {
    if (left.type !== right.type || left.value !== right.value) return false;
    const sourceKeys = Object.keys(left.options);
    const translatedKeys = Object.keys(right.options);
    if (left.type === TYPE.select) {
      if (
        sourceKeys.length !== translatedKeys.length ||
        sourceKeys.some((key) => !Object.hasOwn(right.options, key))
      )
        return false;
    } else {
      if (left.pluralType !== right.pluralType || left.offset !== right.offset)
        return false;
      const sourceExplicit = sourceKeys.filter((key) => key.startsWith("="));
      const translatedExplicit = translatedKeys.filter((key) =>
        key.startsWith("="),
      );
      if (
        sourceExplicit.length !== translatedExplicit.length ||
        sourceExplicit.some((key) => !Object.hasOwn(right.options, key))
      )
        return false;
    }
    return translatedKeys.every((key) => {
      const sourceOption = left.options[key] ?? left.options.other;
      return compatibleBranches(sourceOption.value, right.options[key].value);
    });
  }

  // The same selector can appear more than once, so match choices by content
  // rather than relying on their order in the translated message.
  function match(index, remaining) {
    if (index === expected.choices.length) return true;
    return remaining.some(
      (choice, i) =>
        compatibleChoice(expected.choices[index], choice) &&
        match(
          index + 1,
          remaining.filter((_, j) => i !== j),
        ),
    );
  }
  return match(0, actual.choices);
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
  const sourceElements = {};
  for (const [id, message] of Object.entries(english)) {
    try {
      sourceElements[id] = parse(message);
      sourceArguments[id] = argumentsFor(sourceElements[id]);
    } catch (error) {
      throw new Error(`en: ${id}: ${error.message}`);
    }
  }
  for (const [id, message] of Object.entries(messages)) {
    if (!Object.hasOwn(english, id))
      throw new Error(`${name}: unknown message ${id}`);
    let args, elements;
    try {
      elements = parse(message);
      args = argumentsFor(elements);
    } catch (error) {
      throw new Error(`${name}: ${id}: ${error.message}`);
    }
    if (JSON.stringify(args) !== JSON.stringify(sourceArguments[id])) {
      throw new Error(
        `${name}: ${id}: incompatible placeholders (expected ${JSON.stringify(sourceArguments[id])}, got ${JSON.stringify(args)})`,
      );
    }
    if (!compatibleBranches(sourceElements[id], elements)) {
      throw new Error(
        `${name}: ${id}: incompatible placeholders or selectors in branches`,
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
