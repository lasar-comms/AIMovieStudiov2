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

Apply the approved film look automatically to every frame and clip generation when the film has one. Ensure final prompts sent to local models are in English. The agent continues speaking to the director in the director's language. Roadmap decision D6 establishes English for stage documents and the film's language for spoken lines. Spoken lines, proper names and text intended to appear in the frame retain their original wording as film content. All instructions to local models, including instructions added by the studio, are in English.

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
**I want** to describe a shot in my language for a local model
**So that** I can work naturally without translating generation instructions myself.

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

**Given** the Director requests a local generation and the shot description or studio-added guidance contains non-English instructions
**When** the studio prepares the final prompt
**Then** the local model receives English throughout the instructions, including all studio additions, while the shot intent, approved look and literal wording of spoken lines, proper names and text intended to appear in the frame are preserved.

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
**Then** generation can proceed without an added look or manual conversion. If the model is local, all generation instructions are still in English.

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
