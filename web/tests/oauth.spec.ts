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
    expect(provider.props.locale).toBe("en");
    function Probe() {
      return h(
        "span",
        {},
        useTranslation("common.widget.room_config").t("integrations"),
      );
    }
    expect(
      renderToString(h(provider.type, provider.props, h(Probe, {}))),
    ).toContain("Integrations");
  });
});

describe("OAuth result messages", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    render.mockClear();
  });

  async function renderPage(search: string, catalog = {}) {
    vi.stubGlobal("document", { getElementsByTagName: () => [] });
    vi.stubGlobal("window", { location: { search } });
    const { RenderOAuth } = await import("../oauth");
    const { TranslationProvider } = await import("../i18n/TranslationProvider");
    return renderToString(
      h(TranslationProvider, { catalog, locale: "fr" }, h(RenderOAuth, {})),
    );
  }

  it.each(["pending", "update"])(
    "renders %s with organisation details",
    async (result) => {
      const html = await renderPage(
        `?service=gitlab&oauth-kind=organisation&result=${result}`,
      );
      expect(html).toContain(
        "The connection to your GitLab organisation is pending.",
      );
      expect(html).toContain(
        "administrator of the GitLab organisation instance",
      );
    },
  );

  it("preserves and escapes external error details", async () => {
    const html = await renderPage(
      "?service=github&result=error&errcode=%3Ccode%3E&error=%3Cscript%3E",
    );
    expect(html).toContain(
      "Could not connect your GitHub account to Hookshot.",
    );
    expect(html).toContain("&lt;code>");
    expect(html).toContain("&lt;script>");
    expect(html).not.toContain("<script>");
  });

  it("handles unknown and missing parameters safely", async () => {
    const html = await renderPage(
      "?service=unknown&oauth-kind=%3Ccustom%3E&result=%3Cstate%3E",
    );
    expect(html).toContain("&lt;custom>");
    expect(html).toContain("&lt;state>");
    expect(html).toContain("This is an unknown state");
    expect(await renderPage("")).toContain("This is an unknown state");
  });

  it("uses translated messages and falls back for missing messages", async () => {
    const catalog = {
      common: {
        widget: {
          oauth: {
            success_title:
              "Connecté : {service}, {kind, select, account {compte} organisation {organisation} other {{kind}}}.",
          },
        },
      },
    };
    const html = await renderPage("?service=github&result=success", catalog);
    expect(html).toContain("Connecté : GitHub, compte.");
    expect(html).toContain("You may close this window.");
  });
});
