# Architecture

FlowCheck is a pnpm monorepo. Applications are in `apps/`; reusable engines and adapters are in `packages/`; the GitHub composite action is in `integrations/github/`.

## Request and execution flow

1. The React app in `apps/web` calls the Fastify API in `apps/api`.
2. The API authenticates a database-backed session cookie or an organization-scoped bearer API key. Cookie mutations require the double-submit CSRF token.
3. Website, journey, schedule, notification, report, and organization records are persisted through the Drizzle/node-postgres adapter in `packages/database`.
4. The API enqueues work through `packages/queue`. Production uses BullMQ/Redis; the explicit in-memory adapter is for development and tests.
5. `apps/worker` executes checks and persists results, screenshots, and traces. Browser work never runs in the API process.
6. Reports are derived from persisted execution rows. A share link stores only a hash of its random token; the public report endpoint returns a deliberately reduced representation.

## Tenant boundaries

Organizations own members, API keys, websites, schedules, notifications, and executions. Website and journey lookups include both the expected organization and website where applicable. Recorder sessions are bound in the worker to the organization and website that created them; every proxy command must present that same context. A session ID is a locator, not an authorization credential.

## Browser and network engine

`packages/check-engine` provides SSRF validation, DNS-pinned HTTP fetching, check implementations, Lighthouse, and a loopback-only SSRF proxy. Chromium journeys, recorder sessions, and Lighthouse use the proxy with direct-DNS blackholing. HTTP requests are validated and pinned per request; HTTPS CONNECT tunnels are validated and connected to validated IPs. Webhook delivery uses `safeFetch` and does not follow redirects.

`ALLOW_PRIVATE_TARGETS=true` is an explicit test-network override. It must not be enabled on an untrusted production network.

## Artifacts and data

Screenshots and traces are stored under `ARTIFACT_DIR` and referenced by database rows. Artifact downloads resolve real paths and reject traversal or symlink escapes. PostgreSQL migrations live in `packages/database/migrations`; Redis persistence is required for durable queue operation in a persistent deployment.

## Deployment shape

Compose defines PostgreSQL, Redis, a migration one-shot, API, worker, and nginx/web services. The worker needs Chromium and access to the internal recorder port; the API needs the same worker token and URL. See `docs/SELF_HOSTING.md` for the unverified runtime boundary and operational requirements.
