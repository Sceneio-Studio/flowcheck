import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const actionPath = path.resolve("integrations/github/run.mjs");
const apiKey = "fc_action_test_secret";
let server: http.Server;
let apiUrl: string;
let requests: { url: string; authorization: string | undefined; body: unknown }[] = [];

interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function runAction(env: Record<string, string | undefined>): Promise<ProcessResult> {
  const childEnv = { ...process.env };
  for (const key of Object.keys(childEnv)) {
    if (key.startsWith("FLOWCHECK_")) delete childEnv[key];
  }
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete childEnv[key];
    else childEnv[key] = value;
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [actionPath], {
      env: childEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

function actionEnv(): Record<string, string> {
  return {
    FLOWCHECK_API_URL: apiUrl,
    FLOWCHECK_API_KEY: apiKey,
    FLOWCHECK_ORG_ID: "org-1",
    FLOWCHECK_WEBSITE_ID: "site-1",
    FLOWCHECK_CHECK_TYPE: "http",
    FLOWCHECK_CONFIG: JSON.stringify({ timeoutMs: 5000 }),
  };
}

beforeAll(async () => {
  server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      requests.push({
        url: request.url ?? "",
        authorization: request.headers.authorization,
        body: body ? JSON.parse(body) : null,
      });
      response.setHeader("content-type", "application/json");
      if (request.url?.includes("/error/")) {
        response.writeHead(400);
        response.end(JSON.stringify({ error: { message: "Invalid check configuration" } }));
        return;
      }
      response.writeHead(200);
      response.end(JSON.stringify({ execution: { id: "exec-1", status: "queued" } }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Action fixture did not listen");
  apiUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server?.close(() => resolve()));
});

describe("GitHub composite action entrypoint", () => {
  it("submits the configured check without exposing the API key", async () => {
    requests = [];
    const result = await runAction(actionEnv());
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout).execution.id).toBe("exec-1");
    expect(result.stdout).not.toContain(apiKey);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      url: "/api/organizations/org-1/websites/site-1/checks/run",
      authorization: `Bearer ${apiKey}`,
      body: { type: "http", config: { timeoutMs: 5000 } },
    });
  });

  it("routes journey checks to the saved-journey endpoint", async () => {
    requests = [];
    const result = await runAction({
      ...actionEnv(),
      FLOWCHECK_CHECK_TYPE: "journey",
      FLOWCHECK_JOURNEY_ID: "journey-1",
    });
    expect(result.code).toBe(0);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      url: "/api/organizations/org-1/websites/site-1/journeys/journey-1/run",
      body: {},
    });
    const missing = await runAction({ ...actionEnv(), FLOWCHECK_CHECK_TYPE: "journey" });
    expect(missing.code).toBe(1);
    expect(missing.stderr).toContain("journey-id is required");
    expect(requests).toHaveLength(1);
  });

  it("rejects missing inputs and malformed JSON before making a request", async () => {
    requests = [];
    const missing = actionEnv() as Record<string, string | undefined>;
    delete missing.FLOWCHECK_API_URL;
    const missingResult = await runAction(missing);
    expect(missingResult.code).toBe(1);
    expect(missingResult.stderr).toContain("Missing required input: FLOWCHECK_API_URL");

    const malformedResult = await runAction({ ...actionEnv(), FLOWCHECK_CONFIG: "{" });
    expect(malformedResult.code).toBe(1);
    expect(malformedResult.stderr).toContain("FLOWCHECK_CONFIG must be valid JSON");
    expect(requests).toHaveLength(0);
  });

  it("surfaces API errors without printing the API key", async () => {
    const result = await runAction({ ...actionEnv(), FLOWCHECK_WEBSITE_ID: "error" });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("Invalid check configuration");
    expect(result.stderr).not.toContain(apiKey);
  });
});
