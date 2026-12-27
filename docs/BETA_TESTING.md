# Beta testing guide

Thank you for testing FlowCheck `v0.1.0-rc.1`. This is a **source release candidate, not production-ready software**. The goal of this beta is to find installation problems, documentation gaps, and confusing workflows before a later release.

## Ground rules

1. **Only scan websites you own or have written permission to test.** This includes HTTP, SSL, link, SEO, Lighthouse, and browser journey targets. Do not point FlowCheck at third-party websites, employers' production systems without approval, or sites that forbid automated access.
2. **Do not test forms, checkouts, or account creation on live sites.** Journey steps that touch a form are blocked by default. Keep them blocked unless you control a disposable test environment.
3. **Do not run load tests.** FlowCheck is a monitoring and journey tool, not a stress-testing tool.
4. **Use disposable test accounts and data.** Do not enter real customer data, production credentials, or private keys.
5. **Never post secrets.** Remove API keys, session cookies, share tokens, `.env` contents, personal data, and private URLs from screenshots and logs.
6. **Report security issues privately.** Use [GitHub private vulnerability reporting](https://github.com/Sceneio-Studio/flowcheck/security/advisories/new), not a public issue. Do not test against systems you do not own.

## What to test (about 30–60 minutes)

Use [`INSTALL_CHECKLIST.md`](INSTALL_CHECKLIST.md) as the step-by-step script.

1. **Fresh install** — clone the repository, install with pnpm 10.34.10, start PostgreSQL 17 and Redis 8, export `.env`, run migrations, build, start `pnpm dev`, and check the health endpoints.
2. **Docker quick start** (if Docker is available) — build and start the Compose stack, run `node deploy/docker/smoke.mjs`, then remove the stack with `down -v`.
3. **First scan** — create an account and organization, register a site you own, and run HTTP, SSL, SEO, link, and Lighthouse checks. Read the measured details.
4. **First browser journey** — save a journey with `goto`, an assertion, a screenshot, and a URL assertion; run it; open the screenshot and trace.
5. **Reports** — open the report summary, create a share link, and open the public report in a private window.
6. **CLI** — create an API key, run `login`, `websites list`, `run`, and `executions list`.
7. **Docs** — follow the README without skipping steps. Note every command or label that did not match what you saw.

Do not spend time reporting items already listed in [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md) unless your result is worse than described.

## What to send

- Use the **GitHub feedback issue form** (`.github/ISSUE_TEMPLATE/beta_feedback.yml`) for general feedback, or copy the template below.
- Use the **bug report issue form** (`.github/ISSUE_TEMPLATE/bug_report.yml`) for a reproducible defect.
- Report security problems privately through GitHub Security Advisories.

Always include the exact version or commit (`git rev-parse --short HEAD` or `v0.1.0-rc.1`), operating system, Node.js and pnpm versions, and how you ran FlowCheck (source or Compose).

## Feedback template

```markdown
### FlowCheck beta feedback — YYYY-MM-DD

- Version / commit:
- Operating system / architecture:
- Node.js / pnpm / browser versions:
- Run mode (source / Docker Compose / both):
- Time to first successful scan:

What I tested (tick all that apply):

- [ ] Fresh source install
- [ ] Docker Compose quick start
- [ ] Website scan (HTTP, SSL, SEO, links, Lighthouse)
- [ ] Browser journey and artifacts
- [ ] Visual recorder
- [ ] Reports and public share link
- [ ] CLI
- [ ] GitHub Action
- [ ] Documentation

What worked well:

What was confusing, missing, or blocked me:

Documentation mismatches (file and what differed):

Bugs found (link the issue numbers if filed):

Would you use FlowCheck again or retest a later candidate? (yes / no / maybe):

Other comments:

Confirmation:

- [ ] I only tested websites I own or have written permission to test.
- [ ] I removed secrets, tokens, personal data, and private URLs from this report.
```

## After testing

Stop `pnpm dev` and remove disposable services and data. Do not commit `.env`, database dumps, Redis data, or captured artifacts. The maintainers will read every report and record confirmed defects in the issue tracker.
