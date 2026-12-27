# FlowCheck

**Know when your website stops working. Before your customers do.**

FlowCheck is an open-source website assurance platform for uptime monitoring, website scanning, browser journey testing, automation, and reporting. It is self-hostable with Docker and built by [Sceneio Studio](https://github.com/Sceneio-Studio).

- **Current release:** [`v0.1.0-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.0-rc.1) (release candidate, not production-ready)
- **License:** Apache-2.0 (dependency compatibility review is still open; see [Current release status](#current-release-status))

## What FlowCheck is

A website can return `200 OK` and still be broken for a visitor. A checkout button stops responding, a certificate expires, a page loses its title tag, or a link breaks after a deploy. FlowCheck checks the website the way a visitor experiences it and keeps the evidence in one place.

It runs HTTP, SSL, link, SEO, and Lighthouse checks, and it runs saved Playwright browser journeys with screenshots, logs, and traces. Each execution is persisted so a team can compare history, share a report, and get notified on failure.

## Who it is for

- **Studios and agencies** that monitor client websites and need evidence to share with clients.
- **Small product and engineering teams** that want self-hosted uptime and browser checks without a paid SaaS dependency.
- **Platform and DevOps teams** that want an API-first checker with a CLI and a GitHub Action they can run in their own infrastructure.

## Key features

- **HTTP checks** for status, timing, redirects, and response conditions.
- **SSL checks** for certificate validity and expiry.
- **Link checks** with bounded crawling for broken internal and outbound links.
- **SEO checks** for measured on-page signals.
- **Lighthouse checks** executed in the worker, isolated from the API process.
- **Playwright browser journeys** with accessible locators, assertions, screenshots, logs, and traces.
- **Visual recorder** for building browser journeys from a live page.
- **Schedules** using cron expressions and time zones.
- **Notifications** through email (SMTP) and signed webhooks.
- **Reports and share links** with a public read-only report view that omits internal identifiers and configuration.
- **Multi-tenant organizations** with role checks, organization-scoped API keys, session cookies with CSRF protection, and SSRF protection for all targets.
- **Fastify API** with an OpenAPI document at `/docs`, a **React dashboard**, and a **queue-backed worker**.
- **CLI** and a **GitHub composite action** for CI pipelines.
- **Docker Compose stack** with PostgreSQL, Redis, migrations, API, worker, and nginx/web.

## Architecture

FlowCheck is a pnpm monorepo:

```text
apps/
  api/      Fastify API, auth, tenant checks, OpenAPI docs
  web/      React dashboard and public report page
  worker/   Queue worker: checks, browser journeys, recorder, notifications
  cli/      Command-line client
packages/
  browser-engine/  Playwright runner, recorder, network policy
  check-engine/    SSRF validation, safe fetch, HTTP/SSL/link/SEO/Lighthouse checks
  config/          Environment schema and redaction
  database/        Drizzle schema, migrations, PostgreSQL client
  notifications/   Email and signed webhook adapters
  queue/           BullMQ queue and in-memory test adapter
  shared/          Shared schemas and types
integrations/github/  Composite GitHub Action
deploy/docker/        Dockerfile, Compose stack, nginx, smoke test
```

The dashboard calls the API. The API persists data in PostgreSQL and queues work through BullMQ/Redis. The worker runs checks and browser work, then stores results and artifacts. Share links store only a hash of a random token. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for details.

No application screenshots are published yet.

## Requirements

- Node.js 20 or newer
- pnpm 10
- PostgreSQL for persistent deployments
- Redis for the BullMQ queue in persistent deployments
- Chromium for browser journeys, recording, and Lighthouse

The test suite uses PGlite and the in-memory queue by default, so those tests do not require local PostgreSQL or Redis services.

## Install and run

```bash
pnpm install --frozen-lockfile
pnpm --filter @flowcheck/web exec playwright install --with-deps chromium
pnpm --filter @flowcheck/database db:migrate
pnpm build
pnpm dev
```

The development servers use ports `3001` (API), `5173` (web), and `3002` (worker recorder service). Provide environment variables using [`.env.example`](.env.example); the applications read the process environment directly. Change the default session and encryption secrets before a persistent deployment.

For the recorder proxy, set `WORKER_INTERNAL_URL` on the API and the same high-entropy `WORKER_INTERNAL_TOKEN` for the API and worker. The worker binds to `127.0.0.1` by default; Compose explicitly uses its private network. Leave the API URL empty to disable the proxy. Set `REDIS_URL` to use BullMQ; leave it empty only for the explicit in-memory development/test adapter. Set `CHROMIUM_EXECUTABLE_PATH` when using a preinstalled Chromium or Chrome Headless Shell binary instead of Playwright's managed browser.

## Verification

```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test:unit
pnpm test:security
pnpm test:integration
pnpm test:e2e
```

Run `pnpm build` before `pnpm typecheck` on a fresh checkout: workspace packages emit their type declarations during build.

Browser tests need Chromium. See [`apps/web/tests/e2e/README.md`](apps/web/tests/e2e/README.md) for the self-contained E2E harness. Current verified results and limitations are recorded in [`PROJECT_STATUS.md`](PROJECT_STATUS.md) and [`RELEASE_REPORT.md`](RELEASE_REPORT.md). Additional guides are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/API.md`](docs/API.md), [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md), and [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md).

### Real PostgreSQL and Redis integration tests

The default API/worker/E2E harness intentionally uses PGlite and the in-memory queue. Dedicated real-service tests are opt-in so they never silently replace those results. Provide an administrative PostgreSQL URL and a **dedicated, disposable** Redis URL:

```bash
export FLOWCHECK_TEST_POSTGRES_ADMIN_URL='postgres://flowcheck:flowcheck@127.0.0.1:5432/postgres'
export FLOWCHECK_TEST_REDIS_URL='redis://127.0.0.1:6379'
pnpm test:integration
```

The PostgreSQL tests create and drop a fresh database, apply migrations twice, and exercise authentication, persistence, constraints, and tenant isolation. The Redis tests use the real BullMQ worker, HTTP checks, retries, failures, worker restart recovery, and scheduler registration. Do not point these tests at a production database or shared Redis instance.

## Docker setup

The deployment manifest is [`deploy/docker/compose.yaml`](deploy/docker/compose.yaml). It includes nginx/web, API, worker, a migration one-shot service, PostgreSQL, and Redis, with persistent database, Redis, and artifact volumes and health checks. Copy `deploy/docker/.env.example` to `deploy/docker/.env`, replace all secret values, and then run:

```bash
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml build
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml up -d
node deploy/docker/smoke.mjs
```

The smoke test checks the web page, database health, registration, organization creation, and website persistence through the nginx proxy. Stop and remove the disposable stack with:

```bash
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml down -v
```

See [`deploy/docker/README.md`](deploy/docker/README.md) for backup/restore and operations notes, and [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md) for hardening requirements. The GitHub Actions CI workflow builds, starts, health-checks, and smoke-tests this stack on a disposable hosted runner. That is CI evidence, not a production deployment.

## Configuration

Both environment templates contain placeholders only:

- [`.env.example`](.env.example) for local development and direct process runs.
- [`deploy/docker/.env.example`](deploy/docker/.env.example) for Compose.

Key settings:

| Variable                                                                              | Purpose                                                                                      |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                        | PostgreSQL connection string.                                                                |
| `REDIS_URL`                                                                           | Redis URL for BullMQ. Leave empty only for the explicit in-memory test/dev adapter.          |
| `SESSION_SECRET`, `ENCRYPTION_KEY`                                                    | Secrets for sessions and encrypted notification configuration. Use unique random values.     |
| `WORKER_INTERNAL_URL`, `WORKER_INTERNAL_TOKEN`                                        | Enable the recorder proxy. Both API and worker need the same high-entropy token.             |
| `ALLOW_PRIVATE_TARGETS`                                                               | Defaults to `false`. Blocks loopback, private, link-local, metadata, and special-use ranges. |
| `ARTIFACT_DIR`, `ARTIFACT_RETENTION_DAYS`                                             | Storage location and retention for screenshots and traces.                                   |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`                       | Optional email delivery.                                                                     |
| `PLAYWRIGHT_BROWSERS_PATH`, `CHROMIUM_EXECUTABLE_PATH`                                | Browser location overrides.                                                                  |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`, `WORKER_CONCURRENCY`, `BROWSER_CONCURRENCY` | Runtime limits.                                                                              |

Never commit a real `.env` file. Set `ALLOW_PRIVATE_TARGETS=true` only on an explicitly approved disposable test network.

## CLI usage

After building, invoke the CLI with Node:

```bash
node apps/cli/dist/index.js login \
  --url https://api.example.com \
  --api-key fc_your_api_key \
  --org your-organization-id

node apps/cli/dist/index.js websites list
node apps/cli/dist/index.js websites add \
  --name "Example site" \
  --url https://example.com \
  --environment production
node apps/cli/dist/index.js run --website your-website-id --type http
node apps/cli/dist/index.js run --website your-website-id --type journey --journey your-journey-id
node apps/cli/dist/index.js executions list
node apps/cli/dist/index.js config
```

Configuration is stored in `~/.config/flowcheck/config.json` with user-only permissions. `FLOWCHECK_API_URL` and `FLOWCHECK_API_KEY` can be used instead of saved credentials.

## API documentation

The OpenAPI document and interactive UI are served at `/docs` by the API. The API guide is in [`docs/API.md`](docs/API.md). It covers cookie sessions with CSRF tokens, organization-scoped bearer API keys, checks and journey runs, the recorder proxy, execution retrieval and cancellation, and public report links.

## GitHub Action usage

The composite action is in [`integrations/github`](integrations/github). It submits a check through the authenticated API and prints the resulting execution without logging the API key.

```yaml
- uses: ./integrations/github
  with:
    api-url: ${{ vars.FLOWCHECK_API_URL }}
    api-key: ${{ secrets.FLOWCHECK_API_KEY }}
    org-id: ${{ vars.FLOWCHECK_ORG_ID }}
    website-id: ${{ vars.FLOWCHECK_WEBSITE_ID }}
    check-type: http
    config: "{}"
```

For a journey check, set `check-type: journey` and provide the `journey-id` input; the action calls the saved-journey run endpoint. From another repository, use `Sceneio-Studio/flowcheck/integrations/github@v0.1.0-rc.1` (or a full commit SHA) as the `uses` value. The example workflow is [`.github/workflows/flowcheck-example.yml`](.github/workflows/flowcheck-example.yml); it is manual-only until you configure the repository variables and the `FLOWCHECK_API_KEY` secret.

## Security model

- Organization membership and role checks are applied before tenant data access.
- Cookie-authenticated mutations require a CSRF token. Bearer API keys are organization-scoped and are not ambient browser credentials.
- User-supplied targets are resolved and classified before any request. Loopback, private, link-local, metadata, special-use, and non-public IP ranges are blocked by default. Connections are pinned to validated addresses and redirects are revalidated.
- Chromium journeys, recorder sessions, and Lighthouse use a loopback-only proxy with per-request validation, direct-DNS blackholing, and validated HTTPS tunnels.
- Webhooks are signed and do not follow redirects.
- API keys, share tokens, session tokens, password hashes, and reset tokens are stored only as hashes or encrypted values. Public reports omit internal identifiers, configuration, result details, and artifact paths.
- Artifact reads reject path traversal and symlink escapes.

This is an application security guide, not an independent penetration test or certification. Read [`docs/SECURITY.md`](docs/SECURITY.md) before a public deployment. Do not report vulnerabilities in a public issue; use [GitHub private vulnerability reporting](https://github.com/Sceneio-Studio/flowcheck/security/advisories/new).

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Use issue and pull request templates in `.github/`. Do not weaken tenant, CSRF, SSRF, or artifact checks to make a test pass. Do not claim Docker, hosted CI, deployment, or security certification results without evidence.

## Current release status

`v0.1.0-rc.1` is a **prerelease** and a source release candidate. FlowCheck has undergone substantial local validation, including real PostgreSQL and Redis integration testing and Playwright E2E testing. Hosted GitHub Actions CI passed on a fresh checkout, including the real PostgreSQL/Redis integration suite and the Docker Compose build/start/smoke job on a disposable hosted runner. See the [Actions tab](https://github.com/Sceneio-Studio/flowcheck/actions) for run results.

Not yet verified or not done:

- Production security review and hardening (Redis authentication/TLS, container egress limits, resource isolation, secret rotation, backup/restore drill, TLS termination).
- Independent penetration test or security certification.
- Full dependency license compatibility and legal review for Apache-2.0 redistribution.
- A long-running hosted deployment.

**This release is not production-ready.**

### Source and history

The repository is a clean source import of `flowcheck-source-release.zip` (SHA-256 `ba89cb1d21fabbb9b77f14b93e75afb3275bacba5161f56969411223c7ebfd1f`, 151 files). The archive had no `.git` history, so the repository history starts at the import commit and is not the original development history. `ZIP_CONTENTS.txt` and `RELEASE_NOTES.md` name packaged revision `b3fa5e816433b0d0e269be43dbf4ab0072abfafb`; the earlier local validation documents named base revision `a632a37e180189565461b992f45894484d9bd0ec`. Without the original Git objects, that relationship cannot be verified. Repository-only fixes made after import are listed in [`RELEASE_REPORT.md`](RELEASE_REPORT.md).

## License

Apache-2.0. See [`LICENSE`](LICENSE).
