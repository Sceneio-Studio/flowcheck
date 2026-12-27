# Changelog

## Unreleased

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
