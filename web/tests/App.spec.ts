import { afterEach, describe, expect, it, vi } from "vitest";
import { h } from "preact";
import renderToString from "preact-render-to-string";
import { useTranslation } from "../i18n/TranslationProvider";

vi.mock("matrix-widget-api", () => ({
  default: {
    WidgetApi: class {
      private ready?: () => void;
      requestCapability() {}
      on(event: string, callback: () => void) {
        if (event === "ready") this.ready = callback;
      }
      start() {
        this.ready?.();
      }
    },
    WidgetApiToWidgetAction: {
      NotifyCapabilities: "capabilities",
      SendEvent: "send",
    },
  },
  MatrixCapabilities: { RequiresClient: "requires_client" },
}));

vi.mock("../BridgeAPI", () => ({
  BridgeAPI: {
    getBridgeAPI: vi.fn().mockResolvedValue({
      verify: async () => ({ userId: "@viewer:example.org" }),
      getEnabledConfigSections: async () => ({}),
    }),
  },
  BridgeAPIError: class extends Error {},
  EmbedType: { IntegrationManager: "integration_manager", Default: "default" },
  embedTypeParameter: "io_element_embed_type",
}));
vi.mock("../components/AdminSettings", () => ({ default: () => null }));
vi.mock("../components/RoomConfigView", () => ({ default: () => null }));
vi.mock("../components/elements/LoadingSpinner", () => ({
  LoadingSpinner: () =>
    h(
      "span",
      {},
      useTranslation("common.widget.room_config").t("integrations"),
    ),
}));
vi.mock("@vector-im/compound-web", () => ({
  Alert: ({ title, children }: { title: string; children: unknown }) =>
    h(
      "div",
      {},
      title,
      " ",
      useTranslation("common.widget.room_config").t("integrations"),
      " ",
      children as string,
    ),
}));

import App from "../App";

describe("widget locale initialization", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["&clientLanguage=en-GB", "en-GB"],
    ["&clientLanguage=fr-ca", "en"],
    ["", "en-US"],
    ["&clientLanguage=$org.matrix.msc2873.client_language", "en-US"],
    ["&clientLanguage=invalid_locale", "en-US"],
  ])(
    "resolves the locale from a widget URL with %s",
    async (suffix, expected) => {
      vi.stubGlobal("window", {
        location: {
          hash: `#/?kind=roomConfig&roomId=!room&widgetId=widget${suffix}`,
          origin: "https://example.org",
          pathname: "/widgetapi/v1/static/",
        },
      });
      vi.stubGlobal("navigator", { languages: ["en-US"], language: "en-US" });
      const app = new App();
      const setState = vi.spyOn(app, "setState");

      await app.componentDidMount();

      expect(setState).toHaveBeenCalledWith(
        expect.objectContaining({ locale: expected, busy: false }),
      );
    },
  );

  it("provides English fallback while loading and after setup fails", async () => {
    vi.stubGlobal("window", { location: { hash: "#/?clientLanguage=fr" } });
    vi.stubGlobal("navigator", { languages: ["fr"], language: "fr" });
    const app = new App();
    expect(renderToString(app.render())).toContain("Integrations");

    const setState = vi.spyOn(app, "setState");
    await app.componentDidMount();
    const failure = setState.mock.calls[0][0];
    expect(failure).toEqual({
      error: "widgetId is not present in URL - cannot load widget",
      errorKey: "missing_parameter",
      errorParam: "widgetId",
      busy: false,
    });
    app.state = failure as typeof app.state;
    const html = renderToString(app.render());
    expect(html).toContain("An error occured");
    expect(html).toContain("Integrations");
    expect(html).toContain(
      "widgetId is not present in URL - cannot load widget",
    );
  });
});
