import { describe, expect, it, vi } from "vitest";
import type { Intent, StateEvent } from "matrix-bot-sdk";
import { ApiError, ErrCode } from "../../src/api";
import type { BridgeConfig } from "../../src/config/Config";
import { BridgeConfigMessaging } from "../../src/config/sections";
import { BridgeOpenProjectConfig } from "../../src/config/sections/OpenProject";
import {
  OpenProjectConnection,
  type OpenProjectEventsNames,
} from "../../src/Connections/OpenProjectConnection";
import type {
  InstantiateConnectionOpts,
  ProvisionConnectionOpts,
} from "../../src/Connections/IConnection";
import { SetupConnection } from "../../src/Connections/SetupConnection";
import { CommandError } from "../../src/Errors";
import type { UserTokenStore } from "../../src/tokens/UserTokenStore";
import { ConnectionManager } from "../../src/ConnectionManager";
import { createAuthenticatedProbeHandler } from "../../src/AuthenticatedProbeHandler";
import {
  OPENPROJECT_ANCHOR_EVENT_KIND,
  OPENPROJECT_EVENT_SCHEMA_VERSION,
} from "@matrix-hookshot/common/openproject";
import {
  HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
  type HookshotCapabilitiesProbeRequest,
} from "../../src/ToDeviceProtocol";
import { AppserviceMock } from "../utils/AppserviceMock";
import { GrantRejectedError } from "../../src/grants/GrantCheck";
import { OpenProjectGrantChecker } from "../../src/openproject/GrantChecker";
import { BASE_URL, WORK_PACKAGE } from "../openproject/WorkPackageFixtures";

const ROOM_ID = "!openproject:example.test";
const USER_ID = "@user:example.test";
const PROJECT_URL = `${BASE_URL}projects/1`;
const ALL_EVENTS: OpenProjectEventsNames[] = [
  "work_package:created",
  "work_package:updated",
  "work_package:assignee_changed",
  "work_package:description_changed",
  "work_package:duedate_changed",
  "work_package:workpercent_changed",
  "work_package:priority_changed",
  "work_package:responsible_changed",
  "work_package:subject_changed",
];

function createConnection(
  state: Record<string, unknown> = {},
  messaging = new BridgeConfigMessaging(),
  intentOverride?: Intent,
  storageOverride?: InstantiateConnectionOpts["storage"],
  baseUrl = BASE_URL.href,
) {
  const appservice = AppserviceMock.create();
  const intent =
    intentOverride ??
    appservice.getIntentForUserId("@openproject:example.test");
  const config = {
    openProject: new BridgeOpenProjectConfig({
      baseUrl,
      webhook: { secret: "secret" },
    }),
    messaging,
  } as unknown as BridgeConfig;

  const connection = OpenProjectConnection.createConnectionForState(
    ROOM_ID,
    {
      stateKey: "state-key",
      content: {
        url: PROJECT_URL,
        events: ["work_package:updated"],
        ...state,
      },
    } as unknown as StateEvent<Record<string, unknown>>,
    {
      as: appservice,
      intent,
      config,
      tokenStore: {} as UserTokenStore,
      commentProcessor: undefined as never,
      messageClient: undefined as never,
      storage:
        storageOverride ??
        ({
          getOpenProjectActivityState: async () => null,
          setOpenProjectActivityState: async () => undefined,
          getOpenProjectAnchorState: async () => null,
        } as unknown as InstantiateConnectionOpts["storage"]),
    },
  );
  return { connection, intent, appservice };
}

function createConnectionState(
  state: Record<string, unknown> = {},
  intentOverride?: Intent,
  storageOverride?: InstantiateConnectionOpts["storage"],
): OpenProjectConnection {
  return createConnection(
    state,
    new BridgeConfigMessaging(),
    intentOverride,
    storageOverride,
  ).connection;
}

function expectBadValue(state: Record<string, unknown>): void {
  try {
    createConnectionState(state);
    throw new Error("Expected OpenProject state validation to fail");
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).errcode).toBe(ErrCode.BadValue);
  }
}

describe("OpenProjectConnection", () => {
  it.each([
    ["http", ""],
    ["https", ""],
    ["https", "openproject/"],
  ])(
    "uses the same %s OpenProject state key for add and remove with prefix %s",
    async (scheme, prefix) => {
      const appservice = AppserviceMock.create();
      const baseUrl = `${scheme}://openproject.example/${prefix}`;
      const projectUrl = `${baseUrl}projects/1`;
      const inputUrl = `${projectUrl}/work_packages/42`;
      const config = {
        openProject: new BridgeOpenProjectConfig({
          baseUrl,
          webhook: { secret: "secret" },
        }),
        messaging: new BridgeConfigMessaging(),
        checkPermission: () => true,
      } as unknown as BridgeConfig;
      const client = appservice.botIntent.underlyingClient;
      const getRoomStateEvent = vi.fn().mockResolvedValue({ url: projectUrl });
      const sendStateEvent = vi.fn().mockResolvedValue("$removed");
      Object.assign(client, {
        userHasPowerLevelFor: vi.fn().mockResolvedValue(true),
        getRoomStateEvent,
        sendStateEvent,
        sendHtmlNotice: vi.fn().mockResolvedValue(undefined),
      });
      const provision = vi
        .spyOn(OpenProjectConnection, "provisionConnection")
        .mockResolvedValue({ connection: createConnectionState() });
      const setup = new SetupConnection(
        ROOM_ID,
        "!hookshot",
        ["openproject"],
        ["openproject"],
        {
          as: appservice,
          intent: appservice.botIntent,
          config,
          getBotUserForService: () => ({
            userId: appservice.botIntent.userId,
            intent: appservice.botIntent,
          }),
          isBotUserInRoom: () => true,
        } as unknown as ProvisionConnectionOpts,
        async () => {
          throw new Error("Unexpected admin room request");
        },
        vi.fn(),
      );

      try {
        await setup.onOpenProjectAdd(USER_ID, inputUrl);
        await setup.onOpenProjectRemove(USER_ID, inputUrl);

        expect(provision).toHaveBeenCalledWith(
          ROOM_ID,
          USER_ID,
          { url: projectUrl },
          expect.anything(),
        );
        expect(getRoomStateEvent).toHaveBeenCalledWith(
          ROOM_ID,
          OpenProjectConnection.CanonicalEventType,
          projectUrl,
        );
        expect(sendStateEvent).toHaveBeenCalledWith(
          ROOM_ID,
          OpenProjectConnection.CanonicalEventType,
          projectUrl,
          {},
        );
      } finally {
        provision.mockRestore();
      }
    },
  );

  it("rejects provisioning without a selected bot instead of using the requesting bot", async () => {
    const appservice = AppserviceMock.create();
    const requestedIntent = appservice.botIntent;
    const sendStateEvent = vi.spyOn(
      requestedIntent.underlyingClient,
      "sendStateEvent",
    );
    const config = {
      openProject: new BridgeOpenProjectConfig({
        baseUrl: BASE_URL.href,
        webhook: { secret: "secret" },
      }),
      messaging: new BridgeConfigMessaging(),
    } as unknown as BridgeConfig;

    await expect(
      OpenProjectConnection.provisionConnection(
        ROOM_ID,
        USER_ID,
        { url: PROJECT_URL },
        {
          as: appservice,
          intent: requestedIntent,
          config,
          tokenStore: {} as UserTokenStore,
          storage: {} as InstantiateConnectionOpts["storage"],
        } as ProvisionConnectionOpts,
      ),
    ).rejects.toMatchObject({ errcode: ErrCode.NotInRoom });
    expect(sendStateEvent).not.toHaveBeenCalled();
  });

  it("does not add a connection when the selected bot is absent from the room", async () => {
    const appservice = AppserviceMock.create();
    const selectedIntent = appservice.getIntentForUserId(
      "@hookshot_openproject:example.test",
    );
    const config = {
      openProject: new BridgeOpenProjectConfig({
        baseUrl: BASE_URL.href,
        webhook: { secret: "secret" },
      }),
      messaging: new BridgeConfigMessaging(),
    } as unknown as BridgeConfig;
    const pushConnections = vi.fn();
    const setup = new SetupConnection(
      ROOM_ID,
      "!hookshot",
      ["openproject"],
      ["openproject"],
      {
        as: appservice,
        intent: appservice.botIntent,
        config,
        getBotUserForService: () => ({
          userId: selectedIntent.userId,
          intent: selectedIntent,
        }),
        isBotUserInRoom: () => false,
      } as unknown as ProvisionConnectionOpts,
      async () => {
        throw new Error("Unexpected admin room request");
      },
      pushConnections,
    );

    await expect(
      setup.onOpenProjectAdd(USER_ID, PROJECT_URL),
    ).rejects.toMatchObject({
      message: "Selected OpenProject bot is not joined to the room",
      humanError: `Invite ${selectedIntent.userId} to this room and try again.`,
    } satisfies Partial<CommandError>);
    expect(pushConnections).not.toHaveBeenCalled();
  });

  it("checks OpenProject state permissions for the selected bot", async () => {
    const appservice = AppserviceMock.create();
    const selectedIntent = appservice.getIntentForUserId(
      "@hookshot_openproject:example.test",
    );
    const config = {
      openProject: new BridgeOpenProjectConfig({
        baseUrl: BASE_URL.href,
        webhook: { secret: "secret" },
      }),
      messaging: new BridgeConfigMessaging(),
      checkPermission: () => true,
    } as unknown as BridgeConfig;
    const userHasPowerLevelFor = vi.fn().mockResolvedValue(true);
    Object.assign(appservice.botIntent.underlyingClient, {
      userHasPowerLevelFor,
      sendHtmlNotice: vi.fn().mockResolvedValue(undefined),
    });
    const provision = vi
      .spyOn(OpenProjectConnection, "provisionConnection")
      .mockResolvedValue({ connection: createConnectionState() });
    const setup = new SetupConnection(
      ROOM_ID,
      "!hookshot",
      ["openproject"],
      ["openproject"],
      {
        as: appservice,
        intent: appservice.botIntent,
        config,
        getBotUserForService: () => ({
          userId: selectedIntent.userId,
          intent: selectedIntent,
        }),
        isBotUserInRoom: () => true,
      } as unknown as ProvisionConnectionOpts,
      async () => {
        throw new Error("Unexpected admin room request");
      },
      vi.fn(),
    );

    try {
      await setup.onOpenProjectAdd(USER_ID, PROJECT_URL);
      expect(userHasPowerLevelFor).toHaveBeenCalledWith(
        selectedIntent.userId,
        ROOM_ID,
        OpenProjectConnection.CanonicalEventType,
        true,
      );
      expect(provision).toHaveBeenCalledWith(
        ROOM_ID,
        USER_ID,
        { url: PROJECT_URL },
        expect.objectContaining({ intent: selectedIntent }),
      );
    } finally {
      provision.mockRestore();
    }
  });

  it("deletes all active anchors during connection cleanup", async () => {
    const storage = {
      deleteOpenProjectAnchorStates: vi.fn().mockResolvedValue(undefined),
      deleteOpenProjectActivityStates: vi.fn().mockResolvedValue(undefined),
    } as unknown as InstantiateConnectionOpts["storage"];
    const connection = createConnectionState({}, undefined, storage);

    await connection.cleanupTimelineState();

    expect(storage.deleteOpenProjectAnchorStates).toHaveBeenCalledWith(
      connection.connectionId,
    );
    expect(storage.deleteOpenProjectActivityStates).toHaveBeenCalledWith(
      connection.connectionId,
    );
  });

  it("retains a usable connection and its anchors when Matrix state removal fails", async () => {
    const appservice = AppserviceMock.create();
    const intent = appservice.getIntentForUserId("@openproject:example.test");
    intent.underlyingClient.getRoomStateEventContent = vi
      .fn()
      .mockResolvedValue({});
    const sendStateEvent = vi
      .spyOn(intent.underlyingClient, "sendStateEvent")
      .mockRejectedValueOnce(new Error("Matrix unavailable"));
    const ungrant = vi.spyOn(intent.underlyingClient, "setRoomAccountData");
    const storage = {
      deleteOpenProjectAnchorStates: vi.fn().mockResolvedValue(undefined),
      deleteOpenProjectActivityStates: vi.fn().mockResolvedValue(undefined),
    } as unknown as InstantiateConnectionOpts["storage"];
    const connection = createConnectionState({}, intent, storage);
    const manager = new ConnectionManager(
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
      storage,
      undefined as never,
      undefined as never,
    );
    manager.push(connection);

    await expect(
      manager.purgeConnection(ROOM_ID, connection.connectionId, false),
    ).rejects.toThrow("Matrix unavailable");

    expect(manager.getConnectionById(ROOM_ID, connection.connectionId)).toBe(
      connection,
    );
    expect(connection.interestedInProject(1)).toBe(true);
    expect(storage.deleteOpenProjectAnchorStates).not.toHaveBeenCalled();
    expect(storage.deleteOpenProjectActivityStates).not.toHaveBeenCalled();
    expect(ungrant).not.toHaveBeenCalled();

    await manager.purgeConnection(ROOM_ID, connection.connectionId, false);

    expect(sendStateEvent).toHaveBeenCalledTimes(2);
    expect(storage.deleteOpenProjectAnchorStates).toHaveBeenCalledOnce();
    expect(storage.deleteOpenProjectActivityStates).toHaveBeenCalledOnce();
    expect(ungrant).toHaveBeenCalledOnce();
    expect(manager.getConnectionById(ROOM_ID, connection.connectionId)).toBe(
      undefined,
    );
  });

  it("preserves active anchors when room connections are rebuilt", async () => {
    const storage = {
      deleteOpenProjectAnchorStates: vi.fn().mockResolvedValue(undefined),
      deleteOpenProjectActivityStates: vi.fn().mockResolvedValue(undefined),
    } as unknown as InstantiateConnectionOpts["storage"];
    const connection = createConnectionState({}, undefined, storage);
    const manager = new ConnectionManager(
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
      storage,
      undefined as never,
      undefined as never,
    );
    manager.push(connection);

    await manager.removeConnectionsForRoom(ROOM_ID);

    expect(storage.deleteOpenProjectAnchorStates).not.toHaveBeenCalled();
    expect(storage.deleteOpenProjectActivityStates).not.toHaveBeenCalled();
  });

  it("denies probes for a disabled connection even when anchor cleanup fails", async () => {
    let failCleanup!: (error: Error) => void;
    const cleanup = new Promise<void>((_resolve, reject) => {
      failCleanup = reject;
    });
    const storage = {
      deleteOpenProjectAnchorStates: vi.fn().mockReturnValue(cleanup),
      deleteOpenProjectActivityStates: vi.fn().mockResolvedValue(undefined),
    } as unknown as InstantiateConnectionOpts["storage"];
    const intent = AppserviceMock.create().getIntentForUserId(
      "@openproject:example.test",
    );
    intent.underlyingClient.getRoomStateEventContent = vi
      .fn()
      .mockResolvedValue({});
    const connection = createConnectionState({}, intent, storage);
    const manager = new ConnectionManager(
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
      storage,
      undefined as never,
      undefined as never,
    );
    manager.push(connection);

    const anchorEventId = "$active-anchor";
    const anchorContent = {
      "org.matrix.matrix-hookshot.openproject.schema_version":
        OPENPROJECT_EVENT_SCHEMA_VERSION,
      "org.matrix.matrix-hookshot.openproject.event_kind":
        OPENPROJECT_ANCHOR_EVENT_KIND,
      "org.matrix.matrix-hookshot.openproject.anchor_state": "active",
      "org.matrix.matrix-hookshot.openproject.project": { id: 1 },
      "org.matrix.matrix-hookshot.openproject.work_package": { id: 50 },
    };
    const getOpenProjectAnchorState = vi.fn().mockResolvedValue({
      anchorEventId,
      lockVersion: 1,
      lastContent: anchorContent,
    });
    const probe = createAuthenticatedProbeHandler({
      getAnchorEvent: vi.fn().mockResolvedValue({
        room_id: ROOM_ID,
        sender: connection.botUserId,
        content: anchorContent,
      }),
      getOpenProjectConnections: (projectId) =>
        manager.getConnectionsForOpenProject(projectId).map((candidate) => ({
          connectionId: candidate.connectionId,
          roomId: candidate.roomId,
          botUserId: candidate.botUserId,
        })),
      getOpenProjectAnchorState,
      assertRoomReadAccess: vi.fn().mockResolvedValue(undefined),
      getOpenProjectForUser: vi.fn().mockResolvedValue({}),
    });
    const request: HookshotCapabilitiesProbeRequest = {
      v: HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
      request_id: "request-1",
      requesting_device_id: "ELEMENTDEVICE",
      integration_id: "openproject",
      room_id: ROOM_ID,
      anchor_event_id: anchorEventId,
    };
    const context = {
      sender: "@alice:example.test",
      recipientBotUserId: connection.botUserId,
    };

    await expect(probe(request, context)).resolves.toEqual({
      result: "ok",
      connection: "connected",
    });

    const pendingPurge = manager.purgeConnection(
      ROOM_ID,
      connection.connectionId,
      false,
    );
    await vi.waitFor(() =>
      expect(storage.deleteOpenProjectAnchorStates).toHaveBeenCalledOnce(),
    );
    await expect(probe(request, context)).resolves.toEqual({
      result: "not_active",
    });
    expect(getOpenProjectAnchorState).toHaveBeenCalledTimes(1);

    failCleanup(new Error("Redis unavailable"));
    await expect(pendingPurge).rejects.toThrow("Redis unavailable");
    expect(manager.getConnectionById(ROOM_ID, connection.connectionId)).toBe(
      connection,
    );
    expect(manager.getConnectionsForOpenProject(1)).toEqual([]);
    await expect(probe(request, context)).resolves.toEqual({
      result: "not_active",
    });
  });

  it("uses the deployment-selected bot when provisioning", async () => {
    const appservice = AppserviceMock.create();
    const requestedIntent = appservice.getIntentForUserId(
      "@hookshot:example.test",
    );
    const selectedIntent = appservice.getIntentForUserId(
      "@hookshot_openproject:example.test",
    );
    const baseUrl = `${BASE_URL}openproject/`;
    const projectUrl = `${baseUrl}projects/1`;
    const config = {
      openProject: new BridgeOpenProjectConfig({
        baseUrl,
        webhook: { secret: "secret" },
      }),
      messaging: new BridgeConfigMessaging(),
    } as unknown as BridgeConfig;
    const tokenStore = {
      getOpenProjectForUser: async () => ({
        getProject: async () => ({}),
      }),
    } as unknown as UserTokenStore;

    const result = await OpenProjectConnection.provisionConnection(
      ROOM_ID,
      "@alice:example.test",
      { url: `${projectUrl}/work_packages/42?tab=overview` },
      {
        as: appservice,
        intent: requestedIntent,
        config,
        tokenStore,
        commentProcessor: undefined as never,
        messageClient: undefined as never,
        storage: {} as InstantiateConnectionOpts["storage"],
        getAllConnectionsOfType: () => [],
        getBotUserForService: () => ({
          userId: selectedIntent.userId,
          intent: selectedIntent,
        }),
        isBotUserInRoom: () => true,
      },
    );

    expect(result.connection.botUserId).toBe(selectedIntent.userId);
    expect(result.connection.stateKey).toBe(projectUrl);
    expect(requestedIntent.sentEvents).toHaveLength(0);
    expect(result.connection.getProvisionerDetails().config.anchors).toEqual(
      [],
    );
  });

  it("rejects provisioning when the selected bot is not joined", async () => {
    const appservice = AppserviceMock.create();
    const selectedIntent = appservice.getIntentForUserId(
      "@hookshot_openproject:example.test",
    );
    const config = {
      openProject: new BridgeOpenProjectConfig({
        baseUrl: BASE_URL.href,
        webhook: { secret: "secret" },
      }),
      messaging: new BridgeConfigMessaging(),
    } as unknown as BridgeConfig;

    await expect(
      OpenProjectConnection.provisionConnection(
        ROOM_ID,
        "@alice:example.test",
        { url: PROJECT_URL },
        {
          as: appservice,
          intent: selectedIntent,
          config,
          tokenStore: {} as UserTokenStore,
          commentProcessor: undefined as never,
          messageClient: undefined as never,
          storage: {} as InstantiateConnectionOpts["storage"],
          getAllConnectionsOfType: () => [],
          getBotUserForService: () => ({
            userId: selectedIntent.userId,
            intent: selectedIntent,
          }),
          isBotUserInRoom: () => false,
        },
      ),
    ).rejects.toMatchObject({ errcode: ErrCode.NotInRoom });
  });

  describe("state validation", () => {
    it("accepts a complete state config", () => {
      const connection = createConnectionState({
        events: ALL_EVENTS,
        anchors: ["work_package:created"],
        commandPrefix: "!openproject",
        priority: 5,
      });

      expect(connection.projectId).toBe(1);
      expect(connection.priority).toBe(5);
      expect(connection.getProvisionerDetails().config.anchors).toEqual([
        "work_package:created",
      ]);
      for (const event of ALL_EVENTS) {
        expect(connection.isInterestedInHookEvent(event)).toBe(true);
      }
    });

    it("defaults events when they are omitted", () => {
      const connection = createConnectionState({ events: undefined });

      expect(connection.isInterestedInHookEvent("work_package:created")).toBe(
        true,
      );
      expect(connection.isInterestedInHookEvent("work_package:updated")).toBe(
        true,
      );
      expect(
        connection.isInterestedInHookEvent("work_package:subject_changed"),
      ).toBe(false);
    });

    it("normalizes legacy connections without anchors to an empty list", () => {
      const connection = createConnectionState({ anchors: undefined });

      expect(connection.getProvisionerDetails().config.anchors).toEqual([]);
    });

    it.each([
      ["a missing URL", { url: undefined }],
      ["a non-string URL", { url: 123 }],
      ["an invalid URL", { url: "not a URL" }],
      [
        "a URL with a different origin",
        { url: "https://other.example/projects/1" },
      ],
    ])("rejects %s", (_description, state) => {
      expectBadValue(state);
    });

    it.each([
      "not-a-project",
      "other/projects/1",
      "projects/1abc",
      "projects/0",
      "projects/9007199254740992",
    ])("rejects malformed project path %s", (path) => {
      expectBadValue({ url: `${BASE_URL}${path}` });
    });

    it("validates project paths against the configured prefix", () => {
      const baseUrl = `${BASE_URL}openproject/`;
      expect(
        createConnection(
          { url: `${baseUrl}projects/1` },
          undefined,
          undefined,
          undefined,
          baseUrl,
        ).connection.projectId,
      ).toBe(1);
      for (const url of [
        `${BASE_URL}projects/1`,
        `${BASE_URL}openproject-other/projects/1`,
      ]) {
        expect(() =>
          createConnection({ url }, undefined, undefined, undefined, baseUrl),
        ).toThrow(ApiError);
      }
    });

    it.each([
      ["a non-string command prefix", { commandPrefix: 123 }],
      ["a command prefix that is too short", { commandPrefix: "!" }],
      [
        "a command prefix that is too long",
        { commandPrefix: "!" + "a".repeat(48) },
      ],
    ])("rejects %s", (_description, state) => {
      expectBadValue(state);
    });

    it("rejects an unsupported event name", () => {
      expectBadValue({ events: ["work_package:not_real"] });
    });

    it.each([
      ["an unsupported anchor event", ["work_package:updated"]],
      ["a non-array anchor value", "work_package:created"],
      ["a null anchor value", null],
    ])("rejects %s", (_description, anchors) => {
      expectBadValue({ anchors });
    });
  });

  it("persists anchors when editing a connection", async () => {
    const appservice = AppserviceMock.create();
    const intent = appservice.getIntentForUserId("@openproject:example.test");
    const connection = createConnectionState({ anchors: [] }, intent);
    const sendStateEventSpy = vi
      .spyOn(intent.underlyingClient, "sendStateEvent")
      .mockResolvedValue("$state");

    await connection.provisionerUpdateConfig("@alice:example.test", {
      anchors: ["work_package:created"],
    });

    expect(sendStateEventSpy).toHaveBeenCalledWith(
      ROOM_ID,
      OpenProjectConnection.CanonicalEventType,
      "state-key",
      expect.objectContaining({ anchors: ["work_package:created"] }),
    );
    expect(connection.getProvisionerDetails().config.anchors).toEqual([
      "work_package:created",
    ]);
    sendStateEventSpy.mockRestore();
  });

  describe("showUrlPreviews", () => {
    it.each([true, false])(
      "keeps showUrlPreviews=%s from the room state",
      (showUrlPreviews) => {
        const connection = createConnectionState({ showUrlPreviews });

        expect(connection.getProvisionerDetails().config.showUrlPreviews).toBe(
          showUrlPreviews,
        );
      },
    );

    it("rejects a non-boolean showUrlPreviews", () => {
      expectBadValue({ showUrlPreviews: "false" });
    });

    it.each([
      [undefined, false],
      [false, true],
      [true, false],
    ])(
      "saves a showUrlPreviews change from %s to %s to the room state",
      async (from, to) => {
        const { connection, intent } = createConnection({
          showUrlPreviews: from,
        });
        const sendStateEvent = vi.spyOn(
          intent.underlyingClient,
          "sendStateEvent",
        );

        await connection.provisionerUpdateConfig(USER_ID, {
          ...connection.getProvisionerDetails().config,
          showUrlPreviews: to,
        });

        expect(sendStateEvent).toHaveBeenCalledExactlyOnceWith(
          ROOM_ID,
          OpenProjectConnection.CanonicalEventType,
          "state-key",
          expect.objectContaining({ showUrlPreviews: to }),
        );
        expect(connection.getProvisionerDetails().config.showUrlPreviews).toBe(
          to,
        );
      },
    );

    it("disables URL previews on messages after turning showUrlPreviews off", async () => {
      const { connection, intent } = createConnection();

      await connection.provisionerUpdateConfig(USER_ID, {
        ...connection.getProvisionerDetails().config,
        showUrlPreviews: false,
      });
      await connection.onWorkPackageUpdated({
        action: "work_package:updated",
        work_package: WORK_PACKAGE,
      });

      expect(intent.sentEvents).toHaveLength(1);
      expect(intent.sentEvents[0].content["com.beeper.linkpreviews"]).toEqual(
        [],
      );
    });

    it("allows URL previews on messages after turning showUrlPreviews on, even when disabled globally", async () => {
      const { connection, intent } = createConnection(
        { showUrlPreviews: false },
        new BridgeConfigMessaging({ allowUrlPreviews: false }),
      );

      await connection.provisionerUpdateConfig(USER_ID, {
        ...connection.getProvisionerDetails().config,
        showUrlPreviews: true,
      });
      await connection.onWorkPackageUpdated({
        action: "work_package:updated",
        work_package: WORK_PACKAGE,
      });

      expect(intent.sentEvents).toHaveLength(1);
      expect(
        intent.sentEvents[0].content["com.beeper.linkpreviews"],
      ).toBeUndefined();
    });
  });
});

describe("OpenProjectConnection grants", () => {
  const OTHER_USER = "@bob:example.test";
  const OTHER_PROJECT_URL = `${BASE_URL}projects/2`;

  it("checks the grant when a state update changes the project", async () => {
    const { connection, appservice, intent } = createConnection();
    await new OpenProjectGrantChecker(
      appservice,
      intent,
      {} as UserTokenStore,
      BASE_URL,
    ).grantConnection(ROOM_ID, { url: PROJECT_URL });
    await expect(
      connection.onStateUpdate({
        content: { url: OTHER_PROJECT_URL, events: ["work_package:updated"] },
        event_id: "$state",
        origin_server_ts: 0,
        sender: OTHER_USER,
        state_key: "state-key",
        type: OpenProjectConnection.CanonicalEventType,
      }),
    ).rejects.toBeInstanceOf(GrantRejectedError);
    expect(connection.getProvisionerDetails().config.url).toBe(PROJECT_URL);
  });

  it("will fall back to checking the sender's OpenProject access", async () => {
    const appservice = AppserviceMock.create();
    const getProject = vi.fn(async () => ({}));
    const tokenStore = {
      getOpenProjectForUser: async (userId: string) =>
        userId === USER_ID ? { getProject } : null,
    } as unknown as UserTokenStore;
    const checker = new OpenProjectGrantChecker(
      appservice,
      appservice.botIntent,
      tokenStore,
      BASE_URL,
    );

    await expect(
      checker.assertConnectionGranted(
        ROOM_ID,
        { url: OTHER_PROJECT_URL },
        OTHER_USER,
      ),
    ).rejects.toBeInstanceOf(GrantRejectedError);
    await checker.assertConnectionGranted(
      ROOM_ID,
      { url: OTHER_PROJECT_URL },
      USER_ID,
    );
    expect(getProject).toHaveBeenCalledWith(2);
  });
});
