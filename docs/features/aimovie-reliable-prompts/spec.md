---
status: Draft
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
---

# Spec — aimovie-reliable-prompts

[Glossary](./CONTEXT.md). Sources: [Roadmap, step 2](../../roadmap.md) and [Idea brief, sections 6–8](../../idea-brief.md).

## 1. Context

Directors approve a look for a film. The studio records it, while the agent currently has to carry it into generation prompts. A local model can also receive non-English text when the studio adds the scene description to an English prompt.

The roadmap makes consistent application of the approved look a prerequisite for sharing a look across a series. This step covers individual films.

Apply the approved film look automatically to every frame and clip generation when the film has one. Ensure final prompts sent to local models are in English. The agent continues speaking to the director in the director's language. Roadmap decision D6 establishes English for stage documents and the film's language for spoken lines. Spoken lines, proper names and text intended to appear in the frame retain their original wording as film content. All instructions to local models, including instructions added by the studio, are in English. The agent writes them in English. This includes the visual text of the approved look, which the agent explains to the Director in their language. The studio does not translate, and in its own window the Director writes instructions for a local model in English.

## 2. Goals

- Apply the film's approved look consistently across frame and clip generation.
- Keep instructions sent to local models in English after the studio adds its own prompt content.

## 3. Non-goals

- Series look inheritance belongs to the series feature.
- Reviewing generated images and takes for quality belongs to the quality check feature.
- Producing stage documents belongs to the stage documents feature.

## 4. User stories

### US-01: Apply the look to frames

**As a** Director
**I want** to generate a frame with the approved look applied automatically
**So that** I can concentrate on the shot.

### US-02: Carry the look into clips

**As a** Director
**I want** to generate a clip with the same approved look
**So that** my motion work follows the film’s visual direction.

### US-03: Describe shots in my language

**As a** Director
**I want** to describe a shot to the agent in my language for a local model
**So that** the agent passes my idea to the model in English and I keep working in my language.

### US-04: Recover from prompt preparation failure

**As a** Director
**I want** to see why a generation cannot start
**So that** I know what to correct before trying again.

### US-05: Keep film looks isolated

**As a** Director
**I want** to use only the approved look from the film I am working on
**So that** a different film’s visual decisions cannot leak into this one.

## 5. Acceptance criteria

### AC-01 (US-01) — happy path

**Given** the Director has approved the film look
**When** the Director generates or regenerates a frame
**Then** the final prompt includes the approved look without the Director repeating it.

### AC-02 (US-02) — happy path

**Given** the Director has approved the film look
**When** the Director generates or regenerates a clip
**Then** the final prompt includes the approved look and retains the requested shot action.

### AC-03 (US-03) — domain invariant

**Given** the Director asks the agent for a local generation in any language
**When** the agent requests it and the studio prepares the final prompt
**Then** the agent supplies the instructions in English and the local model receives English throughout, including all studio additions, with spoken lines, proper names and text intended to appear in the frame in their literal wording. If any instruction is not in English, the studio refuses the request and names the words to translate.

### AC-04 (US-04) — error

**Given** the studio cannot prepare a final prompt that includes the existing approved look or meets the English instruction requirement for a local model
**When** the Director requests that generation
**Then** no model job starts, the studio does not switch models automatically, and the Director receives the reason and instructions for trying again through the normal generation action. A retry prepares the final prompt anew using the inputs in effect for that retry.

### AC-05 (US-05) — authorization

**Given** a generation request explicitly references an approved look from a different film that the Director cannot access
**When** the studio prepares the generation
**Then** the studio rejects the request before a model job starts and does not disclose the other film’s look.

### AC-06 (US-05) — cross-context

**Given** two films have different approved looks
**When** the Director switches between those films and generates in each
**Then** each final prompt uses its own film’s approved look.

### AC-07 (US-05) — domain invariant

**Given** the Director can access two films with distinct approved looks
**When** a generation request explicitly references the other film's approved look as a source
**Then** the studio rejects the request before a model job starts and explains that generation can only use the current film's approved look. A mention in ordinary shot text alone does not count as a source reference.

### AC-08 (US-03) — compatibility

**Given** a new or existing film has no approved look and its current stage already permits generation
**When** the Director generates or regenerates a frame or clip
**Then** generation can proceed without an added look. If the model is local, all generation instructions must still be in English.

### AC-09 (US-01, US-02) — conflicting visual instructions

**Given** shot instructions conflict with the film's approved look
**When** the Director generates or regenerates a frame or clip
**Then** the final prompt follows the approved look for visual style and preserves the shot's requested subjects and action.

### AC-10 (US-05) — queued generation

**Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
**When** the queued generation runs
**Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.

## 6. Non-functional requirements

| Aspect | Target | Measurement |
|---|---|---|
| Generation coverage | 100% of existing supported entry points and provider routes for new and repeated frame and clip generation | Enumerate the supported paths at release and check that each eligible path applies the approved look. Check final instruction language on every local-model path. |
| Film isolation | 0 uses of another film's look across the isolation scenarios | Two-film release checks with distinct looks |

## 6.1 Security / privacy

- **Data classification:** Internal. Unreleased film descriptions and approved looks may contain private production material.
- **Personal data touched:** Existing shot text may mention people. The feature adds no dedicated personal data fields.
- **AuthZ/AuthN impact:** Existing project access governs generation and use of the approved look.
- **Abuse cases:** Deny unauthorized use of a film's look and conceal its contents. Treat shot text as generation content and preserve project access decisions. Prevent reuse of a prior film's look after switching films.
- **Processing boundary:** Preparing a final prompt for a local model must not send film material to any new external service.
- **Security review:** N/A. The feature uses existing project access and adds no new audience for film material.

## 7. Metrics / KPIs

- **Automatic look inclusion.** Baseline: manual inclusion per the idea brief. Target: every supported path with an approved look includes it at release.
- **English final instructions for local models.** Baseline: mixed-language input path documented in the idea brief. Target: every supported local-model path delivers English generation instructions for mixed-language inputs at release.
- **Actionable prompt preparation failures.** Baseline: measure current behavior by running the release failure scenarios before implementation. Target: every tested failure starts zero jobs and presents a reason and retry action at release.

## 8. Open questions

<!-- N/A: All clarification findings resolved. -->

## Test plan

### AC coverage

| AC (spec.md §5) | Test name | Level | Expected outcome |
|---|---|---|---|
| AC-01 | frame generation applies the effective film look | e2e-through-UI + contract | In SCR-02, generate and regenerate from the storyboard without repeating the approved look. Both requests show normal progress and results, and the final model inputs include the look. |
| AC-02 | clip generation applies the look and keeps the shot action | e2e-through-UI + contract | In SCR-03, generate a take and repeat generation from the existing controls. Final inputs keep the approved look and the requested motion and action, including for long-take children where applicable. |
| AC-03 | local model receives English instructions and exact film text | integration + contract + e2e-through-UI | Submit English instructions with film text in another language through the agent, SCR-02 and SCR-03. At actual local model submission, all instruction slots are English, including negative, studio-added and workflow text. Shot intent and the look survive, and dialogue, names and on-screen text match the source exactly. |
| AC-04 | preparation failure stops generation and retry reads current inputs | integration + component + e2e-through-UI | An unreadable approval or unverifiable local prompt, including in a later long-take unit, produces zero model starts and no model substitution. SCR-02 and SCR-03 show the safe reason beside the initiating action and retain the form and model. Correct inputs and retry through the same action. The new request prepares from the current inputs and approval. A second refusal shows its own reason. |
| AC-05 | unverified foreign look reference is rejected privately | contract + component | The request stops before dispatch and before reading the foreign look. The response and workspace feedback use the same safe rejection whether the referenced approval exists or is absent, without revealing identifying details or look text. |
| AC-06 | switching films selects the current film look | e2e-through-UI | Generate in film A, switch to film B through SCR-01, generate, then switch back and generate again. Final inputs and result placement follow A, B, A, with each request using only its owning film's approval. |
| AC-07 | accessible foreign look source is rejected | contract + component | With trusted access evidence for both films, explicitly select the other film as the look source. The request stops before model startup and the originating workspace explains the current-film rule. |
| AC-07 | ordinary shot prose can mention another film | contract | Use the same foreign film mention in shot prose with the explicit source field absent. The request proceeds with the current film's look. |
| AC-08 | permitted generation works for films without an approved look | integration | For new and existing films at a stage that permits generation, generate and regenerate a frame and clip without migration or look injection. Local routes still receive English instructions. |
| AC-09 | approved style resolves conflicts and preserves subjects and action | unit + contract | For frame and clip requests, including regeneration, explicit conflicting shot style gives way to the approved style in the final submitted text. The requested subjects and action survive. |
| AC-10 | queued work retains its film and approval while regeneration uses current state | integration + contract + e2e-through-UI | Hold admitted frame and clip work before dispatch. Change the effective approval and switch films through SCR-01, exercising each change alone and together. Release the job and check the original film, approval and prepared inputs at dispatch. Independently regenerate in each selected film and check its current approval. Progress and results stay with the originating film and shot. |
| AC-10 | delayed job feedback stays with the originating workspace | component | Exercise progress, completion, terminal failure and, for a recoverable long take, the partial result. SCR-02 and SCR-03 show feedback for the originating job and film. SCR-03 shows the completed segment count beside the playable partial result. |

The browser flows follow [UX flows US-01–US-05](./ux-flows.md#flows). The component checks use the preparation, foreign-source and delayed-job states in [Screens SCR-02 and SCR-03](./screens.md#screens). Inspect the final payload or effective workflow text where the selected model actually consumes it.

### Edge cases / error paths

| AC | Test name | Level | Expected outcome |
|---|---|---|---|
| AC-03, AC-04 | instructions in another language are refused safely | integration | Submit instructions in another language, including in studio-added text, and instructions exceeding the selected limit. Each request stops with safe retry guidance before any model starts. The refusal names the words to translate. The check sends no film material to an external service. |
| AC-04 | malformed approval differs from an absent approval | integration | An invalid, unreadable or mismatched approval record stops generation with retry guidance. A genuinely absent approval follows AC-08 when the stage permits generation. |
| AC-05, AC-07 | missing film or malformed source is refused before dispatch | contract | An unresolved target or invalid explicit source receives safe feedback with zero model starts and no disclosure of another film's approval. |
| AC-05 | private look stays outside public project and media responses | contract | Verify that regular project responses, media enumeration and public asset serving exclude the private approval record. |
| AC-06, AC-10 | approval sync preserves the correct effective revision | e2e-through-UI | Through the guided approval flow, seed a confirmed look and attempt an update whose sync fails. Generation from the workspace still uses the last committed look. Reconcile the pending approval and generate again with the newly confirmed look. |
| AC-10 | repeated polls and eligible retries reuse the admitted work | integration + contract | Concurrent polls claim each child attempt once. An eligible segment retry reuses the prepared text and pinned destination with a fresh seed. An ambiguous submit does not trigger duplicate dispatch. If the pinned destination becomes unavailable or the retry is exhausted, report the terminal outcome and retain any recoverable partial clip under the original film. |

### Test data

- Start the real studio service with a temporary project and journal store and its real process-local job state. For integration coverage, use synthetic projects, shots and takes. Capture submitted input at a deterministic test destination for repeatability. Before release, qualify the actual local workflow and enabled provider variants at their effective model inputs using synthetic film material.
- Seed dated and legacy film identities, two distinct look texts, absent approval, and committed and pending revisions. Use unambiguous, tagged and unmarked multilingual fixtures with dialogue, names, signage and model control tokens. Include missing or mismatched identity, duplicate journals, stale or conflicting revisions, lost acknowledgement and a deleted and recreated project ID in the approval and queue fixtures. Use the existing trusted access evidence for the accessible-film branch and exercise the generic branch when that evidence is absent.
- Use fresh film fixtures and reset captured submissions per test. For queue cases, control the point between admission and dispatch and drain or cancel pending work at teardown. Stop the isolated service and remove its temporary store at suite teardown.

### NFR validation (load)

These workloads measure correctness under repeated requests. The submission rates pace the scenarios. The release thresholds come from §6.

| §6 target | Workload | Metric and passing threshold |
|---|---|---|
| Generation coverage | Run the eligible entries in the release inventory at one scenario every five seconds for five seconds per entry, with a minimum 60-second run and repeated entries to fill that minimum. Drain admitted work before evaluating. Include frame and clip generation and regeneration, hosted and local routes, variations, angles, takes and retakes, long-take segments and keyframes, enhancement and supported custom workflows. Classify textless transformations separately. | Verified eligible entries divided by all eligible entries equals 100%. Each verified entry applies the look, preserves the required content and, for local routes, supplies English instructions in every effective slot. An opaque eligible path leaves the matrix below target. |
| Film isolation | Run one two-film scenario every ten seconds for two minutes on the isolated service. Rotate film switching, both explicit foreign-source rejection branches, and an approval change while frame or clip work is held before dispatch. Drain work and inspect the actual submissions. | Zero uses of another film's look across all isolation scenarios. Explicit foreign-source refusals start zero jobs. |

### CI placement

- On every PR, run unit, component and contract checks and the real temporary-store integration cases that can run without a model installation.
- Before release, run the browser flows, the language and workflow checks, and both workloads. Record evidence for each supported route in the release inventory and block qualification when a supported path has no verified model-bound input.
