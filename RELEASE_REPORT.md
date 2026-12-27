# FlowCheck release report

**Date:** 2026-12-27
**Source archive:** FlowCheck
**Base revision:** `a632a37e180189565461b992f45894484d9bd0ec`
**Destination:** `sceneio-studio/flowcheck` (configured, not pushed)
**Release decision:** **BLOCKED — not release-ready**

This report distinguishes executed local evidence from unavailable hosted or privileged validation. It is not an independent penetration test, security certification, license legal review, or production deployment approval.

## Status summary

| Area                                         | Status                                | Evidence / limitation                                                                                                                                                                                                             |
| -------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository preservation                      | **PASSED**                            | Base backup bundle and tracked archive verified outside the source archive. No reset, force-push, or remote overwrite performed.                                                                                                  |
| Local unit tests                             | **PASSED**                            | `pnpm test:unit`: 8/8 tests. Log retained outside the source archive.                                                                                                                                                             |
| SSRF/security tests                          | **PASSED**                            | `pnpm test:security`: 19/19 tests, including special-use IPv6 and real proxy attack cases. Log: `.../security.log`.                                                                                                               |
| Default integration harness                  | **PASSED**                            | 28 passed, 9 skipped across 9 files; real-service files skip when URLs are absent. Log: `.../integration-default.log`.                                                                                                            |
| Real PostgreSQL/Redis integration            | **PASSED**                            | 37/37 tests across 9 files on PostgreSQL 17.12 and Redis 8.0.2/BullMQ. Log: `.../integration-real.log`.                                                                                                                           |
| Playwright E2E                               | **PASSED**                            | 1/1 end-to-end flow, including registration, organizations, websites, checks, journeys/artifacts, schedules, public report UI, logout/login. Log: `.../e2e.log`.                                                                  |
| Typecheck / lint / formatting                | **PASSED**                            | Recursive typecheck and lint passed with zero warnings; Prettier check passed. Logs: `.../typecheck.log`, `.../lint.log`, `.../format.log`.                                                                                       |
| Recursive build                              | **PASSED with advisory**              | All workspace builds passed. Vite reports a 550.46 kB main chunk and recommends code splitting; this is an advisory, not a failed build. Log: `.../build.log`.                                                                    |
| Dependency audit                             | **PASSED**                            | `pnpm audit --prod`: “No known vulnerabilities found.” This is not a complete vulnerability review.                                                                                                                               |
| Secret/artifact scan                         | **PASSED (scoped)**                   | Redacted high-confidence scan found 0 private-key/AWS/GitHub/Slack token matches and no tracked data/artifact files. Only `.env.example` files were present. This is not a guarantee against all secrets.                         |
| Dependency license inventory                 | **NOT VERIFIED (full compatibility)** | Installed manifests showed permissive licenses and no copyleft/source-available flags, but some nested manifests were unspecified and no legal review was performed. Apache-2.0 project licensing is not independently certified. |
| Docker Compose configuration                 | **PASSED (static)**                   | Standalone Compose v5.8.1 `config --quiet` passed. Log: `.../compose-config.log`.                                                                                                                                                 |
| Dockerfile lint / YAML parsing               | **PASSED (static)**                   | Hadolint 2.17.0 passed; CI, example workflow, and composite action YAML parsed. Logs: `.../hadolint.log`, `.../yaml.log`.                                                                                                         |
| Docker image build and runtime               | **BLOCKED**                           | No Docker CLI daemon or `/var/run/docker.sock`; no image build, container startup, health check, or smoke test succeeded. Do not retry privileged operations in this sandbox.                                                     |
| Hosted GitHub Actions                        | **NOT VERIFIED**                      | No hosted run was performed. Workflow syntax is checked locally only; a hosted run URL/result is required before calling Actions passed.                                                                                          |
| Hosted deployment / Vercel                   | **NOT VERIFIED**                      | No deployment was performed. The enabled Vercel connector does not establish a deployment target or release.                                                                                                                      |
| Remote publication                           | **NOT PERFORMED (constraint)**        | The user required local-only handling. No push, public release, or deployment occurred.                                                                                                                                           |
| Independent penetration test / certification | **NOT VERIFIED**                      | Not performed. Critical/high findings were addressed locally, but unresolved production risks remain listed below.                                                                                                                |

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

## Evidence files

Final logs and the original recoverable backups are retained outside the source archive.

- External recovery bundle (retained outside the source archive)
  SHA256 `561cb94e1b61433a60496699620ffe9242c74d25454ee2ffcefbee4d2bcc2aa8`
- External tracked archive (retained outside the source archive)
  SHA256 `db60dcd3f3edfec29e77ff373a8520c2f48869c221c6412843260b9b49a520a5`

`git bundle verify` reported a complete history for base revision `a632a37`.

## Remaining release blockers and required next actions

1. **Docker runtime:** on a Docker-capable host, run the exact commands in `docs/SELF_HOSTING.md`, build/start the stack, inspect health/logs, and run `node deploy/docker/smoke.mjs`. Until then Docker runtime is **BLOCKED**.
2. **Hosted CI:** configure authentication outside chat, inspect the existing remote history, and run the workflows on a hosted runner. Record the actual run URL and result; do not infer a pass from YAML parsing.
3. **Production security review:** review Redis authentication/TLS, container egress, resource isolation, secret rotation, backup/restore, TLS termination, and deployment hardening. Perform an independent security assessment if required.
4. **License review:** resolve unspecified nested dependency manifests and obtain legal/compatibility review before making a broad Apache-2.0 redistribution claim.
5. **Publication/deployment:** require explicit user confirmation. Do not push, publish, create a public release, or deploy from this local-only session.

**Bottom line:** substantial local fixes and real-service verification are complete, but the project is not claimed production-ready or released.
