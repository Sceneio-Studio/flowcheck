# Self-hosting

## Requirements

- Node.js 20+ and pnpm 10 for source builds
- PostgreSQL 17 for persistent deployments
- Redis 8 for BullMQ and durable queue operation
- Chromium for journeys, recorder, and Lighthouse
- A Docker-capable host for the supplied Compose stack

Copy `deploy/docker/.env.example` to `deploy/docker/.env` and replace every placeholder with a unique secret. Never commit the resulting file.

## Compose startup

```bash
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml build
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml up -d
node deploy/docker/smoke.mjs
```

The stack includes PostgreSQL, Redis, migrations, API, worker, and nginx/web. The migration service must complete before API/worker startup. The worker's recorder port is intentionally bound to `0.0.0.0` only inside the private Compose network; do not add a public port mapping. The API and worker must use the same high-entropy `WORKER_INTERNAL_TOKEN`.

To stop and remove a disposable stack and its volumes:

```bash
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.yaml down -v
```

**Runtime status in this workspace: BLOCKED.** There is no Docker daemon or `/var/run/docker.sock`; Compose configuration and Dockerfile lint are static checks, not evidence of a running stack.

## Configuration

Important variables are listed in `.env.example` and `deploy/docker/.env.example`. `ALLOW_PRIVATE_TARGETS` defaults to false. Set it to true only for a trusted disposable test network. Set `CHROMIUM_EXECUTABLE_PATH` when using a preinstalled browser. Configure SMTP only if email notifications are required; webhook delivery does not require SMTP.

## Operations

- Back up PostgreSQL with `pg_dump` and Redis with an appropriate AOF/RDB snapshot procedure. Test restore into a disposable instance.
- Persist `postgres_data`, `redis_data`, and `artifacts` volumes; do not store them in the image.
- Put nginx/TLS termination behind a trusted reverse proxy or configure TLS at the edge. Restrict API and recorder network access.
- Redis authentication and TLS are not enabled by the supplied Compose file; add them for an untrusted network.
- Review container egress, resource limits, backup retention, and secret rotation before a production release.

Hosted deployment and hosted GitHub Actions have not been performed or verified in this workspace.
