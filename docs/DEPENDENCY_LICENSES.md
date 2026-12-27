# Dependency license inventory

This inventory lists the production dependency tree reported by `pnpm licenses list --prod --json` on a fresh checkout of the public repository. It was generated on 2026-12-27 with pnpm 10.34.10 against the committed `pnpm-lock.yaml` (production dependency set unchanged from `v0.1.0-rc.1`; the `v0.1.1-rc.1` changes touch development tooling and documentation only).

It is a factual inventory for review, not legal advice or a completed license compatibility opinion. FlowCheck itself is licensed under Apache-2.0. Review the full license texts in each package and the obligations of each license before redistribution or commercial operation.

**Total production packages reported:** 197 across 10 license expressions.

## Summary

| License expression | Packages | Notes                                                                                                                              |
| ------------------ | -------: | ---------------------------------------------------------------------------------------------------------------------------------- |
| `MIT`              |      149 | Permissive; keep copyright and license notices.                                                                                    |
| `Apache-2.0`       |       17 | Permissive; keep notices and state changes where required; includes a patent grant.                                                |
| `ISC`              |       12 | Permissive; keep copyright and license notices.                                                                                    |
| `BlueOak-1.0.0`    |        7 | Permissive; keep copyright and license notices.                                                                                    |
| `BSD-3-Clause`     |        7 | Permissive; keep copyright, license, and no-endorsement notices.                                                                   |
| `(MIT OR CC0-1.0)` |        1 | Dual choice; MIT or CC0-1.0.                                                                                                       |
| `0BSD`             |        1 | Permissive; no attribution condition.                                                                                              |
| `BSD-2-Clause`     |        1 | Permissive; keep copyright and license notices.                                                                                    |
| `MIT-0`            |        1 | Permissive; no attribution condition.                                                                                              |
| `MPL-2.0`          |        1 | Weak file-level copyleft. Review notices and source-availability obligations for `axe-core` before redistribution or modification. |

No GPL, AGPL, LGPL, SSPL, BUSL, or Commons Clause license was reported for the production tree in this run. One production package (`axe-core@4.14.1`, used by Lighthouse) is MPL-2.0; that license needs a deliberate compatibility review before FlowCheck is distributed in a product or image that modifies or bundles it. A complete legal review remains open (see `PROJECT_STATUS.md`).

## Production packages by license

### `MIT` (149)

- `@fastify/accept-negotiator` 2.1.4
- `@fastify/ajv-compiler` 4.0.9
- `@fastify/cookie` 11.1.6
- `@fastify/cors` 11.4.3
- `@fastify/deepmerge` 3.2.4
- `@fastify/error` 4.3.0
- `@fastify/fast-json-stringify-compiler` 5.2.0
- `@fastify/forwarded` 3.1.2
- `@fastify/merge-json-schemas` 0.2.2
- `@fastify/proxy-addr` 5.1.3
- `@fastify/rate-limit` 11.3.1
- `@fastify/send` 4.2.1
- `@fastify/static` 10.1.12
- `@fastify/swagger` 9.10.0
- `@fastify/swagger-ui` 6.1.5
- `@formatjs/fast-memoize` 3.1.8
- `@formatjs/icu-messageformat-parser` 3.5.23
- `@formatjs/icu-skeleton-parser` 2.1.13
- `@hookform/resolvers` 7.0.29
- `@ioredis/commands` 2.4.0
- `@lukeed/ms` 2.0.2
- `@msgpackr-extract/msgpackr-extract-darwin-arm64` 3.0.7
- `@pinojs/redact` 0.4.0
- `@radix-ui/react-compose-refs` 1.1.7
- `@radix-ui/react-slot` 1.5.6
- `@radix-ui/utils` 0.0.8
- `@standard-schema/utils` 0.3.0
- `@tanstack/query-core` 5.108.10
- `@tanstack/react-query` 5.108.10
- `@types/node` 22.20.8
- `@types/pg` 8.23.1
- `@types/react` 19.3.4
- `@types/react-dom` 19.3.0
- `abstract-logging` 2.0.1
- `ajv` 8.21.0
- `ajv-formats` 3.0.1
- `ansi-colors` 4.1.3
- `ansi-regex` 5.0.1, 6.6.0
- `ansi-styles` 6.2.3
- `atomic-sleep` 1.0.0
- `atomically` 2.1.1
- `avvio` 9.3.1
- `balanced-match` 4.0.4
- `brace-expansion` 5.1.6
- `bullmq` 6.9.3
- `clsx` 2.1.1
- `commander` 15.1.0
- `content-disposition` 3.1.0
- `cookie` 1.1.1, 2.0.2
- `cron-parser` 5.11.0
- `csstype` 3.2.4
- `debug` 4.4.3
- `depd` 2.0.0
- `dequal` 2.0.3
- `dot-prop` 10.2.0
- `emoji-regex` 10.6.0
- `enquirer` 2.4.1
- `escalade` 3.2.0
- `escape-html` 1.0.3
- `escape-string-regexp` 4.0.0
- `fast-decode-uri-component` 1.0.1
- `fast-deep-equal` 3.1.5
- `fast-json-stringify` 7.4.2
- `fast-querystring` 1.1.2
- `fastify` 5.12.10
- `fastify-plugin` 6.0.1
- `find-my-way` 9.11.0
- `get-east-asian-width` 1.7.0
- `http-errors` 2.0.1
- `http-link-header` 1.1.4
- `image-ssim` 0.2.0
- `ioredis` 6.2.0
- `ip-address` 10.7.8
- `ipaddr.js` 2.5.0
- `is-docker` 2.2.1
- `is-safe-filename` 0.1.1
- `is-wsl` 2.2.0
- `js-library-detector` 6.7.0
- `json-schema-ref-resolver` 3.0.1
- `json-schema-resolver` 3.0.0
- `json-schema-traverse` 1.0.0
- `luxon` 3.7.2
- `mime` 3.0.0
- `mitt` 3.0.1
- `modern-tar` 0.8.7
- `ms` 2.1.3
- `msgpackr` 2.1.4
- `msgpackr-extract` 3.0.7
- `node-abort-controller` 3.1.1
- `node-gyp-build-optional-packages` 5.2.2
- `on-exit-leak-free` 2.1.2
- `openapi-types` 12.1.3
- `pg` 8.23.1
- `pg-cloudflare` 1.4.1
- `pg-connection-string` 2.14.1
- `pg-pool` 3.14.0
- `pg-protocol` 1.16.1
- `pg-types` 2.2.0
- `pgpass` 1.0.5
- `pino` 10.4.0
- `pino-abstract-transport` 3.0.0
- `pino-std-serializers` 7.1.0
- `postgres-array` 2.0.0
- `postgres-bytea` 1.0.1
- `postgres-date` 1.0.7
- `postgres-interval` 1.2.0
- `process-warning` 5.1.1
- `quick-format-unescaped` 4.0.4
- `react` 19.3.1
- `react-dom` 19.3.1
- `react-hook-form` 7.94.0
- `react-router` 7.18.8
- `react-router-dom` 7.18.8
- `real-require` 1.0.0
- `redis-errors` 1.2.0
- `require-from-string` 2.0.2
- `ret` 0.5.1
- `reusify` 1.1.0
- `rfdc` 1.4.1
- `robots-parser` 3.0.1
- `safe-regex2` 5.1.2
- `safe-stable-stringify` 2.5.0
- `scheduler` 0.28.0
- `set-cookie-parser` 2.7.3, 4.1.1
- `sonic-boom` 4.2.1
- `speedline-core` 1.5.0
- `standard-as-callback` 2.1.0
- `statuses` 2.0.2
- `string-width` 7.2.0, 8.3.0
- `strip-ansi` 6.0.1, 7.2.0
- `stubborn-fs` 2.0.0
- `stubborn-utils` 1.0.2
- `tagged-tag` 1.0.0
- `tailwind-merge` 3.7.3
- `third-party-web` 0.30.0
- `thread-stream` 4.2.1
- `tldts-core` 7.6.10
- `tldts-icann` 7.6.10
- `toad-cache` 3.7.4
- `toidentifier` 1.0.1
- `typed-query-selector` 2.12.4
- `undici-types` 6.21.0
- `when-exit` 2.1.5
- `wrap-ansi` 9.0.2
- `ws` 8.23.4
- `xdg-basedir` 5.1.0
- `xtend` 4.0.2
- `yargs` 18.2.1
- `zod` 4.6.7

### `Apache-2.0` (17)

- `@electric-sql/pglite` 0.6.4
- `@puppeteer/browsers` 3.3.3
- `chrome-launcher` 1.2.3
- `chromium-bidi` 157.0.8090-0
- `class-variance-authority` 0.7.1
- `csp_evaluator` 1.1.8
- `denque` 2.1.0
- `detect-libc` 2.1.2
- `drizzle-orm` 0.45.4
- `lighthouse` 13.9.1
- `lighthouse-logger` 2.0.2
- `lighthouse-stack-packs` 1.12.3
- `marky` 1.3.0
- `playwright` 1.66.1
- `playwright-core` 1.66.1
- `puppeteer-core` 26.3.0
- `webdriver-bidi-protocol` 1.0.2

### `ISC` (12)

- `cliui` 9.0.1
- `fastq` 1.20.5
- `get-caller-file` 2.0.5
- `inherits` 2.0.4
- `lucide-react` 1.96.0
- `pg-int8` 1.0.1
- `semver` 7.8.6
- `setprototypeof` 1.2.0
- `split2` 4.2.0
- `y18n` 5.0.8
- `yaml` 2.9.1
- `yargs-parser` 22.0.0

### `BlueOak-1.0.0` (7)

- `@isaacs/nonrecursive-glob-match` 1.1.13
- `glob` 14.0.9
- `graceful-fs` 4.2.12
- `lru-cache` 11.6.8
- `minimatch` 11.0.28
- `minipass` 7.1.3
- `path-scurry` 3.0.3

### `BSD-3-Clause` (7)

- `@paulirish/trace_engine` 0.0.72
- `devtools-protocol` 0.0.1756183, 0.0.1774225
- `fast-uri` 3.1.9, 4.2.4
- `intl-messageformat` 12.2.2
- `jpeg-js` 0.4.4
- `light-my-request` 6.8.4
- `secure-json-parse` 4.1.1

### `(MIT OR CC0-1.0)` (1)

- `type-fest` 5.10.0

### `0BSD` (1)

- `tslib` 2.9.1

### `BSD-2-Clause` (1)

- `configstore` 8.0.0

### `MIT-0` (1)

- `nodemailer` 11.4.1

### `MPL-2.0` (1)

- `axe-core` 4.14.1

## Reproduce this inventory

```bash
pnpm install --frozen-lockfile
pnpm licenses list --prod
```

`pnpm licenses list --prod` reports the production dependency graph resolved from the lockfile. It excludes workspace tooling and test-only dependencies such as TypeScript, ESLint, Prettier, and Vitest. Re-run the command after dependency updates and compare the result with this file.
