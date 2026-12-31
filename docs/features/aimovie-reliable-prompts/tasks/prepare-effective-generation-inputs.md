---
id: "T7"
title: "Compose and freeze authoritative generation inputs"
layer: "app"
deps: ["T2", "T3", "T4"]
blocks: ["T10", "T12", "T13"]
acs: ["AC-03", "AC-04", "AC-05", "AC-06", "AC-07", "AC-08", "AC-09", "AC-10"]
files_hint: ["backend/core/logic/generation_preparation.py", "backend/core/logic/prompt_builder.py", "backend/tests/test_generation_preparation.py"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "todo"
step: ""
dod: "Preparation tests check style precedence, exact protected literal restoration, allowed no-look input and both foreign-source branches, with safe failure and zero provider submissions."
file: "docs/features/aimovie-reliable-prompts/tasks/prepare-effective-generation-inputs.md"
---

# T7 — Compose and freeze authoritative generation inputs

## Place in the sequence

- **Blocked by** — T2 — Persist private film look revisions, T3 — Qualify the installed local prompt language adapter, T4 — Expose and preserve hosted driver prompt fields.
- **Blocks** — T10 — Prepare frame, regeneration and variation submissions, T12 — Prepare clip generation and retake submissions, T13 — Prepare generic image and video submissions.
- **Wave 3** — starts after the prerequisite task results are available.
- **Lane** — own lane.

## Why (user story)

> **As a** Director
> **I want** to describe a shot in my language for a local model
> **So that** I can work naturally without translating generation instructions myself.
>
> — `spec.md §4, US-03, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to use only the approved look from the film I am working on
> **So that** a different film’s visual decisions cannot leak into this one.
>
> — `spec.md §4, US-05, verbatim` · [Full text](../spec.md)

This task provides shared safe admission inputs for every generation route.

## Inlined context

> Apply the approved film look automatically to every frame and clip generation when the film has one. Ensure final prompts sent to local models are in English. The agent continues speaking to the director in the director's language. Roadmap decision D6 establishes English for stage documents and the film's language for spoken lines. Spoken lines, proper names and text intended to appear in the frame retain their original wording as film content. All instructions to local models, including instructions added by the studio, are in English.
>
> — `spec.md §1, Committed approach, abridged` · [Full text](../spec.md)

> Keep validation and route mapping at the existing backend entry points, shared preparation in backend logic, and model-specific prompt assembly close to the driver. A driver exposes its prompt contributions and text slots before final preparation, then uses the prepared values at submission. In ComfyUI this includes camera text augmentation and workflow text nodes. Move or qualify every supported prompt rewrite before model submission. This includes built-in LTX IA2V enhancement and supported custom workflow variants. An unverifiable supported path blocks release readiness. Provider adapters reserve prompt fields against `extra_params` overrides. Keep non-language model control tokens separate from literal film text. Textless transformations are distinct from model-backed prompt generation and need explicit classification in the release path inventory.
>
> — `sad.md §5, Provider assembly, abridged` · [Full text](../sad.md)

> **Chosen** — Shared preparation and admission with a frozen bundle. The preparation step reads the project approval for the request once, validates any explicit look source, protects and restores literal spans identified by structured fields, existing tags or the qualified local parser, resolves style conflicts and prepares the effective English instructions for local execution. It prepares all known segment and keyframe prompts before dispatching any work.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Shared preparation, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> Assemble all effective text with the approved look governing conflicting style instructions. Preserve action and subjects. Capture literal text from structured or tagged input when available. Protect explicit dialogue and signage spans, proper names and model control tokens before local rewriting and restore them exactly. Cover unmarked input in qualification and fail with retry guidance when fabricating, translating or losing literal text cannot be ruled out. Treat existing H3 dialogue labels as input structure and preserve the dialogue language. Local instructions are English, including negative or driver-added guidance wherever used.
>
> — `sad.md §8, Language and visual precedence, abridged` · [Full text](../sad.md)

> The current backend assumes a trusted single vault operator and has no per-film ACL. The gateway guard is an accidental-bypass guard. Never use it as proof of access. For any foreign source, use a generic rejection without reading its contents or confirming its presence. Use an access-specific explanation only where access is established by an existing trusted boundary. The private approval file is excluded from static serving and normal project responses.
>
> — `sad.md §8, Existing access boundary, abridged` · [Full text](../sad.md)

> - **Processing boundary:** Preparing a final prompt for a local model must not send film material to any new external service.
>
> — `spec.md §6.1, Processing boundary, verbatim` · [Full text](../spec.md)

> The Director opens a film and generates from its storyboard or clip workspace. Explicit foreign sources stop before dispatch. If access to the other film is unverified, the rejection is generic and no foreign look is read. With confirmed access, the rejection can explain the current-film rule. Ordinary mentions are still shot text.
>
> — `sad.md §6, F5, abridged` · [Full text](../sad.md)

> A missing required look component or unverifiable English instructions stops the request before model startup. The originating workspace shows the reason and normal retry instructions. The Director may correct inputs and start again. Each attempt rebuilds the prompt using current inputs and the selected model, then either proceeds or reports the remaining problem in the same workspace.
>
> — `sad.md §6, F4, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

> | Field | Type | Constraints and use |
> |---|---|---|
> | `job_id` | String | Existing opaque parent job reference. Direct lookup in the route's existing job map. |
> | `project_id`, `project_created_at`, `legacy_instance_id` | String or null | Frozen generation context. Standalone generation has no film identity or look. A film context is validated before approval lookup. |
> | `shot_id` | String or null | Existing shot reference when the route is shot-bound. |
> | `approval_revision` | Integer or null | Copy of the effective approval revision at request time. Diagnostic reference only. Dispatch uses prepared instructions instead of re-reading the look. |
> | `prepared_units` | Map | Keyed by unit kind and ordinal. Includes primary requests, long-take segments and prompt-only keyframes that will be model jobs. |
> | `unit_kind`, `unit_index` | String, integer | Stable child kind and ordinal within its parent job. Keyframes and segments can have the same ordinal without sharing a key. |
> | `destination` | Object | Pin selected model, driver and resolved execution target per child, including a separate keyframe model where applicable. Keep credentials out of persisted shape and status responses. |
> | `workflow` | Object | Pin an immutable revision or a validated workflow snapshot, including text slots and any admitted rewrite configuration. When a pinned item cannot be used, stop that dispatch through existing job failure handling. |
> | `instruction_slots` | Object | Final model-facing text, including positive, negative and workflow-specific fields where present. Literal film text and protected model tokens are restored before admission. Individual children hold only the inputs they need. Check effective text against the selected request and driver limits after preparation. |
>
> — `data-model.md §Entities, Generation job and prepared unit, abridged` · [Full text](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-03 (US-03) — domain invariant

> **Given** the Director requests a local generation and the shot description or studio-added guidance contains non-English instructions
> **When** the studio prepares the final prompt
> **Then** the local model receives English throughout the instructions, including all studio additions, while the shot intent, approved look and literal wording of spoken lines, proper names and text intended to appear in the frame are preserved.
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
> **Then** generation can proceed without an added look or manual conversion. If the model is local, all generation instructions are still in English.
>
> — `spec.md §5, AC-08, verbatim` · [Full text](../spec.md)

### AC-09 (US-01, US-02) — conflicting visual instructions

> **Given** shot instructions conflict with the film's approved look
> **When** the Director generates or regenerates a frame or clip
> **Then** the final prompt follows the approved look for visual style and preserves the shot's requested subjects and action.
>
> — `spec.md §5, AC-09, verbatim` · [Full text](../spec.md)

### AC-10 (US-05) — queued generation

> **Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
> **When** the queued generation runs
> **Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.
>
> — `spec.md §5, AC-10, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] In `backend/core/logic/generation_preparation.py`, accept trusted film and selected destination context and reject an explicit foreign source before reading approval content. Read the bound film look once and reuse existing composition in `backend/core/logic/prompt_builder.py`.
- [ ] Apply approved style to conflicts while keeping action and subjects. Protect marked and reliably identified unmarked literal spans and control tokens, run local language checks where required, restore exact literals and validate the final fields. Return immutable prepared inputs or a safe failure, using `backend/core/logic/generation_preparation.py`.
- [ ] Exercise separate requests for two films, selected provider classification, literal spans and preparation refusal in `backend/tests/test_generation_preparation.py`.

## Edge cases

| Case | Behaviour |
|---|---|
| Explicit foreign source with unverified access | Use a generic rejection without reading or confirming the foreign approval. |
| Verified foreign source | Explain the current-film rule using existing trusted access evidence. |
| Other film mentioned in prose | Treat the mention as shot text. |
| Standalone or allowed film without approval | Omit the look and enforce local language rules when local. |

## Definition of Done

- [ ] Preparation tests check style precedence, exact protected literal restoration, allowed no-look input and both foreign-source branches, with safe failure and zero provider submissions.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
