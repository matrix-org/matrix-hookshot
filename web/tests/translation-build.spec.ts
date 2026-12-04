import { describe, expect, it } from "vitest";
import { build } from "vite";

describe("widget translation build", () => {
  it("bundles a translated Preact component with Vite", async () => {
    const result = await build({
      configFile: "web/tests/fixtures/vite.config.mjs",
      logLevel: "silent",
      build: { write: false },
    });
    const builds = Array.isArray(result) ? result : [result];
    expect(
      builds.some(
        (output) =>
          "output" in output &&
          output.output.some((item) => item.fileName === "translation.mjs"),
      ),
    ).toBe(true);
  }, 30000);
});
