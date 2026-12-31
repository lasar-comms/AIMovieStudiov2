---
id: "T3"
title: "Qualify the installed local prompt language adapter"
layer: "infra"
deps: []
blocks: ["T7"]
acs: ["AC-03", "AC-04", "AC-08"]
files_hint: ["backend/core/logic/local_prompt_language.py", "backend/requirements.txt", "backend/Dockerfile", "backend/tests/test_local_prompt_language.py"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "todo"
step: ""
dod: "Local adapter qualification fixtures verify readiness, mixed-language conversion and literal preservation, with safe failure on unavailable or unverifiable output."
file: "docs/features/aimovie-reliable-prompts/tasks/qualify-local-language-adapter.md"
---

# T3 — Qualify the installed local prompt language adapter

## Place in the sequence

- **Blocked by** — None.
- **Blocks** — T7 — Compose and freeze authoritative generation inputs.
- **Wave 1** — starts independently.
- **Lane** — own lane.

## Why (user story)

> **As a** Director
> **I want** to describe a shot in my language for a local model
> **So that** I can work naturally without translating generation instructions myself.
>
> — `spec.md §4, US-03, verbatim` · [Full text](../spec.md)

This task makes local verification and conversion available to the generation pipeline.

## Inlined context

> Apply the approved film look automatically to every frame and clip generation when the film has one. Ensure final prompts sent to local models are in English. The agent continues speaking to the director in the director's language. Roadmap decision D6 establishes English for stage documents and the film's language for spoken lines. Spoken lines, proper names and text intended to appear in the frame retain their original wording as film content. All instructions to local models, including instructions added by the studio, are in English.
>
> — `spec.md §1, Committed approach, abridged` · [Full text](../spec.md)

> - **Processing boundary:** Preparing a final prompt for a local model must not send film material to any new external service.
>
> — `spec.md §6.1, Processing boundary, verbatim` · [Full text](../spec.md)

> Prove the selected local adapter with mixed-language fixtures and explicit literal spans before completing the generation changes. Fail closed when preparation cannot satisfy the rule.
>
> — `sad.md §11, Local adapter qualification, abridged` · [Full text](../sad.md)

> From the storyboard or clip workspace the Director enters a description in their language. The service assembles all model-facing text, including studio additions, and prepares the instructions locally. Dialogue, names and intended on-screen text retain their exact wording. When a stage permits generation without an approved look, English instructions are still required. If preparation or preservation cannot be verified, the model receives no job and the Director gets retry guidance in the same workspace.
>
> — `sad.md §6, F3, abridged` · [Full text](../sad.md)

> The backend resolves local execution using the registered provider and execution configuration. It accepts prepared prompt fields as authoritative in the eventual provider payload. Workflow or provider options that can overwrite or rewrite these fields must be brought into preparation and validated. A supported path that cannot be verified blocks release readiness, including existing enhancement modes and supported custom workflow variants. Use an installed local language adapter for inputs requiring rewriting or verification and keep its failures inside the normal preparation error path.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Authoritative provider inputs, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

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

### AC-08 (US-03) — compatibility

> **Given** a new or existing film has no approved look and its current stage already permits generation
> **When** the Director generates or regenerates a frame or clip
> **Then** generation can proceed without an added look or manual conversion. If the model is local, all generation instructions are still in English.
>
> — `spec.md §5, AC-08, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] Select and qualify a locally installed adapter in `backend/core/logic/local_prompt_language.py`, with readiness and safe failure classification. Wire only required local installation dependencies in `backend/requirements.txt` and `backend/Dockerfile`.
- [ ] Exercise representative mixed-language instructions, negative guidance and structured, tagged and unmarked literals in `backend/tests/test_local_prompt_language.py`. Check that the adapter stays in the studio environment.

## Edge cases

| Case | Behaviour |
|---|---|
| Adapter not ready or preservation uncertain | Return a safe failure that lets admission stop before dispatch. |
| Already English | Verify the instructions and preserve literal film text. |

## Definition of Done

- [ ] Local adapter qualification fixtures verify readiness, mixed-language conversion and literal preservation, with safe failure on unavailable or unverifiable output.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
