/**
 * Authentication: scrypt password hashing (Node built-in), DB-backed
 * sessions with hashed tokens, secure cookies, CSRF double-submit tokens,
 * and API-key authentication for the CLI / integrations.
 */
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { apiKeys, organizationMembers, sessions, users } from "@flowcheck/database";
import { sha256Hex } from "@flowcheck/notifications";
import type { Database } from "@flowcheck/database";
import { forbidden, unauthorized } from "./errors.js";

export const SESSION_COOKIE = "flowcheck_session";
export const CSRF_COOKIE = "flowcheck_csrf";
export const CSRF_HEADER = "x-csrf-token";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/* ------------------------- password hashing ------------------------- */

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${derived.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, saltB64, hashB64] = stored.split("$");
    if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const actual = crypto.scryptSync(password, salt, expected.length);
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/* ----------------------------- sessions ----------------------------- */

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
}

export interface AuthContext {
  user: SessionUser;
  sessionId: string;
  csrfToken: string;
  viaApiKey: boolean;
  apiKeyId?: string;
  orgId?: string;
}

export async function createSession(
  db: Database,
  userId: string,
  request: FastifyRequest,
): Promise<{ token: string; csrfToken: string }> {
  const token = crypto.randomBytes(32).toString("base64url");
  const csrfToken = crypto.randomBytes(32).toString("base64url");
  await db.insert(sessions).values({
    userId,
    tokenHash: sha256Hex(token),
    csrfTokenHash: sha256Hex(csrfToken),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    userAgent: request.headers["user-agent"] ?? null,
    ipAddress: request.ip,
  });
  return { token, csrfToken };
}

export async function destroySession(db: Database, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256Hex(token)));
}

function setSessionCookies(reply: FastifyReply, token: string, csrfToken: string, secure: boolean): void {
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  reply.setCookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookies(reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE, { path: "/" });
  reply.clearCookie(CSRF_COOKIE, { path: "/" });
}

export { setSessionCookies };

/* --------------------------- authentication -------------------------- */

export async function authenticate(db: Database, request: FastifyRequest): Promise<AuthContext> {
  // 1) API key (Bearer) — used by CLI and integrations.
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const rawKey = authHeader.slice("Bearer ".length).trim();
    if (rawKey) {
      const rows = await db
        .select()
        .from(apiKeys)
        .where(eq(apiKeys.keyHash, sha256Hex(rawKey)))
        .limit(1);
      const key = rows[0];
      if (key && !key.revokedAt && (!key.expiresAt || key.expiresAt > new Date())) {
        const userRows = await db.select().from(users).where(eq(users.id, key.userId)).limit(1);
        const user = userRows[0];
        if (user) {
          await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));
          return {
            user: { id: user.id, email: user.email, name: user.name },
            sessionId: "",
            csrfToken: "",
            viaApiKey: true,
            apiKeyId: key.id,
            orgId: key.orgId,
          };
        }
      }
      throw unauthorized();
    }
  }

  // 2) Session cookie.
  const token = request.cookies?.[SESSION_COOKIE];
  if (!token) throw unauthorized();
  const rows = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, sha256Hex(token)))
    .limit(1);
  const session = rows[0];
  if (!session || session.expiresAt < new Date()) {
    if (session) await db.delete(sessions).where(eq(sessions.id, session.id));
    throw unauthorized();
  }
  const userRows = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  const user = userRows[0];
  if (!user) throw unauthorized();
  return {
    user: { id: user.id, email: user.email, name: user.name },
    sessionId: session.id,
    csrfToken: session.csrfTokenHash,
    viaApiKey: false,
  };
}

/** CSRF check for cookie-authenticated mutations (double-submit token). */
export function checkCsrf(request: FastifyRequest, auth: AuthContext): void {
  if (auth.viaApiKey) return; // API keys are not ambient credentials.
  const headerToken = request.headers[CSRF_HEADER];
  if (typeof headerToken !== "string" || !headerToken) {
    throw forbidden("Missing CSRF token");
  }
  if (sha256Hex(headerToken) !== auth.csrfToken) {
    throw forbidden("Invalid CSRF token");
  }
}

/** Role hierarchy: owner > admin > member > viewer. */
const ROLE_RANK: Record<string, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };

export async function requireOrgAccess(
  db: Database,
  auth: AuthContext,
  orgId: string,
  minRole: "viewer" | "member" | "admin" | "owner" = "viewer",
): Promise<string> {
  // API keys are scoped to a single organization.
  if (auth.viaApiKey && auth.orgId && auth.orgId !== orgId) {
    throw forbidden("API key is not scoped to this organization");
  }
  const rows = await db
    .select()
    .from(organizationMembers)
    .where(eq(organizationMembers.orgId, orgId))
    .limit(1000);
  const membership = rows.find((m) => m.userId === auth.user.id);
  if (!membership) throw forbidden("Not a member of this organization");
  if ((ROLE_RANK[membership.role] ?? 0) < (ROLE_RANK[minRole] ?? 0)) {
    throw forbidden(`Requires ${minRole} role or higher`);
  }
  return membership.role;
}

export async function getUserOrgIds(db: Database, userId: string): Promise<string[]> {
  const rows = await db
    .select({ orgId: organizationMembers.orgId })
    .from(organizationMembers)
    .where(eq(organizationMembers.userId, userId));
  return rows.map((r) => r.orgId);
}
