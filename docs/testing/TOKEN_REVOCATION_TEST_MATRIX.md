# Token Revocation Test Matrix

## Objective

Verify that revoked, expired, reused, and invalid tokens are consistently rejected across Portal‑OS1.

---

# Access Token Tests

| Scenario | Expected |
|-----------|-----------|
| Valid access token | 200 |
| Expired access token | AUTH_003 |
| Revoked access token | AUTH_004 |
| Invalid signature | AUTH_002 |
| Missing token | AUTH_001 |

---

# Refresh Token Tests

| Scenario | Expected |
|-----------|-----------|
| Valid refresh | New access token |
| Rotated refresh reused | AUTH_005 |
| Revoked refresh token | AUTH_004 |
| Expired refresh token | AUTH_003 |
| Malformed refresh token | AUTH_002 |

---

# Session Revocation

| Scenario | Expected |
|-----------|-----------|
| Revoke active session | Success |
| Revoke already revoked session | Idempotent success |
| Refresh after revocation | AUTH_004 |
| API access after revocation | AUTH_004 |

---

# Multi-Session Tests

| Scenario | Expected |
|-----------|-----------|
| Revoke single session | Other sessions remain active |
| Revoke all sessions | All sessions invalid |
| Refresh token reuse detected | All tokens revoked |

---

# Audit Expectations

Every failure must create:

- Security Audit Event
- Correlation ID
- Timestamp
- User Identifier (if available)

---

# Pass Criteria

✓ No revoked token can authenticate

✓ Reuse detection generates alert

✓ Audit event created

✓ Session invalidation propagated
