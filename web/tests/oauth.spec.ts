import { afterEach, describe, expect, it, vi } from "vitest";
import renderToString from "preact-render-to-string";

const { render } = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock("preact", async (importOriginal) => ({
  ...(await importOriginal<typeof import("preact")>()),
  render,
}));
vi.mock("preact/devtools", () => ({}));

describe("standalone OAuth page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    render.mockClear();
  });

  it("renders the existing English success message without a widget host", async () => {
    const root = {};
    vi.stubGlobal("document", { getElementsByTagName: () => [root] });
    vi.stubGlobal("window", {
      location: { search: "?service=github&result=success" },
    });

    await import("../oauth");

    expect(render).toHaveBeenCalledOnce();
    expect(render.mock.calls[0][1]).toBe(root);
    const html = renderToString(render.mock.calls[0][0]);
    expect(html).toContain("Your GitHub account has been connected.");
    expect(html).toContain("You may close this window.");
  });
});
