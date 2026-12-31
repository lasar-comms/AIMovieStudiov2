---
id: "T12"
title: "Prepare clip generation and retake submissions"
layer: "ports"
deps: ["T6", "T7"]
blocks: ["T14"]
acs: ["AC-02", "AC-03", "AC-04", "AC-08", "AC-09"]
files_hint: ["backend/api/routes_shots.py", "backend/tests/test_clip_prompt_admission.py"]
owner: "<TBD lead>"
estimate: "6h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Clip and retake route tests capture prepared motion with approved-style precedence and verify refusal, fresh retry and permitted no-look behavior."
file: "docs/features/aimovie-reliable-prompts/tasks/admit-clips-and-retakes.md"
---

# T12 — Prepare clip generation and retake submissions

## Place in the sequence

- **Blocked by** — T6 — Expose ComfyUI video text and enhancement before submission, T7 — Compose and freeze authoritative generation inputs.
- **Blocks** — T14 — Freeze every long-take segment and prompt-only keyframe.
- **Wave 5** — starts after the prerequisite task results are available.
- **Lane** — `backend/api/routes_shots.py` with T10, T11, T14, T15.

## Why (user story)

> **As a** Director
> **I want** to generate a clip with the same approved look
> **So that** my motion work follows the film’s visual direction.
>
> — `spec.md §4, US-02, verbatim` · [Full text](../spec.md)

This task carries the effective look and selected motion into clips and retakes.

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

> `POST /api/shots/video`. Body `ShotVideoGenerateRequest` uses `project_id`, `shot_id`, `look_source_project_id`, `model_id`, `mode`, `prompt`, `negative_prompt`, `prompt_override`, `camera_movement`, `soundscape`, `music`, `extra_params`. Responses include 200 `ShotVideoGeneration`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`, 404 `generation.not_found`.
>
> — `contracts/openapi.yaml §paths, generate_shot_video_api_shots_video_post, abridged` · [Full text](../contracts/openapi.yaml)

> `POST /api/shots/retake`. Path/query inputs include `project_id`, `shot_id`, `start_seconds`, `end_seconds`, `prompt`, `model_id`, `extra_params`, `look_source_project_id`. Responses include 200 `ShotVideoGeneration`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`, 404 `generation.not_found`.
>
> — `contracts/openapi.yaml §paths, generate_retake_api_shots_retake_post, abridged` · [Full text](../contracts/openapi.yaml)

> `GET /api/shots/video/status/{job_id}`. Path/query inputs include `job_id`, `model_id`. Responses include 200 `VideoGeneration`, 400 `generation.invalid_request`.
>
> — `contracts/openapi.yaml §paths, check_video_status_api_shots_video_status__job_id__get, abridged` · [Full text](../contracts/openapi.yaml)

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

## Checklist

- [ ] Wire take, repeat and retake branches in `backend/api/routes_shots.py` to shared preparation with the authoritative film, selected model and effective clip instructions. Preserve consent, continuity and existing result behavior.
- [ ] Exercise motion, camera and negative prompt fields, both local and hosted destinations and safe pre-dispatch refusal in `backend/tests/test_clip_prompt_admission.py`. Apply API-01 and API-03 only as settled upstream.

## Edge cases

| Case | Behaviour |
|---|---|
| Retake prompt conflicts with approved style | Use the approved visual style and preserve subjects and action. |
| Local or look preparation fails | Return the safe reason and retry action before submitting the chosen model. |

## Definition of Done

- [ ] Clip and retake route tests capture prepared motion with approved-style precedence and verify refusal, fresh retry and permitted no-look behavior.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
