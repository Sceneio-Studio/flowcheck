import fs from "node:fs/promises";
import path from "node:path";
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { executionResults, screenshots, testExecutions, traceArtifacts } from "@flowcheck/database";
import { paginationQuerySchema } from "@flowcheck/shared";
import { authenticate, checkCsrf, requireOrgAccess } from "../auth.js";
import { notFound, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

async function getExecutionOr404(db: AppDeps["db"], executionId: string) {
  const rows = await db.select().from(testExecutions).where(eq(testExecutions.id, executionId)).limit(1);
  const execution = rows[0];
  if (!execution) throw notFound("Execution not found");
  return execution;
}

export async function executionRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db, config } = deps;

  app.get<{ Params: { orgId: string }; Querystring: Record<string, string> }>(
    "/api/organizations/:orgId/executions",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        const query = paginationQuerySchema.parse(request.query);
        const conditions = [eq(testExecutions.orgId, request.params.orgId)];
        if (request.query.websiteId) conditions.push(eq(testExecutions.websiteId, request.query.websiteId));
        if (request.query.status) conditions.push(eq(testExecutions.status, request.query.status as never));
        const rows = await db
          .select()
          .from(testExecutions)
          .where(and(...conditions))
          .orderBy(desc(testExecutions.createdAt))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize);
        const total = await db
          .select({ id: testExecutions.id })
          .from(testExecutions)
          .where(and(...conditions));
        return reply.send({
          data: rows,
          pagination: {
            page: query.page,
            pageSize: query.pageSize,
            total: total.length,
            totalPages: Math.max(1, Math.ceil(total.length / query.pageSize)),
          },
        });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { executionId: string } }>("/api/executions/:executionId", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      const execution = await getExecutionOr404(db, request.params.executionId);
      await requireOrgAccess(db, auth, execution.orgId);
      const results = await db
        .select()
        .from(executionResults)
        .where(eq(executionResults.executionId, execution.id))
        .orderBy(executionResults.createdAt);
      const shots = await db.select().from(screenshots).where(eq(screenshots.executionId, execution.id));
      const traces = await db
        .select()
        .from(traceArtifacts)
        .where(eq(traceArtifacts.executionId, execution.id));
      return reply.send({ execution, results, screenshots: shots, traces });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post<{ Params: { executionId: string } }>(
    "/api/executions/:executionId/cancel",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        const execution = await getExecutionOr404(db, request.params.executionId);
        await requireOrgAccess(db, auth, execution.orgId, "member");
        checkCsrf(request, auth);
        if (execution.status !== "queued") {
          return reply.status(409).send({
            error: {
              code: "NOT_CANCELLABLE",
              message: `Only queued executions can be cancelled (current: ${execution.status})`,
            },
          });
        }
        const [updated] = await db
          .update(testExecutions)
          .set({ status: "cancelled", finishedAt: new Date() })
          .where(eq(testExecutions.id, execution.id))
          .returning();
        return reply.send({ execution: updated });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { executionId: string; screenshotId: string } }>(
    "/api/executions/:executionId/screenshots/:screenshotId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        const execution = await getExecutionOr404(db, request.params.executionId);
        await requireOrgAccess(db, auth, execution.orgId);
        const rows = await db
          .select()
          .from(screenshots)
          .where(
            and(eq(screenshots.id, request.params.screenshotId), eq(screenshots.executionId, execution.id)),
          )
          .limit(1);
        const shot = rows[0];
        if (!shot) throw notFound("Screenshot not found");
        const file = await readArtifact(config.ARTIFACT_DIR, shot.artifactPath);
        reply.header("Content-Type", shot.contentType);
        reply.header("Content-Disposition", `inline; filename="screenshot.png"`);
        return reply.send(file);
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { executionId: string } }>(
    "/api/executions/:executionId/trace",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        const execution = await getExecutionOr404(db, request.params.executionId);
        await requireOrgAccess(db, auth, execution.orgId);
        const rows = await db
          .select()
          .from(traceArtifacts)
          .where(eq(traceArtifacts.executionId, execution.id))
          .limit(1);
        const trace = rows[0];
        if (!trace) throw notFound("Trace not found");
        const file = await readArtifact(config.ARTIFACT_DIR, trace.artifactPath);
        reply.header("Content-Type", "application/zip");
        reply.header("Content-Disposition", `attachment; filename="trace.zip"`);
        return reply.send(file);
      } catch (error) {
        sendError(reply, error);
      }
    },
  );
}

/** Read an artifact file, refusing traversal and symlink escapes. */
async function readArtifact(artifactDir: string, artifactPath: string): Promise<Buffer> {
  const base = path.resolve(artifactDir);
  const resolved = path.resolve(base, artifactPath);
  if (!resolved.startsWith(base + path.sep) && resolved !== base) {
    throw notFound("Artifact not found");
  }
  try {
    const [realBase, realFile] = await Promise.all([fs.realpath(base), fs.realpath(resolved)]);
    if (!realFile.startsWith(realBase + path.sep) && realFile !== realBase) {
      throw notFound("Artifact not found");
    }
    return await fs.readFile(realFile);
  } catch (error) {
    if (error instanceof Error && "statusCode" in error) throw error;
    throw notFound("Artifact file missing");
  }
}
