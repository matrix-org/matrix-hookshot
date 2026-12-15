import { test } from "vitest";
import { strict as assert } from "node:assert";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { extractCatalog } from "./extract.mjs";

const commonRoot = resolve("packages/common");

function fixture(run) {
  const projectRoot = mkdtempSync(join(tmpdir(), "hookshot-i18n-test-"));
  const source = join(projectRoot, "src");
  const catalogPath = join(projectRoot, "en_EN.json");
  mkdirSync(source);
  const writeSource = (name, content) => {
    const file = join(source, name);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, content);
  };
  const writeCatalog = (catalog) =>
    writeFileSync(catalogPath, JSON.stringify(catalog));
  const extract = () =>
    extractCatalog({
      projectRoot,
      commonRoot,
      sourcePaths: ["src"],
      catalogPath,
    });
  try {
    run({ writeSource, writeCatalog, extract, catalogPath });
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
}

test("extracts plain and rich calls while preserving ICU messages", () => {
  fixture(({ writeSource, writeCatalog, extract, catalogPath }) => {
    const catalog = {
      example: {
        greeting: "Hello {name}",
        count: "{count, plural, one {# item} other {# items}}",
        rich: "Read <link>more</link>",
      },
    };
    writeCatalog(catalog);
    writeSource(
      "app.tsx",
      `t("example|greeting", { name }); t("example|count", { count }); rich("example|rich", { link });`,
    );
    extract();
    assert.deepEqual(JSON.parse(readFileSync(catalogPath, "utf8")), catalog);
  });
});

test("rejects missing and unused messages without writing the catalog", () => {
  fixture(({ writeSource, writeCatalog, extract, catalogPath }) => {
    writeCatalog({ example: { unused: "Keep me" } });
    writeSource("app.ts", `t("example|missing", { count: 2 });`);
    const before = readFileSync(catalogPath, "utf8");
    assert.throws(extract, (error) => {
      assert.match(error.message, /Add English messages for: example\|missing/);
      assert.match(
        error.message,
        /Catalog messages not found in source: example\|unused/,
      );
      return true;
    });
    assert.equal(readFileSync(catalogPath, "utf8"), before);
  });
});

test("ignores test files and test directories", () => {
  fixture(({ writeSource, writeCatalog, extract }) => {
    writeCatalog({ example: { greeting: "Hello" } });
    writeSource("app.ts", `t("example|greeting");`);
    writeSource("app.spec.ts", `t("example|test_only");`);
    writeSource("tests/example.ts", `t("example|fixture");`);
    extract();
  });
});

test("rejects changes to an existing English message", () => {
  fixture(({ writeSource, writeCatalog, extract, catalogPath }) => {
    writeCatalog({ example: { empty: "" } });
    writeSource("app.ts", `t("example|empty");`);
    const before = readFileSync(catalogPath, "utf8");

    assert.throws(
      extract,
      /Generated messages differ from English: example\|empty/,
    );
    assert.equal(readFileSync(catalogPath, "utf8"), before);
  });
});

test("rejects dynamic keys and member calls that Matrix cannot extract", () => {
  fixture(({ writeSource, writeCatalog, extract }) => {
    writeCatalog({});
    writeSource("app.ts", `t(key);`);
    assert.throws(extract, /keys must be string literals/);
    writeSource("app.ts", `translation.rich("example|rich", {});`);
    assert.throws(extract, /call rich as a bare function/);
  });
});
