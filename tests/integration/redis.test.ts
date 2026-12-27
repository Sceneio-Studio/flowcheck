import { spawn, type ChildProcess } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { eq } from "drizzle-orm";
import { createBullMqQueue, QUEUE_NAME, type JobQueue } from "@flowcheck/queue";
import { loadConfig } from "@flowcheck/config";
import {
  executionResults,
  organizations,
  organizationMembers,
  schedules,
  testExecutions,
  users,
  websites,
} from "@flowcheck/database";
import { createRealPostgresTestDatabase, type RealPostgresTestDatabase } from "../helpers/real-postgres.js";
import { registerSchedules, type WorkerDeps } from "../../apps/worker/src/handlers.js";

const postgresConfigured = Boolean(process.env.FLOWCHECK_TEST_POSTGRES_ADMIN_URL);
const redisConfigured = Boolean(process.env.FLOWCHECK_TEST_REDIS_URL);
const describeRedis = postgresConfigured && redisConfigured ? describe : describe.skip;

let database: RealPostgresTestDatabase;
let fixture: http.Server;
let fixtureUrl: string;
let config: ReturnType<typeof loadConfig>;
let queue: JobQueue;
let inspectionConnection: Redis;
let inspectionQueue: Queue;
let orgId: string;
let websiteId: string;
let workerProcess: ChildProcess | undefined;
let workerOutput = "";
let workerExited = false;
let scheduleId: string | undefined;

async function waitFor<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  timeoutMs = 20_000,
): Promise<T> {
  const started = Date.now();
  let latest: T | undefined;
  while (Date.now() - started < timeoutMs) {
    latest = await read();
    if (done(latest)) return latest;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for condition; last value: ${JSON.stringify(latest)}`);
}

async function startWorker(): Promise<void> {
  // tsx is a devDependency of the worker workspace, not the repository root.
  const tsx = path.resolve("apps/worker/node_modules/.bin/tsx");
  const workerEntry = path.resolve("apps/worker/src/index.ts");
  const child = spawn(tsx, [workerEntry], {
    env: {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: database.url,
      REDIS_URL: process.env.FLOWCHECK_TEST_REDIS_URL,
      ALLOW_PRIVATE_TARGETS: "true",
      WORKER_INTERNAL_TOKEN: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  workerProcess = child;
  workerOutput = "";
  workerExited = false;
  child.stdout.on("data", (chunk) => (workerOutput += chunk));
  child.stderr.on("data", (chunk) => (workerOutput += chunk));
  child.on("exit", () => {
    workerExited = true;
  });
  await waitFor(
    async () => ({ output: workerOutput, exited: workerExited }),
    (state) => state.output.includes("[worker] registered") || state.exited,
    15_000,
  );
  if (workerExited) throw new Error(`Worker exited during startup:\n${workerOutput}`);
}

async function stopWorker(): Promise<void> {
  const child = workerProcess;
  if (!child) return;
  workerProcess = undefined;
  if (workerExited) return;
  let exited = false;
  const exit = new Promise<void>((resolve) => {
    child.once("exit", () => {
      exited = true;
      resolve();
    });
  });
  child.kill("SIGTERM");
  await Promise.race([exit, new Promise((resolve) => setTimeout(resolve, 10_000))]);
  if (!exited) {
    child.kill("SIGKILL");
    await exit;
  }
}

async function createExecution(): Promise<string> {
  const [execution] = await database.db
    .insert(testExecutions)
    .values({ orgId, websiteId, type: "http", config: { timeoutMs: 2000 } })
    .returning();
  if (!execution) throw new Error("Could not create test execution");
  return execution.id;
}

async function executionStatus(executionId: string): Promise<string | undefined> {
  const rows = await database.db
    .select({ status: testExecutions.status })
    .from(testExecutions)
    .where(eq(testExecutions.id, executionId));
  return rows[0]?.status;
}

beforeAll(async () => {
  if (!postgresConfigured || !redisConfigured) return;
  database = await createRealPostgresTestDatabase();
  fixture = http.createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<html><body><h1>Real Redis fixture</h1></body></html>");
  });
  await new Promise<void>((resolve) => fixture.listen(0, "127.0.0.1", resolve));
  const address = fixture.address();
  if (!address || typeof address === "string") throw new Error("Redis fixture did not listen");
  fixtureUrl = `http://127.0.0.1:${address.port}`;
  config = loadConfig({
    ...process.env,
    NODE_ENV: "test",
    DATABASE_URL: database.url,
    REDIS_URL: process.env.FLOWCHECK_TEST_REDIS_URL,
    ALLOW_PRIVATE_TARGETS: "true",
    ENCRYPTION_KEY: "real-redis-encryption-key-with-length",
  });
  queue = createBullMqQueue(process.env.FLOWCHECK_TEST_REDIS_URL!);
  inspectionConnection = new Redis(process.env.FLOWCHECK_TEST_REDIS_URL!, {
    maxRetriesPerRequest: null,
  });
  inspectionQueue = new Queue(QUEUE_NAME, { connection: inspectionConnection });
  // The test Redis URL must identify a dedicated disposable Redis instance.
  await inspectionQueue.obliterate({ force: true });

  const [user] = await database.db
    .insert(users)
    .values({ email: "real-redis@example.com", passwordHash: "not-used-by-worker" })
    .returning();
  const [organization] = await database.db
    .insert(organizations)
    .values({ name: "Real Redis Org", slug: `real-redis-${Date.now()}` })
    .returning();
  if (!user || !organization) throw new Error("Could not create Redis fixture identity");
  orgId = organization.id;
  await database.db.insert(organizationMembers).values({
    orgId,
    userId: user.id,
    role: "owner",
  });
  const [website] = await database.db
    .insert(websites)
    .values({ orgId, name: "Real Redis Website", url: fixtureUrl, environment: "test" })
    .returning();
  if (!website) throw new Error("Could not create Redis fixture website");
  websiteId = website.id;
  await startWorker();
}, 60_000);

afterAll(async () => {
  await stopWorker();
  if (scheduleId && queue) await queue.removeRepeatable(scheduleId).catch(() => undefined);
  if (inspectionQueue) await inspectionQueue.obliterate({ force: true }).catch(() => undefined);
  await queue?.close();
  await inspectionQueue?.close();
  inspectionConnection?.disconnect();
  if (fixture) await new Promise<void>((resolve) => fixture.close(() => resolve()));
  await database?.close();
}, 60_000);

describeRedis("real Redis and BullMQ infrastructure", () => {
  it("executes a real background HTTP check and persists its result", async () => {
    const executionId = await createExecution();
    await queue.enqueue({ kind: "check", executionId });
    const status = await waitFor(
      () => executionStatus(executionId),
      (value) => value === "passed" || value === "failed" || value === "error",
    );
    expect(status, workerOutput).toBe("passed");
    const results = await database.db
      .select()
      .from(executionResults)
      .where(eq(executionResults.executionId, executionId));
    expect(results).toHaveLength(1);
    expect(results[0]?.status).toBe("passed");
    const completed = await inspectionQueue.getJobs(["completed"]);
    expect(completed.some((job) => (job.data as { executionId?: string }).executionId === executionId)).toBe(
      true,
    );
  });

  it("retries transient jobs and records permanent failures", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const queueConnection = new Redis(process.env.FLOWCHECK_TEST_REDIS_URL!, {
      maxRetriesPerRequest: null,
    });
    const workerConnection = new Redis(process.env.FLOWCHECK_TEST_REDIS_URL!, {
      maxRetriesPerRequest: null,
    });
    const retryQueue = new Queue(`flowcheck-retry-${suffix}`, { connection: queueConnection });
    let retryRuns = 0;
    const retryWorker = new Worker(
      `flowcheck-retry-${suffix}`,
      async (job) => {
        if (job.data.mode === "retry" && ++retryRuns === 1) {
          throw new Error("transient test failure");
        }
        if (job.data.mode === "fail") throw new Error("permanent test failure");
        return "ok";
      },
      { connection: workerConnection },
    );
    try {
      const retryJob = await retryQueue.add(
        "retry-test",
        { mode: "retry" },
        { attempts: 2, backoff: { type: "fixed", delay: 100 } },
      );
      const failedJob = await retryQueue.add("failure-test", { mode: "fail" }, { attempts: 1 });
      await waitFor(
        async () => (await retryQueue.getJob(retryJob.id))?.attemptsMade ?? 0,
        (attempts) => attempts === 2,
        10_000,
      );
      const completedRetry = await retryQueue.getJob(retryJob.id);
      expect(await completedRetry?.getState()).toBe("completed");
      await waitFor(
        async () => (await retryQueue.getJob(failedJob.id))?.failedReason ?? "",
        (reason) => reason.includes("permanent test failure"),
        10_000,
      );
      const failed = await retryQueue.getJob(failedJob.id);
      expect(await failed?.getState()).toBe("failed");
      expect(failed?.failedReason).toContain("permanent test failure");
    } finally {
      await retryWorker.close();
      await retryQueue.close();
      queueConnection.disconnect();
      workerConnection.disconnect();
    }
  });

  it("recovers a pending job after the worker restarts", async () => {
    await stopWorker();
    const executionId = await createExecution();
    await queue.enqueue({ kind: "check", executionId });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await executionStatus(executionId)).toBe("queued");
    await startWorker();
    const status = await waitFor(
      () => executionStatus(executionId),
      (value) => value === "passed" || value === "failed" || value === "error",
    );
    expect(status, workerOutput).toBe("passed");
  });

  it("keeps one scheduler after repeated worker schedule registration", async () => {
    await stopWorker();
    const [schedule] = await database.db
      .insert(schedules)
      .values({
        orgId,
        websiteId,
        name: "Real Redis schedule",
        cron: "0 0 1 1 *",
        timezone: "UTC",
        type: "http",
        enabled: true,
      })
      .returning();
    if (!schedule) throw new Error("Could not create schedule");
    scheduleId = schedule.id;
    const deps: WorkerDeps = { db: database.db, config, queue };
    await registerSchedules(deps);
    await registerSchedules(deps);
    const schedulers = await inspectionQueue.getJobSchedulers();
    const matching = schedulers.filter(
      (scheduler) =>
        scheduler.id === `schedule-${schedule.id}` || scheduler.key === `schedule-${schedule.id}`,
    );
    expect(matching).toHaveLength(1);
  });
});
