import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const common = join(root, "packages/common");
const excludedDirectories = new Set([
  "node_modules",
  "lib",
  "dist",
  "tests",
  "test",
  "fixtures",
  "e2e",
  "__tests__",
]);

// Catch calls the Matrix generator cannot extract before generating a catalog.
function checkCalls(file, source) {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const parsed = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const call = node.expression;
      const argument = node.arguments[0];
      if (ts.isIdentifier(call) && ["t", "rich"].includes(call.text)) {
        if (!argument || !ts.isStringLiteral(argument)) {
          throw new Error(`${file}: translation keys must be string literals`);
        }
      } else if (
        ts.isPropertyAccessExpression(call) &&
        ["t", "rich"].includes(call.name.text) &&
        argument &&
        ts.isStringLiteral(argument) &&
        argument.text.includes("|")
      ) {
        throw new Error(
          `${file}: call ${call.name.text} as a bare function so Matrix can extract the key`,
        );
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
}

function copySources(source, destination) {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const input = join(source, entry.name);
    const output = join(destination, entry.name);
    if (entry.isDirectory()) {
      if (!excludedDirectories.has(entry.name)) copySources(input, output);
    } else if (
      entry.isFile() &&
      [".ts", ".tsx", ".js"].includes(extname(entry.name)) &&
      !/\.(?:spec|test|stories|d)\.[jt]sx?$/.test(entry.name)
    ) {
      const text = readFileSync(input, "utf8");
      checkCalls(input, text);
      copyFileSync(input, output);
    }
  }
}

function flatten(catalog, prefix = "") {
  const messages = new Map();
  for (const [key, value] of Object.entries(catalog)) {
    const path = prefix ? `${prefix}|${key}` : key;
    if (typeof value === "string") messages.set(path, value);
    else if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [nestedKey, message] of flatten(value, path)) {
        messages.set(nestedKey, message);
      }
    } else throw new Error(`Invalid catalog value: ${path}`);
  }
  return messages;
}

function missingKeys(generated, original, prefix = "") {
  return Object.entries(generated).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}|${key}` : key;
    if (!Object.hasOwn(original, key)) return [path];
    if (
      value &&
      typeof value === "object" &&
      original[key] &&
      typeof original[key] === "object"
    ) {
      return missingKeys(value, original[key], path);
    }
    return [];
  });
}

/** Generate a catalog with Matrix and reject changes to English messages. */
export function extractCatalog({
  projectRoot = root,
  commonRoot = common,
  sourcePaths = ["src", "web", "modules"],
  catalogPath = join(commonRoot, "src/i18n/strings/en_EN.json"),
} = {}) {
  const temporary = mkdtempSync(join(tmpdir(), "hookshot-i18n-extract-"));
  try {
    const sourceDirectories = sourcePaths.map((path, index) => {
      const destination = join(temporary, `source-${index}`);
      copySources(join(projectRoot, path), destination);
      return destination;
    });
    const output = join(temporary, "en_EN.json");
    execFileSync(
      process.execPath,
      [
        join(commonRoot, "node_modules/matrix-web-i18n/scripts/gen-i18n.cjs"),
        ...sourceDirectories,
      ],
      {
        cwd: commonRoot,
        env: { ...process.env, INPUT_FILE: catalogPath, OUTPUT_FILE: output },
        stdio: "pipe",
      },
    );

    const original = JSON.parse(readFileSync(catalogPath, "utf8"));
    const generated = JSON.parse(readFileSync(output, "utf8"));
    const existing = flatten(original);
    const discovered = flatten(generated);
    const added = missingKeys(generated, original);
    const removed = [...existing.keys()].filter((key) => !discovered.has(key));
    const changed = [...existing.keys()].filter(
      (key) => discovered.has(key) && discovered.get(key) !== existing.get(key),
    );
    const problems = [
      added.length && `Add English messages for: ${added.join(", ")}`,
      removed.length &&
        `Catalog messages not found in source: ${removed.join(", ")}`,
      changed.length &&
        `Generated messages differ from English: ${changed.join(", ")}`,
    ].filter(Boolean);
    if (problems.length) throw new Error(problems.join("\n"));

    writeFileSync(catalogPath, readFileSync(output));
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    extractCatalog();
    console.log("English catalog generated successfully.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
