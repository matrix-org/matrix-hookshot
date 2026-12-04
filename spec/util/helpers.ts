import { TextualMessageEventContent } from "matrix-bot-sdk";
import { GenericHookConnection } from "../../src/Connections";
import { E2ETestMatrixClient } from "./e2e-test";

export async function waitFor(
  condition: () => Promise<boolean>,
  delay = 250,
  maxRetries = 40,
) {
  for (let retries = 0; retries <= maxRetries; retries++) {
    if (await condition()) {
      return;
    }
    if (retries < maxRetries) {
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw Error("Hit retry limit");
}

export async function createInboundConnection(
  user: E2ETestMatrixClient,
  botMxid: string,
  roomId: string,
  duration?: string,
) {
  const join = user.waitForRoomJoin({ sender: botMxid, roomId });
  const connectionEvent = user.waitForRoomEvent({
    eventType: GenericHookConnection.CanonicalEventType,
    stateKey: "test",
    sender: botMxid,
  });
  await user.inviteUser(botMxid, roomId);
  await user.setUserPowerLevel(botMxid, roomId, 50);
  await join;

  // Note: Here we create the DM proactively so this works across multiple
  // tests.
  // Get the DM room so we can get the token.
  const dmRoomId = await user.dms.getOrCreateDm(botMxid);

  // A joined bot does not necessarily mean that the bridge has registered the
  // DM as an admin room. Probe until an admin command receives a response.
  const ready = user.waitForRoomEvent({
    sender: botMxid,
    eventType: "m.room.message",
    roomId: dmRoomId,
    body: "Command not understood. For a list of commands, try `help`.",
  });
  const probe = () => user.sendText(dmRoomId, "hookshot-admin-room-ready");
  const probeTimer = setInterval(() => {
    void probe().catch(() => {});
  }, 500);
  try {
    await probe();
    await ready;
  } finally {
    clearInterval(probeTimer);
  }

  await user.sendText(
    roomId,
    "!hookshot webhook test" + (duration ? ` ${duration}` : ""),
  );
  // Test the contents of this.
  await connectionEvent;

  const msgData = await user.waitForEvent(
    "room.event",
    (
      eventRoomId: string,
      event: { sender: string; type: string; content: { body?: string } },
    ) =>
      eventRoomId === dmRoomId &&
      event.sender === botMxid &&
      event.type === "m.room.message" &&
      event.content.body?.startsWith('You have bridged the webhook "test" in ')
        ? event
        : undefined,
    `Timed out waiting for webhook URL in ${dmRoomId}`,
  );
  const msgContent = msgData.content as unknown as TextualMessageEventContent;
  const [_unused1, _unused2, url] = msgContent.body.split("\n");
  return url;
}
