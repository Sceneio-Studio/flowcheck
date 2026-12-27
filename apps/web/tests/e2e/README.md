# Browser end-to-end tests

Run from the repository root with:

```bash
pnpm build
pnpm test:e2e
```

The Playwright configuration starts a real Fastify API, PGlite PostgreSQL,
an in-memory queue with the real worker handlers, a controlled HTTP fixture,
and the Vite web app. It does not contact third-party websites. Set
`CHROMIUM_EXECUTABLE_PATH` to a compatible Chromium binary when using a
preinstalled browser; otherwise run `pnpm --filter @flowcheck/web exec playwright install chromium`.
Chrome Headless Shell also works and uses less memory in constrained environments.
