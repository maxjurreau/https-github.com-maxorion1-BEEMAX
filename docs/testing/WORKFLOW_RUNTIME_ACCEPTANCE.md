# Workflow Runtime Acceptance Tests

## Objective

Demonstrate one complete supervised workflow execution.

---

# Scenario

Request
↓
Workflow
↓
Resolver
↓
Assignment
↓
Execution
↓
Result
↓
Completion

---

# AT-001 Create Workflow

Input:

Research Sportsbook Regulations

Expected:

Workflow Created

Status:
Queued

Verify:

- workflow_id created
- history record written

---

# AT-002 Resolve Capability

Expected:

Capability:
research

Selected ICV:
research-icv

Verify:

- resolver executed
- ICV active

---

# AT-003 Create Assignment

Expected:

Assignment Created

Status:
assigned

Verify:

- assignment stored
- workflow linked

---

# AT-004 Start Runtime

Expected:

Assignment status:
running

Workflow status:
running

Verify:

- execution timestamp
- audit event

---

# AT-005 Store Result

Expected:

Result persisted

Verify:

- workflow_result created
- result retrievable

---

# AT-006 Complete Workflow

Expected:

Workflow status:
completed

Verify:

- history entry
- completion timestamp

---

# AT-007 Mission Control Visibility

Expected:

Workflow displayed

Assignments displayed

Result displayed

Verify:

- Governor HUD
- Mission Control

---

# Acceptance Criteria

✓ Workflow created

✓ Assignment created

✓ Runtime executed

✓ Result persisted

✓ Workflow completed

✓ Audit generated

✓ Mission Control updated
