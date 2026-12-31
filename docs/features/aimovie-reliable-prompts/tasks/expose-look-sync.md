---
id: "T8"
title: "Expose project-scoped approval synchronisation"
layer: "ports"
deps: ["T2"]
blocks: ["T9"]
acs: ["AC-04", "AC-06", "AC-08", "AC-10"]
files_hint: ["backend/api/routes_projects.py", "backend/tests/test_approved_look_api.py"]
owner: "<TBD lead>"
estimate: "5h"
context_budget: "M"
status: "todo"
step: ""
dod: "Approval endpoint contract tests cover a newer write, an exact repeat, invalid identity, a stale or conflicting revision and an unavailable write while the prior approval remains effective."
file: "docs/features/aimovie-reliable-prompts/tasks/expose-look-sync.md"
---

# T8 — Expose project-scoped approval synchronisation

## Place in the sequence

- **Blocked by** — T2 — Persist private film look revisions.
- **Blocks** — T9 — Synchronise guided approval through the gateway.
- **Wave 2** — starts after the prerequisite task results are available.
- **Lane** — `backend/api/routes_projects.py` with T2.

## Why (user story)

> **As a** Director
> **I want** to use only the approved look from the film I am working on
> **So that** a different film’s visual decisions cannot leak into this one.
>
> — `spec.md §4, US-05, verbatim` · [Full text](../spec.md)

This task connects the Director’s approval to the film’s effective generation look.

## Inlined context

> **Chosen** — Project metadata with an approval handoff. The backend has one lookup for both UI and CLI generation in existing topologies. The journal records the Director's approval and the studio record carries the effective approval for generation.
>
> — `adr/0001-store-approved-look-in-project-metadata.md §Decision outcome, Private project metadata, abridged` · [Full text](../adr/0001-store-approved-look-in-project-metadata.md)

> **Confirmed scope of AC-01, AC-02, AC-04 and AC-10.** A look becomes effective for generation when the studio confirms synchronisation. While a revision is pending, use the last successfully synced look when present. Otherwise apply the normal no-look rule in AC-08, subject to the existing stage guard. A legacy combined description must yield an unambiguous record of already approved visual text or go back to the Director for confirmation.
>
> — `sad.md §1, Effective approval, abridged` · [Full text](../sad.md)

> The guided client uses exact approved visual text when it is unambiguous, or asks the Director to confirm the text. It records a pending revision and sends it through the gateway. A valid newer revision becomes effective after the private record is committed. Repeating the same revision and text confirms the existing record. A mismatched project, stale or conflicting revision, or failed write leaves the prior effective approval in place. If no effective approval exists, generation follows the stage's normal no-look rule.
>
> — `sad.md §6, F6, abridged` · [Full text](../sad.md)

> Key sync to project identity and approval revision. Return partial failure and retry idempotently. Cover concurrent approval and generation.
>
> — `sad.md §11, Journal/server drift, abridged` · [Full text](../sad.md)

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

> `PUT /api/projects/{project_id}/approved-look`. Body `LookApprovalSync` uses `approval_revision (0 through 9007199254740991)`, `look_text (non-empty)`, `project_created_at and legacy_instance_id (exactly one non-null`, `non-empty)`. Path/query inputs include `project_id`. Success returns only `approval_revision`. Responses include 200 `LookApprovalAcknowledgement`, 404 `Error`, 409 `Error`, 422 `Error`, 503 `Error`.
>
> — `contracts/openapi.yaml §paths, sync_approved_look_api_projects__project_id__approved_look_put, abridged` · [Full text](../contracts/openapi.yaml)

> | API-01 | `design` | Decide the replay scope, request equivalence, retention TTL and rollout for the required `Idempotency-Key` on asynchronous admissions. Current clients omit this header. The model only defines process-local child claims and revision-based approval replay. Decide whether F6 should use revision-only idempotency and whether admission keys require an explicit compatibility phase. Resolve behavior for a replay after expiration or process restart before locking the interface. |
> | API-02 | `sequences` | Add the first verified binding exchange for an undated project. Existing journal confirmation and the server-issued instance ID are modeled, but F6 begins once the film is resolved and omits how the CLI securely receives the ID. Define how a pending same-revision sync is re-entered through existing commands and how the CLI reports and exits when it saved approval locally but the Studio has not confirmed it. |
> | API-03 | `sequences` | Clarify how the Studio clients transition from FastAPI `detail` responses to `{code,message,details?}`, including validation and target-not-found errors currently absent from the runtime diagrams. The web helper reads `detail`; the CLI wraps a failed HTTP response. Confirm the safe status mapping and cover preparation, scope and approval failures through both consumers before locking the payload. |
>
> — `contracts/api-sync-report.md §Open questions, API-01 / API-02 / API-03, abridged` · [Full text](../contracts/api-sync-report.md)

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

- [ ] Project the resolved private record revision through the approval PUT in `backend/api/routes_projects.py`. Return the effective revision on success and keep text out of acknowledgements and failures.
- [ ] Test the settled request and response contract in `backend/tests/test_approved_look_api.py`. Apply the upstream decisions for API-01 through API-03 to the affected wire behavior.

## Edge cases

| Case | Behaviour |
|---|---|
| Identity mismatch or conflict | Keep the effective record and return safe reconciliation feedback. |
| Acknowledgement lost | An exact repeat of the revision and text acknowledges the committed approval. |

## Definition of Done

- [ ] Approval endpoint contract tests cover a newer write, an exact repeat, invalid identity, a stale or conflicting revision and an unavailable write while the prior approval remains effective.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
