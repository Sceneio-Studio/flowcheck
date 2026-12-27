# FlowCheck v0.1.1-rc.1 — Maintenance and Onboarding Release Candidate

**Tag:** `v0.1.1-rc.1`
**Repository:** [Sceneio-Studio/flowcheck](https://github.com/Sceneio-Studio/flowcheck)
**Release type:** GitHub prerelease (source release candidate) — **not production-ready**
**Previous release:** [`v0.1.0-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.0-rc.1) (unchanged)
**Archive:** `flowcheck-source-release.zip` · SHA-256 in `flowcheck-source-release.zip.sha256` (attached to this release; the archive is built from the tagged commit)

FlowCheck v0.1.1-rc.1 is a maintenance and onboarding release candidate. It contains all of `v0.1.0-rc.1` plus post-release fixes, documentation, screenshots, beta testing materials, updated CI action runtimes, and a security-motivated Vitest upgrade.

This is not a production-readiness claim. `v0.1.0-rc.1` and its assets were not changed.

## What is in this release

### Product features (same as v0.1.0-rc.1)

- Uptime and website checks: HTTP, SSL, links, SEO, and Lighthouse.
- Persisted Playwright browser journeys with screenshots, logs, and traces.
- Visual journey recorder with replay.
- Fastify API with OpenAPI docs at `/docs`, React dashboard, and BullMQ-backed worker.
- Organizations, roles, organization-scoped API keys, CSRF protection, and SSRF protections.
- Schedules, email/webhook notifications, reports, and public read-only share links.
- CLI, GitHub composite action, and example workflow.
- Docker Compose stack: PostgreSQL, Redis, migrations, API, worker, nginx/web.
- Tests: unit, security, integration (PostgreSQL/Redis), and Playwright E2E.

### Changes since v0.1.0-rc.1

- **Onboarding fixes:**
  - Fixed invisible primary link buttons ("Add website" in the header and dashboard) by moving base element CSS into `@layer base`.
  - Fixed `.env.example` (`SMTP_FROM` quoting, loopback `HOST` with a container note) and documented that the apps do not load `.env` automatically (`set -a; . ./.env; set +a`).
  - Replaced the stale journey editor template with a minimal `goto` + `screenshot` template.
  - Bound the Vite dev server to `127.0.0.1` by default (the `vite preview` script still binds `0.0.0.0`).
  - Limited TypeScript `typeRoots` to the repository so a clone inside another Node workspace does not fail to build.
- **CI:**
  - Updated workflows to `actions/checkout@v7`, `actions/setup-node@v7`, and `pnpm/action-setup@v6` to clear the Node.js 20 action runtime deprecation warning.
- **Dependencies:**
  - Upgraded `vitest` from `3.2.4` to `4.1.12` (lockfile refreshed; `package.json` and `pnpm-lock.yaml` only). This supersedes Dependabot PR #1 (Vitest 4.1.11), which could not clear GHSA-qxg6-89mg-rqv8 in `@vitest/mocker`. The vitest, `@vitest/mocker`, and tinypool alerts are fixed; Dependabot PR #1 was closed.
- **Documentation and beta materials:**
  - Added genuine application screenshots in `docs/screenshots/` and rewrote `README.md` with installation and environment steps, configuration, first website scan and first browser journey tutorials, CLI and API examples, screenshots, and security limitations.
  - Added `docs/BETA_TESTING.md`, `docs/INSTALL_CHECKLIST.md`, `docs/KNOWN_LIMITATIONS.md`, `docs/PROVENANCE.md`, `docs/DEPENDENCY_LICENSES.md`, `.github/ISSUE_TEMPLATE/beta_feedback.yml`, and an authorization/privacy confirmation to the bug report form.
  - Updated `docs/DEVELOPMENT.md`, `docs/SELF_HOSTING.md`, `docs/API.md`, `docs/SECURITY.md`, `deploy/docker/README.md`, `PROJECT_STATUS.md`, `CHANGELOG.md`, and `RELEASE_REPORT.md`.
- No test, security check, or authorization control was removed or weakened.

## Verification summary

Hosted GitHub Actions CI (both `test` and `docker` jobs) passed on the following runs:

- Run [52106616429](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52106616429) — `main`, commit `a6255cf` (onboarding changes).
- Run [52108945096](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52108945096) — `main`, commit `e010ed1` (documentation).
- Run [52109013244](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52109013244) — `deps/vitest-4.1.12`, commit `a4ae4d9` (Vitest 4.1.12 branch).
- Run [52109023245](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52109023245) — `main`, commit `a4ae4d9` (Vitest 4.1.12 merged).
- Run [52109637589](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52109637589) — `main`, commit `edfb285` (documentation).

Each run covers build, typecheck, lint, formatting, unit tests (8/8), security/SSRF tests (19/19), real PostgreSQL 17 and Redis 8 integration tests (37/37), Playwright E2E, Compose configuration, and the disposable Docker Compose build/start/health/smoke job.

| Check                                   | Result                                                                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Local validation in the adoption pass   | build, typecheck, lint, format, unit 8/8, security 19/19, real PostgreSQL/Redis integration 37/37, Playwright E2E 1/1 passed |
| Local `pnpm audit --prod`               | No known vulnerabilities found                                                                                               |
| Hosted CI (`test` and `docker` jobs)    | Passed on all runs listed above                                                                                              |
| Fresh-install source run on macOS arm64 | Passed (see `PROJECT_STATUS.md`)                                                                                             |
| v0.1.1-rc.1 release-preparation commit  | Documentation-only; hosted CI runs on push to `main`                                                                         |

## Installation instructions

Requirements: Node.js 20+, pnpm 10.34.10 (pinned in `packageManager`), PostgreSQL 17, Redis 8, Chromium for journeys and Lighthouse.

```bash
pnpm install --frozen-lockfile
pnpm --filter @flowcheck/web exec playwright install --with-deps chromium
pnpm --filter @flowcheck/database db:migrate
pnpm build
pnpm dev
```

Or verify a checkout:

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

See `README.md`, `docs/DEVELOPMENT.md`, and `.env.example` for configuration and real PostgreSQL/Redis test setup.

## Docker instructions

```bash
cp deploy/docker/.env.example deploy/docker/.env
# Replace every placeholder secret in deploy/docker/.env
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml build
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml up -d
node deploy/docker/smoke.mjs
```

The web application listens on `http://localhost:8080` by default. Stop and remove the disposable stack with `docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml down -v`. See `deploy/docker/README.md` and `docs/SELF_HOSTING.md`.

## Known limitations

- **Not production-ready.** Use for evaluation and self-hosted trials only.
- No production security review, hardening review, or independent penetration test.
- No independent certification, and no completed dependency license/legal review. One production package (`axe-core@4.14.1`) is MPL-2.0; see `docs/DEPENDENCY_LICENSES.md`.
- No hosted deployment or public demo instance.
- Docker was validated by a disposable CI stack. Long-running operation, upgrades, and backup/restore drills were not exercised. No scan, journey, or Lighthouse run was executed inside Compose in CI.
- Redis authentication/TLS and container egress limits are not configured by the supplied Compose file.
- The `v0.1.0-rc.1` archive revision provenance remains unresolved (see `docs/PROVENANCE.md`). The `v0.1.1-rc.1` archive is built from its public tagged commit.
- A full `pnpm audit` reports one moderate dev-only advisory (`esbuild <=0.24.2` via `drizzle-kit`). Production dependencies are clean.
- The web build reports a Vite large-chunk advisory.
- UI and trace gaps remain: execution detail labels screenshots "Failure evidence" for passed runs, traces have no DOM snapshots, and the dashboard journey count shows `—`.
- Package manifests keep version `0.1.0`; identify this release by the tag `v0.1.1-rc.1`.

## Security reporting

Do not open a public issue for a vulnerability. Report it privately through [GitHub Security Advisories](https://github.com/Sceneio-Studio/flowcheck/security/advisories/new). Include steps to reproduce, affected version or commit, and impact. Do not include real credentials or personal data. See `docs/SECURITY.md`.

## Source archive verification

Verify the downloaded `flowcheck-source-release.zip` with the attached `flowcheck-source-release.zip.sha256`:

```bash
shasum -a 256 -c flowcheck-source-release.zip.sha256
# or: sha256sum -c flowcheck-source-release.zip.sha256
```

The checksum for this release is recorded in the GitHub release body and in `flowcheck-source-release.zip.sha256`.
