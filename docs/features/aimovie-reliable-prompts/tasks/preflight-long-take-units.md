---
id: "T14"
title: "Freeze every long-take segment and prompt-only keyframe"
layer: "ports"
deps: ["T11", "T12"]
blocks: ["T15"]
acs: ["AC-02", "AC-03", "AC-04", "AC-08", "AC-09", "AC-10"]
files_hint: ["backend/api/routes_shots.py", "backend/core/logic/long_take_preparation.py", "backend/tests/test_long_take_preflight.py"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Long-take admission tests show that a late keyframe or segment refusal starts zero jobs and successful preflight freezes each unit including a separate keyframe destination."
file: "docs/features/aimovie-reliable-prompts/tasks/preflight-long-take-units.md"
---

# T14 — Freeze every long-take segment and prompt-only keyframe

## Place in the sequence

- **Blocked by** — T11 — Preflight all model-backed angle variants, T12 — Prepare clip generation and retake submissions.
- **Blocks** — T15 — Advance long takes using frozen inputs and attempt claims.
- **Wave 6** — starts after the prerequisite task results are available.
- **Lane** — `backend/api/routes_shots.py` with T10, T11, T12, T15. Close both with one gate if the new job shape requires simultaneous producer and consumer changes.

## Why (user story)

> **As a** Director
> **I want** to generate a clip with the same approved look
> **So that** my motion work follows the film’s visual direction.
>
> — `spec.md §4, US-02, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to use only the approved look from the film I am working on
> **So that** a different film’s visual decisions cannot leak into this one.
>
> — `spec.md §4, US-05, verbatim` · [Full text](../spec.md)

This task snapshots all text and destinations before any long-take provider work starts.

## Inlined context

> Frame and repeat, variation, camera-angle generation when model-backed, clip, retake, and long-take segments and prompt-only keyframes.
>
> — `sad.md §5, backend/api/routes_shots.py, abridged` · [Full text](../sad.md)

> The Director starts or repeats a clip, retake or long take in the clip workspace. The service applies the approved style and preserves motion, subjects and action. It omits the look where the stage permits generation without one. Every needed keyframe and segment is checked before the first dispatch. A preparation error leaves the Director in the clip workspace with a reason and retry guidance. Successful preparation stores the inputs needed for delayed children.
>
> — `sad.md §6, F2, abridged` · [Full text](../sad.md)

> **Chosen** — Shared preparation and admission with a frozen bundle. The preparation step reads the project approval for the request once, validates any explicit look source, keeps literal spans identified by quotation marks, existing tags or known names, resolves style conflicts and checks that the effective instructions for local execution are in English. It prepares all known segment and keyframe prompts before dispatching any work.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Shared preparation, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> Subsequent child dispatches and internal provider retries reuse the frozen bundle, including the admitted workflow revision and driver destination of each child. If an admitted workflow or destination is unavailable, fail safely without switching it.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Pinned destinations and workflows, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> Report path, preparation outcome and failure class without logging raw film material or exposing foreign look data. Apply redaction to existing raw prompt logs on these paths, including long-take keyframes. Reuse existing provider consent and routing.
>
> — `sad.md §8, Privacy and observability, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

> | Field | Type | Constraints and use |
> |---|---|---|
> | `job_id` | String | Existing opaque parent job reference. Direct lookup in the route's existing job map. |
> | `project_id`, `project_created_at`, `legacy_instance_id` | String or null | Frozen generation context. Standalone generation has no film identity or look. A film context is validated before approval lookup. |
> | `shot_id` | String or null | Existing shot reference when the route is shot-bound. |
> | `approval_revision` | Integer or null | Copy of the effective approval revision at request time. Diagnostic reference only. Dispatch uses prepared instructions instead of re-reading the look. |
> | `prepared_units` | Map | Keyed by unit kind and ordinal. Includes primary requests, long-take segments and prompt-only keyframes that will be model jobs. |
> | `unit_kind`, `unit_index` | String, integer | Stable child kind and ordinal within its parent job. Keyframes and segments can have the same ordinal without sharing a key. |
> | `destination` | Object | Pin selected model, driver and resolved execution target per child, including a separate keyframe model where applicable. Keep credentials out of persisted shape and status responses. |
> | `workflow` | Object | Pin an immutable revision or a validated workflow snapshot, including text slots and any admitted rewrite configuration. When a pinned item cannot be used, stop that dispatch through existing job failure handling. |
> | `instruction_slots` | Object | Final model-facing text, including positive, negative and workflow-specific fields where present. Literal film text and protected model tokens are restored before admission. Individual children hold only the inputs they need. Check effective text against the selected request and driver limits after preparation. |
>
> — `data-model.md §Entities, Generation job and prepared unit, abridged` · [Full text](../data-model.md)

## API contract

> `POST /api/shots/long-take`. Body `LongTakeRequest` uses `project_id`, `shot_id`, `look_source_project_id`, `model_id`, `prompt`, `negative_prompt`, `keyframe_paths`, `keyframe_prompts`, `camera_movement`, `extra_params`. Responses include 200 `LongTakeAdmission`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`, 404 `generation.not_found`.
>
> — `contracts/openapi.yaml §paths, generate_long_take_api_shots_long_take_post, abridged` · [Full text](../contracts/openapi.yaml)

> | API-01 | `design` | Decide the replay scope, request equivalence, retention TTL and rollout for the required `Idempotency-Key` on asynchronous admissions. Current clients omit this header. The model only defines process-local child claims and revision-based approval replay. Decide whether F6 should use revision-only idempotency and whether admission keys require an explicit compatibility phase. Resolve behavior for a replay after expiration or process restart before locking the interface. |
> | API-03 | `sequences` | Clarify how the Studio clients transition from FastAPI `detail` responses to `{code,message,details?}`, including validation and target-not-found errors currently absent from the runtime diagrams. The web helper reads `detail`; the CLI wraps a failed HTTP response. Confirm the safe status mapping and cover preparation, scope and approval failures through both consumers before locking the payload. |
>
> — `contracts/api-sync-report.md §Open questions, API-01 / API-03, abridged` · [Full text](../contracts/api-sync-report.md)

## Acceptance criteria

### AC-02 (US-02) — happy path

> **Given** the Director has approved the film look
> **When** the Director generates or regenerates a clip
> **Then** the final prompt includes the approved look and retains the requested shot action.
>
> — `spec.md §5, AC-02, verbatim` · [Full text](../spec.md)

### AC-03 (US-03) — domain invariant

> **Given** the Director asks the agent for a local generation in any language
> **When** the agent requests it and the studio prepares the final prompt
> **Then** the agent supplies the instructions in English and the local model receives English throughout, including all studio additions, with spoken lines, proper names and text intended to appear in the frame in their literal wording. If any instruction is not in English, the studio refuses the request and names the words to translate.
>
> — `spec.md §5, AC-03, verbatim` · [Full text](../spec.md)

### AC-04 (US-04) — error

> **Given** the studio cannot prepare a final prompt that includes the existing approved look or meets the English instruction requirement for a local model
> **When** the Director requests that generation
> **Then** no model job starts, the studio does not switch models automatically, and the Director receives the reason and instructions for trying again through the normal generation action. A retry prepares the final prompt anew using the inputs in effect for that retry.
>
> — `spec.md §5, AC-04, verbatim` · [Full text](../spec.md)

### AC-08 (US-03) — compatibility

> **Given** a new or existing film has no approved look and its current stage already permits generation
> **When** the Director generates or regenerates a frame or clip
> **Then** generation can proceed without an added look. If the model is local, all generation instructions must still be in English.
>
> — `spec.md §5, AC-08, verbatim` · [Full text](../spec.md)

### AC-09 (US-01, US-02) — conflicting visual instructions

> **Given** shot instructions conflict with the film's approved look
> **When** the Director generates or regenerates a frame or clip
> **Then** the final prompt follows the approved look for visual style and preserves the shot's requested subjects and action.
>
> — `spec.md §5, AC-09, verbatim` · [Full text](../spec.md)

### AC-10 (US-05) — queued generation

> **Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
> **When** the queued generation runs
> **Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.
>
> — `spec.md §5, AC-10, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Enumerate segment and prompt-only keyframe inputs in `backend/core/logic/long_take_preparation.py` using the existing validation and segment prompt rules. Prepare every required unit against one resolved film and approval with its own selected driver and validated workflow.
- [ ] In `backend/api/routes_shots.py`, complete preflight before creating provider work and retain the frozen bundle with the process-local job state. Use the frozen plan for initial dispatch. Publish the admission and polling changes in the same gate if introducing the new job shape requires the T15 consumer to be present at the same time.
- [ ] Test a final-unit failure, independent keyframe model and safe diagnostics in `backend/tests/test_long_take_preflight.py`.

## Edge cases

| Case | Behaviour |
|---|---|
| Later unit fails preparation | Return a safe refusal with zero starts for the entire take. |
| Keyframe supplied as an image | Use the existing asset path and preflight the corresponding required model prompts. |

## Definition of Done

- [ ] Long-take admission tests show that a late keyframe or segment refusal starts zero jobs and successful preflight freezes each unit including a separate keyframe destination.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
