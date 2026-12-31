---
id: "T5"
title: "Expose ComfyUI image and angle text slots"
layer: "infra"
deps: ["T4"]
blocks: ["T6", "T10"]
acs: ["AC-01", "AC-03", "AC-04"]
files_hint: ["backend/core/drivers/comfy_image.py", "backend/core/drivers/comfy_camera.py", "backend/core/workflows/__init__.py", "backend/tests/test_generation_prompt_drivers.py"]
owner: "<TBD lead>"
estimate: "6h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "ComfyUI image fixture tests capture prepared positive, negative and camera/workflow text at actual submit and reject a missing required slot."
file: "docs/features/aimovie-reliable-prompts/tasks/adapt-comfy-image-drivers.md"
---

# T5 — Expose ComfyUI image and angle text slots

## Place in the sequence

- **Blocked by** — T4 — Expose and preserve hosted driver prompt fields.
- **Blocks** — T6 — Expose ComfyUI video text and enhancement before submission, T10 — Prepare frame, regeneration and variation submissions.
- **Wave 3** — starts after the prerequisite task results are available.
- **Lane** — `backend/core/workflows/__init__.py` with T6, `backend/tests/test_generation_prompt_drivers.py` with T4, T6.

## Why (user story)

> **As a** Director
> **I want** to generate a frame with the approved look applied automatically
> **So that** I can concentrate on the shot.
>
> — `spec.md §4, US-01, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to describe a shot in my language for a local model
> **So that** the agent passes my idea to the model in English and I keep working in my language.
>
> — `spec.md §4, US-03, verbatim` · [Full text](../spec.md)

This task exposes the actual model-facing image text before the language check.

## Inlined context

> Keep validation and route mapping at the existing backend entry points, shared preparation in backend logic, and model-specific prompt assembly close to the driver. A driver exposes its prompt contributions and text slots before final preparation, then uses the prepared values at submission. In ComfyUI this includes camera text augmentation and workflow text nodes. Move or qualify every supported prompt rewrite before model submission. This includes built-in LTX IA2V enhancement and supported custom workflow variants. An unverifiable supported path blocks release readiness. Provider adapters reserve prompt fields against `extra_params` overrides. Keep non-language model control tokens separate from literal film text. Textless transformations are distinct from model-backed prompt generation and need explicit classification in the release path inventory.
>
> — `sad.md §5, Provider assembly, abridged` · [Full text](../sad.md)

> | Generation coverage | 100% of existing supported entry points and provider routes for new and repeated frame and clip generation | Enumerate the supported paths at release and check that each eligible path applies the approved look. Check final instruction language on every local-model path. |
>
> — `spec.md §6, Generation coverage, abridged` · [Full text](../spec.md)

> The backend resolves local execution using the registered provider and execution configuration. It accepts prepared prompt fields as authoritative in the eventual provider payload. Workflow or provider options that can overwrite or rewrite these fields must be brought into preparation and validated. A supported path that cannot be verified blocks release readiness, including existing enhancement modes and supported custom workflow variants. The agent writes the instructions in English. The backend only checks the language, without a language model, and reports a refusal through the normal preparation error path.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Authoritative provider inputs, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> The agent turns the Director's description into English instructions, or the Director enters them in English in the storyboard or clip workspace. The service assembles all model-facing text, including studio additions, and checks that the instructions are in English. Dialogue, names and intended on-screen text retain their exact wording. When a stage permits generation without an approved look, English instructions are still required. If preparation or preservation cannot be verified, the model receives no job and the Director gets retry guidance in the same workspace.
>
> — `sad.md §6, F3, abridged` · [Full text](../sad.md)

> Trace effective positive and negative workflow values at actual submission. Include all enumerated routes and provider variants in release evidence.
>
> — `sad.md §11, Prompt additions after validation, abridged` · [Full text](../sad.md)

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

## Checklist

- [ ] Adapt `backend/core/drivers/comfy_image.py` and model-backed angle paths in `backend/core/drivers/comfy_camera.py` to expose effective prompt contributions and validated text slots, including configured custom variants.
- [ ] Reuse workflow loading from `backend/core/workflows/`. Send the prepared values to those slots and verify the submitted payload in `backend/tests/test_generation_prompt_drivers.py`.

## Edge cases

| Case | Behaviour |
|---|---|
| Missing or unverifiable slot | Surface a preparation failure before the model starts. |
| Textless angle operation | Preserve the classified textless path. |

## Definition of Done

- [ ] ComfyUI image fixture tests capture prepared positive, negative and camera/workflow text at actual submit and reject a missing required slot.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
