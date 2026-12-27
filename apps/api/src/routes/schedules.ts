import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { browserJourneys, schedules, websites } from "@flowcheck/database";
import { createScheduleSchema } from "@flowcheck/shared";
import { authenticate, checkCsrf, requireOrgAccess } from "../auth.js";
import { badRequest, notFound, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

export async function scheduleRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db } = deps;

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/schedules",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        const websiteRows = await db
          .select()
          .from(websites)
          .where(and(eq(websites.id, request.params.websiteId), eq(websites.orgId, request.params.orgId)))
          .limit(1);
        const website = websiteRows[0];
        if (!website) throw notFound("Website not found");
        const body = createScheduleSchema.parse(request.body);
        if (body.journeyId) {
          const rows = await db
            .select()
            .from(browserJourneys)
            .where(and(eq(browserJourneys.id, body.journeyId), eq(browserJourneys.websiteId, website.id)))
            .limit(1);
          if (!rows[0]) throw badRequest("Journey not found for this website");
        }
        if (body.type === "journey" && !body.journeyId) {
          throw badRequest("journeyId is required for journey schedules");
        }
        const [schedule] = await db
          .insert(schedules)
          .values({
            orgId: request.params.orgId,
            websiteId: website.id,
            journeyId: body.journeyId ?? null,
            name: body.name,
            cron: body.cron,
            timezone: body.timezone,
            type: body.type,
            config: body.config,
            retryPolicy: body.retryPolicy as unknown as Record<string, unknown>,
            enabled: body.enabled,
          })
          .returning();
        if (!schedule) throw new Error("schedule creation failed");
        if (schedule.enabled) {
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
        await deps.audit({
          orgId: request.params.orgId,
          userId: auth.user.id,
          action: "schedule.create",
          targetType: "schedule",
          targetId: schedule.id,
          ip: request.ip,
        });
        return reply.status(201).send({ schedule });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/schedules",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        const rows = await db
          .select()
          .from(schedules)
          .where(
            and(eq(schedules.orgId, request.params.orgId), eq(schedules.websiteId, request.params.websiteId)),
          )
          .orderBy(desc(schedules.createdAt));
        return reply.send({ schedules: rows });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.patch<{ Params: { orgId: string; scheduleId: string } }>(
    "/api/organizations/:orgId/schedules/:scheduleId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        const body = request.body as { enabled?: boolean; cron?: string; timezone?: string; name?: string };
        const rows = await db
          .select()
          .from(schedules)
          .where(and(eq(schedules.id, request.params.scheduleId), eq(schedules.orgId, request.params.orgId)))
          .limit(1);
        const schedule = rows[0];
        if (!schedule) throw notFound("Schedule not found");
        const [updated] = await db
          .update(schedules)
          .set({
            ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
            ...(body.cron ? { cron: body.cron } : {}),
            ...(body.timezone ? { timezone: body.timezone } : {}),
            ...(body.name ? { name: body.name } : {}),
            updatedAt: new Date(),
          })
          .where(eq(schedules.id, schedule.id))
          .returning();
        if (!updated) throw notFound("Schedule not found");
        if (updated.enabled) {
          await deps.queue.upsertRepeatable({
            scheduleId: updated.id,
            cron: updated.cron,
            timezone: updated.timezone,
            payload: {
              kind: "scheduled",
              scheduleId: updated.id,
              orgId: updated.orgId,
              websiteId: updated.websiteId,
            },
          });
        } else {
          await deps.queue.removeRepeatable(updated.id);
        }
        return reply.send({ schedule: updated });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.delete<{ Params: { orgId: string; scheduleId: string } }>(
    "/api/organizations/:orgId/schedules/:scheduleId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        await db
          .delete(schedules)
          .where(and(eq(schedules.id, request.params.scheduleId), eq(schedules.orgId, request.params.orgId)));
        await deps.queue.removeRepeatable(request.params.scheduleId);
        return reply.send({ ok: true });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );
}
