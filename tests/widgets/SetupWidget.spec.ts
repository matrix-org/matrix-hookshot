import { describe, expect, it, vi } from "vitest";
import type { Intent } from "matrix-bot-sdk";
import { runTemplate, type IWidget } from "matrix-widget-api";
import { BridgeWidgetConfig } from "../../src/config/sections/Widgets";
import { SetupWidget } from "../../src/widgets/SetupWidget";

const config = new BridgeWidgetConfig({
  publicUrl: "https://example.org/widgetapi/v1/static",
});

function makeIntent(existingWidget?: object) {
  const client = {
    userHasPowerLevelFor: vi.fn().mockResolvedValue(true),
    getRoomStateEvent: vi.fn().mockResolvedValue(existingWidget),
    sendStateEvent: vi.fn().mockResolvedValue(undefined),
  };
  const intent = {
    userId: "@bot:example.org",
    underlyingClient: client,
    sendText: vi.fn().mockResolvedValue(undefined),
  } as unknown as Intent;
  return { client, intent };
}

describe("widget setup", () => {
  it.each([
    { kind: "admin", services: [], expectedKind: "admin", scope: null },
    { kind: "room", services: [], expectedKind: "roomConfig", scope: null },
    {
      kind: "room",
      services: ["github"],
      expectedKind: "roomConfig",
      scope: "github",
    },
  ])("creates a $kind widget with a language template", async (testCase) => {
    const { client, intent } = makeIntent();
    if (testCase.kind === "admin") {
      await SetupWidget.SetupAdminRoomConfigWidget(
        "!room:example.org",
        intent,
        config,
      );
    } else {
      await SetupWidget.SetupRoomConfigWidget(
        "!room:example.org",
        intent,
        config,
        testCase.services,
      );
    }

    expect(client.sendStateEvent).toHaveBeenCalledOnce();
    const widget = client.sendStateEvent.mock.calls[0][3] as IWidget;
    expect(widget.url).toContain(
      "clientLanguage=$org.matrix.msc2873.client_language",
    );
    const url = runTemplate(widget.url, widget, {
      currentUserId: "@viewer:example.org",
      widgetRoomId: "!room:example.org",
      clientLanguage: "fr-CA",
    });
    const params = new URLSearchParams(new URL(url).hash.split("?")[1]);
    expect(params.get("kind")).toBe(testCase.expectedKind);
    expect(params.get("roomId")).toBe("!room:example.org");
    expect(params.get("widgetId")).toBe(widget.id);
    expect(params.get("serviceScope")).toBe(testCase.scope);
    expect(params.get("clientLanguage")).toBe("fr-CA");
  });

  it("leaves existing widget state unchanged", async () => {
    const { client, intent } = makeIntent({
      url: "https://example.org/#/?kind=admin",
    });
    expect(
      await SetupWidget.SetupAdminRoomConfigWidget(
        "!room:example.org",
        intent,
        config,
      ),
    ).toBe(false);
    expect(client.sendStateEvent).not.toHaveBeenCalled();
    expect(intent.sendText).not.toHaveBeenCalled();
  });
});
