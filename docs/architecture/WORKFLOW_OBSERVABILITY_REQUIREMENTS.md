# Workflow Observability Requirements

## Objective

Every workflow action must be observable.

Operators should answer:

What happened?

Who did it?

When?

Why?

---

# Traceability

Every workflow requires:

workflowId

correlationId

assignmentId

icvId

actor

timestamp

---

# Observability Events

Workflow Created

Workflow Queued

Workflow Started

Workflow Completed

Workflow Failed

Workflow Requeued

Assignment Created

Assignment Started

Assignment Completed

Assignment Failed

Result Created

Result Accepted

---

# Metrics

## Workflow Metrics

Queued Count

Running Count

Completed Count

Failed Count

Average Runtime

Completion Rate

Requeue Rate

---

## Assignment Metrics

Assignments Created

Assignments Running

Assignments Failed

Assignments Completed

---

## Resolver Metrics

Resolution Requests

Resolution Successes

Resolution Failures

Resolution Latency

---

## Runtime Metrics

Execution Time

Success Rate

Failure Rate

Result Persistence Time

---

# Logging Requirements

Minimum:

timestamp

eventType

workflowId

assignmentId

severity

message

correlationId

---

# Audit Requirements

Record:

Status changes

Assignment changes

Manual actions

Security actions

Governor actions

---

# Dashboard Requirements

Mission Control must display:

Active Workflows

Failed Workflows

Queued Workflows

Running Assignments

Active Alerts

Resolver Health

Runtime Health

---

# Alerting

Trigger alerts when:

Workflow Failure Rate > Threshold

Resolver Failure Rate > Threshold

Runtime Execution Failure > Threshold

Assignment Backlog > Threshold

Result Persistence Failure > Threshold

---

# Retention

Workflow Events:
365 days

Security Events:
730 days

Critical Incidents:
Permanent Archive

---

# Success Criterion

An operator must be able to reconstruct:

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

from logs, metrics, history, and audit records alone.
