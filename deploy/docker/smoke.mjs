#!/usr/bin/env node
/**
 * Dependency-free smoke test for the Compose web/API deployment.
 * Uses a disposable account and organization; no external target is contacted.
 */
const baseUrl = (process.env.FLOWCHECK_SMOKE_URL || "http://127.0.0.1:8080").replace(/\/$/, "");
const email = `docker-smoke-${Date.now()}@example.com`;
const password = "docker-smoke-password";

async function request(path, { method = "GET", body, cookie, csrf } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}: ${text}`);
  return { response, data };
}

const health = await request("/api/health");
if (health.data.database !== "up") throw new Error("Database health check did not pass");
const page = await fetch(`${baseUrl}/`);
if (!page.ok || !(await page.text()).includes("FlowCheck")) {
  throw new Error("Web application did not return the FlowCheck page");
}

const registration = await request("/api/auth/register", {
  method: "POST",
  body: { email, password, name: "Docker Smoke" },
});
const sessionCookie = registration.response.headers.get("set-cookie")?.match(/flowcheck_session=[^;]+/)?.[0];
if (!sessionCookie) throw new Error("Registration did not return a session cookie");
const csrf = registration.data.csrfToken;
const organization = await request("/api/organizations", {
  method: "POST",
  cookie: sessionCookie,
  csrf,
  body: { name: "Docker Smoke Org", slug: `docker-smoke-${Date.now()}` },
});
const website = await request(`/api/organizations/${organization.data.organization.id}/websites`, {
  method: "POST",
  cookie: sessionCookie,
  csrf,
  body: { name: "Docker Smoke Website", url: "https://example.com", environment: "test" },
});
console.log(
  JSON.stringify(
    {
      health: health.data,
      organizationId: organization.data.organization.id,
      websiteId: website.data.website.id,
      status: "passed",
    },
    null,
    2,
  ),
);
