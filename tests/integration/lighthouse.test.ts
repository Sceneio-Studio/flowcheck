import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import { runLighthouseCheck } from "@flowcheck/check-engine";

let server: http.Server;
let url: string;
beforeAll(async () => {
  server = http.createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html" });
    response.end(
      '<!doctype html><html><head><title>Lighthouse fixture</title><meta name="description" content="Controlled fixture"></head><body><h1>Lighthouse fixture</h1><p>Controlled local test page</p></body></html>',
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Lighthouse fixture did not listen");
  url = `http://127.0.0.1:${address.port}`;
}, 30_000);
afterAll(async () => {
  await new Promise<void>((resolve) => server?.close(() => resolve()));
}, 30_000);

describe("Lighthouse integration", () => {
  it("returns measured audit output from a controlled local page", async () => {
    const result = await runLighthouseCheck({
      url,
      allowPrivate: true,
      chromePath: process.env.CHROMIUM_EXECUTABLE_PATH,
      config: { formFactor: "desktop", onlyCategories: ["performance", "seo"], timeoutMs: 90_000 },
    });
    expect(result.status).toBe("passed");
    expect(result.details.scores).toBeTypeOf("object");
    expect(result.details.audits).toBeTypeOf("object");
    expect(result.details.note).toBeUndefined();
  }, 180_000);
});
