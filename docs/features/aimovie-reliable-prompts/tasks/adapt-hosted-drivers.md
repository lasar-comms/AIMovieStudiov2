---
id: "T4"
title: "Expose and preserve hosted driver prompt fields"
layer: "infra"
deps: ["T1"]
blocks: ["T5", "T7"]
acs: ["AC-01", "AC-02", "AC-09"]
files_hint: ["backend/core/drivers/base.py", "backend/core/drivers/fal_image.py", "backend/core/drivers/fal_video.py", "backend/core/drivers/replicate_driver.py", "backend/tests/test_generation_prompt_drivers.py"]
owner: "<TBD lead>"
estimate: "6h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Hosted payload fixture tests prove that final prompt fields survive vendor payload construction and extra_params cannot replace them."
file: "docs/features/aimovie-reliable-prompts/tasks/adapt-hosted-drivers.md"
---

# T4 — Expose and preserve hosted driver prompt fields

## Place in the sequence

- **Blocked by** — T1 — Inventory generation paths and final prompt writers.
- **Blocks** — T5 — Expose ComfyUI image and angle text slots, T7 — Compose and freeze authoritative generation inputs.
- **Wave 2** — starts after the prerequisite task results are available.
- **Lane** — `backend/tests/test_generation_prompt_drivers.py` with T5, T6. The optional driver boundary ships with the first hosted implementations.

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

This task preserves the prepared visual look through hosted payload construction.

## Inlined context

> Keep validation and route mapping at the existing backend entry points, shared preparation in backend logic, and model-specific prompt assembly close to the driver. A driver exposes its prompt contributions and text slots before final preparation, then uses the prepared values at submission. In ComfyUI this includes camera text augmentation and workflow text nodes. Move or qualify every supported prompt rewrite before model submission. This includes built-in LTX IA2V enhancement and supported custom workflow variants. An unverifiable supported path blocks release readiness. Provider adapters reserve prompt fields against `extra_params` overrides. Keep non-language model control tokens separate from literal film text. Textless transformations are distinct from model-backed prompt generation and need explicit classification in the release path inventory.
>
> — `sad.md §5, Provider assembly, abridged` · [Full text](../sad.md)

> Trace effective positive and negative workflow values at actual submission. Include all enumerated routes and provider variants in release evidence.
>
> — `sad.md §11, Prompt additions after validation, abridged` · [Full text](../sad.md)

> The backend resolves local execution using the registered provider and execution configuration. It accepts prepared prompt fields as authoritative in the eventual provider payload. Workflow or provider options that can overwrite or rewrite these fields must be brought into preparation and validated. A supported path that cannot be verified blocks release readiness, including existing enhancement modes and supported custom workflow variants. The agent writes the instructions in English. The backend only checks the language, without a language model, and reports a refusal through the normal preparation error path.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Authoritative provider inputs, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> The Director generates or regenerates a frame from the storyboard. The service loads the current film's effective approval. Where style instructions conflict, the approved look controls the style and the subjects and action stay intact. A permitted generation with no approved look proceeds without one. Successful preparation starts the selected model. Failed preparation leaves the Director in the storyboard with retry guidance.
>
> — `sad.md §6, F1, abridged` · [Full text](../sad.md)

> The Director starts or repeats a clip, retake or long take in the clip workspace. The service applies the approved style and preserves motion, subjects and action. It omits the look where the stage permits generation without one. Every needed keyframe and segment is checked before the first dispatch. A preparation error leaves the Director in the clip workspace with a reason and retry guidance. Successful preparation stores the inputs needed for delayed children.
>
> — `sad.md §6, F2, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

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

### AC-09 (US-01, US-02) — conflicting visual instructions

> **Given** shot instructions conflict with the film's approved look
> **When** the Director generates or regenerates a frame or clip
> **Then** the final prompt follows the approved look for visual style and preserves the shot's requested subjects and action.
>
> — `spec.md §5, AC-09, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Add a backward-compatible prepare/submit shape in `backend/core/drivers/base.py` with its first hosted implementations. Expose effective text and reserve prompt fields when merging provider parameters in the supported hosted image and video drivers under `backend/core/drivers/`.
- [ ] Capture prepared hosted payloads and consent/routing regressions in `backend/tests/test_generation_prompt_drivers.py`.

## Edge cases

| Case | Behaviour |
|---|---|
| An option can overwrite an instruction | Include its effective contribution during preparation or prevent it from replacing prepared text. |
| Legacy caller | Existing driver callers continue to use their normal behavior until wired through admission. |

## Definition of Done

- [ ] Hosted payload fixture tests prove that final prompt fields survive vendor payload construction and extra_params cannot replace them.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
