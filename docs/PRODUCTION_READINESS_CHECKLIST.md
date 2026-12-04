<!-- coderabbit-ai-generated:v1 -->

# Portal-OS1 Production Readiness Checklist

Use this as a release gate for the intended account, commit and environment. Empty boxes require evidence for that release; repository code or a local dry run alone does not establish production readiness. Record owners, dates and links to results in the release record.

## Architecture and APIs

- [ ] Review the OpenAPI contract and distinguish implemented operations from planned interfaces.
- [ ] Define API versioning and compatibility for current clients.
- [ ] Validate workflow lifecycle, history, cursor pagination and Governor permissions.
- [ ] Confirm Mission Control and security panels against live data and their documented limits.
- [ ] Verify shared error responses or document route-specific exceptions.

## Security

- [ ] Verify staff credentials, authorization, denial auditing and secret rotation for the deployment.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:31406989b22b0d0ff921f88ddd61920e458d67590528974afb0ba6314d99260d -->

- [ ] Review authentication design and the proposed JWT, refresh rotation and reuse detection features; these are not implemented for staff today.
- [ ] Verify JWT signing-secret management, refresh rotation, reuse detection and session revocation when those features are implemented.
- [ ] Review the [incident response runbook](runbooks/INCIDENT_RESPONSE.md), test security escalations and verify audit exports.

<!-- /coderabbit-ai-generated:v1 -->
- [ ] Establish rate limits, escalation policy and monitoring appropriate to the environment; current automatic escalation has no policies configured.
- [ ] Complete security review, incident response testing and access review.

## Data and operations

- [ ] Review and apply intended D1 migrations to the correct database.
- [ ] Verify backups and restore procedures. Test applicable rollback procedures; <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4711e59940e2454f1f88aa75178055ea3008659aae96506f48e6af057bbfa86f -->

down scripts exist only for migrations 0021–0025 and have data guards.

<!-- /coderabbit-ai-generated:v1 -->
- [ ] Establish and verify retention, archival and purge procedures; automated jobs are not implemented.
- [ ] Test the [deployment rollback](runbooks/DEPLOYMENT.md), [security](runbooks/SECURITY_RBAC.md), [Governor](runbooks/GOVERNOR_OPERATIONS.md), [Mission Control](runbooks/MISSION_CONTROL.md) and [troubleshooting](runbooks/TROUBLESHOOTING.md) runbooks.

## Workflows and ICV runtime

- [ ] Test state transitions, failure history and requeue with the deployed database.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:76f8b2c120f1d1ecc205c76ce50c571dbda55093bb087bb41f2b1fffd06d48ab -->

- [ ] Verify the limited research ICV registration, resolver, assignment, execution and result persistence against the deployed environment.

<!-- /coderabbit-ai-generated:v1 -->
- [ ] Verify Governor oversight and observable execution results end to end.

## Release verification

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8884e27bb072f72dafe687899d6ad268f8bce3c8fec1bf94eab6fbe8cc21ff63 -->

- [ ] Run the relevant repository tests, RBAC and pagination tests, OpenAPI validation and Portal build.
- [ ] Verify Spectral governance rules, contract tests and request and response examples for the implemented API.

<!-- /coderabbit-ai-generated:v1 -->
- [ ] Resolve or explicitly assess all typecheck failures. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3e4a5673ed0f004d196ccc555c7664e2d20a9b4b5890eaa41a2b187ac97555e7 -->

Worker typecheck passed locally after compatibility repairs; verify the release revision.

<!-- /coderabbit-ai-generated:v1 -->
- [ ] Run a Worker dry run and separately verify deployment, secrets, migrations and monitoring.
- [ ] Confirm release approval under the organization's process and record the deployed commit and version.

## Current repository snapshot

The repository has a workflow engine and D1 history, a Governor Mission Control, topology declarations, security foundations and an OpenAPI specification with planned operations. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3a3526c92ad3d6792e117f8db27012ecb6906efb378cde01398294aa9425e2af -->

A limited supervised research path is implemented in the working tree; staff JWT sessions and broader ICV orchestration remain future work.

<!-- /coderabbit-ai-generated:v1 --> These observations are not proof of the state of any Cloudflare deployment.
