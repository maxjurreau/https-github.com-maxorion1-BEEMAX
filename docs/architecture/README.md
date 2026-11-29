# Portal-OS1 Architecture

This directory contains the authoritative architecture and operating documentation for the MAX Institute system. Architecture documentation takes precedence over informal product claims or implementation evidence. Architectural targets describe the intended system; they do not certify that every target is implemented.

## Layer model

MAX Institute (research authority) → USS (shared reality) → MANIFOLD (universe) → ICV (identity) → BEMAX (strategic intelligence) → ICVS (governance and execution) → Portal-OS1 (operating system) → MAX-CORE (platform-neutral foundation).

The Phase 5 implementation extends the existing Portal-OS1 and MAX-CORE boundaries. Cloudflare Workers provide the current API runtime and D1 is the current registry store; R2, AI Gateway, model engines, and Quantum XR are not required dependencies for the domain registry.

## Phase 5 increment

The first Phase 5 slice formalizes the Umbrella domain registry as metadata-first records, not as a claim that every domain has an operating product. See [Phase 5: Umbrella domain registry](phase-5-domain-registry.md) for schema, API, authorization, and validation details.

## Authority and document set

- `PLAYER_EXPERIENCE_MATRIX.md` — player-facing journeys, requirements, safeguards, and acceptance signals.
- `SOVEREIGN_TRANSMISSION_SPEC.md` — identity-linked transmission envelope, validation and replay rules.
- `provider-adapters.md` — production provider interface and lifecycle states.
- `simulation-models.md` — simulation registration, replay, provenance, and confidence.
- `institute-policies.md` — governance and policy controls.
- `deployment-readiness.md` — required secrets and production safeguards.
- `acceptance-tests.md` — validation and release gates.

Implementation must preserve provider independence, identity continuity, lineage, deterministic replay, governance approval, measurable confidence, monitoring, recovery, and audit exports. A checklist is not proof that an external service is configured or a control is operational.
