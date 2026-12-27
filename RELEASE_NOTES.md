# FlowCheck — Source Release Candidate

**Release status:** FlowCheck — Source Release Candidate. Locally validated. Docker runtime and hosted CI validation remain outstanding.

**Revision:** `b3fa5e816433b0d0e269be43dbf4ab0072abfafb`  
**Branch:** `main`  
**Packaged:** 2026-12-27  
**Archive root:** `flowcheck/`

This is a clean source archive of the committed FlowCheck project. It is not a production-certified release. No push, publication, deployment, or GitHub release was performed.

## Package scope

- Preserves all 149 tracked files from the revision above, including application source, workspace packages, tests, CLI, API source, database schemas and migrations, GitHub Action source, Docker files, workflows, lockfile, and documentation.
- Includes `package.json` workspace manifests and `pnpm-lock.yaml`.
- Includes `deploy/docker/Dockerfile`, `deploy/docker/compose.yaml`, and both Docker environment templates.
- Includes `.github/workflows/ci.yml`, `.github/workflows/flowcheck-example.yml`, and `integrations/github/`.
- Includes `README.md`, `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `PROJECT_STATUS.md`, `RELEASE_REPORT.md`, and the complete guides under `docs/` (`SECURITY.md`, `SELF_HOSTING.md`, `DEVELOPMENT.md`, `ARCHITECTURE.md`, and `API.md`).
- Retains safe `.env.example` templates with placeholders only.
- Excludes Git metadata, dependencies, real environment files, credentials, database/Redis data, build and dependency caches, generated test output, logs, screenshots, videos, traces, and local machine configuration.

The documentation files remain in their existing locations under `docs/`; Docker files remain under `deploy/docker/`. No files were moved or duplicated to create aliases.

## Packaging-only cleanup

The Git repository and its history were not changed. In the archive copies of `PROJECT_STATUS.md` and `RELEASE_REPORT.md`, local workspace and backup path literals were replaced with archive-neutral wording. The other 147 tracked files are byte-identical to the committed revision. No source code or functionality was changed.

## Inspection and verification

- Inspected 149 tracked files and found 0 untracked non-ignored files. Ignored dependencies, builds, TypeScript build-info files, and Playwright test-results markers were not included.
- Required source, documentation, Docker, CI, migration, test, CLI, and environment-example files are present.
- Frozen offline lockfile consistency check passed across all 12 workspace projects with pnpm 10.34.10:
  `pnpm install --frozen-lockfile --lockfile-only --offline --ignore-scripts`.
- Scanned tracked content for private keys and common AWS, GitHub, Slack, and Google credential formats. No high-confidence real credentials were found. Credential-like values are placeholders, disposable test fixtures, local defaults, or variable interpolations. Email addresses are example/test addresses.
- Final archive checks cover ZIP integrity, successful extraction, required-file presence, excluded-artifact absence, source-file comparison, contents manifest consistency, and SHA256 verification.

## Recorded local validation at this revision

- Unit tests: **8/8 passed**.
- Security/SSRF tests: **19/19 passed**.
- Default integration suite: **28 passed, 9 skipped** across 9 files.
- Real PostgreSQL/Redis integration: **37/37 passed** across 9 files.
- Playwright E2E: **1/1 passed**, including the public shared-report route.
- Recursive typecheck, lint, formatting, build, and production dependency audit passed. The build retains Vite's large-chunk advisory.

These are local validation results, not evidence of a Docker runtime or hosted CI pass. Docker runtime and hosted GitHub Actions validation remain outstanding. See `RELEASE_REPORT.md` and `PROJECT_STATUS.md` for the detailed limitations.
