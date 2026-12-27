# Security notes

This is an application security guide, not an independent penetration test or certification.

## SSRF and egress

User-supplied HTTP(S) targets are resolved and every returned address is classified. Loopback, private, link-local, metadata, special-use, and non-public IPv4/IPv6 ranges are blocked by default. `safeFetch` pins connections to validated addresses and revalidates redirects. Embedded credentials and non-HTTP(S) schemes are rejected.

Chromium journeys, recorder sessions, and Lighthouse use a loopback-only proxy. Plain HTTP is forwarded through a pinned transport; HTTPS CONNECT tunnels are opened to validated IPs. Chromium direct-DNS blackholing and disabled loopback proxy bypass are defense in depth. `ALLOW_PRIVATE_TARGETS=true` is only for an explicitly approved disposable test network.

Webhook delivery uses the same safe transport and does not follow redirects, so a signed payload cannot be replayed to a redirect target. The optional injected fetch transport in `sendWebhook` is for tests/custom integrations, not the production worker path.

The proxy must remain bound to loopback in processes that share a host with Chromium. Compose deliberately exposes the worker recorder port only on the private Compose network; do not publish that port to the public internet.

## Authorization and CSRF

Organization membership and role checks are applied before tenant data access. Website/journey/execution/worker lookups include tenant alignment checks. Recorder sessions are bound to their creating organization and website. Cookie-authenticated mutations require CSRF; bearer API keys are organization-scoped and are not ambient credentials.

## Secrets and artifacts

Session tokens, API keys, share tokens, password hashes, reset tokens, and notification secrets are stored only as hashes or encrypted configuration as appropriate. Raw API keys and share tokens are returned once at creation. Public reports omit internal identifiers, configuration, result details, and artifact paths. Artifact reads reject path traversal and symlink escapes.

Never commit `.env`, database dumps, Redis data, browser artifacts, credentials, or generated test output. Use a secret manager and unique values for `SESSION_SECRET`, `ENCRYPTION_KEY`, `WORKER_INTERNAL_TOKEN`, database passwords, and SMTP credentials.

## Deployment limitations

Docker image build/startup/smoke and hosted GitHub Actions are not verified in this workspace because no Docker daemon or hosted run is available. Hosted deployment is not performed. Redis authentication/TLS, container egress isolation, backup/restore, and production TLS require deployment-specific review. A complete penetration test and independent security certification have not been performed.
