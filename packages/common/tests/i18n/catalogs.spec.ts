import { describe, expect, it } from "vitest";
import { indexCatalogFiles, selectCatalog } from "../../src/i18n/catalogs.js";

const english = { message: "English" };
const brazilianPortuguese = { message: "Português do Brasil" };
const portuguese = { message: "Português" };

describe("catalog selection", () => {
  it("selects a matching regional catalog without using it for a sibling region", () => {
    const catalogs = indexCatalogFiles([
      ["en_EN.json", english],
      ["pt_BR.json", brazilianPortuguese],
    ]);

    expect(selectCatalog("pt-BR", [], catalogs).catalog).toBe(
      brazilianPortuguese,
    );
    expect(selectCatalog("pt-PT", [], catalogs).catalog).toBe(english);
    expect(selectCatalog(null, ["pt-PT"], catalogs).catalog).toBe(english);
  });

  it("uses a generic catalog for another region regardless of file order", () => {
    for (const files of [
      [
        ["pt_BR.json", brazilianPortuguese],
        ["pt.json", portuguese],
      ],
      [
        ["pt.json", portuguese],
        ["pt_BR.json", brazilianPortuguese],
      ],
    ] as const) {
      const catalogs = indexCatalogFiles([["en_EN.json", english], ...files]);

      expect(selectCatalog("pt-PT", [], catalogs).catalog).toBe(portuguese);
      expect(selectCatalog("pt-BR", [], catalogs).catalog).toBe(
        brazilianPortuguese,
      );
    }
  });

  it("uses the selected catalog language for formatting", () => {
    const catalogs = indexCatalogFiles([
      ["en_EN.json", english],
      ["pt.json", portuguese],
    ]);

    expect(selectCatalog("pt-PT", [], catalogs).locale).toBe("pt");
    expect(selectCatalog("en-GB", [], catalogs).locale).toBe("en");
  });
});
