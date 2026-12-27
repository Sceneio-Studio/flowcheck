import crypto from "node:crypto";
import { and, desc, eq, lt } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { executionResults, shareLinks, testExecutions, websites } from "@flowcheck/database";
import { sha256Hex } from "@flowcheck/notifications";
import { createShareLinkSchema } from "@flowcheck/shared";
import { authenticate, checkCsrf, requireOrgAccess } from "../auth.js";
import { notFound, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

/** Plain-language explanation of a failed check for business users. */
function withoutUrlCredentials(value: string): string {
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    return value;
  }
}

export function explainFailure(checkName: string, message: string): string {
  const explanations: Record<string, string> = {
    http: "Your website did not respond correctly. Visitors may see an error page.",
    ssl: "Your website's security certificate has a problem. Browsers may show a security warning.",
    links: "Some links on your website are broken. Visitors clicking them will reach an error page.",
    seo: "Search engines may have difficulty understanding this page.",
    lighthouse: "The page loads slowly or has quality issues that affect visitors.",
    journey: "An automated visitor journey failed. Something on the page did not work as expected.",
  };
  return `${explanations[checkName] ?? "A check failed."} Details: ${message}`;
}

export async function reportRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db } = deps;

  /* ----------------------- business summary report ---------------------- */

  app.get<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/reports/website/:websiteId/summary",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        const websiteRows = await db
          .select()
          .from(websites)
          .where(and(eq(websites.id, request.params.websiteId), eq(websites.orgId, request.params.orgId)))
          .limit(1);
        const website = websiteRows[0];
        if (!website) throw notFound("Website not found");

        const recent = await db
          .select()
          .from(testExecutions)
          .where(and(eq(testExecutions.websiteId, website.id), eq(testExecutions.orgId, website.orgId)))
          .orderBy(desc(testExecutions.createdAt))
          .limit(50);
        const latestByType = new Map<string, (typeof recent)[number]>();
        for (const execution of recent) {
          if (!latestByType.has(execution.type)) latestByType.set(execution.type, execution);
        }
        const failedChecks: { type: string; message: string; explanation: string; at: Date }[] = [];
        for (const execution of latestByType.values()) {
          if (execution.status === "failed" || execution.status === "error") {
            failedChecks.push({
              type: execution.type,
              message: execution.errorMessage ?? "Check failed",
              explanation: explainFailure(execution.type, execution.errorMessage ?? "Check failed"),
              at: execution.createdAt,
            });
          }
        }
        const history = recent.slice(0, 20).map((e) => ({
          id: e.id,
          type: e.type,
          status: e.status,
          createdAt: e.createdAt,
          durationMs: e.durationMs,
        }));
        const passRate =
          recent.length === 0
            ? null
            : Math.round((recent.filter((e) => e.status === "passed").length / recent.length) * 100);
        return reply.send({
          website: {
            id: website.id,
            name: website.name,
            url: withoutUrlCredentials(website.url),
            status: website.status,
          },
          condition:
            failedChecks.length === 0
              ? recent.length === 0
                ? "No checks have run yet."
                : "All recent checks passed."
              : `${failedChecks.length} check(s) need attention.`,
          failedChecks,
          passRate,
          history,
        });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* ------------------------ developer report --------------------------- */

  app.get<{ Params: { orgId: string; executionId: string } }>(
    "/api/organizations/:orgId/reports/execution/:executionId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        const rows = await db
          .select()
          .from(testExecutions)
          .where(
            and(
              eq(testExecutions.id, request.params.executionId),
              eq(testExecutions.orgId, request.params.orgId),
            ),
          )
          .limit(1);
        const execution = rows[0];
        if (!execution) throw notFound("Execution not found");
        const results = await db
          .select()
          .from(executionResults)
          .where(eq(executionResults.executionId, execution.id));
        return reply.send({ execution, results });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* ---------------------------- share links ----------------------------- */

  app.post<{ Params: { executionId: string } }>(
    "/api/executions/:executionId/share",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        const rows = await db
          .select()
          .from(testExecutions)
          .where(eq(testExecutions.id, request.params.executionId))
          .limit(1);
        const execution = rows[0];
        if (!execution) throw notFound("Execution not found");
        await requireOrgAccess(db, auth, execution.orgId, "member");
        const body = createShareLinkSchema.parse(request.body ?? {});
        const token = crypto.randomBytes(24).toString("base64url");
        const expiresAt = body.expiresInDays ? new Date(Date.now() + body.expiresInDays * 86400000) : null;
        const [link] = await db
          .insert(shareLinks)
          .values({
            orgId: execution.orgId,
            executionId: execution.id,
            tokenHash: sha256Hex(token),
            expiresAt,
          })
          .returning();
        if (!link) throw new Error("Share link creation failed");
        // Raw token returned exactly once; never return its stored hash.
        const { tokenHash: _tokenHash, ...safeLink } = link;
        return reply.status(201).send({ shareLink: safeLink, token, url: `/public/reports/${token}` });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* ------------------------- public report view ------------------------- */

  app.get<{ Params: { token: string } }>("/api/public/reports/:token", async (request, reply) => {
    try {
      const rows = await db
        .select()
        .from(shareLinks)
        .where(eq(shareLinks.tokenHash, sha256Hex(request.params.token)))
        .limit(1);
      const link = rows[0];
      if (!link || (link.expiresAt && link.expiresAt <= new Date())) {
        return reply
          .status(404)
          .send({ error: { code: "NOT_FOUND", message: "Report not found or expired" } });
      }
      const execRows = await db
        .select()
        .from(testExecutions)
        .where(and(eq(testExecutions.id, link.executionId), eq(testExecutions.orgId, link.orgId)))
        .limit(1);
      const execution = execRows[0];
      if (!execution) throw notFound("Execution not found");
      const results = await db
        .select()
        .from(executionResults)
        .where(eq(executionResults.executionId, execution.id));
      const websiteRows = await db
        .select()
        .from(websites)
        .where(and(eq(websites.id, execution.websiteId), eq(websites.orgId, link.orgId)))
        .limit(1);
      return reply.send({
        execution: {
          id: execution.id,
          type: execution.type,
          status: execution.status,
          errorMessage: execution.errorMessage,
          startedAt: execution.startedAt,
          finishedAt: execution.finishedAt,
          durationMs: execution.durationMs,
          createdAt: execution.createdAt,
        },
        results: results.map((result) => ({
          checkName: result.checkName,
          status: result.status,
          message: result.message,
          durationMs: result.durationMs,
        })),
        website: websiteRows[0]
          ? { name: websiteRows[0].name, url: withoutUrlCredentials(websiteRows[0].url) }
          : null,
      });
    } catch (error) {
      sendError(reply, error);
    }
  });

  // Prune expired share links opportunistically (called by worker too).
  void lt;
}
