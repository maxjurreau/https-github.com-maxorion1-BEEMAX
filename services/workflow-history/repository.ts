import type { StoredWorkflow, Workflow, WorkflowStore } from "../../runtime/workflow-engine/types.js";
import { mapEvent, mapState, type EventRow, type StateRow } from "./workflow-history.mapper.js";
import type { WorkflowHistoryRecord } from "./workflow-history.types.js";

/** D1 triggers record every committed state transition in the same transaction. */
export class D1WorkflowStore implements WorkflowStore {
  constructor(private readonly db: D1Database, private readonly actor: string, private readonly reason?: string) {}
  async get(id: string): Promise<StoredWorkflow | undefined> {
    const row = await this.db.prepare("SELECT workflow_id,status,revision,payload FROM workflows WHERE workflow_id=?").bind(id).first<StateRow>();
    return row ? mapState(row) : undefined;
  }
  async create(workflow: Workflow): Promise<boolean> {
    if (workflow.createdBy !== this.actor) throw new Error("Workflow creator must match the authenticated actor");
    const now = new Date().toISOString();
    const result = await this.db.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
      VALUES (?,?,?,?,?,?,?,?,?,?,1,?) ON CONFLICT(workflow_id) DO NOTHING RETURNING workflow_id`).bind(workflow.workflowId, workflow.name, workflow.module, workflow.status,
      workflow.progress, workflow.correlationId, this.actor, workflow.createdAt, now, this.actor, JSON.stringify(workflow)).first<{ workflow_id: string }>();
    return result !== null;
  }
  /** Create the research draft and queue it in one D1 transaction, recording both transitions. */
  async createQueuedResearch(workflow: Workflow): Promise<Workflow> {
    if (workflow.createdBy !== this.actor || workflow.type !== "research" || workflow.status !== "draft" ||
        !/^[A-Za-z0-9_-]{1,120}$/.test(workflow.workflowId) || !workflow.name.trim() || workflow.name.length > 160 ||
        workflow.module !== "max-sport" || !workflow.correlationId.trim() || !Number.isFinite(Date.parse(workflow.createdAt)) ||
        workflow.progress !== 0 || workflow.assignedIcvs.length || workflow.steps.length ||
        workflow.failedAttempts?.length || workflow.archivedFrom !== undefined || workflow.completedAt !== undefined)
      throw new Error("Invalid research workflow");
    const now = new Date().toISOString();
    const queued: Workflow = { ...workflow, status: "queued" };
    const results = await this.db.batch([
      this.db.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
        VALUES(?,?,?,?,?,?,?,?,?,?,1,?) RETURNING workflow_id`).bind(workflow.workflowId, workflow.name, workflow.module, workflow.status, workflow.progress,
        workflow.correlationId, this.actor, workflow.createdAt, now, this.actor, JSON.stringify(workflow)),
      this.db.prepare(`UPDATE workflows SET status=?,updated_at=?,updated_by=?,revision=revision+1,payload=?
        WHERE workflow_id=? AND revision=1 AND status='draft' RETURNING workflow_id`).bind("queued", now, this.actor, JSON.stringify(queued), workflow.workflowId),
    ]);
    if (results[0]?.results.length !== 1 || results[1]?.results.length !== 1) throw new Error("Research workflow was not queued");
    return queued;
  }
  async replace(id: string, expectedRevision: number, workflow: Workflow): Promise<boolean> {
    if (!workflow.createdBy) throw new Error("Workflow creator is required");
    const result = await this.db.prepare(`UPDATE workflows SET name=?,module_name=?,status=?,progress=?,updated_at=?,updated_by=?,transition_reason=?,revision=revision+1,payload=?
      WHERE workflow_id=? AND revision=? AND correlation_id=? AND created_by=? AND created_at=? RETURNING workflow_id`)
      .bind(workflow.name, workflow.module, workflow.status, workflow.progress, new Date().toISOString(), this.actor, this.reason ?? null, JSON.stringify(workflow), id,
        expectedRevision, workflow.correlationId, workflow.createdBy, workflow.createdAt).first<{ workflow_id: string }>();
    return result !== null;
  }
  async list(): Promise<StoredWorkflow[]> {
    const rows = await this.db.prepare("SELECT workflow_id,status,revision,payload FROM workflows ORDER BY created_at DESC,workflow_id DESC LIMIT 100").all<StateRow>();
    return rows.results.map(mapState);
  }
  async history(id: string): Promise<WorkflowHistoryRecord[]> {
    const rows = await this.db.prepare(`SELECT id,workflow_id,correlation_id,workflow_name,module_name,previous_status,new_status,actor,metadata,created_at
      FROM workflow_history WHERE workflow_id=? ORDER BY rowid DESC LIMIT 500`).bind(id).all<EventRow>();
    return rows.results.map(mapEvent).reverse();
  }
}
