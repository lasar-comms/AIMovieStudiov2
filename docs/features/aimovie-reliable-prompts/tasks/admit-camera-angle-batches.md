---
id: "T11"
title: "Preflight all model-backed angle variants"
layer: "ports"
deps: ["T10"]
blocks: ["T14", "T16", "T18"]
acs: ["AC-01", "AC-03", "AC-04", "AC-08", "AC-09"]
files_hint: ["backend/api/routes_shots.py", "backend/core/schemas/camera.py", "backend/tests/test_angle_prompt_admission.py"]
owner: "<TBD lead>"
estimate: "5h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Angle batch tests prove a failing later variant starts zero jobs and textless transformation keeps its existing result behavior."
file: "docs/features/aimovie-reliable-prompts/tasks/admit-camera-angle-batches.md"
---

# T11 — Preflight all model-backed angle variants

## Place in the sequence

- **Blocked by** — T10 — Prepare frame, regeneration and variation submissions.
- **Blocks** — T14 — Freeze every long-take segment and prompt-only keyframe, T16 — Show actionable generation feedback in the storyboard, T18 — Forward film context and recovery through CLI generation.
- **Wave 5** — starts after the prerequisite task results are available.
- **Lane** — `backend/api/routes_shots.py` with T10, T12, T14, T15.

## Why (user story)

> **As a** Director
> **I want** to generate a frame with the approved look applied automatically
> **So that** I can concentrate on the shot.
>
> — `spec.md §4, US-01, verbatim` · [Full text](../spec.md)

This task brings the storyboard’s angle generation under the same frame preparation rules.

## Inlined context

> Frame and repeat, variation, camera-angle generation when model-backed, clip, retake, and long-take segments and prompt-only keyframes.
>
> — `sad.md §5, backend/api/routes_shots.py, abridged` · [Full text](../sad.md)

> The Director generates or regenerates a frame from the storyboard. The service loads the current film's effective approval. Where style instructions conflict, the approved look controls the style and the subjects and action stay intact. A permitted generation with no approved look proceeds without one. Successful preparation starts the selected model. Failed preparation leaves the Director in the storyboard with retry guidance.
>
> — `sad.md §6, F1, abridged` · [Full text](../sad.md)

> Keep validation and route mapping at the existing backend entry points, shared preparation in backend logic, and model-specific prompt assembly close to the driver. A driver exposes its prompt contributions and text slots before final preparation, then uses the prepared values at submission. In ComfyUI this includes camera text augmentation and workflow text nodes. Move or qualify every supported prompt rewrite before model submission. This includes built-in LTX IA2V enhancement and supported custom workflow variants. An unverifiable supported path blocks release readiness. Provider adapters reserve prompt fields against `extra_params` overrides. Keep non-language model control tokens separate from literal film text. Textless transformations are distinct from model-backed prompt generation and need explicit classification in the release path inventory.
>
> — `sad.md §5, Provider assembly, abridged` · [Full text](../sad.md)

> **Chosen** — Shared preparation and admission with a frozen bundle. The preparation step reads the project approval for the request once, validates any explicit look source, keeps literal spans identified by quotation marks, existing tags or known names, resolves style conflicts and checks that the effective instructions for local execution are in English. It prepares all known segment and keyframe prompts before dispatching any work.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Shared preparation, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

## API contract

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

- [ ] In `backend/api/routes_shots.py`, classify the angle method, resolve ownership from trusted records and preflight all model-backed angles before submitting the first. Keep camera request fields in `backend/core/schemas/camera.py` compatible under the settled contract.
- [ ] Verify batch refusal, prepared angle payloads, existing successful-angle results and textless behavior in `backend/tests/test_angle_prompt_admission.py`.

## Edge cases

| Case | Behaviour |
|---|---|
| A later angle fails preflight | Reject the whole request with no submitted angle jobs. |
| Admitted angle later fails | Retain existing successful angle results in status. |

## Definition of Done

- [ ] Angle batch tests prove a failing later variant starts zero jobs and textless transformation keeps its existing result behavior.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
