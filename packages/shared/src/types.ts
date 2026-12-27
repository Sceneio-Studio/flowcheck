/** Shared enums and API envelope types. */

export const CHECK_TYPES = ["http", "ssl", "links", "seo", "lighthouse", "journey"] as const;
export type CheckType = (typeof CHECK_TYPES)[number];

export const EXECUTION_STATUSES = ["queued", "running", "passed", "failed", "error", "cancelled"] as const;
export type ExecutionStatus = (typeof EXECUTION_STATUSES)[number];

export const RESULT_STATUSES = ["passed", "failed", "warning", "skipped"] as const;
export type ResultStatus = (typeof RESULT_STATUSES)[number];

export const ORG_ROLES = ["owner", "admin", "member", "viewer"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const WEBSITE_ENVIRONMENTS = ["production", "staging", "development", "test"] as const;
export type WebsiteEnvironment = (typeof WEBSITE_ENVIRONMENTS)[number];

export const WEBSITE_STATUSES = ["unknown", "healthy", "degraded", "down"] as const;
export type WebsiteStatus = (typeof WEBSITE_STATUSES)[number];

export const VERIFICATION_STATUSES = ["unverified", "verified", "failed"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const NOTIFICATION_CHANNELS = ["email", "webhook"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const DELIVERY_STATUSES = ["queued", "sent", "failed"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface Paginated<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  timestamp: string;
}
