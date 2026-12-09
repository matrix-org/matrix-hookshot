import { BridgeConfig } from "./config/Config";
import { Router } from "express";
import { EventEmitter } from "events";
import { MessageQueue, createMessageQueue } from "./messageQueue";
import { JiraWebhooksRouter } from "./jira/Router";
import Metrics from "./Metrics";
import { FigmaWebhooksRouter } from "./figma/Router";
import { GenericWebhooksRouter } from "./generic/Router";
import { ApiError, ErrCode } from "./api";
import { OpenProjectWebhooksRouter } from "./openproject/Router";
import { GitHubWebhooksRouter } from "./github/Router";
import { GitLabWebhooksRouter } from "./gitlab/Router";
import { StatusCodes } from "http-status-codes";

// Matches a v4 UUID, used as the hookId for generic webhooks and thus
// sensitive (it acts as a bearer secret in the URL).
const HOOK_ID_PATH_SEGMENT =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

function redactWebhookPath(path: string): string {
  return path.replace(HOOK_ID_PATH_SEGMENT, ":hookId");
}

export class Webhooks extends EventEmitter {
  public readonly expressRouter = Router();
  private readonly queue: MessageQueue;
  private readonly jira?: JiraWebhooksRouter;
  private readonly github?: GitHubWebhooksRouter;
  private readonly gitlab?: GitLabWebhooksRouter;
  constructor(private config: BridgeConfig) {
    super();
    this.expressRouter.use((req, _res, next) => {
      Metrics.webhooksHttpRequest.inc({
        path: redactWebhookPath(req.path),
        method: req.method,
      });
      next();
    });

    this.queue = createMessageQueue(config.queue);

    if (this.config.github) {
      this.github = new GitHubWebhooksRouter(
        this.config.github,
        this.queue,
        this.config.widgets?.parsedPublicUrl,
      );
      this.expressRouter.use("/github", this.github.getRouter());

      // Path now removed.
      this.expressRouter.get("/oauth", () =>
        this.onLegacyPath("/github/oauth"),
      );
    }

    if (this.config.gitlab) {
      this.gitlab = new GitLabWebhooksRouter(this.config.gitlab, this.queue);
      this.expressRouter.use("/gitlab", this.gitlab.getRouter());
    }

    if (this.config.jira) {
      this.jira = new JiraWebhooksRouter(
        this.queue,
        this.config.jira.webhook.secret,
      );
      this.expressRouter.use("/jira", this.jira.getRouter());
    }
    if (this.config.figma) {
      this.expressRouter.use(
        "/figma",
        new FigmaWebhooksRouter(this.config.figma, this.queue).getRouter(),
      );
    }
    if (this.config.generic?.enabled) {
      this.expressRouter.use(
        "/webhook",
        new GenericWebhooksRouter(
          this.queue,
          false,
          this.config.generic.enableHttpGet,
          this.config.generic.payloadSizeLimit,
        ).getRouter(),
      );
      // TODO: Remove old deprecated endpoint
      this.expressRouter.use(
        new GenericWebhooksRouter(
          this.queue,
          true,
          this.config.generic.enableHttpGet,
          this.config.generic.payloadSizeLimit,
        ).getRouter(),
      );
    }
    if (this.config.openProject) {
      this.expressRouter.use(
        "/openproject",
        new OpenProjectWebhooksRouter(
          this.config.openProject,
          this.queue,
        ).getRouter(),
      );
    }

    // Used to be the endpoint for webhooks, now removed.
    this.expressRouter.post("/", () =>
      this.onLegacyPath("/<service-name>/webhook"),
    );
  }

  public stop() {
    this.queue.stop?.();
  }

  private onLegacyPath(newPath: string) {
    throw new ApiError(
      `This path has been removed, please use ${newPath}`,
      ErrCode.Unroutable,
      StatusCodes.GONE,
    );
  }
}
