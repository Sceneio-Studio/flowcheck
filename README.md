# FlowCheck

**Know when your website stops working. Before your customers do.**

FlowCheck is an open-source website assurance platform for uptime monitoring, website scanning, browser journey testing, automation, and reporting. It is self-hostable with Docker and built by [Sceneio Studio](https://github.com/Sceneio-Studio).

- **Current release:** [`v0.1.1-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.1-rc.1) (maintenance release candidate, **not production-ready**; [`v0.1.0-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.0-rc.1) is unchanged)
- **License:** Apache-2.0 (dependency compatibility review is still open; see [Current release status](#current-release-status))
- **Beta testers:** start with [`docs/BETA_TESTING.md`](docs/BETA_TESTING.md) and [`docs/INSTALL_CHECKLIST.md`](docs/INSTALL_CHECKLIST.md)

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

## Screenshots

These screenshots were captured on 2026-12-27 from a fresh local source installation (PostgreSQL 17, Redis 8, real Chromium) while testing Sceneio Studio's own website at `https://sceneio.pages.dev`. They show real stored data. No mockups, invented metrics, or edited results are used.

| Main dashboard                                                                                                | Website management                                                                              |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| ![Dashboard with one healthy website and six passed executions](docs/screenshots/dashboard.png)               | ![Websites page with the registered Sceneio Studio test site](docs/screenshots/websites.png)    |
| Website scan results                                                                                          | Browser journey editor                                                                          |
| ![Links execution result showing 37 links checked across 27 pages](docs/screenshots/scan-results.png)         | ![Browser journeys page with a saved five-step journey](docs/screenshots/journey-editor.png)    |
| Journey execution results                                                                                     | Reports                                                                                         |
| ![Passed journey execution with five steps and a screenshot artifact](docs/screenshots/journey-execution.png) | ![Reports page showing all recent checks passed and a share link](docs/screenshots/reports.png) |

More evidence: [website detail](docs/screenshots/website-detail.png), [executions list](docs/screenshots/executions.png), [public shared report](docs/screenshots/shared-report.png), and the [PNG captured by the journey](docs/screenshots/journey-screenshot.png).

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

## Requirements

- Node.js 20 or newer (tested locally on Node.js 26.15.0 and in CI on Node.js 20)
- macOS with a fresh Homebrew PostgreSQL 17 cluster may need `LC_ALL=en_US.UTF-8` before `pg_ctl start`; see [`docs/INSTALL_CHECKLIST.md`](docs/INSTALL_CHECKLIST.md) troubleshooting
- pnpm `10.34.10` (pinned in `package.json`)
- PostgreSQL 17 for persistent use
- Redis 8 for the BullMQ queue in persistent use
- Chromium for browser journeys, recording, and Lighthouse
- Docker with Compose for the container quick start (optional)

The test suite uses PGlite and the in-memory queue by default, so those tests do not require local PostgreSQL or Redis services. The running application does require PostgreSQL and Redis.

## Install and run from source

Only scan websites you own or have written permission to test.

### 1. Prepare tools and services

```bash
git clone https://github.com/Sceneio-Studio/flowcheck.git
cd flowcheck
pnpm --version   # must print 10.34.10
```

This project pins pnpm in `package.json`. If your pnpm is another version, install the pinned one:

```bash
npm install -g pnpm@10.34.10
# Alternative without a global install:
npx pnpm@10.34.10 --version
```

Start PostgreSQL 17 and Redis 8. The default configuration expects:

- PostgreSQL at `postgres://flowcheck:flowcheck@localhost:5432/flowcheck`
- Redis at `redis://localhost:6379`

Create the matching role and database, or put your own connection strings in `.env`:

```sql
CREATE USER flowcheck WITH PASSWORD 'flowcheck';
CREATE DATABASE flowcheck OWNER flowcheck;
```

### 2. Install dependencies and Chromium

```bash
pnpm install --frozen-lockfile
pnpm --filter @flowcheck/web exec playwright install --with-deps chromium
```

On Debian/Ubuntu, `--with-deps` installs OS libraries with administrator rights. On macOS it installs the Playwright browser. Set `CHROMIUM_EXECUTABLE_PATH` to use a preinstalled Chromium or Chrome Headless Shell instead.

### 3. Configure the environment

```bash
cp .env.example .env
```

Edit `.env` and replace every placeholder secret. Use unique random values for `SESSION_SECRET`, `ENCRYPTION_KEY`, and `WORKER_INTERNAL_TOKEN` (for example `openssl rand -hex 32`). Set `WORKER_INTERNAL_URL=http://127.0.0.1:3002` to enable the visual recorder proxy; leave it empty to disable it. Keep `ALLOW_PRIVATE_TARGETS=false` unless you run an explicitly approved disposable test network.

The applications read the process environment directly and do **not** load `.env` automatically. Export it in the shell that runs migrations and `pnpm dev`:

```bash
set -a
. ./.env
set +a
```

### 4. Migrate, build, and start

```bash
pnpm --filter @flowcheck/database db:migrate
pnpm build
pnpm dev
```

`pnpm dev` starts all three processes. With the example `.env`, development listeners bind loopback by default:

- Web dashboard: `http://localhost:5173` (also reachable at `http://127.0.0.1:5173`)
- API: `http://127.0.0.1:3001` — liveness at `/health`, readiness at `/api/health`, OpenAPI UI at `/docs/`
- Worker recorder service: `http://127.0.0.1:3002` — health requires `x-worker-token` when `WORKER_INTERNAL_TOKEN` is set

Quick health check from a second terminal:

```bash
curl -sS http://127.0.0.1:3001/health
curl -sS http://127.0.0.1:3001/api/health
curl -sS -H "x-worker-token: $WORKER_INTERNAL_TOKEN" http://127.0.0.1:3002/health
```

`.env.example` includes placeholders only. Never commit a real `.env` file.

### 5. Automated verification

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

Browser tests need Chromium. See [`apps/web/tests/e2e/README.md`](apps/web/tests/e2e/README.md) for the self-contained E2E harness. Current verified results and limitations are recorded in [`PROJECT_STATUS.md`](PROJECT_STATUS.md), [`RELEASE_REPORT.md`](RELEASE_REPORT.md), and [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md). Additional guides are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/API.md`](docs/API.md), [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md), and [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md).

### Real PostgreSQL and Redis integration tests

The default API/worker/E2E harness intentionally uses PGlite and the in-memory queue. Dedicated real-service tests are opt-in so they never silently replace those results. Provide an administrative PostgreSQL URL and a **dedicated, disposable** Redis URL:

```bash
export FLOWCHECK_TEST_POSTGRES_ADMIN_URL='postgres://flowcheck:flowcheck@127.0.0.1:5432/postgres'
export FLOWCHECK_TEST_REDIS_URL='redis://127.0.0.1:6379'
pnpm test:integration
```

The PostgreSQL tests create and drop a fresh database, apply migrations twice, and exercise authentication, persistence, constraints, and tenant isolation. The Redis tests use the real BullMQ worker, HTTP checks, retries, failures, worker restart recovery, and scheduler registration. Do not point these tests at a production database or shared Redis instance. In particular, do not reuse the Redis used by a running `pnpm dev` worker: both use the same BullMQ queue name and can consume each other's jobs.

## Docker quick start

The deployment manifest is [`deploy/docker/compose.yaml`](deploy/docker/compose.yaml). It includes nginx/web, API, worker, a migration one-shot service, PostgreSQL, and Redis, with persistent database, Redis, and artifact volumes and health checks.

```bash
cp deploy/docker/.env.example deploy/docker/.env
# Replace every placeholder secret in deploy/docker/.env
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml build
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml up -d
node deploy/docker/smoke.mjs
```

The web application is at `http://localhost:8080`; API and recorder ports are internal to the Compose network. The smoke test checks the web page, database health, registration, organization creation, and website persistence through the nginx proxy. Stop and remove the disposable stack with:

```bash
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml down -v
```

See [`deploy/docker/README.md`](deploy/docker/README.md) for backup/restore and operations notes, and [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md) for hardening requirements. The GitHub Actions CI workflow builds, starts, health-checks, and smoke-tests this stack on a disposable hosted runner. That is CI evidence, not a production deployment. The smoke test does not run website scans or browser journeys inside the containers.

## Configuration

Both environment templates contain placeholders only:

- [`.env.example`](.env.example) for local development and direct process runs. Export it before starting the apps.
- [`deploy/docker/.env.example`](deploy/docker/.env.example) for Compose.

Key settings:

| Variable                                                                              | Purpose                                                                                                                     |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `HOST`, `PORT`                                                                        | API bind address and port. Default `127.0.0.1:3001` for local runs; Compose sets `0.0.0.0:3001` inside its private network. |
| `APP_URL`, `API_URL`                                                                  | Public web and API URLs used in links and CORS.                                                                             |
| `DATABASE_URL`                                                                        | PostgreSQL 17 connection string.                                                                                            |
| `REDIS_URL`                                                                           | Redis 8 URL for BullMQ. Leave empty only for the explicit in-memory test/dev adapter.                                       |
| `SESSION_SECRET`, `ENCRYPTION_KEY`                                                    | Secrets for sessions and encrypted notification configuration. Use unique random values.                                    |
| `WORKER_INTERNAL_URL`, `WORKER_INTERNAL_TOKEN`                                        | Enable the recorder proxy. Both API and worker need the same high-entropy token. Leave the URL empty to disable it.         |
| `WORKER_INTERNAL_HOST`, `WORKER_PORT`                                                 | Recorder bind address and port. Default `127.0.0.1:3002`; Compose uses its private network. Do not publish it.              |
| `ALLOW_PRIVATE_TARGETS`                                                               | Defaults to `false`. Blocks loopback, private, link-local, metadata, and special-use ranges.                                |
| `ARTIFACT_DIR`, `ARTIFACT_RETENTION_DAYS`                                             | Storage location and retention for screenshots and traces.                                                                  |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`                       | Optional email delivery. Leave empty if email is not needed.                                                                |
| `PLAYWRIGHT_BROWSERS_PATH`, `CHROMIUM_EXECUTABLE_PATH`                                | Browser location overrides.                                                                                                 |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`, `WORKER_CONCURRENCY`, `BROWSER_CONCURRENCY` | Runtime limits.                                                                                                             |

Never commit a real `.env` file. Set `ALLOW_PRIVATE_TARGETS=true` only on an explicitly approved disposable test network.

## First website scan tutorial

You need a running app (source or Docker) and a website you own or have written permission to test. `example.com` is an IANA documentation domain and currently asks users not to rely on it for monitoring; use your own site or a controlled test site instead.

1. Open `http://localhost:5173/register` and create an account. There are no demo credentials. The password must be at least 10 characters.
2. Create your first organization (name and lowercase URL slug).
3. Open **Websites** and select **Add website**. Enter a name, the URL (for example `https://your-site.example`), and an environment. Select **Save website**.
4. Open the website card or page and run a check:
   - **Run HTTP** (fast): status code and timing.
   - **SSL**: certificate validity and expiry.
   - **SEO signals**: title, description, canonical, headings, and measured on-page signals.
   - **Link scan**: bounded crawl of same-origin links. External links are skipped unless configured.
   - **Lighthouse**: mobile audit in the worker; this takes about 10–15 seconds.
5. Open **Executions** and select **View** on a row. The detail page shows check result rows, expandable **Measured details**, and the raw execution record. Checks that failed show the error message.
6. A failed check moves that website to `down`; a passed check returns it to `healthy`. The dashboard and report pages read the stored execution history.
7. Open **Reports**, select the website, review the plain-language condition and pass rate, and select **Share** on an execution. The raw share link is shown once and stays valid for 7 days. Open `/public/reports/<token>` in a private window to see the reduced public report.

In the 2026-12-27 fresh-install verification, all five check types passed against `https://sceneio.pages.dev`: HTTP 200, valid SSL certificate, SEO signals, 37 links checked across 27 pages, and a completed mobile Lighthouse audit.

## First browser journey tutorial

Saved journeys run in Playwright Chromium inside the worker. Each step must use a URL you own or may test.

1. Open **Browser journeys**, select the website, and edit the versioned JSON definition. Example:

```json
{
  "version": 1,
  "steps": [
    { "action": "goto", "url": "https://your-site.example" },
    {
      "action": "assertText",
      "locator": { "strategy": "css", "selector": "h1" },
      "contains": "Your page heading"
    },
    { "action": "assertVisible", "locator": { "strategy": "css", "selector": "main" } },
    { "action": "screenshot", "name": "homepage" },
    { "action": "assertUrl", "contains": "your-site.example" }
  ]
}
```

2. Enter a journey name and select **Save journey**. The API validates every step.
3. Run the journey with **Inspect / replay** → **Replay**, or from the CLI/API. The execution detail page shows one result row per step.
4. The detail page provides a **Trace** download and a screenshot card. Select the card to open the captured PNG. Artifacts are stored under `ARTIFACT_DIR/<execution-id>/screenshots/` and `ARTIFACT_DIR/<execution-id>/trace.zip`.
5. Share the journey execution through **Reports** if you need a read-only link.

Supported step actions: `goto`, `click`, `fill`, `select`, `check`, `uncheck`, `press`, `waitForTimeout`, `assertUrl`, `assertText`, `assertVisible`, `assertHidden`, and `screenshot`. Locator strategies: `role`, `label`, `text`, `placeholder`, `testId`, and `css`. The full schema is in [`packages/shared/src/schemas.ts`](packages/shared/src/schemas.ts). Step locators should prefer accessible strategies (`role`, `label`, `text`) when the page supports them.

Form interactions are blocked unless the run targets an approved environment with form submission explicitly enabled. Do not send real form data.

The **Visual recorder** (`Record journey`) opens a live Chromium session for the registered website. Click the live screenshot to record accessible actions, or use Fill mode to record text entry, then save and replay. The recorder is intended for disposable or test environments.

Traces currently record actions and logs without DOM snapshots or screenshots. See [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

## CLI usage

After building, invoke the CLI with Node. Create an organization API key from the **Organization** settings page first; the raw key is shown once.

```bash
node apps/cli/dist/index.js login \
  --url http://127.0.0.1:3001 \
  --api-key fc_your_api_key \
  --org your-organization-id

node apps/cli/dist/index.js config
node apps/cli/dist/index.js websites list
node apps/cli/dist/index.js websites add \
  --name "Example site" \
  --url https://your-site.example \
  --environment production
node apps/cli/dist/index.js run --website your-website-id --type http
node apps/cli/dist/index.js run --website your-website-id --type journey --journey your-journey-id
node apps/cli/dist/index.js executions list
node apps/cli/dist/index.js executions get --execution your-execution-id
node apps/cli/dist/index.js journeys run --website your-website-id --journey your-journey-id
```

Configuration is stored in `~/.config/flowcheck/config.json` with user-only permissions. `FLOWCHECK_API_URL` and `FLOWCHECK_API_KEY` can be used instead of saved credentials. For a remote API, use its public URL (for example `https://api.example.com`) for `--url`.

## API documentation

The OpenAPI document and interactive UI are served at `/docs` by the API. The API guide is in [`docs/API.md`](docs/API.md). It covers cookie sessions with CSRF tokens, organization-scoped bearer API keys, checks and journey runs, the recorder proxy, execution retrieval and cancellation, and public report links.

Health endpoints: `GET /health` (liveness) and `GET /api/health` (database readiness). Example integration from outside the dashboard:

```bash
curl -sS http://127.0.0.1:3001/api/health
curl -sS -H "Authorization: Bearer fc_your_api_key" \
  "http://127.0.0.1:3001/api/organizations/<org-id>/websites?pageSize=20"
```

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

For a journey check, set `check-type: journey` and provide the `journey-id` input; the action calls the saved-journey endpoint. From another repository, use `Sceneio-Studio/flowcheck/integrations/github@v0.1.1-rc.1` (or a full commit SHA) as the `uses` value. The example workflow is [`.github/workflows/flowcheck-example.yml`](.github/workflows/flowcheck-example.yml); it is manual-only until you configure the repository variables and the `FLOWCHECK_API_KEY` secret.

## Security model and limitations

- Organization membership and role checks are applied before tenant data access.
- Cookie-authenticated mutations require a CSRF token. Bearer API keys are organization-scoped and are not ambient browser credentials.
- User-supplied targets are resolved and classified before any request. Loopback, private, link-local, metadata, special-use, and non-public IP ranges are blocked by default. Connections are pinned to validated addresses and redirects are revalidated.
- Chromium journeys, recorder sessions, and Lighthouse use a loopback-only proxy with per-request validation, direct-DNS blackholing, and validated HTTPS tunnels.
- Webhooks are signed and do not follow redirects.
- API keys, share tokens, session tokens, password hashes, and reset tokens are stored only as hashes or encrypted values. Public reports omit internal identifiers, configuration, result details, and artifact paths.
- Artifact reads reject path traversal and symlink escapes.

This is an application security guide, not an independent penetration test or certification. Read [`docs/SECURITY.md`](docs/SECURITY.md) and [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) before a public deployment. Do not report vulnerabilities in a public issue; use [GitHub private vulnerability reporting](https://github.com/Sceneio-Studio/flowcheck/security/advisories/new).

## Beta testing

A structured beta pass takes about 30–60 minutes:

- [`docs/BETA_TESTING.md`](docs/BETA_TESTING.md) — scope, safety rules, test script, and feedback template.
- [`docs/INSTALL_CHECKLIST.md`](docs/INSTALL_CHECKLIST.md) — first-time installation checklist and troubleshooting.
- [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) — known gaps before a later release.
- GitHub issue forms: **Beta feedback** and **Bug report** in [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE/).

Testers must only scan websites they own or have written permission to test. Do not include secrets or personal data in reports.

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Use issue and pull request templates in `.github/`. Do not weaken tenant, CSRF, SSRF, or artifact checks to make a test pass. Do not claim Docker, hosted CI, deployment, or security certification results without evidence. For documentation or workflow changes, run Prettier, YAML parsing, and the relevant local checks before opening a pull request. See [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) for the contributor workflow.

## Current release status

`v0.1.1-rc.1` is a **prerelease** and a source release candidate. It is a maintenance update to `v0.1.0-rc.1` with onboarding fixes, documentation and screenshots, updated CI action runtimes, and a Vitest 4.1.12 security upgrade. FlowCheck has undergone substantial local validation, including real PostgreSQL and Redis integration testing and Playwright E2E testing. Hosted GitHub Actions CI passed on a fresh checkout, including the real PostgreSQL/Redis integration suite and the Docker Compose build/start/smoke job on a disposable hosted runner. See the [Actions tab](https://github.com/Sceneio-Studio/flowcheck/actions) for run results and [`RELEASE_NOTES.md`](RELEASE_NOTES.md) for this release.

Post-release onboarding pass (2026-12-27): a clean clone was installed and run from source on macOS arm64 with Node.js 26.15.0, pnpm 10.34.10, PostgreSQL 17.11, and Redis 8.8.6. Migrations applied twice; API, web, `/docs`, and recorder health endpoints responded; all five check types passed against Sceneio Studio's own test site; a five-step browser journey passed and produced a screenshot and trace; reports, a public share link, and CLI commands worked. That pass found and fixed onboarding defects in the `.env` template and docs, the journey editor template, the dev bind address, and primary link-button styling. Hosted CI for this update passed in run [52106616429](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52106616429). Details are in [`PROJECT_STATUS.md`](PROJECT_STATUS.md).

Not yet verified or not done:

- Production security review and hardening (Redis authentication/TLS, container egress limits, resource isolation, secret rotation, backup/restore drill, TLS termination).
- Independent penetration test or security certification.
- Full dependency license compatibility and legal review for Apache-2.0 redistribution. A generated inventory is in [`docs/DEPENDENCY_LICENSES.md`](docs/DEPENDENCY_LICENSES.md); one MPL-2.0 package (`axe-core`) needs review.
- A long-running hosted deployment.
- Container runtime validation of scans and journeys (Compose was validated with build, health, and smoke tests only).
- Full list: [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

**This release is not production-ready.**

### Source and history

The repository is a clean source import of `flowcheck-source-release.zip` (SHA-256 `ba89cb1d21fabbb9b77f14b93e75afb3275bacba5161f56969411223c7ebfd1f`, 151 files). The archive had no `.git` history, so the repository history starts at the import commit and is not the original development history. Repository-only fixes made after import are listed in [`RELEASE_REPORT.md`](RELEASE_REPORT.md).

`ZIP_CONTENTS.txt` and `RELEASE_NOTES.md` name packaged revision `b3fa5e816433b0d0e269be43dbf4ab0072abfafb`; the earlier local validation documents named base revision `a632a37e180189565461b992f45894484d9bd0ec`. Neither commit exists in the public repository history, and the archive contains no Git objects that could link them. The discrepancy is unresolved. Evidence and verified anchors are recorded in [`docs/PROVENANCE.md`](docs/PROVENANCE.md).

## License

Apache-2.0. See [`LICENSE`](LICENSE). The production dependency license inventory is in [`docs/DEPENDENCY_LICENSES.md`](docs/DEPENDENCY_LICENSES.md).
