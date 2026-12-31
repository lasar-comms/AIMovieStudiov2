---
id: "T10"
title: "Prepare frame, regeneration and variation submissions"
layer: "ports"
deps: ["T5", "T7"]
blocks: ["T11"]
acs: ["AC-01", "AC-03", "AC-04", "AC-05", "AC-06", "AC-07", "AC-08", "AC-09"]
files_hint: ["backend/api/routes_shots.py", "backend/tests/test_frame_prompt_admission.py"]
owner: "<TBD lead>"
estimate: "6h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Frame and variation route tests capture model-bound text for new and repeated requests and assert zero driver calls for preparation refusal or foreign source."
file: "docs/features/aimovie-reliable-prompts/tasks/admit-frames-and-variations.md"
---

# T10 — Prepare frame, regeneration and variation submissions

## Place in the sequence

- **Blocked by** — T5 — Expose ComfyUI image and angle text slots, T7 — Compose and freeze authoritative generation inputs.
- **Blocks** — T11 — Preflight all model-backed angle variants.
- **Wave 4** — starts after the prerequisite task results are available.
- **Lane** — `backend/api/routes_shots.py` with T11, T12, T14, T15.

## Why (user story)

> **As a** Director
> **I want** to generate a frame with the approved look applied automatically
> **So that** I can concentrate on the shot.
>
> — `spec.md §4, US-01, verbatim` · [Full text](../spec.md)

This task applies the approved look to storyboard frame and variation operations.

## Inlined context

> Frame and repeat, variation, camera-angle generation when model-backed, clip, retake, and long-take segments and prompt-only keyframes.
>
> — `sad.md §5, backend/api/routes_shots.py, abridged` · [Full text](../sad.md)

> The Director generates or regenerates a frame from the storyboard. The service loads the current film's effective approval. Where style instructions conflict, the approved look controls the style and the subjects and action stay intact. A permitted generation with no approved look proceeds without one. Successful preparation starts the selected model. Failed preparation leaves the Director in the storyboard with retry guidance.
>
> — `sad.md §6, F1, abridged` · [Full text](../sad.md)

> **Chosen** — Shared preparation and admission with a frozen bundle. The preparation step reads the project approval for the request once, validates any explicit look source, keeps literal spans identified by quotation marks, existing tags or known names, resolves style conflicts and checks that the effective instructions for local execution are in English. It prepares all known segment and keyframe prompts before dispatching any work.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Shared preparation, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> Report path, preparation outcome and failure class without logging raw film material or exposing foreign look data. Apply redaction to existing raw prompt logs on these paths, including long-take keyframes. Reuse existing provider consent and routing.
>
> — `sad.md §8, Privacy and observability, abridged` · [Full text](../sad.md)

> Trace effective positive and negative workflow values at actual submission. Include all enumerated routes and provider variants in release evidence.
>
> — `sad.md §11, Prompt additions after validation, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

## API contract

> `POST /api/shots/frame`. Body `ShotFrameGenerateRequest` uses `project_id`, `shot_id`, `look_source_project_id`, `model_id`, `prompt`, `negative_prompt`, `prompt_override`, `composition_preset`, `extra_params`. Responses include 200 `ImageGeneration`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`, 404 `generation.not_found`.
>
> — `contracts/openapi.yaml §paths, generate_shot_frame_api_shots_frame_post, abridged` · [Full text](../contracts/openapi.yaml)

> `POST /api/shots/variation`. Body `ShotVariationRequest` uses `project_id`, `source_shot_id`, `look_source_project_id`, `model_id`, `prompt`, `negative_prompt`, `extra_params`. Responses include 200 `VariationGeneration`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`, 404 `generation.not_found`.
>
> — `contracts/openapi.yaml §paths, generate_shot_variation_api_shots_variation_post, abridged` · [Full text](../contracts/openapi.yaml)

> `GET /api/shots/status/{job_id}`. Path/query inputs include `job_id`, `model_id`. Responses include 200 `ImageGeneration`, 400 `generation.invalid_request`.
>
> — `contracts/openapi.yaml §paths, check_generation_status_api_shots_status__job_id__get, abridged` · [Full text](../contracts/openapi.yaml)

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

### AC-06 (US-05) — cross-context

> **Given** two films have different approved looks
> **When** the Director switches between those films and generates in each
> **Then** each final prompt uses its own film’s approved look.
>
> — `spec.md §5, AC-06, verbatim` · [Full text](../spec.md)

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

### AC-09 (US-01, US-02) — conflicting visual instructions

> **Given** shot instructions conflict with the film's approved look
> **When** the Director generates or regenerates a frame or clip
> **Then** the final prompt follows the approved look for visual style and preserves the shot's requested subjects and action.
>
> — `spec.md §5, AC-09, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Wire frame and variation handlers in `backend/api/routes_shots.py` to shared preparation once the stage, trusted shot ownership and selected driver are known. Keep the current request and response shapes subject to API-01 and API-03.
- [ ] Exercise local and hosted model handoff, a current-film and foreign source, visual conflicts, no-look compatibility and fresh retry in `backend/tests/test_frame_prompt_admission.py`.

## Edge cases

| Case | Behaviour |
|---|---|
| Client film conflicts with shot ownership | Return the settled safe refusal before driver submission. |
| Stage permits work with no look | Dispatch the prepared request without an added look. |
| Preparation fails | Return the reason and normal retry guidance with zero model starts. |

## Definition of Done

- [ ] Frame and variation route tests capture model-bound text for new and repeated requests and assert zero driver calls for preparation refusal or foreign source.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
