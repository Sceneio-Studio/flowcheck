# Changelog

## v0.1.1-rc.1 — 2026-12-27

Maintenance and onboarding release candidate. All entries below apply to this release and are not in the unchanged `v0.1.0-rc.1` tag.

### Post-release adoption and onboarding (2026-12-27)

- Fixed invisible primary link buttons (`Button asChild` with `Link`) by moving base element CSS into `@layer base` so utility text colors apply.
- Fixed `.env.example`: quoted `SMTP_FROM`, set loopback `HOST` with a container note, and documented that the apps do not auto-load `.env` (`set -a; . ./.env; set +a`).
- Replaced the stale journey editor template (`Welcome` heading assertion on `example.com`) with a minimal `goto` + `screenshot` template.
- Bound the Vite dev server to `127.0.0.1` by default instead of `0.0.0.0` (the `vite preview` script still binds `0.0.0.0`).
- Constrained TypeScript `typeRoots` to the repository so a clone nested inside another Node workspace with a different `@types/node` no longer fails to build.
- Updated CI workflows to `actions/checkout@v7`, `actions/setup-node@v7`, and `pnpm/action-setup@v6` to clear the Node.js 20 action runtime deprecation warning (hosted CI passed in run 52106616429).
- Added genuine application screenshots in `docs/screenshots/` and rewrote the README with screenshots, corrected installation and environment steps, configuration, first website scan tutorial, first browser journey tutorial, CLI and API examples, beta testing links, and security limitations.
- Added `docs/BETA_TESTING.md`, `docs/INSTALL_CHECKLIST.md`, `docs/KNOWN_LIMITATIONS.md`, `docs/PROVENANCE.md`, `docs/DEPENDENCY_LICENSES.md`, and `.github/ISSUE_TEMPLATE/beta_feedback.yml`; added an authorization/privacy confirmation to the bug report form.
- Updated `docs/DEVELOPMENT.md`, `docs/SELF_HOSTING.md`, `docs/API.md`, `docs/SECURITY.md`, `deploy/docker/README.md`, `PROJECT_STATUS.md`, and `RELEASE_REPORT.md` for the fresh-install results, dedicated-Redis test requirement, reviewed provenance evidence, and current limitations.
- Dependabot PR #1 (vitest 4.1.11) was closed because `@vitest/mocker` 4.1.11 is still affected by GHSA-qxg6-89mg-rqv8. Replacement branch `deps/vitest-4.1.12` (vitest 4.1.12) passed local checks and hosted CI run 52107284233, then was rebased onto `e010ed1` (commit `a4ae4d9`) and fast-forward merged into `main` linearly (the repository ruleset forbids merge commits). Hosted CI passed on `a4ae4d9` in run 52109023245 and cleared the vitest, `@vitest/mocker`, and tinypool Dependabot alerts.
- Confirmed on hosted CI run 52106616429 for `main` (`a6255cf`): unit 8/8, security 19/19, real PostgreSQL/Redis integration 37/37, Playwright E2E, and the disposable Docker build/start/health/smoke job all passed after the onboarding changes.
- Fresh-install verification on macOS arm64 (Node.js 26.15.0, pnpm 10.34.10, PostgreSQL 17.11, Redis 8.8.6): migrations applied twice, health endpoints passed, HTTP/SSL/SEO/link/Lighthouse checks passed on Sceneio Studio's own site, five-step journey passed with PNG screenshot and trace ZIP, reports/share link and CLI passed. Hosted CI and Docker runtime were not run locally (no Docker daemon); both passed on hosted CI after push.

### Security and authorization

- Bound recorder sessions to their creating organization and website at both API and worker boundaries.
- Added CSRF validation to execution cancellation and tenant-alignment checks to journey/worker/notification lookups.
- Prevented API-key and share-link hash disclosure; sanitized public report responses and internal 500 errors.
- Added redirect-safe, DNS-pinned webhook delivery and a loopback SSRF proxy for Chromium/Lighthouse traffic.
- Expanded special-use IPv6 classification and artifact path/symlink protection.

### Features and user experience

- Added the unauthenticated `/public/reports/:token` report page.
- Made recorder replay honor `?journey=` and preserve recorder state after saving.
- Replaced hard-coded landing-page measurements with truthful capability descriptions.

### Tooling and documentation

- Routed CLI and GitHub Action journey runs to the saved-journey endpoint with required journey IDs.
- Removed implicit recorder-token/localhost fallbacks and documented explicit worker configuration.
- Added architecture, API, security, self-hosting, development, contribution, conduct, and release-status documentation.
- Fixed invalid composite action metadata (`inputs:`), added least-privilege workflow permissions, and made the example FlowCheck workflow manual-only.
- Fixed fresh-checkout CI ordering (build before typecheck) and resolved `tsx` from the worker workspace in the Redis integration test.
- Added issue templates, a pull request template, and private vulnerability reporting instructions.

### Verification

Local verification on 2026-12-27: unit 8/8, security 19/19, real-service integration 37/37, Playwright E2E 1/1, recursive build/typecheck/lint and formatting passed, and the production dependency audit reported no known vulnerabilities. Hosted GitHub Actions CI run 52097499764 passed the test job (including real PostgreSQL/Redis integration and E2E) and the Docker Compose build/start/smoke job on a disposable runner. Hosted deployment, a production security review, license review, and independent security certification remain unverified or not performed as detailed in `RELEASE_REPORT.md`.
