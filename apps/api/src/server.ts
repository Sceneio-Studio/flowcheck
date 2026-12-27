import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { eq } from "drizzle-orm";
import { auditEvents } from "@flowcheck/database";
import type { AppDeps } from "./deps.js";
import { authRoutes } from "./routes/auth.js";
import { executionRoutes } from "./routes/executions.js";
import { journeyRoutes } from "./routes/journeys.js";
import { miscRoutes } from "./routes/misc.js";
import { notificationRoutes } from "./routes/notifications.js";
import { orgRoutes } from "./routes/orgs.js";
import { reportRoutes } from "./routes/reports.js";
import { scheduleRoutes } from "./routes/schedules.js";
import { websiteRoutes } from "./routes/websites.js";

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: deps.config.NODE_ENV !== "test" });

  await app.register(cookie);
  await app.register(cors, {
    origin: deps.config.APP_URL,
    credentials: true,
  });
  await app.register(rateLimit, {
    max: deps.config.RATE_LIMIT_MAX,
    timeWindow: deps.config.RATE_LIMIT_WINDOW_MS,
    allowList: ["/health", "/api/health"],
  });
  await app.register(swagger, {
    openapi: {
      info: { title: "FlowCheck API", version: "0.1.0" },
      components: {
        securitySchemes: {
          bearerAuth: { type: "http", scheme: "bearer" },
          cookieAuth: { type: "apiKey", in: "cookie", name: "flowcheck_session" },
        },
      },
    },
  });
  await app.register(swaggerUi, { routePrefix: "/docs" });

  app.get("/health", async () => ({
    status: "ok",
    service: "flowcheck-api",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
  }));
  app.get("/api/health", async (_request, reply) => {
    try {
      await deps.db.select({ id: auditEvents.id }).from(auditEvents).limit(1);
      return { status: "ok", database: "up" };
    } catch {
      return reply.status(503).send({ status: "error", database: "down" });
    }
  });

  await authRoutes(app, deps);
  await orgRoutes(app, deps);
  await websiteRoutes(app, deps);
  await journeyRoutes(app, deps);
  await executionRoutes(app, deps);
  await scheduleRoutes(app, deps);
  await notificationRoutes(app, deps);
  await reportRoutes(app, deps);
  await miscRoutes(app, deps);

  return app;
}

/** Default audit implementation writing to the audit_events table. */
export function createAudit(db: AppDeps["db"]) {
  return async (input: {
    orgId?: string;
    userId?: string;
    action: string;
    targetType?: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
    ip?: string;
  }): Promise<void> => {
    try {
      await db.insert(auditEvents).values({
        orgId: input.orgId ?? null,
        userId: input.userId ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        metadata: input.metadata ?? {},
        ipAddress: input.ip ?? null,
      });
    } catch (error) {
      console.error("[audit] failed to write audit event", error);
    }
  };
}

export { eq };
