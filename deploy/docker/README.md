# Docker deployment operations

## Start and smoke test

Copy `.env.example` to `.env` in this directory and replace every secret. The
Compose file requires `POSTGRES_PASSWORD`, `SESSION_SECRET`, `ENCRYPTION_KEY`,
and `WORKER_INTERNAL_TOKEN`; it does not silently use production defaults.

```bash
docker compose --env-file .env -f compose.yaml build
docker compose --env-file .env -f compose.yaml up -d
FLOWCHECK_SMOKE_URL=http://127.0.0.1:8080 node smoke.mjs
```

From the repository root, use the paths shown in the main README instead. The
web application is available on port `8080`; API and recorder ports are internal
to the Compose network. The smoke test checks the web page, database health,
registration, organization creation, and website persistence only; it does not
run checks or browser journeys inside the containers. Use only websites you own
or are authorized to test.

## Persistent data

- `postgres_data` stores PostgreSQL data.
- `redis_data` stores Redis append-only files and BullMQ state.
- `artifacts` stores screenshots and traces shared by the API and worker.

Back up PostgreSQL and artifacts separately; Redis is queue infrastructure and
should be rebuilt from application data where possible. The Compose project is
named `flowcheck`, so the default artifact volume is `flowcheck_artifacts`.

## Backup and restore

Run these commands from this directory with application writers stopped or
quiesced:

```bash
# Logical PostgreSQL backup
 docker compose --env-file .env -f compose.yaml exec -T postgres \
   pg_dump -U flowcheck -d flowcheck --format=custom \
   > flowcheck-backup.dump

# Stop application writers before restoring into an empty database
 docker compose --env-file .env -f compose.yaml down
 docker compose --env-file .env -f compose.yaml up -d postgres redis
 docker compose --env-file .env -f compose.yaml exec -T postgres \
   pg_restore -U flowcheck -d flowcheck --clean --if-exists \
   < flowcheck-backup.dump

# Back up artifacts
 docker run --rm -v flowcheck_artifacts:/data -v "$PWD:/backup" \
   alpine sh -c 'cd /data && tar -czf /backup/artifacts.tar.gz .'

# Restore artifacts into the named volume
 docker run --rm -v flowcheck_artifacts:/data -v "$PWD:/backup" \
   alpine sh -c 'cd /data && tar -xzf /backup/artifacts.tar.gz'
```

These commands are operational examples, not a claim that backup/restore has
been executed. Test them against a disposable deployment before relying on
them. Do not commit database dumps, `.env`, or artifact archives.
