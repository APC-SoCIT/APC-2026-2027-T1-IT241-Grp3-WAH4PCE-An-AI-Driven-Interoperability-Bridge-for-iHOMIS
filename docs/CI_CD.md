# CI/CD

Workflows live in `.github/workflows/`. Nothing here needs a secret: publishing uses the built-in `GITHUB_TOKEN`.

## What runs and when

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | every pull request (and called by `release.yml`) | Lint and type-check, production build, Go checks, MongoDB schema, Docker image builds |
| `release.yml` | push to `main`, tag `v*.*.*` | Runs `ci.yml`, then publishes Docker images to `ghcr.io` |
| `security.yml` | pull request, push to `main`, Mondays | `npm audit`, CodeQL, dependency review (all report-only) |
| `dependabot.yml` | weekly | Update PRs for npm, GitHub Actions, Docker and Go |

### Jobs in `ci.yml`

- **Lint and types** (per app): ESLint and `tsc --noEmit`, using a "no new errors" gate (see below).
- **Build** (per app): `turbo run build`. Needs no secrets or database.
- **Go mapper**: `go vet`, `go build`, `go test`. `gofmt` only warns for now because `main.go` is not formatted.
- **MongoDB schema**: starts a throwaway MongoDB 7 and runs `database/mongodb/init_mongodb.mjs` twice (fresh, then again to prove it is idempotent).
- **Docker image** (per app plus the Go mapper): builds the same images `docker-compose.yml` uses. Nothing is pushed.
- **CI passed**: one summary check. Mark this one as required in branch protection.

## The "no new errors" gate

The apps already have ESLint and TypeScript errors, so "must be clean" would be red from the first run. Instead
`.github/scripts/ratchet.mjs` counts errors and compares them with `.github/ratchet-baseline.json`:

- more errors than the baseline: the check fails and lists the errors;
- same or fewer: passes. When the count drops, update the baseline so the improvement is locked in.

```bash
cd System && npm ci
node ../.github/scripts/ratchet.mjs adapt-ipaas eslint            # check one app
node ../.github/scripts/ratchet.mjs adapt-ipaas eslint --update   # after fixing errors: lower the baseline
```

Apps: `adapt-ipaas`, `ihomis`, `wah-hospital`. Tools: `eslint`, `tsc`. Once an app reaches 0, the baseline of 0 makes it a normal strict gate.

Note that `next.config.ts` sets `typescript.ignoreBuildErrors: true`, so `next build` does not catch type errors; the `tsc` gate does.

## One-time GitHub settings (cannot be set from code)

1. **Branch protection** for `main` (Settings, Branches): require a pull request, and require the status check **CI passed**.
2. **Package visibility**: the first publish creates the images as private packages. To let the VM pull them without a login, open each package on the organization's Packages page and either make it public or link it to the repo.
3. **CodeQL and dependency review** run on their own for public repositories. For a private repository they need GitHub Advanced Security; once it is available, add the repository variable `ENABLE_ADVANCED_SECURITY` = `true`.

## Images

Published to `ghcr.io/<owner>/<image>` (owner in lowercase):

| Image | Built from |
|---|---|
| `adapt-lhie-ipaas` | `System/Dockerfile`, `APP_NAME=adapt-ipaas` |
| `adapt-lhie-ihomis` | `System/Dockerfile`, `APP_NAME=ihomis` |
| `adapt-lhie-wah-hospital` | `System/Dockerfile`, `APP_NAME=wah-hospital` |
| `adapt-lhie-go-mapper` | `System/apps/adapt-ipaas/go-mapper/Dockerfile` |

Tags: `latest` and `sha-<commit>` from `main`; `1.2.3` and `1.2` from a `v1.2.3` tag.

## Deployment

The pipeline publishes images; it does not deploy. The Proxmox VM is on the school LAN, which GitHub-hosted runners cannot
reach, so deploying from CI would need a self-hosted runner on that network. Until then, deploy as in `System/DEPLOY_PROXMOX.md`.
