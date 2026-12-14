import { afterEach, describe, expect, it, vi } from "vitest";
import renderToString from "preact-render-to-string";
import { h } from "preact";
import { useTranslation } from "../i18n/TranslationProvider";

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
    vi.stubGlobal("navigator", { languages: ["fr-CA"], language: "fr-CA" });

    await import("../oauth");

    expect(render).toHaveBeenCalledOnce();
    expect(render.mock.calls[0][1]).toBe(root);
    const html = renderToString(render.mock.calls[0][0]);
    expect(html).toContain("Your GitHub account has been connected.");
    expect(html).toContain("You may close this window.");
    const provider = render.mock.calls[0][0];
    function Probe() {
      const translation = useTranslation();
      return h(
        "span",
        {},
        `${translation.locale}: ${translation.t("common|widget|config|integrations")}`,
      );
    }
    expect(
      renderToString(h(provider.type, provider.props, h(Probe, {}))),
    ).toContain("en: Integrations");
  });
});
