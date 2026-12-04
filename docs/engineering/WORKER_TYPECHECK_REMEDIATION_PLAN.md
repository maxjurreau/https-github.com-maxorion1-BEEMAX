# Worker Typecheck Remediation Plan

## Current State

Portal Build:
PASS

OpenAPI Validation:
PASS

Tests:
PASS

Worker Typecheck:
FAILING

Deployment should not proceed until typecheck passes.

---

# Phase 1

## Establish Baseline

Run:

npm run typecheck

Capture:

- file
- error
- count
- category

Output:

typecheck-report.md

---

# Phase 2

## Categorize Errors

Group by:

### Missing Imports

Example:

Cannot find module

---

### Contract Drift

Example:

Missing property

Unexpected property

---

### Nullable Types

Example:

Possibly undefined

Possibly null

---

### API Drift

Example:

OpenAPI schema changed

Consumer not updated

---

### D1 Type Issues

Example:

Unknown result shape

Incorrect query typing

---

# Phase 3

## Fix High-Risk Errors

Priority:

Authentication

Security

Workflow Engine

Assignment Engine

ICV Registry

These block runtime execution.

---

# Phase 4

## Fix UI Errors

Priority:

Portal View

Mission Control

Governor HUD

Lower operational risk.

---

# Phase 5

## Add Strict Guards

Recommended:

strict: true

noImplicitAny: true

exactOptionalPropertyTypes: true

noUncheckedIndexedAccess: true

---

# Phase 6

## CI Enforcement

Required:

npm run typecheck

must pass before:

- merge
- deploy
- release

---

# Exit Criteria

✓ Zero type errors

✓ Worker build succeeds

✓ Tests pass

✓ OpenAPI checks pass

✓ Dry run succeeds

✓ CI gate enabled
