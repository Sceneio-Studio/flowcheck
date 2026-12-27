import http from "node:http";
import { buildApp, createAudit } from "../../apps/api/src/server.js";
import { createTestDatabase } from "../helpers/pglite.js";
import { loadConfig } from "@flowcheck/config";
import { createMemoryQueue } from "@flowcheck/queue";
import {
  handleCheckExecution,
  handleJourneyExecution,
  handleNotificationDelivery,
  handleScheduledRun,
} from "../../apps/worker/src/handlers.js";

const database = await createTestDatabase();
const fixture = http.createServer((request, response) => {
  if (request.url === "/broken") {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  if (request.url === "/next") {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<html><head><title>Next</title></head><body><h1>Next page</h1></body></html>");
    return;
  }
  response.writeHead(200, { "content-type": "text/html" });
  response.end(
    '<!doctype html><html><head><title>FlowCheck fixture</title><meta name="description" content="Controlled E2E fixture"><link rel="canonical" href="http://127.0.0.1:4010/"></head><body><h1>FlowCheck fixture</h1><a href="/next">Next page</a><a href="/broken">Broken page</a></body></html>',
  );
});
await new Promise<void>((resolve) => fixture.listen(4010, "127.0.0.1", resolve));
const config = loadConfig({
  ...process.env,
  NODE_ENV: "test",
  PORT: "3301",
  HOST: "127.0.0.1",
  DATABASE_URL: database.url,
  REDIS_URL: "",
  ALLOW_PRIVATE_TARGETS: "true",
  APP_URL: "http://127.0.0.1:5173",
  API_URL: "http://127.0.0.1:3301",
  SESSION_SECRET: "e2e-session-secret-with-enough-length",
  ENCRYPTION_KEY: "e2e-encryption-key-with-32-bytes",
  ARTIFACT_DIR: "/tmp/flowcheck-e2e-artifacts",
});
const queue = createMemoryQueue();
const deps = { db: database.db, config, queue };
queue.onJob(async (job) => {
  if (job.kind === "check" && job.executionId) await handleCheckExecution(deps, job.executionId);
  if (job.kind === "journey" && job.executionId) await handleJourneyExecution(deps, job.executionId);
  if (job.kind === "notification" && job.deliveryId) await handleNotificationDelivery(deps, job.deliveryId);
  if (job.kind === "scheduled" && job.scheduleId) await handleScheduledRun(deps, job.scheduleId);
});
const app = await buildApp({
  ...deps,
  audit: createAudit(database.db),
  workerInternalUrl: "",
  workerInternalToken: "",
});
await app.listen({ host: "127.0.0.1", port: 3301 });
console.log("E2E API and fixture ready");
const shutdown = async () => {
  await app.close();
  await queue.close();
  await new Promise<void>((resolve) => fixture.close(() => resolve()));
  await database.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
