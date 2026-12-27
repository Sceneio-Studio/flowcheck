# FlowCheck v0.1.0-rc.1 — Initial Source Release Candidate

**Tag:** `v0.1.0-rc.1`
**Repository:** [Sceneio-Studio/flowcheck](https://github.com/Sceneio-Studio/flowcheck)
**Release type:** GitHub prerelease (source release candidate) — **not production-ready**
**Packaged revision named by the archive:** `b3fa5e816433b0d0e269be43dbf4ab0072abfafb`
**Archive:** `flowcheck-source-release.zip` · SHA-256 `ba89cb1d21fabbb9b77f14b93e75afb3275bacba5161f56969411223c7ebfd1f`

FlowCheck has undergone substantial local validation, including real PostgreSQL and Redis integration testing and Playwright E2E testing. Docker runtime validation and hosted CI validation remain outstanding unless independently completed and verified. In this publication, both were completed on GitHub-hosted runners: CI run [52097499764](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52097499764) passed the full test job (including real PostgreSQL 17 and Redis 8 integration tests and Playwright E2E) and the Docker job (Compose build, start, health check, and smoke test on a disposable stack). That hosted run covers a fresh checkout; the original source archive was validated locally.

## What is in this release

- Uptime and website checks: HTTP, SSL, links, SEO, and Lighthouse.
- Persisted Playwright browser journeys with screenshots, logs, and traces.
- Visual journey recorder with replay.
- Fastify API with OpenAPI docs at `/docs`, React dashboard, and BullMQ-backed worker.
- Organizations, roles, organization-scoped API keys, CSRF protection, and SSRF protections.
- Schedules, email/webhook notifications, reports, and public read-only share links.
- CLI, GitHub composite action, and example workflow.
- Docker Compose stack: PostgreSQL, Redis, migrations, API, worker, nginx/web.
- Tests: unit, security, integration (PostgreSQL/Redis), and Playwright E2E.
- Documentation: `README.md`, `LICENSE` (Apache-2.0), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `PROJECT_STATUS.md`, `RELEASE_REPORT.md`, and `docs/` (`ARCHITECTURE.md`, `API.md`, `SECURITY.md`, `SELF_HOSTING.md`, `DEVELOPMENT.md`).

The first repository commit is a clean source import of the supplied archive. The archive contained no `.git` history, so repository history is not the original development history. `ZIP_CONTENTS.txt` names packaged revision `b3fa5e8`; earlier local validation documents named base revision `a632a37`. The relationship between the two cannot be verified without the original Git objects.

## Installation instructions

Requirements: Node.js 20+, pnpm 10, PostgreSQL for persistent use, Redis for BullMQ, Chromium for journeys and Lighthouse.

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

## Verification summary

| Check                                                 | Result                                                                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Local unit tests                                      | 8/8 passed                                                                                                             |
| Local security/SSRF tests                             | 19/19 passed                                                                                                           |
| Local default integration suite                       | 28 passed, 9 skipped                                                                                                   |
| Local real PostgreSQL 17.12 / Redis 8.0.2 integration | 37/37 passed                                                                                                           |
| Local Playwright E2E                                  | 1/1 passed                                                                                                             |
| Local typecheck, lint, format, build                  | Passed (Vite large-chunk advisory remains)                                                                             |
| Hosted CI run 52097499764, `test` job                 | Passed: build, typecheck, lint, format, unit 8/8, security 19/19, real PG/Redis integration 37/37, E2E, Compose config |
| Hosted CI run 52097499764, `docker` job               | Passed: Compose build, start, health check, smoke test; disposable stack removed                                       |

## Known limitations

- **Not production-ready.** Use for evaluation and self-hosted trials only.
- No production security review, hardening, or independent penetration test.
- No independent certification, and no completed dependency license/legal review.
- No hosted deployment or public demo instance.
- Docker was validated by a disposable CI stack. Long-running operation, upgrades, and backup/restore drills were not exercised.
- Redis authentication/TLS and container egress limits are not configured by the supplied Compose file.
- The web build reports a Vite large-chunk advisory (550.46 kB main chunk).
- Dependabot PR #1 (major `vitest` upgrade) is open and not merged.

## Security reporting

Do not open a public issue for a vulnerability. Report it privately through [GitHub Security Advisories](https://github.com/Sceneio-Studio/flowcheck/security/advisories/new). Include steps to reproduce, affected version or commit, and impact. Do not include real credentials or personal data. See `docs/SECURITY.md`.

## Source archive verification

Verify the downloaded `flowcheck-source-release.zip` with the attached `flowcheck-source-release.zip.sha256`:

```bash
shasum -a 256 -c flowcheck-source-release.zip.sha256
# or: sha256sum -c flowcheck-source-release.zip.sha256
```

Expected SHA-256: `ba89cb1d21fabbb9b77f14b93e75afb3275bacba5161f56969411223c7ebfd1f`.
