<!-- coderabbit-ai-generated:v1 -->

# Supervised Research Workflow

This is a single registered ICV, assignment and reviewed result. It summarizes **text supplied by the caller** through the existing Workers AI provider; it does not search the web or verify legal facts. The Governor reviews the output before completion. Source text and generated results are stored in D1; do not submit material that the configured provider or authenticated staff are not permitted to process.

## Requirements and access

Apply the D1 migrations for the deployed revision and configure the existing Workers AI account, token, model and zero-billed budget settings. `WORKFLOW_CURSOR_SIGNING_KEY` is required when list pagination needs a cursor. Staff use configured opaque bearer credentials; JWT sessions are not implemented.

Governor or Architect may register and manage the research ICV. Authenticated staff can list workflow, ICV and assignment metadata; Governor and Executive may read history and research source/result text and create workflows. Governor alone resolves, assigns, executes, accepts results, completes and requeues. `requestedBy`, when supplied, must match the authenticated staff ID; it cannot grant access.

## Steps

1. Register `research-icv` with `POST /api/registry/icvs` and body `{ "name": "Research ICV", "role": "research", "domain": "max-sport" }`. It begins inactive. A Governor or Architect activates it using `POST /api/registry/icvs/research-icv/activate`.
2. Create a research workflow with `POST /api/workflows` and body `{ "name": "Research supplied material", "type": "research", "module": "max-sport" }`. The server records `draft` then `queued` and returns the workflow ID. Existing `report-generation` creation still returns a draft.
3. As Governor, call `POST /api/workflows/{workflowId}/resolve` to select an active registered research ICV. Then `POST /api/assignments` with `{ "workflowId": "...", "icvId": "research-icv" }`.
4. Call `POST /api/assignments/{assignmentId}/execute` with `{ "sourceText": "..." }` (1–6,000 characters). The Worker records assignment and workflow state, calls Workers AI within the existing free-tier reservation controls, and saves generated text before returning `running`. The request waits for inference; it is not a background job.
5. Read `GET /api/assignments/{assignmentId}`. Review the generated text against the source. Accept a reviewed summary using `POST /api/assignments/{assignmentId}/result` with `{ "summary": "...", "artifacts": [], "metadata": {} }`. Artifact strings are references only; this API does not create an artifact store.
6. Call `POST /api/workflows/{workflowId}/complete`. It completes the assignment and records the workflow's `review` and `completed` transitions. The Governor workflow detail page shows assignment and result information.

## Failure and recovery

A failed inference records failed assignment and workflow state. A Governor may requeue with a nonempty reason; this preserves failed workflow history and resets the assignment for an explicit retry. The executor does not repeat a call automatically. If the Worker stops during an upstream call, the assignment may remain running with an uncertain provider outcome. Inspect accounting, audit and provider logs before any operational recovery; there is no automatic stale-execution recovery yet.

Completion requires an accepted result and a running assignment. Duplicate execution requests cannot start a second call for the same attempt. A result is not persisted after workflow cancellation. The local integration test uses a synthetic provider response; it does not establish live Workers AI availability or production deployment.
