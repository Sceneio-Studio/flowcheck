import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cliPath = path.resolve("apps/cli/dist/index.js");
const apiKey = "fc_cli_test_secret";
let server: http.Server;
let apiUrl: string;
let home: string;
let requests: { method: string; url: string; authorization: string | undefined }[] = [];

interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function runCli(args: string[], env: Record<string, string> = {}): Promise<ProcessResult> {
  const childEnv = { ...process.env, HOME: home, ...env };
  delete childEnv.FLOWCHECK_API_KEY;
  delete childEnv.FLOWCHECK_API_URL;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, ...args], {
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

beforeAll(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), "flowcheck-cli-test-"));
  requests = [];
  server = http.createServer((request, response) => {
    requests.push({
      method: request.method ?? "",
      url: request.url ?? "",
      authorization: request.headers.authorization,
    });
    response.setHeader("content-type", "application/json");
    const url = request.url ?? "";
    const method = request.method ?? "";
    if (method === "GET" && url.startsWith("/api/organizations/org-1/websites?")) {
      response.end(JSON.stringify({ data: [{ id: "site-1", name: "CLI Site" }] }));
      return;
    }
    if (method === "POST" && url === "/api/organizations/org-1/websites") {
      response.writeHead(201);
      response.end(JSON.stringify({ data: { id: "site-1", name: "CLI Site" } }));
      return;
    }
    if (method === "POST" && url === "/api/organizations/org-1/websites/site-1/checks/run") {
      response.end(JSON.stringify({ execution: { id: "exec-1", status: "queued" } }));
      return;
    }
    if (method === "GET" && url.startsWith("/api/organizations/org-1/executions?")) {
      response.end(JSON.stringify({ data: [{ id: "exec-1", status: "passed" }] }));
      return;
    }
    if (method === "GET" && url === "/api/executions/exec-1") {
      response.end(JSON.stringify({ execution: { id: "exec-1", status: "passed" }, results: [] }));
      return;
    }
    if (method === "POST" && url === "/api/organizations/org-1/websites/site-1/journeys/journey-1/run") {
      response.end(JSON.stringify({ execution: { id: "exec-2", type: "journey", status: "queued" } }));
      return;
    }
    response.writeHead(404);
    response.end(JSON.stringify({ error: { message: `Unexpected ${method} ${url}` } }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("CLI fixture did not listen");
  apiUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server?.close(() => resolve()));
  await fs.rm(home, { recursive: true, force: true });
});

describe("FlowCheck CLI", () => {
  it("requires authentication and reports non-secret configuration", async () => {
    const unauthenticated = await runCli(["executions", "get", "--execution", "exec-1"]);
    expect(unauthenticated.code).toBe(1);
    expect(unauthenticated.stderr).toContain("Not authenticated");

    const login = await runCli(["login", "--url", apiUrl, "--api-key", apiKey, "--org", "org-1"]);
    expect(login.code).toBe(0);
    const saved = JSON.parse(await fs.readFile(path.join(home, ".config/flowcheck/config.json"), "utf8"));
    expect(saved).toMatchObject({ url: apiUrl, apiKey, orgId: "org-1" });

    const config = await runCli(["config"]);
    expect(config.code).toBe(0);
    expect(JSON.parse(config.stdout)).toMatchObject({
      url: apiUrl,
      orgId: "org-1",
      apiKeyConfigured: true,
    });
    expect(config.stdout).not.toContain(apiKey);
  });

  it("uses the saved configuration for website, check, execution, and journey commands", async () => {
    requests = [];
    const login = await runCli(["login", "--url", apiUrl, "--api-key", apiKey, "--org", "org-1"]);
    expect(login.code).toBe(0);

    const commands = [
      ["websites", "list"],
      ["websites", "add", "--name", "CLI Site", "--url", "https://example.com", "--environment", "test"],
      ["run", "--website", "site-1", "--type", "http", "--config", '{"timeoutMs":5000}'],
      ["executions", "list"],
      ["executions", "get", "--execution", "exec-1"],
      ["journeys", "run", "--website", "site-1", "--journey", "journey-1"],
      ["run", "--website", "site-1", "--type", "journey", "--journey", "journey-1"],
    ];
    for (const args of commands) {
      const result = await runCli(args);
      expect(result.code, `${args.join(" ")}: ${result.stderr}`).toBe(0);
      expect(() => JSON.parse(result.stdout)).not.toThrow();
      expect(result.stdout).not.toContain(apiKey);
    }
    expect(requests).toHaveLength(commands.length);
    expect(requests.every((request) => request.authorization === `Bearer ${apiKey}`)).toBe(true);
    expect(requests.map((request) => request.url)).toEqual([
      "/api/organizations/org-1/websites?pageSize=100",
      "/api/organizations/org-1/websites",
      "/api/organizations/org-1/websites/site-1/checks/run",
      "/api/organizations/org-1/executions?pageSize=100",
      "/api/executions/exec-1",
      "/api/organizations/org-1/websites/site-1/journeys/journey-1/run",
      "/api/organizations/org-1/websites/site-1/journeys/journey-1/run",
    ]);
  });
});
