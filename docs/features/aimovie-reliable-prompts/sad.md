---
status: Draft
owner: "Tech Lead"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
target_surfaces: [backend-service, web-frontend, cli]
---

# Software Architecture Document — aimovie-reliable-prompts

Inputs are the [specification](./spec.md), [UX flows](./ux-flows.md), [glossary](./CONTEXT.md), and [idea brief](../../idea-brief.md).

## 1. Introduction and goals

The Director can generate or regenerate a frame or clip without restating the approved look. For a local model, the complete instructions are in English and literal film text remains intact. Preparation errors explain how to continue through the standard generation action.

| Priority | Quality goal |
|---|---|
| 1 | Apply project look and local prompt rules on every supported generation path. |
| 2 | Isolate film looks and keep queued work tied to its request. |
| 3 | Block invalid preparation before generation and enable a deliberate retry. |

| Stakeholder | Interest |
|---|---|
| Director | Keep visual intent and literal film text intact across generation and retry. |

The Tech Lead owns architecture approval.

**Confirmed scope of AC-01, AC-02, AC-04 and AC-10.** A look becomes effective for generation when the studio confirms synchronisation. While a revision is pending, use the last successfully synced look when present. Otherwise apply the normal no-look rule in AC-08, subject to the existing stage guard. A legacy combined description must yield an unambiguous record of already approved visual text or go back to the Director for confirmation.

## 2. Constraints

- **Technical.** The current backend uses Python 3.11 in Docker, FastAPI and Pydantic. The web app uses Next.js 14.2.21 and React 18.3.1. The agent commands use the repository's Node.js gateway. The studio stores project metadata and shot records in its file vault. See [backend Dockerfile](../../../backend/Dockerfile), [dependencies](../../../backend/requirements.txt) and [web manifest](../../../frontend/package.json).
- **Organisational.** Size S and route quick. This delivery covers individual films. Series inheritance and quality review have separate roadmap steps.
- **Conventions.** Use the existing gateway for agent-initiated writes. The approved look is optional for existing films and generation still follows stage guards. The Director's normal frame and clip actions remain the entry points. See [repository instructions](../../../AGENTS.md) and [UX flows](./ux-flows.md).
- **External processing.** Film material for local prompt preparation cannot go to a new external service. Current non-local generation uses the selected provider and retains its existing consent rules. No new deployment or manual conversion for existing films is planned.

## 3. Context and scope

The Director approves the film's look through the existing guided workflow and requests generation through the studio or agent gateway. Studio services prepare prompts and invoke the chosen generation destination.

<!-- brownfield: explorer inspected shot, generic generation and render routes, project metadata, journal approval and model drivers. -->

| Actor or system | Interaction |
|---|---|
| Director | Approves a look, requests generation and resolves preparation failures. |
| ComfyUI | Receives prepared local image and video workflows. |
| Existing hosted generation providers | Run requests already authorised for the chosen provider. |

```mermaid
C4Context
    title Reliable prompts - System Context
    Person(director, "Director", "Approves the look and requests generation")
    System(studio, "AI Movie Studio 2", "Stores film context and prepares generation")
    System_Ext(comfy, "ComfyUI", "Runs local generation workflows")
    System_Ext(hosted, "Hosted generation providers", "Run selected hosted image and video generation")
    Rel(director, studio, "Approves look and requests generation")
    Rel(studio, comfy, "Submits prepared local workflows")
    Rel(studio, hosted, "Submits authorised hosted requests")
```

## 4. Solution strategy

1. **Target surfaces.** Extend the existing backend service, web frontend and CLI. The Next.js web app keeps its current client-side interaction and API calls in the storyboard and clip workspace (SCR-02 and SCR-03). It renders preparation errors and retry guidance in the originating workspace. The CLI uses the existing gateway for synchronising approval and sending film context on film-bound generation. There is no new navigation model. See [ADR 0001](./adr/0001-store-approved-look-in-project-metadata.md).
2. **Project-owned generation look.** Keep an optional, revisioned approved-look record as private project metadata in a dedicated file excluded from static serving. Generation reads this record by the resolved project identity. Carry a distinct Director-approved visual text for new approvals. Treat a legacy combined idea description as approval evidence and require Director confirmation for a separate look if no unambiguous approved visual text exists. Never infer an approved look by pulling text from another project.
3. **Shared preparation before dispatch.** One backend pipeline resolves and freezes the film, its approved look, the selected model and the effective prompt inputs for each admitted request. It consumes route and driver contributions before the last instruction check. Local language preparation runs in the studio environment and preserves literal spans separately from instructions. A failed check prevents dispatch. Long-take children are all prepared before the first child job starts. See [ADR 0002](./adr/0002-prepare-and-freeze-prompts-before-dispatch.md).

## 5. Building block view

Keep validation and route mapping at the existing backend entry points, shared preparation in backend logic, and model-specific prompt assembly close to the driver. A driver exposes its prompt contributions and text slots before final preparation, then uses the prepared values at submission. In ComfyUI this includes camera text augmentation and workflow text nodes. Move or qualify every supported prompt rewrite before model submission. This includes built-in LTX IA2V enhancement and supported custom workflow variants. An unverifiable supported path blocks release readiness. Provider adapters reserve prompt fields against `extra_params` overrides. Keep non-language model control tokens separate from literal film text. Textless transformations are distinct from model-backed prompt generation and need explicit classification in the release path inventory.

Existing job tracking is process-local for delayed long-take work. Keep the prepared bundle with that work. Reuse job sequencing, with one admission per child even when status checks or internal retries overlap. Classify the selected execution destination from backend registry and configuration. A ComfyUI URL does not establish that a new prompt-preparation service is trusted.

| Location | Responsibility |
|---|---|
| `backend/api/routes_projects.py` and project metadata handling | Project-scoped approval synchronisation and lookup. Resolve the film by project ID and creation identity and use a separate private record. |
| `backend/api/routes_shots.py` | Frame and repeat, variation, camera-angle generation when model-backed, clip, retake, and long-take segments and prompt-only keyframes. |
| `backend/api/routes_generate.py`, `backend/api/routes_render.py` | Generic image and video entry points. Use resolved project context for film-bound requests. A standalone request without film ownership has no project look. Apply the local instruction rule wherever these paths generate frames or clips for a local model. |
| `backend/core/logic/` and `backend/core/drivers/` | Shared preparation and route/provider adapters. Inspect effective main and negative instructions, keyframe and segment prompts, and provider-specific workflow text slots. |
| `frontend/src/` | Existing studio actions show generation progress or preparation feedback. Reuse current film and shot selection. |
| `.agents/skills/aimovie-guide/`, `.agents/skills/aimovie-cli/` | Guided approval supplies approved visual text and its revision. CLI generation forwards project context when already known and uses existing gateway rules. |

```mermaid
C4Container
    title Reliable prompts - Containers
    Person(director, "Director")
    Container_Boundary(studio, "AI Movie Studio 2") {
        Container(web, "Studio web app", "Next.js and React", "Storyboard and clip workspace")
        Container(cli, "Studio CLI and gateway", "Node.js", "Guided approval and film generation")
        Container(api, "Studio API", "FastAPI", "Project lookup and prompt preparation")
        ContainerDb(vault, "Project vault", "Project and shot files", "Generation records and private look metadata")
        ContainerDb(journal, "Film journal", "Per-user files", "Guided approval and sync status")
    }
    System_Ext(comfy, "ComfyUI", "Local image and video execution")
    System_Ext(hosted, "Hosted generation providers", "Existing hosted model execution")
    Rel(director, web, "Works on frames and clips")
    Rel(director, cli, "Approves the look and requests agent generation")
    Rel(web, api, "Requests generation and reads result")
    Rel(cli, api, "Synchronises approval and requests generation")
    Rel(api, vault, "Resolves identity and reads or updates film metadata")
    Rel(cli, journal, "Tracks approval and sync status")
    Rel(api, comfy, "Submits prepared local workflows")
    Rel(api, hosted, "Submits authorised hosted requests")
```

## 6. Runtime view

The submission path checks the current film and stage, then freezes the project approval and the selected generation model. Preparation precedes model dispatch. This seed covers the shared boundary. Detailed SCR-aligned scenarios belong in the next stage.

```mermaid
sequenceDiagram
    actor Director
    participant Web as Studio web app
    participant API as Studio API
    participant Vault as Project vault
    participant Local as ComfyUI
    Director->>Web: Generate or regenerate a frame or clip
    Web->>API: Request generation for this project and shot
    API->>Vault: Resolve film identity and read current look
    Vault-->>API: Film identity and optional approval
    API->>API: Bind request and prepare effective model instructions
    alt Preparation fails or explicit foreign source is supplied
        API-->>Web: Return safe reason and normal retry guidance
        Web-->>Director: Show preparation failure
    else All generation units are ready
        API->>Local: Submit frozen workflow inputs for the selected local model
        Local-->>API: Return generation job reference
        API-->>Web: Return job reference
        Web-->>Director: Show normal generation progress
    end
```

Generation permitted without an approved look omits the look component. A separate retry resolves current inputs anew. Provider retries and future long-take children of an admitted request reuse that request's prepared input. An explicit source reference to another film blocks before reading a foreign look or creating a model job.

## 7. Deployment view

The rollout reuses the existing Studio API, web app, CLI, vault and configured generation destinations. Put approved-look files under a server-private namespace within the existing persistent volume and deny that namespace through the static asset boundary. Preserve existing public media paths. The default Compose deployment uses loopback access.

A locally installed language adapter will be qualified in the existing studio environment. No reusable text translator was located in the current stack. The selected implementation must have a readiness check. Release validation must establish that it can resolve the representative multilingual cases in §10. A missing local preparation capability fails requests that need it before model dispatch and explains how to recover.

## 8. Crosscutting concepts

| Concept | Convention | Source |
|---|---|---|
| Project identity | Resolve from trusted project and shot records. For an explicit source reference compare the film identity before reading look content. Requests cannot override authoritative project metadata with look text or an unrelated project ID. | Spec AC-05–07, ADR 0001 |
| Existing access boundary | The current backend assumes a trusted single vault operator and has no per-film ACL. The gateway guard is an accidental-bypass guard. Never use it as proof of access. For any foreign source, use a generic rejection without reading its contents or confirming its presence. Use an access-specific explanation only where access is established by an existing trusted boundary. The private approval file is excluded from static serving and normal project responses. | Spec AC-05 and AC-07 |
| Language and visual precedence | Assemble all effective text with the approved look governing conflicting style instructions. Preserve action and subjects. Capture literal text from structured or tagged input when available. Protect explicit dialogue and signage spans, proper names and model control tokens before local rewriting and restore them exactly. Cover unmarked input in qualification and fail with retry guidance when fabricating, translating or losing literal text cannot be ruled out. Treat existing H3 dialogue labels as input structure and preserve the dialogue language. Local instructions are English, including negative or driver-added guidance wherever used. | Spec AC-03 and AC-09 |
| Queue binding | Freeze resolved film identity, approval revision, selected model and prepared prompt bundle once per admitted request. Keep the snapshot in the existing job representation where delayed work needs it. Pin each child destination and validated workflow version and text slots, including a separately chosen keyframe driver. Fail that dispatch safely if the pinned destination or workflow is unavailable. Bind generated assets and seeds later without changing prepared text. | Spec AC-10, ADR 0002 |
| Feedback | Reuse current error channels with a safe reason and normal retry guidance. No automatic provider substitution for prompt preparation errors. | UX US-04 |
| Privacy and observability | Report path, preparation outcome and failure class without logging raw film material or exposing foreign look data. Apply redaction to existing raw prompt logs on these paths, including long-take keyframes. Reuse existing provider consent and routing. | Spec §6.1 |
| Approval retries | Call the studio synchronisation through the gateway with an approval revision. A repeat can complete with the same approved record, while an older revision cannot overwrite a newer one. Report partial failure at approval and reconcile before treating the new look as synced. The last successfully synced revision remains effective during a pending sync. | ADR 0001 |

## 9. Architecture decisions

| # | Title | Status | Section |
|---|---|---|---|
| 0001 | [Store the approved look in project metadata](./adr/0001-store-approved-look-in-project-metadata.md) | Accepted | §4 |
| 0002 | [Prepare and freeze prompts before dispatch](./adr/0002-prepare-and-freeze-prompts-before-dispatch.md) | Accepted | §4 |

## 10. Quality requirements

### QG-1 — Generation coverage

- **When** supported routes generate or regenerate frames or clips, including requests with non-English shot or studio inputs.
- **Then** coverage is **100% of existing supported entry points and provider routes for new and repeated frame and clip generation**.
- **How verify** enumerate the existing entry points and provider routes at release. Inspect effective inputs at the model boundary, checking look precedence, preserved film text, English local instructions and unchanged shot intent. Include frames, motion, variations, retakes, long-take children, built-in enhancement and the supported custom workflow variants.

### QG-2 — Film isolation

- **When** the Director switches films, submits an explicit foreign look reference, or changes approval while a request waits.
- **Then** there are **0 uses of another film's look across the isolation scenarios**.
- **How verify** use two films with distinct looks. Test both foreign-source checks, private file access through static serving and a switch during queued work. Verify that a fresh regeneration uses the current approval.

### QG-3 — Recoverability before dispatch

- **When** preparation cannot include a required approved look or produce compliant English instructions.
- **Then** the measured release target is **every tested failure starts zero jobs and presents a reason and retry action at release**, from spec §7.
- **How verify** inject a preparation failure, including in a later unit of a long take. Assert zero jobs start, verify normal retry guidance and submit again after correcting the inputs. Observe fresh preparation and no automatic model switch.

## 11. Risks and technical debt

| Risk / debt | Severity | Mitigation | Owner |
|---|---|---|---|
| Driver contributes instructions after validation | High | Trace effective positive and negative workflow values at actual submission. Include all enumerated routes and provider variants in release evidence. | Backend |
| Journal approval and server metadata diverge | Medium | Key sync to project identity and approval revision. Return partial failure and retry idempotently. Cover concurrent approval and generation. | Tech Lead |
| Local language preparation misses mixed-language instructions or modifies literal text | High | Prove the selected local adapter with mixed-language fixtures and explicit literal spans before completing the generation changes. Fail closed when preparation cannot satisfy the rule. | Backend |
| Legacy journal contains a combined idea and look | Medium | Reuse exact approved visual text when available. Otherwise let the Director identify and approve the visual text through the existing guided workflow. Existing generation remains usable while there is no approved look in the studio. | Tech Lead |

## 12. Glossary

See the canonical [feature glossary](./CONTEXT.md) for Director, Approved look, Frame, Clip, Final prompt and Local model.

| Term | Meaning |
|---|---|
| Approval revision | The version of a Director-approved look for the resolved project identity. |
| Prepared prompt bundle | The effective instruction inputs bound to a single admitted generation request and its child jobs. |
| Literal film text | Spoken lines, proper names and intended on-screen text that keep their original wording. |
