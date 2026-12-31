---
id: "T6"
title: "Expose ComfyUI video text and enhancement before submission"
layer: "infra"
deps: ["T5"]
blocks: ["T12", "T13"]
acs: ["AC-02", "AC-03", "AC-04", "AC-09"]
files_hint: ["backend/core/drivers/comfy_video.py", "backend/core/workflows/ltx_video_2_3_ia2v.json", "backend/core/workflows/__init__.py", "backend/tests/test_generation_prompt_drivers.py"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Video payload fixture tests prove prepared motion, camera, H3 and LTX IA2V text reaches the configured workflow without a later unchecked rewrite."
file: "docs/features/aimovie-reliable-prompts/tasks/adapt-comfy-video-drivers.md"
---

# T6 — Expose ComfyUI video text and enhancement before submission

## Place in the sequence

- **Blocked by** — T5 — Expose ComfyUI image and angle text slots.
- **Blocks** — T12 — Prepare clip generation and retake submissions, T13 — Prepare generic image and video submissions.
- **Wave 4** — starts after the prerequisite task results are available.
- **Lane** — `backend/core/workflows/__init__.py` with T5, `backend/tests/test_generation_prompt_drivers.py` with T4, T5.

## Why (user story)

> **As a** Director
> **I want** to generate a clip with the same approved look
> **So that** my motion work follows the film’s visual direction.
>
> — `spec.md §4, US-02, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to describe a shot in my language for a local model
> **So that** the agent passes my idea to the model in English and I keep working in my language.
>
> — `spec.md §4, US-03, verbatim` · [Full text](../spec.md)

This task preserves the requested motion and local instruction guarantees through video workflow assembly.

## Inlined context

> Keep validation and route mapping at the existing backend entry points, shared preparation in backend logic, and model-specific prompt assembly close to the driver. A driver exposes its prompt contributions and text slots before final preparation, then uses the prepared values at submission. In ComfyUI this includes camera text augmentation and workflow text nodes. Move or qualify every supported prompt rewrite before model submission. This includes built-in LTX IA2V enhancement and supported custom workflow variants. An unverifiable supported path blocks release readiness. Provider adapters reserve prompt fields against `extra_params` overrides. Keep non-language model control tokens separate from literal film text. Textless transformations are distinct from model-backed prompt generation and need explicit classification in the release path inventory.
>
> — `sad.md §5, Provider assembly, abridged` · [Full text](../sad.md)

> The backend resolves local execution using the registered provider and execution configuration. It accepts prepared prompt fields as authoritative in the eventual provider payload. Workflow or provider options that can overwrite or rewrite these fields must be brought into preparation and validated. A supported path that cannot be verified blocks release readiness, including existing enhancement modes and supported custom workflow variants. The agent writes the instructions in English. The backend only checks the language, without a language model, and reports a refusal through the normal preparation error path.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Authoritative provider inputs, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> The agent turns the Director's description into English instructions, or the Director enters them in English in the storyboard or clip workspace. The service assembles all model-facing text, including studio additions, and checks that the instructions are in English. Dialogue, names and intended on-screen text retain their exact wording. When a stage permits generation without an approved look, English instructions are still required. If preparation or preservation cannot be verified, the model receives no job and the Director gets retry guidance in the same workspace.
>
> — `sad.md §6, F3, abridged` · [Full text](../sad.md)

> Trace effective positive and negative workflow values at actual submission. Include all enumerated routes and provider variants in release evidence.
>
> — `sad.md §11, Prompt additions after validation, abridged` · [Full text](../sad.md)

> Report path, preparation outcome and failure class without logging raw film material or exposing foreign look data. Apply redaction to existing raw prompt logs on these paths, including long-take keyframes. Reuse existing provider consent and routing.
>
> — `sad.md §8, Privacy and observability, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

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

### AC-09 (US-01, US-02) — conflicting visual instructions

> **Given** shot instructions conflict with the film's approved look
> **When** the Director generates or regenerates a frame or clip
> **Then** the final prompt follows the approved look for visual style and preserves the shot's requested subjects and action.
>
> — `spec.md §5, AC-09, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Materialize camera, H3 and all local video text contributions in `backend/core/drivers/comfy_video.py`. Bring LTX IA2V enhancement and admitted custom workflow rewrites into preflight or qualify the actual resulting text before dispatch.
- [ ] Bind the qualified workflow revision and use prepared values at submission. Add enabled variant fixtures in `backend/tests/test_generation_prompt_drivers.py` against the actual workflow payload.

## Edge cases

| Case | Behaviour |
|---|---|
| Enhancement output cannot be verified | Fail preparation for that request and leave the supported path unqualified for release. |
| Configured workflow changes after preparation | Dispatch the pinned version or fail safely. |

## Definition of Done

- [ ] Video payload fixture tests prove prepared motion, camera, H3 and LTX IA2V text reaches the configured workflow without a later unchecked rewrite.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
