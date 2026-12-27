#!/usr/bin/env node
/**
 * Dependency-free composite-action entrypoint. It uses Node's built-in fetch
 * and never prints the API key. The action is tested against a local HTTP
 * fixture in tests/integration/github-action.test.ts.
 */
const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required input: ${name}`);
  return value;
};
const apiUrl = required("FLOWCHECK_API_URL").replace(/\/$/, "");
const apiKey = required("FLOWCHECK_API_KEY");
const orgId = required("FLOWCHECK_ORG_ID");
const websiteId = required("FLOWCHECK_WEBSITE_ID");
const journeyId = process.env.FLOWCHECK_JOURNEY_ID;
const type = process.env.FLOWCHECK_CHECK_TYPE || "http";
if (type === "journey" && !journeyId) throw new Error("journey-id is required for journey checks");
let config = {};
try {
  config = JSON.parse(process.env.FLOWCHECK_CONFIG || "{}");
} catch {
  throw new Error("FLOWCHECK_CONFIG must be valid JSON");
}
const endpoint =
  type === "journey"
    ? `${apiUrl}/api/organizations/${orgId}/websites/${websiteId}/journeys/${journeyId}/run`
    : `${apiUrl}/api/organizations/${orgId}/websites/${websiteId}/checks/run`;
const response = await fetch(endpoint, {
  method: "POST",
  headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
  body: JSON.stringify(type === "journey" ? {} : { type, config }),
  signal: AbortSignal.timeout(30_000),
});
const text = await response.text();
let body;
try {
  body = text ? JSON.parse(text) : {};
} catch {
  body = { message: text };
}
if (!response.ok) {
  console.error(body?.error?.message || `FlowCheck API returned HTTP ${response.status}`);
  process.exit(1);
}
console.log(JSON.stringify(body, null, 2));
