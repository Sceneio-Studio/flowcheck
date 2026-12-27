# Known limitations

This file describes the repository state on `main` after the post-release adoption and onboarding pass on 2026-12-27. The published [`v0.1.0-rc.1`](https://github.com/Sceneio-Studio/flowcheck/releases/tag/v0.1.0-rc.1) tag is unchanged and does not contain the fixes listed in "Fixed after the release" below.

**FlowCheck is not production-ready.** Use it for evaluation, self-hosted trials, and beta testing only.

## Release and security

- No production security review, hardening review, independent penetration test, or security certification has been done. [`SECURITY.md`](SECURITY.md) is an application security guide, not a certification.
- The `v0.1.0-rc.1` source revision provenance is unresolved: the packaged revision and base revision named in the archive do not exist in the public repository history and cannot be verified. See [`PROVENANCE.md`](PROVENANCE.md).
- Full dependency license compatibility and legal review is open. The production tree has 197 packages: mostly MIT/Apache-2.0/ISC/BSD, plus one MPL-2.0 package (`axe-core@4.14.1`, used by Lighthouse) that needs deliberate review. See [`DEPENDENCY_LICENSES.md`](DEPENDENCY_LICENSES.md).
- No accessibility audit (for example WCAG conformance) has been done. No localization exists.
- Password-reset email delivery was not exercised with a real SMTP provider. Webhook signing and delivery are covered by tests, but no real outbound webhook endpoint was tested end to end.

## Hosting and operations

- No long-running hosted or public deployment exists. The project has not been operated beyond test sessions.
- Docker Compose was validated only as a disposable stack in GitHub Actions: image build, startup, `/api/health`, and `deploy/docker/smoke.mjs` (web page, registration, organization, website persistence). No website scan, browser journey, or Lighthouse run was executed inside the Compose stack in that job.
- This fresh-install test machine had no Docker daemon. Local Docker runtime could not be retested in this pass.
- Backup and restore commands in [`deploy/docker/README.md`](../deploy/docker/README.md) are operational examples and were not exercised. No upgrade or rollback drill was done.
- Compose does not enable Redis authentication or TLS. TLS termination, container egress restrictions, resource limits, secret rotation, and long-term artifact retention are operator responsibilities. See [`SELF_HOSTING.md`](SELF_HOSTING.md).
- The worker recorder port is internal to the Compose network. Do not publish it.
- The Vite production build reports a large-chunk advisory (about 821 kB for the main JS chunk in the fresh-install build). No code splitting has been done.

## Product and UI

- On an execution detail page, the screenshot card is always titled "Failure evidence", including for passed journeys. It shows an icon card instead of an inline thumbnail; the link opens the real PNG. The stored screenshot artifact is valid.
- Playwright traces are valid ZIP files and can be downloaded, but the runner starts tracing with default options, so the trace records actions and logs without DOM snapshots or screenshots. Trace-viewer context is therefore limited (about 2.5 KB for the five-step verification journey).
- The dashboard's "Browser journeys" card displays `—` instead of a live journey count.
- The journey editor starts with a template on `https://example.com` that navigates and takes a screenshot. `example.com` is an IANA documentation domain and currently asks users not to rely on it for monitoring. Replace the template URL and steps with a site you own or are authorized to test.
- A browser step that touches a form is blocked unless the run targets an approved environment and form submission is explicitly enabled. This is intentional safety behavior, not a defect.
- SEO checks can return a `warning` result while the execution status stays `passed`. Open the result rows to read warnings.
- The visual recorder UI was not manually exercised against a public site in the fresh-install pass. Its worker health endpoint and the automated recorder integration test passed.
- The Lighthouse result is validated for completion, not against a score threshold. Check the measured details and the target site's own budget.

## Dependency and tooling

- The repository pins `pnpm@10.34.10` in `packageManager`. Other pnpm major versions (for example pnpm 12) refuse to run until the pinned version is installed. Follow the README install step.
- The app reads environment variables directly and does not load `.env` by itself. You must export `.env` before running migrations or `pnpm dev` (`set -a; . ./.env; set +a`).
- The real PostgreSQL/Redis integration suite needs a **dedicated, disposable** Redis instance. Pointing it at the Redis used by a running dev worker causes job contention and timeouts.
- CI actions were updated on `main` to `actions/checkout@v7`, `actions/setup-node@v7`, and `pnpm/action-setup@v6` to clear the Node.js 20 runtime deprecation warning. That workflow change was validated locally (YAML, Prettier, action metadata); hosted CI must confirm it after publication.
- Dependabot PR #1 (Vitest 4.1.11) was closed because `@vitest/mocker` 4.1.11 is still affected by GHSA-qxg6-89mg-rqv8. The replacement upgrade to vitest 4.1.12 (commit `a4ae4d9`) is merged into `main` and passed hosted CI run 52109023245; the vitest, `@vitest/mocker`, and tinypool Dependabot alerts are now fixed.
- A full `pnpm audit` (including dev tools) reports one moderate advisory: `esbuild <=0.24.2` (GHSA-67mh-4wv8-2f99) pulled in by `drizzle-kit` via `@esbuild-kit/esm-loader`. Production dependencies (`pnpm audit --prod`) are clean. The fix needs a `drizzle-kit` release that drops the old loader.
- A Windows setup path is not documented. The source workflow assumes a POSIX shell for exporting `.env`.
- macOS with Homebrew PostgreSQL 17 may need `LC_ALL=en_US.UTF-8` when starting a fresh local cluster; otherwise PostgreSQL can refuse to start with "postmaster became multithreaded during startup".

## Fixed after the release (on `main`, not in the `v0.1.0-rc.1` tag)

- Primary link buttons ("Add website" in the header and dashboard) had dark text on a dark background because an unlayered `a { color: inherit; }` rule overrode utility text colors. The base rule is now in `@layer base`.
- `.env.example` had an unquoted `SMTP_FROM=FlowCheck <noreply@example.com>` value that broke shell sourcing. The value is quoted, and the file now says the apps do not load `.env` automatically.
- The journey editor template asserted a `Welcome` heading that no longer exists on `example.com`. It now uses a minimal navigation and screenshot template.
- The Vite dev server bound to `0.0.0.0`. It now binds to `127.0.0.1`; `.env.example` uses loopback for `HOST` with a note for container use. The `vite preview` script still binds `0.0.0.0` and is not hardened.
- CI action versions targeted the deprecated Node.js 20 action runtime. They now use Node.js 24 action releases; hosted CI run 52106616429 confirmed the updated actions pass.
- TypeScript builds could fail when the repository was cloned inside another Node workspace because automatic `@types` discovery loaded a different parent `@types/node`. `tsconfig.base.json` now limits `typeRoots` to the repository.
