import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  CheckType,
  DeliveryStatus,
  ExecutionStatus,
  NotificationChannel,
  OrgRole,
  ResultStatus,
  VerificationStatus,
  WebsiteEnvironment,
  WebsiteStatus,
} from "@flowcheck/shared";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const id = () => uuid("id").defaultRandom().primaryKey();
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();

/* ------------------------------------------------------------------ */
/* Identity & access                                                   */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    passwordResetTokenHash: text("password_reset_token_hash"),
    passwordResetExpiresAt: timestamp("password_reset_expires_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    csrfTokenHash: text("csrf_token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    ipAddress: text("ip_address"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_unique").on(t.tokenHash),
    index("sessions_user_id_idx").on(t.userId),
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

export const organizations = pgTable(
  "organizations",
  {
    id: id(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("organizations_slug_unique").on(t.slug)],
);

export const organizationMembers = pgTable(
  "organization_members",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<OrgRole>().notNull().default("member"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("organization_members_org_user_unique").on(t.orgId, t.userId),
    index("organization_members_user_id_idx").on(t.userId),
  ],
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull(),
    prefix: text("prefix").notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("api_keys_key_hash_unique").on(t.keyHash), index("api_keys_org_id_idx").on(t.orgId)],
);

/* ------------------------------------------------------------------ */
/* Agency grouping: clients & projects                                 */
/* ------------------------------------------------------------------ */

export const clients = pgTable(
  "clients",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("clients_org_id_idx").on(t.orgId)],
);

export const projects = pgTable(
  "projects",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("projects_org_id_idx").on(t.orgId), index("projects_client_id_idx").on(t.clientId)],
);

/* ------------------------------------------------------------------ */
/* Websites & environments                                             */
/* ------------------------------------------------------------------ */

export const websites = pgTable(
  "websites",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    url: text("url").notNull(),
    environment: text("environment").$type<WebsiteEnvironment>().notNull().default("production"),
    verificationStatus: text("verification_status")
      .$type<VerificationStatus>()
      .notNull()
      .default("unverified"),
    verificationTokenHash: text("verification_token_hash"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    status: text("status").$type<WebsiteStatus>().notNull().default("unknown"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("websites_org_id_idx").on(t.orgId),
    index("websites_project_id_idx").on(t.projectId),
    index("websites_client_id_idx").on(t.clientId),
  ],
);

export const environments = pgTable(
  "environments",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    baseUrl: text("base_url").notNull(),
    isTestEnvironment: boolean("is_test_environment").notNull().default(true),
    allowFormSubmission: boolean("allow_form_submission").notNull().default(false),
    /** Encrypted test credentials (AES-256-GCM); never returned by the API. */
    testCredentialsEncrypted: text("test_credentials_encrypted"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("environments_website_id_idx").on(t.websiteId)],
);

export const domainVerifications = pgTable(
  "domain_verifications",
  {
    id: id(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    method: text("method").notNull().default("dns_txt"),
    tokenHash: text("token_hash").notNull(),
    status: text("status").$type<VerificationStatus>().notNull().default("unverified"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("domain_verifications_website_id_idx").on(t.websiteId)],
);

/* ------------------------------------------------------------------ */
/* Checks, suites, journeys                                            */
/* ------------------------------------------------------------------ */

export const checkDefinitions = pgTable(
  "check_definitions",
  {
    id: id(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    type: text("type").$type<CheckType>().notNull(),
    config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("check_definitions_website_id_idx").on(t.websiteId)],
);

export const testSuites = pgTable(
  "test_suites",
  {
    id: id(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("test_suites_website_id_idx").on(t.websiteId)],
);

export const browserJourneys = pgTable(
  "browser_journeys",
  {
    id: id(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    suiteId: uuid("suite_id").references(() => testSuites.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    version: integer("version").notNull().default(1),
    /** Versioned journey definition: { version: 1, steps: [...] } */
    definition: jsonb("definition").$type<Record<string, unknown>>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("browser_journeys_website_id_idx").on(t.websiteId),
    index("browser_journeys_suite_id_idx").on(t.suiteId),
  ],
);

/* ------------------------------------------------------------------ */
/* Executions & artifacts                                              */
/* ------------------------------------------------------------------ */

export const testExecutions = pgTable(
  "test_executions",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    journeyId: uuid("journey_id").references(() => browserJourneys.id, { onDelete: "set null" }),
    checkDefinitionId: uuid("check_definition_id").references(() => checkDefinitions.id, {
      onDelete: "set null",
    }),
    scheduleId: uuid("schedule_id").references(() => schedules.id, { onDelete: "set null" }),
    triggeredByUserId: uuid("triggered_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    triggeredByApiKeyId: uuid("triggered_by_api_key_id").references(() => apiKeys.id, {
      onDelete: "set null",
    }),
    type: text("type").$type<CheckType>().notNull(),
    status: text("status").$type<ExecutionStatus>().notNull().default("queued"),
    config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    durationMs: integer("duration_ms"),
    createdAt: createdAt(),
  },
  (t) => [
    index("test_executions_org_id_idx").on(t.orgId),
    index("test_executions_website_id_idx").on(t.websiteId),
    index("test_executions_status_idx").on(t.status),
    index("test_executions_created_at_idx").on(t.createdAt),
  ],
);

export const executionResults = pgTable(
  "execution_results",
  {
    id: id(),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => testExecutions.id, { onDelete: "cascade" }),
    checkName: text("check_name").notNull(),
    status: text("status").$type<ResultStatus>().notNull(),
    message: text("message"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    durationMs: integer("duration_ms"),
    createdAt: createdAt(),
  },
  (t) => [index("execution_results_execution_id_idx").on(t.executionId)],
);

export const screenshots = pgTable(
  "screenshots",
  {
    id: id(),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => testExecutions.id, { onDelete: "cascade" }),
    artifactPath: text("artifact_path").notNull(),
    contentType: text("content_type").notNull().default("image/png"),
    sizeBytes: integer("size_bytes").notNull().default(0),
    stepName: text("step_name"),
    createdAt: createdAt(),
  },
  (t) => [index("screenshots_execution_id_idx").on(t.executionId)],
);

export const traceArtifacts = pgTable(
  "trace_artifacts",
  {
    id: id(),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => testExecutions.id, { onDelete: "cascade" }),
    artifactPath: text("artifact_path").notNull(),
    sizeBytes: integer("size_bytes").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("trace_artifacts_execution_id_idx").on(t.executionId)],
);

/* ------------------------------------------------------------------ */
/* Scheduling                                                          */
/* ------------------------------------------------------------------ */

export const schedules = pgTable(
  "schedules",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    journeyId: uuid("journey_id").references(() => browserJourneys.id, { onDelete: "set null" }),
    checkDefinitionId: uuid("check_definition_id").references(() => checkDefinitions.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    cron: text("cron").notNull(),
    timezone: text("timezone").notNull().default("UTC"),
    type: text("type").$type<CheckType>().notNull(),
    config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
    retryPolicy: jsonb("retry_policy").$type<Record<string, unknown>>().notNull().default({}),
    enabled: boolean("enabled").notNull().default(true),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("schedules_org_id_idx").on(t.orgId),
    index("schedules_website_id_idx").on(t.websiteId),
    index("schedules_enabled_idx").on(t.enabled),
  ],
);

/* ------------------------------------------------------------------ */
/* Notifications & integrations                                        */
/* ------------------------------------------------------------------ */

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    channel: text("channel").$type<NotificationChannel>().notNull(),
    /** Encrypted config (webhook URL/secret, email address). Never returned raw. */
    configEncrypted: text("config_encrypted").notNull(),
    events: jsonb("events").$type<string[]>().notNull().default(["failure", "recovery"]),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("notifications_org_id_idx").on(t.orgId)],
);

export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: id(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    executionId: uuid("execution_id").references(() => testExecutions.id, {
      onDelete: "set null",
    }),
    status: text("status").$type<DeliveryStatus>().notNull().default("queued"),
    responseCode: integer("response_code"),
    errorMessage: text("error_message"),
    createdAt: createdAt(),
  },
  (t) => [
    index("notification_deliveries_notification_id_idx").on(t.notificationId),
    index("notification_deliveries_execution_id_idx").on(t.executionId),
  ],
);

export const integrations = pgTable(
  "integrations",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    configEncrypted: text("config_encrypted").notNull().default(""),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("integrations_org_id_idx").on(t.orgId)],
);

/* ------------------------------------------------------------------ */
/* Audit & sharing                                                     */
/* ------------------------------------------------------------------ */

export const auditEvents = pgTable(
  "audit_events",
  {
    id: id(),
    orgId: uuid("org_id").references(() => organizations.id, { onDelete: "set null" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text("ip_address"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_events_org_id_idx").on(t.orgId),
    index("audit_events_user_id_idx").on(t.userId),
    index("audit_events_created_at_idx").on(t.createdAt),
  ],
);

export const shareLinks = pgTable(
  "share_links",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => testExecutions.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("share_links_token_hash_unique").on(t.tokenHash),
    index("share_links_execution_id_idx").on(t.executionId),
  ],
);

/* ------------------------------------------------------------------ */
/* Relations (for drizzle query API)                                   */
/* ------------------------------------------------------------------ */

export const schema = {
  users,
  sessions,
  organizations,
  organizationMembers,
  apiKeys,
  clients,
  projects,
  websites,
  environments,
  domainVerifications,
  checkDefinitions,
  testSuites,
  browserJourneys,
  testExecutions,
  executionResults,
  screenshots,
  traceArtifacts,
  schedules,
  notifications,
  notificationDeliveries,
  integrations,
  auditEvents,
  shareLinks,
};

export type Db = ReturnType<typeof import("./client.js").createDb>["db"];
