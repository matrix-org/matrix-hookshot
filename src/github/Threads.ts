import { Intent } from "matrix-bot-sdk";
import type { IBridgeStorageProvider } from "../stores/StorageProvider";
import { createHash } from "node:crypto";
import MarkdownIt from "markdown-it";
import { BridgeConfigMessaging } from "../config/sections";

const markdown = new MarkdownIt();
type Kind = "issues" | "pullRequests";
export type ThreadOptions = Partial<Record<Kind, boolean>>;

interface Item {
  number: number;
  node_id: string;
  title: string;
  body?: string | null;
  html_url: string;
  user: { login: string } | null;
  state?: string;
  merged?: boolean | null;
  draft?: boolean;
  labels?: (string | { name?: string })[];
  updated_at?: string;
}

interface Comment {
  node_id: string;
  user: { login: string } | null;
  body?: string | null;
  html_url: string;
  state?: string;
}

export interface GitHubThread {
  root: string;
  last: string;
  updated?: string;
  digest: string;
  recent: string[];
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function threadKey(room: string, repo: string, kind: Kind, number: number) {
  return hash(JSON.stringify([room, repo, kind, number]));
}

// Serialize concurrent first deliveries for the same item, including across connection reloads.
const pending = new Map<string, Promise<unknown>>();
async function serialize<T>(id: string, run: () => Promise<T>) {
  const task = (pending.get(id) ?? Promise.resolve()).then(run, run);
  pending.set(id, task);
  try {
    return await task;
  } finally {
    if (pending.get(id) === task) pending.delete(id);
  }
}

function remember(thread: GitHubThread, ...ids: string[]) {
  thread.recent = [...thread.recent, ...ids].slice(-256);
}

export class GithubThreads {
  constructor(
    private readonly storage: IBridgeStorageProvider,
    private readonly room: string,
    private readonly intent: Intent,
    private readonly messaging: BridgeConfigMessaging,
    private readonly showUrlPreviews: () => boolean | undefined,
  ) {}

  public async receive(
    repo: string,
    kind: Kind,
    item: Item,
    comment?: Comment,
  ) {
    const id = threadKey(this.room, repo, kind, item.number);
    return serialize(id, async () => {
      let thread = await this.storage.getGitHubThread(id);
      if (thread && comment && thread.recent.includes(comment.node_id)) return;
      const labels = item.labels
        ?.map((l) => (typeof l === "string" ? l : l.name))
        .join(", ");
      const status = item.merged ? "merged" : item.draft ? "draft" : item.state;
      const title = {
        issues: "Issue",
        pullRequests: "Pull request",
      }[kind];
      const text = [
        `**${title} [${repo}#${item.number}](${item.html_url})** · ${item.title}`,
        [item.user?.login, status, labels].filter(Boolean).join(" · "),
        item.body,
      ]
        .filter(Boolean)
        .join("\n\n");
      const digest = hash(text);
      // An edit carries both the fallback and the replacement. Leave room for both.
      let content = this.message(text, item.html_url);
      if (Buffer.byteLength(JSON.stringify(content)) > 24000) {
        content = this.message(
          text.slice(0, 1000) +
            "\n\n[Read more on GitHub](" +
            item.html_url +
            ")",
          item.html_url,
        );
      }
      if (!thread) {
        const root = await this.intent.sendEvent(this.room, {
          ...content,
          "uk.half-shot.matrix-hookshot.github.thread": {
            repo,
            kind,
            number: item.number,
            node: item.node_id,
          },
        });
        thread = {
          root,
          last: root,
          updated: item.updated_at,
          digest,
          recent: [],
        };
        if (comment) await this.storage.setGitHubThread(id, thread);
      } else if (
        !comment &&
        (!thread.updated ||
          !item.updated_at ||
          item.updated_at >= thread.updated)
      ) {
        if (digest !== thread.digest) {
          await this.intent.sendEvent(this.room, {
            ...content,
            body: "* " + content.body,
            "m.new_content": content,
            "m.relates_to": { rel_type: "m.replace", event_id: thread.root },
          });
          thread.digest = digest;
        }
        thread.updated = item.updated_at;
      }
      if (comment) {
        const header = `**[${comment.user?.login ?? "GitHub"}](${comment.html_url})** ${comment.state ?? ""}\n\n`;
        for (const part of this.parts(
          header,
          comment.body ?? "",
          comment.html_url,
        )) {
          thread.last = await this.intent.sendEvent(this.room, {
            ...part,
            "m.relates_to": {
              rel_type: "m.thread",
              event_id: thread.root,
              is_falling_back: true,
              "m.in_reply_to": { event_id: thread.last },
            },
          });
        }
        remember(thread, comment.node_id);
      }
      await this.storage.setGitHubThread(id, thread);
    });
  }

  // Measure the rendered JSON since Markdown expansion can be substantial.
  private *parts(
    header: string,
    body: string,
    url: string,
  ): Generator<ReturnType<GithubThreads["message"]>> {
    const content = this.message(header + body, url);
    if (
      Buffer.byteLength(JSON.stringify(content)) <= 48000 ||
      body.length < 2
    ) {
      yield content;
      return;
    }
    const chars = Array.from(body);
    const mid = Math.floor(chars.length / 2);
    yield* this.parts(header, chars.slice(0, mid).join(""), url);
    yield* this.parts(header, chars.slice(mid).join(""), url);
  }

  private message(body: string, url: string) {
    return this.messaging.formatMatrixMessage(
      {
        msgtype: "m.notice",
        body,
        format: "org.matrix.custom.html",
        formatted_body: markdown.render(body),
        external_url: url,
        "m.mentions": {},
      },
      { allowUrlPreviews: this.showUrlPreviews() },
    );
  }
}
