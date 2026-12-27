# FlowCheck — Project Status

> Living implementation tracker. Results below were executed in this workspace on
> 2026-12-27. This is not a production-readiness or publication claim.

**Product:** FlowCheck — “Know when your website stops working. Before your customers do.”
**Creator:** Sceneio Studio
**License:** Apache-2.0 (dependency/legal compatibility review remains open)
**Source archive:** FlowCheck
**Base revision:** `a632a37e180189565461b992f45894484d9bd0ec`

## Environment and repository

| Item | Verified finding |
|---|---|
| Runtime | Debian 13 Linux KVM container, Node.js v20.20.2, pnpm 10.34.10 |
| Git | `main`, origin `https://github.com/sceneio-studio/flowcheck.git`; local-only at the user's request; no push or public release |
| Backup | Verified Git bundle and tracked archive retained outside the source archive for base revision `a632a37` |
| PostgreSQL | Real PostgreSQL 17.12 user-space service on `127.0.0.1:55432` during the real-service test run |
| Redis | Real Redis 8.0.2 with AOF on `127.0.0.1:56379` during the real-service test run |
| Browser | Real Chromium/Chrome Headless Shell through Playwright |
| Docker | **BLOCKED**: no usable daemon or `/var/run/docker.sock`; static Compose/Hadolint checks only |
| GitHub / Vercel | No usable GitHub credential in this environment; no hosted Actions run or deployment. Vercel connector was enabled, but no project/deployment was created. |

The original backup checksums are:

- Bundle: `561cb94e1b61433a60496699620ffe9242c74d25454ee2ffcefbee4d2bcc2aa8`
- Tracked archive: `db60dcd3f3edfec29e77ff373a8520c2f48869c221c6412843260b9b49a520a5`

`git bundle verify` reported complete history. Final test logs are retained outside the source archive.

## Final verified local results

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
| Redacted secret/artifact scan | 0 high-confidence token/private-key matches; no tracked data/artifact files; only example env files |

The default integration harness uses PGlite and the explicit in-memory queue.
The real-service run used dedicated disposable PostgreSQL and Redis services;
it did not silently substitute another database or queue. The historical manual
Redis AOF restart probe also verified sentinel and BullMQ job persistence across
a graceful restart; that probe was separate from the automated Vitest cases.

## Implemented fixes in this mission

- Recorder organization/website binding, CSRF cancellation, journey/worker/notification tenant alignment, and suite scoping.
- API-key/share-token hash non-disclosure, sanitized public reports and 500 responses, website verification-hash redaction, and embedded-credential URL rejection.
- DNS-pinned safe fetch, redirect credential/body handling, webhook redirect refusal, expanded IPv6 classification, artifact symlink protection, and a loopback Chromium SSRF proxy for journeys, recorder, and Lighthouse.
- Public report UI, recorder replay selection, truthful landing-page content, CLI/GitHub Action journey routing, and explicit recorder configuration.
- Architecture, API, security, self-hosting, development, contribution, conduct, changelog, and release-status documentation.

## Deployment and release blockers

**Not production-ready and not published.** The following remain open:

1. **Docker runtime — BLOCKED.** Build/start the Compose stack on a Docker-capable host, inspect health/logs, and run `node deploy/docker/smoke.mjs`. Static configuration validation is not runtime evidence.
2. **Hosted Actions — NOT VERIFIED.** No actual hosted run has occurred. Configure authentication outside chat, inspect remote history, and record a real run URL/result before marking it passed.
3. **Hosted deployment / Vercel — NOT VERIFIED.** No deployment was performed or authorized.
4. **Production security review — NOT VERIFIED.** Review Redis authentication/TLS, container egress, resource isolation, secret rotation, backup/restore, TLS, and deployment hardening. No complete penetration test or independent certification was performed.
5. **License review — NOT VERIFIED.** The installed dependency inventory found no copyleft/source-available flags, but some nested manifests are unspecified and no legal review was performed.
6. **Publication — NOT PERFORMED (constraint).** Do not push, publish, create a public release, or deploy without explicit confirmation. Never reset, force-push, or overwrite unrelated remote content.

See [`RELEASE_REPORT.md`](RELEASE_REPORT.md) for the complete status-labelled report and [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md) for the reproducible Docker procedure.
