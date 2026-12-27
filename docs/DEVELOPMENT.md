# Development

## Setup

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

The development processes use API port `3001`, web port `5173`, and recorder port `3002`. Set `WORKER_INTERNAL_URL` and the same high-entropy `WORKER_INTERNAL_TOKEN` on API and worker to enable the recorder proxy. Leave them empty to disable it. Set `CHROMIUM_EXECUTABLE_PATH` if Playwright's managed browser is not available.

## Checks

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

The default integration harness uses PGlite and the explicit in-memory queue. Browser tests require Chromium. The E2E config starts its own API, worker handlers, fixture website, and Vite server; see `apps/web/tests/e2e/README.md`.

## Real PostgreSQL and Redis

Use only dedicated disposable services:

```bash
export FLOWCHECK_TEST_POSTGRES_ADMIN_URL='postgres://flowcheck:flowcheck@127.0.0.1:5432/postgres'
export FLOWCHECK_TEST_REDIS_URL='redis://127.0.0.1:6379'
pnpm test:integration
```

Without those variables, the real-service files are skipped rather than silently replaced by another database or queue. The PostgreSQL tests create/drop fresh databases and apply migrations twice. The Redis tests exercise real BullMQ workers, retries, persistence recovery, and schedules.

## Docker and CI

`deploy/docker` contains the reproducible Docker validation procedure. A local Docker daemon is required for image build, container startup, health checks, and smoke testing. `.github/workflows/ci.yml` runs the real-service test job and the Docker Compose build/start/smoke job on GitHub-hosted runners; the pass/fail evidence is in the repository's Actions tab.

Do not reset existing work, force-push, or overwrite unrelated remote content. Keep secrets and generated artifacts out of commits.
