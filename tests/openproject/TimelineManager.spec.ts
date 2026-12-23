import { describe, expect, it } from "vitest";

import { TimelineManager } from "../../src/openproject/TimelineManager";

describe("OpenProject timeline connection cleanup", () => {
  it("waits for pending anchors and blocks new transitions until cleanup ends", async () => {
    const manager = new TimelineManager();
    const anchorStarted = Promise.withResolvers<void>();
    const cleanupStarted = Promise.withResolvers<void>();
    const anchorFinished = Promise.withResolvers<void>();
    const cleanupFinished = Promise.withResolvers<void>();
    const calls: string[] = [];

    const pendingAnchor = manager.runTransition("connection", 1, async () => {
      calls.push("anchor-started");
      anchorStarted.resolve();
      await anchorFinished.promise;
      calls.push("anchor-finished");
    });
    const pendingCleanup = manager.runConnectionTransition(
      "connection",
      async () => {
        calls.push("cleanup-started");
        cleanupStarted.resolve();
        await cleanupFinished.promise;
        calls.push("cleanup-finished");
      },
    );
    const pendingLaterAnchor = manager.runTransition(
      "connection",
      2,
      async () => {
        calls.push("later-anchor");
      },
    );

    await anchorStarted.promise;
    expect(calls).toEqual(["anchor-started"]);

    anchorFinished.resolve();
    await pendingAnchor;
    await cleanupStarted.promise;
    expect(calls).toEqual([
      "anchor-started",
      "anchor-finished",
      "cleanup-started",
    ]);

    cleanupFinished.resolve();
    await Promise.all([pendingCleanup, pendingLaterAnchor]);
    expect(calls).toEqual([
      "anchor-started",
      "anchor-finished",
      "cleanup-started",
      "cleanup-finished",
      "later-anchor",
    ]);
  });
});
