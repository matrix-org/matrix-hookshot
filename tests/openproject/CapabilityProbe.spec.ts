import { describe, expect, it, vi } from "vitest";

import {
  HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
  HookshotCapabilitiesProbeRequest,
  type HookshotIntegrationId,
} from "../../src/ToDeviceProtocol";
import {
  OPENPROJECT_ANCHOR_EVENT_KIND,
  OPENPROJECT_EVENT_SCHEMA_VERSION,
} from "@matrix-hookshot/common/openproject";
import {
  OpenProjectCapabilityConnection,
  OpenProjectProbeServices,
  createOpenProjectProbeHandler,
} from "../../src/openproject/CapabilityProbe";
import type { OpenProjectAnchorState } from "../../src/openproject/State";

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

type OpenProjectProbeTestServices = OpenProjectProbeServices & {
  evaluateCardActions: OpenProjectCapabilityConnection["evaluateCardActions"];
};

function createServices(
  overrides: Partial<OpenProjectProbeServices> & {
    evaluateCardActions?: OpenProjectCapabilityConnection["evaluateCardActions"];
  } = {},
): OpenProjectProbeTestServices {
  const evaluateCardActions =
    overrides.evaluateCardActions ??
    vi.fn().mockResolvedValue({
      status: "evaluated",
      assignSelf: {
        status: "eligible",
        action: "assign_self",
        workPackageId: 17,
        lockVersion: 1,
        targetHref: "/api/v3/users/7",
      },
      markDone: {
        status: "eligible",
        action: "mark_done",
        workPackageId: 17,
        lockVersion: 1,
        targetHref: "/api/v3/statuses/9",
      },
    });
  const defaultConnections = vi.fn().mockReturnValue([
    {
      connectionId: "connection-1",
      roomId,
      botUserId,
      projectId: 42,
      commandPrefix: "!openproject demo",
      evaluateCardActions,
    },
  ]);
  return {
    getAnchorEvent: vi.fn().mockResolvedValue(validAnchor),
    assertRoomReadAccess: vi.fn().mockResolvedValue(undefined),
    canSendRoomMessage: vi.fn().mockResolvedValue(true),
    hasOpenProjectCommandPermission: vi.fn().mockReturnValue(true),
    hasOpenProjectLoginPermission: vi.fn().mockReturnValue(true),
    isLoginServiceConfigured: vi.fn().mockReturnValue(true),
    getOpenProjectConnections: defaultConnections,
    getOpenProjectAnchorState: vi.fn().mockResolvedValue(activeAnchorState),
    ...overrides,
    evaluateCardActions,
  } as OpenProjectProbeTestServices;
}

describe("authenticated Hookshot probe", () => {
  it("returns only eligible actions with the matched connection's command prefix", async () => {
    const services = createServices();
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({
      result: "ok",
      connection: "connected",
      actions: [
        {
          id: "assign_self",
          label: "Assign to me",
          command: "!openproject demo assign 17",
        },
        {
          id: "mark_done",
          label: "Mark as done",
          command: "!openproject demo close 17",
        },
      ],
    });
    expect(services.hasOpenProjectLoginPermission).not.toHaveBeenCalled();
    expect(services.isLoginServiceConfigured).not.toHaveBeenCalled();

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
    expect(services.evaluateCardActions).toHaveBeenCalledWith(sender, 17);
    expect(services.canSendRoomMessage).toHaveBeenCalledWith(
      sender,
      roomId,
      botUserId,
    );
    expect(services.getOpenProjectConnections).toHaveBeenCalledWith(42);
    expect(services.getOpenProjectAnchorState).toHaveBeenCalledWith(
      "connection-1",
      17,
    );
  });

  it("reports not_connected and advertises configured login", async () => {
    const services = createServices({
      evaluateCardActions: vi.fn().mockResolvedValue({
        status: "not_connected",
      }),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({
      result: "not_connected",
      connection: "not_connected",
      login: "available",
    });
    expect(services.hasOpenProjectLoginPermission).toHaveBeenCalledWith(sender);
    expect(services.isLoginServiceConfigured).toHaveBeenCalledOnce();
  });

  it("reports denied login capability when the sender lacks login permission", async () => {
    const services = createServices({
      evaluateCardActions: vi.fn().mockResolvedValue({
        status: "not_connected",
      }),
      hasOpenProjectLoginPermission: vi.fn().mockReturnValue(false),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({
      result: "not_connected",
      connection: "not_connected",
      login: "not_authorized",
    });
    expect(services.isLoginServiceConfigured).not.toHaveBeenCalled();
  });

  it("reports unavailable login capability when OpenProject OAuth is disabled", async () => {
    const services = createServices({
      evaluateCardActions: vi.fn().mockResolvedValue({
        status: "not_connected",
      }),
      isLoginServiceConfigured: vi.fn().mockReturnValue(false),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({
      result: "not_connected",
      connection: "not_connected",
      login: "unavailable",
    });
  });

  it("returns an empty action list when both actions are ineligible", async () => {
    const services = createServices({
      evaluateCardActions: vi.fn().mockResolvedValue({
        status: "evaluated",
        assignSelf: { status: "ineligible", reason: "already_assigned" },
        markDone: { status: "stale_target", reason: "configured_status_open" },
      }),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({
      result: "ok",
      connection: "connected",
      actions: [],
    });
  });

  it("keeps a connected read-only account successful with no mutation actions", async () => {
    const services = createServices({
      evaluateCardActions: vi.fn().mockResolvedValue({
        status: "evaluated",
        assignSelf: {
          status: "not_authorized",
          reason: "openproject_permission",
        },
        markDone: {
          status: "not_authorized",
          reason: "openproject_permission",
        },
      }),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({
      result: "ok",
      connection: "connected",
      actions: [],
    });
  });

  it("includes only the actions authorized for the connected account", async () => {
    const services = createServices({
      evaluateCardActions: vi.fn().mockResolvedValue({
        status: "evaluated",
        assignSelf: {
          status: "eligible",
          action: "assign_self",
          workPackageId: 17,
          lockVersion: 1,
          targetHref: "/api/v3/users/7",
        },
        markDone: {
          status: "not_authorized",
          reason: "openproject_permission",
        },
      }),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({
      result: "ok",
      connection: "connected",
      actions: [
        {
          id: "assign_self",
          label: "Assign to me",
          command: "!openproject demo assign 17",
        },
      ],
    });
  });

  it("does not return partial actions when either eligibility check is unavailable", async () => {
    const services = createServices({
      evaluateCardActions: vi.fn().mockResolvedValue({
        status: "evaluated",
        assignSelf: {
          status: "not_authorized",
          reason: "openproject_permission",
        },
        markDone: { status: "unavailable", reason: "openproject_error" },
      }),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "unavailable" });
  });

  it("requires OpenProject command permission", async () => {
    const services = createServices({
      hasOpenProjectCommandPermission: vi.fn().mockReturnValue(false),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "not_authorized" });
    expect(services.canSendRoomMessage).not.toHaveBeenCalled();
    expect(services.evaluateCardActions).not.toHaveBeenCalled();
  });

  it("requires power to send room messages", async () => {
    const services = createServices({
      canSendRoomMessage: vi.fn().mockResolvedValue(false),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "not_authorized" });
    expect(services.evaluateCardActions).not.toHaveBeenCalled();
  });

  it("fails closed if the anchor is replaced during evaluation", async () => {
    const services = createServices({
      getOpenProjectAnchorState: vi
        .fn()
        .mockResolvedValueOnce(activeAnchorState)
        .mockResolvedValueOnce(null),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "not_authorized" });
  });

  it("fails closed if the connection is removed during evaluation", async () => {
    const connections = [
      {
        connectionId: "connection-1",
        roomId,
        botUserId,
        projectId: 42,
        commandPrefix: "!openproject demo",
        evaluateCardActions: vi.fn().mockResolvedValue({
          status: "evaluated",
          assignSelf: { status: "ineligible", reason: "already_assigned" },
          markDone: { status: "ineligible", reason: "already_closed" },
        }),
      },
    ];
    const services = createServices({
      getOpenProjectConnections: vi
        .fn()
        .mockReturnValueOnce(connections)
        .mockReturnValueOnce([]),
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({ result: "not_authorized" });
  });

  it("uses the current prefix after rechecking the connection", async () => {
    const evaluateCardActions = vi.fn().mockResolvedValue({
      status: "evaluated",
      assignSelf: {
        status: "eligible",
        action: "assign_self",
        workPackageId: 17,
        lockVersion: 1,
        targetHref: "/api/v3/users/7",
      },
      markDone: { status: "ineligible", reason: "already_closed" },
    });
    const connection = {
      connectionId: "connection-1",
      roomId,
      botUserId,
      projectId: 42,
      commandPrefix: "!openproject updated-project",
      evaluateCardActions,
    };
    const services = createServices({
      getOpenProjectConnections: vi
        .fn()
        .mockReturnValueOnce([
          { ...connection, commandPrefix: "!openproject old-project" },
        ])
        .mockReturnValueOnce([connection]),
      evaluateCardActions,
    });
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(request, { sender, recipientBotUserId: botUserId }),
    ).resolves.toEqual({
      result: "ok",
      connection: "connected",
      actions: [
        {
          id: "assign_self",
          label: "Assign to me",
          command: "!openproject updated-project assign 17",
        },
      ],
    });
  });

  it.each([403, 404, 500])(
    "maps anchor lookup HTTP status %i without exposing event details",
    async (status) => {
      const services = createServices({
        getAnchorEvent: vi.fn().mockRejectedValue({ statusCode: status }),
      });
      const handler = createOpenProjectProbeHandler(services);

      await expect(
        handler(request, { sender, recipientBotUserId: botUserId }),
      ).resolves.toEqual({
        result: status === 500 ? "unavailable" : "not_authorized",
      });
    },
  );

  type AnchorPatch = {
    room_id?: string;
    sender?: string;
    content?: unknown;
  };

  it.each([
    ["another sender", { sender: "@other:example.org" }],
    ["another room", { room_id: "!other:example.org" }],
    [
      "an unmarked event",
      {
        content: {
          "org.matrix.matrix-hookshot.openproject.project": { id: 42 },
        },
      },
    ],
  ] as Array<[string, AnchorPatch]>)(
    "rejects %s",
    async (_description, patch) => {
      const services = createServices({
        getAnchorEvent: vi.fn().mockResolvedValue({ ...validAnchor, ...patch }),
      });
      await expect(
        createOpenProjectProbeHandler(services)(request, {
          sender,
          recipientBotUserId: botUserId,
        }),
      ).resolves.toEqual({ result: "not_authorized" });
      expect(services.assertRoomReadAccess).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["1.5.0", "ok"],
    ["2.0.0", "not_authorized"],
  ] as const)("checks schema compatibility for %s", async (version, result) => {
    const services = createServices({
      getAnchorEvent: vi.fn().mockResolvedValue({
        ...validAnchor,
        content: {
          ...validAnchor.content,
          "org.matrix.matrix-hookshot.openproject.schema_version": version,
        },
      }),
    });
    expect(
      (
        await createOpenProjectProbeHandler(services)(request, {
          sender,
          recipientBotUserId: botUserId,
        })
      ).result,
    ).toBe(result);
  });

  const inactiveEvent = {
    ...validAnchor,
    content: {
      ...validAnchor.content,
      "org.matrix.matrix-hookshot.openproject.anchor_state": "inactive",
    },
  };
  it.each([
    [
      "an inactive event",
      { getAnchorEvent: vi.fn().mockResolvedValue(inactiveEvent) },
    ],
    [
      "a disconnected project",
      { getOpenProjectConnections: vi.fn().mockReturnValue([]) },
    ],
    [
      "a missing anchor",
      { getOpenProjectAnchorState: vi.fn().mockResolvedValue(null) },
    ],
    [
      "a superseded anchor",
      {
        getOpenProjectAnchorState: vi
          .fn()
          .mockResolvedValue({ ...activeAnchorState, anchorEventId: "$new" }),
      },
    ],
  ])("reports %s after checking room access", async (_label, overrides) => {
    const services = createServices(overrides);
    await expect(
      createOpenProjectProbeHandler(services)(request, {
        sender,
        recipientBotUserId: botUserId,
      }),
    ).resolves.toEqual({ result: "not_active" });
    expect(services.assertRoomReadAccess).toHaveBeenCalledOnce();
    expect(services.evaluateCardActions).not.toHaveBeenCalled();
  });

  it.each([
    [
      "an inactive event",
      { getAnchorEvent: vi.fn().mockResolvedValue(inactiveEvent) },
    ],
    [
      "a disconnected project",
      { getOpenProjectConnections: vi.fn().mockReturnValue([]) },
    ],
    [
      "a missing anchor",
      { getOpenProjectAnchorState: vi.fn().mockResolvedValue(null) },
    ],
  ])(
    "does not reveal %s to a user outside the room",
    async (_label, overrides) => {
      const services = createServices({
        ...overrides,
        assertRoomReadAccess: vi
          .fn()
          .mockRejectedValue(new Error("not joined")),
      });
      await expect(
        createOpenProjectProbeHandler(services)(request, {
          sender,
          recipientBotUserId: botUserId,
        }),
      ).resolves.toEqual({ result: "not_authorized" });
      expect(services.getOpenProjectAnchorState).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "inactive stored content",
      { ...activeAnchorState, lastContent: inactiveEvent.content },
    ],
    [
      "another work package",
      {
        ...activeAnchorState,
        lastContent: {
          ...validAnchor.content,
          "org.matrix.matrix-hookshot.openproject.work_package": { id: 18 },
        },
      },
    ],
    ["an invalid event ID", { ...activeAnchorState, anchorEventId: "" }],
  ])("reports unavailable for %s", async (_label, state) => {
    const services = createServices({
      getOpenProjectAnchorState: vi.fn().mockResolvedValue(state),
    });
    await expect(
      createOpenProjectProbeHandler(services)(request, {
        sender,
        recipientBotUserId: botUserId,
      }),
    ).resolves.toEqual({ result: "unavailable" });
  });

  it.each(["connections", "storage"])(
    "reports unavailable when %s cannot be read",
    async (failure) => {
      const services = createServices(
        failure === "connections"
          ? {
              getOpenProjectConnections: vi.fn().mockImplementation(() => {
                throw new Error("unavailable");
              }),
            }
          : {
              getOpenProjectAnchorState: vi
                .fn()
                .mockRejectedValue(new Error("unavailable")),
            },
      );
      await expect(
        createOpenProjectProbeHandler(services)(request, {
          sender,
          recipientBotUserId: botUserId,
        }),
      ).resolves.toEqual({ result: "unavailable" });
    },
  );

  it("uses a current anchor even if another connection has invalid storage", async () => {
    const evaluateCardActions = vi.fn().mockResolvedValue({
      status: "evaluated",
      assignSelf: { status: "ineligible" },
      markDone: { status: "ineligible" },
    });
    const connection = {
      connectionId: "one",
      roomId,
      botUserId,
      projectId: 42,
      commandPrefix: "!openproject demo",
      evaluateCardActions,
    };
    const services = createServices({
      getOpenProjectConnections: vi
        .fn()
        .mockReturnValue([connection, { ...connection, connectionId: "two" }]),
      getOpenProjectAnchorState: vi
        .fn()
        .mockImplementation(async (id: string) =>
          id === "one"
            ? { ...activeAnchorState, lastContent: null }
            : activeAnchorState,
        ),
    });
    expect(
      (
        await createOpenProjectProbeHandler(services)(request, {
          sender,
          recipientBotUserId: botUserId,
        })
      ).result,
    ).toBe("ok");
  });

  it("does not handle another integration", async () => {
    const services = createServices();
    const handler = createOpenProjectProbeHandler(services);

    await expect(
      handler(
        { ...request, integration_id: "github" as HookshotIntegrationId },
        { sender, recipientBotUserId: botUserId },
      ),
    ).resolves.toEqual({ result: "unavailable" });
    expect(services.getAnchorEvent).not.toHaveBeenCalled();
  });
});
