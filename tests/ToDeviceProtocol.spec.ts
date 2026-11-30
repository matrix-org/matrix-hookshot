import { describe, expect, it } from "vitest";
import {
  isHookshotCapabilitiesProbeRequest,
  isHookshotCapabilitiesProbeResponse,
  isVersionedHookshotAnchorEventContent,
  HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
  HOOKSHOT_INTEGRATION_IDS,
  type HookshotIntegrationId,
  isMatrixUserId,
} from "../src/ToDeviceProtocol";
import {
  OPENPROJECT_ANCHOR_EVENT_KIND,
  OPENPROJECT_EVENT_SCHEMA_VERSION,
} from "../src/openproject/Schema";

const validRequest = {
  v: HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
  request_id: "request-123",
  requesting_device_id: "ELEMENTDEVICE",
  integration_id: "openproject",
  room_id: "!room:example.org",
  anchor_event_id: "$anchor",
};

const validResponse = {
  v: HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
  request_id: "request-123",
  integration_id: "openproject",
  result: "ok",
  connection: "connected",
};

describe("Hookshot Step 0 to-device protocol", () => {
  describe("Matrix user ID shape", () => {
    it.each(["@alice:example.org", "@Alice:example.org:8448", "@alice:[::1]"])(
      "accepts %s without escaping",
      (userId) => expect(isMatrixUserId(userId)).toBe(true),
    );

    it.each([
      undefined,
      null,
      "",
      "alice:example.org",
      "@:example.org",
      "@alice",
      "@alice:",
      "@a lice:example.org",
      "@alice:example .org",
    ])("rejects malformed ID %s", (userId) =>
      expect(isMatrixUserId(userId)).toBe(false),
    );
  });

  describe("probe requests", () => {
    it("accepts the complete request shape", () => {
      expect(isHookshotCapabilitiesProbeRequest(validRequest)).toBe(true);
    });

    it.each(HOOKSHOT_INTEGRATION_IDS)(
      "accepts integration %s",
      (integrationId) => {
        expect(
          isHookshotCapabilitiesProbeRequest({
            ...validRequest,
            integration_id: integrationId,
          }),
        ).toBe(true);
        expect(
          isHookshotCapabilitiesProbeResponse({
            ...validResponse,
            integration_id: integrationId,
          }),
        ).toBe(true);
      },
    );

    it.each([
      ["a body-level Matrix user ID", { user_id: "@alice:example.org" }],
      ["a body-level reply user ID", { reply_user_id: "@alice:example.org" }],
      ["a credential", { access_token: "secret" }],
      ["OpenProject data", { work_package_id: 123 }],
      ["an action context", { action_context: "context" }],
    ])("rejects %s", (_description, extra) => {
      expect(
        isHookshotCapabilitiesProbeRequest({ ...validRequest, ...extra }),
      ).toBe(false);
    });

    it("rejects a wildcard target device", () => {
      expect(
        isHookshotCapabilitiesProbeRequest({
          ...validRequest,
          requesting_device_id: "*",
        }),
      ).toBe(false);
    });

    it("rejects malformed routing and correlation fields", () => {
      expect(
        isHookshotCapabilitiesProbeRequest({
          ...validRequest,
          room_id: "not-a-room-id",
        }),
      ).toBe(false);
      expect(
        isHookshotCapabilitiesProbeRequest({
          ...validRequest,
          anchor_event_id: "not-an-event-id",
        }),
      ).toBe(false);
      expect(
        isHookshotCapabilitiesProbeRequest({
          ...validRequest,
          request_id: "request id",
        }),
      ).toBe(false);
    });

    it.each([
      "",
      "OpenProject",
      "https://example.org",
      "open project",
      "unknown",
      "generic",
      "genericOutbound",
      "github",
    ])("rejects an invalid integration ID: %s", (integrationId) => {
      expect(
        isHookshotCapabilitiesProbeRequest({
          ...validRequest,
          integration_id: integrationId,
        }),
      ).toBe(false);
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          integration_id: integrationId,
        }),
      ).toBe(false);
    });

    it("rejects an unsupported protocol version", () => {
      expect(
        isHookshotCapabilitiesProbeRequest({ ...validRequest, v: 2 }),
      ).toBe(false);
    });
  });

  describe("probe responses", () => {
    it("accepts a connected response", () => {
      expect(isHookshotCapabilitiesProbeResponse(validResponse)).toBe(true);
    });

    it("accepts a version-1 response without actions for compatibility", () => {
      expect(isHookshotCapabilitiesProbeResponse({ ...validResponse })).toBe(
        true,
      );
    });

    it("accepts bounded unique actions only on an ok response", () => {
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          actions: [
            {
              id: "assign_self",
              label: "Assign to me",
              command: "!openproject project assign 123",
            },
            {
              id: "mark_done",
              label: "Mark as done",
              command: "!openproject project close 123",
            },
          ],
        }),
      ).toBe(true);
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          actions: [
            { id: "assign_self", label: "Assign", command: "!op assign 1" },
            { id: "assign_self", label: "Assign", command: "!op assign 2" },
          ],
        }),
      ).toBe(false);
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          result: "unavailable",
          connection: undefined,
          actions: [],
        }),
      ).toBe(false);
    });

    it.each(["not_connected", "not_authorized", "unavailable"])(
      "accepts a safe %s result",
      (result) => {
        expect(
          isHookshotCapabilitiesProbeResponse({
            v: HOOKSHOT_TO_DEVICE_PROTOCOL_VERSION,
            request_id: "request-123",
            integration_id: "openproject",
            result,
          }),
        ).toBe(true);
      },
    );

    it.each([
      ["credentials", { oauth_token: "secret" }],
      ["work-package data", { work_package: { id: 123 } }],
      ["a revision", { lock_version: 4 }],
      ["an action context", { action_context: "context" }],
      ["a body-level reply user ID", { user_id: "@alice:example.org" }],
    ])("rejects response content containing %s", (_description, extra) => {
      expect(
        isHookshotCapabilitiesProbeResponse({ ...validResponse, ...extra }),
      ).toBe(false);
    });

    it("rejects an unsupported result or connection state", () => {
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          result: "assign_self",
        }),
      ).toBe(false);
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          connection: "authorized",
        }),
      ).toBe(false);
    });

    it("requires safe connection and action combinations", () => {
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          result: "not_connected",
          connection: "connected",
        }),
      ).toBe(false);
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          result: "not_authorized",
          connection: "connected",
        }),
      ).toBe(false);
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          actions: [{ id: "assign_self", label: "Assign", command: "x" }],
        }),
      ).toBe(true);
      expect(
        isHookshotCapabilitiesProbeResponse({
          ...validResponse,
          actions: [{ id: "a", label: "A", command: "bad\ncommand" }],
        }),
      ).toBe(false);
    });
  });

  describe("anchor markers", () => {
    it("accepts versioned anchors for declared integrations", () => {
      const integrationId = "openproject";
      const namespace = `org.matrix.matrix-hookshot.${integrationId}`;
      const anchor = {
        [`${namespace}.schema_version`]: OPENPROJECT_EVENT_SCHEMA_VERSION,
        [`${namespace}.event_kind`]: OPENPROJECT_ANCHOR_EVENT_KIND,
      };

      expect(
        isVersionedHookshotAnchorEventContent(
          anchor,
          integrationId,
          OPENPROJECT_EVENT_SCHEMA_VERSION,
          OPENPROJECT_ANCHOR_EVENT_KIND,
        ),
      ).toBe(true);
    });

    it("does not accept an anchor marker for another integration", () => {
      const anchor = {
        "org.matrix.matrix-hookshot.github.schema_version":
          OPENPROJECT_EVENT_SCHEMA_VERSION,
        "org.matrix.matrix-hookshot.github.event_kind":
          OPENPROJECT_ANCHOR_EVENT_KIND,
      };

      expect(
        isVersionedHookshotAnchorEventContent(
          anchor,
          "openproject",
          OPENPROJECT_EVENT_SCHEMA_VERSION,
          OPENPROJECT_ANCHOR_EVENT_KIND,
        ),
      ).toBe(false);
    });

    it.each([
      ["a legacy event", {}, "openproject"],
      [
        "the wrong schema version",
        {
          "org.matrix.matrix-hookshot.openproject.schema_version":
            OPENPROJECT_EVENT_SCHEMA_VERSION + 1,
          "org.matrix.matrix-hookshot.openproject.event_kind":
            OPENPROJECT_ANCHOR_EVENT_KIND,
        },
        "openproject",
      ],
      [
        "the wrong event kind",
        {
          "org.matrix.matrix-hookshot.openproject.schema_version":
            OPENPROJECT_EVENT_SCHEMA_VERSION,
          "org.matrix.matrix-hookshot.openproject.event_kind": "update",
        },
        "openproject",
      ],
      ["an invalid integration ID", {}, "https://example.org"],
    ])("rejects %s", (_description, value, integrationId) => {
      expect(
        isVersionedHookshotAnchorEventContent(
          value,
          integrationId as HookshotIntegrationId,
          OPENPROJECT_EVENT_SCHEMA_VERSION,
          OPENPROJECT_ANCHOR_EVENT_KIND,
        ),
      ).toBe(false);
    });
  });
});
