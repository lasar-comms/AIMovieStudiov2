---
status: Draft
owner: "Backend Lead"
reviewers: []
updated_at: "2026-12-31"
feature_size: "S"
---

# Data model — aimovie-reliable-prompts

Sources are the [specification](./spec.md), [SAD §5–6](./sad.md), [ADR 0001](./adr/0001-store-approved-look-in-project-metadata.md) and [ADR 0002](./adr/0002-prepare-and-freeze-prompts-before-dispatch.md). The current store uses JSON files and process-local job state. The diagrams express ownership and references across these stores.

## ER diagram

```mermaid
erDiagram
    PROJECT ||--o| PRIVATE_LOOK_STATE : owns
    PRIVATE_LOOK_STATE ||--o| EFFECTIVE_LOOK : contains
    PROJECT o|--o{ FILM_JOURNAL : may_match
    FILM_JOURNAL ||--o| LOOK_APPROVAL_SYNC : tracks
    PROJECT o|--o{ GENERATION_JOB : scopes
    GENERATION_JOB ||--o{ PREPARED_UNIT : freezes
    PREPARED_UNIT ||--o{ DISPATCH_ATTEMPT : tracks

    PROJECT {
        string project_id PK
        string created_at
    }
    PRIVATE_LOOK_STATE {
        string project_id PK
        string project_created_at
        string legacy_instance_id
    }
    EFFECTIVE_LOOK {
        integer approval_revision
        string look_text
    }
    FILM_JOURNAL {
        string key PK
        string projectId
        string createdAt
        integer revision
    }
    LOOK_APPROVAL_SYNC {
        integer approvalRevision
        string lookText
        string syncStatus
        string legacyInstanceId
    }
    GENERATION_JOB {
        string job_id PK
        string project_id
        string project_created_at
        string legacy_instance_id
        integer approval_revision
    }
    PREPARED_UNIT {
        string unit_kind
        integer unit_index
        object destination
        object workflow
        object instruction_slots
    }
    DISPATCH_ATTEMPT {
        integer attempt_number
        string state
        string provider_job_id
    }
```

## Entities

### Project and effective look

**Aggregate root** — Existing project. Its server-resolved directory ID and persisted creation timestamp identify the film. A verified legacy link applies only when the project lacks a stored creation timestamp and the guided journal resolves exactly one match. Never use a synthesized display timestamp or project name as identity.

**Lookup** — Resolve a live project directory first. Store the project private look state, including at most one current effective approval, in a dedicated private subtree of that directory inside the existing persistent volume. The path is derived server-side from the resolved project and a fixed service filename. Reserve the private namespace and exclude it from static serving, including resolved-path aliases, normal project responses and generic media enumeration. Project deletion removes the private subtree with the project. Use the same per-project lifecycle coordination for revalidation, approval writes and deletion. Approval writes cannot create a missing project directory or attach a prior film's record to a recreated ID.

| Field | Type | Constraints and use |
|---|---|---|
| `project_id` | String | Must match the server-resolved project directory. |
| `project_created_at` | String or null | Match persisted `project.json.created_at` when present. Null is limited to projects without a persisted creation timestamp. |
| `legacy_instance_id` | String or null | Server-issued opaque ID, stored once for the lifetime of an undated project directory. Null for dated projects. |
| `approval_revision` | Integer | Non-negative safe integer. Version of the journal approval event within this project identity. |
| `look_text` | String | Non-empty, exact Director-approved visual text. Internal film material. |

The private record may be absent, or present with no effective approval. For an undated project, initialise the stable instance ID lazily during the first valid binding or generation admission, under project lifecycle coordination. Bind a legacy journal to that server identity after the Director confirms the association through the existing identity workflow. Once bound, sync must present the same identity. A prior undated project journal linked only by a reused slug cannot automatically bind to a different live instance. Invalid, unreadable or mismatched data is a preparation failure, not a missing look. An approval request checks identity and revision under the project coordination boundary. For a higher revision, atomically replace the file through a temporary file in the same private directory. The same revision and text is an idempotent success. A lower revision or different text at the same revision cannot replace it. Generation reads one complete committed record. A failed sync leaves the previous committed record effective.

### Film journal and look approval sync

**Aggregate root** — Existing guided journal. It owns approval evidence and pending synchronisation state. Existing journal identity fields are `key`, `projectId`, `createdAt` and optional `identityLink.projectId`. Existing journal writes use revision checks, locking and atomic replacement. At most one journal may be the resolved approval source for a film. A duplicate match requires reconciliation by the existing identity flow.

| Field | Type | Constraints and use |
|---|---|---|
| `flow.idea.lookApproval` | Optional object | Missing in old journals until exact visual text is identified or approved by the Director. Existing idea description, approval words and history remain available. |
| `approvalRevision` | Integer | Capture the journal revision assigned to the approval event. A retry or status update keeps this value even as the enclosing journal revision advances. |
| `lookText` | String | Exact approved visual text. The existing approval event links the Director's evidence to this value. |
| `syncStatus` | String | `pending` after a local approval and `confirmed` after the server confirms this exact revision. A rejection, timeout or no acknowledgement leaves it pending. |
| `legacyInstanceId` | String or absent | Server-issued identity for an undated project. Legacy bindings participate in the existing identity reconciliation before synchronisation. |

Persist the approval as pending before calling the server. A sync acknowledgement is applied under the journal lock only if it matches the current approval revision. A late acknowledgement cannot confirm a newer approval. A lost acknowledgement is recovered by repeating the same revision and text. A delayed request for an older revision cannot replace a newer effective record. If a legacy combined description has no unambiguous approved visual text, use the existing confirmation flow.

### Generation job and prepared unit

**Aggregate root** — Existing process-local generation job where the route defers dispatch. Immediate routes use the same preparation contract in request scope. The prepared input is populated only after all required units pass preflight. Generation results keep the existing shot and take storage.

| Generation job field | Type | Constraints and use |
|---|---|---|
| `job_id` | String | Existing opaque parent job reference. Direct lookup in the route's existing job map. |
| `project_id`, `project_created_at`, `legacy_instance_id` | String or null | Frozen generation context. Standalone generation has no film identity or look. A film context is validated before approval lookup. |
| `shot_id` | String or null | Existing shot reference when the route is shot-bound. |
| `approval_revision` | Integer or null | Copy of the effective approval revision at request time. Diagnostic reference only. Dispatch uses prepared instructions instead of re-reading the look. |
| `prepared_units` | Map | Keyed by unit kind and ordinal. Includes primary requests, long-take segments and prompt-only keyframes that will be model jobs. |

| Prepared unit field | Type | Constraints and use |
|---|---|---|
| `unit_kind`, `unit_index` | String, integer | Stable child kind and ordinal within its parent job. Keyframes and segments can have the same ordinal without sharing a key. |
| `destination` | Object | Pin selected model, driver and resolved execution target per child, including a separate keyframe model where applicable. Keep credentials out of persisted shape and status responses. |
| `workflow` | Object | Pin an immutable revision or a validated workflow snapshot, including text slots and any admitted rewrite configuration. When a pinned item cannot be used, stop that dispatch through existing job failure handling. |
| `instruction_slots` | Object | Final model-facing text, including positive, negative and workflow-specific fields where present. Literal film text and protected model tokens are restored before admission. Individual children hold only the inputs they need. Check effective text against the selected request and driver limits after preparation. |

Preparation can use transient language analysis, protected spans and local adapter state. The job retains effective model text and references needed for dispatch. Generated assets and seeds can bind later through existing job progression. Delayed dispatch and internal retries reuse the frozen bundle. A deliberate regeneration creates a new request. Process-local entries follow existing terminal retention and restart behavior. The feature introduces no durable queue or replay store.

### Dispatch attempt

**Aggregate root** — Generation job. Its claim key is the tuple `(job_id, unit_kind, unit_index, attempt_number)`. Existing polling and retry paths share a single per-parent coordination boundary so inspecting state and claiming the next attempt is atomic within the owning process.

| Field | Type | Constraints and use |
|---|---|---|
| `attempt_number` | Integer | Zero for initial dispatch. One for an existing eligible segment retry. |
| `state` | String | Internal claim progression: `claimed`, `submitted` or `terminal`. A repeated poll returns recorded progress instead of resubmitting. |
| `provider_job_id` | String or null | Store immediately when the provider returns a reference. Delayed progress reads reuse it. |
| `failure_class` | String or null | Safe reason category for terminal failures, with prompt text excluded. |

If an outbound dispatch loses its result and provider acceptance is unknown, retain the ambiguous attempt and use provider reconciliation where available. Do not claim another attempt on that uncertainty alone. A verified eligible provider failure uses the existing single segment retry. Terminal status and recoverable partial takes remain tied to the original job and film. Before saving a late result, revalidate any film identity used for the write so it cannot land under a reused project ID.

## Indexes

| Lookup | Key | Query it serves |
|---|---|---|
| Private approval file | Resolved project directory and private filename | F1–F3 and F5 read one film's current approval. F6 compares and replaces that approval directly. |
| Existing journal resolution | `key` and existing project identity matcher | F6 resolves the journal and rereads it under its current revision discipline. |
| Existing job map | `job_id` | F2 and F5 retrieve admitted work and terminal status. |
| Child and claim map inside the parent | `(unit_kind, unit_index)` plus `attempt_number` | F5 retrieves prepared inputs and detects an existing dispatch claim without scanning other jobs. |

These lookups use existing file and map conventions. They require no database indexes.

## Compatibility and rollback

The private record and journal subrecord are optional additions. There is no bulk rewrite, seed, live migration or staged SQL. Read existing journals with the current reader. Create the new records through the guided approval flow. Preserve unknown journal data on writes and leave the private namespace excluded from static serving across supported rollback versions. Before rolling back to a version that exposes that namespace, stop serving the vault and move private records into non-served storage as part of rollback. Restore the records while serving is stopped when returning to a compatible build. In-flight jobs retain the existing process-local lifetime.

## Test fixtures

Use synthetic film directories and journals, existing project identity fixtures and mocked drivers during implementation. Cover absent approval, verified legacy link, duplicate journal, stale or conflicting sync, lost acknowledgement, deleted and recreated project ID, private static access, mixed-language literal text, separate keyframe model, and concurrent polls for the same child attempt. No migration seeds are needed.
