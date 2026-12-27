import type { AppConfig } from "@flowcheck/config";
import type { Database } from "@flowcheck/database";
import type { JobQueue } from "@flowcheck/queue";

export interface AuditInput {
  orgId?: string;
  userId?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ip?: string;
}

export interface AppDeps {
  db: Database;
  config: AppConfig;
  queue: JobQueue;
  audit: (input: AuditInput) => Promise<void>;
  /** Base URL of the worker's internal recorder service (empty = disabled). */
  workerInternalUrl: string;
  workerInternalToken: string;
}
