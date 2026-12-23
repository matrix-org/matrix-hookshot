import { describe, expect, it } from "vitest";
import { isHookshotCapabilitiesProbeRequest } from "../src/ToDeviceProtocol";
import {
  isMatrixDeviceId,
  isMatrixEventId,
  isMatrixRoomId,
} from "@matrix-hookshot/common/identifiers";

describe("OpenProject to-device identifier contract", () => {
  const request = {
    v: 1,
    request_id: "request",
    requesting_device_id: "DEVICE",
    integration_id: "openproject",
    room_id: "!room:example.org",
    anchor_event_id: "$event:example.org",
  };
  const validators = [isHookshotCapabilitiesProbeRequest];

  it.each([
    "!room:example.org",
    "!room:example.org:8448",
    "!room:[::1]",
    "!-vN8Lm9NZz4tyPQn9rMsr1916IcWrTkR1Xof8sCmHK4",
  ])("accepts supported room IDs on both sides: %s", (roomId) => {
    expect(isMatrixRoomId(roomId)).toBe(true);
    for (const validate of validators) {
      expect(validate({ ...request, room_id: roomId })).toBe(true);
    }
  });

  it.each(["!", "!:example.org", "!room:", "!room:example.org\u0000"])(
    "rejects malformed room IDs on both sides: %s",
    (roomId) => {
      expect(isMatrixRoomId(roomId)).toBe(false);
      expect(
        isHookshotCapabilitiesProbeRequest({ ...request, room_id: roomId }),
      ).toBe(false);
    },
  );

  it.each(["$event:example.org", "$event-without-server"])(
    "accepts event IDs on both sides: %s",
    (eventId) => {
      expect(isMatrixEventId(eventId)).toBe(true);
      for (const validate of validators) {
        expect(validate({ ...request, anchor_event_id: eventId })).toBe(true);
      }
    },
  );

  it.each(["$", "$event\n", `$${"x".repeat(255)}`])(
    "rejects malformed event IDs on both sides: %s",
    (eventId) => {
      expect(isMatrixEventId(eventId)).toBe(false);
      expect(
        isHookshotCapabilitiesProbeRequest({
          ...request,
          anchor_event_id: eventId,
        }),
      ).toBe(false);
    },
  );

  it.each(["", "*", "device\nname"])(
    "rejects an unusable requesting device on both sides: %s",
    (deviceId) => {
      expect(isMatrixDeviceId(deviceId)).toBe(false);
      for (const validate of validators) {
        expect(validate({ ...request, requesting_device_id: deviceId })).toBe(
          false,
        );
      }
    },
  );
});
