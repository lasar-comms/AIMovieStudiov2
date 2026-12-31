---
id: "T1"
title: "Inventory generation paths and final prompt writers"
layer: "docs"
deps: []
blocks: ["T4"]
acs: ["AC-01", "AC-02", "AC-03", "AC-08"]
files_hint: ["docs/features/aimovie-reliable-prompts/release-paths.md"]
owner: "<TBD lead>"
estimate: "4h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "The coverage matrix check maps every enabled frame and clip entry point, provider, workflow variant and text slot to a disposition and a model-boundary fixture."
file: "docs/features/aimovie-reliable-prompts/tasks/inventory-generation-paths.md"
---

# T1 — Inventory generation paths and final prompt writers

## Place in the sequence

- **Blocked by** — None.
- **Blocks** — T4 — Expose and preserve hosted driver prompt fields.
- **Wave 1** — starts independently.
- **Lane** — `docs/features/aimovie-reliable-prompts/release-paths.md` with T19.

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

This task establishes the path inventory used to prove frame and clip coverage.

## Inlined context

> | Generation coverage | 100% of existing supported entry points and provider routes for new and repeated frame and clip generation | Enumerate the supported paths at release and check that each eligible path applies the approved look. Check final instruction language on every local-model path. |
>
> — `spec.md §6, Generation coverage, abridged` · [Full text](../spec.md)

> Keep validation and route mapping at the existing backend entry points, shared preparation in backend logic, and model-specific prompt assembly close to the driver. A driver exposes its prompt contributions and text slots before final preparation, then uses the prepared values at submission. In ComfyUI this includes camera text augmentation and workflow text nodes. Move or qualify every supported prompt rewrite before model submission. This includes built-in LTX IA2V enhancement and supported custom workflow variants. An unverifiable supported path blocks release readiness. Provider adapters reserve prompt fields against `extra_params` overrides. Keep non-language model control tokens separate from literal film text. Textless transformations are distinct from model-backed prompt generation and need explicit classification in the release path inventory.
>
> — `sad.md §5, Provider assembly, abridged` · [Full text](../sad.md)

> Trace effective positive and negative workflow values at actual submission. Include all enumerated routes and provider variants in release evidence.
>
> — `sad.md §11, Prompt additions after validation, abridged` · [Full text](../sad.md)

> The backend resolves local execution using the registered provider and execution configuration. It accepts prepared prompt fields as authoritative in the eventual provider payload. Workflow or provider options that can overwrite or rewrite these fields must be brought into preparation and validated. A supported path that cannot be verified blocks release readiness, including existing enhancement modes and supported custom workflow variants. The agent writes the instructions in English. The backend only checks the language, without a language model, and reports a refusal through the normal preparation error path.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Authoritative provider inputs, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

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

### AC-03 (US-03) — domain invariant

> **Given** the Director asks the agent for a local generation in any language
> **When** the agent requests it and the studio prepares the final prompt
> **Then** the agent supplies the instructions in English and the local model receives English throughout, including all studio additions, with spoken lines, proper names and text intended to appear in the frame in their literal wording. If any instruction is not in English, the studio refuses the request and names the words to translate.
>
> — `spec.md §5, AC-03, verbatim` · [Full text](../spec.md)

### AC-08 (US-03) — compatibility

> **Given** a new or existing film has no approved look and its current stage already permits generation
> **When** the Director generates or regenerates a frame or clip
> **Then** generation can proceed without an added look. If the model is local, all generation instructions must still be in English.
>
> — `spec.md §5, AC-08, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Inventory enabled admissions, models, destinations, modes and final prompt writers in `docs/features/aimovie-reliable-prompts/release-paths.md`. Identify variants, provider-added text, late overrides, LTX IA2V enhancement and custom workflows. Include status-triggered jobs and adjacent frame/clip routes.
- [ ] Classify textless transformations and unsupported routes explicitly in `docs/features/aimovie-reliable-prompts/release-paths.md`. Record fixture IDs and the driver boundary for each supported model-backed route.

## Edge cases

| Case | Behaviour |
|---|---|
| Textless transform | Classify separately and retain its existing behavior. |
| Supported workflow text is opaque | Record the path as unverified and block release qualification. |

## Definition of Done

- [ ] The coverage matrix check maps every enabled frame and clip entry point, provider, workflow variant and text slot to a disposition and a model-boundary fixture.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
