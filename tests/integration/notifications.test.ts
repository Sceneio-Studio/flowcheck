import http from "node:http";
import { describe, expect, it, vi } from "vitest";
import { sendWebhook, type NotificationPayload } from "@flowcheck/notifications";

const payload: NotificationPayload = {
  event: "failure",
  websiteName: "Fixture",
  websiteUrl: "https://example.com",
  executionId: "exec-1",
  status: "failed",
  message: "boom",
  occurredAt: new Date().toISOString(),
};

async function listen(server: http.Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("test server did not bind");
  return address.port;
}

async function close(server: http.Server): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

describe("notification dispatch", () => {
  it("signs webhook bodies and records HTTP outcomes", async () => {
    const fetchImpl = vi.fn(async () => new Response("ok", { status: 200 }));
    const result = await sendWebhook(
      { url: "https://hooks.example.com/flowcheck", secret: "test-secret" },
      payload,
      fetchImpl as never,
    );
    expect(result.ok).toBe(true);
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).toMatchObject({
      "X-FlowCheck-Signature": expect.stringMatching(/^sha256=[a-f0-9]{64}$/),
    });
  });

  it("uses the safe transport by default and blocks loopback without opt-in", async () => {
    let hits = 0;
    let signature = "";
    const server = http.createServer((request, response) => {
      hits += 1;
      signature = String(request.headers["x-flowcheck-signature"] ?? "");
      response.end("ok");
    });
    const port = await listen(server);
    const url = `http://127.0.0.1:${port}/webhook`;
    try {
      const blocked = await sendWebhook({ url, secret: "test-secret" }, payload);
      expect(blocked.ok).toBe(false);
      expect(hits).toBe(0);
      const allowed = await sendWebhook({ url, secret: "test-secret" }, payload, undefined, {
        allowPrivate: true,
      });
      expect(allowed.ok).toBe(true);
      expect(hits).toBe(1);
      expect(signature).toMatch(/^sha256=[a-f0-9]{64}$/);
    } finally {
      await close(server);
    }
  });

  it("does not follow webhook redirects or replay the signed payload", async () => {
    let redirectedHits = 0;
    const destination = http.createServer((_request, response) => {
      redirectedHits += 1;
      response.end("should not be reached");
    });
    const destinationPort = await listen(destination);
    const redirector = http.createServer((_request, response) => {
      response.writeHead(302, { location: `http://127.0.0.1:${destinationPort}/capture` });
      response.end();
    });
    const redirectorPort = await listen(redirector);
    try {
      const result = await sendWebhook(
        { url: `http://127.0.0.1:${redirectorPort}/start`, secret: "test-secret" },
        payload,
        undefined,
        { allowPrivate: true },
      );
      expect(result.ok).toBe(false);
      expect(result.responseCode).toBe(302);
      expect(redirectedHits).toBe(0);
    } finally {
      await close(redirector);
      await close(destination);
    }
  });

  it("returns an honest error for unavailable SMTP", async () => {
    const { sendEmail } = await import("@flowcheck/notifications");
    const result = await sendEmail({ to: "person@example.com" }, payload, {
      host: "",
      port: 587,
      user: "",
      pass: "",
      from: "flowcheck@example.com",
    });
    expect(result.ok).toBe(false);
    expect(result.errorMessage).toContain("SMTP is not configured");
  });
});
