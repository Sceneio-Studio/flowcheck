import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp, createAudit } from "../../apps/api/src/server.js";
import { createMemoryQueue } from "@flowcheck/queue";
import { executionResults } from "@flowcheck/database";
import { loadConfig } from "@flowcheck/config";
import { createTestDatabase, type TestDatabase } from "../helpers/pglite.js";

let database: TestDatabase;
let app: FastifyInstance;
let cookie = "";
let csrf = "";

async function inject(method: string, url: string, body?: unknown, authenticated = true) {
  const headers: Record<string, string> = {};
  if (authenticated && cookie) headers.cookie = cookie;
  if (authenticated && csrf) headers["x-csrf-token"] = csrf;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await app.inject({ method: method as never, url, headers, payload: body as never });
  const setCookies = response.headers["set-cookie"];
  if (setCookies) {
    const values = Array.isArray(setCookies) ? setCookies : [setCookies];
    const session = values.find((value) => value.startsWith("flowcheck_session="));
    const csrfCookie = values.find((value) => value.startsWith("flowcheck_csrf="));
    if (session) cookie = session.split(";")[0] ?? cookie;
    if (csrfCookie) {
      const raw = (csrfCookie.split(";")[0] ?? "").split("=").slice(1).join("=");
      csrf = decodeURIComponent(raw);
    }
  }
  return response;
}

beforeAll(async () => {
  database = await createTestDatabase();
  const config = loadConfig({
    ...process.env,
    NODE_ENV: "test",
    DATABASE_URL: database.url,
    REDIS_URL: "",
    ALLOW_PRIVATE_TARGETS: "true",
    SESSION_SECRET: "test-session-secret-with-enough-length",
    ENCRYPTION_KEY: "test-encryption-key-with-32-bytes",
    APP_URL: "http://localhost:5173",
  });
  const queue = createMemoryQueue();
  queue.onJob(async () => undefined);
  app = await buildApp({
    db: database.db,
    config,
    queue,
    audit: createAudit(database.db),
    workerInternalUrl: "",
    workerInternalToken: "test",
  });
  await app.ready();
}, 60_000);

afterAll(async () => {
  await app?.close();
  await database?.close();
}, 60_000);

describe("authentication, organizations and tenant isolation", () => {
  it("registers a real user and creates a database-backed session", async () => {
    const response = await inject(
      "POST",
      "/api/auth/register",
      { email: "owner@example.com", password: "a-secure-password", name: "Owner" },
      false,
    );
    expect(response.statusCode).toBe(201);
    expect(response.json().user.email).toBe("owner@example.com");
    expect(cookie).toContain("flowcheck_session=");
    expect(csrf).toBeTruthy();
  });

  it("rejects invalid credentials without revealing which field failed", async () => {
    const response = await inject(
      "POST",
      "/api/auth/login",
      { email: "owner@example.com", password: "wrong-password" },
      false,
    );
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe("INVALID_CREDENTIALS");
  });

  it("requires CSRF for cookie-authenticated mutations", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/organizations",
      headers: { cookie, "content-type": "application/json" },
      payload: { name: "Acme", slug: "acme" },
    });
    expect(response.statusCode).toBe(403);
  });

  it("creates an organization and assigns the owner role", async () => {
    const response = await inject("POST", "/api/organizations", { name: "Acme", slug: "acme" });
    expect(response.statusCode).toBe(201);
    expect(response.json().role).toBe("owner");
  });

  it("persists websites and scopes them to the organization", async () => {
    const orgId = (await inject("GET", "/api/organizations")).json().organizations[0].id;
    const response = await inject("POST", `/api/organizations/${orgId}/websites`, {
      name: "Fixture",
      url: "http://127.0.0.1:4010",
      environment: "test",
    });
    expect(response.statusCode).toBe(201);
    const websiteId = response.json().website.id;
    const stored = await inject("GET", `/api/organizations/${orgId}/websites/${websiteId}`);
    expect(stored.statusCode).toBe(200);
    expect(stored.json().website.name).toBe("Fixture");
  });

  it("denies another organization's data to a different user", async () => {
    const other = await inject(
      "POST",
      "/api/auth/register",
      { email: "other@example.com", password: "another-secure-password" },
      false,
    );
    expect(other.statusCode).toBe(201);
    const otherCookie = cookie;
    const otherCsrf = csrf;
    // Restore the owner session through a fresh login for the owner request.
    const ownerLogin = await inject(
      "POST",
      "/api/auth/login",
      { email: "owner@example.com", password: "a-secure-password" },
      false,
    );
    expect(ownerLogin.statusCode).toBe(200);
    const ownerCookie = cookie;
    const ownerCsrf = csrf;
    const orgId = (await inject("GET", "/api/organizations")).json().organizations[0].id;
    const websites = await inject("GET", `/api/organizations/${orgId}/websites`);
    expect(websites.statusCode).toBe(200);
    // Use the other user's ambient cookie against the owner's org.
    const denied = await app.inject({
      method: "GET",
      url: `/api/organizations/${orgId}/websites`,
      headers: { cookie: otherCookie },
    });
    expect(denied.statusCode).toBe(403);
    // Restore owner values for subsequent tests.
    cookie = ownerCookie;
    csrf = ownerCsrf;
    void otherCsrf;
  });
});

describe("security regression coverage", () => {
  async function orgAndWebsite() {
    const organizations = await inject("GET", "/api/organizations");
    const orgId = organizations.json().organizations[0].id as string;
    const websites = await inject("GET", `/api/organizations/${orgId}/websites`);
    return { orgId, websiteId: websites.json().data[0].id as string };
  }

  it("returns a raw API key once without returning its stored hash", async () => {
    const { orgId } = await orgAndWebsite();
    const response = await inject("POST", `/api/organizations/${orgId}/api-keys`, {
      name: "integration-key",
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().key).toMatch(/^fc_/);
    expect(response.json().apiKey.keyHash).toBeUndefined();
    expect(response.json().apiKey).not.toHaveProperty("keyHash");
  });

  it("does not expose website verification token hashes", async () => {
    const { orgId, websiteId } = await orgAndWebsite();
    const verification = await inject("POST", `/api/organizations/${orgId}/websites/${websiteId}/verify`, {});
    expect(verification.statusCode).toBe(200);
    expect(verification.json().token).toBeTruthy();
    expect(verification.json().verification.tokenHash).toBeUndefined();
    const detail = await inject("GET", `/api/organizations/${orgId}/websites/${websiteId}`);
    expect(detail.json().website.verificationTokenHash).toBeUndefined();
    const list = await inject("GET", `/api/organizations/${orgId}/websites`);
    expect(list.json().data[0].verificationTokenHash).toBeUndefined();
  });

  it("requires CSRF before cancelling a queued execution", async () => {
    const { orgId, websiteId } = await orgAndWebsite();
    const created = await inject("POST", `/api/organizations/${orgId}/websites/${websiteId}/checks/run`, {
      type: "http",
      config: {},
    });
    expect(created.statusCode).toBe(202);
    const executionId = created.json().execution.id as string;
    const denied = await app.inject({
      method: "POST",
      url: `/api/executions/${executionId}/cancel`,
      headers: { cookie, "content-type": "application/json" },
      payload: {},
    });
    expect(denied.statusCode).toBe(403);
    const stillQueued = await inject("GET", `/api/executions/${executionId}`);
    expect(stillQueued.json().execution.status).toBe("queued");
    const cancelled = await inject("POST", `/api/executions/${executionId}/cancel`);
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().execution.status).toBe("cancelled");
  });

  it("rejects impossible generic journey checks with actionable guidance", async () => {
    const { orgId, websiteId } = await orgAndWebsite();
    const response = await inject("POST", `/api/organizations/${orgId}/websites/${websiteId}/checks/run`, {
      type: "journey",
      config: {},
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.message).toContain("journey run endpoint");
  });

  it("serves a sanitized public report without authentication", async () => {
    const { orgId, websiteId } = await orgAndWebsite();
    const created = await inject("POST", `/api/organizations/${orgId}/websites/${websiteId}/checks/run`, {
      type: "http",
      config: { privateSetting: "do-not-share" },
    });
    const executionId = created.json().execution.id as string;
    await database.db.insert(executionResults).values({
      executionId,
      checkName: "http",
      status: "passed",
      message: "HTTP 200",
      details: { password: "do-not-share", privateSetting: "do-not-share" },
    });
    const shared = await inject("POST", `/api/executions/${executionId}/share`, { expiresInDays: 1 });
    expect(shared.statusCode).toBe(201);
    expect(shared.json().shareLink.tokenHash).toBeUndefined();
    const token = shared.json().token as string;
    const publicResponse = await app.inject({ method: "GET", url: `/api/public/reports/${token}` });
    expect(publicResponse.statusCode).toBe(200);
    const body = publicResponse.json();
    expect(body.execution.orgId).toBeUndefined();
    expect(body.execution.config).toBeUndefined();
    expect(body.execution.triggeredByUserId).toBeUndefined();
    expect(body.results[0].details).toBeUndefined();
    expect(body.results[0].message).toBe("HTTP 200");
  });
});
