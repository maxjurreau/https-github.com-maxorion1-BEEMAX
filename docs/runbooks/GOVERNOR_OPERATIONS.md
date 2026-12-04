<!-- coderabbit-ai-generated:v1 -->

# Governor Operations

The Governor workspace is available at `/governor` (redirects to `/portal/mission-control`); the security center is `/governor/security`. Use a configured Governor staff credential. This runbook describes the repository implementation; verify the deployed revision and migrations before relying on it.

## Daily review

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b98c1c906747433ca1579c5474e6f5f6c2798c28aa7b7853188cce63f1ca7e43 -->

1. Review workflow status and history in Mission Control. A queued item is waiting for explicit action; supervised research is not automatically executed.

<!-- /coderabbit-ai-generated:v1 -->
2. Open the security center to review recorded authentication and authorization failures, alerts and audit events.
3. Review declared topology and governance information. Registry status is not live health.

## Security alert handling

1. Open the alert and acknowledge it. Add notes if useful.
2. Assign a configured staff ID if needed, then start investigation.
3. Record resolution notes and resolve the alert. Archive it after review.

Actions are Governor-only and follow `open → acknowledged → investigating → resolved → archived`. An assignee can be set when acknowledging or afterward. Exports are limited to 1,000 matching audit events; narrow the filters if necessary. Automatic escalation has no configured policies by default.

## Failed workflow recovery

Open its history and review the failed attempt and dependency state. Submit a nonempty reason of at most 500 characters to requeue a failed workflow. Only `failed → queued` is allowed; requeue preserves failure history and does not start execution. Monitor the record and any external process responsible for work.

## ICV administration and retention

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c7048f612d09e808938c1370ad4c3ffba7ac195532d2cd7b5e128bea1193444c -->

The limited `/api/registry/icvs` API registers the research ICV initially inactive; Governor or Architect can activate, suspend or archive it. Activation is administrative and does not prove worker health. A Governor can execute a supervised assignment with supplied source text; see [supervised research](../api/SUPERVISED_RESEARCH.md).

<!-- /coderabbit-ai-generated:v1 --> Retention durations in the registry are proposals. There is no automated retention or purge job; maintain backups and retention procedures separately.

## Deployment checklist

- Confirm the branch, commit, intended Cloudflare account, Worker and D1 binding.
- Review pending migrations, backups and recovery steps before remote changes. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6a3f006dcbdaff80041b168c9f5534a06874b189a639512ebbd54ae69e9b54be -->

Rollback scripts exist only for migrations 0021–0025, are guarded and require stopping writers;

<!-- /coderabbit-ai-generated:v1 --> read the [rollback guide](../../apps/worker/d1/rollbacks/README.md).
- Run relevant tests, `npm run openapi:lint`, typechecks, the Portal build and `npx wrangler deploy --dry-run`. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ed15ee14de82b44eba13ff2aea0986cd13cbc37b0a18633b8b6bf2731aaf3d0b -->

Resolve or explicitly assess outstanding failures before release.

<!-- /coderabbit-ai-generated:v1 -->
- Confirm staff credentials and the separate `WORKFLOW_CURSOR_SIGNING_KEY` are configured as Worker secrets. Confirm Workers AI credentials when chat is needed.
- The Cloudflare deploy command `npm run deploy:worker:with-migrations` applies pending remote migrations before deployment. Check both steps, the deployed version and operational behavior afterward. A dry run is not a production verification.
