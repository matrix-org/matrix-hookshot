/** Identifies OpenProject in the Hookshot to-device protocol. */
export const OPENPROJECT_INTEGRATION_ID = "openproject" as const;
/** Schema version emitted in OpenProject anchor events. */
export const OPENPROJECT_EVENT_SCHEMA_VERSION = "1.0.0" as const;
/** Identifies an actionable OpenProject work-package anchor event. */
export const OPENPROJECT_ANCHOR_EVENT_KIND = "anchor" as const;
export const OPENPROJECT_ACTIVITY_EVENT_KIND = "activity" as const;
export const OPENPROJECT_ANCHOR_STATE_ACTIVE = "active" as const;
export const OPENPROJECT_ANCHOR_STATE_INACTIVE = "inactive" as const;

export type OpenProjectAnchorState =
  | typeof OPENPROJECT_ANCHOR_STATE_ACTIVE
  | typeof OPENPROJECT_ANCHOR_STATE_INACTIVE;

export type OpenProjectEventKind =
  | typeof OPENPROJECT_ANCHOR_EVENT_KIND
  | typeof OPENPROJECT_ACTIVITY_EVENT_KIND;

/**
 * The Matrix event DTOs emitted by Hookshot for OpenProject work packages.
 *
 * These deliberately model the event payload rather than the presentation of
 * that payload. Views validate values immediately before rendering them.
 */
export interface OpenProjectDescription {
  plain: string;
  html?: string;
}

export interface OpenProjectPerson {
  name: string;
  url: string;
}

export interface OpenProjectProjectContent {
  id: number;
  name: string;
  url: string;
}

export interface OpenProjectActor {
  id: number;
  name: string;
  url: string;
}

export interface OpenProjectStatus {
  name: string;
  color: string;
  isClosed?: boolean;
}

export interface OpenProjectDeadline {
  date: string;
  label: "Due" | "Date";
}

export interface OpenProjectWorkPackageContent {
  id: number;
  subject: string;
  description: OpenProjectDescription;
  url: string;
  author: OpenProjectPerson;
  responsible?: OpenProjectPerson;
  assignee?: OpenProjectPerson;
  status: OpenProjectStatus;
  type: OpenProjectStatus;
  priority?: OpenProjectStatus;
  percentageDone?: number | null;
  dueDate?: string | null;
  date?: string | null;
  deadline?: OpenProjectDeadline | null;
}

export interface OpenProjectSnapshotWorkPackageContent extends OpenProjectWorkPackageContent {
  dueDate: string | null;
  date: string | null;
  deadline: OpenProjectDeadline | null;
  status: OpenProjectStatus & { isClosed: boolean };
}

export interface OpenProjectWorkPackageChanges {
  subject?: string;
  description?: OpenProjectDescription;
  assignee?: OpenProjectPerson;
  status?: OpenProjectStatus;
  type?: OpenProjectStatus;
  responsible?: OpenProjectPerson;
  priority?: OpenProjectStatus;
  percentageDone?: number | null;
  dueDate?: string | null;
}

export interface OpenProjectContent {
  "org.matrix.matrix-hookshot.openproject.actor"?: OpenProjectActor;
  "org.matrix.matrix-hookshot.openproject.project"?: OpenProjectProjectContent;
  "org.matrix.matrix-hookshot.openproject.work_package": OpenProjectWorkPackageContent;
  "org.matrix.matrix-hookshot.openproject.work_package.changed"?: OpenProjectWorkPackageChanges;
  "org.matrix.matrix-hookshot.commands"?: {
    "org.matrix.matrix-hookshot.openproject.command.close": {
      label: "Close work package";
    };
  };
}

export interface OpenProjectActiveAnchorContent extends OpenProjectContent {
  "org.matrix.matrix-hookshot.openproject.schema_version": string | number;
  "org.matrix.matrix-hookshot.openproject.event_kind": typeof OPENPROJECT_ANCHOR_EVENT_KIND;
  "org.matrix.matrix-hookshot.openproject.anchor_state": typeof OPENPROJECT_ANCHOR_STATE_ACTIVE;
  "org.matrix.matrix-hookshot.openproject.snapshot_id": string;
}

export interface OpenProjectInactiveAnchorContent extends OpenProjectContent {
  "org.matrix.matrix-hookshot.openproject.schema_version": string | number;
  "org.matrix.matrix-hookshot.openproject.event_kind": typeof OPENPROJECT_ANCHOR_EVENT_KIND;
  "org.matrix.matrix-hookshot.openproject.anchor_state": typeof OPENPROJECT_ANCHOR_STATE_INACTIVE;
  "org.matrix.matrix-hookshot.openproject.snapshot_id": string;
}

export type OpenProjectAnchorContent =
  | OpenProjectActiveAnchorContent
  | OpenProjectInactiveAnchorContent;

export interface OpenProjectActivityContent {
  body: string;
  format: "org.matrix.custom.html";
  formatted_body: string;
  external_url: string;
  "org.matrix.matrix-hookshot.openproject.actor"?: OpenProjectActor;
  "org.matrix.matrix-hookshot.openproject.work_package": {
    id: number;
    subject: string;
    url: string;
  };
  "org.matrix.matrix-hookshot.openproject.schema_version": string | number;
  "org.matrix.matrix-hookshot.openproject.event_kind": typeof OPENPROJECT_ACTIVITY_EVENT_KIND;
  "org.matrix.matrix-hookshot.openproject.changes": string[];
  "org.matrix.matrix-hookshot.openproject.anchor_event_id"?: string;
}

export interface OpenProjectWorkPackageMatrixEvent {
  "org.matrix.matrix-hookshot.openproject.work_package": {
    id: number;
    subject: string;
    description: {
      plain: string;
      html?: string;
    };
    url: string;
    author: {
      name: string;
      url: string;
    };
    assignee?: {
      name: string;
      url: string;
    };
    responsible?: { name: string; url: string };
    priority?: { name: string; color: string };
    percentageDone: number | null;
    dueDate: string | null;
    date: string | null;
    deadline: OpenProjectDeadline | null;
    status: {
      name: string;
      color: string;
      isClosed: boolean;
    };
    type: {
      name: string;
      color: string;
    };
  };
  "org.matrix.matrix-hookshot.openproject.project": {
    id: number;
    name: string;
    url: string;
  };
  external_url: string;
}

export interface OpenProjectActiveWorkPackageAnchorMatrixEvent extends OpenProjectWorkPackageMatrixEvent {
  "org.matrix.matrix-hookshot.openproject.schema_version": typeof OPENPROJECT_EVENT_SCHEMA_VERSION;
  "org.matrix.matrix-hookshot.openproject.event_kind": typeof OPENPROJECT_ANCHOR_EVENT_KIND;
  "org.matrix.matrix-hookshot.openproject.anchor_state": typeof OPENPROJECT_ANCHOR_STATE_ACTIVE;
  "org.matrix.matrix-hookshot.openproject.snapshot_id": string;
}

export interface OpenProjectInactiveWorkPackageAnchorMatrixEvent extends OpenProjectWorkPackageMatrixEvent {
  "org.matrix.matrix-hookshot.openproject.schema_version": typeof OPENPROJECT_EVENT_SCHEMA_VERSION;
  "org.matrix.matrix-hookshot.openproject.event_kind": typeof OPENPROJECT_ANCHOR_EVENT_KIND;
  "org.matrix.matrix-hookshot.openproject.anchor_state": typeof OPENPROJECT_ANCHOR_STATE_INACTIVE;
  "org.matrix.matrix-hookshot.openproject.snapshot_id": string;
}

export type OpenProjectWorkPackageAnchorMatrixEvent =
  | OpenProjectActiveWorkPackageAnchorMatrixEvent
  | OpenProjectInactiveWorkPackageAnchorMatrixEvent;

export interface OpenProjectWorkPackageActivityMatrixEvent {
  "org.matrix.matrix-hookshot.openproject.work_package": {
    id: number;
    subject: string;
    url: string;
  };
  "org.matrix.matrix-hookshot.openproject.project": {
    id: number;
    name: string;
    url: string;
  };
  "org.matrix.matrix-hookshot.openproject.actor"?: {
    id: number;
    name: string;
    url: string;
  };
  "org.matrix.matrix-hookshot.openproject.changes": string[];
  "org.matrix.matrix-hookshot.openproject.schema_version": typeof OPENPROJECT_EVENT_SCHEMA_VERSION;
  "org.matrix.matrix-hookshot.openproject.event_kind": typeof OPENPROJECT_ACTIVITY_EVENT_KIND;
  "org.matrix.matrix-hookshot.openproject.anchor_event_id"?: string;
  external_url: string;
}
