import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { buildApp, createAudit } from "../../apps/api/src/server.js";
import { createMemoryQueue } from "@flowcheck/queue";
import { loadConfig } from "@flowcheck/config";
import { executionResults, organizations, testExecutions, users, websites } from "@flowcheck/database";
import { createRealPostgresTestDatabase, type RealPostgresTestDatabase } from "../helpers/real-postgres.js";

const ownerEmail = "real-postgres-owner@example.com";
const describePostgres = process.env.FLOWCHECK_TEST_POSTGRES_ADMIN_URL ? describe : describe.skip;

let database: RealPostgresTestDatabase;
let app: FastifyInstance;
let owner: ReturnType<typeof makeClient>;
let other: ReturnType<typeof makeClient>;
let orgId: string;
let websiteId: string;
let executionId: string;

function makeClient() {
  let cookie = "";
  let csrf = "";
  return {
    async inject(method: string, url: string, body?: unknown, authenticated = true) {
      const headers: Record<string, string> = {};
      if (authenticated && cookie) headers.cookie = cookie;
      if (authenticated && csrf) headers["x-csrf-token"] = csrf;
      if (body !== undefined) headers["content-type"] = "application/json";
      const response = await app.inject({
        method: method as never,
        url,
        headers,
        payload: body as never,
      });
      const setCookies = response.headers["set-cookie"];
      if (setCookies) {
        const values = Array.isArray(setCookies) ? setCookies : [setCookies];
        for (const value of values) {
          if (value.startsWith("flowcheck_session=")) cookie = value.split(";")[0] ?? cookie;
          if (value.startsWith("flowcheck_csrf=")) {
            const raw = (value.split(";")[0] ?? "").split("=").slice(1).join("=");
            csrf = decodeURIComponent(raw);
          }
        }
      }
      return response;
    },
  };
}

beforeAll(async () => {
  if (!process.env.FLOWCHECK_TEST_POSTGRES_ADMIN_URL) return;
  database = await createRealPostgresTestDatabase();
  const config = loadConfig({
    ...process.env,
    NODE_ENV: "test",
    DATABASE_URL: database.url,
    REDIS_URL: "",
    ALLOW_PRIVATE_TARGETS: "true",
    SESSION_SECRET: "real-postgres-session-secret-with-length",
    ENCRYPTION_KEY: "real-postgres-encryption-key-with-length",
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
    workerInternalToken: "",
  });
  await app.ready();
  owner = makeClient();
  other = makeClient();
}, 60_000);

afterAll(async () => {
  await app?.close();
  await database?.close();
}, 60_000);

describePostgres("real PostgreSQL infrastructure", () => {
  it("migrates a fresh database reproducibly and registers/authenticates a user", async () => {
    const tables = await database.pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    expect(tables.rows.map((row) => row.tablename)).toEqual(
      expect.arrayContaining(["users", "organizations", "websites", "test_executions"]),
    );

    const registered = await owner.inject(
      "POST",
      "/api/auth/register",
      { email: ownerEmail, password: "a-secure-postgres-password", name: "Postgres Owner" },
      false,
    );
    expect(registered.statusCode).toBe(201);
    expect(registered.json().user.email).toBe(ownerEmail);
    const me = await owner.inject("GET", "/api/auth/me");
    expect(me.statusCode).toBe(200);
    expect(me.json().user.email).toBe(ownerEmail);
    const rejected = await owner.inject(
      "POST",
      "/api/auth/login",
      { email: ownerEmail, password: "wrong-password" },
      false,
    );
    expect(rejected.statusCode).toBe(401);
  });

  it("persists organizations, memberships, and websites", async () => {
    const organization = await owner.inject("POST", "/api/organizations", {
      name: "Real PostgreSQL Org",
      slug: `real-postgres-${Date.now()}`,
    });
    expect(organization.statusCode).toBe(201);
    orgId = organization.json().organization.id;
    const website = await owner.inject("POST", `/api/organizations/${orgId}/websites`, {
      name: "Real PostgreSQL Website",
      url: "http://127.0.0.1:4010",
      environment: "test",
    });
    expect(website.statusCode).toBe(201);
    websiteId = website.json().website.id;
    const stored = await database.db.select().from(websites).where(eq(websites.id, websiteId));
    expect(stored).toHaveLength(1);
    expect(stored[0]?.orgId).toBe(orgId);
    const orgs = await database.db.select().from(organizations).where(eq(organizations.id, orgId));
    expect(orgs).toHaveLength(1);
  });

  it("persists an execution and its result through the API", async () => {
    const run = await owner.inject("POST", `/api/organizations/${orgId}/websites/${websiteId}/checks/run`, {
      type: "http",
      config: { timeoutMs: 2000 },
    });
    expect(run.statusCode).toBe(202);
    executionId = run.json().execution.id;
    await database.db
      .update(testExecutions)
      .set({ status: "passed", finishedAt: new Date(), durationMs: 12 })
      .where(eq(testExecutions.id, executionId));
    await database.db.insert(executionResults).values({
      executionId,
      checkName: "http",
      status: "passed",
      message: "Persisted by the real PostgreSQL integration test",
      details: { infrastructure: "postgresql" },
      durationMs: 12,
    });
    const detail = await owner.inject("GET", `/api/executions/${executionId}`);
    expect(detail.statusCode).toBe(200);
    expect(detail.json().execution.id).toBe(executionId);
    expect(detail.json().results).toHaveLength(1);
  });

  it("enforces organization isolation between authenticated users", async () => {
    const registered = await other.inject(
      "POST",
      "/api/auth/register",
      { email: "real-postgres-other@example.com", password: "another-secure-password" },
      false,
    );
    expect(registered.statusCode).toBe(201);
    const otherOrg = await other.inject("POST", "/api/organizations", {
      name: "Other Real PostgreSQL Org",
      slug: `other-real-postgres-${Date.now()}`,
    });
    expect(otherOrg.statusCode).toBe(201);
    const deniedWebsites = await other.inject("GET", `/api/organizations/${orgId}/websites`);
    expect(deniedWebsites.statusCode).toBe(403);
    const deniedExecution = await other.inject("GET", `/api/executions/${executionId}`);
    expect(deniedExecution.statusCode).toBe(403);
    const ownerWebsites = await owner.inject("GET", `/api/organizations/${orgId}/websites`);
    expect(ownerWebsites.statusCode).toBe(200);
  });

  it("enforces unique constraints and foreign-key relationships", async () => {
    await expect(
      database.db.insert(users).values({ email: ownerEmail, passwordHash: "duplicate" }),
    ).rejects.toThrow();
    await expect(
      database.db.insert(websites).values({
        orgId: crypto.randomUUID(),
        name: "Invalid organization",
        url: "https://example.com",
      }),
    ).rejects.toThrow();
    const foreignKeys = await database.pool.query(
      "SELECT conname FROM pg_constraint WHERE contype = 'f' AND conrelid = 'test_executions'::regclass",
    );
    expect(foreignKeys.rows.length).toBeGreaterThan(0);
  });
});
