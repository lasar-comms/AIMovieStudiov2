---
id: "T13"
title: "Prepare generic image and video submissions"
layer: "ports"
deps: ["T6", "T7"]
blocks: ["T17", "T18"]
acs: ["AC-01", "AC-02", "AC-03", "AC-04", "AC-05", "AC-07", "AC-08"]
files_hint: ["backend/api/routes_generate.py", "backend/api/routes_render.py", "backend/tests/test_generic_prompt_admission.py"]
owner: "<TBD lead>"
estimate: "7h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Generic route tests prove that bound requests use their own film approval, standalone requests omit it, and local instruction refusal starts zero jobs."
file: "docs/features/aimovie-reliable-prompts/tasks/admit-generic-generation.md"
---

# T13 — Prepare generic image and video submissions

## Place in the sequence

- **Blocked by** — T6 — Expose ComfyUI video text and enhancement before submission, T7 — Compose and freeze authoritative generation inputs.
- **Blocks** — T17 — Show actionable generation feedback in the clip workspace, T18 — Forward film context and recovery through CLI generation.
- **Wave 5** — starts after the prerequisite task results are available.
- **Lane** — own lane.

## Why (user story)

> **As a** Director
> **I want** to generate a frame with the approved look applied automatically
> **So that** I can concentrate on the shot.
>
> — `spec.md §4, US-01, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to generate a clip with the same approved look
> **So that** my motion work follows the film’s visual direction.
>
> — `spec.md §4, US-02, verbatim` · [Full text](../spec.md)

This task covers supported frame and clip generation outside the shot-specific handlers.

## Inlined context

> Generic image and video entry points. Use resolved project context for film-bound requests. A standalone request without film ownership has no project look. Apply the local instruction rule wherever these paths generate frames or clips for a local model.
>
> — `sad.md §5, backend/api/routes_generate.py, abridged` · [Full text](../sad.md)

> The Director generates or regenerates a frame from the storyboard. The service loads the current film's effective approval. Where style instructions conflict, the approved look controls the style and the subjects and action stay intact. A permitted generation with no approved look proceeds without one. Successful preparation starts the selected model. Failed preparation leaves the Director in the storyboard with retry guidance.
>
> — `sad.md §6, F1, abridged` · [Full text](../sad.md)

> The Director starts or repeats a clip, retake or long take in the clip workspace. The service applies the approved style and preserves motion, subjects and action. It omits the look where the stage permits generation without one. Every needed keyframe and segment is checked before the first dispatch. A preparation error leaves the Director in the clip workspace with a reason and retry guidance. Successful preparation stores the inputs needed for delayed children.
>
> — `sad.md §6, F2, abridged` · [Full text](../sad.md)

> **Chosen** — Shared preparation and admission with a frozen bundle. The preparation step reads the project approval for the request once, validates any explicit look source, keeps literal spans identified by quotation marks, existing tags or known names, resolves style conflicts and checks that the effective instructions for local execution are in English. It prepares all known segment and keyframe prompts before dispatching any work.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Shared preparation, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> The current backend assumes a trusted single vault operator and has no per-film ACL. The gateway guard is an accidental-bypass guard. Never use it as proof of access. For any foreign source, use a generic rejection without reading its contents or confirming its presence. Use an access-specific explanation only where access is established by an existing trusted boundary. The private approval file is excluded from static serving and normal project responses.
>
> — `sad.md §8, Existing access boundary, abridged` · [Full text](../sad.md)

> Report path, preparation outcome and failure class without logging raw film material or exposing foreign look data. Apply redaction to existing raw prompt logs on these paths, including long-take keyframes. Reuse existing provider consent and routing.
>
> — `sad.md §8, Privacy and observability, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

## API contract

> `POST /api/generate/image`. Path/query inputs include `prompt`, `model_id`, `negative_prompt`, `extra_params`, `project_id`, `look_source_project_id`. Retain the existing array body. Responses include 200 `ImageGeneration`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`.
>
> — `contracts/openapi.yaml §paths, generate_image_api_generate_image_post, abridged` · [Full text](../contracts/openapi.yaml)

> `POST /api/render/video`. Path/query inputs include `prompt`, `model_id`, `negative_prompt`, `project_id`, `look_source_project_id`. Responses include 200 `VideoGeneration`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`.
>
> — `contracts/openapi.yaml §paths, render_video_api_render_video_post, abridged` · [Full text](../contracts/openapi.yaml)

> `GET /api/generate/status/{job_id}`. Path/query inputs include `job_id`, `model_id`. Responses include 200 `ImageGeneration`, 400 `generation.invalid_request`.
>
> — `contracts/openapi.yaml §paths, check_status_api_generate_status__job_id__get, abridged` · [Full text](../contracts/openapi.yaml)

> `GET /api/render/status/{job_id}`. Path/query inputs include `job_id`, `model_id`. Responses include 200 `VideoGeneration`, 400 `generation.invalid_request`.
>
> — `contracts/openapi.yaml §paths, check_render_status_api_render_status__job_id__get, abridged` · [Full text](../contracts/openapi.yaml)

> | API-01 | `design` | Decide the replay scope, request equivalence, retention TTL and rollout for the required `Idempotency-Key` on asynchronous admissions. Current clients omit this header. The model only defines process-local child claims and revision-based approval replay. Decide whether F6 should use revision-only idempotency and whether admission keys require an explicit compatibility phase. Resolve behavior for a replay after expiration or process restart before locking the interface. |
> | API-03 | `sequences` | Clarify how the Studio clients transition from FastAPI `detail` responses to `{code,message,details?}`, including validation and target-not-found errors currently absent from the runtime diagrams. The web helper reads `detail`; the CLI wraps a failed HTTP response. Confirm the safe status mapping and cover preparation, scope and approval failures through both consumers before locking the payload. |
>
> — `contracts/api-sync-report.md §Open questions, API-01 / API-03, abridged` · [Full text](../contracts/api-sync-report.md)

## Acceptance criteria

### AC-01 (US-01) — happy path

> **Given** the Director has approved the film look
> **When** the Director generates or regenerates a frame
> **Then** the final prompt includes the approved look without the Director repeating it.
>
> — `spec.md §5, AC-01, verbatim` · [Full text](../spec.md)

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

### AC-05 (US-05) — authorization

> **Given** a generation request explicitly references an approved look from a different film that the Director cannot access
> **When** the studio prepares the generation
> **Then** the studio rejects the request before a model job starts and does not disclose the other film’s look.
>
> — `spec.md §5, AC-05, verbatim` · [Full text](../spec.md)

### AC-07 (US-05) — domain invariant

> **Given** the Director can access two films with distinct approved looks
> **When** a generation request explicitly references the other film's approved look as a source
> **Then** the studio rejects the request before a model job starts and explains that generation can only use the current film's approved look. A mention in ordinary shot text alone does not count as a source reference.
>
> — `spec.md §5, AC-07, verbatim` · [Full text](../spec.md)

### AC-08 (US-03) — compatibility

> **Given** a new or existing film has no approved look and its current stage already permits generation
> **When** the Director generates or regenerates a frame or clip
> **Then** generation can proceed without an added look. If the model is local, all generation instructions must still be in English.
>
> — `spec.md §5, AC-08, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Use shared admission in `backend/api/routes_generate.py` and `backend/api/routes_render.py`. Resolve trusted film ownership for bound requests and retain existing standalone inputs and successful outputs.
- [ ] In `backend/tests/test_generic_prompt_admission.py`, cover both image and render operations, local/hosted behavior, optional request body or query compatibility and safe foreign-source refusal. Apply API-01 and API-03 only as settled upstream.

## Edge cases

| Case | Behaviour |
|---|---|
| Standalone with no film ownership | Prepare local instructions with no project look. |
| Explicit foreign source | Reject before reading the referenced look or dispatching. |

## Definition of Done

- [ ] Generic route tests prove that bound requests use their own film approval, standalone requests omit it, and local instruction refusal starts zero jobs.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
