<!-- coderabbit-ai-generated:v1 -->

# Portal-OS1 Manual

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f0bbe98530ad0724a0d402f6e3a8047957ec20a09fd2305398b121cf8e32cddf -->

Version: 1.0

Status: Active development

Author: MAX Ecosystem

<!-- /coderabbit-ai-generated:v1 -->

## Purpose and architecture

Portal-OS1 is the operating surface for the MAX ecosystem. The repository combines a React Portal, a Cloudflare Worker, D1 data, registry declarations and BEEMAX. Mission Control is a Governor workspace within Portal, not a separate deployment. Registry declarations describe the intended ecosystem; they do not prove that a service is healthy or an ICV is executing.

`Umbrella → MAX ecosystem → Portal-OS1 → BEEMAX → workflows → ICV execution` is the intended direction. The current route preview recognizes a bounded sports scouting request and proposes a route; it does not resolve a live capability or execute a workflow.

## Core concepts

### Workflows

A workflow has a validated lifecycle: `draft → queued → running → review → completed → archived`. A queued or running workflow may be cancelled; a cancelled workflow may be archived. A running or review workflow may fail, and a failed workflow can be requeued. Draft must pass through queued before running. State and transition history use D1 when accessed through the Governor API. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c02f129d3e184c59522c16431974a2625ba5fb5c76f2e7ece29f59d8dc51005e -->

The existing scouting API creates drafts. A supervised research request records draft then queued; a Governor can resolve one active research ICV, execute supplied text, review its result and complete the workflow.

<!-- /coderabbit-ai-generated:v1 --> See the [workflow contract](../contracts/workflows.api.json).

### ICVs

An Intelligent Capability Vehicle (ICV) represents a unit intended to contribute a capability, such as research, analysis, writing or governance. The administrative schema supports inactive, active, suspended and archived states, with explicit transitions; active is an administrative status, not evidence of a live worker. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1d0e1e92312300d9b16ca52f56b9a1e41a77759635b8cb7d2bc94d59ecef7810 -->

The limited administrative API registers `research-icv` inactive and supports lifecycle changes. A resolver selects it only when active and explicitly capable of research. The existing `/api/icvs` host runtime contract remains separate from `/api/registry/icvs`.

<!-- /coderabbit-ai-generated:v1 --> See the [ICV foundation](../services/icv-registry/README.md).

### Mission Control and Governor

`/governor` and `/mission-control` lead to the Governor-only `/portal/mission-control`; `/governor/security` opens the security center. The panels show declared modules, ICVs and topology, tracked workflows and history, governance information and recorded security events. They do not provide live ICV administration or verify the health of declared topology. The [Mission Control runbook](runbooks/MISSION_CONTROL.md) explains each panel.

## Components and APIs

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8663064bc1fc609651cb350f5e025efa3ef26dcec6710a96cd91013d5f9b2ffb -->

<!-- coderabbit-ai-generated:v1 -->
<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->
<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->
<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:799149b303533270d4db96c3597a84a9baada8a02280fd46e79aa880449984d7 -->

<!-- coderabbit-ai-generated-section:v1:bc922ead845a181ca485c717ddb1e4b4621ab2c00e9997241c57213bdc8de512 -->
<!-- coderabbit-ai-generated-section:v1:3169ec350d96d27df1da83c180cca286f3e8519d4d6ba0467576fb7007f0dab1 -->
<!-- coderabbit-ai-generated-section:v1:6c6adbe0bbdb84b5f046d8550407ab283d4d14a557838506975a7c0233a4479e -->

| Component | Current role | Planned work |
| --- | --- | --- |
| BEEMAX | Chat, navigation, route preview and supervised single-ICV research execution | Multi-ICV orchestration and dynamic planning |
| Workflow engine | Validated states, D1 history and supervised research assignment and result | Additional workflow types and resilient execution recovery |
| Security center | Staff access checks, denial audit, security alerts, filtering and exports | JWT and refresh sessions, rate-limit monitoring, automated retention |
| Registries | Module, ICV, workflow and topology declarations; limited research ICV administration | General registry administration and live health |

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

Worker API paths use `/api`. Governor workflow routes include `/api/workflows`, `/api/workflows/history` and `/api/workflows/requeue/:id`. Security routes include `/api/security/alerts`, `/api/security/audit`, `/api/security/export` and `/api/security/escalations`. `/api/registries` returns declared registries; `/api/router` previews a route. Operations marked `planned` in the [OpenAPI specification](../openapi/README.md) are not available. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1369248180bc7605f6dea3bc2e1d82a5d541a5e6eb46bc0ebdb9eb42d621f257 -->

JWT login, broader assignment lifecycle APIs and the proposed Governor API namespace remain planned. See [supervised research](api/SUPERVISED_RESEARCH.md).

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6bf51eff4b519941c8b1e3ff1ec6b064648a39f9541a59bb01f0cda414cc652c -->

The staff model uses configured opaque bearer credentials and the Governor, Admin, Operator, Read Only, Architect, Executive, Researcher and Guest roles. Authenticated staff can read workflow and assignment metadata; only Governor and Executive can read stored research text and results. Governor or Executive can create workflows and read history; Governor supervises execution, requeue and security actions. Architect or Governor can administer the research ICV.

<!-- /coderabbit-ai-generated:v1 --> Published bootstrap credentials are rejected for remote requests. See [staff authentication](07_MAX_ECOSYSTEM.md#staff-authentication).

## Operating flows

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:76c07a85edcd77dfa95de0c8a0011d9470fd463416b86f6fcefade6d2cff08c9 -->

A Governor can preview the supported route, create a draft, queue it and inspect history. For supervised research, a Governor separately resolves, assigns, executes and accepts a generated result before completing the workflow. Queueing or requeueing alone does not execute an ICV.

<!-- /coderabbit-ai-generated:v1 --> Security alert actions follow `open → acknowledged → investigating → resolved → archived`; assignment is available after acknowledgement, and resolution requires notes. Automatic escalation needs configured policies; retention values are proposals, not active jobs.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6dbbb15c870e09e3d45db60c4ed906bea508b15106893c51adf3cbb61f1b64ce -->

Start with the [installation guide](INSTALLATION.md), [Governor operations](runbooks/GOVERNOR_OPERATIONS.md), [Mission Control](runbooks/MISSION_CONTROL.md) and [troubleshooting](runbooks/TROUBLESHOOTING.md). A repository feature may not yet be deployed; verify the deployed revision and migration status separately.

## 10. API Endpoint Reference

The routes below describe this repository revision. Verify deployment and D1 migration status before operating a remote environment. See [OpenAPI](api/OPENAPI.md), [API errors](api/ERROR_CODES.md) and [pagination](api/PAGINATION.md).

### Implemented in this revision

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c32822824c5d33b984559a63e8ffe266dbc65568d9559c71659467a0dc89c996 -->

<!-- coderabbit-ai-generated:v1 -->
<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->
<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:80fb143106f196bbd5d62cd4d874b1c9d1852e1ba87a6adffb1bd19e9adc3363 -->

<!-- coderabbit-ai-generated-section:v1:37c3d02a74c8ef31d42750a332587ee31953bcc9fa6893ad7b6b2c1a8928b8f5 -->
<!-- coderabbit-ai-generated-section:v1:598e2521967ee6254117aaf1fc36e0ad0fa49f2bd9855dd830c5b6f720cabcd9 -->

| Area | Method and path | Purpose |
| --- | --- | --- |
| Staff | `GET /api/session` | Read authenticated staff identity |
| Workflows | `GET /api/workflows` | Paginated workflow list |
| Workflows | `POST /api/workflows` or `/api/workflows/create` | Create a legacy draft; the research form records draft then queued |
| Workflows | `GET /api/workflows/{workflowId}` | Read workflow |
| Workflows | `POST /api/workflows/{queue,cancel,archive,requeue}/{workflowId}` | Change state with validation; requeue requires a reason |
| History | `GET /api/workflows/history` | Filter and paginate workflow history |
| History | `GET /api/workflows/history/{workflowId}` | Workflow and transition history |
| Registries | `GET /api/registries` | Read declarations |
| ICVs | `GET` or `POST /api/registry/icvs` and `GET /api/registry/icvs/{icvId}` | List, register and read the research ICV |
| ICVs | `POST /api/registry/icvs/{icvId}/{activate,suspend,archive}` | Change administrative status |
| Research | `POST /api/workflows/{workflowId}/{resolve,complete}` | Resolve one ICV or complete a reviewed research workflow |
| Assignments | `GET` or `POST /api/assignments`, `GET /api/assignments/{assignmentId}` | List, create and inspect supervised assignments |
| Assignments | `POST /api/assignments/{assignmentId}/{execute,result}` | Execute supplied text or accept a generated result |
| Routing | `POST /api/router` | Preview the bounded route |
| Security | `GET /api/security/alerts`, `/api/security/alerts/{id}`, `/api/security/metrics`, `/api/security/escalations` | Read security data |
| Security | `POST /api/security/alerts/{id}/{acknowledge,assign,investigate,resolve,archive}` | Manage alert lifecycle |
| Security | `GET /api/security/audit`, `/api/security/export` | Filter audit events or export CSV/JSON |

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:561326383824b347bf8ac808a1238f1d4ac32ce7aa50341d955e151f5eb23d68 -->

Access varies by action: staff can read workflow and assignment metadata; Governor and Executive can read history and result text; Governor supervises execution and security; Governor or Architect administers the research ICV. The existing `/api/icvs` routes belong to a separate host runtime service and may return `503` when unavailable.

<!-- /coderabbit-ai-generated:v1 -->

### Proposed, not implemented

- `POST /api/auth/login`, `/api/auth/refresh` and `/api/auth/revoke`; JWT sessions are planned.
- Workflow replacement and partial update at `PUT` or `PATCH /api/workflows/{workflowId}`.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fbf5cccafb95826cb79e2c3250c999f5fdddca7ddc44ab05e9440debc990a54a -->

- General ICV replacement and partial update at `/api/registry/icvs/{icvId}`. The implemented registry currently supports the research ICV only.
- General assignment acceptance, start, completion and failure APIs beyond the supervised research path.

<!-- /coderabbit-ai-generated:v1 -->
- Governor dashboard, security and topology APIs under `/api/governor`; the `/governor` and `/governor/security` pages are frontend routes.


<!-- /coderabbit-ai-generated:v1 -->
