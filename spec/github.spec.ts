import { E2ESetupTestTimeout, E2ETestEnv } from "./util/e2e-test";
import { describe, test, beforeAll, afterAll, expect } from "vitest";

import { createHmac, randomUUID } from "crypto";
import {
  GitHubRepoConnection,
  GitHubRepoConnectionState,
} from "../src/Connections";
import { MessageEventContent } from "matrix-bot-sdk";
import { getBridgeApi } from "./util/bridge-api";
import { Server, createServer } from "http";
import { waitFor } from "./util/helpers";

describe("GitHub", () => {
  let testEnv: E2ETestEnv;
  let githubServer: Server;
  const webhooksPort = 9500 + E2ETestEnv.workerId;
  const githubPort = 9700 + E2ETestEnv.workerId;

  beforeAll(async () => {
    // Fake out enough of a GitHub API to get past startup. Later
    // tests might make more use of this.
    githubServer = createServer((req, res) => {
      if (req.method === "GET" && req.url === "/api/v3/app") {
        res.writeHead(200, undefined, { "content-type": "application/json" });
        res.write(JSON.stringify({}));
      } else if (
        req.method === "GET" &&
        req.url === "/api/v3/app/installations?per_page=100&page=1"
      ) {
        res.writeHead(200, undefined, { "content-type": "application/json" });
        res.write(JSON.stringify([]));
      } else {
        console.log("Unknown request", req.method, req.url);
        res.writeHead(404);
      }
      res.end();
    }).listen(githubPort);
    testEnv = await E2ETestEnv.createTestEnv({
      matrixLocalparts: ["user"],
      config: {
        github: {
          webhook: {
            secret: randomUUID(),
          },
          oauth: {
            client_id: "GITHUB_ID",
            client_secret: "GITHUB_SECRET",
            redirect_uri: "http://example.org/redirectme",
          },
          // So we can mock out the URL
          enterpriseUrl: `http://localhost:${githubPort}`,
          auth: {
            privateKeyFile: "replaced",
            id: "1234",
          },
        },
        widgets: {
          publicUrl: `http://localhost:${webhooksPort}`,
        },
        listeners: [
          {
            port: webhooksPort,
            bindAddress: "0.0.0.0",
            // Bind to the SAME listener to ensure we don't have conflicts.
            resources: ["webhooks", "widgets"],
          },
        ],
      },
    });
    await testEnv.setUp();
  }, E2ESetupTestTimeout);

  afterAll(() => {
    githubServer?.close();
    return testEnv?.tearDown();
  });

  async function connect(
    repo = "my-repo",
    threading?: GitHubRepoConnectionState["threading"],
  ) {
    const user = testEnv.getUser("user");
    const bridgeApi = await getBridgeApi(
      testEnv.opts.config?.widgets?.publicUrl!,
      user,
    );
    const testRoomId = await user.createRoom({
      name: "Test room",
    });
    // Register the waiter before the bot can possibly join.
    const join = user.waitForRoomJoin({
      sender: testEnv.botMxid,
      roomId: testRoomId,
    });
    await user.inviteUser(testEnv.botMxid, testRoomId);
    await user.setUserPowerLevel(testEnv.botMxid, testRoomId, 50);
    await join;
    // Now hack in a GitHub connection.
    await testEnv.app.appservice.botClient.sendStateEvent(
      testRoomId,
      GitHubRepoConnection.CanonicalEventType,
      "my-test",
      {
        org: "my-org",
        repo,
        threading,
      } satisfies GitHubRepoConnectionState,
    );

    // Wait for connection to be accepted.
    await waitFor(
      async () =>
        (await bridgeApi.getConnectionsForRoom(testRoomId)).length === 1,
    );

    return { user, testRoomId };
  }

  test("should be able to handle a GitHub event", async () => {
    const { user, testRoomId } = await connect();
    const webhookNotice = user.waitForRoomEvent<MessageEventContent>({
      eventType: "m.room.message",
      sender: testEnv.botMxid,
      roomId: testRoomId,
    });

    const webhookPayload = JSON.stringify({
      action: "opened",
      number: 1,
      pull_request: {
        id: 1,
        url: "https://api.github.com/repos/my-org/my-repo/pulls/1",
        html_url: "https://github.com/my-org/my-repo/pulls/1",
        number: 1,
        state: "open",
        locked: false,
        title: "My test pull request",
        user: {
          login: "alice",
        },
      },
      repository: {
        id: 1,
        html_url: "https://github.com/my-org/my-repo",
        name: "my-repo",
        full_name: "my-org/my-repo",
        owner: {
          login: "my-org",
        },
      },
      sender: {
        login: "alice",
      },
    });

    await webhook("pull_request", webhookPayload);
    // And await the notice.
    const { body } = (await webhookNotice).data.content;
    expect(body).toContain("**alice** opened a new PR");
    expect(body).toContain("https://github.com/my-org/my-repo/pulls/1");
    expect(body).toContain("My test pull request");
  });

  async function webhook(eventName: string, webhookPayload: string) {
    const hmac = createHmac(
      "sha256",
      testEnv.opts.config?.github?.webhook.secret!,
    );
    hmac.write(webhookPayload);
    hmac.end();

    // Send a webhook
    const req = await fetch(`http://localhost:${webhooksPort}/github/webhook`, {
      method: "POST",
      headers: {
        "x-github-event": eventName,
        "X-Hub-Signature-256": `sha256=${hmac.read().toString("hex")}`,
        "X-GitHub-Delivery": randomUUID(),
        "Content-Type": "application/json",
      },
      body: webhookPayload,
    });
    expect(req.status).toBe(200);
    expect(await req.text()).toBe("OK");
  }

  test("links GitHub comments to the original Matrix event", async () => {
    const { user, testRoomId } = await connect("threaded", { issues: true });
    const notice = () =>
      user.waitForRoomEvent({
        eventType: "m.room.message",
        sender: testEnv.botMxid,
        roomId: testRoomId,
      });
    const repository = { name: "threaded", owner: { login: "my-org" } };
    const issue = {
      number: 42,
      node_id: "I_42",
      title: "A threaded issue",
      user: { login: "alice" },
      html_url: "https://github.com/my-org/threaded/issues/42",
    };
    await webhook(
      "issues",
      JSON.stringify({ action: "opened", repository, issue }),
    );
    const root = (await notice()).data;
    expect(root.content.body).toContain(issue.title);
    const comment = {
      body: "This is a reply",
      user: issue.user,
      node_id: "IC_1",
      html_url: issue.html_url + "#issuecomment-1",
    };
    await webhook(
      "issue_comment",
      JSON.stringify({ action: "created", repository, issue, comment }),
    );
    const reply = (await notice()).data;
    expect(reply.content.body).toContain(comment.body);
    expect(reply.content["m.relates_to"]).toMatchObject({
      rel_type: "m.thread",
      event_id: root.event_id,
    });
  });

  test("should redirect invalid oauth requests to oauth.html", async () => {
    // This simply tests that oauth requests do not end up being ignored.
    const req = await fetch(`http://localhost:${webhooksPort}/github/oauth`);
    expect(req.url.startsWith(`http://localhost:${webhooksPort}/oauth.html`)).to
      .be.true;
  });
});
