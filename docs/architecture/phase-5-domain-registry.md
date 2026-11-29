# Phase 5: Umbrella domain registry

## Scope

This increment adds a metadata-first registry for the 18 initial Umbrella domains. It preserves the existing Portal-OS Worker and D1 boundary; it does not create domain-specific executors or add MAX-LLM, MAX-DNN, MAX-SOLVER, Quantum XR, or new infrastructure providers.

## Data model

Migration `0014_umbrella_domain_registry.sql` creates `umbrella_domains` with stable IDs, unique URL-friendly slugs, name, category, lifecycle status, description, optional `owner_icv`, JSON metadata, and integer Unix timestamps. Status is one of `planned`, `active`, `paused`, or `retired`. The migration seeds Games, Sports, Institute, Research, Education, Media, Finance, Economics, Commerce, Law, Governance, Art, Foundation, Human Performance, Technology, Quantum, Reality, and Frontier as `planned` metadata records. Seeds are idempotent and do not imply that these domains are implemented products.

`owner_icv` remains an opaque nullable reference until the ICV registry is introduced. No user or organization tables are duplicated; identity and authorization remain governed by the existing Portal-OS staff boundary.

## API

All routes are on the private Portal-OS Worker and require staff authentication. Existing Worker authorization means reads are available to staff, while mutations require Governor permission.

- `GET /api/domains?status=planned&category=industry&limit=100` — list/filter; limit is 1–100, default 100.
- `GET /api/domains/{id-or-slug}` — retrieve one record.
- `POST /api/domains` — create a domain; `slug`, `name`, and `category` are required. Optional fields: `status`, `description`, `ownerIcv`, `metadata`.
- `PUT /api/domains/{id-or-slug}` — update supplied fields. At least one field is required. IDs are immutable; records cannot be deleted.

Slugs are lowercase alphanumeric segments separated by single hyphens. Metadata must be a JSON object no larger than 8 KiB. Request bodies are capped at 16 KiB. Duplicate slugs return `409`; invalid inputs return `400`; missing records return `404`.

## Local verification

Run `npm run db:migrate:local`, `npm test`, and `npm run typecheck`. The API is protected by the same staff token mechanism as other private Portal-OS APIs. Do not apply migrations to production until the deployment owner reviews the generated migration and confirms the target D1 database.
