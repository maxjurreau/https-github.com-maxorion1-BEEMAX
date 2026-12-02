<!-- coderabbit-ai-generated:v1 -->

# MAX Sovereign Paradigm roadmap

## Purpose and status

This is a target delivery plan for Portal-OS1 and the MAX ecosystem. It does not certify an implemented or deployed capability. The proposed weeks and months are planning estimates; training data, GPU capacity, budgets, operating staff and release approvals are not yet established. MAX-COMPUTE supplies computation, BEMAX owns the reasoning workflow and aims to operate project-controlled adapted weights, and MAX-INTERNET supports research and access. The Institute → Simulation → Education/ICVs → real outcomes → BEMAX feedback loop is the intended integration.

Repository snapshot when this plan was written: PRs [#2](https://github.com/maxjurreau1350/https-github.com-maxorion1-BEEMAX/pull/2) and [#3](https://github.com/maxjurreau1350/https-github.com-maxorion1-BEEMAX/pull/3) were merged through `2e50273`. Commit `582ddda` was pushed to the task branch after those merges. The newer model pipeline was in the local working tree. Do not infer deployment or current PR state from this historical snapshot.

Follow the [Portal-OS1 architecture authority](../PORTAL_OS1_ARCHITECTURE_AUTHORITY.md), existing [provider contracts](provider-adapters.md), and [MAX-CORE runtime and recovery contract](../../max-core/docs/RuntimeSlice.md). Keep existing identity, customer/staff access boundaries, stored history and governed approvals compatible while implementing this plan. Model outputs are proposals; backend policy and authorised actors control actions.

## Sequence and release gates

| Phase | Target | Planned deliverable | Exit gate |
| --- | --- | --- | --- |
| 1 | BEMAX and MAX-COMPUTE | Adapted 7B–14B model, CPT → SFT → outcome GRPO and structured vLLM serving | At least 99.9% schema-valid outputs, no fabricated lineage IDs on the defined held-out evaluation, and signed Institute approval |
| 2 | MAX-CORE, identity and Wardrobe | Durable kernel state and verifiable payment settlement | Critical state survives restart; no order is marked paid without verified settlement |
| 3 | Institute → MAX-SIM → ICV → BEMAX | Durable, verified sports outcome and learning loop | One live slice completes across restarts with traceable lineage |
| 4 | Portal-OS and MAX-INTERNET | Live panel bindings and an owned research index | All 13 catalog modules report evidence-backed live health; owned search returns citation-hashed results |
| 5 | SIM-UNIVERSITY and MAX-SIM | Curriculum, ICV assessment and multi-domain simulations | A cohort progresses from Institute specification to ICV certification through an auditable workflow |
| 6 | Commerce, governance and private stewardship | Metered marketplaces, council workflows and private vault | Audited settlement, cryptographic authority enforcement and isolated vault storage |

The phases may overlap. Payment verification and identity protection must be resolved before their affected live actions are enabled. A phase gate is a planned acceptance criterion and requires evidence before promotion.

## Phase 1 — BEMAX and MAX-COMPUTE (proposed weeks 1–4)

1. Provision controlled object storage for approved shards, checkpoints and replay artifacts. The proposed training capacity is an eight-H100 node and a separate L40S or A100 inference node; availability, cost and compatibility must be confirmed. Cloudflare Workers hosting alone does not establish GPU training capacity.
2. Export approved Institute research, policy and learning material, MAX-SIM traces, ICV attestations and verified real outcomes. Review licences and data permissions, scrub private data and secrets, deduplicate, separate held-out examples, and attach lineage to each shard. Include approved general and coding data to protect general capability.
3. Continue pretraining a suitable licensed open-weight 7B–14B base, then perform SFT on approved trajectories and outcome-grounded GRPO. Preserve the source licence, base revision, tokenizer, special tokens, dataset digests and derived checkpoint lineage. Control over adapted weights and infrastructure remains subject to the base model licence.
4. Serve a selected checkpoint through vLLM with structured `BemaxActionOutput` decoding, server-side schema and lineage checks, and `bemax.inference.completed` telemetry. Model results cannot themselves authorise or execute a MAX-CORE action.
5. Run held-out MAX-SIM/ICV evaluations and the schema and lineage gates. Record signed Institute approval before production promotion, with shadow comparison, a canary and rollback to a known checkpoint.

The [model guide](../../services/beemax-model/README.md) describes the existing prototype. The proposed [training and serving pipeline](../../services/beemax-model/PIPELINE.md) has been exercised with synthetic data and tiny CPU weights. Approved production data, the requested GPU resources, a capable trained checkpoint, live vLLM, signed promotion and automatic telemetry delivery are still needed. Context passed to the native inference endpoint is not independently verified by that endpoint.

## Phase 2 — durable kernel and critical gates (proposed weeks 3–5)

- Gate Wardrobe order transitions from pending to paid on cryptographically verified, settled payment notifications. Use provider-specific verification and idempotency, and test duplicates, retries and failed or mismatched payments. The currently inspected [checkout](../../apps/worker/src/wardrobe-checkout.ts) inserts `PAID` without payment verification; this remains an open risk.
- Put critical identity, registry, ICV, event and messaging state in durable transactional storage with an append-only event outbox. Design migration, consistency, backups, restore and audit without rewriting existing identity or revision history.
- Authenticate and authorise every state mutation at the server boundary using verified identity and ICV role credentials. Preserve existing staff and customer sessions, role policies and resource ownership checks during migration.
- Restore runtime registrations and state without starting ICVs automatically; an operator must restart them under the existing recovery policy.

## Phase 3 — close the learning loop (proposed weeks 5–8)

- Persist sports lifecycles, simulation runs, replay inputs and feedback with stable identifiers and `simulation.run.completed` lineage.
- Run an authorised Sports ICV evaluation and produce verifiable `icv.attestation.issued` evidence.
- Ingest permissioned, independently verified `outcome.real.recorded` events; compute the actual delta against the simulation and retain evidence, corrections and provenance.
- Make eligible evidence available to BEMAX memory and build versioned, permissioned training shards from verified chains. Evaluate new model candidates against held-out outcomes before promotion.
- Prove the complete path across process restarts. The existing [sports feedback summary](../../max-core/docs/RuntimeSlice.md) is an in-memory simulation primitive; it does not establish that real-world outcomes or the full loop are connected.

## Phase 4 — Portal and research (proposed weeks 8–12)

- Connect Governor, command, Institute, Architect and Universe views to authorised live kernel endpoints and event streams. Report unavailable dependencies honestly, and use measured health rather than static status values.
- Harden web reading with bounded retrieval, content hashing, citation provenance and handling of untrusted page text. Prompt-injection filtering is a defence layer and does not guarantee that page content is safe to follow as instructions.
- Build a controlled lexical and vector search index for approved Institute publications and permitted web crawls. Retrieve from the owned index first and retain source and content hashes with citations.
- Demonstrate live health for the catalog's 13 modules and citation-hashed search results before declaring this phase complete.

## Phase 5 — education and simulation (proposed months 3–5)

- Start SIM-UNIVERSITY tracks in AI, Systems, Governance and Sports Analytics, with Institute-approved learning material, MAX-SIM labs and auditable ICV examinations and credentials.
- Extend MAX-SIM to scheduled multi-agent Economic, Governance and Infrastructure simulations on MAX-COMPUTE. Preserve reproducible inputs, assumptions, lineage and replay.
- Demonstrate cohort progression from specification through assessment and certification. Certification policy must preserve the existing human approval rules for product lifecycle decisions.

## Phase 6 — commerce, governance and stewardship (proposed month 5 onward)

1. Add compute and simulation marketplace metering, quotas and verified settlement.
2. Add multi-council governance approvals, treasury and resource ledgers, and compliance and intellectual-property registries under defined authority.
3. Build isolated, encrypted MAX-PRIVATE archives and legacy storage, followed by MAX-FOUNDATION grants and education access.
4. Expand domain ICVs and services for MAX-CHESS, MAX-MEDIA, MAX-TELECOMMUNICATIONS and MAX-QUANTUM, including media creation, offline-first telecom sync and research modules.

## Repository map

- `services/beemax-model/`: data curation, CPT/SFT/GRPO, evaluation and inference adapters.
- `max-core/`: shared kernel, identity, registries, provenance, replay and event contracts.
- `apps/worker/` and `services/api-gateway/`: authenticated APIs, policy enforcement, integrations and durable orchestration.
- `apps/pages/` and `portal-os/`: Portal presentation and shared intelligence calculations, respectively.
- `icvs/`: domain workflow and ICV policy; reuse existing MAX-CORE primitives.

Consult [production readiness](../audit/PRODUCTION_READINESS_MATRIX.md) for existing audit findings. Deployment, external compute provisioning and production promotion require their own operational verification.
