// @vitest-environment happy-dom

import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { fireEvent, render, screen } from "@testing-library/react";
import type {
  RoomStateEvent,
  Watchable,
} from "@element-hq/element-web-module-api";
import HookshotOpenProjectModule from "../src";
import { OpenProjectAnchorRenderer } from "../src/OpenProjectAnchorRenderer";
import { OpenProjectActivityRenderer } from "../src/OpenProjectActivityRenderer";
import { MockProfile, MockToDeviceApi } from "./helpers/MockToDeviceApi";
import {
  OPENPROJECT_EVENT_SCHEMA_VERSION,
  OPENPROJECT_ACTIVITY_EVENT_KIND,
} from "@matrix-hookshot/common/openproject";
import {
  anchorEventId,
  inactiveReplacement,
} from "./fixtures/OpenProjectContractFixtures";
import {
  OPENPROJECT_WORK_PACKAGE_CREATED_EVENT,
  OPENPROJECT_WORK_PACKAGE_UPDATED_EVENT,
  SYNTHETIC_OPENPROJECT_WORK_PACKAGE_CHANGED_EVENT,
} from "./fixtures/OpenProjectEventFixtures";

function createInactiveAnchorEvent() {
  return {
    ...OPENPROJECT_WORK_PACKAGE_CREATED_EVENT,
    eventId: anchorEventId,
    roomId: "!openproject:example.org",
    content: inactiveReplacement["m.new_content"],
  };
}

function createConnectionState(
  stateKey: string,
  content: Record<string, unknown>,
): RoomStateEvent {
  return { stateKey, content };
}

function createUpdateEvent({
  workPackageId = 41,
  actorId = 7,
  actorName = "OpenProject User",
  includeActor = true,
}: {
  workPackageId?: number;
  actorId?: number;
  actorName?: string;
  includeActor?: boolean;
} = {}) {
  return {
    ...OPENPROJECT_WORK_PACKAGE_CREATED_EVENT,
    eventId: "$activity-event:example.test",
    roomId: "!activity-room:example.test",
    content: {
      msgtype: "m.notice",
      body: "Updated the subject",
      "org.matrix.matrix-hookshot.openproject.schema_version":
        OPENPROJECT_EVENT_SCHEMA_VERSION,
      "org.matrix.matrix-hookshot.openproject.event_kind":
        OPENPROJECT_ACTIVITY_EVENT_KIND,
      "org.matrix.matrix-hookshot.openproject.work_package": {
        id: workPackageId,
        subject: "This is an updated task",
        url: "https://elementio-demo.openproject.com/projects/demo-project/work_packages/41",
      },
      "org.matrix.matrix-hookshot.openproject.anchor_event_id":
        "$original-anchor:example.test",
      ...(includeActor
        ? {
            "org.matrix.matrix-hookshot.openproject.actor": {
              id: actorId,
              name: actorName,
            },
          }
        : {}),
      "org.matrix.matrix-hookshot.openproject.changes": ["updated the subject"],
    },
  };
}

function createStateWatchable(initialValue: RoomStateEvent[]) {
  let value = initialValue;
  const listeners = new Set<(nextValue: RoomStateEvent[]) => void>();
  const watchable = {
    get value() {
      return value;
    },
    set value(nextValue: RoomStateEvent[]) {
      value = nextValue;
      for (const listener of listeners) listener(value);
    },
    watch(listener: (nextValue: RoomStateEvent[]) => void) {
      listeners.add(listener);
    },
    unwatch(listener: (nextValue: RoomStateEvent[]) => void) {
      listeners.delete(listener);
    },
  };

  return watchable as Watchable<RoomStateEvent[]>;
}

function createRoomListWatchable(initialRoomIds: string[]) {
  let value = initialRoomIds.map((id) => ({ id }));
  const listeners = new Set<(rooms: { id: string }[]) => void>();
  return {
    get value() {
      return value;
    },
    watch(listener: (rooms: { id: string }[]) => void) {
      listeners.add(listener);
    },
    unwatch(listener: (rooms: { id: string }[]) => void) {
      listeners.delete(listener);
    },
    setRoomIds(roomIds: string[]) {
      value = roomIds.map((id) => ({ id }));
      for (const listener of listeners) listener(value);
    },
  };
}

function createModuleRegistration(
  configureOpenProjectBot = false,
  options: {
    roomIds?: string[];
    roomStates?: Map<string, Watchable<RoomStateEvent[]>>;
    roomListReady?: Promise<void>;
  } = {},
) {
  const registerMessageRenderer = vi.fn();
  const toMatrixToLink = vi.fn().mockResolvedValue(undefined);
  const roomListWatchable = createRoomListWatchable(options.roomIds ?? []);
  const getRoom = vi.fn((roomId: string) => {
    const roomState = options.roomStates?.get(roomId);
    return roomState
      ? {
          id: roomId,
          getStateEvents: vi.fn(() => roomState),
        }
      : null;
  });
  const api = {
    config: {
      get: () =>
        configureOpenProjectBot
          ? {
              "org.matrix.matrix-hookshot": {
                integrationBots: {
                  openproject: "@hookshot_openproject:example.org",
                },
              },
            }
          : undefined,
    },
    customComponents: { registerMessageRenderer },
    profile: new MockProfile(),
    navigation: { toMatrixToLink },
    client: { toDevice: new MockToDeviceApi(), getRoom },
    stores: {
      roomListStore: {
        waitForReady: vi.fn(() => options.roomListReady ?? Promise.resolve()),
        getRooms: () => roomListWatchable,
      },
    },
  } as unknown as ConstructorParameters<typeof HookshotOpenProjectModule>[0];

  return {
    registerMessageRenderer,
    toMatrixToLink,
    getRoom,
    roomListWatchable,
    load: () => new HookshotOpenProjectModule(api).load(),
  };
}

describe("OpenProject Element Web module", () => {
  it("requires Element Web module API 2.6.0 or newer for room state and to-device", () => {
    expect(HookshotOpenProjectModule.moduleApiVersion).toBe("^2.6.0");
  });

  it("registers separate anchor and update renderers with their hints", async () => {
    const { registerMessageRenderer, load } = createModuleRegistration();

    await load();

    expect(registerMessageRenderer).toHaveBeenCalledTimes(3);
    expect(registerMessageRenderer.mock.calls[0][2]).toEqual({
      allowEditingEvent: false,
      renderSenderProfile: false,
    });
    expect(registerMessageRenderer.mock.calls[1][2]).toMatchObject({
      allowEditingEvent: false,
      renderAsInfoMessage: true,
      renderGroupSummary: {
        getKey: expect.any(Function),
        getSummary: expect.any(Function),
      },
    });
  });

  it("does not block module startup while the room list is loading", async () => {
    let resolveRoomListReady!: () => void;
    const roomListReady = new Promise<void>((resolve) => {
      resolveRoomListReady = resolve;
    });
    const { registerMessageRenderer, load } = createModuleRegistration(false, {
      roomListReady,
    });

    await load();

    expect(registerMessageRenderer).toHaveBeenCalledTimes(3);
    resolveRoomListReady();
  });

  it("selects only validated, versioned anchors and updates", async () => {
    const anchorRoomId = "!openproject:example.org";
    const activityRoomId = "!activity-room:example.test";
    const stateForRoom = () =>
      createStateWatchable([
        createConnectionState("project", {
          url: "https://openproject.example/projects/one",
        }),
      ]);
    const { registerMessageRenderer, load } = createModuleRegistration(false, {
      roomIds: [anchorRoomId, activityRoomId],
      roomStates: new Map([
        [anchorRoomId, stateForRoom()],
        [activityRoomId, stateForRoom()],
      ]),
    });
    await load();
    const [shouldRenderAnchor] = registerMessageRenderer.mock.calls[0];
    const [shouldRenderUpdate] = registerMessageRenderer.mock.calls[1];
    const [shouldRenderCommand] = registerMessageRenderer.mock.calls[2];
    const anchor = createInactiveAnchorEvent();
    const malformedAnchor = {
      ...anchor,
      content: {
        ...anchor.content,
        "org.matrix.matrix-hookshot.openproject.snapshot_id": undefined,
      },
    };
    const update = createUpdateEvent();

    expect(shouldRenderAnchor(anchor)).toBe(true);
    expect(shouldRenderUpdate(update)).toBe(true);
    expect(shouldRenderAnchor(update)).toBe(false);
    expect(shouldRenderUpdate(anchor)).toBe(false);
    expect(shouldRenderAnchor(OPENPROJECT_WORK_PACKAGE_CREATED_EVENT)).toBe(
      false,
    );
    expect(shouldRenderUpdate(OPENPROJECT_WORK_PACKAGE_CREATED_EVENT)).toBe(
      false,
    );
    expect(shouldRenderAnchor(malformedAnchor)).toBe(false);
    expect(shouldRenderUpdate(malformedAnchor)).toBe(false);
    expect(shouldRenderUpdate({ type: "m.room.message", content: {} })).toBe(
      false,
    );
    expect(
      shouldRenderAnchor({
        type: "m.room.member",
        content: anchor.content,
      }),
    ).toBe(false);
    expect(shouldRenderAnchor(OPENPROJECT_WORK_PACKAGE_UPDATED_EVENT)).toBe(
      false,
    );
    expect(shouldRenderUpdate(OPENPROJECT_WORK_PACKAGE_UPDATED_EVENT)).toBe(
      false,
    );
    expect(
      shouldRenderUpdate(SYNTHETIC_OPENPROJECT_WORK_PACKAGE_CHANGED_EVENT),
    ).toBe(false);
    expect(
      shouldRenderCommand({
        type: "m.room.message",
        roomId: anchorRoomId,
        content: { body: "!openproject close 41" },
      }),
    ).toBe(true);
    expect(
      shouldRenderCommand({
        type: "m.room.message",
        roomId: anchorRoomId,
        content: {
          "org.matrix.matrix-hookshot.command": {
            service: "openproject",
            type: "response",
            status: "error",
          },
        },
      }),
    ).toBe(true);
    expect(
      shouldRenderCommand({
        type: "m.room.message",
        roomId: anchorRoomId,
        content: { body: "!github issue" },
      }),
    ).toBe(false);
    expect(
      shouldRenderCommand({
        type: "m.room.message",
        roomId: anchorRoomId,
        content: {
          "org.matrix.matrix-hookshot.command": { service: "github" },
        },
      }),
    ).toBe(false);
    expect(shouldRenderCommand({ type: "m.room.encrypted", content: {} })).toBe(
      false,
    );
  });

  it("disables all renderers when the room has no enabled OpenProject state", async () => {
    const roomId = "!openproject:example.org";
    const { registerMessageRenderer, load } = createModuleRegistration(false, {
      roomIds: [roomId],
      roomStates: new Map([[roomId, createStateWatchable([])]]),
    });
    await load();
    const [shouldRenderAnchor] = registerMessageRenderer.mock.calls[0];
    const [shouldRenderActivity] = registerMessageRenderer.mock.calls[1];
    const [shouldRenderCommand] = registerMessageRenderer.mock.calls[2];

    expect(shouldRenderAnchor(createInactiveAnchorEvent())).toBe(false);
    expect(shouldRenderActivity(createUpdateEvent())).toBe(false);
    expect(
      shouldRenderCommand({
        type: "m.room.message",
        roomId,
        content: {
          "org.matrix.matrix-hookshot.command": {
            service: "openproject",
            type: "response",
          },
        },
      }),
    ).toBe(false);
  });

  it("matches command indicators from room state and uses updates on the next filter call", async () => {
    const roomId = "!openproject:example.org";
    const roomState = createStateWatchable([
      createConnectionState("project-one", {
        url: "https://openproject.example/projects/one",
        commandPrefix: "!openproject dev-work-package-sharing",
      }),
      createConnectionState("project-two", {
        url: "https://openproject.example/projects/two",
      }),
      createConnectionState("disabled", {
        url: "https://openproject.example/projects/disabled",
        commandPrefix: "!openproject disabled-project",
        disabled: true,
      }),
    ]);
    const { registerMessageRenderer, getRoom, load, roomListWatchable } =
      createModuleRegistration(false, {
        roomIds: [roomId],
        roomStates: new Map([[roomId, roomState]]),
      });

    await load();
    const [shouldRenderCommand] = registerMessageRenderer.mock.calls[2];
    const event = (body: string) => ({
      type: "m.room.message",
      roomId,
      content: { body },
    });

    expect(shouldRenderCommand(event("!openproject close 41"))).toBe(true);
    expect(
      shouldRenderCommand(event("!openproject dev-large-child close 42")),
    ).toBe(true);
    expect(shouldRenderCommand(event("!other close 44"))).toBe(false);
    expect(getRoom).toHaveBeenCalledTimes(1);

    const commandHints = registerMessageRenderer.mock.calls[2][2];
    expect(
      commandHints.renderGroupSummary?.getSummary?.([
        event("!openproject close 41"),
        event("!openproject dev-large-child close 42"),
        {
          type: "m.room.message",
          roomId,
          content: {
            "org.matrix.matrix-hookshot.command": {
              service: "openproject",
              type: "response",
            },
          },
        },
      ]),
    ).toBe("2 OpenProject commands");

    roomState.value = [
      createConnectionState("project-one", {
        url: "https://openproject.example/projects/one",
        commandPrefix: "!updated project",
      }),
    ];
    expect(shouldRenderCommand(event("!openproject close 41"))).toBe(false);
    expect(shouldRenderCommand(event("!updated close 41"))).toBe(true);
    expect(getRoom).toHaveBeenCalledTimes(1);

    const unwatch = vi.spyOn(roomState, "unwatch");
    roomListWatchable.setRoomIds([]);
    expect(unwatch).toHaveBeenCalledTimes(1);
    expect(shouldRenderCommand(event("!updated close 41"))).toBe(false);
  });

  it("renders only the event kind selected by each renderer", async () => {
    const { registerMessageRenderer, load, toMatrixToLink } =
      createModuleRegistration(true);
    await load();
    const [, renderAnchor] = registerMessageRenderer.mock.calls[0];
    const [, renderUpdate] = registerMessageRenderer.mock.calls[1];
    const fallback = vi.fn(() => "fallback");

    const anchorRendered = renderAnchor(
      { mxEvent: createInactiveAnchorEvent() },
      fallback,
    );
    expect(anchorRendered.type).toBe(OpenProjectAnchorRenderer);
    const anchorMarkup = renderToStaticMarkup(anchorRendered);
    expect(anchorMarkup).toContain(" · This card is no longer being updated");
    expect(anchorMarkup).not.toContain("Build the updated bridge");
    expect(anchorMarkup).not.toContain("View package");

    const updateRendered = renderUpdate(
      { mxEvent: createUpdateEvent() },
      fallback,
    );
    expect(updateRendered.type).toBe(OpenProjectActivityRenderer);
    expect(updateRendered.props).not.toHaveProperty("capabilityClient");
    expect(updateRendered.props.roomId).toBe("!activity-room:example.test");
    const originalMatrixClientPeg = window.mxMatrixClientPeg;
    const safeGet = vi.fn(() => null);
    window.mxMatrixClientPeg = { safeGet };
    render(updateRendered);
    expect(safeGet).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Assign to me" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark as done" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "View timeline card" }));
    expect(toMatrixToLink).toHaveBeenCalledWith(
      "https://matrix.to/#/!activity-room%3Aexample.test/%24original-anchor%3Aexample.test",
    );
    window.mxMatrixClientPeg = originalMatrixClientPeg;

    expect(renderAnchor({ mxEvent: createUpdateEvent() }, fallback)).toBe(
      "fallback",
    );
    expect(
      renderUpdate({ mxEvent: createInactiveAnchorEvent() }, fallback),
    ).toBe("fallback");
    expect(fallback).toHaveBeenCalledTimes(2);
  });

  it("groups updates by work package and actor and summarizes each group", async () => {
    const { registerMessageRenderer, load } = createModuleRegistration();
    await load();
    const hints = registerMessageRenderer.mock.calls[1][2];
    const { getKey, getSummary } = hints.renderGroupSummary;
    const firstUpdate = createUpdateEvent();
    const sameGroupUpdate = createUpdateEvent();
    const otherActorUpdate = createUpdateEvent({ actorId: 8 });
    const otherWorkPackageUpdate = createUpdateEvent({ workPackageId: 42 });
    const missingActorUpdate = createUpdateEvent({ includeActor: false });

    expect(getKey(firstUpdate)).toBe(getKey(sameGroupUpdate));
    expect(getKey(firstUpdate)).not.toBe(getKey(otherActorUpdate));
    expect(getKey(firstUpdate)).not.toBe(getKey(otherWorkPackageUpdate));
    expect(getKey(missingActorUpdate)).toContain("-41-");
    expect(getSummary([firstUpdate, sameGroupUpdate])).toBe(
      "OpenProject User made 2 changes to #41",
    );
    expect(getSummary([missingActorUpdate])).toBe(
      "Someone made 1 change to #41",
    );
  });

  it("renders OpenProject commands as informational messages", async () => {
    const roomId = "!commands:example.org";
    const roomState = createStateWatchable([
      createConnectionState("project", {
        url: "https://openproject.example/projects/one",
      }),
    ]);
    const { registerMessageRenderer, load } = createModuleRegistration(false, {
      roomIds: [roomId],
      roomStates: new Map([[roomId, roomState]]),
    });
    await load();

    const hints = registerMessageRenderer.mock.calls[2][2];
    expect(hints).toMatchObject({
      allowEditingEvent: false,
      renderAsInfoMessage: true,
    });
    expect(hints.renderGroupSummary.getKey()).toBe("OpenProjectCommand");
    expect(
      hints.renderGroupSummary.getSummary([
        { roomId, content: { body: "!openproject close 41" } },
        {
          roomId,
          content: {
            "org.matrix.matrix-hookshot.command": {
              service: "openproject",
              type: "response",
              status: "error",
            },
          },
        },
      ]),
    ).toBe("1 OpenProject commands");
  });
});
