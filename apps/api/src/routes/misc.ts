import crypto from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { apiKeys, clients, projects } from "@flowcheck/database";
import { sha256Hex } from "@flowcheck/notifications";
import { createApiKeySchema, createClientSchema, createProjectSchema } from "@flowcheck/shared";
import { authenticate, checkCsrf, requireOrgAccess } from "../auth.js";
import { notFound, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

export async function miscRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db } = deps;

  /* ------------------------------- clients ------------------------------ */

  app.post<{ Params: { orgId: string } }>("/api/organizations/:orgId/clients", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      checkCsrf(request, auth);
      await requireOrgAccess(db, auth, request.params.orgId, "member");
      const body = createClientSchema.parse(request.body);
      const [client] = await db
        .insert(clients)
        .values({ orgId: request.params.orgId, name: body.name, notes: body.notes ?? null })
        .returning();
      return reply.status(201).send({ client });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get<{ Params: { orgId: string } }>("/api/organizations/:orgId/clients", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      await requireOrgAccess(db, auth, request.params.orgId);
      const rows = await db
        .select()
        .from(clients)
        .where(eq(clients.orgId, request.params.orgId))
        .orderBy(desc(clients.createdAt));
      return reply.send({ clients: rows });
    } catch (error) {
      sendError(reply, error);
    }
  });

  /* ------------------------------- projects ----------------------------- */

  app.post<{ Params: { orgId: string } }>("/api/organizations/:orgId/projects", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      checkCsrf(request, auth);
      await requireOrgAccess(db, auth, request.params.orgId, "member");
      const body = createProjectSchema.parse(request.body);
      if (body.clientId) {
        const rows = await db
          .select()
          .from(clients)
          .where(and(eq(clients.id, body.clientId), eq(clients.orgId, request.params.orgId)))
          .limit(1);
        if (!rows[0])
          return reply
            .status(400)
            .send({ error: { code: "BAD_REQUEST", message: "Client not found in this organization" } });
      }
      const [project] = await db
        .insert(projects)
        .values({
          orgId: request.params.orgId,
          name: body.name,
          description: body.description ?? null,
          clientId: body.clientId ?? null,
        })
        .returning();
      return reply.status(201).send({ project });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get<{ Params: { orgId: string } }>("/api/organizations/:orgId/projects", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      await requireOrgAccess(db, auth, request.params.orgId);
      const rows = await db
        .select()
        .from(projects)
        .where(eq(projects.orgId, request.params.orgId))
        .orderBy(desc(projects.createdAt));
      return reply.send({ projects: rows });
    } catch (error) {
      sendError(reply, error);
    }
  });

  /* ------------------------------- API keys ----------------------------- */

  app.post<{ Params: { orgId: string } }>("/api/organizations/:orgId/api-keys", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      checkCsrf(request, auth);
      await requireOrgAccess(db, auth, request.params.orgId, "admin");
      const body = createApiKeySchema.parse(request.body);
      const rawKey = `fc_${crypto.randomBytes(32).toString("base64url")}`;
      const [key] = await db
        .insert(apiKeys)
        .values({
          orgId: request.params.orgId,
          userId: auth.user.id,
          name: body.name,
          keyHash: sha256Hex(rawKey),
          prefix: rawKey.slice(0, 10),
          expiresAt: body.expiresInDays ? new Date(Date.now() + body.expiresInDays * 86400000) : null,
        })
        .returning();
      await deps.audit({
        orgId: request.params.orgId,
        userId: auth.user.id,
        action: "apikey.create",
        targetType: "api_key",
        targetId: key?.id,
        ip: request.ip,
      });
      if (!key) throw new Error("API key creation failed");
      // Return the raw key once, but never expose its stored hash.
      const { keyHash: _keyHash, ...safeKey } = key;
      return reply.status(201).send({ apiKey: safeKey, key: rawKey });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get<{ Params: { orgId: string } }>("/api/organizations/:orgId/api-keys", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      await requireOrgAccess(db, auth, request.params.orgId);
      const rows = await db
        .select({
          id: apiKeys.id,
          name: apiKeys.name,
          prefix: apiKeys.prefix,
          lastUsedAt: apiKeys.lastUsedAt,
          expiresAt: apiKeys.expiresAt,
          revokedAt: apiKeys.revokedAt,
          createdAt: apiKeys.createdAt,
        })
        .from(apiKeys)
        .where(and(eq(apiKeys.orgId, request.params.orgId), isNull(apiKeys.revokedAt)))
        .orderBy(desc(apiKeys.createdAt));
      return reply.send({ apiKeys: rows });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.delete<{ Params: { orgId: string; keyId: string } }>(
    "/api/organizations/:orgId/api-keys/:keyId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "admin");
        const rows = await db
          .select()
          .from(apiKeys)
          .where(and(eq(apiKeys.id, request.params.keyId), eq(apiKeys.orgId, request.params.orgId)))
          .limit(1);
        if (!rows[0]) throw notFound("API key not found");
        await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, request.params.keyId));
        await deps.audit({
          orgId: request.params.orgId,
          userId: auth.user.id,
          action: "apikey.revoke",
          targetType: "api_key",
          targetId: request.params.keyId,
          ip: request.ip,
        });
        return reply.send({ ok: true });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );
}
