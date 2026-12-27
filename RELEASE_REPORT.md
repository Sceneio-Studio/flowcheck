# FlowCheck release report

**Date:** 2026-12-27
**Source archive:** FlowCheck (`flowcheck-source-release.zip`, SHA-256 `ba89cb1d21fabbb9b77f14b93e75afb3275bacba5161f56969411223c7ebfd1f`, 151 files)
**Packaged revision:** `b3fa5e816433b0d0e269be43dbf4ab0072abfafb` (named in `ZIP_CONTENTS.txt` and `RELEASE_NOTES.md`)
**Base revision named by earlier local validation:** `a632a37e180189565461b992f45894484d9bd0ec`
**Published repository:** [`Sceneio-Studio/flowcheck`](https://github.com/Sceneio-Studio/flowcheck) (public; owned by the `Sceneio-Studio` user account)
**Release:** [`v0.1.0-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.0-rc.1) — prerelease
**Release decision:** **Prerelease only — NOT production-ready**

This report separates evidence from the packaging workspace, evidence from hosted GitHub Actions, and work that remains unverified. It is not an independent penetration test, security certification, license legal review, or production deployment approval.

## Revision discrepancy

The supplied ZIP has no `.git` directory. `RELEASE_NOTES.md` and `ZIP_CONTENTS.txt` name packaged revision `b3fa5e8`. The earlier validation documents in the same archive (`PROJECT_STATUS.md`, `RELEASE_REPORT.md`) named base revision `a632a37`. Because the original Git objects were not supplied, this report does not claim the two revisions are identical. The repository history is a clean source import, not the original development history.

## Post-import repository changes

The first commit (`5f5e640`) contains the archive exactly. These later commits are repository-only fixes and documentation updates:

- `c557724` — fixed invalid composite action metadata in `integrations/github/action.yml` (`d inputs:` to `inputs:`); added least-privilege `contents: read` workflow permissions; made the example FlowCheck workflow manual-only so it does not fail on every push without repository variables; added issue templates and a pull request template.
- `2a591e8` — CI now runs `pnpm build` before `pnpm typecheck` (fresh checkouts resolve workspace types from `dist/*.d.ts`); documented the same order.
- `8c06ca8` — Prettier formatting of this report (the packaged version failed `pnpm format:check`).
- `73518cc` — fixed the real-Redis integration test to resolve `tsx` from the `apps/worker` workspace instead of the repository root.
- Later commits — documentation updated to reflect publication, hosted CI, and Docker CI results.

No security check, test assertion, or workflow security step was removed or weakened.

## Status summary

| Area                                         | Status                                | Evidence / limitation                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local unit tests                             | **PASSED**                            | `pnpm test:unit`: 8/8 tests in the packaging workspace.                                                                                                                                                                                                                                                                                                          |
| Local SSRF/security tests                    | **PASSED**                            | `pnpm test:security`: 19/19 tests, including special-use IPv6 and proxy attack cases.                                                                                                                                                                                                                                                                            |
| Local default integration harness            | **PASSED**                            | 28 passed, 9 skipped across 9 files; real-service files skip when URLs are absent.                                                                                                                                                                                                                                                                               |
| Local real PostgreSQL/Redis integration      | **PASSED**                            | 37/37 tests across 9 files on PostgreSQL 17.12 and Redis 8.0.2/BullMQ.                                                                                                                                                                                                                                                                                           |
| Local Playwright E2E                         | **PASSED**                            | 1/1 end-to-end flow, including registration, organizations, websites, checks, journeys/artifacts, schedules, public report UI, logout/login.                                                                                                                                                                                                                     |
| Local typecheck / lint / formatting          | **PASSED**                            | Recursive typecheck and lint passed with zero warnings; Prettier check passed.                                                                                                                                                                                                                                                                                   |
| Local recursive build                        | **PASSED with advisory**              | All workspace builds passed. Vite reports a 550.46 kB main chunk and recommends code splitting; advisory only.                                                                                                                                                                                                                                                   |
| Local dependency audit                       | **PASSED**                            | `pnpm audit --prod`: “No known vulnerabilities found.” Not a complete vulnerability review.                                                                                                                                                                                                                                                                      |
| Secret/artifact scan                         | **PASSED (scoped)**                   | Publication-time scan of the extracted archive found 0 private-key/AWS/GitHub/Slack/Google token matches, no real `.env` files, and only example/test email addresses. Not a guarantee against all secrets.                                                                                                                                                      |
| Dependency license inventory                 | **NOT VERIFIED (full compatibility)** | Installed manifests showed permissive licenses and no copyleft/source-available flags, but some nested manifests were unspecified and no legal review was performed.                                                                                                                                                                                             |
| Docker Compose configuration                 | **PASSED**                            | `docker compose -f deploy/docker/compose.yaml config --quiet` passed locally and in hosted CI.                                                                                                                                                                                                                                                                   |
| Dockerfile lint / YAML parsing               | **PASSED**                            | Hadolint 2.17.0 passed locally; workflow and action YAML parsed locally and GitHub Actions accepted the CI workflow.                                                                                                                                                                                                                                             |
| Docker image build and runtime               | **PASSED (hosted CI, disposable)**    | CI run [52097499764](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52097499764), `docker` job: built images, started the full stack, verified `/api/health` with `{"status":"ok","database":"up"}`, ran `deploy/docker/smoke.mjs` (`status: passed`), then removed the stack. This was not a long-running or production deployment.                   |
| Hosted GitHub Actions                        | **PASSED**                            | CI run [52097499764](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52097499764): `test` and `docker` jobs passed on commit `73518cc`. Earlier failures were fixed: typecheck-before-build ordering, Prettier formatting of this report, and `tsx` resolution in the Redis integration test. Later documentation-only runs also run the same workflow. |
| Hosted deployment / Vercel                   | **NOT VERIFIED**                      | No deployment was performed.                                                                                                                                                                                                                                                                                                                                     |
| Remote publication                           | **PERFORMED**                         | Public repository created under `Sceneio-Studio`; source pushed to `main`; release `v0.1.0-rc.1` published as a prerelease with the source ZIP and checksum.                                                                                                                                                                                                     |
| Private vulnerability reporting              | **ENABLED**                           | GitHub private vulnerability reporting is enabled; see `docs/SECURITY.md`.                                                                                                                                                                                                                                                                                       |
| Independent penetration test / certification | **NOT VERIFIED**                      | Not performed.                                                                                                                                                                                                                                                                                                                                                   |

## Hosted CI detail (run 52097499764)

- `test` job: `pnpm install --frozen-lockfile`; Playwright Chromium install; `pnpm build`; `pnpm typecheck`; `pnpm lint`; `pnpm format:check`; unit **8/8**; security **19/19**; real PostgreSQL 17 + Redis 8 integration **37/37** across 9 files; Playwright E2E passed; `docker compose config --quiet` passed.
- `docker` job: `docker compose build`; `docker compose up -d`; `/api/health` returned `{"status":"ok","database":"up"}`; `node deploy/docker/smoke.mjs` returned `status: passed`; stack logs collected and stack removed.

## Implemented and verified fixes

- Added organization/website binding to recorder sessions at both API and worker boundaries; added CSRF to execution cancellation and tenant-alignment checks to journey, worker, notification, and website queries.
- Removed API-key and share-link hash disclosure; sanitized public reports and unexpected 500 responses; redacted website verification hashes and rejected embedded URL credentials.
- Added a loopback SSRF proxy for Chromium journeys, recorder, and Lighthouse with per-request validation, pinned HTTP connections, validated HTTPS tunnels, direct-DNS blackholing, and cleanup. Webhooks use safe fetch and do not follow redirects.
- Expanded special-use IPv6 classification, redirect credential/body handling, and artifact traversal/symlink protection.
- Added the public `/public/reports/:token` UI and sanitized API representation; recorder replay now honors `?journey=` and saving no longer clears recorder state.
- Routed CLI and GitHub Action journey runs to the saved-journey endpoint with required journey IDs; the generic checks endpoint now rejects impossible journey requests with guidance.
- Removed implicit recorder token/localhost fallbacks and documented explicit worker configuration.
- Replaced hard-coded landing-page metrics with truthful capability descriptions.
- Added architecture, API, security, self-hosting, development, contribution, conduct, changelog, and this report.

## Remaining release blockers and required next actions

1. **Production security review:** review Redis authentication/TLS, container egress, resource isolation, secret rotation, backup/restore drill, TLS termination, and deployment hardening. Perform an independent security assessment if required.
2. **License review:** resolve unspecified nested dependency manifests and obtain legal/compatibility review before making a broad Apache-2.0 redistribution claim.
3. **Hosted deployment:** none exists. Deploy and validate separately if wanted.
4. **Docker validation scope:** the stack passed a disposable CI run. Long-running operation, upgrades, and backup/restore were not tested.
5. **Dependabot PR #1:** proposes a major `vitest` upgrade and remains open.

**Bottom line:** the source is published as a validated release candidate. Local and hosted CI evidence cover tests, typecheck, lint, formatting, build, real PostgreSQL/Redis integration, Playwright E2E, and a disposable Docker Compose smoke run. The project is not claimed production-ready.

---

## Post-release addendum — 2026-12-27

This addendum was added after publication of `v0.1.0-rc.1`. It does not change the `v0.1.0-rc.1` tag, its release assets, or the original report above. The post-release changes listed here are included in `v0.1.1-rc.1`; see [`RELEASE_NOTES.md`](RELEASE_NOTES.md).

- **Revision provenance:** GitHub API lookups for `b3fa5e816433b0d0e269be43dbf4ab0072abfafb` and `a632a37e180189565461b992f45894484d9bd0ec` in the public repository returned HTTP 422 (`No commit found for SHA`). The ZIP has no Git metadata. The discrepancy remains unresolved; verified anchors and evidence are in [`docs/PROVENANCE.md`](docs/PROVENANCE.md).
- **Fresh-install verification:** a clean clone was installed and run from source on macOS arm64 with Node.js 26.15.0, pnpm 10.34.10, PostgreSQL 17.11, and Redis 8.8.6. Migrations applied twice; health endpoints passed; all five check types passed on Sceneio Studio's own site; a five-step Playwright journey passed with a PNG screenshot and trace ZIP; reports/share link and CLI commands passed. Local Docker was unavailable. Full results are in [`PROJECT_STATUS.md`](PROJECT_STATUS.md).
- **Adoption fixes prepared on `main` (not in the tag):** fixed invisible primary link buttons caused by an unlayered `a` color rule; fixed `.env.example` quoting and documented that `.env` must be exported; replaced the stale journey template; bound dev servers to loopback by default; constrained TypeScript type roots to the repository; updated CI actions to Node.js 24 runtimes (`actions/checkout@v7`, `actions/setup-node@v7`, `pnpm/action-setup@v6`); added screenshots, tutorials, beta guide, install checklist, known limitations, provenance note, dependency license inventory, and feedback issue form. These changes were verified locally (build, typecheck, lint, format, unit 8/8, security 19/19, real PG/Redis integration 37/37, E2E 1/1). Hosted CI passed on `main` in run [52106616429](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52106616429) (`test` and `docker` jobs).
- **Dependabot PR #1:** closed because `@vitest/mocker` 4.1.11 is still affected by GHSA-qxg6-89mg-rqv8. Replacement branch `deps/vitest-4.1.12` (vitest 4.1.12) passed local checks and hosted CI run [52107284233](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52107284233), was rebased onto `e010ed1` (commit `a4ae4d9`), and was fast-forward merged into `main` because the ruleset forbids merge commits. Hosted CI run [52109023245](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52109023245) passed on `a4ae4d9`.
- **Docs commit `e010ed1`:** pushed to `main` after review; hosted CI run [52108945096](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52108945096) passed.
- **Audit:** `pnpm audit --prod` is clean. A full `pnpm audit` reports one moderate dev-only advisory (`esbuild <=0.24.2` via `drizzle-kit`).
- **Dependency licenses:** generated [`docs/DEPENDENCY_LICENSES.md`](docs/DEPENDENCY_LICENSES.md): 197 production packages across 10 license expressions; one MPL-2.0 package (`axe-core@4.14.1`). `pnpm audit --prod` reports no known vulnerabilities. Legal compatibility review remains open.
- **Remaining gaps:** see [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md). The project remains **not production-ready**.
