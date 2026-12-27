import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { organizationMembers, organizations, sessions, users } from "@flowcheck/database";
import { sha256Hex } from "@flowcheck/notifications";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "@flowcheck/shared";
import {
  authenticate,
  clearSessionCookies,
  createSession,
  hashPassword,
  setSessionCookies,
  verifyPassword,
} from "../auth.js";
import { badRequest, conflict, sendError } from "../errors.js";
import type { AppDeps } from "../deps.js";

function publicUser(user: { id: string; email: string; name: string | null }) {
  return { id: user.id, email: user.email, name: user.name };
}

export async function authRoutes(app: FastifyInstance, deps: AppDeps): Promise<void> {
  const { db, config } = deps;

  app.post("/api/auth/register", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = registerSchema.parse(request.body);
      const email = body.email.toLowerCase();
      const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (existing.length > 0) throw conflict("An account with this email already exists");
      const [user] = await db
        .insert(users)
        .values({ email, passwordHash: hashPassword(body.password), name: body.name ?? null })
        .returning();
      if (!user) throw new Error("user creation failed");
      const { token, csrfToken } = await createSession(db, user.id, request);
      setSessionCookies(reply, token, csrfToken, config.NODE_ENV === "production");
      await deps.audit({ userId: user.id, action: "auth.register", ip: request.ip });
      return reply.status(201).send({ user: publicUser(user), csrfToken });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/auth/login", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = loginSchema.parse(request.body);
      const email = body.email.toLowerCase();
      const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
      const user = rows[0];
      // Constant-ish response: same error for unknown email and wrong password.
      if (!user || !verifyPassword(body.password, user.passwordHash)) {
        return reply.status(401).send({
          error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
        });
      }
      const { token, csrfToken } = await createSession(db, user.id, request);
      setSessionCookies(reply, token, csrfToken, config.NODE_ENV === "production");
      await deps.audit({ userId: user.id, action: "auth.login", ip: request.ip });
      return reply.send({ user: publicUser(user), csrfToken });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/auth/logout", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const token = request.cookies?.["flowcheck_session"];
      if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256Hex(token)));
      clearSessionCookies(reply);
      return reply.send({ ok: true });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get("/api/auth/me", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const auth = await authenticate(db, request);
      const orgs = await db
        .select({
          id: organizations.id,
          name: organizations.name,
          slug: organizations.slug,
          role: organizationMembers.role,
        })
        .from(organizationMembers)
        .innerJoin(organizations, eq(organizationMembers.orgId, organizations.id))
        .where(eq(organizationMembers.userId, auth.user.id));
      return reply.send({ user: auth.user, organizations: orgs });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/auth/forgot-password", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = forgotPasswordSchema.parse(request.body);
      const email = body.email.toLowerCase();
      const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
      const user = rows[0];
      if (user) {
        const token = crypto.randomBytes(32).toString("base64url");
        await db
          .update(users)
          .set({
            passwordResetTokenHash: sha256Hex(token),
            passwordResetExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          })
          .where(eq(users.id, user.id));
        // Email delivery boundary: when SMTP is configured the reset email is
        // sent; otherwise the link is logged server-side only (dev mode).
        const resetUrl = `${config.APP_URL}/reset-password?token=${token}`;
        if (config.SMTP_HOST) {
          const { sendEmail } = await import("@flowcheck/notifications");
          await sendEmail(
            { to: email },
            {
              event: "scheduled_report",
              websiteName: "FlowCheck password reset",
              websiteUrl: resetUrl,
              executionId: "password-reset",
              status: "requested",
              message: "Use this link to reset your password. It expires in 1 hour.",
              occurredAt: new Date().toISOString(),
            },
            {
              host: config.SMTP_HOST,
              port: config.SMTP_PORT,
              user: config.SMTP_USER,
              pass: config.SMTP_PASS,
              from: config.SMTP_FROM,
            },
          );
        } else {
          // Never log the raw reset token or URL. Configure SMTP to deliver
          // the link; the database stores only its SHA-256 hash.
          request.log.info("Password reset requested; SMTP is not configured, so no email was sent");
        }
      }
      // Always return success to avoid account enumeration.
      return reply.send({ ok: true });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/auth/reset-password", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = resetPasswordSchema.parse(request.body);
      const rows = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.passwordResetTokenHash, sha256Hex(body.token)),
            gt(users.passwordResetExpiresAt, new Date()),
          ),
        )
        .limit(1);
      const user = rows[0];
      if (!user)
        return reply
          .status(400)
          .send({ error: { code: "INVALID_TOKEN", message: "Reset token is invalid or expired" } });
      await db
        .update(users)
        .set({
          passwordHash: hashPassword(body.password),
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
        })
        .where(eq(users.id, user.id));
      await db.delete(sessions).where(eq(sessions.userId, user.id));
      await deps.audit({ userId: user.id, action: "auth.password_reset", ip: request.ip });
      return reply.send({ ok: true });
    } catch (error) {
      sendError(reply, error);
    }
  });

  // Keep Zod parse errors as 400s with details.
  app.setErrorHandler((error, _request, reply) => {
    if (error && typeof error === "object" && "issues" in error) {
      void reply.status(400).send({
        error: { code: "VALIDATION_ERROR", message: "Invalid input", details: error },
      });
      return;
    }
    sendError(reply, error);
  });
}

export { badRequest };
