import { z } from "zod";
import { CHECK_TYPES, ORG_ROLES, WEBSITE_ENVIRONMENTS } from "./types.js";

/* ------------------------------------------------------------------ */
/* Common                                                              */
/* ------------------------------------------------------------------ */

export const uuidSchema = z.string().uuid();

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** A website target URL. SSRF validation happens server-side as well. */
export const websiteUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
      } catch {
        return false;
      }
    },
    { message: "URL must use HTTP or HTTPS without embedded credentials" },
  );

export const cronSchema = z
  .string()
  .min(9)
  .max(100)
  .refine(
    (value) => {
      const parts = value.trim().split(/\s+/);
      return parts.length === 5 || parts.length === 6;
    },
    { message: "Cron must have 5 or 6 fields (minute hour day month weekday [seconds])" },
  );

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(10).max(128),
  name: z.string().min(1).max(120).optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(16).max(256),
  password: z.string().min(10).max(128),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/* ------------------------------------------------------------------ */
/* Organizations                                                       */
/* ------------------------------------------------------------------ */

export const createOrganizationSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers and dashes"),
});
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const updateOrganizationSchema = z.object({
  name: z.string().min(1).max(120).optional(),
});
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export const inviteMemberSchema = z.object({
  email: z.string().email().max(254),
  role: z.enum(ORG_ROLES).default("member"),
});
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;

/* ------------------------------------------------------------------ */
/* Clients / projects                                                  */
/* ------------------------------------------------------------------ */

export const createClientSchema = z.object({
  name: z.string().min(1).max(120),
  notes: z.string().max(2000).optional(),
});
export type CreateClientInput = z.infer<typeof createClientSchema>;

export const createProjectSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  clientId: uuidSchema.nullable().optional(),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

/* ------------------------------------------------------------------ */
/* Websites                                                            */
/* ------------------------------------------------------------------ */

export const createWebsiteSchema = z.object({
  name: z.string().min(1).max(120),
  url: websiteUrlSchema,
  environment: z.enum(WEBSITE_ENVIRONMENTS).default("production"),
  projectId: uuidSchema.nullable().optional(),
  clientId: uuidSchema.nullable().optional(),
});
export type CreateWebsiteInput = z.infer<typeof createWebsiteSchema>;

export const updateWebsiteSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  url: websiteUrlSchema.optional(),
  environment: z.enum(WEBSITE_ENVIRONMENTS).optional(),
  projectId: uuidSchema.nullable().optional(),
  clientId: uuidSchema.nullable().optional(),
});
export type UpdateWebsiteInput = z.infer<typeof updateWebsiteSchema>;

/* ------------------------------------------------------------------ */
/* Check definitions                                                   */
/* ------------------------------------------------------------------ */

export const httpCheckConfigSchema = z.object({
  timeoutMs: z.number().int().min(1000).max(60000).default(10000),
  expectedStatuses: z.array(z.number().int().min(100).max(599)).default([200]),
  followRedirects: z.boolean().default(true),
  maxRedirects: z.number().int().min(0).max(10).default(5),
});
export type HttpCheckConfig = z.infer<typeof httpCheckConfigSchema>;

export const linkCheckConfigSchema = z.object({
  maxPages: z.number().int().min(1).max(500).default(50),
  maxDepth: z.number().int().min(0).max(5).default(2),
  timeoutMs: z.number().int().min(1000).max(60000).default(10000),
  includeExternal: z.boolean().default(false),
});
export type LinkCheckConfig = z.infer<typeof linkCheckConfigSchema>;

export const seoCheckConfigSchema = z.object({
  timeoutMs: z.number().int().min(1000).max(60000).default(10000),
});
export type SeoCheckConfig = z.infer<typeof seoCheckConfigSchema>;

export const lighthouseCheckConfigSchema = z.object({
  formFactor: z.enum(["mobile", "desktop"]).default("mobile"),
  onlyCategories: z
    .array(z.enum(["performance", "accessibility", "best-practices", "seo"]))
    .default(["performance", "accessibility", "best-practices", "seo"]),
  timeoutMs: z.number().int().min(30000).max(180000).default(90000),
});
export type LighthouseCheckConfig = z.infer<typeof lighthouseCheckConfigSchema>;

export const sslCheckConfigSchema = z.object({
  warnDays: z.number().int().min(1).max(365).default(30),
});
export type SslCheckConfig = z.infer<typeof sslCheckConfigSchema>;

export const checkDefinitionSchema = z.object({
  type: z.enum(CHECK_TYPES),
  config: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().default(true),
});
export type CheckDefinitionInput = z.infer<typeof checkDefinitionSchema>;

/* ------------------------------------------------------------------ */
/* Browser journeys                                                    */
/* ------------------------------------------------------------------ */

/**
 * A single journey step. Locators prefer accessible Playwright strategies
 * (role/label/text/placeholder/test-id) over fragile CSS selectors.
 */
export const locatorSchema = z.discriminatedUnion("strategy", [
  z.object({ strategy: z.literal("role"), role: z.string().min(1), name: z.string().optional() }),
  z.object({ strategy: z.literal("label"), text: z.string().min(1) }),
  z.object({ strategy: z.literal("text"), text: z.string().min(1) }),
  z.object({ strategy: z.literal("placeholder"), text: z.string().min(1) }),
  z.object({ strategy: z.literal("testId"), testId: z.string().min(1) }),
  z.object({ strategy: z.literal("css"), selector: z.string().min(1) }),
]);
export type Locator = z.infer<typeof locatorSchema>;

export const journeyStepSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("goto"), url: websiteUrlSchema }),
  z.object({ action: z.literal("click"), locator: locatorSchema }),
  z.object({ action: z.literal("fill"), locator: locatorSchema, value: z.string().max(5000) }),
  z.object({ action: z.literal("select"), locator: locatorSchema, value: z.string().max(500) }),
  z.object({ action: z.literal("check"), locator: locatorSchema }),
  z.object({ action: z.literal("uncheck"), locator: locatorSchema }),
  z.object({ action: z.literal("press"), locator: locatorSchema, key: z.string().min(1).max(50) }),
  z.object({ action: z.literal("waitForTimeout"), ms: z.number().int().min(0).max(30000) }),
  z.object({ action: z.literal("assertUrl"), contains: z.string().min(1).max(2000) }),
  z.object({
    action: z.literal("assertText"),
    locator: locatorSchema,
    contains: z.string().min(1).max(2000),
  }),
  z.object({ action: z.literal("assertVisible"), locator: locatorSchema }),
  z.object({ action: z.literal("assertHidden"), locator: locatorSchema }),
  z.object({ action: z.literal("screenshot"), name: z.string().min(1).max(120).optional() }),
]);
export type JourneyStep = z.infer<typeof journeyStepSchema>;

export const journeyDefinitionSchema = z.object({
  version: z.literal(1).default(1),
  steps: z.array(journeyStepSchema).min(1).max(200),
});
export type JourneyDefinition = z.infer<typeof journeyDefinitionSchema>;

export const createJourneySchema = z.object({
  name: z.string().min(1).max(120),
  suiteId: uuidSchema.nullable().optional(),
  definition: journeyDefinitionSchema,
});
export type CreateJourneyInput = z.infer<typeof createJourneySchema>;

export const updateJourneySchema = z.object({
  name: z.string().min(1).max(120).optional(),
  definition: journeyDefinitionSchema.optional(),
});
export type UpdateJourneyInput = z.infer<typeof updateJourneySchema>;

export const createSuiteSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
});
export type CreateSuiteInput = z.infer<typeof createSuiteSchema>;

/* ------------------------------------------------------------------ */
/* Executions                                                          */
/* ------------------------------------------------------------------ */

export const runCheckSchema = z.object({
  type: z.enum(CHECK_TYPES),
  config: z.record(z.string(), z.unknown()).default({}),
});
export type RunCheckInput = z.infer<typeof runCheckSchema>;

/* ------------------------------------------------------------------ */
/* Schedules                                                           */
/* ------------------------------------------------------------------ */

export const retryPolicySchema = z.object({
  maxAttempts: z.number().int().min(1).max(5).default(1),
  backoffMs: z.number().int().min(0).max(300000).default(5000),
});
export type RetryPolicy = z.infer<typeof retryPolicySchema>;

export const createScheduleSchema = z.object({
  name: z.string().min(1).max(120),
  cron: cronSchema,
  timezone: z.string().min(1).max(64).default("UTC"),
  type: z.enum(CHECK_TYPES),
  config: z.record(z.string(), z.unknown()).default({}),
  journeyId: uuidSchema.nullable().optional(),
  retryPolicy: retryPolicySchema.default({ maxAttempts: 1, backoffMs: 5000 }),
  enabled: z.boolean().default(true),
});
export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

export const createNotificationSchema = z.object({
  name: z.string().min(1).max(120),
  channel: z.enum(["email", "webhook"]),
  config: z.record(z.string(), z.unknown()),
  enabled: z.boolean().default(true),
  events: z.array(z.enum(["failure", "recovery", "scheduled_report"])).default(["failure", "recovery"]),
});
export type CreateNotificationInput = z.infer<typeof createNotificationSchema>;

/* ------------------------------------------------------------------ */
/* API keys                                                            */
/* ------------------------------------------------------------------ */

export const createApiKeySchema = z.object({
  name: z.string().min(1).max(120),
  expiresInDays: z.number().int().min(1).max(3650).optional(),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

/* ------------------------------------------------------------------ */
/* Environments (test/sandbox targets)                                 */
/* ------------------------------------------------------------------ */

export const createEnvironmentSchema = z.object({
  name: z.string().min(1).max(120),
  baseUrl: websiteUrlSchema,
  isTestEnvironment: z.boolean().default(true),
  /** Form submissions are only ever allowed against test environments. */
  allowFormSubmission: z.boolean().default(false),
  testCredentials: z.record(z.string(), z.string()).optional(),
});
export type CreateEnvironmentInput = z.infer<typeof createEnvironmentSchema>;

/* ------------------------------------------------------------------ */
/* Share links                                                         */
/* ------------------------------------------------------------------ */

export const createShareLinkSchema = z.object({
  expiresInDays: z.number().int().min(1).max(365).optional(),
});
export type CreateShareLinkInput = z.infer<typeof createShareLinkSchema>;
