---
id: "T2"
title: "Persist private film look revisions"
layer: "infra"
deps: []
blocks: ["T7", "T8"]
acs: ["AC-04", "AC-06", "AC-08", "AC-10"]
files_hint: ["backend/api/routes_projects.py", "backend/app.py", "backend/api/routes_assets.py", "backend/core/logic/approved_look.py", "backend/tests/test_approved_look.py"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Vault tests prove atomic revision updates, legacy instance stability, project recreation isolation and exclusion from assets, enumeration and project responses."
file: "docs/features/aimovie-reliable-prompts/tasks/persist-private-look.md"
---

# T2 — Persist private film look revisions

## Place in the sequence

- **Blocked by** — None.
- **Blocks** — T7 — Compose and freeze authoritative generation inputs, T8 — Expose project-scoped approval synchronisation.
- **Wave 1** — starts independently.
- **Lane** — `backend/api/routes_projects.py` with T8.

## Why (user story)

> **As a** Director
> **I want** to use only the approved look from the film I am working on
> **So that** a different film’s visual decisions cannot leak into this one.
>
> — `spec.md §4, US-05, verbatim` · [Full text](../spec.md)

This task gives generation a film-scoped lookup of the last committed visual approval.

## Inlined context

> **Chosen** — Project metadata with an approval handoff. The backend has one lookup for both UI and CLI generation in existing topologies. The journal records the Director's approval and the studio record carries the effective approval for generation.
>
> — `adr/0001-store-approved-look-in-project-metadata.md §Decision outcome, Private project metadata, abridged` · [Full text](../adr/0001-store-approved-look-in-project-metadata.md)

> **Confirmed scope of AC-01, AC-02, AC-04 and AC-10.** A look becomes effective for generation when the studio confirms synchronisation. While a revision is pending, use the last successfully synced look when present. Otherwise apply the normal no-look rule in AC-08, subject to the existing stage guard. A legacy combined description must yield an unambiguous record of already approved visual text or go back to the Director for confirmation.
>
> — `sad.md §1, Effective approval, abridged` · [Full text](../sad.md)

> Key sync to project identity and approval revision. Return partial failure and retry idempotently. Cover concurrent approval and generation.
>
> — `sad.md §11, Journal/server drift, abridged` · [Full text](../sad.md)

> The guided client uses exact approved visual text when it is unambiguous, or asks the Director to confirm the text. It records a pending revision and sends it through the gateway. A valid newer revision becomes effective after the private record is committed. Repeating the same revision and text confirms the existing record. A mismatched project, stale or conflicting revision, or failed write leaves the prior effective approval in place. If no effective approval exists, generation follows the stage's normal no-look rule.
>
> — `sad.md §6, F6, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

> | Field | Type | Constraints and use |
> |---|---|---|
> | `project_id` | String | Must match the server-resolved project directory. |
> | `project_created_at` | String or null | Match persisted `project.json.created_at` when present. Null is limited to projects without a persisted creation timestamp. |
> | `legacy_instance_id` | String or null | Server-issued opaque ID, stored once for the lifetime of an undated project directory. Null for dated projects. |
> | `approval_revision` | Integer | Non-negative safe integer. Version of the journal approval event within this project identity. |
> | `look_text` | String | Non-empty, exact Director-approved visual text. Internal film material. |
>
> The private record may be absent, or present with no effective approval. For an undated project, initialise the stable instance ID lazily during the first valid binding or generation admission, under project lifecycle coordination. Bind a legacy journal to that server identity after the Director confirms the association through the existing identity workflow. Once bound, sync must present the same identity. A prior undated project journal linked only by a reused slug cannot automatically bind to a different live instance. Invalid, unreadable or mismatched data is a preparation failure, not a missing look. An approval request checks identity and revision under the project coordination boundary. For a higher revision, atomically replace the file through a temporary file in the same private directory. The same revision and text is an idempotent success. A lower revision or different text at the same revision cannot replace it. Generation reads one complete committed record. A failed sync leaves the previous committed record effective.
>
> — `data-model.md §Entities, Project and effective look, abridged` · [Full text](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-04 (US-04) — error

> **Given** the studio cannot prepare a final prompt that includes the existing approved look or meets the English instruction requirement for a local model
> **When** the Director requests that generation
> **Then** no model job starts, the studio does not switch models automatically, and the Director receives the reason and instructions for trying again through the normal generation action. A retry prepares the final prompt anew using the inputs in effect for that retry.
>
> — `spec.md §5, AC-04, verbatim` · [Full text](../spec.md)

### AC-06 (US-05) — cross-context

> **Given** two films have different approved looks
> **When** the Director switches between those films and generates in each
> **Then** each final prompt uses its own film’s approved look.
>
> — `spec.md §5, AC-06, verbatim` · [Full text](../spec.md)

### AC-08 (US-03) — compatibility

> **Given** a new or existing film has no approved look and its current stage already permits generation
> **When** the Director generates or regenerates a frame or clip
> **Then** generation can proceed without an added look or manual conversion. If the model is local, all generation instructions are still in English.
>
> — `spec.md §5, AC-08, verbatim` · [Full text](../spec.md)

### AC-10 (US-05) — queued generation

> **Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
> **When** the queued generation runs
> **Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.
>
> — `spec.md §5, AC-10, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Implement optional private look lookup and atomic replacement in `backend/core/logic/approved_look.py`. Validate live directory ID, persisted creation timestamp or stable legacy instance ID, and safe integer revision under per-project lifecycle coordination shared with deletion in `backend/api/routes_projects.py`.
- [ ] Exclude the private namespace and resolved-path aliases from static serving and generic asset enumeration in `backend/app.py` and `backend/api/routes_assets.py`. Keep project response serialization free of look state.
- [ ] Use synthetic film directories and failure injection in `backend/tests/test_approved_look.py` to exercise exact repeats, conflicts and rollback of failed writes.

## Edge cases

| Case | Behaviour |
|---|---|
| Unreadable or mismatched record | Return preparation failure instead of treating it as absent. |
| Deleted and recreated ID | Reject the stale identity and keep the new directory free of the old look. |
| Absent approval | Return no effective look. |

## Definition of Done

- [ ] Vault tests prove atomic revision updates, legacy instance stability, project recreation isolation and exclusion from assets, enumeration and project responses.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
