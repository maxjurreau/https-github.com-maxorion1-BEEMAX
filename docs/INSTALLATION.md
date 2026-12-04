<!-- coderabbit-ai-generated:v1 -->

# Portal-OS1 Installation Guide

## Prerequisites

Use Node.js **22.12 or later**, npm, Git and the repository's npm workspaces. Wrangler is installed as a development dependency. Local Portal development uses local D1 and does not require a Cloudflare account; deployment requires access to the intended Cloudflare account and resources.

## Clone and install

```sh
git clone https://github.com/maxjurreau1350/https-github.com-maxorion1-BEEMAX.git
cd https-github.com-maxorion1-BEEMAX
npm ci
```

Run commands below from the repository root. Use the repository's lockfile and npm scripts; a pnpm setup is not configured.

## Local configuration and database

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3b9a2a3ff3b7e62db68a05d625637ad33bc504c7860ad9fcf7198729066da3fa -->

Wrangler reads local Worker secrets from a root `.dev.vars` file. For signed workflow and security audit cursors, configure a separate random `WORKFLOW_CURSOR_SIGNING_KEY` of at least 32 bytes. Keep values private and do not commit `.dev.vars`. The Vite development frontend automatically uses a local development bypass; the Worker accepts it on localhost only when neither `GOVERNOR_API_TOKEN` nor `STAFF_CREDENTIALS` is configured. To test configured staff credentials, set either secret, build the Portal and use the Worker-served frontend at `http://localhost:8787`; see the [staff configuration](07_MAX_ECOSYSTEM.md#staff-authentication).

<!-- /coderabbit-ai-generated:v1 -->

The configured Worker environment is production; do not rely on published bootstrap tokens. Workers AI chat also needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in the Worker environment. These are unrelated to cursor signing. JWT login and `DATABASE_URL` are not prerequisites for the current D1-backed workflow API.

```sh
npm run db:migrate:local
npx wrangler d1 migrations list DB --local
```

The second command lists unapplied migrations. For disposable local demo data only, optionally run `npm run db:seed:local`; the seed is synthetic and must not run against production.

## Run locally

In two terminals:

```sh
npm run dev:worker
```

```sh
npm run dev:pages
```

Open `http://localhost:5173`; the frontend proxies `/api` to the local Worker on port 8787. Local AI calls may require provider credentials and can reach an external service. The Marketplace uses separate scripts and ports; see [ecosystem development](07_MAX_ECOSYSTEM.md#local-development).

## Verify and build

```sh
npm run openapi:lint
npm run openapi:test-rules
npm test
npm run typecheck
npm run build -w @portal/pages
npx wrangler deploy --dry-run
```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9aa333a2fd9937b72e7bf8e883855351429363caa51f02c560ed62e40d1ce312 -->

Worker typecheck passed locally after the compatibility and type repairs; rerun it for the release under review.

<!-- /coderabbit-ai-generated:v1 --> Dry run checks bundling, not production credentials, migrations or service behavior. See [troubleshooting](runbooks/TROUBLESHOOTING.md).

## Deploy to Cloudflare

Confirm the repository revision, account, D1 binding and Worker secrets before deployment. A configured Cloudflare Workers Build can use `npm run build -w @portal/pages` as its build command and `npm run deploy:worker:with-migrations` as its deploy command. The latter applies pending **remote** D1 migrations before deploying. Review migrations and recovery plans before running it. See the [Governor deployment checklist](runbooks/GOVERNOR_OPERATIONS.md#deployment-checklist).
