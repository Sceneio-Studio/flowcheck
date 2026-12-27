import crypto from "node:crypto";
import dns from "node:dns/promises";
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  checkDefinitions,
  clients,
  domainVerifications,
  environments,
  projects,
  testExecutions,
  websites,
} from "@flowcheck/database";
import { encryptJson, sha256Hex } from "@flowcheck/notifications";
import { safeFetch } from "@flowcheck/check-engine";
import {
  checkDefinitionSchema,
  createEnvironmentSchema,
  createWebsiteSchema,
  paginationQuerySchema,
  runCheckSchema,
  updateWebsiteSchema,
} from "@flowcheck/shared";
import { authenticate, checkCsrf, requireOrgAccess } from "../auth.js";
import { badRequest, notFound, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

function safeWebsite<T extends { verificationTokenHash?: string | null }>(website: T) {
  const { verificationTokenHash: _verificationTokenHash, ...safe } = website;
  return safe;
}

function safeDomainVerification<T extends { tokenHash?: string | null }>(verification: T) {
  const { tokenHash: _tokenHash, ...safe } = verification;
  return safe;
}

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

export async function websiteRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db, config } = deps;

  /* ------------------------------ CRUD ------------------------------ */

  app.post<{ Params: { orgId: string } }>("/api/organizations/:orgId/websites", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      checkCsrf(request, auth);
      await requireOrgAccess(db, auth, request.params.orgId, "member");
      const body = createWebsiteSchema.parse(request.body);
      if (body.projectId) {
        const rows = await db
          .select()
          .from(projects)
          .where(and(eq(projects.id, body.projectId), eq(projects.orgId, request.params.orgId)))
          .limit(1);
        if (!rows[0]) throw badRequest("Project not found in this organization");
      }
      if (body.clientId) {
        const rows = await db
          .select()
          .from(clients)
          .where(and(eq(clients.id, body.clientId), eq(clients.orgId, request.params.orgId)))
          .limit(1);
        if (!rows[0]) throw badRequest("Client not found in this organization");
      }
      const [website] = await db
        .insert(websites)
        .values({
          orgId: request.params.orgId,
          name: body.name,
          url: body.url,
          environment: body.environment,
          projectId: body.projectId ?? null,
          clientId: body.clientId ?? null,
        })
        .returning();
      if (!website) throw new Error("website creation failed");
      await deps.audit({
        orgId: request.params.orgId,
        userId: auth.user.id,
        action: "website.create",
        targetType: "website",
        targetId: website.id,
        ip: request.ip,
      });
      return reply.status(201).send({ website: safeWebsite(website) });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get<{ Params: { orgId: string }; Querystring: Record<string, string> }>(
    "/api/organizations/:orgId/websites",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        const query = paginationQuerySchema.parse(request.query);
        const conditions = [eq(websites.orgId, request.params.orgId)];
        if (request.query.projectId) conditions.push(eq(websites.projectId, request.query.projectId));
        if (request.query.clientId) conditions.push(eq(websites.clientId, request.query.clientId));
        const rows = await db
          .select()
          .from(websites)
          .where(and(...conditions))
          .orderBy(desc(websites.createdAt))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize);
        const totalRows = await db
          .select({ id: websites.id })
          .from(websites)
          .where(and(...conditions));
        return reply.send({
          data: rows.map(safeWebsite),
          pagination: {
            page: query.page,
            pageSize: query.pageSize,
            total: totalRows.length,
            totalPages: Math.max(1, Math.ceil(totalRows.length / query.pageSize)),
          },
        });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        const website = await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const recent = await db
          .select()
          .from(testExecutions)
          .where(and(eq(testExecutions.websiteId, website.id), eq(testExecutions.orgId, website.orgId)))
          .orderBy(desc(testExecutions.createdAt))
          .limit(10);
        return reply.send({ website: safeWebsite(website), recentExecutions: recent });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.patch<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const body = updateWebsiteSchema.parse(request.body);
        const [website] = await db
          .update(websites)
          .set({ ...body, updatedAt: new Date() })
          .where(eq(websites.id, request.params.websiteId))
          .returning();
        return reply.send({ website: website ? safeWebsite(website) : website });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.delete<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "admin");
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        await db.delete(websites).where(eq(websites.id, request.params.websiteId));
        await deps.audit({
          orgId: request.params.orgId,
          userId: auth.user.id,
          action: "website.delete",
          targetType: "website",
          targetId: request.params.websiteId,
          ip: request.ip,
        });
        return reply.send({ ok: true });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* --------------------------- verification -------------------------- */

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/verify",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        const website = await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const token = crypto.randomBytes(24).toString("base64url");
        const hostname = new URL(website.url).hostname;
        const [verification] = await db
          .insert(domainVerifications)
          .values({
            websiteId: website.id,
            method: "meta_tag",
            tokenHash: sha256Hex(token),
            status: "unverified",
          })
          .returning();
        await db
          .update(websites)
          .set({ verificationTokenHash: sha256Hex(token), verificationStatus: "unverified" })
          .where(eq(websites.id, website.id));
        return reply.send({
          verification: verification ? safeDomainVerification(verification) : verification,
          // The raw token is returned once so the owner can place it.
          token,
          instructions: {
            metaTag: `<meta name="flowcheck-verification" content="${token}">`,
            dnsTxt: {
              host: `_flowcheck.${hostname}`,
              value: token,
            },
          },
        });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/verify/check",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        const website = await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        if (!website.verificationTokenHash) {
          return reply
            .status(400)
            .send({ error: { code: "NO_VERIFICATION", message: "Start verification first" } });
        }
        const hostname = new URL(website.url).hostname;
        let verified = false;
        let method: string | null = null;

        // Method 1: DNS TXT record at _flowcheck.<host>
        try {
          const records = await dns.resolveTxt(`_flowcheck.${hostname}`);
          const flat = records.flat();
          if (flat.some((r) => sha256Hex(r) === website.verificationTokenHash)) {
            verified = true;
            method = "dns_txt";
          }
        } catch {
          // No TXT record — fall through to meta tag check.
        }

        // Method 2: meta tag on the homepage.
        if (!verified) {
          try {
            const res = await safeFetch(website.url, {
              timeoutMs: 10000,
              allowPrivate: config.ALLOW_PRIVATE_TARGETS,
            });
            const match = res.body.match(
              /<meta[^>]*name\s*=\s*["']flowcheck-verification["'][^>]*content\s*=\s*["']([^"']*)["']/i,
            );
            if (match?.[1] && sha256Hex(match[1]) === website.verificationTokenHash) {
              verified = true;
              method = "meta_tag";
            }
          } catch {
            // Unreachable site — verification fails honestly.
          }
        }

        await db
          .update(websites)
          .set({
            verificationStatus: verified ? "verified" : "failed",
            verifiedAt: verified ? new Date() : null,
            updatedAt: new Date(),
          })
          .where(eq(websites.id, website.id));
        await db
          .update(domainVerifications)
          .set({ status: verified ? "verified" : "failed", verifiedAt: verified ? new Date() : null })
          .where(eq(domainVerifications.websiteId, website.id));
        return reply.send({ verified, method });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* --------------------------- environments -------------------------- */

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/environments",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const body = createEnvironmentSchema.parse(request.body);
        const [env] = await db
          .insert(environments)
          .values({
            orgId: request.params.orgId,
            websiteId: request.params.websiteId,
            name: body.name,
            baseUrl: body.baseUrl,
            isTestEnvironment: body.isTestEnvironment,
            allowFormSubmission: body.allowFormSubmission,
            testCredentialsEncrypted: body.testCredentials
              ? encryptJson(body.testCredentials, config.ENCRYPTION_KEY)
              : null,
          })
          .returning();
        // Never return credentials.
        const { testCredentialsEncrypted: _redacted, ...safe } = env as typeof env & {
          testCredentialsEncrypted?: unknown;
        };
        return reply.status(201).send({ environment: safe });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/environments",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const rows = await db
          .select()
          .from(environments)
          .where(eq(environments.websiteId, request.params.websiteId));
        return reply.send({
          environments: rows.map(({ testCredentialsEncrypted: _r, ...rest }) => rest),
        });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* ------------------------- check definitions ------------------------ */

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/check-definitions",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const body = checkDefinitionSchema.parse(request.body);
        const [definition] = await db
          .insert(checkDefinitions)
          .values({
            websiteId: request.params.websiteId,
            type: body.type,
            config: body.config,
            enabled: body.enabled,
          })
          .returning();
        return reply.status(201).send({ checkDefinition: definition });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  app.get<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/check-definitions",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        await requireOrgAccess(db, auth, request.params.orgId);
        await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const rows = await db
          .select()
          .from(checkDefinitions)
          .where(eq(checkDefinitions.websiteId, request.params.websiteId));
        return reply.send({ checkDefinitions: rows });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );

  /* ------------------------------ run check ---------------------------- */

  app.post<{ Params: { orgId: string; websiteId: string } }>(
    "/api/organizations/:orgId/websites/:websiteId/checks/run",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "member");
        const website = await getWebsiteOr404(db, request.params.orgId, request.params.websiteId);
        const body = runCheckSchema.parse(request.body);
        if (body.type === "journey") {
          throw badRequest("Journey checks require the website journey run endpoint and a journey ID");
        }
        const [execution] = await db
          .insert(testExecutions)
          .values({
            orgId: request.params.orgId,
            websiteId: website.id,
            type: body.type,
            config: body.config,
            triggeredByUserId: auth.viaApiKey ? null : auth.user.id,
            triggeredByApiKeyId: auth.viaApiKey ? (auth.apiKeyId ?? null) : null,
          })
          .returning();
        if (!execution) throw new Error("execution creation failed");
        await deps.queue.enqueue({ kind: "check", executionId: execution.id });
        await deps.audit({
          orgId: request.params.orgId,
          userId: auth.user.id,
          action: "check.run",
          targetType: "execution",
          targetId: execution.id,
          ip: request.ip,
        });
        return reply.status(202).send({ execution });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );
}
