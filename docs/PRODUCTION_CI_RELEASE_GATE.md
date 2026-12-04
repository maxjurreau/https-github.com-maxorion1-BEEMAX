# CI Release Gate

## Purpose

No release may be deployed until all gates pass.

---

# Source Control

[ ] Branch up to date

[ ] No merge conflicts

[ ] Protected branch checks pass

---

# Build

[ ] npm install

[ ] npm run build

[ ] Worker build succeeds

[ ] Worker typecheck succeeds

---

# OpenAPI

[ ] OpenAPI validation

[ ] Spectral validation

[ ] Examples validated

[ ] No unresolved references

---

# Testing

[ ] Unit tests pass

[ ] Integration tests pass

[ ] Contract tests pass

[ ] Runtime acceptance tests pass

[ ] Negative runtime tests pass

[ ] Pagination tests pass

[ ] RBAC tests pass

---

# Database

[ ] Migration applied

[ ] Migration rollback verified

[ ] Seed verification complete

---

# Security

[ ] JWT validation pass

[ ] Revocation tests pass

[ ] Refresh rotation tests pass

[ ] Reuse detection tests pass

[ ] Rate limiting validated

---

# Runtime

[ ] Resolver functioning

[ ] Assignment creation functioning

[ ] Result persistence functioning

[ ] Workflow completion functioning

---

# Operations

[ ] Runbooks updated

[ ] Rollback procedure verified

[ ] Incident procedure reviewed

---

# Final Gate

PASS ALL

↓

Deploy

FAIL ANY

↓

Block Release
