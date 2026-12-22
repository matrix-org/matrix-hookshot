import { describe, it, expect, vi } from "vitest";
import { ConnectionManager } from "../src/ConnectionManager";
import { IConnection } from "../src/Connections";
import { TimelineManager } from "../src/openproject/TimelineManager";
import { AppserviceMock } from "./utils/AppserviceMock";

const VICTIM_ROOM = "!victim:example.com";
const NEW_ROOM = "!new:example.com";
const PERMITTED_USER = "@permitted:example.com";
const UNPERMITTED_USER = "@unpermitted:example.com";
const SERVICE = "generic";

interface Tombstone {
  replacementRoom: string;
  sender: string;
}

function createManager(tombstones: Record<string, Tombstone>) {
  const client = {
    userHasPowerLevelFor: async () => true,
    getRoomCreateEvent: async () => ({
      content: { predecessor: { room_id: VICTIM_ROOM } },
    }),
    getRoomState: async (roomId: string) => {
      const tombstone = tombstones[roomId];
      if (!tombstone) {
        return [];
      }
      return [
        {
          type: "m.room.tombstone",
          state_key: "",
          sender: tombstone.sender,
          content: { replacement_room: tombstone.replacementRoom },
        },
      ];
    },
  };
  const bot = {
    userId: "@hookshot:example.com",
    intent: { underlyingClient: client },
  };
  const botUsersManager = {
    getBotUserInRoom: () => bot,
    getBotUsersInRoom: () => [bot],
    isBotUser: (userId: string) => userId === bot.userId,
  };
  const config = {
    checkPermission: (userId: string, service: string) =>
      userId === PERMITTED_USER && service === SERVICE,
  };
  const manager = new ConnectionManager(
    AppserviceMock.create(),
    config as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    botUsersManager as never,
    new TimelineManager(),
  );
  const migrateToNewRoom = vi.fn(async () => {});
  // The manager reads the service type from the connection's class.
  class FakeConnection {
    static readonly ServiceCategory = SERVICE;
    readonly roomId = VICTIM_ROOM;
    readonly connectionId = "victim-connection";
    readonly priority = 0;
    isInterestedInStateEvent() {
      return false;
    }
    migrateToNewRoom = migrateToNewRoom;
  }
  manager.push(new FakeConnection() as unknown as IConnection);
  return { manager, migrateToNewRoom };
}

function migrate(manager: ConnectionManager) {
  return manager["checkAndMigrateUpgradedRoom"](NEW_ROOM);
}

describe("ConnectionManager room upgrades", () => {
  it("will not migrate connections from a predecessor that was not tombstoned", async () => {
    const { manager, migrateToNewRoom } = createManager({});
    await migrate(manager);
    expect(migrateToNewRoom).not.toHaveBeenCalled();
    expect(manager.getAllConnectionsForRoom(VICTIM_ROOM)).toHaveLength(1);
  });

  it("will not migrate connections from a predecessor tombstoned in favour of another room", async () => {
    const { manager, migrateToNewRoom } = createManager({
      [VICTIM_ROOM]: {
        replacementRoom: "!elsewhere:example.com",
        sender: PERMITTED_USER,
      },
    });
    await migrate(manager);
    expect(migrateToNewRoom).not.toHaveBeenCalled();
    expect(manager.getAllConnectionsForRoom(VICTIM_ROOM)).toHaveLength(1);
  });

  it("will migrate connections when a permitted user tombstoned the predecessor in favour of the new room", async () => {
    const { manager, migrateToNewRoom } = createManager({
      [VICTIM_ROOM]: { replacementRoom: NEW_ROOM, sender: PERMITTED_USER },
    });
    await migrate(manager);
    expect(migrateToNewRoom).toHaveBeenCalledWith(NEW_ROOM);
    expect(manager.getAllConnectionsForRoom(VICTIM_ROOM)).toHaveLength(0);
  });

  it("will not migrate connections when the user who tombstoned the predecessor cannot manage them", async () => {
    const { manager, migrateToNewRoom } = createManager({
      [VICTIM_ROOM]: { replacementRoom: NEW_ROOM, sender: UNPERMITTED_USER },
    });
    await migrate(manager);
    expect(migrateToNewRoom).not.toHaveBeenCalled();
  });
});
