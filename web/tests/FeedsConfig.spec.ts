import { h } from "preact";
import renderToString from "preact-render-to-string";
import { describe, expect, it, vi } from "vitest";
import { TranslationProvider } from "../i18n/TranslationProvider";

vi.mock("../components/roomConfig/RoomConfig", async () => {
  const { h } = await import("preact");
  return {
    RoomConfig: ({
      connectionConfigComponent,
    }: {
      connectionConfigComponent: never;
    }) =>
      h(connectionConfigComponent, {
        existingConnection: {
          id: "feed",
          config: { url: "https://example.org/feed" },
          secrets: {
            lastResults: [{ timestamp: "2024-01-02T15:04:05Z", ok: true }],
          },
        },
        onSave: () => {},
        onRemove: () => {},
      }),
  };
});

import FeedsConfig from "../components/roomConfig/FeedsConfig";

describe("feed recent results", () => {
  it.each(["en", "en-GB", "en-US"])(
    "formats the timestamp using %s",
    (locale) => {
      const output = renderToString(
        h(
          TranslationProvider,
          { catalog: {}, locale },
          h(FeedsConfig, { roomId: "!room:example.org", showHeader: true }),
        ),
      );
      expect(output).toContain(
        new Date("2024-01-02T15:04:05Z").toLocaleString(locale),
      );
      expect(output).toContain("Successful fetch");
    },
  );
});
