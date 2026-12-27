import crypto from "node:crypto";
import Fastify, { type FastifyInstance, type FastifyRequest, type FastifyReply } from "fastify";
import { RecorderSession, type RecorderState } from "@flowcheck/browser-engine";
import { journeyStepSchema } from "@flowcheck/shared";

interface RecorderEntry {
  session: RecorderSession;
  orgId: string;
  websiteId: string;
  createdAt: Date;
}

export interface RecorderServiceOptions {
  token: string;
  allowPrivate?: boolean;
  chromiumExecutablePath?: string;
  allowFormSubmission?: boolean;
}

/**
 * Internal-only recorder HTTP service. It is bound to the worker, not the
 * public API, and every request must present the worker token. No arbitrary
 * JavaScript is accepted: steps are validated by the shared Zod schema.
 */
export async function buildRecorderService(options: RecorderServiceOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const sessions = new Map<string, RecorderEntry>();

  app.addHook("preHandler", async (request, reply) => {
    if (request.headers["x-worker-token"] !== options.token) {
      return reply.status(401).send({ error: "Invalid worker token" });
    }
  });

  app.get("/health", async () => ({ status: "ok", service: "flowcheck-recorder", sessions: sessions.size }));

  app.post<{ Body: { url: string; orgId: string; websiteId: string } }>(
    "/recorder/sessions",
    async (request, reply) => {
      try {
        const { orgId, websiteId } = request.body;
        if (!orgId || !websiteId) {
          return reply.status(400).send({ error: "Organization and website context are required" });
        }
        const url = new URL(request.body.url);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          return reply.status(400).send({ error: "Only HTTP and HTTPS recorder targets are allowed" });
        }
        const sessionId = crypto.randomUUID();
        const session = new RecorderSession(sessionId);
        // The browser engine reads the same Playwright executable setting as
        // journey runs when CHROMIUM_EXECUTABLE_PATH is supplied through env.
        const state = await session.start(
          url.toString(),
          options.allowPrivate,
          options.allowFormSubmission ?? false,
          options.chromiumExecutablePath,
        );
        sessions.set(sessionId, { session, orgId, websiteId, createdAt: new Date() });
        // Do not retain sessions indefinitely.
        setTimeout(
          () => {
            const entry = sessions.get(sessionId);
            if (entry && Date.now() - entry.createdAt.getTime() > 30 * 60 * 1000) {
              void entry.session.stop();
              sessions.delete(sessionId);
            }
          },
          31 * 60 * 1000,
        ).unref();
        return reply.status(201).send({ state });
      } catch (error) {
        return reply
          .status(400)
          .send({ error: error instanceof Error ? error.message : "Could not start recorder" });
      }
    },
  );

  function entryFor(request: FastifyRequest, reply: FastifyReply): RecorderEntry | null {
    const sessionId = (request.params as { sessionId: string }).sessionId;
    const entry = sessions.get(sessionId);
    if (!entry) {
      void reply.status(404).send({ error: "Recorder session not found" });
      return null;
    }
    const orgId = request.headers["x-flowcheck-org-id"];
    const websiteId = request.headers["x-flowcheck-website-id"];
    if (orgId !== entry.orgId || websiteId !== entry.websiteId) {
      // Do not reveal whether another tenant's session exists.
      void reply.status(404).send({ error: "Recorder session not found" });
      return null;
    }
    return entry;
  }

  app.get<{ Params: { sessionId: string } }>("/recorder/sessions/:sessionId", async (request, reply) => {
    const entry = entryFor(request, reply);
    if (!entry) return;
    try {
      return { state: (await entry.session.snapshot()) as RecorderState };
    } catch (error) {
      return reply
        .status(409)
        .send({ error: error instanceof Error ? error.message : "Recorder unavailable" });
    }
  });

  app.post<{
    Params: { sessionId: string };
    Body: { x: number; y: number; mode?: "click" | "fill"; value?: string };
  }>("/recorder/sessions/:sessionId/click", async (request, reply) => {
    const entry = entryFor(request, reply);
    if (!entry) return;
    try {
      const { x, y, mode = "click", value = "" } = request.body;
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > 1280 || y > 800) {
        return reply.status(400).send({ error: "Invalid screenshot coordinates" });
      }
      const state =
        mode === "fill" ? await entry.session.fillAt(x, y, value) : await entry.session.clickAt(x, y);
      return { state };
    } catch (error) {
      return reply
        .status(400)
        .send({ error: error instanceof Error ? error.message : "Recorder action failed" });
    }
  });

  app.post<{ Params: { sessionId: string }; Body: { step: unknown } }>(
    "/recorder/sessions/:sessionId/steps",
    async (request, reply) => {
      const entry = entryFor(request, reply);
      if (!entry) return;
      try {
        const step = journeyStepSchema.parse(request.body.step);
        return { state: await entry.session.addStep(step) };
      } catch (error) {
        return reply
          .status(400)
          .send({ error: error instanceof Error ? error.message : "Invalid journey step" });
      }
    },
  );

  app.delete<{ Params: { sessionId: string; index: string } }>(
    "/recorder/sessions/:sessionId/steps/:index",
    async (request, reply) => {
      const entry = entryFor(request, reply);
      if (!entry) return;
      try {
        const index = Number(request.params.index);
        if (!Number.isInteger(index)) return reply.status(400).send({ error: "Invalid step index" });
        return { state: await entry.session.deleteStep(index) };
      } catch (error) {
        return reply
          .status(400)
          .send({ error: error instanceof Error ? error.message : "Could not delete step" });
      }
    },
  );

  app.get<{ Params: { sessionId: string } }>(
    "/recorder/sessions/:sessionId/definition",
    async (request, reply) => {
      const entry = entryFor(request, reply);
      if (!entry) return;
      return { definition: entry.session.definition() };
    },
  );

  app.delete<{ Params: { sessionId: string } }>("/recorder/sessions/:sessionId", async (request, reply) => {
    const entry = entryFor(request, reply);
    if (!entry) return;
    await entry.session.stop();
    sessions.delete(request.params.sessionId);
    return { ok: true };
  });

  app.addHook("onClose", async () => {
    await Promise.all([...sessions.values()].map((entry) => entry.session.stop()));
    sessions.clear();
  });
  return app;
}
