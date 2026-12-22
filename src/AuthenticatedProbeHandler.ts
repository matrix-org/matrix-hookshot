import {
  HookshotCapabilitiesProbeRequest,
  isVersionedHookshotAnchorEventContent,
} from "./ToDeviceProtocol";
import type {
  HookshotProbeHandler,
  HookshotProbeContext,
} from "./ToDeviceReceiver";
import {
  OPENPROJECT_ANCHOR_EVENT_KIND,
  OPENPROJECT_ANCHOR_STATE_ACTIVE,
  OPENPROJECT_ANCHOR_STATE_INACTIVE,
  OPENPROJECT_EVENT_SCHEMA_VERSION,
} from "./openproject/Schema";
import type { OpenProjectAnchorState } from "./openproject/State";

export const OPENPROJECT_INTEGRATION_ID = "openproject";

interface AnchorEvent {
  // The SDK event response omits room_id; the lookup is scoped by the request path.
  room_id?: string;
  sender: string;
  content: unknown;
}

export interface AuthenticatedProbeServices {
  getAnchorEvent: (
    roomId: string,
    eventId: string,
    recipientBotUserId: string,
  ) => Promise<AnchorEvent>;
  assertRoomReadAccess: (
    userId: string,
    roomId: string,
    recipientBotUserId: string,
  ) => Promise<void>;
  getOpenProjectForUser: (userId: string) => Promise<unknown | null>;
  getOpenProjectConnections: (projectId: number) => ReadonlyArray<{
    connectionId: string;
    roomId: string;
    botUserId: string;
  }>;
  getOpenProjectAnchorState: (
    connectionId: string,
    workPackageId: number,
  ) => Promise<OpenProjectAnchorState | null>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getOpenProjectProjectId(content: unknown): number | undefined {
  if (!isRecord(content)) {
    return undefined;
  }

  const project = content["org.matrix.matrix-hookshot.openproject.project"];
  if (!isRecord(project) || typeof project.id !== "number") {
    return undefined;
  }

  return Number.isSafeInteger(project.id) && project.id > 0
    ? project.id
    : undefined;
}

function getOpenProjectWorkPackageId(content: unknown): number | undefined {
  if (!isRecord(content)) {
    return undefined;
  }

  const workPackage =
    content["org.matrix.matrix-hookshot.openproject.work_package"];
  if (!isRecord(workPackage) || typeof workPackage.id !== "number") {
    return undefined;
  }

  return Number.isSafeInteger(workPackage.id) && workPackage.id > 0
    ? workPackage.id
    : undefined;
}

type StoredAnchorStatus = "current" | "not_active" | "invalid";

function getStoredAnchorStatus(
  state: OpenProjectAnchorState | null,
  eventId: string,
  projectId: number,
  workPackageId: number,
): StoredAnchorStatus {
  if (state === null) {
    return "not_active";
  }
  if (
    !isRecord(state) ||
    typeof state.anchorEventId !== "string" ||
    !state.anchorEventId.startsWith("$") ||
    state.anchorEventId.length < 2 ||
    !isRecord(state.lastContent) ||
    state.lastContent["org.matrix.matrix-hookshot.openproject.anchor_state"] !==
      OPENPROJECT_ANCHOR_STATE_ACTIVE ||
    getOpenProjectProjectId(state.lastContent) !== projectId ||
    getOpenProjectWorkPackageId(state.lastContent) !== workPackageId
  ) {
    return "invalid";
  }
  return state.anchorEventId === eventId ? "current" : "not_active";
}

function isValidAnchor(
  event: AnchorEvent,
  request: HookshotCapabilitiesProbeRequest,
  context: HookshotProbeContext,
): boolean {
  return (
    (event.room_id === undefined || event.room_id === request.room_id) &&
    event.sender === context.recipientBotUserId &&
    isRecord(event.content) &&
    (event.content["org.matrix.matrix-hookshot.openproject.anchor_state"] ===
      OPENPROJECT_ANCHOR_STATE_ACTIVE ||
      event.content["org.matrix.matrix-hookshot.openproject.anchor_state"] ===
        OPENPROJECT_ANCHOR_STATE_INACTIVE) &&
    isVersionedHookshotAnchorEventContent(
      event.content,
      request.integration_id,
      OPENPROJECT_EVENT_SCHEMA_VERSION,
      OPENPROJECT_ANCHOR_EVENT_KIND,
    )
  );
}

/**
 * Creates the first integration-specific authenticated probe handler.
 *
 * The service boundary keeps the receiver independent from connection and
 * token storage. It also makes it explicit that the Matrix to-device sender,
 * rather than request content, supplies the caller identity.
 */
export function createAuthenticatedProbeHandler(
  services: AuthenticatedProbeServices,
): HookshotProbeHandler {
  return async (
    request: HookshotCapabilitiesProbeRequest,
    context: HookshotProbeContext,
  ) => {
    if (request.integration_id !== OPENPROJECT_INTEGRATION_ID) {
      return { result: "unavailable" as const };
    }

    // Fetch the event as the selected bot and check that it sent the anchor.
    let anchor: AnchorEvent;
    try {
      anchor = await services.getAnchorEvent(
        request.room_id,
        request.anchor_event_id,
        context.recipientBotUserId,
      );
    } catch {
      return { result: "not_authorized" as const };
    }

    if (!isValidAnchor(anchor, request, context)) {
      return { result: "not_authorized" as const };
    }

    const projectId = getOpenProjectProjectId(anchor.content);
    const workPackageId = getOpenProjectWorkPackageId(anchor.content);
    if (projectId === undefined || workPackageId === undefined) {
      return { result: "not_authorized" as const };
    }

    // Check room access before revealing whether the anchor is active.
    try {
      await services.assertRoomReadAccess(
        context.sender,
        request.room_id,
        context.recipientBotUserId,
      );
    } catch {
      return { result: "not_authorized" as const };
    }

    if (
      isRecord(anchor.content) &&
      anchor.content["org.matrix.matrix-hookshot.openproject.anchor_state"] ===
        OPENPROJECT_ANCHOR_STATE_INACTIVE
    ) {
      return { result: "not_active" as const };
    }

    // Look for a current anchor in this room for the selected bot.
    // Keep an invalid result unless another connection has a matching anchor.
    let anchorStatus: StoredAnchorStatus = "not_active";
    try {
      for (const connection of services.getOpenProjectConnections(projectId)) {
        if (
          connection.roomId !== request.room_id ||
          connection.botUserId !== context.recipientBotUserId
        ) {
          continue;
        }
        const activeAnchor = await services.getOpenProjectAnchorState(
          connection.connectionId,
          workPackageId,
        );
        const status = getStoredAnchorStatus(
          activeAnchor,
          request.anchor_event_id,
          projectId,
          workPackageId,
        );
        if (status === "current") {
          anchorStatus = status;
          break;
        }
        if (status === "invalid") anchorStatus = status;
      }
    } catch {
      return { result: "unavailable" as const };
    }
    if (anchorStatus !== "current") {
      return {
        result: anchorStatus === "invalid" ? "unavailable" : "not_active",
      };
    }

    // Only check the user's OpenProject account for a current anchor.
    let openProjectClient: unknown | null;
    try {
      openProjectClient = await services.getOpenProjectForUser(context.sender);
    } catch {
      return { result: "unavailable" as const };
    }

    return openProjectClient
      ? { result: "ok" as const, connection: "connected" as const }
      : { result: "not_connected" as const };
  };
}
