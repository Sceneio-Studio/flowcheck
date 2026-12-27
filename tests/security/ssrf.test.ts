import http from "node:http";
import { describe, expect, it } from "vitest";
import { isNonPublicIp, startSsrfProxy, validateTarget } from "@flowcheck/check-engine";

function requestThroughProxy(proxyUrl: string, targetUrl: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const target = new URL(targetUrl);
    const request = http.request(
      {
        hostname: "127.0.0.1",
        port: Number(new URL(proxyUrl).port),
        method: "GET",
        path: targetUrl,
        headers: { host: target.host },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () =>
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }),
        );
      },
    );
    request.on("error", reject);
    request.end();
  });
}

describe("SSRF attack paths", () => {
  it.each([
    "http://localhost/",
    "http://127.0.0.1/",
    "http://10.0.0.1/",
    "http://172.31.255.255/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[fc00::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:7f00:1]/",
    "http://[::127.0.0.1]/",
    "http://[2002:7f00:1::]/",
    "http://[64:ff9b::7f00:1]/",
    "http://[fec0::1]/",
    "http://[3fff::1]/",
    "file:///etc/passwd",
    "gopher://example.com/",
  ])("blocks %s", async (target) => {
    await expect(validateTarget(target)).rejects.toMatchObject({ code: "SSRF_BLOCKED" });
  });

  it("does not treat URL parsing alone as sufficient protection", () => {
    expect(isNonPublicIp("169.254.169.254")).toBe(true);
    expect(isNonPublicIp("::ffff:127.0.0.1")).toBe(true);
    expect(isNonPublicIp("::ffff:8.8.8.8")).toBe(false);
    expect(isNonPublicIp("2001:4860:4860::8888")).toBe(false);
    expect(isNonPublicIp("2606:4700:4700::1111")).toBe(false);
  });

  it("blocks private targets at the proxy unless private test access is explicit", async () => {
    let originHits = 0;
    const origin = http.createServer((_request, response) => {
      originHits += 1;
      response.end("origin reached");
    });
    await new Promise<void>((resolve) => origin.listen(0, "127.0.0.1", resolve));
    const address = origin.address();
    if (!address || typeof address === "string") throw new Error("origin did not bind");
    const target = `http://127.0.0.1:${address.port}/`;
    const blockedProxy = await startSsrfProxy();
    const allowedProxy = await startSsrfProxy({ allowPrivate: true });
    try {
      const blocked = await requestThroughProxy(blockedProxy.url, target);
      expect(blocked.status).toBe(403);
      expect(originHits).toBe(0);
      const allowed = await requestThroughProxy(allowedProxy.url, target);
      expect(allowed.status).toBe(200);
      expect(allowed.body).toBe("origin reached");
      expect(originHits).toBe(1);
    } finally {
      await blockedProxy.close();
      await allowedProxy.close();
      await new Promise<void>((resolve) => origin.close(() => resolve()));
    }
  }, 30_000);
});
