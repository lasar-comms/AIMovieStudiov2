---
id: "T16"
title: "Show actionable generation feedback in the storyboard"
layer: "ui"
deps: ["T11"]
blocks: ["T17"]
acs: ["AC-01", "AC-04", "AC-05", "AC-06", "AC-07", "AC-10"]
files_hint: ["frontend/src/components/shots/ShotComposer.tsx", "frontend/src/components/shots/ShotCreatePanel.tsx", "frontend/src/components/shots/ShotDetail.tsx", "frontend/src/components/shots/VariationPanel.tsx", "frontend/src/components/shots/MultiAnglePanel.tsx", "frontend/src/lib/api.ts", "frontend/src/lib/useGenerationPolling.ts"]
owner: "<TBD lead>"
estimate: "7h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "The SCR-02 browser scenarios exercise preparation refusal, foreign-source feedback, fresh retry and result ownership for the initiating frame action."
file: "docs/features/aimovie-reliable-prompts/tasks/show-storyboard-preparation-feedback.md"
---

# T16 — Show actionable generation feedback in the storyboard

## Place in the sequence

- **Blocked by** — T11 — Preflight all model-backed angle variants.
- **Blocks** — T17 — Show actionable generation feedback in the clip workspace.
- **Wave 6** — starts after the prerequisite task results are available.
- **Lane** — own lane.

## Why (user story)

> **As a** Director
> **I want** to generate a frame with the approved look applied automatically
> **So that** I can concentrate on the shot.
>
> — `spec.md §4, US-01, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to see why a generation cannot start
> **So that** I know what to correct before trying again.
>
> — `spec.md §4, US-04, verbatim` · [Full text](../spec.md)

This task gives the Director the SCR-02 preparation feedback and reuses SCR-01 film selection.

## Inlined context

> The Director generates or regenerates a frame from the storyboard. The service loads the current film's effective approval. Where style instructions conflict, the approved look controls the style and the subjects and action stay intact. A permitted generation with no approved look proceeds without one. Successful preparation starts the selected model. Failed preparation leaves the Director in the storyboard with retry guidance.
>
> — `sad.md §6, F1, abridged` · [Full text](../sad.md)

> A missing required look component or unverifiable English instructions stops the request before model startup. The originating workspace shows the reason and normal retry instructions. The Director may correct inputs and start again. Each attempt rebuilds the prompt using current inputs and the selected model, then either proceeds or reports the remaining problem in the same workspace.
>
> — `sad.md §6, F4, abridged` · [Full text](../sad.md)

> | default | Open the storyboard or select a shot. Keep the current film, shot controls, source description and model selection visible in their current locations. Use the existing frame, regeneration, variation and angle actions. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel, ModelSelector | S1 · UX US-01, F1 |
> | loading | During submission use the initiating action's busy state. After admission show normal queue/generation progress for the original job. Approved-look, permitted no-look and verified local preparation all enter the same state. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel | S3 · AC-01, AC-03, AC-08–10, F1, F3, F5 |
> | success | Show the generated frame, variation or angle output in the existing result area for its owning shot and film. | ShotComposer, ShotDetail, VariationPanel, MultiAnglePanel | S4 · AC-01, AC-06, AC-08–10, F1, F5 |
> | validation | Invalid request inputs or model selection (`generation.invalid_request`, HTTP 400/422). Show the safe reason and direct the Director to correct relevant inputs or select an available model before using the same action again. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel, ModelSelector | S5 · HTTP InvalidGenerationRequest / InvalidGenerationInput, API-03 |
> | error · preparation | Required look, English instructions, or preservation of literal text cannot be verified (`generation.prompt_preparation_failed`, HTTP 422). Explain the safe cause, keep entered inputs and selected model, and name the existing action to retry. A repeated failure shows the reason returned for that attempt. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel | S5 · AC-03–04, F1, F3–F4, HTTP InvalidGenerationInput |
> | error · foreign look source | Explicit foreign source is rejected before dispatch (HTTP 403). With unverified access, show a generic rejection. With trusted access, explain that generation uses the current film's approved look. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel | S5 · AC-05, AC-07, F5, HTTP ForeignLookSource |
> | error · unavailable target or admitted job | Show a safe message if the generation target cannot be resolved (HTTP 404 where declared), a status check fails (HTTP 400 where declared), or the admitted job fails. Keep the error next to the action that started it. Preserve existing angle results where some angles succeeded. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel | S5/S6 · F5, HTTP GenerationTargetNotFound / InvalidGenerationRequest and frame/angle status responses |
>
> — `screens.md §Screens, SCR-02 · default, loading, success, validation, error · preparation, error · foreign look source, error · unavailable target or admitted job, abridged` · [Full text](../screens.md)

> | default | Open or switch films by selecting the film's link. The destination opens that film's workspace. A subsequent generation uses that film's effective approval. | ProjectsPage | P1 · UX US-05 I1–I2, AC-06, F5 |
>
> — `screens.md §Screens, SCR-01 · default, abridged` · [Full text](../screens.md)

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

> `POST /api/shots/angles`. Body `MultiAngleRequest` uses `project_id`, `source_image_path`, `look_source_project_id`, `model_id`, `base_prompt`, `angles`, `method`, `extra_params`. Responses include 200 `AngleSubmission`, 400 `generation.invalid_request`, 403 `generation.look_source_rejected`, 422 `generation.invalid_request or generation.prompt_preparation_failed`.
>
> — `contracts/openapi.yaml §paths, generate_camera_angles_api_shots_angles_post, abridged` · [Full text](../contracts/openapi.yaml)

> `GET /api/shots/angles/status/{job_id}`. Path/query inputs include `job_id`, `model_id`. Responses include 200 `AngleStatus`, 400 `generation.invalid_request`.
>
> — `contracts/openapi.yaml §paths, check_angles_status_api_shots_angles_status__job_id__get, abridged` · [Full text](../contracts/openapi.yaml)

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

- [ ] Adapt the existing request error reader in `frontend/src/lib/api.ts` according to API-03 and preserve ordinary status handling in `frontend/src/lib/useGenerationPolling.ts`. Apply busy, alert and retry feedback to ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel and MultiAnglePanel under `frontend/src/components/shots/`.
- [ ] Reuse existing controls, ModelSelector, alert regions, progress hook and Tailwind Studio danger styling. Keep form values and selected model and use accessible alert feedback near the initiating action.
- [ ] Run the SCR-02 browser scenarios for each initiating operation, including low-level compatibility for both settled wire shapes and original job handling after a switch via the existing project links.

## Edge cases

| Case | Behaviour |
|---|---|
| Preparation refusal | Show the safe reason and name the existing generation action. Keep entered values and the selected model. |
| Existing poll fails | Keep feedback associated with the admitted job. |
| Film switch during generation | Keep the resulting frame in its owning film and shot. |

## Definition of Done

- [ ] The SCR-02 browser scenarios exercise preparation refusal, foreign-source feedback, fresh retry and result ownership for the initiating frame action.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
