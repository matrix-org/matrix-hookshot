import { type Server } from "node:http";
import { type AddressInfo } from "node:net";
import express from "express";
import { Logger } from "matrix-appservice-bridge";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorMiddleware, ErrCode } from "../src/api";
import { BridgeConfig } from "../src/config/Config";
import { DefaultConfigRoot } from "../src/config/Defaults";
import { Webhooks } from "../src/Webhooks";

describe("Webhooks", () => {
  let webhooks: Webhooks;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    webhooks = new Webhooks(
      new BridgeConfig({
        bridge: DefaultConfigRoot.bridge,
        logging: DefaultConfigRoot.logging,
        passFile: DefaultConfigRoot.passFile,
        github: DefaultConfigRoot.github,
      }),
    );
    const app = express();
    app.use(webhooks.expressRouter);
    app.use(errorMiddleware(new Logger("WebhooksTest")));
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.close();
    webhooks.stop();
  });

  it.each([
    ["POST", "/", "/<service-name>/webhook"],
    ["GET", "/oauth", "/github/oauth"],
  ])("returns 410 for removed path %s %s", async (method, path, newPath) => {
    const res = await fetch(`${baseUrl}${path}`, { method });
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({
      errcode: ErrCode.Unroutable,
      error: `This path has been removed, please use ${newPath}`,
    });
  });
});
