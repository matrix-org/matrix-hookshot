import { describe, expect, it, vi } from "vitest";

import {
  HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
  HookshotCapabilitiesProbeRequest,
  type HookshotIntegrationId,
} from "../src/ToDeviceProtocol";
import {
  OPENPROJECT_ANCHOR_EVENT_KIND,
  OPENPROJECT_EVENT_SCHEMA_VERSION,
} from "@matrix-hookshot/common/openproject";
import {
  AuthenticatedProbeServices,
  createAuthenticatedProbeHandler,
} from "../src/AuthenticatedProbeHandler";
import type { OpenProjectAnchorState } from "../src/openproject/State";

const sender = "@alice:example.org";
const botUserId = "@hookshot:example.org";
const roomId = "!room:example.org";
const anchorEventId = "$anchor";

const request: HookshotCapabilitiesProbeRequest = {
  v: HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
  request_id: "request-123",
  requesting_device_id: "ELEMENTDEVICE",
  integration_id: "openproject",
  room_id: roomId,
  anchor_event_id: anchorEventId,
};

const validAnchor = {
  room_id: roomId,
  sender: botUserId,
  content: {
    "org.matrix.matrix-hookshot.openproject.schema_version":
      OPENPROJECT_EVENT_SCHEMA_VERSION,
    "org.matrix.matrix-hookshot.openproject.event_kind":
      OPENPROJECT_ANCHOR_EVENT_KIND,
    "org.matrix.matrix-hookshot.openproject.project": {
      id: 42,
    },
    "org.matrix.matrix-hookshot.openproject.work_package": {
      id: 17,
    },
    "org.matrix.matrix-hookshot.openproject.anchor_state": "active",
  },
};

const activeAnchorState = {
  anchorEventId,
  lockVersion: 1,
  lastContent: validAnchor.content,
} as OpenProjectAnchorState;

function createServices(
  overrides: Partial<AuthenticatedProbeServices> = {},
): AuthenticatedProbeServices {
  return {
    getAnchorEvent: vi.fn().mockResolvedValue(validAnchor),
    assertRoomReadAccess: vi.fn().mockResolvedValue(undefined),
    getOpenProjectForUser: vi.fn().mockResolvedValue({}),
    getOpenProjectConnections: vi
      .fn()
      .mockReturnValue([{ connectionId: "connection-1", roomId, botUserId }]),
    getOpenProjectAnchorState: vi.fn().mockResolvedValue(activeAnchorState),
    ...overrides,
  };
}

describe("authenticated Hookshot probe", () => {
  it.each([
    ["1.5.0", "ok"],
    ["2.0.0", "not_authorized"],
  ] as const)(
    "checks the handler's schema range for %s",
    async (version, result) => {
      const handler = createAuthenticatedProbeHandler(
        createServices({
          getAnchorEvent: vi.fn().mockResolvedValue({
            ...validAnchor,
            content: {
              ...validAnchor.content,
              "org.matrix.matrix-hookshot.openproject.schema_version": version,
            },
          }),
        }),
      );
      const response = await handler(request, {
        sender,
        recipientBotUserId: botUserId,
      });
      expect(response.result).toBe(result);
    },
  );

  it("returns connected for a room member with an OpenProject connection", async () => {
    const services = createServices();
    const handler = createAuthenticatedProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "ok", connection: "connected" });

    expect(services.getAnchorEvent).toHaveBeenCalledWith(
      roomId,
      anchorEventId,
      botUserId,
    );
    expect(services.assertRoomReadAccess).toHaveBeenCalledWith(
      sender,
      roomId,
      botUserId,
    );
    expect(services.getOpenProjectForUser).toHaveBeenCalledWith(sender);
    expect(services.getOpenProjectConnections).toHaveBeenCalledWith(42);
    expect(services.getOpenProjectAnchorState).toHaveBeenCalledWith(
      "connection-1",
      17,
    );
  });

  it("reports not_connected without exposing token details", async () => {
    const services = createServices({
      getOpenProjectForUser: vi.fn().mockResolvedValue(null),
    });
    const handler = createAuthenticatedProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "not_connected" });
  });

  type AnchorPatch = {
    room_id?: string;
    sender?: string;
    content?: unknown;
  };

  const invalidAnchorCases: Array<[string, AnchorPatch]> = [
    ["an anchor from another sender", { sender: "@other:example.org" }],
    ["an anchor from another room", { room_id: "!other:example.org" }],
    [
      "an unmarked event",
      {
        content: {
          "org.matrix.matrix-hookshot.openproject.project": { id: 42 },
        },
      },
    ],
  ];

  it.each(invalidAnchorCases)(
    "rejects %s",
    async (_description, anchorPatch) => {
      const services = createServices({
        getAnchorEvent: vi.fn().mockResolvedValue({
          ...validAnchor,
          ...anchorPatch,
        }),
      });
      const handler = createAuthenticatedProbeHandler(services);

      await expect(
        handler(request, { sender, recipientBotUserId: botUserId }),
      ).resolves.toEqual({ result: "not_authorized" });
      expect(services.assertRoomReadAccess).not.toHaveBeenCalled();
      expect(services.getOpenProjectForUser).not.toHaveBeenCalled();
    },
  );

  it("rejects when the sender is not a room member", async () => {
    const services = createServices({
      assertRoomReadAccess: vi.fn().mockRejectedValue(new Error("not joined")),
    });
    const handler = createAuthenticatedProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "not_authorized" });
    expect(services.getOpenProjectForUser).not.toHaveBeenCalled();
  });

  it("reports an inactive Matrix anchor after checking room access", async () => {
    const services = createServices({
      getAnchorEvent: vi.fn().mockResolvedValue({
        ...validAnchor,
        content: {
          ...validAnchor.content,
          "org.matrix.matrix-hookshot.openproject.anchor_state": "inactive",
        },
      }),
    });
    const handler = createAuthenticatedProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "not_active" });
    expect(services.assertRoomReadAccess).toHaveBeenCalledOnce();
    expect(services.getOpenProjectAnchorState).not.toHaveBeenCalled();
  });

  it("reports inactive when no connection belongs to the selected bot", async () => {
    const services = createServices({
      getOpenProjectConnections: vi.fn().mockReturnValue([
        {
          connectionId: "c1",
          roomId,
          botUserId: "@other-hookshot:example.org",
        },
      ]),
    });
    const handler = createAuthenticatedProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "not_active" });
    expect(services.assertRoomReadAccess).toHaveBeenCalledOnce();
    expect(services.getOpenProjectForUser).not.toHaveBeenCalled();
  });

  const staleAnchorCases: Array<[string, OpenProjectAnchorState | null]> = [
    ["missing active anchor", null],
    ["superseded anchor", { ...activeAnchorState, anchorEventId: "$new" }],
  ];

  it.each(staleAnchorCases)(
    "reports an inactive %s",
    async (_description, state) => {
      const services = createServices({
        getOpenProjectAnchorState: vi.fn().mockResolvedValue(state),
      });
      const handler = createAuthenticatedProbeHandler(services);

      await expect(
        handler(request, { sender, recipientBotUserId: botUserId }),
      ).resolves.toEqual({ result: "not_active" });
      expect(services.assertRoomReadAccess).toHaveBeenCalledOnce();
      expect(services.getOpenProjectForUser).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "a missing anchor",
      { getOpenProjectAnchorState: vi.fn().mockResolvedValue(null) },
    ],
    [
      "an inactive event",
      {
        getAnchorEvent: vi.fn().mockResolvedValue({
          ...validAnchor,
          content: {
            ...validAnchor.content,
            "org.matrix.matrix-hookshot.openproject.anchor_state": "inactive",
          },
        }),
      },
    ],
    [
      "a disconnected project",
      { getOpenProjectConnections: vi.fn().mockReturnValue([]) },
    ],
  ])(
    "does not reveal %s to someone outside the room",
    async (_description, overrides) => {
      const services = createServices({
        ...overrides,
        assertRoomReadAccess: vi
          .fn()
          .mockRejectedValue(new Error("not joined")),
      });
      await expect(
        createAuthenticatedProbeHandler(services)(request, {
          sender,
          recipientBotUserId: botUserId,
        }),
      ).resolves.toEqual({ result: "not_authorized" });
      expect(services.getOpenProjectAnchorState).not.toHaveBeenCalled();
    },
  );

  it("reports unavailable when anchor storage cannot be read", async () => {
    const services = createServices({
      getOpenProjectAnchorState: vi
        .fn()
        .mockRejectedValue(new Error("storage unavailable")),
    });
    const handler = createAuthenticatedProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "unavailable" });
  });

  it.each([
    ["current", activeAnchorState, { result: "ok", connection: "connected" }],
    ["missing", null, { result: "unavailable" }],
  ])(
    "handles invalid storage when another anchor is %s",
    async (_label, otherAnchor, expected) => {
      const services = createServices({
        getOpenProjectConnections: vi.fn().mockReturnValue([
          { connectionId: "invalid", roomId, botUserId },
          { connectionId: "other", roomId, botUserId },
        ]),
        getOpenProjectAnchorState: vi
          .fn()
          .mockResolvedValueOnce({ ...activeAnchorState, lastContent: null })
          .mockResolvedValueOnce(otherAnchor),
      });
      await expect(
        createAuthenticatedProbeHandler(services)(request, {
          sender,
          recipientBotUserId: botUserId,
        }),
      ).resolves.toEqual(expected);
    },
  );

  it.each([
    [
      "inactive stored content",
      {
        ...activeAnchorState,
        lastContent: {
          ...validAnchor.content,
          "org.matrix.matrix-hookshot.openproject.anchor_state": "inactive",
        },
      },
    ],
    [
      "content for another work package",
      {
        ...activeAnchorState,
        lastContent: {
          ...validAnchor.content,
          "org.matrix.matrix-hookshot.openproject.work_package": { id: 18 },
        },
      },
    ],
    ["invalid event ID", { ...activeAnchorState, anchorEventId: "" }],
  ])("reports unavailable for %s", async (_description, state) => {
    const handler = createAuthenticatedProbeHandler(
      createServices({
        getOpenProjectAnchorState: vi.fn().mockResolvedValue(state),
      }),
    );
    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "unavailable" });
  });

  it("reports inactive for a disconnected project after checking room access", async () => {
    const services = createServices({
      getOpenProjectConnections: vi.fn().mockReturnValue([]),
    });
    await expect(
      createAuthenticatedProbeHandler(services)(request, {
        sender,
        recipientBotUserId: botUserId,
      }),
    ).resolves.toEqual({ result: "not_active" });
    expect(services.assertRoomReadAccess).toHaveBeenCalledOnce();
  });

  it("reports unavailable when connections cannot be found", async () => {
    const handler = createAuthenticatedProbeHandler(
      createServices({
        getOpenProjectConnections: vi.fn().mockImplementation(() => {
          throw new Error("Connection manager is not ready");
        }),
      }),
    );
    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "unavailable" });
  });

  it("does not handle another integration", async () => {
    const services = createServices();
    const handler = createAuthenticatedProbeHandler(services);

    await expect(
      handler(
        { ...request, integration_id: "github" as HookshotIntegrationId },
        { sender, recipientBotUserId: botUserId },
      ),
    ).resolves.toEqual({ result: "unavailable" });
    expect(services.getAnchorEvent).not.toHaveBeenCalled();
  });
});
