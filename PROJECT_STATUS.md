# FlowCheck — Project Status

> Living implementation tracker. Packaging validation was executed in the packaging workspace on 2026-12-27. The post-release adoption and onboarding pass was executed on a fresh clone on 2026-12-27. Hosted results below were executed on GitHub after publication. **This is not a production-readiness claim.**

**Product:** FlowCheck — “Know when your website stops working. Before your customers do.”
**Creator:** Sceneio Studio
**License:** Apache-2.0 (dependency/legal compatibility review remains open; inventory in [`docs/DEPENDENCY_LICENSES.md`](docs/DEPENDENCY_LICENSES.md))
**Repository:** [Sceneio-Studio/flowcheck](https://github.com/Sceneio-Studio/flowcheck) (public)
**Release:** [`v0.1.1-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.1-rc.1) (prerelease, maintenance source release candidate; [`v0.1.0-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.0-rc.1) is unchanged)
**Packaged revision named by the archive:** `b3fa5e816433b0d0e269be43dbf4ab0072abfafb` (unverified; see [`docs/PROVENANCE.md`](docs/PROVENANCE.md))
**Base revision named by earlier local validation:** `a632a37e180189565461b992f45894484d9bd0ec` (unverified; see [`docs/PROVENANCE.md`](docs/PROVENANCE.md))

## Repository and publication

| Item | Verified finding |
| --- | --- |
| Repository owner | `Sceneio-Studio` (personal GitHub user account; no `sceneio-studio` organization exists) |
| Repository | `https://github.com/Sceneio-Studio/flowcheck`, public, default branch `main` |
| History | No `.git` history was present in the source ZIP. The first commit `5f5e640` is a source import of the archive, not the original development history. |
| Published release | Tag `v0.1.0-rc.1` at commit `480a9c2`; prerelease with `flowcheck-source-release.zip` and `flowcheck-source-release.zip.sha256`. Tag assets were downloaded and the SHA-256 was verified. |
| Hosted CI (tag and main) | CI runs [52098316379](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52098316379) (`main`, `480a9c2`) and [52098732211](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52098732211) (tag) passed both `test` and `docker` jobs. |
| Docker runtime | **PASSED in hosted CI (disposable):** Compose build/start, `/api/health` (`{"status":"ok","database":"up"}`), and `deploy/docker/smoke.mjs` (`status: passed`). No scan or browser journey ran inside the containers; not a long-running deployment. |
| Secret scanning | GitHub secret scanning, push protection, Dependabot alerts, and private vulnerability reporting are enabled. |
| Local Docker (this machine) | **NOT AVAILABLE:** no Docker daemon installed; local container runtime could not be retested in the adoption pass. |
| Hosted deployment | **NOT PERFORMED** (no production or public demo deployment) |
| Hosted CI for post-release adoption changes | **PASSED** — run [52106616429](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52106616429) (`main`, `a6255cf`) passed `test` and `docker` jobs: build, typecheck, lint, format, unit 8/8, security 19/19, real PostgreSQL 17/Redis 8 integration 37/37, E2E, Compose config, and disposable Docker build/start/health/smoke. |
| Hosted CI for `main` (`e010ed1` and `a4ae4d9`) | **PASSED** — run [52108945096](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52108945096) (`e010ed1`, docs commit) and run [52109023245](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52109023245) (`a4ae4d9`, after merging vitest 4.1.12) both passed the `test` and `docker` jobs. |

## Revision provenance

The source ZIP contains 151 files and no `.git` directory, refs, objects, or pack files. `ZIP_CONTENTS.txt` and `RELEASE_NOTES.md` name revision `b3fa5e8`; the earlier validation documents inside the same archive named base revision `a632a37`. GitHub API lookups for both full SHAs in the public repository return HTTP 422 (`No commit found for SHA`), so neither exists in public history. The archive cannot prove how the two revisions relate.

The repository history is a clean import:

1. `5f5e640` — exact contents of `flowcheck-source-release.zip`.
2. Later commits — repository-only fixes and documentation updates listed in [`RELEASE_REPORT.md`](RELEASE_REPORT.md) and [`CHANGELOG.md`](CHANGELOG.md).

The discrepancy is unresolved and cannot be resolved from the available artifacts. Full evidence and the anchors that can be verified are in [`docs/PROVENANCE.md`](docs/PROVENANCE.md).

## Post-release fresh-install test (2026-12-27)

A clean clone of the public repository was installed and operated from source without reusing the developer environment. Target services were fresh and isolated: PostgreSQL 17.11 (`127.0.0.1:55432`), Redis 8.8.6 (`127.0.0.1:56379`), and a separate disposable Redis 8.8.6 (`127.0.0.1:56380`) for integration tests. Node.js 26.15.0 and pnpm 10.34.10 were used on macOS arm64. The authorized test website was Sceneio Studio's own site, `https://sceneio.pages.dev`. No Docker daemon was available.

| Step | Result |
| --- | --- |
| Clone public repository | Passed; clean checkout of `main` at `480a9c2`, then local adoption fixes applied. |
| `pnpm install --frozen-lockfile` | **Blocked first, then passed:** the machine's default pnpm wrapper refused the pinned `pnpm@10.34.10`. A temporary pnpm 10.34.10 installed the lockfile cleanly. README now states the pin and install options. |
| Playwright Chromium install | Passed (`playwright install --with-deps chromium` exited 0). |
| PostgreSQL 17 init and start | Passed after setting `LC_ALL=en_US.UTF-8` (Homebrew PostgreSQL refused to start without a valid locale). Documented in troubleshooting. |
| Redis 8 build/start (isolated) | Passed; built from official source because Redis was not installed. |
| Copy `.env.example` and source it | **Failed first:** unquoted `SMTP_FROM=FlowCheck <noreply@example.com>` broke `source`, and the apps do not auto-load `.env`. The template is fixed and README explains `set -a; . ./.env; set +a`. |
| Migrations (`db:migrate`) twice | Passed both runs; 23 tables created. |
| `pnpm build` | Passed; Vite large-chunk advisory remains (about 821 kB main JS chunk). |
| `pnpm dev` (after local loopback fix) | Passed; all three services bound `127.0.0.1` only. |
| Health endpoints | Passed: `/health`, `/api/health` (`database: up`), `/docs/`, web `/`, worker recorder `/health`. |
| Registration, organization, website via UI | Passed through real Playwright browser actions. |
| HTTP check | Passed: `HTTP 200` in about 780 ms. |
| SSL check | Passed: certificate valid, expiry returned. |
| SEO check | Passed: basic SEO signals look good. |
| Link scan | Passed: 37 links checked across 27 pages, no broken links (about 4.6 s). |
| Lighthouse check | Passed: mobile audit completed (about 13.6 s). |
| Browser journey | **Passed:** 5/5 steps, 1,668 ms. Goto, text assertion, visibility assertion, screenshot, URL assertion. |
| Journey artifacts | Screenshot downloaded: valid PNG, 1280×800, 526,617 bytes. Trace downloaded: valid ZIP, 2,556 bytes, 3 entries; contains actions/logs only (no DOM snapshots). |
| Reports and public share link | Passed: summary showed all recent checks passed and 100% pass rate; 7-day share link opened `/public/reports/:token` with reduced public data. |
| CLI | Passed: `login`, `config`, `websites list`, `run --type journey` (queued → passed), `executions list`; config file mode `600`. |
| UI screenshot capture | Passed: dashboard, websites, website detail, scan result, journey editor, journey execution, reports, shared report, executions, and journey screenshot captured from the running app and stored in `docs/screenshots/`. |
| `pnpm audit --prod` | No known vulnerabilities found. |
| Dependency license inventory | Generated: 197 production packages across 10 license expressions; one MPL-2.0 package (`axe-core@4.14.1`). No GPL/AGPL/LGPL/SSPL reported. Full list in [`docs/DEPENDENCY_LICENSES.md`](docs/DEPENDENCY_LICENSES.md). |
| Docker quick start | **Not run locally** (no Docker daemon). Hosted CI evidence above covers build/start/health/smoke only. |
| Visual recorder UI | Not exercised manually against a public site in this pass; worker health passed and the automated recorder integration test passed. |

### Verification on the patched clone

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check` | Passed |
| `pnpm test:unit` | 8/8 passed |
| `pnpm test:security` | 19/19 passed |
| `pnpm test:integration` against real isolated PostgreSQL 17.11 + Redis 8.8.6 | 37/37 passed across 9 files |
| `pnpm test:e2e` | 1/1 passed |

### Issues found and fixed in the adoption pass

- **Primary link buttons were invisible:** an unlayered `a { color: inherit; }` rule overrode Tailwind text colors on `<a>`-based buttons, so "Add website" in the header and dashboard rendered dark-on-dark. Base rules now live in `@layer base`; verified computed color is now light on the dark background.
- **`.env` was not loadable:** the apps do not load `.env`, `SMTP_FROM` in `.env.example` was unquoted and broke shell sourcing, and the README did not tell users to export it. Template and docs are fixed.
- **TypeScript build broke inside a nested Node workspace:** cloning the repository under another JavaScript project that provides a different `@types/node` made `tsc` load both type trees and fail on implicit `any` in `packages/check-engine`. `tsconfig.base.json` now limits `typeRoots` to the repository; build and typecheck pass in both the nested workspace clone and a clean clone.
- **Stale journey template:** the editor's default definition asserted a `Welcome` heading that no longer exists on `example.com`. It now uses a minimal `goto` + `screenshot` template, and tutorials tell users to replace it with their own authorized URL.
- **Dev server exposed on all interfaces:** the Vite dev and preview scripts used `0.0.0.0`. Vite dev and `.env.example` now use `127.0.0.1`; container use still sets `0.0.0.0` explicitly.
- **Docs assumed services that were not stated:** README and DEVELOPMENT now state that the app needs running PostgreSQL 17 and Redis 8, explain `pnpm@10.34.10` pinning, and warn that integration tests need a separate disposable Redis (reusing the dev Redis makes tests time out with jobs stuck in `queued`; this was observed during verification and fixed by isolating Redis).
- **GitHub Actions Node.js 20 deprecation:** workflows updated to `actions/checkout@v7`, `actions/setup-node@v7`, and `pnpm/action-setup@v6` (all use Node.js 24 runtimes). Hosted CI run 52106616429 confirmed the updated actions pass.
- **Documentation gaps:** added genuine screenshots, installation and configuration fixes, first scan and first journey tutorials, beta guide, install checklist, known-limitations list, provenance note, dependency license inventory, feedback issue form, and bug-report authorization checkbox.

## Dependabot and action housekeeping

- **PR #1 (vitest 4.1.11):** Dependabot could not rebase it. `@vitest/mocker` 4.1.11 is still affected by GHSA-qxg6-89mg-rqv8 (fixed in 4.1.12). The PR was closed with an explanatory comment and not merged.
- **Replacement branch `deps/vitest-4.1.12` (commit `992a4a5`, rebased to `a4ae4d9`):** bumps `vitest` from `3.2.4` to `4.1.12` with a refreshed lockfile and changes no other files except `package.json` and `pnpm-lock.yaml`. Local checks passed: frozen-lockfile install, build, typecheck, lint, format, unit 8/8, security 19/19, real PostgreSQL/Redis integration 37/37, E2E 1/1, and `pnpm audit --prod` clean. Hosted CI run [52107284233](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52107284233) passed both jobs. The branch was then rebased onto `e010ed1` and fast-forward merged into `main` (commit `a4ae4d9`) because the ruleset forbids merge commits. Hosted CI run [52109023245](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52109023245) passed on `a4ae4d9`, and the vitest, `@vitest/mocker`, and tinypool Dependabot alerts are now marked fixed.
- **Dependency audit:** production dependencies have no known vulnerabilities. A full `pnpm audit` (including dev tools) reports one moderate advisory: `esbuild <=0.24.2` (GHSA-67mh-4wv8-2f99) inside `drizzle-kit` via `@esbuild-kit/esm-loader`. It is dev-only, and the fix needs a drizzle-kit release that drops that loader; tracked as a remaining gap.
- **Action runtime deprecation:** CI runs emitted: “Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24: actions/checkout@v4, actions/setup-node@v4, pnpm/action-setup@v4.” Fixed in the workflow on `main` with `v7`/`v7`/`v6`; hosted CI run `52106616429` confirmed the updated actions work.

## Packaging baseline (from the original publication pass)

| Command or check | Result |
| --- | --- |
| `pnpm test:unit` / `pnpm test:security` | 8/8 / 19/19 passed |
| Default integration harness | 28 passed, 9 skipped across 9 files |
| Real PostgreSQL/Redis integration | 37/37 passed on PostgreSQL 17.12 and Redis 8.0.2 |
| Playwright E2E | 1/1 passed |
| Typecheck / lint / format / build | Passed (Vite large-chunk advisory) |
| `pnpm audit --prod` | No known vulnerabilities found |
| Secret/artifact scan | 0 high-confidence token/private-key matches; no tracked `.env` or artifacts |
| Hosted CI test + Docker jobs | Passed on run `52097499764` (`73518cc`), later runs on `main` and tag |

## Open limitations

The full list is in [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md). Summary:

1. **Production security review — NOT VERIFIED.** Redis auth/TLS, container egress isolation, resource limits, secret rotation, backup/restore drills, and TLS termination still need deployment-specific review. No penetration test or certification.
2. **License review — NOT VERIFIED.** Inventory exists; one MPL-2.0 package (`axe-core`) and overall Apache-2.0 redistribution compatibility need legal review.
3. **Hosted deployment — NOT PERFORMED.** There is no public demo or production deployment.
4. **Docker validation scope — LIMITED.** Disposable CI build/start/health/smoke only; no scan or journey inside Compose; no long-running, upgrade, or backup/restore test. No local Docker retest on this machine.
5. **Provenance discrepancy — UNRESOLVED.** See [`docs/PROVENANCE.md`](docs/PROVENANCE.md).
6. **UI and trace gaps remain:** execution detail labels screenshots "Failure evidence" for passed runs and shows icon cards instead of inline thumbnails; traces lack DOM snapshots; dashboard journey count shows `—`; large JS chunk advisory.
7. **Dependency updates:** PR #1 is closed (superseded); the `deps/vitest-4.1.12` change (commit `a4ae4d9`) is merged into `main` and passed hosted CI run `52109023245`. A dev-only `esbuild <=0.24.2` advisory via `drizzle-kit` remains in `pnpm audit` (fixed versions unknown at this time).
8. **Release candidate `v0.1.1-rc.1` prepared from the current `main`.** Post-release changes on `main` are pushed and hosted-CI verified (`52106616429`, `52108945096`, `52109023245`, `52109637589`). `v0.1.0-rc.1` and its assets are unchanged.

**Not production-ready.** See [`RELEASE_REPORT.md`](RELEASE_REPORT.md) for the publication report, [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md) for deployment steps, and [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) for the current gap list.
