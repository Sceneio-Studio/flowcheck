# API guide

The OpenAPI document and interactive UI are served at `/docs` by the API. Health endpoints are `/health` (liveness) and `/api/health` (database readiness). The default local API base URL is `http://127.0.0.1:3001`; in Compose the API is reached through the web proxy at `/api`.

Quick check:

```bash
curl -sS http://127.0.0.1:3001/health
curl -sS http://127.0.0.1:3001/api/health
```

## Authentication

- **Browser session:** `flowcheck_session` is an HTTP-only cookie. The matching `flowcheck_csrf` cookie is readable by the browser; mutations must send it in `x-csrf-token`.
- **API key:** send `Authorization: Bearer fc_...`. Keys are scoped to one organization and are not ambient browser credentials. Create a key in the Organization settings page or with `POST /api/organizations/:orgId/api-keys`; the raw key is returned once.
- API-key creation returns the raw key once. Stored key hashes and share-token hashes are not returned in API responses.

```bash
curl -sS -H "Authorization: Bearer fc_your_api_key" \
  "http://127.0.0.1:3001/api/organizations/<org-id>/websites?pageSize=20"
```

Unauthorized requests return `401`; insufficient role, tenant, or CSRF checks return `403`; missing resources return `404`; validation failures return `400`. Unexpected internal errors are logged server-side and returned as a generic `INTERNAL_ERROR` response.

## Checks and journeys

- `POST /api/organizations/:orgId/websites/:websiteId/checks/run` queues HTTP, SSL, link, SEO, or Lighthouse checks. Body: `{ "type": "http", "config": {} }`.
- `POST /api/organizations/:orgId/websites/:websiteId/journeys/:journeyId/run` queues a saved browser journey. The generic checks endpoint rejects `type: journey` with guidance instead of creating an execution that cannot run.
- `GET /api/executions/:executionId` returns the execution and its result/artifact metadata to an authorized organization member or viewer.
- `POST /api/executions/:executionId/cancel` requires organization membership and CSRF for cookie sessions. Only `queued` executions can be cancelled.
- `GET /api/executions/:executionId/screenshots/:screenshotId` returns the stored PNG.
- `GET /api/executions/:executionId/trace` downloads the stored Playwright trace ZIP.

## Recorder proxy

Create a session with `POST /api/organizations/:orgId/websites/:websiteId/recorder/sessions`. Subsequent session commands require the same `orgId` and `websiteId` context:

- `GET /api/recorder/sessions/:sessionId?orgId=...&websiteId=...`
- `POST /api/recorder/sessions/:sessionId/click` with `orgId`, `websiteId`, coordinates, and optional mode/value in the JSON body.
- `POST /api/recorder/sessions/:sessionId/steps` with `orgId`, `websiteId`, and `step` in the JSON body.
- `DELETE /api/recorder/sessions/:sessionId/steps/:index?orgId=...&websiteId=...`
- `POST /api/recorder/sessions/:sessionId/save` with the organization, website, name, and optional suite ID.

The API checks organization membership before calling the token-protected worker service (`x-worker-token`). The worker also checks the session's original organization and website and returns `404` for a mismatch. The recorder proxy requires `WORKER_INTERNAL_URL` and `WORKER_INTERNAL_TOKEN`; leave the URL empty to disable it.

## Reports

- `GET /api/organizations/:orgId/reports/website/:websiteId/summary` returns a business summary from recent persisted executions.
- `POST /api/executions/:executionId/share` creates an expiring share link and returns its raw token once.
- `GET /api/public/reports/:token` is intentionally unauthenticated. It returns only the execution summary, result names/statuses/messages/durations, and website name/URL. It does not return organization/user IDs, execution configuration, result details, artifact paths, or token hashes.

The web route for a share link is `/public/reports/:token`. Report links expire according to the requested `expiresInDays` value (for example 7 days in the UI).

## Related documents

- OpenAPI UI: `/docs` on a running API.
- [`README.md`](../README.md) for installation, tutorials, CLI examples, and security limitations.
- [`SECURITY.md`](SECURITY.md) for SSRF, CSRF, tenant, secret, and artifact rules.
- [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) for known gaps.
