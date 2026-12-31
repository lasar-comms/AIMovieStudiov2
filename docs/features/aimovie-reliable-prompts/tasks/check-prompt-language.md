---
id: "T3"
title: "Check that local model prompts are in English"
layer: "infra"
deps: []
blocks: ["T7"]
acs: ["AC-03", "AC-04", "AC-08"]
files_hint: ["backend/core/logic/prompt_language.py", "backend/requirements.txt", "backend/tests/test_prompt_language.py", ".agents/skills/aimovie-cli/SKILL.md", ".agents/skills/aimovie-director/references/studio.md"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Tests accept English instructions with film text in any language, refuse other instructions, and name the words to translate. The skills tell the agent to write local model instructions in English."
file: "docs/features/aimovie-reliable-prompts/tasks/check-prompt-language.md"
---

# T3 — Check that local model prompts are in English

## Place in the sequence

- **Blocked by** — None.
- **Blocks** — T7 — Compose and freeze authoritative generation inputs.
- **Wave 1** — starts independently.
- **Lane** — own lane.

## Why (user story)

> **As a** Director
> **I want** to describe a shot in my language for a local model
> **So that** the agent passes my idea to the model in English and I keep working in my language.
>
> — `spec.md §4, US-03, verbatim` · [Full text](../spec.md)

This task gives the generation pipeline a language check and tells the agent to write local model instructions in English.

## Inlined context

> Apply the approved film look automatically to every frame and clip generation when the film has one. Ensure final prompts sent to local models are in English. The agent continues speaking to the director in the director's language. Roadmap decision D6 establishes English for stage documents and the film's language for spoken lines. Spoken lines, proper names and text intended to appear in the frame retain their original wording as film content. All instructions to local models, including instructions added by the studio, are in English.
>
> — `spec.md §1, Committed approach, abridged` · [Full text](../spec.md)

> - **Processing boundary:** Preparing a final prompt for a local model must not send film material to any new external service.
>
> — `spec.md §6.1, Processing boundary, verbatim` · [Full text](../spec.md)

> The agent turns the Director's description into English instructions, or the Director enters them in English in the storyboard or clip workspace. The service assembles all model-facing text, including studio additions, and checks that the instructions are in English. Dialogue, names and intended on-screen text retain their exact wording. When a stage permits generation without an approved look, English instructions are still required. If preparation or preservation cannot be verified, the model receives no job and the Director gets retry guidance in the same workspace.
>
> — `sad.md §6, F3, abridged` · [Full text](../sad.md)

> The backend resolves local execution using the registered provider and execution configuration. It accepts prepared prompt fields as authoritative in the eventual provider payload. Workflow or provider options that can overwrite or rewrite these fields must be brought into preparation and validated. A supported path that cannot be verified blocks release readiness, including existing enhancement modes and supported custom workflow variants. The agent writes the instructions in English. The backend only checks the language, without a language model, and reports a refusal through the normal preparation error path.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Authoritative provider inputs, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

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

## Checklist

- [ ] Add a language check without a language model in `backend/core/logic/prompt_language.py`. Keep quoted text, H3 dialogue, known names and marked names in their own language.
- [ ] Tell the agent in the skills to write prompts, negative prompts and scene descriptions for local models in English, and how to keep film text literal.

## Edge cases

| Case | Behaviour |
|---|---|
| Instructions in another language | Refuse before dispatch and name the words to translate. |
| Name that is not in the library | Accept it when it is marked `<name>…</name>`, and remove the mark. |
| One or two short words in another Latin-script language | May pass, because English prompts borrow such words. |

## Definition of Done

- [ ] Tests accept English instructions with film text in any language, refuse other instructions, and name the words to translate. The skills tell the agent to write local model instructions in English.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
