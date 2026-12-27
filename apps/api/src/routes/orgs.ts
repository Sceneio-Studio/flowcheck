import { and, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { organizationMembers, organizations, users } from "@flowcheck/database";
import { createOrganizationSchema, inviteMemberSchema, updateOrganizationSchema } from "@flowcheck/shared";
import { authenticate, checkCsrf, requireOrgAccess } from "../auth.js";
import { conflict, notFound, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

export async function orgRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db } = deps;

  app.post("/api/organizations", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const auth = await authenticate(db, request);
      checkCsrf(request, auth);
      const body = createOrganizationSchema.parse(request.body);
      const existing = await db
        .select()
        .from(organizations)
        .where(eq(organizations.slug, body.slug))
        .limit(1);
      if (existing.length > 0) throw conflict("An organization with this slug already exists");
      const [org] = await db.insert(organizations).values({ name: body.name, slug: body.slug }).returning();
      if (!org) throw new Error("organization creation failed");
      await db.insert(organizationMembers).values({ orgId: org.id, userId: auth.user.id, role: "owner" });
      await deps.audit({
        orgId: org.id,
        userId: auth.user.id,
        action: "org.create",
        targetType: "organization",
        targetId: org.id,
        ip: request.ip,
      });
      return reply.status(201).send({ organization: org, role: "owner" });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get("/api/organizations", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const auth = await authenticate(db, request);
      const rows = await db
        .select({
          id: organizations.id,
          name: organizations.name,
          slug: organizations.slug,
          role: organizationMembers.role,
          createdAt: organizations.createdAt,
        })
        .from(organizationMembers)
        .innerJoin(organizations, eq(organizationMembers.orgId, organizations.id))
        .where(eq(organizationMembers.userId, auth.user.id));
      return reply.send({ organizations: rows });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get<{ Params: { orgId: string } }>("/api/organizations/:orgId", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      const role = await requireOrgAccess(db, auth, request.params.orgId);
      const rows = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, request.params.orgId))
        .limit(1);
      const org = rows[0];
      if (!org) throw notFound("Organization not found");
      return reply.send({ organization: org, role });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.patch<{ Params: { orgId: string } }>("/api/organizations/:orgId", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      checkCsrf(request, auth);
      await requireOrgAccess(db, auth, request.params.orgId, "admin");
      const body = updateOrganizationSchema.parse(request.body);
      const [org] = await db
        .update(organizations)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(organizations.id, request.params.orgId))
        .returning();
      if (!org) throw notFound("Organization not found");
      return reply.send({ organization: org });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get<{ Params: { orgId: string } }>("/api/organizations/:orgId/members", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      await requireOrgAccess(db, auth, request.params.orgId);
      const rows = await db
        .select({
          id: organizationMembers.id,
          userId: organizationMembers.userId,
          role: organizationMembers.role,
          email: users.email,
          name: users.name,
          createdAt: organizationMembers.createdAt,
        })
        .from(organizationMembers)
        .innerJoin(users, eq(organizationMembers.userId, users.id))
        .where(eq(organizationMembers.orgId, request.params.orgId));
      return reply.send({ members: rows });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post<{ Params: { orgId: string } }>("/api/organizations/:orgId/members", async (request, reply) => {
    try {
      const auth = await authenticate(db, request);
      checkCsrf(request, auth);
      await requireOrgAccess(db, auth, request.params.orgId, "admin");
      const body = inviteMemberSchema.parse(request.body);
      const email = body.email.toLowerCase();
      const userRows = await db.select().from(users).where(eq(users.email, email)).limit(1);
      const user = userRows[0];
      if (!user) {
        return reply.status(404).send({
          error: {
            code: "USER_NOT_FOUND",
            message:
              "No account exists for this email. Invitations for unregistered users are not yet supported.",
          },
        });
      }
      const existing = await db
        .select()
        .from(organizationMembers)
        .where(
          and(eq(organizationMembers.orgId, request.params.orgId), eq(organizationMembers.userId, user.id)),
        )
        .limit(1);
      if (existing.length > 0) throw conflict("User is already a member");
      const [member] = await db
        .insert(organizationMembers)
        .values({ orgId: request.params.orgId, userId: user.id, role: body.role })
        .returning();
      await deps.audit({
        orgId: request.params.orgId,
        userId: auth.user.id,
        action: "org.member_add",
        targetType: "user",
        targetId: user.id,
        ip: request.ip,
      });
      return reply.status(201).send({ member });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.delete<{ Params: { orgId: string; userId: string } }>(
    "/api/organizations/:orgId/members/:userId",
    async (request, reply) => {
      try {
        const auth = await authenticate(db, request);
        checkCsrf(request, auth);
        await requireOrgAccess(db, auth, request.params.orgId, "admin");
        if (request.params.userId === auth.user.id) {
          return reply
            .status(400)
            .send({ error: { code: "BAD_REQUEST", message: "You cannot remove yourself" } });
        }
        await db
          .delete(organizationMembers)
          .where(
            and(
              eq(organizationMembers.orgId, request.params.orgId),
              eq(organizationMembers.userId, request.params.userId),
            ),
          );
        await deps.audit({
          orgId: request.params.orgId,
          userId: auth.user.id,
          action: "org.member_remove",
          targetType: "user",
          targetId: request.params.userId,
          ip: request.ip,
        });
        return reply.send({ ok: true });
      } catch (error) {
        sendError(reply, error);
      }
    },
  );
}
