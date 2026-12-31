---
id: "T17"
title: "Show actionable generation feedback in the clip workspace"
layer: "ui"
deps: ["T13", "T15", "T16"]
blocks: ["T19"]
acs: ["AC-02", "AC-04", "AC-05", "AC-06", "AC-07", "AC-10"]
files_hint: ["frontend/src/components/camera/CameraDirector.tsx", "frontend/src/components/shots/RetakePanel.tsx"]
owner: "<TBD lead>"
estimate: "6h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "The SCR-03 browser scenarios cover preparation refusal, retry with current inputs, film switching, and a playable partial take with its terminal reason and segment count."
file: "docs/features/aimovie-reliable-prompts/tasks/show-clip-preparation-feedback.md"
---

# T17 — Show actionable generation feedback in the clip workspace

## Place in the sequence

- **Blocked by** — T13 — Prepare generic image and video submissions, T15 — Advance long takes using frozen inputs and attempt claims, T16 — Show actionable generation feedback in the storyboard.
- **Blocks** — T19 — Verify release coverage at model and client boundaries.
- **Wave 8** — starts after the prerequisite task results are available.
- **Lane** — own lane.

## Why (user story)

> **As a** Director
> **I want** to generate a clip with the same approved look
> **So that** my motion work follows the film’s visual direction.
>
> — `spec.md §4, US-02, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to see why a generation cannot start
> **So that** I know what to correct before trying again.
>
> — `spec.md §4, US-04, verbatim` · [Full text](../spec.md)

This task gives the Director SCR-03 failure, progress and partial-result feedback.

## Inlined context

> The Director starts or repeats a clip, retake or long take in the clip workspace. The service applies the approved style and preserves motion, subjects and action. It omits the look where the stage permits generation without one. Every needed keyframe and segment is checked before the first dispatch. A preparation error leaves the Director in the clip workspace with a reason and retry guidance. Successful preparation stores the inputs needed for delayed children.
>
> — `sad.md §6, F2, abridged` · [Full text](../sad.md)

> A missing required look component or unverifiable English instructions stops the request before model startup. The originating workspace shows the reason and normal retry instructions. The Director may correct inputs and start again. Each attempt rebuilds the prompt using current inputs and the selected model, then either proceeds or reports the remaining problem in the same workspace.
>
> — `sad.md §6, F4, abridged` · [Full text](../sad.md)

> For an admitted request, changing the approved look or switching films leaves the original job binding intact. A repeated status check returns the recorded state or advances one eligible child. An eligible segment failure is retried once with the same prepared instructions. After retry exhaustion or loss of the pinned destination, the job reports terminal failure and retains any recoverable partial clip. A separate generation reads the selected film's current approval independently.
>
> — `sad.md §6, F5, abridged` · [Full text](../sad.md)

> | default | Open Camera in the current film's inspector for takes and long takes, or the selected shot's retake panel for retakes. Show the shot or existing freestyle context, motion description, model and applicable take controls. | CameraDirector, RetakePanel, ModelSelector | C1 · UX US-02, F2 |
> | loading | During submission use the originating action's busy state. After admission show the existing clip or segment progress for the original job, including while an eligible long-take segment retries. | CameraDirector, RetakePanel | C2 · AC-02–03, AC-08–10, F2–F3, F5 and async transitions |
> | success | Show the completed preview and existing take entry in the owning film and shot. | CameraDirector, RetakePanel | C3 · AC-02, AC-06, AC-08–10, F2, F5 |
> | validation | Existing required clip inputs or model selection are invalid (`generation.invalid_request`, HTTP 400/422). Explain which selection or input needs attention and let the Director use the same action again. | CameraDirector, RetakePanel, ModelSelector | C4 · HTTP InvalidGenerationRequest / InvalidGenerationInput, API-03 |
> | error · preparation | Required look or local instructions cannot be verified, or a needed keyframe or segment fails preflight (HTTP 422). Give the safe reason near the initiating action, retain the form and model, and name the normal retry action. A repeated refusal shows the current reason. | CameraDirector, RetakePanel | C4 · AC-03–04, F2–F4, HTTP InvalidGenerationInput |
> | error · foreign look source | Explicit foreign source is rejected before dispatch (HTTP 403). Show the generic rejection when access is unverified and the current-film rule when access is trusted. | CameraDirector, RetakePanel | C4 · AC-05, AC-07, F5, HTTP ForeignLookSource |
> | error · unavailable target or admitted job | Show safe feedback for an unresolved film object or missing job (HTTP 404 where declared), a status check failure (HTTP 400 where declared), or a terminal clip failure. For an exhausted long-take retry or unavailable destination, stop progression and show the terminal result from the original job. | CameraDirector, RetakePanel | C4 · F5, HTTP GenerationTargetNotFound / InvalidGenerationRequest, clip and long-take status responses |
> | error · partial long take | The original job reports `partial_failure` with a recovered clip. Show the terminal warning and segment count beside the playable partial result in its owning film. | CameraDirector | C5 · AC-10, F5, HTTP 200 long-take status, `generation.job_terminated.v1` |
>
> — `screens.md §Screens, SCR-03 · default, loading, success, validation, error · preparation, error · foreign look source, error · unavailable target or admitted job, error · partial long take, abridged` · [Full text](../screens.md)

> | default | Open or switch films by selecting the film's link. The destination opens that film's workspace. A subsequent generation uses that film's effective approval. | ProjectsPage | P1 · UX US-05 I1–I2, AC-06, F5 |
>
> — `screens.md §Screens, SCR-01 · default, abridged` · [Full text](../screens.md)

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

> `POST /api/shots/long-take`. Body `LongTakeRequest` uses `project_id`, `shot_id`, `look_source_project_id`, `model_id`, `prompt`, `negative_prompt`, `keyframe_paths`, `keyframe_prompts`, `camera_movement`, `extra_params`. Responses include 200 `LongTakeAdmission`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`, 404 `generation.not_found`.
>
> — `contracts/openapi.yaml §paths, generate_long_take_api_shots_long_take_post, abridged` · [Full text](../contracts/openapi.yaml)

> `GET /api/shots/long-take/status/{job_id}`. Path/query inputs include `job_id`. Success reports original job `status` and `progress`; a recovered partial can include `video_url`, `take_id` and `shot_id`. Responses include 200 `LongTakeStatus`, 404 `generation.not_found`.
>
> — `contracts/openapi.yaml §paths, check_long_take_status_api_shots_long_take_status__job_id__get, abridged` · [Full text](../contracts/openapi.yaml)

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

### AC-10 (US-05) — queued generation

> **Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
> **When** the queued generation runs
> **Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.
>
> — `spec.md §5, AC-10, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] In `frontend/src/components/camera/CameraDirector.tsx` and `frontend/src/components/shots/RetakePanel.tsx`, use the settled shared error reader and keep busy, validation and retry states beside the existing take, retake and long-take controls.
- [ ] Reuse CameraDirector, RetakePanel, ModelSelector, existing player and Takes, progress feedback and Tailwind Studio danger styling. Bind partial and terminal results to the originating job, film and shot.
- [ ] Run SCR-03 browser scenarios that cover normal and freestyle generation, stale progress after switching films, preparation refusal and recovered partial video.

## Edge cases

| Case | Behaviour |
|---|---|
| Preparation or validation refuses a clip | Keep inputs and model and give the relevant next action. |
| The original long take returns partial_failure | Display the playable recovered clip alongside the warning and completed segment count. |

## Definition of Done

- [ ] The SCR-03 browser scenarios cover preparation refusal, retry with current inputs, film switching, and a playable partial take with its terminal reason and segment count.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
