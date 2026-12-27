import { Queue, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";

export type JobKind = "check" | "journey" | "notification" | "scheduled";

export interface FlowCheckJob {
  kind: JobKind;
  executionId?: string;
  deliveryId?: string;
  scheduleId?: string;
  orgId?: string;
  websiteId?: string;
}

export interface RepeatableSchedule {
  scheduleId: string;
  cron: string;
  timezone: string;
  payload: FlowCheckJob;
}

export type JobHandler = (job: FlowCheckJob) => Promise<void>;

/**
 * Queue abstraction. Production uses BullMQ + Redis (persistent, recoverable
 * across restarts). Tests and local development without Redis use the
 * in-memory adapter, which executes jobs through the same handler contract.
 */
export interface JobQueue {
  readonly mode: "bullmq" | "memory";
  enqueue(job: FlowCheckJob, options?: JobsOptions): Promise<void>;
  upsertRepeatable(schedule: RepeatableSchedule): Promise<void>;
  removeRepeatable(scheduleId: string): Promise<void>;
  onJob(handler: JobHandler): void;
  close(): Promise<void>;
}

export const QUEUE_NAME = "flowcheck-jobs";

export function createBullMqQueue(redisUrl: string): JobQueue {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue<FlowCheckJob>(QUEUE_NAME, { connection });
  let handler: JobHandler | undefined;
  return {
    mode: "bullmq",
    async enqueue(job, options) {
      const retry =
        job.kind === "journey"
          ? { attempts: 1 }
          : { attempts: 2, backoff: { type: "exponential" as const, delay: 2000 } };
      await queue.add(job.kind, job, { ...retry, ...options });
    },
    async upsertRepeatable(schedule) {
      // BullMQ v6 persists job schedulers in Redis. Upserting makes worker
      // restarts idempotent and survives process restarts.
      await queue.upsertJobScheduler(
        `schedule-${schedule.scheduleId}`,
        { pattern: schedule.cron, tz: schedule.timezone },
        { name: "scheduled", data: schedule.payload },
      );
    },
    async removeRepeatable(scheduleId) {
      await queue.removeJobScheduler(`schedule-${scheduleId}`);
    },
    onJob(h) {
      handler = h;
      void handler;
    },
    async close() {
      await queue.close();
      connection.disconnect();
    },
  };
}

export function createMemoryQueue(): JobQueue {
  let handler: JobHandler | undefined;
  const repeatables = new Map<string, RepeatableSchedule>();
  return {
    mode: "memory",
    async enqueue(job) {
      if (!handler) throw new Error("No job handler registered (memory queue)");
      // Execute asynchronously to mimic queue semantics.
      setImmediate(() => {
        handler?.(job).catch((error: unknown) => {
          console.error("[queue:memory] job failed", error);
        });
      });
    },
    async upsertRepeatable(schedule) {
      repeatables.set(schedule.scheduleId, schedule);
    },
    async removeRepeatable(scheduleId) {
      repeatables.delete(scheduleId);
    },
    onJob(h) {
      handler = h;
    },
    async close() {
      repeatables.clear();
    },
  };
}

/** Pick BullMQ when REDIS_URL is set, otherwise the in-memory adapter. */
export function createQueue(redisUrl: string | undefined): JobQueue {
  if (redisUrl && redisUrl.trim() !== "") return createBullMqQueue(redisUrl);
  return createMemoryQueue();
}
