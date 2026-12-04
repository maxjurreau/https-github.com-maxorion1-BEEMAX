# Negative Runtime Test Cases

## Purpose

Verify that workflow execution fails safely, predictably, and recoverably.

---

# NR-001

Inactive ICV Assignment

Scenario:

Workflow
↓
Resolver
↓
Inactive ICV

Expected:

Assignment Rejected

Error:

ICV_001

Verify:

- Assignment not created
- Audit event written
- Workflow remains queued

---

# NR-002

Archived ICV Assignment

Scenario:

Workflow assigned to archived ICV

Expected:

Assignment rejected

Error:

ICV_003

Verify:

- No execution started
- Security audit written

---

# NR-003

Missing Capability Match

Scenario:

Workflow requests capability

No matching ICV exists

Expected:

Resolution failed

Workflow status:
failed

Verify:

- Resolver event recorded
- Workflow history created

---

# NR-004

Assignment Start Without Acceptance

Scenario:

assigned
↓
running

Expected:

Rejected

Error:

ASG_003

Verify:

- Assignment unchanged
- Lifecycle event recorded

---

# NR-005

Duplicate Result Submission

Scenario:

Result submitted twice

Expected:

Second request rejected

Verify:

- Original result preserved
- No duplicate rows

---

# NR-006

Runtime Crash During Execution

Scenario:

Executor throws exception

Expected:

Assignment:
failed

Workflow:
failed

Verify:

- Failure persisted
- Error audit created

---

# NR-007

Workflow Complete Without Result

Scenario:

Complete workflow

No result exists

Expected:

Rejected

Error:

WF_001

Verify:

- Workflow remains running

---

# NR-008

Result References Invalid Assignment

Scenario:

Unknown assignmentId

Expected:

404

Error:

ASG_001

Verify:

- No records created

---

# NR-009

Unauthorized Runtime Trigger

Scenario:

User without permission

POST execute

Expected:

403

AUTHZ_001

Verify:

- Audit log written

---

# NR-010

Concurrent Assignment Execution

Scenario:

Two execution requests

Expected:

Single runtime execution

Verify:

- One execution record
- No duplicate result
