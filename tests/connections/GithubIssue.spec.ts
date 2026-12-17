import { describe, it, expect, vi } from "vitest";
import { StateEvent } from "matrix-bot-sdk";
import { DefaultConfig } from "../../src/config/Defaults";
import { GrantRejectedError } from "../../src/grants/GrantCheck";
import { InstantiateConnectionOpts } from "../../src/Connections/IConnection";
import { GitHubIssueConnection } from "../../src/Connections/GithubIssue";
import { AppserviceMock } from "../utils/AppserviceMock";

// The REST issues.get response has no `repository` object, unlike webhook payloads.
const ISSUE = {
  number: 42,
  title: "Checkout total ignores Swiss VAT",
  state: "open",
  url: "https://api.github.com/repos/Acme-Org/WebShop/issues/42",
  html_url: "https://github.com/Acme-Org/WebShop/issues/42",
  user: { login: "alice" },
  labels: [],
};
const REPO = {
  full_name: "Acme-Org/WebShop",
  html_url: "https://github.com/Acme-Org/WebShop",
  private: false,
};

function createOpts() {
  const octokit = {
    issues: { get: async () => ({ data: ISSUE }) },
    repos: { get: async () => ({ data: REPO }) },
    users: { getByUsername: async () => ({ data: {} }) },
  };
  return {
    as: AppserviceMock.create(),
    githubInstance: { getOctokitForRepo: () => octokit },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}

describe("GitHubIssueConnection", () => {
  describe("onQueryRoom", () => {
    it("sets org and repo when the issue has no repository object", async () => {
      const alias = "#github_acme-org_webshop_42:example.com";
      const result = GitHubIssueConnection.QueryRoomRegex.exec(alias)!;
      const room = (await GitHubIssueConnection.onQueryRoom(
        result,
        createOpts(),
      )) as {
        initial_state: {
          type: string;
          content: Record<string, unknown>;
        }[];
      };
      const state = room.initial_state.find(
        (s) => s?.type === GitHubIssueConnection.CanonicalEventType,
      )!;
      // Taken from the repository, so the original casing is kept.
      expect(state.content.org).toBe("Acme-Org");
      expect(state.content.repo).toBe("WebShop");
      expect(state.content.issues).toEqual(["42"]);
    });
  });

  describe("createConnectionForState", () => {
    function createInstantiateOpts() {
      const getIssue = vi.fn(async () => ({
        data: { ...ISSUE, body: null, comments: 0 },
      }));
      const getOctokitForRepo = vi.fn(() => ({ issues: { get: getIssue } }));
      const as = AppserviceMock.create();
      const opts = {
        as,
        intent: as.botIntent,
        config: DefaultConfig,
        tokenStore: {},
        github: { getOctokitForRepo },
      } as unknown as InstantiateConnectionOpts;
      return { opts, getIssue, getOctokitForRepo };
    }

    function issueStateEvent(sender: string) {
      return new StateEvent({
        type: GitHubIssueConnection.CanonicalEventType,
        state_key: ISSUE.url,
        sender,
        event_id: "$state",
        origin_server_ts: 0,
        content: {
          org: "other-org",
          repo: "other-repo",
          issues: ["42"],
          comments_processed: 0,
          state: "open",
        },
      });
    }

    it("checks the grant before reading the issue", async () => {
      const { opts, getOctokitForRepo } = createInstantiateOpts();
      await expect(
        GitHubIssueConnection.createConnectionForState(
          "!room:example.com",
          issueStateEvent("@bob:example.com"),
          opts,
        ),
      ).rejects.toBeInstanceOf(GrantRejectedError);
      expect(getOctokitForRepo).not.toHaveBeenCalled();
    });

    it("will sync the issue for state created by the bridge", async () => {
      const { opts, getIssue } = createInstantiateOpts();
      await GitHubIssueConnection.createConnectionForState(
        "!room:example.com",
        issueStateEvent("@hookshot_bot:example.com"),
        opts,
      );
      expect(getIssue).toHaveBeenCalled();
    });
  });
});
