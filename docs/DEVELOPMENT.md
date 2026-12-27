# Development

## Setup

Requirements: Node.js 20 or newer, pnpm `10.34.10` (pinned in `package.json`), PostgreSQL 17, Redis 8, and Chromium. The running app needs PostgreSQL and Redis; the default test harness does not.

```bash
pnpm install --frozen-lockfile
pnpm --filter @flowcheck/web exec playwright install --with-deps chromium
cp .env.example .env
# Edit .env: set DATABASE_URL, REDIS_URL, SESSION_SECRET, ENCRYPTION_KEY,
# WORKER_INTERNAL_TOKEN, and (optionally) WORKER_INTERNAL_URL.
set -a; . ./.env; set +a
pnpm --filter @flowcheck/database db:migrate
pnpm build
pnpm dev
```

If `pnpm --version` is not `10.34.10`, install the pinned version (`npm install -g pnpm@10.34.10` or `npx pnpm@10.34.10`). The apps read the process environment directly and do not load `.env` by themselves, so export it in the same shell that runs migrations and `pnpm dev`.

The development processes use API port `3001`, web port `5173`, and recorder port `3002`. With the example `.env` and the Vite dev script, all dev listeners bind loopback (`127.0.0.1`). Set `WORKER_INTERNAL_URL` and the same high-entropy `WORKER_INTERNAL_TOKEN` on API and worker to enable the recorder proxy. Leave the URL empty to disable it. Set `CHROMIUM_EXECUTABLE_PATH` if Playwright's managed browser is not available. The API and worker use `HOST` from the process environment. Use `HOST=0.0.0.0` only inside a container or behind a trusted proxy. The Vite dev script is fixed to `127.0.0.1`; the `vite` preview script still uses `0.0.0.0`, so do not expose it on an untrusted network.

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

Run `pnpm build` before `pnpm typecheck` on a fresh checkout because workspace declarations are emitted by the build. The default integration harness uses PGlite and the explicit in-memory queue. Browser tests require Chromium. The E2E config starts its own API, worker handlers, fixture website, and Vite server; stop `pnpm dev` first so port `5173` is free. See `apps/web/tests/e2e/README.md`.

## Real PostgreSQL and Redis

Use only dedicated disposable services:

```bash
export FLOWCHECK_TEST_POSTGRES_ADMIN_URL='postgres://flowcheck:flowcheck@127.0.0.1:5432/postgres'
export FLOWCHECK_TEST_REDIS_URL='redis://127.0.0.1:6379'
pnpm test:integration
```

Without those variables, the real-service files are skipped rather than silently replaced by another database or queue. The PostgreSQL tests create/drop fresh databases and apply migrations twice. The Redis tests exercise real BullMQ workers, retries, persistence recovery, and schedules.

Do not reuse the Redis instance used by a running `pnpm dev` worker for these tests. The app worker and the test worker use the same BullMQ queue name, so they can steal each other's jobs and leave tests waiting in `queued`. Start a separate Redis instance or database for the test run.

## Docker and CI

`deploy/docker` contains the reproducible Docker validation procedure. A local Docker daemon is required for image build, container startup, health checks, and smoke testing. `.github/workflows/ci.yml` runs the real-service test job and the Docker Compose build/start/smoke job on GitHub-hosted runners; the pass/fail evidence is in the repository's Actions tab.

CI pins project Node.js 20 and pnpm `10.34.10`. Workflow actions use their Node.js 24 runtimes to avoid the GitHub Actions Node.js 20 deprecation warning. After changing workflow files, validate YAML and formatting locally; hosted CI is the final check.

Do not reset existing work, force-push, or overwrite unrelated remote content. Keep secrets and generated artifacts out of commits. See [`INSTALL_CHECKLIST.md`](INSTALL_CHECKLIST.md) for a step-by-step first install and [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) for current gaps.
