import { describe, expect, it, vi } from "vitest";
import type { StateEvent } from "matrix-bot-sdk";
import { ErrCode } from "../../src/api";
import type { BridgeConfig } from "../../src/config/Config";
import { BridgeConfigMessaging } from "../../src/config/sections";
import { JiraProjectConnection } from "../../src/Connections/JiraProject";
import type {
  InstantiateConnectionOpts,
  ProvisionConnectionOpts,
} from "../../src/Connections/IConnection";
import type { JiraVersionEvent } from "../../src/jira/WebhookTypes";
import type { JiraProject } from "../../src/jira/Types";
import { UserTokenStore } from "../../src/tokens/UserTokenStore";
import { AppserviceMock } from "../utils/AppserviceMock";
import { DefaultConfig } from "../../src/config/Defaults";
import { GrantRejectedError } from "../../src/grants/GrantCheck";
import { JiraGrantChecker } from "../../src/jira/GrantChecker";

const ROOM_ID = "!jira:example.test";
const USER_ID = "@user:example.test";
const PROJECT_URL = "https://example.atlassian.net/projects/TP";

const VERSION_CREATED: JiraVersionEvent = {
  timestamp: 1745506426948,
  webhookEvent: "version_created",
  version: {
    self: "https://example.atlassian.net/rest/api/2/version/10001",
    id: "10001",
    name: "v1.0.0",
    description: "First release",
    archived: false,
    released: false,
    overdue: false,
    projectId: 10000,
  },
};

const BOT_ID = "@hookshot_jira:example.test";

/**
 * A token store for a user who can see the project at PROJECT_URL (id 10000),
 * or `null` for a user with no Jira credentials.
 */
function createTokenStore(projectId: string | null = "10000") {
  return {
    getJiraForUser: async () =>
      projectId === null
        ? null
        : {
            getClientForUrl: async () => ({
              getProject: async (key: string) => ({ id: projectId, key }),
            }),
          },
  } as unknown as UserTokenStore;
}

async function createConnection(
  state: Record<string, unknown> = {},
  messaging = new BridgeConfigMessaging(),
  { sender = BOT_ID, tokenStore = {} as UserTokenStore } = {},
) {
  const appservice = AppserviceMock.create();
  const intent = appservice.getIntentForUserId("@jira:example.test");
  const config = { jira: {}, messaging } as unknown as BridgeConfig;
  const connection = await JiraProjectConnection.createConnectionForState(
    ROOM_ID,
    {
      stateKey: PROJECT_URL,
      sender,
      content: {
        id: "10000",
        url: PROJECT_URL,
        events: ["version_created"],
        ...state,
      },
    } as unknown as StateEvent<Record<string, unknown>>,
    {
      as: appservice,
      intent,
      config,
      tokenStore,
      commentProcessor: undefined as never,
      messageClient: undefined as never,
      storage: {} as InstantiateConnectionOpts["storage"],
    },
  );
  return { connection, intent, appservice };
}

describe("JiraProjectConnection", () => {
  describe("showUrlPreviews", () => {
    it.each([true, false])(
      "keeps showUrlPreviews=%s when validating state",
      (showUrlPreviews) => {
        expect(
          JiraProjectConnection.validateState({
            url: PROJECT_URL,
            showUrlPreviews,
          }),
        ).toMatchObject({ showUrlPreviews });
      },
    );

    it("rejects a non-boolean showUrlPreviews", () => {
      expect(() =>
        JiraProjectConnection.validateState({
          url: PROJECT_URL,
          showUrlPreviews: "false",
        }),
      ).toThrow(expect.objectContaining({ errcode: ErrCode.BadValue }));
    });

    it.each([
      [undefined, false],
      [false, true],
      [true, false],
    ])(
      "saves a showUrlPreviews change from %s to %s to the room state",
      async (from, to) => {
        const { connection, intent } = await createConnection({
          showUrlPreviews: from,
        });
        const sendStateEvent = vi.spyOn(
          intent.underlyingClient,
          "sendStateEvent",
        );

        await connection.provisionerUpdateConfig(USER_ID, {
          ...connection.getProvisionerDetails().config,
          showUrlPreviews: to,
        });

        expect(sendStateEvent).toHaveBeenCalledExactlyOnceWith(
          ROOM_ID,
          JiraProjectConnection.CanonicalEventType,
          PROJECT_URL,
          expect.objectContaining({ showUrlPreviews: to }),
        );
        expect(connection.getProvisionerDetails().config.showUrlPreviews).toBe(
          to,
        );
      },
    );

    it("disables URL previews on messages after turning showUrlPreviews off", async () => {
      const { connection, intent } = await createConnection();

      await connection.provisionerUpdateConfig(USER_ID, {
        ...connection.getProvisionerDetails().config,
        showUrlPreviews: false,
      });
      await connection.onJiraVersionEvent(VERSION_CREATED);

      expect(intent.sentEvents).toHaveLength(1);
      expect(intent.sentEvents[0].content["com.beeper.linkpreviews"]).toEqual(
        [],
      );
    });

    it("allows URL previews on messages after turning showUrlPreviews on, even when disabled globally", async () => {
      const { connection, intent } = await createConnection(
        { showUrlPreviews: false },
        new BridgeConfigMessaging({ allowUrlPreviews: false }),
      );

      await connection.provisionerUpdateConfig(USER_ID, {
        ...connection.getProvisionerDetails().config,
        showUrlPreviews: true,
      });
      await connection.onJiraVersionEvent(VERSION_CREATED);

      expect(intent.sentEvents).toHaveLength(1);
      expect(
        intent.sentEvents[0].content["com.beeper.linkpreviews"],
      ).toBeUndefined();
    });
  });

  it("preserves messages from rejection bodies returned by jira-client", async () => {
    const as = AppserviceMock.create();
    const jiraClient = {
      getProject: async () => {
        throw { message: "Project is unavailable" };
      },
    };
    const tokenStore = {
      getJiraForUser: async () => ({
        getClientForUrl: async () => jiraClient,
      }),
    } as unknown as UserTokenStore;
    const connection = new JiraProjectConnection(
      "!room:example.com",
      as,
      as.botIntent,
      { url: "https://jira.example.com/jira/software/c/projects/PLAY" },
      "PLAY",
      tokenStore,
      DefaultConfig.messaging,
    );

    await expect(connection.getIssueTypes("@user:example.com")).rejects.toThrow(
      "Project is unavailable",
    );
  });
});

describe("JiraProjectConnection grants", () => {
  const OTHER_USER = "@bob:example.test";

  async function createGrantedConnection() {
    const result = await createConnection();
    await new JiraGrantChecker(
      result.appservice,
      {} as UserTokenStore,
    ).grantConnection(ROOM_ID, { url: PROJECT_URL });
    return result;
  }

  it("checks the grant when a state update changes the project", async () => {
    const { connection } = await createGrantedConnection();
    await expect(
      connection.onStateUpdate({
        content: { url: "https://example.atlassian.net/projects/OTHER" },
        event_id: "$state",
        origin_server_ts: 0,
        sender: OTHER_USER,
        state_key: PROJECT_URL,
        type: JiraProjectConnection.CanonicalEventType,
      }),
    ).rejects.toBeInstanceOf(GrantRejectedError);
    expect(connection.projectKey).toBe("TP");
  });

  it("does not allow the provisioner to change the project", async () => {
    const { connection } = await createGrantedConnection();
    await expect(
      connection.provisionerUpdateConfig(OTHER_USER, {
        url: "https://example.atlassian.net/projects/OTHER",
      }),
    ).rejects.toMatchObject({ errcode: ErrCode.UnsupportedOperation });
  });
});

describe("JiraProjectConnection project ids", () => {
  const OTHER_USER = "@bob:example.test";
  const OTHER_PROJECT_ID = "99999";

  function project(self: string, key: string, id: string) {
    return { self, key, id } as unknown as JiraProject;
  }

  function version(self: string, projectId: number) {
    return { ...VERSION_CREATED.version, self, projectId };
  }

  it("routes issue events by the project URL", async () => {
    const { connection } = await createConnection();
    expect(
      connection.interestedInProject(
        project(
          "https://example.atlassian.net/rest/api/2/project/10000",
          "TP",
          "10000",
        ),
      ),
    ).toBe(true);
    // Same id, different project.
    expect(
      connection.interestedInProject(
        project(
          "https://example.atlassian.net/rest/api/2/project/10000",
          "OTHER",
          "10000",
        ),
      ),
    ).toBe(false);
  });

  it("routes version events by project id and instance", async () => {
    const { connection } = await createConnection();
    expect(
      connection.interestedInVersion(
        version("https://example.atlassian.net/rest/api/2/version/1", 10000),
      ),
    ).toBe(true);
    expect(
      connection.interestedInVersion(
        version("https://other.atlassian.net/rest/api/2/version/1", 10000),
      ),
    ).toBe(false);
  });

  it("keeps the project id in state written by the bridge", async () => {
    const { connection } = await createConnection({ id: "10000" });
    expect(connection.projectId).toBe("10000");
  });

  it("looks up the project id for state written by a user", async () => {
    const { connection } = await createConnection(
      { id: OTHER_PROJECT_ID },
      undefined,
      { sender: OTHER_USER, tokenStore: createTokenStore("10000") },
    );
    expect(connection.projectId).toBe("10000");
    expect(
      connection.interestedInVersion(
        version(VERSION_CREATED.version.self, Number(OTHER_PROJECT_ID)),
      ),
    ).toBe(false);
  });

  it("leaves the project id unset if it cannot be looked up", async () => {
    const { connection } = await createConnection(
      { id: OTHER_PROJECT_ID },
      undefined,
      { sender: OTHER_USER, tokenStore: createTokenStore(null) },
    );
    expect(connection.projectId).toBeUndefined();
  });

  it("keeps the existing project id if a state update's lookup fails", async () => {
    const { connection, appservice } = await createConnection(
      { id: "10000" },
      undefined,
      { tokenStore: createTokenStore(null) },
    );
    await new JiraGrantChecker(
      appservice,
      {} as UserTokenStore,
    ).grantConnection(ROOM_ID, { url: PROJECT_URL });
    await connection.onStateUpdate({
      content: { url: PROJECT_URL, id: OTHER_PROJECT_ID },
      event_id: "$state",
      origin_server_ts: 0,
      sender: OTHER_USER,
      state_key: PROJECT_URL,
      type: JiraProjectConnection.CanonicalEventType,
    });
    // The lookup failed, so the previous id is kept.
    expect(connection.projectId).toBe("10000");
  });

  it("keeps the existing project id on provisioner updates", async () => {
    const { connection } = await createConnection({ id: "10000" });
    await connection.provisionerUpdateConfig(OTHER_USER, {
      id: OTHER_PROJECT_ID,
    });
    expect(connection.projectId).toBe("10000");
  });

  it.each([undefined, OTHER_PROJECT_ID])(
    "sets the project id from Jira when provisioning (requested id: %s)",
    async (requestedId) => {
      const as = AppserviceMock.create();
      const { connection } = await JiraProjectConnection.provisionConnection(
        ROOM_ID,
        USER_ID,
        { url: PROJECT_URL, id: requestedId },
        {
          as,
          intent: as.botIntent,
          tokenStore: createTokenStore("10000"),
          config: {
            jira: {},
            messaging: new BridgeConfigMessaging(),
          } as unknown as BridgeConfig,
        } as unknown as ProvisionConnectionOpts,
      );
      expect(connection.projectId).toBe("10000");
    },
  );
});
