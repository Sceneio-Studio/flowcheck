import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { RecorderSession, runJourney } from "@flowcheck/browser-engine";
import { buildRecorderService } from "../../apps/worker/src/recorder-service.js";

let server: http.Server;
let baseUrl: string;
let artifactDir: string;
let formSubmissions = 0;

beforeAll(async () => {
  artifactDir = await fs.mkdtemp(path.join(os.tmpdir(), "flowcheck-browser-"));
  server = http.createServer((request, response) => {
    if (request.url === "/recorder") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(
        '<html><body><button style="position:absolute;left:20px;top:20px;width:200px;height:50px" onclick="document.body.dataset.clicked=\'yes\'">Record me</button></body></html>',
      );
      return;
    }
    if (request.url === "/next") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(
        '<html><head><title>Next</title></head><body><h1>Next page</h1><a href="/">Home</a></body></html>',
      );
      return;
    }
    if (request.url === "/submit" && request.method === "POST") {
      formSubmissions++;
      response.writeHead(200);
      response.end("submitted");
      return;
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end(
      '<html><head><title>Fixture</title></head><body><h1>Fixture heading</h1><a href="/next">Next page</a><form action="/submit" method="post"><label for="email">Email</label><input id="email" name="email"><button type="submit">Send</button></form></body></html>',
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("browser fixture did not listen");
  baseUrl = `http://127.0.0.1:${address.port}`;
}, 30_000);

afterAll(async () => {
  await new Promise<void>((resolve) => server?.close(() => resolve()));
  await fs.rm(artifactDir, { recursive: true, force: true });
}, 30_000);

describe("real Playwright journey execution", () => {
  it("navigates, clicks, asserts, and captures a screenshot and trace", async () => {
    const result = await runJourney({
      baseUrl,
      artifactDir,
      executionId: "browser-pass",
      allowPrivate: true,
      definition: {
        version: 1,
        steps: [
          { action: "goto", url: baseUrl },
          {
            action: "assertText",
            locator: { strategy: "role", role: "heading", name: "Fixture heading" },
            contains: "Fixture",
          },
          { action: "click", locator: { strategy: "role", role: "link", name: "Next page" } },
          { action: "assertUrl", contains: "/next" },
          {
            action: "assertText",
            locator: { strategy: "role", role: "heading", name: "Next page" },
            contains: "Next",
          },
          { action: "screenshot", name: "next-page" },
        ],
      },
    });
    expect(result.status).toBe("passed");
    expect(result.stepResults).toHaveLength(6);
    expect(result.screenshots.length).toBeGreaterThan(0);
    expect(result.tracePath).toBeTruthy();
    await fs.access(result.screenshots[0]!.path);
    await fs.access(result.tracePath!);
  }, 120_000);

  it("captures failure evidence for a missing element", async () => {
    const result = await runJourney({
      baseUrl,
      artifactDir,
      executionId: "browser-failure",
      allowPrivate: true,
      definition: {
        version: 1,
        steps: [
          { action: "goto", url: baseUrl },
          { action: "assertVisible", locator: { strategy: "role", role: "button", name: "Does not exist" } },
        ],
      },
    });
    expect(result.status).toBe("failed");
    expect(result.errorMessage).toBeTruthy();
    expect(result.screenshots.some((shot) => shot.stepName.includes("failure"))).toBe(true);
    expect(result.tracePath).toBeTruthy();
  }, 120_000);

  it("blocks form interaction unless explicitly approved", async () => {
    const result = await runJourney({
      baseUrl,
      artifactDir,
      executionId: "browser-form-safety",
      allowPrivate: true,
      definition: {
        version: 1,
        steps: [
          { action: "goto", url: baseUrl },
          {
            action: "fill",
            locator: { strategy: "label", text: "Email" },
            value: "not-a-real-person@example.com",
          },
        ],
      },
    });
    expect(result.status).toBe("failed");
    expect(result.errorMessage).toContain("Form interaction blocked");
    expect(formSubmissions).toBe(0);
  }, 120_000);

  it("records real screenshot clicks as accessible journey steps", async () => {
    const session = new RecorderSession("recorder-test");
    try {
      const initial = await session.start(
        `${baseUrl}/recorder`,
        true,
        false,
        process.env.CHROMIUM_EXECUTABLE_PATH,
      );
      expect(initial.screenshotBase64.length).toBeGreaterThan(100);
      const recorded = await session.clickAt(30, 30);
      expect(recorded.steps.some((step) => step.action === "click")).toBe(true);
      expect(session.definition().version).toBe(1);
      expect(session.definition().steps.at(-1)).toMatchObject({
        action: "click",
        locator: { strategy: "role", role: "button" },
      });
    } finally {
      await session.stop();
    }
  }, 120_000);

  it("binds recorder commands to the creating organization and website", async () => {
    const service = await buildRecorderService({
      token: "test-worker-token",
      allowPrivate: true,
      chromiumExecutablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
    });
    try {
      const created = await service.inject({
        method: "POST",
        url: "/recorder/sessions",
        headers: { "x-worker-token": "test-worker-token", "content-type": "application/json" },
        payload: { url: `${baseUrl}/recorder`, orgId: "org-a", websiteId: "site-a" },
      });
      expect(created.statusCode).toBe(201);
      const sessionId = created.json().state.sessionId as string;
      const wrongOrg = await service.inject({
        method: "GET",
        url: `/recorder/sessions/${sessionId}`,
        headers: {
          "x-worker-token": "test-worker-token",
          "x-flowcheck-org-id": "org-b",
          "x-flowcheck-website-id": "site-a",
        },
      });
      expect(wrongOrg.statusCode).toBe(404);
      const wrongWebsite = await service.inject({
        method: "GET",
        url: `/recorder/sessions/${sessionId}`,
        headers: {
          "x-worker-token": "test-worker-token",
          "x-flowcheck-org-id": "org-a",
          "x-flowcheck-website-id": "site-b",
        },
      });
      expect(wrongWebsite.statusCode).toBe(404);
      const allowed = await service.inject({
        method: "GET",
        url: `/recorder/sessions/${sessionId}`,
        headers: {
          "x-worker-token": "test-worker-token",
          "x-flowcheck-org-id": "org-a",
          "x-flowcheck-website-id": "site-a",
        },
      });
      expect(allowed.statusCode).toBe(200);
      expect(allowed.json().state.sessionId).toBe(sessionId);
    } finally {
      await service.close();
    }
  }, 120_000);
});
