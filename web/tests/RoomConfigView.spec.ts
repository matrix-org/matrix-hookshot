import { h } from "preact";
import render from "preact-render-to-string";
import { describe, expect, it, vi } from "vitest";
import { EmbedType } from "../BridgeAPI";
import RoomConfigView from "../components/RoomConfigView";
import { TranslationProvider } from "../i18n/TranslationProvider";
import french from "./fixtures/catalogs/fr.json";

vi.mock("preact/compat", async (importOriginal) => {
  const actual = await importOriginal<typeof import("preact/compat")>();
  return {
    ...actual,
    Suspense: ({ fallback }: { fallback: unknown }) => fallback,
  };
});

describe("room configuration translations", () => {
  it("renders the translated heading and retains the existing service wording", () => {
    const output = render(
      h(
        TranslationProvider,
        { catalog: french, locale: "fr" },
        h(RoomConfigView, {
          supportedServices: { feeds: true },
          embedType: EmbedType.IntegrationManager,
          roomId: "!room",
        }),
      ),
    );
    expect(output).toContain("Intégrations");
    expect(output).toContain("RSS/Atom Feeds");
    expect(output).toContain("Subscribe to an RSS/Atom feed");
  });

  it("ignores enabled services without a widget configuration screen", () => {
    const output = render(
      h(
        TranslationProvider,
        { catalog: {}, locale: "en" },
        h(RoomConfigView, {
          supportedServices: { figma: true, feeds: true },
          serviceScope: "figma",
          embedType: EmbedType.Default,
          roomId: "!room",
        }),
      ),
    );
    expect(output).toContain("RSS/Atom Feeds");
    expect(output).not.toContain("Figma");
  });

  it("uses the English loading fallback when the catalog omits it", () => {
    const output = render(
      h(
        TranslationProvider,
        { catalog: french, locale: "fr" },
        h(RoomConfigView, {
          supportedServices: { feeds: true },
          serviceScope: "feeds",
          embedType: EmbedType.IntegrationManager,
          roomId: "!room",
        }),
      ),
    );
    expect(output).toContain("loading");
  });
});
