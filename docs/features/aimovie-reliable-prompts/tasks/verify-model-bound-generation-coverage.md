---
id: "T19"
title: "Verify release coverage at model and client boundaries"
layer: "tests"
deps: ["T17", "T18"]
blocks: []
acs: ["AC-01", "AC-02", "AC-03", "AC-04", "AC-05", "AC-06", "AC-07", "AC-08", "AC-09", "AC-10"]
files_hint: ["docs/features/aimovie-reliable-prompts/release-paths.md", "backend/tests/test_reliable_prompt_release.py"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "The release matrix suite proves coverage for every supported route and provider variant, zero cross-film look uses and zero job starts on every tested preparation failure."
file: "docs/features/aimovie-reliable-prompts/tasks/verify-model-bound-generation-coverage.md"
---

# T19 — Verify release coverage at model and client boundaries

## Place in the sequence

- **Blocked by** — T17 — Show actionable generation feedback in the clip workspace, T18 — Forward film context and recovery through CLI generation.
- **Blocks** — None.
- **Wave 9** — starts after the prerequisite task results are available.
- **Lane** — `docs/features/aimovie-reliable-prompts/release-paths.md` with T1.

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

> **As a** Director
> **I want** to describe a shot in my language for a local model
> **So that** the agent passes my idea to the model in English and I keep working in my language.
>
> — `spec.md §4, US-03, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to see why a generation cannot start
> **So that** I know what to correct before trying again.
>
> — `spec.md §4, US-04, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to use only the approved look from the film I am working on
> **So that** a different film’s visual decisions cannot leak into this one.
>
> — `spec.md §4, US-05, verbatim` · [Full text](../spec.md)

This task supplies end-to-end evidence for all five user stories and the release quality gates.

## Inlined context

> | Generation coverage | 100% of existing supported entry points and provider routes for new and repeated frame and clip generation | Enumerate the supported paths at release and check that each eligible path applies the approved look. Check final instruction language on every local-model path. |
>
> — `spec.md §6, Generation coverage, abridged` · [Full text](../spec.md)

> | Film isolation | 0 uses of another film's look across the isolation scenarios | Two-film release checks with distinct looks |
>
> — `spec.md §6, Film isolation, abridged` · [Full text](../spec.md)

> - **When** supported routes generate or regenerate frames or clips, including requests with non-English shot or studio inputs.
> - **Then** coverage is **100% of existing supported entry points and provider routes for new and repeated frame and clip generation**.
> - **How verify** enumerate the existing entry points and provider routes at release. Inspect effective inputs at the model boundary, checking look precedence, preserved film text, English local instructions and unchanged shot intent. Include frames, motion, variations, retakes, long-take children, built-in enhancement and the supported custom workflow variants.
>
> — `sad.md §10, QG-1, abridged` · [Full text](../sad.md)

> - **When** the Director switches films, submits an explicit foreign look reference, or changes approval while a request waits.
> - **Then** there are **0 uses of another film's look across the isolation scenarios**.
> - **How verify** use two films with distinct looks. Test both foreign-source checks, private file access through static serving and a switch during queued work. Verify that a fresh regeneration uses the current approval.
>
> — `sad.md §10, QG-2, abridged` · [Full text](../sad.md)

> - **When** preparation cannot include a required approved look or produce compliant English instructions.
> - **Then** the measured release target is **every tested failure starts zero jobs and presents a reason and retry action at release**, from spec §7.
> - **How verify** inject a preparation failure, including in a later unit of a long take. Assert zero jobs start, verify normal retry guidance and submit again after correcting the inputs. Observe fresh preparation and no automatic model switch.
>
> — `sad.md §10, QG-3, abridged` · [Full text](../sad.md)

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

### AC-10 (US-05) — queued generation

> **Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
> **When** the queued generation runs
> **Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.
>
> — `spec.md §5, AC-10, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Check the enabled path inventory in `docs/features/aimovie-reliable-prompts/release-paths.md` against the final model-bound payload and linked route/provider fixtures in `backend/tests/test_reliable_prompt_release.py`. Reuse the task-level route, driver, language and concurrency fixtures. Record evidence for built-in enhancement, custom workflow variants, textless classification and keyframe models.
- [ ] Record CLI and UI checks for retry, progress and safe errors, two-film switching and pending or concurrent approvals in `docs/features/aimovie-reliable-prompts/release-paths.md`. Verify privacy and the absence of dispatch after a failed later unit.
- [ ] Record a release block in `docs/features/aimovie-reliable-prompts/release-paths.md` for each enabled path whose final inputs cannot be verified. Run the settled HTTP compatibility checks before qualifying the feature.

## Edge cases

| Case | Behaviour |
|---|---|
| An enabled variant lacks model-boundary evidence | Keep the route unqualified for release. |
| A subsequent generation uses another approval or a switched film | Verify a fresh admission and the independently frozen original request. |
| A later unit fails preparation | Assert zero model jobs and actionable feedback. |

## Definition of Done

- [ ] The release matrix suite proves coverage for every supported route and provider variant, zero cross-film look uses and zero job starts on every tested preparation failure.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
