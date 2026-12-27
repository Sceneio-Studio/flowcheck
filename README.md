# FlowCheck

FlowCheck monitors websites with HTTP, SSL, link, SEO, and Lighthouse checks, and runs persisted Playwright browser journeys with screenshots and traces. It includes a Fastify API, React dashboard, queue-backed worker, visual recorder, CLI, and GitHub composite action.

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

Browser tests need Chromium. See [`apps/web/tests/e2e/README.md`](apps/web/tests/e2e/README.md) for the self-contained E2E harness. Current verified results and environment limitations are recorded in [`PROJECT_STATUS.md`](PROJECT_STATUS.md) and [`RELEASE_REPORT.md`](RELEASE_REPORT.md). Additional guides are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/API.md`](docs/API.md), [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md), and [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md).

### Real PostgreSQL and Redis integration tests

The default API/worker/E2E harness intentionally uses PGlite and the in-memory
queue. Dedicated real-service tests are opt-in so they never silently replace
those results. Provide an administrative PostgreSQL URL and a **dedicated,
disposable** Redis URL:

```bash
export FLOWCHECK_TEST_POSTGRES_ADMIN_URL='postgres://flowcheck:flowcheck@127.0.0.1:5432/postgres'
export FLOWCHECK_TEST_REDIS_URL='redis://127.0.0.1:6379'
pnpm test:integration
```

The PostgreSQL tests create and drop a fresh database, apply migrations twice,
and exercise authentication, persistence, constraints, and tenant isolation.
The Redis tests use the real BullMQ worker, HTTP checks, retries, failures,
worker restart recovery, and scheduler registration. Do not point these tests
at a production database or shared Redis instance.

## Docker Compose deployment

The deployment manifest is [`deploy/docker/compose.yaml`](deploy/docker/compose.yaml).
It includes nginx/web, API, worker, a migration one-shot service, PostgreSQL,
and Redis, with persistent database, Redis, and artifact volumes and health
checks. Copy `deploy/docker/.env.example` to `deploy/docker/.env`, replace all
secret values, and then run:

```bash
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml build
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml up -d
node deploy/docker/smoke.mjs
```

The smoke test checks the web page, database health, registration, organization
creation, and website persistence through the nginx proxy. Stop and remove the
disposable stack with `docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml down -v`.
See [`deploy/docker/README.md`](deploy/docker/README.md) for backup/restore and
operations notes. Compose configuration validation does **not** imply that the
images or stack have run; see the current status for actual results.

## CLI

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
```

Configuration is stored in `~/.config/flowcheck/config.json` with user-only permissions. `FLOWCHECK_API_URL` and `FLOWCHECK_API_KEY` can be used instead of saved credentials.

## GitHub Action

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

For a journey check, set `check-type: journey` and provide the `journey-id` input; the action calls the saved-journey run endpoint. For a published repository, replace the local `uses` path with `OWNER/REPOSITORY/integrations/github@REF`. The example workflow is [`.github/workflows/flowcheck-example.yml`](.github/workflows/flowcheck-example.yml).

## Deployment status

A local Git repository is on `main`, with `origin` configured for
`sceneio-studio/flowcheck`; the user chose local-only handling, so no commits
have been pushed. GitHub authentication is unavailable in this sandbox. Real
PostgreSQL 17.12 and Redis 8.0.2 integration tests pass locally, including the
manual Redis AOF restart probe. Docker Compose configuration and Dockerfile
lint pass, while Docker image builds and stack startup remain **BLOCKED** because
this sandbox has no usable Docker daemon. GitHub-hosted CI and Vercel deployment
have not run. See [`RELEASE_REPORT.md`](RELEASE_REPORT.md) for the exact
status-labelled evidence and limitations.
