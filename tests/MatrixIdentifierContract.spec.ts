import { describe, expect, it } from "vitest";
import { isHookshotCapabilitiesProbeRequest } from "../src/ToDeviceProtocol";
import {
  isMatrixDeviceId,
  isMatrixEventId,
  isMatrixRoomId,
} from "../modules/openproject/element-web/src/utils/identifiers";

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
    "!-vN8Lm9NZz4tyPQn9rMsr1916IcWrTkR1Xof8sCmHK4",
  ])("accepts supported room IDs on both sides: %s", (roomId) => {
    expect(isMatrixRoomId(roomId)).toBe(true);
    for (const validate of validators) {
      expect(validate({ ...request, room_id: roomId })).toBe(true);
    }
  });

  it.each(["$event:example.org", "$event-without-server"])(
    "accepts event IDs on both sides: %s",
    (eventId) => {
      expect(isMatrixEventId(eventId)).toBe(true);
      for (const validate of validators) {
        expect(validate({ ...request, anchor_event_id: eventId })).toBe(true);
      }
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
