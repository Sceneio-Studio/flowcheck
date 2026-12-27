# First-time installation checklist

Use this checklist for a clean source installation of the current `main` tree or a fresh checkout of the release tag. Tick each item and record the result. If a step fails, capture the command, the output, the operating system, Node.js version, and pnpm version.

**Authorization rule:** only register, scan, or run browser journeys against websites you own or have written permission to test. Do not use third-party sites, contact forms, or production accounts as test targets.

## 1. Prerequisites

- [ ] Operating system and versions noted (for example macOS 26 arm64, Ubuntu 24.04, Windows/WSL).
- [ ] Node.js 20 or newer installed (`node --version`).
- [ ] The pinned pnpm installed and on `PATH`: `pnpm --version` prints `10.34.10`. If not:
  ```bash
  npm install -g pnpm@10.34.10
  ```
- [ ] PostgreSQL 17 available (or a connection string to one). The default URL is `postgres://flowcheck:flowcheck@localhost:5432/flowcheck`.
- [ ] Redis 8 available (or a Redis URL). The default is `redis://localhost:6379`.
- [ ] Optional: Docker with Compose for the container path (skip local PostgreSQL, Redis, and Node.js for that path).
- [ ] A test website you own or have written permission to scan, plus a public HTTPS URL for a browser journey if possible.

## 2. Get the code

- [ ] Clone the repository:
  ```bash
  git clone https://github.com/Sceneio-Studio/flowcheck.git
  cd flowcheck
  ```
- [ ] Run from the current `main` or check out the tag you intend to test (`git checkout v0.1.1-rc.1`). Record the commit with `git rev-parse --short HEAD`.
- [ ] Confirm the working tree is clean (`git status`).

## 3. Install dependencies and Chromium

- [ ] Install exactly from the lockfile:
  ```bash
  pnpm install --frozen-lockfile
  ```
- [ ] Install Playwright Chromium:
  ```bash
  pnpm --filter @flowcheck/web exec playwright install --with-deps chromium
  ```
  On Debian/Ubuntu, `--with-deps` installs OS libraries with administrator rights. On macOS it installs the browser; a preinstalled Chromium can be set with `CHROMIUM_EXECUTABLE_PATH`.
- [ ] The install finishes without errors. The "Ignored build scripts" notice is expected with pnpm 10 and does not block builds in this repository.

## 4. Create the database and queue

- [ ] PostgreSQL is accepting connections (`pg_isready`).
- [ ] Create the role and database matching your URL, or adapt the URL in `.env`:
  ```sql
  CREATE USER flowcheck WITH PASSWORD 'flowcheck';
  CREATE DATABASE flowcheck OWNER flowcheck;
  ```
- [ ] Redis answers `PONG` (`redis-cli ping`).
- [ ] Keep a separate, disposable Redis instance or database for the integration tests. Do not point tests at the Redis used by a running dev worker.

## 5. Configure the environment

- [ ] Copy the template:
  ```bash
  cp .env.example .env
  ```
- [ ] Edit `.env` and replace every placeholder secret:
  - `SESSION_SECRET`: 32+ random bytes (for example `openssl rand -hex 32`).
  - `ENCRYPTION_KEY`: a long random value (for example `openssl rand -base64 32`).
  - `WORKER_INTERNAL_TOKEN`: a long random value shared by API and worker (for example `openssl rand -hex 24`).
  - `DATABASE_URL` and `REDIS_URL`: your PostgreSQL 17 and Redis 8 endpoints.
  - `ARTIFACT_DIR`: an absolute or working-directory path that the API and worker can both write.
  - `WORKER_INTERNAL_URL`: `http://127.0.0.1:3002` to enable the visual recorder proxy, or empty to disable it.
  - `SMTP_*`: optional. Leave empty if email notifications are not needed.
  - `ALLOW_PRIVATE_TARGETS`: keep `false` unless you run an explicitly approved disposable test network.
- [ ] Confirm `.env` is ignored by Git (`git status` does not list it).
- [ ] Export the variables into the shell that will run commands. The apps do **not** load `.env` automatically:
  ```bash
  set -a
  . ./.env
  set +a
  ```
- [ ] Quick check without printing secrets: `test -n "$DATABASE_URL" && echo "environment exported"`.

## 6. Migrate, build, and start

- [ ] Apply migrations:
  ```bash
  pnpm --filter @flowcheck/database db:migrate
  ```
  Running the command a second time must also succeed (idempotent).
- [ ] Build the workspace:
  ```bash
  pnpm build
  ```
- [ ] Start all three development processes in the same shell (with the exported environment):
  ```bash
  pnpm dev
  ```
- [ ] Logs show the API listening on `127.0.0.1:3001`, the Vite web app on `127.0.0.1:5173`, and the worker recorder on `127.0.0.1:3002` (when the token is set). With the example `.env` and the Vite dev script, all dev listeners bind loopback by default.

## 7. Verify services and health endpoints

In a second terminal:

- [ ] API liveness: `curl -sS http://127.0.0.1:3001/health` returns `{"status":"ok",...}`.
- [ ] API readiness: `curl -sS http://127.0.0.1:3001/api/health` returns `{"status":"ok","database":"up"}`.
- [ ] OpenAPI UI: `http://127.0.0.1:3001/docs/` returns the API documentation.
- [ ] Web app: `http://localhost:5173/` (or `http://127.0.0.1:5173/`) returns the FlowCheck page.
- [ ] Worker recorder health (optional):
  ```bash
  curl -sS -H "x-worker-token: $WORKER_INTERNAL_TOKEN" http://127.0.0.1:3002/health
  ```
  returns `{"status":"ok","service":"flowcheck-recorder",...}`.

## 8. First website scan

- [ ] Register at `/register` with a real email you control and a password of at least 10 characters. There are no demo credentials.
- [ ] Create an organization.
- [ ] Add a website you are authorized to test (`Websites` → `Add website` → `Save website`).
- [ ] Run HTTP, SSL, SEO signals, Link scan, and Lighthouse checks from the website page.
- [ ] Wait for the worker to finish each execution and confirm the status and measured details in `Executions`.
- [ ] Confirm the website status badge updates (`healthy` or `down`) and recent executions appear on the dashboard.

## 9. First browser journey

- [ ] Open `Browser journeys`, select the website, and replace the example URL in the JSON definition with your authorized target.
- [ ] Include a `goto`, an assertion (`assertText` or `assertVisible`), a `screenshot`, and an `assertUrl` step. See the README tutorial.
- [ ] Save the journey.
- [ ] Start it from `Inspect / replay` → `Replay`, or with the CLI/API.
- [ ] Open the execution detail. Confirm each step passed, the screenshot opens as a PNG, and the `Trace` button downloads a ZIP.
- [ ] Confirm files exist under `$ARTIFACT_DIR/<execution-id>/`.
- [ ] Open `Reports`, confirm the summary is built from stored executions, create a share link, and open the public report page in a private window.

## 10. CLI check (optional)

- [ ] Create an organization API key from `Organization` settings (or `POST /api/organizations/:orgId/api-keys`). The raw key is shown once.
- [ ] Run:
  ```bash
  node apps/cli/dist/index.js login --url http://127.0.0.1:3001 --api-key 'fc_...' --org '<org-id>'
  node apps/cli/dist/index.js config
  node apps/cli/dist/index.js websites list
  node apps/cli/dist/index.js run --website '<website-id>' --type http
  node apps/cli/dist/index.js executions list
  ```
- [ ] Confirm `~/.config/flowcheck/config.json` has user-only permissions (`-rw-------`).

## 11. Automated checks (optional, recommended for contributors)

- [ ] Static checks:
  ```bash
  pnpm build && pnpm typecheck && pnpm lint && pnpm format:check
  ```
- [ ] Unit and security tests:
  ```bash
  pnpm test:unit
  pnpm test:security
  ```
- [ ] Real-service integration tests against a disposable PostgreSQL admin URL and disposable Redis:
  ```bash
  export FLOWCHECK_TEST_POSTGRES_ADMIN_URL='postgres://flowcheck:flowcheck@127.0.0.1:5432/postgres'
  export FLOWCHECK_TEST_REDIS_URL='redis://127.0.0.1:6379'
  pnpm test:integration
  ```
- [ ] Browser E2E (start it with the dev stack stopped so port 5173 is free):
  ```bash
  pnpm test:e2e
  ```

## 12. Stop and clean up

- [ ] Stop `pnpm dev` with `Ctrl+C`.
- [ ] Stop disposable PostgreSQL/Redis services if you started them only for this test.
- [ ] Keep `.env`, database dumps, and artifacts out of commits.
- [ ] Send feedback using [`BETA_TESTING.md`](BETA_TESTING.md) or the GitHub feedback/bug issue templates.

## Troubleshooting

| Symptom                                                           | Cause and fix                                                                                                                                        |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `This project requires pnpm 10.34.10 ... has not been installed`  | Install the pinned pnpm (`npm install -g pnpm@10.34.10`) or use `npx pnpm@10.34.10`.                                                                 |
| `set -a; . ./.env` fails on `SMTP_FROM` in the `v0.1.0-rc.1` tag  | The `v0.1.0-rc.1` tag had an unquoted `<...>` value. Quote it (`SMTP_FROM="FlowCheck <noreply@example.com>"`) or use `v0.1.1-rc.1` / current `main`. |
| Migrations connect to the wrong database                          | The variable was not exported. Run `set -a; . ./.env; set +a` in the same shell.                                                                     |
| `postmaster became multithreaded during startup` on macOS         | Start PostgreSQL with a valid locale, for example `LC_ALL=en_US.UTF-8 pg_ctl ... start`.                                                             |
| Redis integration tests time out with jobs stuck in `queued`      | The test Redis is shared with a running dev worker. Use a dedicated disposable Redis instance for tests.                                             |
| Browser journey or scan fails on `example.com`                    | `example.com` is an IANA documentation domain and now discourages monitoring use. Use a site you own.                                                |
| `401` appears in the browser console on the login page            | The app checks for an existing session. This unauthenticated response is expected before sign-in.                                                    |
| "Add website" button is a blank dark box on the `v0.1.0-rc.1` tag | Known CSS bug in `v0.1.0-rc.1`, fixed in `v0.1.1-rc.1` (unlayered `a` color rule). Use `v0.1.1-rc.1` or current `main`.                              |
| Lighthouse or journey cannot find Chromium                        | Run `pnpm --filter @flowcheck/web exec playwright install chromium` or set `CHROMIUM_EXECUTABLE_PATH`.                                               |
