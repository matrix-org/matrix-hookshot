import {
  Connection,
  IConnection,
  IConnectionState,
  InstantiateConnectionOpts,
  PermissionCheckFn,
  ProvisionConnectionOpts,
  RoomMessageRouter,
} from "./IConnection";
import {
  Appservice,
  Intent,
  MatrixEvent,
  RoomEvent,
  StateEvent,
} from "matrix-bot-sdk";
import { Logger } from "matrix-appservice-bridge";
import { CommandError } from "../Errors";
import {
  botCommand,
  BotCommands,
  compileBotCommands,
  HelpFunction,
} from "../BotCommands";
import {
  MatrixMessageContent,
  type MatrixEvent as CommandMatrixEvent,
  type MatrixEvent as HookshotMatrixEvent,
} from "../MatrixEvent";
import { CommandConnection } from "./CommandConnection";
import { UserTokenStore } from "../tokens/UserTokenStore";
import { ApiError, ErrCode } from "../api";
import { OpenProjectWebhookPayloadWorkPackage } from "../openproject/Types";
import { BridgeOpenProjectConfig } from "../config/sections/OpenProject";
import { BridgeConfigMessaging } from "../config/sections";
import { IBridgeStorageProvider } from "../stores/StorageProvider";
import { TimelineManager } from "../openproject/TimelineManager";
import { OpenProjectGrantChecker } from "../openproject/GrantChecker";
import {
  OpenProjectEligibilityService,
  type OpenProjectEligibilityConnection,
} from "../openproject/Eligibility";
import type { OpenProjectCapabilityConnection } from "../openproject/CapabilityProbe";
import { GetConnectionsResponseItem } from "../widgets/Api";
import { removeConnectionState } from "./BaseConnection";
import { ConnectionType } from "./type";
import type { IJsonType } from "matrix-bot-sdk/lib/helpers/Types";
import { OpenProjectTimelineCommandService } from "../openproject/TimelineCommands";
import { OpenProjectWorkPackageCommandService } from "../openproject/WorkPackageCommands";
import { OpenProjectWebhookHandler } from "../openproject/WebhookHandler";
import {
  getProjectIdFromReplyContent,
  getWorkPackageIdFromReply,
  normalizeAssignmentMention,
} from "../openproject/CommandParser";
import {
  resolveOpenProjectCommand,
  type OpenProjectCommandRoute,
} from "../openproject/CommandRouting";

// Example: "!op   project" matches the three spaces between the words.
const COMMAND_PREFIX_WORD_SEPARATOR_REGEX = /\s+/;

export type OpenProjectEventsNames =
  | "work_package:created"
  | "work_package:updated"
  | "work_package:assignee_changed"
  | "work_package:description_changed"
  | "work_package:duedate_changed"
  | "work_package:workpercent_changed"
  | "work_package:priority_changed"
  | "work_package:responsible_changed"
  | "work_package:subject_changed";

const JiraAllowedEvents: OpenProjectEventsNames[] = [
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

export interface OpenProjectConnectionState extends IConnectionState {
  /**
   * We use URL here as it's more ergonomic for users to paste, and it preserves
   * the origin of the project too for future enhancement.
   */
  url: string;
  events: OpenProjectEventsNames[];
  anchors: OpenProjectEventsNames[];
  completionStatusOptionId?: string;
}

export type OpenProjectResponseItem =
  GetConnectionsResponseItem<OpenProjectConnectionState>;

export interface OpenProjectConnectionRepoTarget {
  name: string;
  description: string;
  id: number;
  url: string;
  suggested_prefix: string;
}

export interface OpenProjectConnectionFilters {
  search?: string;
}

export interface OpenProjectServiceConfig {
  baseUrl: string;
}

function validateOpenProjectConnectionState(
  state: unknown,
  baseUrl: URL,
): OpenProjectConnectionState {
  const {
    url,
    commandPrefix,
    priority,
    showUrlPreviews,
    completionStatusOptionId,
  } = state as Partial<OpenProjectConnectionState>;
  if (url === undefined || typeof url !== "string") {
    throw new ApiError("Expected 'url' to be a string", ErrCode.BadValue);
  }
  if (!URL.canParse(url)) {
    throw new ApiError("Expected 'url' to be a URL", ErrCode.BadValue);
  }
  try {
    OpenProjectConnection.parseOpenProjectUrl(url, baseUrl);
  } catch {
    throw new ApiError(
      `Expected 'url' to be a valid project URL under '${baseUrl.href}'`,
      ErrCode.BadValue,
    );
  }
  if (
    completionStatusOptionId !== undefined &&
    (typeof completionStatusOptionId !== "string" ||
      completionStatusOptionId.length === 0)
  ) {
    throw new ApiError(
      "Expected 'completionStatusOptionId' to be a non-empty string",
      ErrCode.BadValue,
    );
  }
  if (commandPrefix) {
    if (typeof commandPrefix !== "string") {
      throw new ApiError(
        "Expected 'commandPrefix' to be a string",
        ErrCode.BadValue,
      );
    }
    // Higher limit because project names can be long
    if (commandPrefix.length < 2 || commandPrefix.length > 48) {
      throw new ApiError(
        "Expected 'commandPrefix' to be between 2-48 characters",
        ErrCode.BadValue,
      );
    }
    const [, firstCommandWord] = commandPrefix
      .trim()
      .split(COMMAND_PREFIX_WORD_SEPARATOR_REGEX);
    if (
      firstCommandWord &&
      Object.keys(OpenProjectConnection.botCommands).some(
        (command) =>
          command.split(" ", 1)[0] === firstCommandWord.toLowerCase(),
      )
    ) {
      throw new ApiError(
        `Command prefix '${commandPrefix}' is ambiguous with a reply command`,
        ErrCode.BadValue,
      );
    }
  }
  if (showUrlPreviews !== undefined && typeof showUrlPreviews !== "boolean") {
    throw new ApiError(
      "Expected 'showUrlPreviews' to be a boolean",
      ErrCode.BadValue,
    );
  }
  let { events, anchors } = state as Partial<OpenProjectConnectionState>;
  events = events ?? ["work_package:created", "work_package:updated"];
  if (events.find((ev) => !JiraAllowedEvents.includes(ev))?.length) {
    throw new ApiError(
      `'events' can only contain ${JiraAllowedEvents.join(", ")}`,
      ErrCode.BadValue,
    );
  }
  anchors = anchors === undefined ? [] : anchors;
  if (
    !Array.isArray(anchors) ||
    anchors.some((event) => event !== "work_package:created")
  ) {
    throw new ApiError(
      "'anchors' can only contain work_package:created",
      ErrCode.BadValue,
    );
  }
  return {
    url,
    commandPrefix,
    events,
    anchors,
    priority,
    showUrlPreviews,
    completionStatusOptionId,
  };
}

async function validateCompletionStatusOption(
  tokenStore: UserTokenStore,
  userId: string,
  completionStatusOptionId: string,
): Promise<void> {
  const client = await tokenStore.getOpenProjectForUser(userId);
  if (!client) {
    throw new ApiError(
      "User is not authenticated with OpenProject",
      ErrCode.ForbiddenUser,
    );
  }

  const statuses = await client.getStatuses();
  const status = statuses.find(
    (candidate) => String(candidate.id) === completionStatusOptionId,
  );
  if (!status || !status.isClosed) {
    throw new ApiError(
      "completionStatusOptionId must identify a closed OpenProject status",
      ErrCode.BadValue,
    );
  }
}

const log = new Logger("OpenProjectConnection");

/**
 * Handles rooms connected to a Jira project.
 */
@Connection
export class OpenProjectConnection
  extends CommandConnection<OpenProjectConnectionState>
  implements IConnection
{
  /** Route OpenProject commands once across all project connections in the room. */
  public get roomMessageRouter(): RoomMessageRouter {
    return OpenProjectConnection.messageRouter;
  }

  public override async onMessageEvent(
    ev: CommandMatrixEvent<MatrixMessageContent>,
    checkPermission: PermissionCheckFn,
    parentEvent?: RoomEvent<IJsonType>,
    route?: OpenProjectCommandRoute<OpenProjectConnection>,
  ): Promise<boolean> {
    let replyEvent = parentEvent;
    const replyEventId =
      ev.content["m.relates_to"]?.["m.in_reply_to"]?.event_id;
    if (!replyEvent && replyEventId && !route) {
      try {
        // New-style Matrix replies carry only the event ID; resolve the
        // work package message before the command parser reads its metadata.
        replyEvent = await this.intent.underlyingClient.getEvent(
          this.roomId,
          replyEventId,
        );
      } catch (ex) {
        log.warn(`Could not look up OpenProject reply ${replyEventId}`, ex);
      }
    }

    const selected =
      route ??
      resolveOpenProjectCommand(
        [this],
        ev.content.body,
        getProjectIdFromReplyContent(replyEvent?.content),
      );
    if (selected?.connection !== this) {
      return false;
    }
    const normalizedBody = normalizeAssignmentMention(ev.content);
    return super.onMessageEvent(
      {
        ...ev,
        content: {
          ...ev.content,
          body: normalizedBody,
        },
      },
      checkPermission,
      replyEvent,
      {
        ...selected,
        commandText: normalizedBody.slice(selected.prefix.length).trimStart(),
      },
    );
  }

  /** The full command prefix configured for this project. */
  public get routingPrefix(): string {
    return this.commandPrefix.trimEnd();
  }

  protected override get helpCommandPrefix(): string {
    return this.state.commandPrefix
      ? this.commandPrefix
      : `${this.defaultCommandPrefix} <projectId> `;
  }

  protected override get helpShorthandPrefix(): string {
    return `${this.routingPrefix.split(COMMAND_PREFIX_WORD_SEPARATOR_REGEX, 1)[0]} `;
  }

  static readonly CanonicalEventType =
    "org.matrix.matrix-hookshot.openproject.project";

  static readonly EventTypes = [OpenProjectConnection.CanonicalEventType];
  static readonly ServiceCategory = ConnectionType.OpenProject;
  static botCommands: BotCommands;
  static helpMessage: HelpFunction;

  private static readonly messageRouter: RoomMessageRouter = {
    async getMessageHandler(connections, event, parentEvent) {
      // All connections in this group expose this same router instance.
      const projects = connections as OpenProjectConnection[];
      const firstProject = projects[0];
      if (!firstProject) return undefined;

      let replyEvent = parentEvent;
      const replyEventId =
        event.content["m.relates_to"]?.["m.in_reply_to"]?.event_id;
      if (!replyEvent && replyEventId) {
        try {
          replyEvent = (
            await firstProject.intent.underlyingClient.getEvent(
              firstProject.roomId,
              replyEventId,
            )
          ).raw;
        } catch (ex) {
          log.warn(`Could not look up OpenProject reply ${replyEventId}`, ex);
        }
      }

      const route = resolveOpenProjectCommand(
        projects,
        event.content.body,
        getProjectIdFromReplyContent(replyEvent?.content),
      );
      if (!route) return undefined;
      return {
        connection: route.connection,
        handle: (checkPermission) =>
          route.connection.onMessageEvent(
            event,
            checkPermission,
            replyEvent,
            route,
          ),
      };
    },
  };

  /** Parse a project URL under the configured OpenProject installation. */
  static parseOpenProjectUrl(
    value: string,
    baseUrl: URL,
  ): { projectId: number; canonicalUrl: string } {
    const url = new URL(value);
    if (
      url.origin !== baseUrl.origin ||
      !url.pathname.startsWith(baseUrl.pathname)
    ) {
      throw new Error(
        "Project URL is outside the configured OpenProject instance",
      );
    }
    const relativePath = url.pathname.slice(baseUrl.pathname.length);
    const match = /^projects\/(\d+)(?:\/|$)/.exec(relativePath);
    const projectId = Number(match?.[1]);
    if (!match || !Number.isSafeInteger(projectId) || projectId < 1) {
      throw new Error("URL does not contain a valid OpenProject project ID");
    }
    return {
      projectId,
      canonicalUrl: new URL(`projects/${projectId}`, baseUrl).href,
    };
  }

  static projectIdFromUrl(url: URL, baseUrl: URL): number {
    return OpenProjectConnection.parseOpenProjectUrl(url.href, baseUrl)
      .projectId;
  }

  static async assertUserHasAccessToProject(
    tokenStore: UserTokenStore,
    userId: string,
    urlStr: string,
    baseUrl: URL,
  ) {
    const url = new URL(urlStr);
    const client = await tokenStore.getOpenProjectForUser(userId);
    if (!client) {
      throw new ApiError(
        "User is not authenticated with OpenProject",
        ErrCode.ForbiddenUser,
      );
    }
    const projectId = OpenProjectConnection.projectIdFromUrl(url, baseUrl);
    if (!projectId) {
      throw new ApiError(
        "URL did not contain a valid project id",
        ErrCode.BadValue,
      );
    }
    try {
      // Need to check that the user can access this.
      const project = await client.getProject(projectId);
      return project;
    } catch {
      throw new ApiError(
        "Requested project was not found",
        ErrCode.ForbiddenUser,
      );
    }
  }

  static async provisionConnection(
    roomId: string,
    userId: string,
    data: Record<string, unknown>,
    {
      as,
      tokenStore,
      config,
      storage,
      getBotUserForService,
      isBotUserInRoom,
      timelineManager,
    }: ProvisionConnectionOpts,
  ) {
    if (!config.openProject) {
      throw new ApiError(
        "OpenProject integration is not configured",
        ErrCode.DisabledFeature,
      );
    }
    const validData = validateOpenProjectConnectionState(
      data,
      config.openProject.baseURL,
    );
    validData.url = OpenProjectConnection.parseOpenProjectUrl(
      validData.url,
      config.openProject.baseURL,
    ).canonicalUrl;
    const integrationBot = getBotUserForService?.(
      OpenProjectConnection.ServiceCategory,
    );
    if (!integrationBot || !isBotUserInRoom) {
      throw new ApiError(
        "No selected OpenProject bot is available for this room",
        ErrCode.NotInRoom,
      );
    }
    if (!isBotUserInRoom(roomId, integrationBot.userId)) {
      throw new ApiError(
        `The selected OpenProject bot ${integrationBot.userId} is not joined to this room`,
        ErrCode.NotInRoom,
      );
    }
    const intent = integrationBot.intent;
    log.info(
      `Attempting to provisionConnection for ${roomId} ${validData.url} on behalf of ${userId}`,
    );
    await this.assertUserHasAccessToProject(
      tokenStore,
      userId,
      validData.url,
      config.openProject.baseURL,
    );
    if (validData.completionStatusOptionId !== undefined) {
      await validateCompletionStatusOption(
        tokenStore,
        userId,
        validData.completionStatusOptionId,
      );
    }
    const connection = new OpenProjectConnection(
      roomId,
      as,
      intent,
      config.openProject,
      validData,
      validData.url,
      tokenStore,
      storage,
      config.messaging,
      timelineManager,
    );
    await new OpenProjectGrantChecker(
      as,
      intent,
      tokenStore,
      config.openProject.baseURL,
    ).grantConnection(roomId, {
      url: validData.url,
    });
    await intent.underlyingClient.sendStateEvent(
      roomId,
      OpenProjectConnection.CanonicalEventType,
      connection.stateKey,
      validData,
    );
    log.info(
      `Created connection via provisionConnection ${connection.toString()}`,
    );
    return { connection };
  }

  static createConnectionForState(
    roomId: string,
    state: StateEvent<Record<string, unknown>>,
    {
      config,
      as,
      intent,
      tokenStore,
      storage,
      timelineManager,
    }: InstantiateConnectionOpts,
  ) {
    if (!config.openProject) {
      throw Error("OpenProject is not configured");
    }
    const connectionConfig = validateOpenProjectConnectionState(
      state.content,
      config.openProject.baseURL,
    );
    return new OpenProjectConnection(
      roomId,
      as,
      intent,
      config.openProject,
      connectionConfig,
      state.stateKey,
      tokenStore,
      storage,
      config.messaging,
      timelineManager,
    );
  }

  public static async getConnectionTargets(
    userId: string,
    tokenStore: UserTokenStore,
    filters: OpenProjectConnectionFilters = {},
  ): Promise<OpenProjectConnectionRepoTarget[]> {
    // Search for all repos under the user's control.
    const client = await tokenStore.getOpenProjectForUser(userId);
    if (!client) {
      throw new ApiError(
        "User is not authenticated with OpenProject",
        ErrCode.ForbiddenUser,
      );
    }

    const projects = await client.searchProjects(filters.search);
    return projects.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description.raw,
      url: p.project_url,
      suggested_prefix: `!openproject ${p.identifier}`,
    }));
  }
  public get priority(): number {
    return this.state.priority || super.priority;
  }

  public toString() {
    return `OpenProjectConnection ${this.projectId}`;
  }

  public isInterestedInHookEvent(
    eventName: OpenProjectEventsNames,
    interestedByDefault = false,
  ) {
    return !this.state.events
      ? interestedByDefault
      : this.state.events.includes(eventName);
  }

  public interestedInProject(project: number) {
    // Removal stops timeline work before its storage cleanup can complete.
    return !this.timelineRemoved && this.projectId === project;
  }

  /** Return the narrow, current connection data used for a capability probe. */
  public getCapabilityConnection(): OpenProjectCapabilityConnection {
    return {
      connectionId: this.connectionId,
      roomId: this.roomId,
      botUserId: this.botUserId,
      projectId: this.projectId,
      commandPrefix: this.commandPrefix.trimEnd(),
      evaluateCardActions: (matrixUserId, workPackageId) =>
        this.eligibilityService.evaluateCardActions(
          matrixUserId,
          this.eligibilityConnection,
          workPackageId,
        ),
    };
  }

  public readonly url: URL;
  public readonly projectId: number;
  /** The bot whose intent handles this connection's Matrix traffic. */
  public readonly botUserId: string;
  private readonly grantChecker: OpenProjectGrantChecker;
  private readonly timelineCommandService: OpenProjectTimelineCommandService;
  private readonly workPackageCommandService: OpenProjectWorkPackageCommandService;
  private readonly eligibilityService: OpenProjectEligibilityService;
  private readonly eligibilityConnection: OpenProjectEligibilityConnection;
  private readonly webhookHandler: OpenProjectWebhookHandler;
  private timelineRemoved = false;

  constructor(
    roomId: string,
    private readonly as: Appservice,
    private readonly intent: Intent,
    private readonly config: BridgeOpenProjectConfig,
    state: OpenProjectConnectionState,
    stateKey: string,
    private readonly tokenStore: UserTokenStore,
    private readonly storage: IBridgeStorageProvider,
    msgConfig: BridgeConfigMessaging,
    private readonly timelineManager = new TimelineManager(),
  ) {
    super(
      roomId,
      stateKey,
      OpenProjectConnection.CanonicalEventType,
      state,
      intent.underlyingClient,
      msgConfig,
      OpenProjectConnection.botCommands,
      OpenProjectConnection.helpMessage,
      ["openproject"],
      "!openproject",
      "openproject",
    );
    this.botUserId = intent.userId;
    this.grantChecker = new OpenProjectGrantChecker(
      as,
      intent,
      tokenStore,
      config.baseURL,
    );
    this.url = new URL(state.url);
    this.projectId = OpenProjectConnection.projectIdFromUrl(
      this.url,
      config.baseURL,
    );
    this.eligibilityService = new OpenProjectEligibilityService(tokenStore);
    this.eligibilityConnection = {
      projectId: this.projectId,
      getCompletionStatusOptionId: () => this.state.completionStatusOptionId,
      interestedInProject: (projectId) => this.interestedInProject(projectId),
    };
    this.timelineCommandService = new OpenProjectTimelineCommandService({
      connectionId: this.connectionId,
      projectId: this.projectId,
      baseURL: this.config.baseURL,
      storage: this.storage,
      tokenStore: this.tokenStore,
      runTimelineTransition: (workPackageId, transition) =>
        this.runTimelineTransition(workPackageId, transition),
      sendEvent: (body, content, options) =>
        this.sendEvent(body, content, options),
    });
    this.workPackageCommandService = new OpenProjectWorkPackageCommandService(
      {
        ...this.eligibilityConnection,
        baseURL: this.config.baseURL,
        tokenStore: this.tokenStore,
        getWorkPackageIDFromReply: (reply) =>
          this.getWorkPackageIDFromReply(reply),
      },
      this.eligibilityService,
    );
    this.webhookHandler = new OpenProjectWebhookHandler({
      connectionId: this.connectionId,
      roomId: this.roomId,
      projectId: this.projectId,
      baseURL: this.config.baseURL,
      storage: this.storage,
      isAnchorEnabled: (eventName) => this.state.anchors.includes(eventName),
      isInterestedInHookEvent: (eventName) =>
        this.isInterestedInHookEvent(eventName),
      runTimelineTransition: (workPackageId, transition) =>
        this.runTimelineTransition(workPackageId, transition),
      sendEvent: (body, content, options) =>
        this.sendEvent(body, content, options),
    });
  }

  public isInterestedInStateEvent(eventType: string, stateKey: string) {
    return (
      OpenProjectConnection.EventTypes.includes(eventType) &&
      this.stateKey === stateKey
    );
  }

  protected validateConnectionState(content: unknown) {
    return validateOpenProjectConnectionState(content, this.config.baseURL);
  }

  public ensureGrant(sender?: string) {
    return this.grantChecker.assertConnectionGranted(
      this.roomId,
      {
        url: this.state.url,
      },
      sender,
    );
  }

  private runTimelineTransition<T>(
    workPackageId: number,
    transition: () => Promise<T>,
  ): Promise<T | undefined> {
    if (this.timelineRemoved) {
      return Promise.resolve(undefined);
    }
    return this.timelineManager.runTransition(
      this.connectionId,
      workPackageId,
      transition,
    );
  }

  public async onStateUpdate(stateEv: HookshotMatrixEvent<unknown>) {
    // Check the grant against the *new* state, as the update may change the project.
    const newState = this.validateConnectionState(stateEv.content);
    await this.grantChecker.assertConnectionGranted(
      this.roomId,
      { url: newState.url },
      stateEv.sender,
    );
    await super.onStateUpdate(stateEv);
  }

  public async onWorkPackageCreated(
    data: OpenProjectWebhookPayloadWorkPackage,
  ) {
    return this.webhookHandler.onWorkPackageCreated(data);
  }

  public async onWorkPackageUpdated(
    data: OpenProjectWebhookPayloadWorkPackage,
  ) {
    return this.webhookHandler.onWorkPackageUpdated(data);
  }

  public getWorkPackageIDFromReply(
    reply?: MatrixEvent<unknown>,
  ): number | undefined {
    return getWorkPackageIdFromReply(reply, this.projectId);
  }

  /** Add the current OpenProject package as an active timeline anchor. */
  @botCommand("timeline add", {
    help: "Add a work package to the timeline",
    helpUsages: [
      { args: ["<workPackageId>"] },
      { args: [], note: "reply to a work package", prefix: "global" },
    ],
    includeUserId: true,
    includeReply: true,
    runOnGlobalPrefix: true,
  })
  public async commandTimelineAdd(
    userId: string,
    replyOrWorkPackageId?: MatrixEvent<unknown> | string,
    workPackageIdArgument?: string,
  ) {
    return this.timelineCommandService.addTimelineWorkPackage(
      userId,
      this.resolveTimelineWorkPackageId(
        replyOrWorkPackageId,
        workPackageIdArgument,
      ),
    );
  }

  /** Remove a work package's active anchor without changing its OpenProject status. */
  @botCommand("timeline remove", {
    help: "Remove a work package from the timeline",
    helpUsages: [
      { args: ["<workPackageId>"] },
      {
        args: [],
        note: "reply to a work package",
        prefix: "global",
      },
    ],
    includeReply: true,
    runOnGlobalPrefix: true,
  })
  public async commandTimelineRemove(
    replyOrWorkPackageId?: MatrixEvent<unknown> | string,
    workPackageIdArgument?: string,
  ) {
    return this.timelineCommandService.removeTimelineWorkPackage(
      this.resolveTimelineWorkPackageId(
        replyOrWorkPackageId,
        workPackageIdArgument,
      ),
    );
  }

  private resolveTimelineWorkPackageId(
    replyOrWorkPackageId?: MatrixEvent<unknown> | string,
    workPackageIdArgument?: string,
  ): string {
    const reply =
      typeof replyOrWorkPackageId === "string"
        ? undefined
        : replyOrWorkPackageId;
    const explicitWorkPackageId =
      typeof replyOrWorkPackageId === "string"
        ? replyOrWorkPackageId
        : workPackageIdArgument;
    const workPackageId =
      explicitWorkPackageId ??
      this.getWorkPackageIDFromReply(reply)?.toString();
    if (workPackageId === undefined) {
      throw new CommandError(
        "No work package ID provided",
        "Provide a work package ID or reply to a work package message.",
      );
    }
    return workPackageId;
  }

  @botCommand("create", {
    help: "Create a new work package",
    requiredArgs: ["type", "subject"],
    optionalArgs: ["description"],
    includeUserId: true,
    includeReply: true,
  })
  public async commandCreateWorkPackage(
    userId: string,
    reply: MatrixEvent<unknown> | undefined,
    type: string,
    subject: string,
    cmdDescription?: string,
  ) {
    return this.workPackageCommandService.createWorkPackage(
      userId,
      reply,
      type,
      subject,
      cmdDescription,
    );
  }

  @botCommand("close", {
    help: "Close a work package",
    helpUsages: [
      { args: ["<workPackageId>", "[comment]"] },
      {
        args: ["[comment]"],
        note: "reply to a work package",
        prefix: "global",
      },
    ],
    includeUserId: true,
    includeReply: true,
    // We allow uses to call global for shorthand replies.
    runOnGlobalPrefix: true,
  })
  public async commandCloseWorkPackage(
    userId: string,
    reply: MatrixEvent<unknown> | undefined,
    workPackageIdOrComment?: string,
    comment?: string,
  ) {
    return this.workPackageCommandService.closeWorkPackage(
      userId,
      reply,
      workPackageIdOrComment,
      comment,
    );
  }

  @botCommand("priority", {
    help: "Set the priority for a work package",
    helpUsages: [
      { args: ["<workPackageId>", "<priority>"] },
      {
        args: ["<priority>"],
        note: "reply to a work package",
        prefix: "global",
      },
    ],
    includeUserId: true,
    includeReply: true,
    // We allow uses to call global for shorthand replies.
    runOnGlobalPrefix: true,
  })
  public async commandSetPriority(
    userId: string,
    reply: MatrixEvent<unknown> | undefined,
    workPackageIdOrPriority?: string,
    priority?: string,
  ) {
    return this.workPackageCommandService.setPriority(
      userId,
      reply,
      workPackageIdOrPriority,
      priority,
    );
  }

  @botCommand("assign", {
    help: "Assign a work package to a new user (use 'unset' to remove)",
    helpUsages: [
      { args: ["<workPackageId>", "[user]"] },
      {
        args: ["[user]"],
        note: "reply to a work package",
        prefix: "global",
      },
    ],
    includeUserId: true,
    includeReply: true,
    // We allow uses to call global for shorthand replies.
    runOnGlobalPrefix: true,
  })
  public async commandAssignWorkPackage(
    userId: string,
    reply: MatrixEvent<unknown> | undefined,
    workPackageIdOrAssignee?: string,
    cliAssignee?: string,
    ...additionalAssigneeParts: string[]
  ) {
    return this.workPackageCommandService.changeWorkPackageUser(
      "assignee",
      userId,
      reply,
      workPackageIdOrAssignee,
      cliAssignee,
      ...additionalAssigneeParts,
    );
  }

  @botCommand("responsible", {
    help: "Assign a responsible user to a work package (use 'unset' to remove)",
    helpUsages: [
      { args: ["<workPackageId>", "[user]"] },
      {
        args: ["[user]"],
        note: "reply to a work package",
        prefix: "global",
      },
    ],
    includeUserId: true,
    includeReply: true,
    // We allow uses to call global for shorthand replies.
    runOnGlobalPrefix: true,
  })
  public async commandResponsibleWorkPackage(
    userId: string,
    reply: MatrixEvent<unknown> | undefined,
    workPackageIdOrAssignee?: string,
    cliAssignee?: string,
    ...additionalAssigneeParts: string[]
  ) {
    return this.workPackageCommandService.changeWorkPackageUser(
      "responsible",
      userId,
      reply,
      workPackageIdOrAssignee,
      cliAssignee,
      ...additionalAssigneeParts,
    );
  }

  public static getProvisionerDetails(botUserId: string) {
    return {
      service: "openproject",
      eventType: OpenProjectConnection.CanonicalEventType,
      type: "OpenProject",
      botUserId: botUserId,
    };
  }

  public getProvisionerDetails(): OpenProjectResponseItem {
    return {
      ...OpenProjectConnection.getProvisionerDetails(this.intent.userId),
      id: this.connectionId,
      config: {
        ...this.state,
      },
    };
  }

  /** Delete this connection's anchors and activity snapshots after transitions. */
  public async cleanupTimelineState(): Promise<void> {
    this.timelineRemoved = true;
    await this.timelineManager.runConnectionTransition(
      this.connectionId,
      async () => {
        await Promise.all([
          this.storage.deleteOpenProjectAnchorStates(this.connectionId),
          this.storage.deleteOpenProjectActivityStates(this.connectionId),
        ]);
      },
    );
  }

  public async onRemove() {
    log.info(`Removing ${this.toString()} for ${this.roomId}`);
    const wasTimelineRemoved = this.timelineRemoved;
    this.timelineRemoved = true;
    try {
      // Keep the active anchors and grant if Matrix cannot disable the connection.
      await removeConnectionState(
        this.intent.underlyingClient,
        this.roomId,
        this.stateKey,
        OpenProjectConnection,
      );
    } catch (error) {
      this.timelineRemoved = wasTimelineRemoved;
      throw error;
    }
    await this.cleanupTimelineState();
    await this.grantChecker.ungrantConnection(this.roomId, {
      url: this.state.url,
    });
  }

  public async migrateToNewRoom(newRoomId: string): Promise<void> {
    await this.grantChecker.grantConnection(newRoomId, {
      url: this.state.url,
    });
    // Copy across state
    await this.intent.underlyingClient.sendStateEvent(
      newRoomId,
      OpenProjectConnection.CanonicalEventType,
      this.stateKey,
      this.state,
    );
    // And finally, delete this connection
    await this.onRemove();
  }

  public async provisionerUpdateConfig(
    userId: string,
    config: Record<string, unknown>,
  ) {
    // Apply previous state to the current config, as provisioners might not return "unknown" keys.
    config = { ...this.state, ...config };
    const validatedConfig = validateOpenProjectConnectionState(
      config,
      this.config.baseURL,
    );
    if (this.state.url !== validatedConfig.url) {
      throw new ApiError(
        "Project URL cannot be changed. Create a new connection instead.",
        ErrCode.UnsupportedOperation,
      );
    }
    if (
      validatedConfig.completionStatusOptionId !== undefined &&
      validatedConfig.completionStatusOptionId !==
        this.state.completionStatusOptionId
    ) {
      await validateCompletionStatusOption(
        this.tokenStore,
        userId,
        validatedConfig.completionStatusOptionId,
      );
    }
    await this.intent.underlyingClient.sendStateEvent(
      this.roomId,
      OpenProjectConnection.CanonicalEventType,
      this.stateKey,
      validatedConfig,
    );
    this.state = validatedConfig;
  }
}

const res = compileBotCommands(
  OpenProjectConnection.prototype as any,
  CommandConnection.prototype as any,
);
OpenProjectConnection.helpMessage = res.helpMessage;
OpenProjectConnection.botCommands = res.botCommands;
