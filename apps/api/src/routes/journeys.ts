import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { browserJourneys, testExecutions, testSuites, websites } from "@flowcheck/database";
import {
  createJourneySchema,
  createSuiteSchema,
  journeyStepSchema,
  updateJourneySchema,
} from "@flowcheck/shared";
import { authenticate, checkCsrf, requireOrgAccess } from "../auth.js";
import { badRequest, notFound, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

async function getWebsiteOr404(db: AppDeps["db"], orgId: string, websiteId: string) {
  const rows = await db
    .select()
    .from(websites)
    .where(and(eq(websites.id, websiteId), eq(websites.orgId, orgId)))
    .limit(1);
  const website = rows[0];
  if (!website) throw notFound("Website not found");
  return website;
}

function recorderContext(orgId: unknown, websiteId: unknown): { orgId: string; websiteId: string } {
  if (typeof orgId !== "string" || !orgId || typeof websiteId !== "string" || !websiteId) {
    throw badRequest("Organization and website context are required");
  }
  return { orgId, websiteId };
}

async function validateSuiteScope(
  db: AppDeps["db"],
  websiteId: string,
  suiteId: string | null | undefined,
): Promise<void> {
  if (!suiteId) return;
  const rows = await db
    .select({ id: testSuites.id })
    .from(testSuites)
    .where(and(eq(testSuites.id, suiteId), eq(testSuites.websiteId, websiteId)))
    .limit(1);
  if (!rows[0]) throw badRequest("Invalid suite for this website");
}

export async function journeyRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db } = deps;

  /* ------------------------------- suites ------------------------------ */

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/suites",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const body = createSuiteSchema.parse(request.body);
        const [suite] = await db
          .insert(testSuites)
          .values({
            websiteId: request.params.websiteId,
            name: body.name,
            description: body.description ?? null,
          })
          .returning();
        return reply.status(201).send({ suite });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/suites",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const rows = await db
          .select()
          .from(testSuites)
          .where(eq(testSuites.websiteId, request.params.websiteId))
          .orderBy(desc(testSuites.createdAt));
        return reply.send({ suites: rows });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* ------------------------------ journeys ----------------------------- */

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/journeys",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const body = createJourneySchema.parse(request.body);
        await validateSuiteScope(db, request.params.websiteId, body.suiteId);
        const [journey] = await db
          .insert(browserJourneys)
          .values({
            websiteId: request.params.websiteId,
            suiteId: body.suiteId ?? null,
            createdBy: auth.user.id,
            name: body.name,
            definition: body.definition as unknown as Record<string, unknown>,
          })
          .returning();
        await deps.audit({
          orgId: request.params.orgId,
          userId: auth.user.id,
          action: "journey.create",
          targetType: "journey",
          targetId: journey?.id,
          ip: request.ip,
        });
        return reply.status(201).send({ journey });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/journeys",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const rows = await db
          .select()
          .from(browserJourneys)
          .where(eq(browserJourneys.websiteId, request.params.websiteId))
          .orderBy(desc(browserJourneys.updatedAt));
        return reply.send({ journeys: rows });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string; websiteId: string; journeyId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/journeys/:journeyId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const rows = await db
          .select()
          .from(browserJourneys)
          .where(
            and(
              eq(browserJourneys.id, request.params.journeyId),
              eq(browserJourneys.websiteId, request.params.websiteId),
            ),
          )
          .limit(1);
        const journey = rows[0];
        if (!journey) throw notFound("Journey not found");
        return reply.send({ journey });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.patch<{ Params: { orgId: string; websiteId: string; journeyId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/journeys/:journeyId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const body = updateJourneySchema.parse(request.body);
        const existing = await db
          .select()
          .from(browserJourneys)
          .where(
            and(
              eq(browserJourneys.id, request.params.journeyId),
              eq(browserJourneys.websiteId, request.params.websiteId),
            ),
          )
          .limit(1);
        const journey = existing[0];
        if (!journey) throw notFound("Journey not found");
        const [updated] = await db
          .update(browserJourneys)
          .set({
            ...(body.name ? { name: body.name } : {}),
            ...(body.definition
              ? {
                  definition: body.definition as unknown as Record<string, unknown>,
                  version: journey.version + 1,
                }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(browserJourneys.id, journey.id))
          .returning();
        return reply.send({ journey: updated });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.delete<{ Params: { orgId: string; websiteId: string; journeyId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/journeys/:journeyId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        await db
          .delete(browserJourneys)
          .where(
            and(
              eq(browserJourneys.id, request.params.journeyId),
              eq(browserJourneys.websiteId, request.params.websiteId),
            ),
          );
        return reply.send({ ok: true });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.post<{ Params: { orgId: string; websiteId: string; journeyId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/journeys/:journeyId/run",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        const website = await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const rows = await db
          .select()
          .from(browserJourneys)
          .where(
            and(eq(browserJourneys.id, request.params.journeyId), eq(browserJourneys.websiteId, website.id)),
          )
          .limit(1);
        const journey = rows[0];
        if (!journey) throw notFound("Journey not found");
        const [execution] = await db
          .insert(testExecutions)
          .values({
            orgId: request.params.orgId,
            websiteId: website.id,
            journeyId: journey.id,
            type: "journey",
            triggeredByUserId: auth.viaApiKey ? null : auth.user.id,
            triggeredByApiKeyId: auth.viaApiKey ? (auth.apiKeyId ?? null) : null,
          })
          .returning();
        if (!execution) throw new Error("execution creation failed");
        await deps.queue.enqueue({ kind: "journey", executionId: execution.id });
        return reply.status(202).send({ execution });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* --------------------------- recorder proxy -------------------------- */
  // The browser session lives in the worker process; the API proxies
  // recorder commands over an internal, token-protected HTTP channel.

  async function recorderCall(
    path: string,
    method: string,
    context: { orgId: string; websiteId: string },
    body?: unknown,
  ): Promise<unknown> {
    if (!deps.workerInternalUrl) {
      throw Object.assign(new Error("Recorder worker is not configured"), { statusCode: 503 });
    }
    const res = await fetch(`${deps.workerInternalUrl}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Token": deps.workerInternalToken,
        "X-Flowcheck-Org-Id": context.orgId,
        "X-Flowcheck-Website-Id": context.websiteId,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw Object.assign(new Error((data.error as string) ?? `Recorder error (${res.status})`), {
        statusCode: res.status,
      });
    }
    return data;
  }

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/recorder/sessions",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        const website = await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const body = request.body as { url?: string };
        const url = body.url ?? website.url;
        const context = { orgId: request.params.orgId, websiteId: request.params.websiteId };
        const state = await recorderCall("/recorder/sessions", "POST", context, {
          url,
          ...context,
        });
        return reply.status(201).send({ state });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{
    Params: { sessionId: string };
    Querystring: { orgId: string; websiteId: string };
  }>("/api/recorder/sessions/:sessionId", async (request, reply) => {
    try {
      const context = recorderContext(request.query.orgId, request.query.websiteId);
      const auth = await authenticate(db, request);
      await requireOrgAccess(db, auth, context.orgId, "member");
      const state = await recorderCall(`/recorder/sessions/${request.params.sessionId}`, "GET", context);
      return reply.send({ state });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post<{ Params: { sessionId: string } }>(
    "/api/recorder/sessions/:sessionId/click",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        const body = request.body as {
          orgId: string;
          websiteId: string;
          x: number;
          y: number;
          mode?: "click" | "fill";
          value?: string;
        };
        const context = recorderContext(body.orgId, body.websiteId);
        await requireOrgAccess(db, auth, context.orgId, "member");
        const state = await recorderCall(
          `/recorder/sessions/${request.params.sessionId}/click`,
          "POST",
          context,
          { x: body.x, y: body.y, mode: body.mode, value: body.value },
        );
        return reply.send({ state });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.post<{ Params: { sessionId: string } }>(
    "/api/recorder/sessions/:sessionId/steps",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        const body = request.body as { orgId: string; websiteId: string; step: unknown };
        const context = recorderContext(body.orgId, body.websiteId);
        await requireOrgAccess(db, auth, context.orgId, "member");
        const step = journeyStepSchema.parse(body.step);
        const state = await recorderCall(
          `/recorder/sessions/${request.params.sessionId}/steps`,
          "POST",
          context,
          { step },
        );
        return reply.send({ state });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.delete<{
    Params: { sessionId: string; index: string };
    Querystring: { orgId: string; websiteId: string };
  }>("/api/recorder/sessions/:sessionId/steps/:index", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      checkCsrf(request, auth);
      const context = recorderContext(request.query.orgId, request.query.websiteId);
      await requireOrgAccess(db, auth, context.orgId, "member");
      const state = await recorderCall(
        `/recorder/sessions/${request.params.sessionId}/steps/${request.params.index}`,
        "DELETE",
        context,
      );
      return reply.send({ state });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post<{ Params: { sessionId: string } }>(
    "/api/recorder/sessions/:sessionId/save",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        const body = request.body as { orgId: string; websiteId: string; name: string; suiteId?: string };
        const context = recorderContext(body.orgId, body.websiteId);
        await requireOrgAccess(db, auth, context.orgId, "member");
        await getWebsiteOr404(db, context.orgId, context.websiteId);
        await validateSuiteScope(db, context.websiteId, body.suiteId);
        const data = (await recorderCall(
          `/recorder/sessions/${request.params.sessionId}/definition`,
          "GET",
          context,
        )) as {
          definition: { version: 1; steps: unknown[] };
        };
        const [journey] = await db
          .insert(browserJourneys)
          .values({
            websiteId: body.websiteId,
            suiteId: body.suiteId ?? null,
            createdBy: auth.user.id,
            name: body.name,
            definition: data.definition as unknown as Record<string, unknown>,
          })
          .returning();
        await recorderCall(`/recorder/sessions/${request.params.sessionId}`, "DELETE", context).catch(
          () => undefined,
        );
        return reply.status(201).send({ journey });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );
}
