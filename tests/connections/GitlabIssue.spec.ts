import { describe, it, expect } from "vitest";
import { GitLabIssueConnection } from "../../src/Connections/GitlabIssue";
import { GrantChecker, GrantRejectedError } from "../../src/grants/GrantCheck";
import { AppserviceMock } from "../utils/AppserviceMock";
import { BridgeConfig } from "../../src/config/Config";
import { GitLabInstance } from "../../src/config/sections";
import { GetIssueResponse } from "../../src/gitlab/Types";

const ROOM_ID = "!issue:example.test";
const INSTANCE_NAME = "example";
const INSTANCE: GitLabInstance = { url: "https://gitlab.example.test" };
const ADMIN = "@admin:example.test";
const USER = "@user:example.test";

function createConfig() {
  return {
    gitlab: { instances: { [INSTANCE_NAME]: INSTANCE } },
    checkPermission: (mxid: string) => mxid === ADMIN,
  } as unknown as BridgeConfig;
}

function createConnection(as: AppserviceMock, projects: string[], iid = 5) {
  return new GitLabIssueConnection(
    ROOM_ID,
    as as never,
    as.botIntent as never,
    {
      instance: INSTANCE_NAME,
      projects,
      state: "opened",
      iid,
      id: 1000 + iid,
      authorName: "Alice",
    },
    `${INSTANCE.url}/${projects.join("/")}/-/issues/${iid}`,
    {} as never,
    {} as never,
    {} as never,
    INSTANCE,
    createConfig(),
  );
}

function grantChecker(as: AppserviceMock) {
  return new GrantChecker(as.botIntent as never, "gitlab");
}

describe("GitLabIssueConnection grants", () => {
  it("scopes grants to the full project path", async () => {
    const as = AppserviceMock.create();
    await grantChecker(as).grantConnection(ROOM_ID, {
      instance: INSTANCE_NAME,
      project: "group/public",
      issue: "5",
    });
    await createConnection(as, ["group", "public"]).ensureGrant(USER);
    await expect(
      createConnection(as, ["group", "other"]).ensureGrant(USER),
    ).rejects.toBeInstanceOf(GrantRejectedError);
  });

  it("will grant a connection whose state was sent by the bridge", async () => {
    const as = AppserviceMock.create();
    const connection = createConnection(as, ["group", "sub", "project"]);
    await connection.ensureGrant("@hookshot_bot:example.test");
    // The grant is now stored, so any sender is accepted.
    await connection.ensureGrant(USER);
  });

  it("will grant a connection created by a hookshot admin", async () => {
    const as = AppserviceMock.create();
    await createConnection(as, ["group", "other"]).ensureGrant(ADMIN);
  });

  it("writes a grant matching the connection when creating an issue room", async () => {
    const as = AppserviceMock.create();
    as.botIntent.underlyingClient.createRoom = async () => ROOM_ID;
    const connection = await GitLabIssueConnection.createRoomForIssue(
      INSTANCE_NAME,
      INSTANCE,
      {
        state: "opened",
        iid: 5,
        id: 1005,
        author: { name: "Alice" },
        references: { full: "group/sub/project#5" },
        web_url: `${INSTANCE.url}/group/sub/project/-/issues/5`,
      } as unknown as GetIssueResponse,
      ["group", "sub", "project"],
      as as never,
      as.botIntent as never,
      {} as never,
      {} as never,
      {} as never,
      createConfig(),
    );
    await connection.ensureGrant(USER);
    // ...which is specific to that project.
    await expect(
      createConnection(as, ["group", "sub", "other"]).ensureGrant(USER),
    ).rejects.toBeInstanceOf(GrantRejectedError);
  });
});
