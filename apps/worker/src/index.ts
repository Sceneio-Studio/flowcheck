import { Worker, type Job } from "bullmq";
import { Redis } from "ioredis";
import { loadConfig } from "@flowcheck/config";
import { createDb } from "@flowcheck/database";
import { createQueue, QUEUE_NAME, type FlowCheckJob, type JobQueue } from "@flowcheck/queue";
import {
  handleCheckExecution,
  handleJourneyExecution,
  handleNotificationDelivery,
  handleScheduledRun,
  registerSchedules,
  type WorkerDeps,
} from "./handlers.js";
import { buildRecorderService } from "./recorder-service.js";

async function dispatch(deps: WorkerDeps, job: FlowCheckJob): Promise<void> {
  switch (job.kind) {
    case "check":
      if (job.executionId) await handleCheckExecution(deps, job.executionId);
      return;
    case "journey":
      if (job.executionId) await handleJourneyExecution(deps, job.executionId);
      return;
    case "notification":
      if (job.deliveryId) await handleNotificationDelivery(deps, job.deliveryId);
      return;
    case "scheduled":
      if (job.scheduleId) await handleScheduledRun(deps, job.scheduleId);
      return;
  }
}

async function main(): Promise<void> {
  const config = loadConfig();
  const { db, close } = createDb(config.DATABASE_URL);
  const queue: JobQueue = createQueue(config.REDIS_URL);
  const deps: WorkerDeps = { db, config, queue };
  const workers: Worker<FlowCheckJob>[] = [];
  let recorder: Awaited<ReturnType<typeof buildRecorderService>> | undefined;

  if (queue.mode === "memory") {
    queue.onJob((job) => dispatch(deps, job));
    console.log("[worker] using in-memory queue (REDIS_URL is empty)");
  } else {
    const kinds = ["check", "journey", "notification", "scheduled"] as const;
    for (const kind of kinds) {
      const connection = new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });
      const worker = new Worker<FlowCheckJob>(
        QUEUE_NAME,
        async (job: Job<FlowCheckJob>) => dispatch(deps, job.data),
        {
          connection,
          concurrency: kind === "journey" ? config.BROWSER_CONCURRENCY : config.WORKER_CONCURRENCY,
          // Retry policy is attached to each job in the queue adapter;
          // browser jobs are not retried blindly because they persist evidence.
        },
      );
      worker.on("failed", (job, error) =>
        console.error(`[worker:${kind}] job ${job?.id ?? "unknown"} failed`, error),
      );
      workers.push(worker);
    }
  }

  const registered = await registerSchedules(deps);
  console.log(`[worker] registered ${registered} enabled schedule(s)`);

  const workerToken = process.env.WORKER_INTERNAL_TOKEN;
  if (workerToken) {
    recorder = await buildRecorderService({
      token: workerToken,
      allowPrivate: config.ALLOW_PRIVATE_TARGETS,
      chromiumExecutablePath: config.CHROMIUM_EXECUTABLE_PATH || undefined,
    });
    const recorderHost = process.env.WORKER_INTERNAL_HOST ?? "127.0.0.1";
    await recorder.listen({ host: recorderHost, port: Number(process.env.WORKER_PORT ?? 3002) });
    console.log(`[worker] recorder service listening on ${recorderHost}:${process.env.WORKER_PORT ?? 3002}`);
  } else {
    console.warn("[worker] WORKER_INTERNAL_TOKEN is empty; recorder proxy is disabled");
  }

  const shutdown = async () => {
    await Promise.all(workers.map((worker) => worker.close()));
    await recorder?.close();
    await queue.close();
    await close();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown());
  process.on("SIGINT", () => void shutdown());
}

main().catch((error: unknown) => {
  console.error("[worker] fatal", error);
  process.exit(1);
});
