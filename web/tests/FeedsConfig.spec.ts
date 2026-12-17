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
  it.each([
    { clientLanguage: "en-US", expectedLocale: "en-US" },
    { clientLanguage: "fr-ca", expectedLocale: "fr-CA" },
    { clientLanguage: null, expectedLocale: "en-GB" },
    { clientLanguage: "invalid_locale", expectedLocale: "en-GB" },
  ])(
    "formats the timestamp with $expectedLocale for client locale $clientLanguage",
    ({ clientLanguage, expectedLocale }) => {
      const output = renderToString(
        h(
          TranslationProvider,
          { clientLanguage, browserLanguages: ["sv-SE", "en-GB"] },
          h(FeedsConfig, { roomId: "!room:example.org", showHeader: true }),
        ),
      );
      expect(output).toContain(
        new Date("2024-01-02T15:04:05Z").toLocaleString(expectedLocale),
      );
    },
  );
});
