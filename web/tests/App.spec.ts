import { afterEach, describe, expect, it, vi } from "vitest";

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
  LoadingSpinner: () => null,
}));
vi.mock("@vector-im/compound-web", () => ({ Alert: () => null }));

import App from "../App";

describe("widget locale initialization", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["&clientLanguage=en-GB", "en-GB"],
    ["&clientLanguage=fr-ca", "fr-CA"],
    ["", "sv-SE"],
    ["&clientLanguage=$org.matrix.msc2873.client_language", "sv-SE"],
    ["&clientLanguage=invalid_locale", "sv-SE"],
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
      vi.stubGlobal("navigator", { languages: ["sv-SE"], language: "sv-SE" });
      const app = new App();
      const setState = vi.spyOn(app, "setState");

      await app.componentDidMount();

      expect(setState).toHaveBeenCalledWith(
        expect.objectContaining({ locale: expected, busy: false }),
      );
    },
  );
});
