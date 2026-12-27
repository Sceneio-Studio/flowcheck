/**
 * Worker job handlers. All browser execution happens here — never in the
 * API process. Every handler persists its results to the database.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, ne } from "drizzle-orm";
import { runJourney } from "@flowcheck/browser-engine";
import {
  runHttpCheck,
  runLighthouseCheck,
  runLinkCheck,
  runSeoCheck,
  runSslCheck,
  type CheckResult,
} from "@flowcheck/check-engine";
import type { AppConfig } from "@flowcheck/config";
import {
  browserJourneys,
  environments,
  executionResults,
  notificationDeliveries,
  notifications,
  schedules,
  screenshots,
  testExecutions,
  traceArtifacts,
  websites,
  type Database,
} from "@flowcheck/database";
import { decryptJson, sendEmail, sendWebhook, type NotificationPayload } from "@flowcheck/notifications";
import type { JobQueue } from "@flowcheck/queue";
import type { JourneyDefinition } from "@flowcheck/shared";

export interface WorkerDeps {
  db: Database;
  config: AppConfig;
  queue: JobQueue;
}

async function runCheckByType(
  type: string,
  url: string,
  config: Record<string, unknown>,
  allowPrivate: boolean,
  chromePath?: string,
): Promise<CheckResult[]> {
  switch (type) {
    case "http":
      return [await runHttpCheck({ url, config, allowPrivate })];
    case "ssl":
      return [await runSslCheck({ url, config, allowPrivate })];
    case "links":
      return [await runLinkCheck({ url, config, allowPrivate })];
    case "seo":
      return [await runSeoCheck({ url, config, allowPrivate })];
    case "lighthouse":
      return [await runLighthouseCheck({ url, config, allowPrivate, chromePath })];
    default:
      return [
        {
          checkName: type,
          status: "failed",
          message: `Unknown check type: ${type}`,
          details: {},
          durationMs: 0,
        },
      ];
  }
}

function overallStatus(results: CheckResult[]): "passed" | "failed" {
  return results.some((r) => r.status === "failed") ? "failed" : "passed";
}

async function dispatchNotifications(
  deps: WorkerDeps,
  execution: {
    id: string;
    orgId: string;
    websiteId: string;
    type: string;
    status: string;
    errorMessage: string | null;
  },
): Promise<void> {
  const { db } = deps;
  // Find the previous finished execution for the same website + type.
  const previous = await db
    .select()
    .from(testExecutions)
    .where(
      and(
        eq(testExecutions.orgId, execution.orgId),
        eq(testExecutions.websiteId, execution.websiteId),
        eq(testExecutions.type, execution.type as never),
        ne(testExecutions.id, execution.id),
      ),
    )
    .orderBy(desc(testExecutions.finishedAt))
    .limit(1);
  const prevStatus = previous[0]?.status;
  const wasFailing = prevStatus === "failed" || prevStatus === "error";
  const isFailing = execution.status === "failed" || execution.status === "error";
  const event = isFailing && !wasFailing ? "failure" : !isFailing && wasFailing ? "recovery" : null;
  if (!event) return;

  const websiteRows = await db
    .select()
    .from(websites)
    .where(and(eq(websites.id, execution.websiteId), eq(websites.orgId, execution.orgId)))
    .limit(1);
  const website = websiteRows[0];
  const channels = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.orgId, execution.orgId), eq(notifications.enabled, true)));
  for (const channel of channels) {
    const events = (channel.events ?? []) as string[];
    if (!events.includes(event)) continue;
    const [delivery] = await db
      .insert(notificationDeliveries)
      .values({ notificationId: channel.id, executionId: execution.id, status: "queued" })
      .returning();
    if (delivery) {
      await deps.queue.enqueue({ kind: "notification", deliveryId: delivery.id });
    }
  }
  void website;
}

export async function handleCheckExecution(deps: WorkerDeps, executionId: string): Promise<void> {
  const { db, config } = deps;
  const rows = await db.select().from(testExecutions).where(eq(testExecutions.id, executionId)).limit(1);
  const execution = rows[0];
  if (!execution || execution.status === "cancelled") return;
  const websiteRows = await db
    .select()
    .from(websites)
    .where(and(eq(websites.id, execution.websiteId), eq(websites.orgId, execution.orgId)))
    .limit(1);
  const website = websiteRows[0];
  if (!website) {
    await db
      .update(testExecutions)
      .set({ status: "error", errorMessage: "Website not found", finishedAt: new Date() })
      .where(eq(testExecutions.id, executionId));
    return;
  }
  await db
    .update(testExecutions)
    .set({ status: "running", startedAt: new Date() })
    .where(eq(testExecutions.id, executionId));
  const started = Date.now();
  let results: CheckResult[];
  try {
    results = await runCheckByType(
      execution.type,
      website.url,
      execution.config ?? {},
      config.ALLOW_PRIVATE_TARGETS,
      config.CHROMIUM_EXECUTABLE_PATH || undefined,
    );
  } catch (error) {
    results = [
      {
        checkName: execution.type,
        status: "failed",
        message: error instanceof Error ? error.message : "check crashed",
        details: {},
        durationMs: Date.now() - started,
      },
    ];
  }
  for (const result of results) {
    await db.insert(executionResults).values({
      executionId: execution.id,
      checkName: result.checkName,
      status: result.status,
      message: result.message,
      details: result.details,
      durationMs: result.durationMs,
    });
  }
  const status = overallStatus(results);
  const finished = new Date();
  await db
    .update(testExecutions)
    .set({
      status,
      errorMessage:
        status === "failed" ? (results.find((r) => r.status === "failed")?.message ?? "Check failed") : null,
      finishedAt: finished,
      durationMs: Date.now() - started,
    })
    .where(eq(testExecutions.id, execution.id));
  await db
    .update(websites)
    .set({ status: status === "passed" ? "healthy" : "down", lastCheckedAt: finished, updatedAt: finished })
    .where(eq(websites.id, website.id));
  await dispatchNotifications(deps, { ...execution, status });
}

export async function handleJourneyExecution(deps: WorkerDeps, executionId: string): Promise<void> {
  const { db, config } = deps;
  const rows = await db.select().from(testExecutions).where(eq(testExecutions.id, executionId)).limit(1);
  const execution = rows[0];
  if (!execution || execution.status === "cancelled") return;
  if (!execution.journeyId) {
    await db
      .update(testExecutions)
      .set({ status: "error", errorMessage: "No journey linked to execution", finishedAt: new Date() })
      .where(eq(testExecutions.id, executionId));
    return;
  }
  const journeyRows = await db
    .select()
    .from(browserJourneys)
    .where(
      and(eq(browserJourneys.id, execution.journeyId), eq(browserJourneys.websiteId, execution.websiteId)),
    )
    .limit(1);
  const journey = journeyRows[0];
  const websiteRows = await db
    .select()
    .from(websites)
    .where(and(eq(websites.id, execution.websiteId), eq(websites.orgId, execution.orgId)))
    .limit(1);
  const website = websiteRows[0];
  if (!journey || !website) {
    await db
      .update(testExecutions)
      .set({ status: "error", errorMessage: "Journey or website not found", finishedAt: new Date() })
      .where(eq(testExecutions.id, executionId));
    return;
  }
  await db
    .update(testExecutions)
    .set({ status: "running", startedAt: new Date() })
    .where(eq(testExecutions.id, executionId));
  const definition = journey.definition as unknown as JourneyDefinition;
  const environmentRows = await db
    .select()
    .from(environments)
    .where(and(eq(environments.websiteId, website.id), eq(environments.orgId, execution.orgId)));
  const approvedEnvironment = environmentRows.some(
    (environment) =>
      environment.isTestEnvironment &&
      environment.allowFormSubmission &&
      (website.environment === "test" ||
        website.environment === "development" ||
        website.environment === "staging"),
  );
  const result = await runJourney({
    definition,
    baseUrl: website.url,
    artifactDir: config.ARTIFACT_DIR,
    executionId: execution.id,
    allowPrivate: config.ALLOW_PRIVATE_TARGETS,
    chromiumExecutablePath: config.CHROMIUM_EXECUTABLE_PATH || undefined,
    // Both an approved test environment record and an explicit execution
    // opt-in are required. The safe default is no form submission.
    allowFormSubmission: approvedEnvironment && execution.config?.allowFormSubmission === true,
  });
  for (const step of result.stepResults) {
    await db.insert(executionResults).values({
      executionId: execution.id,
      checkName: `step-${step.index}-${step.action}`,
      status: step.status,
      message: step.message,
      details: { index: step.index },
      durationMs: step.durationMs,
    });
  }
  for (const shot of result.screenshots) {
    const relative = path.relative(path.resolve(config.ARTIFACT_DIR), path.resolve(shot.path));
    let size = 0;
    try {
      size = (await fs.stat(shot.path)).size;
    } catch {
      size = 0;
    }
    await db.insert(screenshots).values({
      executionId: execution.id,
      artifactPath: relative,
      sizeBytes: size,
      stepName: shot.stepName,
    });
  }
  if (result.tracePath) {
    const relative = path.relative(path.resolve(config.ARTIFACT_DIR), path.resolve(result.tracePath));
    let size = 0;
    try {
      size = (await fs.stat(result.tracePath)).size;
    } catch {
      size = 0;
    }
    await db
      .insert(traceArtifacts)
      .values({ executionId: execution.id, artifactPath: relative, sizeBytes: size });
  }
  const finished = new Date();
  await db
    .update(testExecutions)
    .set({
      status: result.status,
      errorMessage: result.errorMessage,
      finishedAt: finished,
      durationMs: result.durationMs,
    })
    .where(eq(testExecutions.id, execution.id));
  await db
    .update(websites)
    .set({
      status: result.status === "passed" ? "healthy" : "down",
      lastCheckedAt: finished,
      updatedAt: finished,
    })
    .where(eq(websites.id, website.id));
  await dispatchNotifications(deps, { ...execution, status: result.status });
}

export async function handleNotificationDelivery(deps: WorkerDeps, deliveryId: string): Promise<void> {
  const { db, config } = deps;
  const rows = await db
    .select()
    .from(notificationDeliveries)
    .where(eq(notificationDeliveries.id, deliveryId))
    .limit(1);
  const delivery = rows[0];
  if (!delivery) return;
  const channelRows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.id, delivery.notificationId))
    .limit(1);
  const channel = channelRows[0];
  if (!channel) {
    await db
      .update(notificationDeliveries)
      .set({ status: "failed", errorMessage: "Channel deleted" })
      .where(eq(notificationDeliveries.id, deliveryId));
    return;
  }
  let payload: NotificationPayload = {
    event: "failure",
    websiteName: "FlowCheck",
    websiteUrl: "",
    executionId: delivery.executionId ?? "unknown",
    status: "unknown",
    message: "Test notification",
    occurredAt: new Date().toISOString(),
  };
  if (delivery.executionId) {
    const execRows = await db
      .select()
      .from(testExecutions)
      .where(and(eq(testExecutions.id, delivery.executionId), eq(testExecutions.orgId, channel.orgId)))
      .limit(1);
    const execution = execRows[0];
    if (execution) {
      const websiteRows = await db
        .select()
        .from(websites)
        .where(and(eq(websites.id, execution.websiteId), eq(websites.orgId, channel.orgId)))
        .limit(1);
      const website = websiteRows[0];
      payload = {
        event: execution.status === "passed" ? ("recovery" as const) : ("failure" as const),
        websiteName: website?.name ?? "Website",
        websiteUrl: website?.url ?? "",
        executionId: execution.id,
        status: execution.status,
        message: execution.errorMessage ?? `Check ${execution.type} ${execution.status}`,
        occurredAt: (execution.finishedAt ?? new Date()).toISOString(),
      };
    }
  }
  try {
    const channelConfig = decryptJson<Record<string, unknown>>(
      channel.configEncrypted,
      config.ENCRYPTION_KEY,
    );
    const outcome =
      channel.channel === "email"
        ? await sendEmail({ to: String(channelConfig.to ?? "") }, payload, {
            host: config.SMTP_HOST,
            port: config.SMTP_PORT,
            user: config.SMTP_USER,
            pass: config.SMTP_PASS,
            from: config.SMTP_FROM,
          })
        : await sendWebhook(
            {
              url: String(channelConfig.url ?? ""),
              secret: channelConfig.secret ? String(channelConfig.secret) : undefined,
            },
            payload,
            undefined,
            { allowPrivate: config.ALLOW_PRIVATE_TARGETS },
          );
    await db
      .update(notificationDeliveries)
      .set({
        status: outcome.ok ? "sent" : "failed",
        responseCode: outcome.responseCode,
        errorMessage: outcome.errorMessage,
      })
      .where(eq(notificationDeliveries.id, deliveryId));
  } catch (error) {
    await db
      .update(notificationDeliveries)
      .set({ status: "failed", errorMessage: error instanceof Error ? error.message : "delivery failed" })
      .where(eq(notificationDeliveries.id, deliveryId));
  }
}

export async function handleScheduledRun(deps: WorkerDeps, scheduleId: string): Promise<void> {
  const { db } = deps;
  const rows = await db.select().from(schedules).where(eq(schedules.id, scheduleId)).limit(1);
  const schedule = rows[0];
  if (!schedule || !schedule.enabled) return;
  const [execution] = await db
    .insert(testExecutions)
    .values({
      orgId: schedule.orgId,
      websiteId: schedule.websiteId,
      journeyId: schedule.journeyId,
      scheduleId: schedule.id,
      type: schedule.type,
      config: schedule.config ?? {},
    })
    .returning();
  if (!execution) return;
  await db
    .update(schedules)
    .set({ lastRunAt: new Date(), updatedAt: new Date() })
    .where(eq(schedules.id, schedule.id));
  await deps.queue.enqueue({
    kind: schedule.type === "journey" ? "journey" : "check",
    executionId: execution.id,
  });
}

/** Re-register all enabled schedules (recovery after worker restart). */
export async function registerSchedules(deps: WorkerDeps): Promise<number> {
  const rows = await deps.db.select().from(schedules).where(eq(schedules.enabled, true));
  for (const schedule of rows) {
    await deps.queue.upsertRepeatable({
      scheduleId: schedule.id,
      cron: schedule.cron,
      timezone: schedule.timezone,
      payload: {
        kind: "scheduled",
        scheduleId: schedule.id,
        orgId: schedule.orgId,
        websiteId: schedule.websiteId,
      },
    });
  }
  return rows.length;
}
