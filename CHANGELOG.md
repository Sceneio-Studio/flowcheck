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

### Verification

Local verification on 2026-12-27: unit 8/8, security 19/19, real-service integration 34/34, Playwright E2E 1/1, recursive typecheck/lint/build and formatting passed, and production dependency audit reported no known vulnerabilities. Docker runtime, hosted Actions, hosted deployment, and independent security certification remain unverified or blocked as detailed in `RELEASE_REPORT.md`.
