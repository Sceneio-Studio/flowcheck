import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import { createTestDatabase, type TestDatabase } from "../helpers/pglite.js";
import { loadConfig } from "@flowcheck/config";
import { createMemoryQueue } from "@flowcheck/queue";
import { handleCheckExecution, type WorkerDeps } from "../../apps/worker/src/handlers.js";
import { organizations, organizationMembers, testExecutions, users, websites } from "@flowcheck/database";
import { hashPassword } from "../../apps/api/src/auth.js";
import { eq } from "drizzle-orm";

let database: TestDatabase;
let server: http.Server;
let deps: WorkerDeps;
let websiteId: string;
let executionId: string;

beforeAll(async () => {
  database = await createTestDatabase();
  server = http.createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<html><head><title>Fixture</title></head><body><h1>Fixture</h1></body></html>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("fixture did not listen");
  const config = loadConfig({
    ...process.env,
    NODE_ENV: "test",
    DATABASE_URL: database.url,
    REDIS_URL: "",
    ALLOW_PRIVATE_TARGETS: "true",
    ENCRYPTION_KEY: "test-encryption-key-with-32-bytes",
  });
  const queue = createMemoryQueue();
  queue.onJob(async () => undefined);
  deps = { db: database.db, config, queue };
  const [user] = await database.db
    .insert(users)
    .values({ email: "worker@example.com", passwordHash: hashPassword("worker-password") })
    .returning();
  const [org] = await database.db
    .insert(organizations)
    .values({ name: "Worker Org", slug: "worker-org" })
    .returning();
  if (!user || !org) throw new Error("fixture identity creation failed");
  await database.db.insert(organizationMembers).values({ orgId: org.id, userId: user.id, role: "owner" });
  const [website] = await database.db
    .insert(websites)
    .values({ orgId: org.id, name: "Fixture", url: `http://127.0.0.1:${address.port}` })
    .returning();
  if (!website) throw new Error("fixture website creation failed");
  websiteId = website.id;
  const [execution] = await database.db
    .insert(testExecutions)
    .values({ orgId: org.id, websiteId: website.id, type: "http" })
    .returning();
  if (!execution) throw new Error("fixture execution creation failed");
  executionId = execution.id;
}, 60_000);

afterAll(async () => {
  await new Promise<void>((resolve) => server?.close(() => resolve()));
  await database?.close();
}, 60_000);

describe("worker check lifecycle", () => {
  it("runs a real HTTP request and persists the measured result", async () => {
    await handleCheckExecution(deps, executionId);
    const rows = await database.db.select().from(testExecutions).where(eq(testExecutions.id, executionId));
    expect(rows[0]?.status).toBe("passed");
    expect(rows[0]?.durationMs).toBeTypeOf("number");
    const website = await database.db.select().from(websites).where(eq(websites.id, websiteId));
    expect(website[0]?.status).toBe("healthy");
  });
});
