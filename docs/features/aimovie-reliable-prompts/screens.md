---
status: draft
feature_size: "S"
tool: code
updated_at: "2026-12-31"
---

# Screens — aimovie-reliable-prompts

## Source

- Inline wireframes in code mode. The repository has no `docs/design-system.md`; the reuse inventory below comes from the Studio source.
- Screen inventory from [UX flows](./ux-flows.md#screen-inventory). State derivation uses [spec §5](./spec.md#5-acceptance-criteria), [SAD §6](./sad.md#6-runtime-view), the [draft HTTP responses](./contracts/openapi.yaml), and [async status transitions](./contracts/events.md).
- Size S, route quick, desktop-first. The Director confirmed all three screen treatments. Approval synchronisation in SAD F6 surfaces through the [guided CLI](./contracts/cli.md#guided-look-approval).
- HTTP names below identify user-visible outcomes. Transport replay and response-envelope migration are open under [API-01 and API-03](./contracts/api-sync-report.md#open-questions).

### Component inventory

Paths are relative to `frontend/src`. Inline elements belong to their named components.

| Existing component | Path and elements to reuse |
|---|---|
| ProjectsPage | `app/projects/page.tsx` · project links, shimmer, empty message, load alert and Try Again |
| ShotComposer | `components/shots/ShotComposer.tsx` · shot list, frame tiles, regeneration action, progress and alert |
| ShotCreatePanel | `components/shots/ShotCreatePanel.tsx` · shot form, Create & Generate action, progress and alert |
| ShotDetail | `components/shots/ShotDetail.tsx` · prompt editor, Generate Frame, preview, progress and alert |
| VariationPanel, MultiAnglePanel | `components/shots/VariationPanel.tsx`, `components/shots/MultiAnglePanel.tsx` · frame variants, per-action progress and error regions |
| CameraDirector | `components/camera/CameraDirector.tsx` · motion prompt, Generate Take, Generate Long Take, job progress, result player, Takes and error region |
| RetakePanel | `components/shots/RetakePanel.tsx` · retake range and prompt, Generate Retake, progress and error |
| ModelSelector | `components/shared/ModelSelector.tsx` · existing model selection where offered |

## Screens

### SCR-01 — Projects

| State | Trigger / condition and presentation | Components | Source-ref |
|---|---|---|---|
| default | Open or switch films by selecting the film's link. The destination opens that film's workspace. A subsequent generation uses that film's effective approval. | ProjectsPage | P1 · UX US-05 I1–I2, AC-06, F5 |
| loading | The project list is loading. Show its existing loading status and shimmer. | ProjectsPage | P2 · existing project list |
| empty | Loading completed with an empty project list. Show the existing empty message and project creation entry. | ProjectsPage | P3 · existing project list |
| error | A project list load fails. Show the existing alert and Try Again to reload the list. | ProjectsPage | P4 · existing project list |
| success | N/A: selecting a project leads directly to its workspace. | ProjectsPage | P1 · UX US-05 |
| validation | N/A: switching films uses existing links. Generation validation appears in the originating workspace. | ProjectsPage | P1 · F5 |

```text
P1  Projects          [Film A →] [Film B →]
P2  Projects          Loading projects…  [shimmer]
P3  Projects          No projects yet    [New Project]
P4  Projects          Couldn’t load your projects. [Try Again]
```

When a Director switches films, the new workspace shows the selected film's content. Any prior request stays associated with the film and shot that started it (AC-10, F5).

### SCR-02 — Storyboard

| State | Trigger / condition and presentation | Components | Source-ref |
|---|---|---|---|
| default | Open the storyboard or select a shot. Keep the current film, shot controls, source description and model selection visible in their current locations. Use the existing frame, regeneration, variation and angle actions. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel, ModelSelector | S1 · UX US-01, F1 |
| empty | The current storyboard has no shots. Show the existing empty message and scene/shot guidance. | ShotComposer | S2 · existing storyboard |
| loading | During submission use the initiating action's busy state. After admission show normal queue/generation progress for the original job. Approved-look, permitted no-look and verified local preparation all enter the same state. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel | S3 · AC-01, AC-03, AC-08–10, F1, F3, F5 |
| success | Show the generated frame, variation or angle output in the existing result area for its owning shot and film. | ShotComposer, ShotDetail, VariationPanel, MultiAnglePanel | S4 · AC-01, AC-06, AC-08–10, F1, F5 |
| validation | Invalid request inputs or model selection (`generation.invalid_request`, HTTP 400/422). Show the safe reason and direct the Director to correct relevant inputs or select an available model before using the same action again. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel, ModelSelector | S5 · HTTP InvalidGenerationRequest / InvalidGenerationInput, API-03 |
| error · preparation | Required look, English instructions, or preservation of literal text cannot be verified (`generation.prompt_preparation_failed`, HTTP 422). Explain the safe cause, keep entered inputs and selected model, and name the existing action to retry. A repeated failure shows the reason returned for that attempt. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel | S5 · AC-03–04, F1, F3–F4, HTTP InvalidGenerationInput |
| error · foreign look source | Explicit foreign source is rejected before dispatch (HTTP 403). With unverified access, show a generic rejection. With trusted access, explain that generation uses the current film's approved look. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel | S5 · AC-05, AC-07, F5, HTTP ForeignLookSource |
| error · unavailable target or admitted job | Show a safe message if the generation target cannot be resolved (HTTP 404 where declared), a status check fails (HTTP 400 where declared), or the admitted job fails. Keep the error next to the action that started it. Preserve existing angle results where some angles succeeded. | ShotComposer, ShotCreatePanel, ShotDetail, VariationPanel, MultiAnglePanel | S5/S6 · F5, HTTP GenerationTargetNotFound / InvalidGenerationRequest and frame/angle status responses |

```text
S1  [Film / shot]   [Shot description] [Model]   [Generate Frame]
S2  Storyboard      No shots yet                [Existing scene/shot guidance]
S3  [Film / shot]   [Shot description] [Model]   [Working… / existing progress]
S4  [Film / shot]   [Shot description] [Model]   [Generate Frame]  [Frame preview]
S5  [Film / shot]   [Shot description] [Model]   [Generate Frame]
                    [Safe reason and next action beside the control]
S6  [Film / shot]   [Angle results]   [Existing angle failure message]
```

The storyboard retains its existing generation entry points, including Create & Generate, shot-list regeneration, Generate Frame, Generate Variation and Generate Angles. The wireframe uses Generate Frame as the example action.

### SCR-03 — Clip workspace

| State | Trigger / condition and presentation | Components | Source-ref |
|---|---|---|---|
| default | Open Camera in the current film's inspector for takes and long takes, or the selected shot's retake panel for retakes. Show the shot or existing freestyle context, motion description, model and applicable take controls. | CameraDirector, RetakePanel, ModelSelector | C1 · UX US-02, F2 |
| empty | N/A: absence of a selected shot uses the existing freestyle controls. Absence of an approved look uses the ordinary generation path where the stage permits it. | CameraDirector | C1 · existing freestyle mode, AC-08, F2 |
| loading | During submission use the originating action's busy state. After admission show the existing clip or segment progress for the original job, including while an eligible long-take segment retries. | CameraDirector, RetakePanel | C2 · AC-02–03, AC-08–10, F2–F3, F5 and async transitions |
| success | Show the completed preview and existing take entry in the owning film and shot. | CameraDirector, RetakePanel | C3 · AC-02, AC-06, AC-08–10, F2, F5 |
| validation | Existing required clip inputs or model selection are invalid (`generation.invalid_request`, HTTP 400/422). Explain which selection or input needs attention and let the Director use the same action again. | CameraDirector, RetakePanel, ModelSelector | C4 · HTTP InvalidGenerationRequest / InvalidGenerationInput, API-03 |
| error · preparation | Required look or local instructions cannot be verified, or a needed keyframe or segment fails preflight (HTTP 422). Give the safe reason near the initiating action, retain the form and model, and name the normal retry action. A repeated refusal shows the current reason. | CameraDirector, RetakePanel | C4 · AC-03–04, F2–F4, HTTP InvalidGenerationInput |
| error · foreign look source | Explicit foreign source is rejected before dispatch (HTTP 403). Show the generic rejection when access is unverified and the current-film rule when access is trusted. | CameraDirector, RetakePanel | C4 · AC-05, AC-07, F5, HTTP ForeignLookSource |
| error · unavailable target or admitted job | Show safe feedback for an unresolved film object or missing job (HTTP 404 where declared), a status check failure (HTTP 400 where declared), or a terminal clip failure. For an exhausted long-take retry or unavailable destination, stop progression and show the terminal result from the original job. | CameraDirector, RetakePanel | C4 · F5, HTTP GenerationTargetNotFound / InvalidGenerationRequest, clip and long-take status responses |
| error · partial long take | The original job reports `partial_failure` with a recovered clip. Show the terminal warning and segment count beside the playable partial result in its owning film. | CameraDirector | C5 · AC-10, F5, HTTP 200 long-take status, `generation.job_terminated.v1` |

```text
C1  [Film / shot]   [Motion description] [Model] [Generate Take]
C2  [Film / shot]   [Working… / existing progress, e.g. segment 2 of 4]
C3  [Film / shot]   [Take preview]  [Takes]
C4  [Film / shot]   [Motion description] [Model] [Generate Take]
                    [Safe reason and next action beside the control]
C5  [Film / shot]   [Partial take player]
                    [Partial failure · completed segment count and safe reason]
```

Use the same feedback placement for Generate Take, Generate Long Take and Generate Retake, including repeated generation from existing controls.

### Shared workspace behavior

- Keep preparation feedback within the initiating editor and announce the reason through its existing feedback container, with alert semantics. Use existing progress feedback after admission. Preparation refusal creates zero jobs and keeps the requested model. A Director-initiated retry sends current inputs and gets a fresh preparation. A polling failure stays associated with the existing job and may report that the result could still be processing.
- For an explicit foreign source with unverified access, show “The look source cannot be used.” and ask the Director to use the normal action within the current film. With trusted access, show “Generation uses the current film’s approved look.” The message contains no foreign approval text or identifying details in the unverified branch. Ordinary mentions in shot prose proceed through normal preparation.
- For a local model the Director writes instructions in English or asks the agent. A refusal names the words to translate. Effective look, style precedence, English model instructions and literal text restoration are verified at the model boundary. Existing progress and result views also serve requests that may proceed without an approved look.
- Bind progress, errors and results to the original film and shot. A later request uses the film and effective approval in effect for that later request.

## New components

None. The screens reuse the Studio components and their existing feedback regions.
