import { loadConfig, redacted } from "@flowcheck/config";
import { createDb } from "@flowcheck/database";
import { createQueue } from "@flowcheck/queue";
import { buildApp, createAudit } from "./server.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const { db, close } = createDb(config.DATABASE_URL);
  const queue = createQueue(config.REDIS_URL);
  const app = await buildApp({
    db,
    config,
    queue,
    audit: createAudit(db),
    workerInternalUrl: process.env.WORKER_INTERNAL_URL ?? "",
    workerInternalToken: process.env.WORKER_INTERNAL_TOKEN ?? "",
  });
  app.log.info({ config: redacted(config) }, "starting FlowCheck API");
  const shutdown = async () => {
    await app.close();
    await queue.close();
    await close();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown());
  process.on("SIGINT", () => void shutdown());
  await app.listen({ host: config.HOST, port: config.PORT });
}

main().catch((error: unknown) => {
  console.error("[api] fatal", error);
  process.exit(1);
});
