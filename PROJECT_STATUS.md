# FlowCheck — Project Status

> Living implementation tracker. Local results were executed in the packaging workspace on 2026-12-27. Hosted results below were executed on GitHub after publication. This is not a production-readiness claim.

**Product:** FlowCheck — “Know when your website stops working. Before your customers do.”
**Creator:** Sceneio Studio
**License:** Apache-2.0 (dependency/legal compatibility review remains open)
**Repository:** [Sceneio-Studio/flowcheck](https://github.com/Sceneio-Studio/flowcheck) (public)
**Release:** [`v0.1.0-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.0-rc.1) (prerelease, source release candidate)
**Packaged revision:** `b3fa5e816433b0d0e269be43dbf4ab0072abfafb` (named in `ZIP_CONTENTS.txt` and `RELEASE_NOTES.md`)
**Base revision named by earlier local validation:** `a632a37e180189565461b992f45894484d9bd0ec`

## Repository and publication

| Item | Verified finding |
|---|---|
| Repository owner | `Sceneio-Studio` (personal GitHub user account; no `sceneio-studio` organization exists) |
| Repository | `https://github.com/Sceneio-Studio/flowcheck`, public, default branch `main` |
| History | No `.git` history was present in the source ZIP. The first commit is a source import of the archive, not the original development history. |
| Hosted CI | GitHub Actions workflow `CI` passed both jobs (`test`, `docker`) on commit `73518cc` (run [52097499764](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52097499764)). See the Actions tab for later runs. |
| Docker runtime | **PASSED in hosted CI:** the `docker` job built the Compose images, started the full stack, verified `/api/health` (`{"status":"ok","database":"up"}`), ran `deploy/docker/smoke.mjs` (`status: passed`), and removed the disposable stack. |
| Secret scanning | GitHub secret scanning, push protection, Dependabot alerts, and private vulnerability reporting are enabled. |
| Local environment used for packaging validation | Debian 13 Linux KVM container, Node.js v20.20.2, pnpm 10.34.10 |
| Local PostgreSQL / Redis used for real-service tests | PostgreSQL 17.12 on `127.0.0.1:55432`, Redis 8.0.2 with AOF on `127.0.0.1:56379` |
| Browser | Real Chromium/Chrome Headless Shell through Playwright |
| Local Docker (packaging workspace) | **BLOCKED** there (no Docker daemon); later resolved by the hosted CI `docker` job above |
| Hosted deployment | **NOT PERFORMED** (no production or public demo deployment) |

The original local backup checksums recorded during packaging were:

- Bundle: `561cb94e1b61433a60496699620ffe9242c74d25454ee2ffcefbee4d2bcc2aa8`
- Tracked archive: `db60dcd3f3edfec29e77ff373a8520c2f48869c221c6412843260b9b49a520a5`

Those files are not part of this repository.

## Revision provenance

The source ZIP contains 151 files and no `.git` directory. `ZIP_CONTENTS.txt` and `RELEASE_NOTES.md` name revision `b3fa5e8`; `PROJECT_STATUS.md` (this file) and `RELEASE_REPORT.md` named base revision `a632a37`. The archive cannot prove how the two revisions relate. The repository history is a clean import:

1. `5f5e640` — exact contents of `flowcheck-source-release.zip`.
2. Later commits — repository-only fixes and documentation updates listed in `RELEASE_REPORT.md`.

## Final verified local results (packaging workspace, before import)

| Command or check | Result |
|---|---|
| `pnpm test:unit` | **8/8 passed** |
| `pnpm test:security` | **19/19 passed** |
| `pnpm test:integration` without real-service URLs | **28 passed, 9 skipped** across 9 files |
| `pnpm test:integration` with real PostgreSQL/Redis URLs | **37/37 passed** across 9 files |
| `tests/integration/postgres.test.ts` | **5/5 passed** on real PostgreSQL 17.12 |
| `tests/integration/redis.test.ts` | **4/4 passed** on real Redis/BullMQ 8.0.2 |
| `pnpm test:e2e` | **1/1 passed**, including the public shared-report UI route |
| `pnpm typecheck` | Passed across all recursive workspace projects |
| `pnpm lint` | Passed with zero warnings |
| `pnpm format:check` | Passed |
| `pnpm build` | Passed; Vite retains a 550.46 kB main-chunk advisory |
| Compose `config --quiet` | Passed with disposable CI environment values |
| Hadolint 2.17.0 | Passed with zero warnings |
| Workflow/action YAML parsing | Passed for CI, example workflow, and composite action |
| `pnpm audit --prod` | “No known vulnerabilities found” |
| Secret/artifact scan | 0 high-confidence token/private-key matches; no tracked data/artifact files; only example env files |

## Hosted CI results (GitHub-hosted `ubuntu-latest`, run 52097499764)

| Step | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed |
| Playwright Chromium install | Passed |
| `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check` | Passed |
| `pnpm test:unit` | **8/8 passed** |
| `pnpm test:security` | **19/19 passed** |
| Real PostgreSQL 17 and Redis 8 integration tests | **37/37 passed** across 9 files |
| `pnpm test:e2e` | Passed |
| `docker compose config --quiet` | Passed |
| Docker `compose build`, `up`, health check, `smoke.mjs` | Passed (`status: passed`); disposable stack removed |

## Implemented fixes before packaging

- Recorder organization/website binding, CSRF cancellation, journey/worker/notification tenant alignment, and suite scoping.
- API-key/share-token hash non-disclosure, sanitized public reports and 500 responses, website verification-hash redaction, and embedded-credential URL rejection.
- DNS-pinned safe fetch, redirect credential/body handling, webhook redirect refusal, expanded IPv6 classification, artifact symlink protection, and a loopback Chromium SSRF proxy for journeys, recorder, and Lighthouse.
- Public report UI, recorder replay selection, truthful landing-page content, CLI/GitHub Action journey routing, and explicit recorder configuration.
- Architecture, API, security, self-hosting, development, contribution, conduct, changelog, and release-status documentation.

## Open limitations

1. **Production security review — NOT VERIFIED.** Redis authentication/TLS, container egress isolation, resource limits, secret rotation, backup/restore drills, and TLS termination still need deployment-specific review.
2. **Independent penetration test / certification — NOT VERIFIED.** Not performed.
3. **License review — NOT VERIFIED.** No copyleft/source-available flags were observed in installed manifests, but some nested manifests are unspecified and no legal review was performed.
4. **Hosted deployment — NOT PERFORMED.** There is no public demo or production deployment.
5. **Docker validation scope.** The stack passed a disposable CI run, not a long-running or upgraded deployment, and backup/restore was not exercised.
6. **Open Dependabot PR.** PR #1 proposes a major `vitest` upgrade and is not merged.

**Not production-ready.** See [`RELEASE_REPORT.md`](RELEASE_REPORT.md) for the full report and [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md) for the deployment procedure.
