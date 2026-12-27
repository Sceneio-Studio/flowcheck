# Contributing

Thank you for contributing to FlowCheck.

## Before you start

Preserve existing work and unrelated remote history. Do not reset, force-push, delete useful commits, or overwrite another contributor's changes. Keep local-only work local unless the maintainer explicitly requests publication. Use only websites you own or have written permission to test. Read [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) before claiming a capability is complete.

## Development workflow

1. Create a focused branch from the current reviewed state.
2. Install with `pnpm install --frozen-lockfile`.
3. Make the smallest complete change, including regression tests and documentation where behavior changes.
4. Run `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and the relevant test suites. `typecheck` needs the declaration files that `build` emits.
5. For database/queue changes, run the real PostgreSQL/Redis integration suite against disposable services.
6. For browser changes, run real Playwright integration and E2E tests.
7. Record any unavailable runtime or hosted validation honestly; do not label it passed.
8. For a full clean setup, follow [`docs/INSTALL_CHECKLIST.md`](docs/INSTALL_CHECKLIST.md) and report results with [`docs/BETA_TESTING.md`](docs/BETA_TESTING.md).

## Security and privacy

Do not commit secrets, credentials, database files, Redis data, generated artifacts, or private configuration. Do not weaken tenant, CSRF, SSRF, or artifact checks to make a test pass. Do not invent UI metrics or fake backend responses.

## Review

Explain the problem, the fix, the evidence, and remaining limitations. A pull request should not claim Docker, hosted CI, deployment, or independent security certification without actual evidence.
