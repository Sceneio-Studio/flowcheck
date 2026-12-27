import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { notificationDeliveries, notifications, websites } from "@flowcheck/database";
import { encryptJson } from "@flowcheck/notifications";
import { validateTarget } from "@flowcheck/check-engine";
import { createNotificationSchema } from "@flowcheck/shared";
import { authenticate, checkCsrf, requireOrgAccess } from "../auth.js";
import { badRequest, notFound, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

function redactConfig(channel: string): Record<string, unknown> {
  return channel === "webhook" ? { url: "(configured)", secret: "(redacted)" } : { to: "(configured)" };
}

export async function notificationRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db, config } = deps;

  app.post<{ Params: { orgId: string } }>(
    "/api/organizations/:orgId/notifications",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "admin");
        const body = createNotificationSchema.parse(request.body);
        if (body.channel === "webhook") {
          await validateTarget(String(body.config.url ?? ""), { allowPrivate: config.ALLOW_PRIVATE_TARGETS });
        } else if (typeof body.config.to !== "string" || !/^\S+@\S+\.\S+$/.test(body.config.to)) {
          throw badRequest("Email notifications require a valid config.to address");
        }
        const [notification] = await db
          .insert(notifications)
          .values({
            orgId: request.params.orgId,
            name: body.name,
            channel: body.channel,
            configEncrypted: encryptJson(body.config, config.ENCRYPTION_KEY),
            events: body.events,
            enabled: body.enabled,
          })
          .returning();
        await deps.audit({
          orgId: request.params.orgId,
          userId: auth.user.id,
          action: "notification.create",
          targetType: "notification",
          targetId: notification?.id,
          ip: request.ip,
        });
        return reply.status(201).send({
          notification: notification
            ? { ...notification, config: redactConfig(notification.channel), configEncrypted: undefined }
            : null,
        });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string } }>(
    "/api/organizations/:orgId/notifications",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        const rows = await db
          .select()
          .from(notifications)
          .where(eq(notifications.orgId, request.params.orgId))
          .orderBy(desc(notifications.createdAt));
        return reply.send({
          notifications: rows.map((n) => ({
            id: n.id,
            orgId: n.orgId,
            name: n.name,
            channel: n.channel,
            events: n.events,
            enabled: n.enabled,
            config: redactConfig(n.channel),
            createdAt: n.createdAt,
            updatedAt: n.updatedAt,
          })),
        });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.delete<{ Params: { orgId: string; notificationId: string } }>(
    "/api/organizations/:orgId/notifications/:notificationId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "admin");
        await db
          .delete(notifications)
          .where(
            and(
              eq(notifications.id, request.params.notificationId),
              eq(notifications.orgId, request.params.orgId),
            ),
          );
        return reply.send({ ok: true });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.post<{ Params: { orgId: string; notificationId: string } }>(
    "/api/organizations/:orgId/notifications/:notificationId/test",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "admin");
        const rows = await db
          .select()
          .from(notifications)
          .where(
            and(
              eq(notifications.id, request.params.notificationId),
              eq(notifications.orgId, request.params.orgId),
            ),
          )
          .limit(1);
        const notification = rows[0];
        if (!notification) throw notFound("Notification not found");
        const [delivery] = await db
          .insert(notificationDeliveries)
          .values({ notificationId: notification.id, status: "queued" })
          .returning();
        if (!delivery) throw new Error("delivery creation failed");
        await deps.queue.enqueue({ kind: "notification", deliveryId: delivery.id });
        return reply.status(202).send({ delivery });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string } }>(
    "/api/organizations/:orgId/notification-deliveries",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        const rows = await db
          .select({
            id: notificationDeliveries.id,
            notificationId: notificationDeliveries.notificationId,
            executionId: notificationDeliveries.executionId,
            status: notificationDeliveries.status,
            responseCode: notificationDeliveries.responseCode,
            errorMessage: notificationDeliveries.errorMessage,
            createdAt: notificationDeliveries.createdAt,
            notificationName: notifications.name,
            channel: notifications.channel,
          })
          .from(notificationDeliveries)
          .innerJoin(notifications, eq(notificationDeliveries.notificationId, notifications.id))
          .where(eq(notifications.orgId, request.params.orgId))
          .orderBy(desc(notificationDeliveries.createdAt))
          .limit(100);
        return reply.send({ deliveries: rows });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  // Keep websites import referenced for future per-website routing.
  void websites;
}
