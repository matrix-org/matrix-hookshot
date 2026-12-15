import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

/** Create a catalog loader that cannot touch the project's catalogs. */
export async function catalogBuildFixture() {
  const cache = join(root, "packages/common/node_modules/.cache");
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache, "catalog-build-"));
  try {
    const source = join(root, "packages/common/src/i18n");
    const i18n = join(directory, "src/i18n");
    await mkdir(join(i18n, "strings"), { recursive: true });
    await mkdir(join(i18n, "drafts"));
    await mkdir(join(directory, "vite/i18n"), { recursive: true });
    for (const file of [
      "catalogs.ts",
      "languages.ts",
      "locale.ts",
      "runtime.ts",
    ]) {
      await copyFile(join(source, file), join(i18n, file));
    }
    await copyFile(
      join(source, "strings/en_EN.json"),
      join(i18n, "strings/en_EN.json"),
    );
    await copyFile(
      join(root, "packages/common/vite/i18n/catalogs.ts"),
      join(directory, "vite/i18n/catalogs.ts"),
    );
    await copyFile(
      join(root, "web/tests/fixtures/drafts/zz_ZZ.json"),
      join(i18n, "drafts/zz_ZZ.json"),
    );
    await writeFile(
      join(i18n, "strings/qaa_QA.json"),
      JSON.stringify({ message: "Published", publishedOnly: "Published only" }),
    );
    await writeFile(
      join(i18n, "drafts/qaa_QA.json"),
      JSON.stringify({ message: "Draft" }),
    );
    return {
      directory,
      entry: join(directory, "vite/i18n/catalogs.ts"),
      cleanup: () => rm(directory, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
