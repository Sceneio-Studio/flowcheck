# Self-hosting

## Requirements

- Node.js 20+ and pnpm `10.34.10` for source builds
- PostgreSQL 17 for persistent deployments
- Redis 8 for BullMQ and durable queue operation
- Chromium for journeys, recorder, and Lighthouse
- A Docker-capable host for the supplied Compose stack

For a source installation without Docker, follow the step-by-step [README installation section](../README.md#install-and-run-from-source). The apps do not load `.env` automatically: copy `.env.example` to `.env`, replace the placeholder secrets, and export it (`set -a; . ./.env; set +a`) before migrations and startup.

Copy `deploy/docker/.env.example` to `deploy/docker/.env` and replace every placeholder with a unique secret. Never commit the resulting file.

## Compose startup

```bash
cp deploy/docker/.env.example deploy/docker/.env
# Replace every placeholder in deploy/docker/.env
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml build
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml up -d
node deploy/docker/smoke.mjs
```

The stack includes PostgreSQL, Redis, migrations, API, worker, and nginx/web. The web app is available at `http://localhost:8080`; API and recorder ports are internal to the Compose network. The migration service must complete before API/worker startup. The worker's recorder port is intentionally bound to `0.0.0.0` only inside the private Compose network; do not add a public port mapping. The API and worker must use the same high-entropy `WORKER_INTERNAL_TOKEN`.

To stop and remove a disposable stack and its volumes:

```bash
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml down -v
```

**Runtime status:** the Compose stack was built, started, health-checked, and smoke-tested by the GitHub Actions `docker` job on a disposable hosted runner. The tag run [52098732211](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52098732211) and the earlier main run [52098316379](https://github.com/Sceneio-Studio/flowcheck/actions/runs/52098316379) passed both the test and Docker jobs; see the Actions tab for current results. That smoke test covers the web page, database health, registration, organization creation, and website persistence. It does not run a website scan or browser journey inside the containers. This is CI evidence, not a production deployment; backup/restore, Redis authentication/TLS, and hardening remain operator responsibilities.

A local source install was also verified on 2026-12-27 (macOS arm64, Node.js 26.15.0, pnpm 10.34.10, PostgreSQL 17.11, Redis 8.8.6). The test machine had no Docker daemon, so local Docker runtime was not retested. See [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) for the full list of unverified operations.

## Configuration

Important variables are listed in `.env.example` and `deploy/docker/.env.example`. `ALLOW_PRIVATE_TARGETS` defaults to false. Set it to true only for a trusted disposable test network. Set `CHROMIUM_EXECUTABLE_PATH` when using a preinstalled browser. Configure SMTP only if email notifications are required; webhook delivery does not require SMTP.

Only scan websites you own or have written permission to test. `example.com` is an IANA documentation domain and currently asks users not to rely on it for monitoring. Use your own or a controlled test site.

## Operations

- Back up PostgreSQL with `pg_dump` and Redis with an appropriate AOF/RDB snapshot procedure. Test restore into a disposable instance.
- Persist `postgres_data`, `redis_data`, and `artifacts` volumes; do not store them in the image.
- Put nginx/TLS termination behind a trusted reverse proxy or configure TLS at the edge. Restrict API and recorder network access.
- Redis authentication and TLS are not enabled by the supplied Compose file; add them for an untrusted network.
- Review container egress, resource limits, backup retention, and secret rotation before a production release.
- Keep `docs/SECURITY.md` and private vulnerability reporting in mind: report security issues privately, not in a public issue.

Hosted GitHub Actions CI has passed (see the Actions tab). No hosted deployment has been performed.
