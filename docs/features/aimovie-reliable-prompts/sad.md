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

### F1 — Generate or regenerate a frame

```mermaid
sequenceDiagram
    actor Director
    participant UI as UI
    participant S as Service
    participant D as Data store
    participant X as External system
    Note over Director,UI: Precondition — SCR-02 is open and the stage permits frame generation
    Director->>UI: Generate or regenerate the shot frame
    UI->>S: Submit the film, shot, model and current generation inputs
    S->>D: Resolve project and shot identity and read the effective approval
    D-->>S: Return project context and optional approved look
    alt The film has an approved look
        S->>S: Apply the approved style and keep requested subjects and action
    else The film has no approved look
        S->>S: Prepare without an added look
    end
    S->>S: Validate all model-facing text and freeze the prepared inputs
    alt Preparation succeeds
        S->>X: Submit the frame request to the selected destination
        X-->>S: Return the generation reference
        S-->>UI: Return the generation reference
        UI-->>Director: Show normal frame progress on SCR-02
    else Preparation fails
        S-->>UI: Return a reason and normal retry guidance
        UI-->>Director: Show the preparation failure on SCR-02
    end
    Note over UI,S: Postcondition — A prepared frame request proceeds or the Director can retry
```

The Director generates or regenerates a frame from the storyboard. The service loads the current film's effective approval. Where style instructions conflict, the approved look controls the style and the subjects and action stay intact. A permitted generation with no approved look proceeds without one. Successful preparation starts the selected model. Failed preparation leaves the Director in the storyboard with retry guidance.

### F2 — Generate or regenerate a clip

```mermaid
sequenceDiagram
    actor Director
    participant UI as UI
    participant S as Service
    participant D as Data store
    participant X as External system
    Note over Director,UI: Precondition — SCR-03 is open and the stage permits clip generation
    Director->>UI: Request a clip, retake or long take
    UI->>S: Submit the film, shot, clip inputs and chosen model
    S->>D: Resolve the film and read the current effective approval
    D-->>S: Return the approval when present
    alt An approved look applies
        S->>S: Resolve style conflicts while preserving motion, subjects and action
    else No approved look applies
        S->>S: Prepare without an added look
    end
    S->>S: Prepare and validate every requested segment and prompt-only keyframe
    alt Any required prompt fails preparation
        S-->>UI: Return the reason and normal retry guidance before starting any job
        UI-->>Director: Show the failure on SCR-03
    else All required prompts are ready
        S->>S: Bind prepared text, workflow revisions and driver destinations
        Note right of S: Retains prepared inputs in existing job state for delayed children
        S->>X: Dispatch the clip or first ready child
        X-->>S: Return the generation reference
        S-->>UI: Return the generation reference
        UI-->>Director: Show normal clip progress on SCR-03
    end
    Note over UI,S: Postcondition — Jobs only start after the entire request passes preparation
```

The Director starts or repeats a clip, retake or long take in the clip workspace. The service applies the approved style and preserves motion, subjects and action. It omits the look where the stage permits generation without one. Every needed keyframe and segment is checked before the first dispatch. A preparation error leaves the Director in the clip workspace with a reason and retry guidance. Successful preparation stores the inputs needed for delayed children.

### F3 — Prepare English instructions for a local model

```mermaid
sequenceDiagram
    actor Director
    participant UI as UI
    participant S as Service
    participant D as Data store
    participant X as External system
    Note over Director,UI: Precondition — SCR-02 or SCR-03 is open and a local model is selected
    Director->>UI: Describe the shot in the Director's language and start generation
    UI->>S: Send the shot description and generation request
    S->>D: Read film context and optional approved look
    D-->>S: Return context for the requested film
    S->>S: Assemble instruction fields including studio and driver additions
    S->>S: Protect dialogue, proper names, on-screen text and control tokens
    S->>S: Prepare and verify English instructions locally
    alt English instructions and literal text are verified
        S->>X: Submit validated instructions with literal text restored
        X-->>S: Return the generation reference
        S-->>UI: Return the generation reference
        UI-->>Director: Show normal progress in the originating workspace
    else Preparation or preservation cannot be verified
        S-->>UI: Return a safe reason and normal retry guidance
        UI-->>Director: Show the failure in the originating workspace
    end
    Note over UI,S: Postcondition — The local model receives compliant text or no job starts
```

From the storyboard or clip workspace the Director enters a description in their language. The service assembles all model-facing text, including studio additions, and prepares the instructions locally. Dialogue, names and intended on-screen text retain their exact wording. When a stage permits generation without an approved look, English instructions are still required. If preparation or preservation cannot be verified, the model receives no job and the Director gets retry guidance in the same workspace.

### F4 — Recover from a preparation failure

```mermaid
sequenceDiagram
    actor Director
    participant UI as UI
    participant S as Service
    participant D as Data store
    participant X as External system
    Note over Director,UI: Precondition — Preparation failed on SCR-02 or SCR-03
    S-->>UI: Explain why preparation failed and how to retry
    UI-->>Director: Show the reason on the originating screen
    Note over UI,S: No job was started and no model was substituted
    Director->>UI: Correct inputs if needed and use the normal generation action
    UI->>S: Submit a fresh request with current inputs
    S->>D: Resolve this request's film and latest effective approval
    D-->>S: Return current context
    S->>S: Prepare the final prompt anew
    alt Preparation now succeeds
        S->>X: Start the selected model with the new prepared prompt
        X-->>S: Return the generation reference
        S-->>UI: Return the generation reference
        UI-->>Director: Show normal generation progress
    else Preparation still fails
        S-->>UI: Return the current reason and retry guidance
        UI-->>Director: Keep the failure visible in the same workspace
    end
    Note over UI,S: Postcondition — The retry uses current inputs and cannot reuse a failed preparation
```

A missing required look component or unverifiable English instructions stops the request before model startup. The originating workspace shows the reason and normal retry instructions. The Director may correct inputs and start again. Each attempt rebuilds the prompt using current inputs and the selected model, then either proceeds or reports the remaining problem in the same workspace.

### F5 — Isolate film looks and dispatch queued work

```mermaid
sequenceDiagram
    actor Director
    participant UI as UI
    participant S as Service
    participant D as Data store
    participant X as External system
    Note over Director,UI: Precondition — Select a film in SCR-01 and open SCR-02 or SCR-03
    Director->>UI: Open a film and request generation
    UI->>S: Submit the shot, film and any explicit look source
    S->>D: Resolve the requested film and check source ownership
    D-->>S: Return the resolved film identity and trusted access evidence when available
    alt Explicit foreign source and access is not established
        S-->>UI: Reject generically without reading foreign look text
        UI-->>Director: Show rejection on the originating screen
    else Explicit foreign source from an accessible film
        S-->>UI: Reject with the current-film look rule
        UI-->>Director: Show rejection on the originating screen
    else Current-film source or ordinary mention in shot text
        S->>D: Read this film's effective approval
        D-->>S: Return optional approval for this request
        S->>S: Prepare inputs and bind this film, approval and destinations
        Note right of S: Retains admitted request and child inputs in existing job state
        S-->>UI: Return normal progress and job reference
        Director->>UI: Switch films or change the approved look
        UI->>S: Check the original job reference for progress
        S->>S: Check job, child and attempt key before advancing delayed work
        alt Child already admitted or job terminal
            S-->>UI: Return recorded progress or terminal outcome
        else Next child is ready
            S->>X: Dispatch child using the admitted workflow and prepared inputs
            X-->>S: Return child outcome or progress reference
            alt Eligible transient segment failure
                Note over S,X: Retry once per failed segment under existing job progression
                S->>S: Check and claim the next attempt key
                S->>X: Retry with the same prepared bundle and a new seed
                X-->>S: Return retry outcome or progress reference
            end
            alt Retry exhausted or pinned destination unavailable
                S->>S: Record terminal failure and stop further dispatch
                Note right of S: Terminal job state retains failure for later status reads
                opt Completed segments can be recovered
                    S->>D: Save the existing partial take
                    Note over S,D: Persists partial take in the original film
                end
            else Child advances or completes
                S->>S: Record the child reference or outcome in job state
            end
            S-->>UI: Return original job progress or final outcome
        end
        opt Director makes a separate generation or regeneration request
            UI->>S: Submit a fresh request for the newly selected shot and film
            S->>D: Read the effective approval for that request's film
            D-->>S: Return current context independently of the queued request
        end
    end
    Note over UI,S: Postcondition — Each request stays bound to its own film and effective approval
```

The Director opens a film and generates from its storyboard or clip workspace. Explicit foreign sources stop before dispatch. If access to the other film is unverified, the rejection is generic and no foreign look is read. With confirmed access, the rejection can explain the current-film rule. Ordinary mentions are still shot text. For an admitted request, changing the approved look or switching films leaves the original job binding intact. A repeated status check returns the recorded state or advances one eligible child. An eligible segment failure is retried once with the same prepared instructions. After retry exhaustion or loss of the pinned destination, the job reports terminal failure and retains any recoverable partial clip. A separate generation reads the selected film's current approval independently.

### F6 — Synchronise the approved look

```mermaid
sequenceDiagram
    actor Director
    participant C as Client
    participant J as Data store (journal)
    participant S as Service
    participant D as Data store (private approval)
    Note over Director,C: Precondition — Guided approval runs through the existing client gateway
    opt First binding of an undated film
        C-->>Director: Ask to confirm the film and journal association
        Director->>C: Confirm the association
        C->>S: Request the confirmed legacy binding
        S->>D: Read or create a stable instance ID for the live film
        S-->>C: Return the instance ID
        C->>J: Save the instance ID with the confirmed journal binding
    end
    alt Legacy record has unambiguous approved visual text
        C->>C: Reuse the exact approved visual text
    else New approval or legacy text needs confirmation
        C-->>Director: Ask to confirm the visual text
        Director->>C: Approve the visual text
    end
    C->>J: Record the approval and mark synchronisation pending
    Note over C,J: Persists approval and pending status in the film journal
    C->>S: Synchronise the approved text and revision for the resolved film
    S->>D: Resolve project identity and compare revisions in one write decision
    alt Project identity mismatches or revision is stale or conflicting
        S-->>C: Return a safe rejection without changing the effective approval
        C-->>Director: Show that the approval is pending reconciliation
    else Private write cannot complete
        D-->>S: Report write failure
        S-->>C: Return a recoverable sync failure
        C-->>Director: Show that the approval is pending reconciliation
    else Same revision and content already effective
        D-->>S: Return the effective revision without rewriting it
        S-->>C: Confirm that revision
        C->>J: Record confirmed synchronisation
        Note over C,J: Persists the journal sync result
    else Newer approval is valid
        S->>D: Atomically replace the private approval record
        Note over S,D: Persists the effective project approval keyed by film identity
        D-->>S: Confirm the committed revision
        S-->>C: Confirm that revision
        C->>J: Record confirmed synchronisation
        Note over C,J: Persists the journal sync result
    end
    Note over C,S: Postcondition — Effective approval changes only after a confirmed private write
```

The guided client uses exact approved visual text when it is unambiguous, or asks the Director to confirm the text. It records a pending revision and sends it through the gateway. A valid newer revision becomes effective after the private record is committed. Repeating the same revision and text confirms the existing record. A mismatched project, stale or conflicting revision, or failed write leaves the prior effective approval in place. If no effective approval exists, generation follows the stage's normal no-look rule.

### Use-case and acceptance coverage

| Item | Runtime flow or branch |
|---|---|
| US-01 | F1 — SCR-02 frame generation and regeneration |
| US-02 | F2 — SCR-03 clip generation, retake and long-take preparation |
| US-03 | F3 — SCR-02 or SCR-03 local instruction preparation |
| US-04 | F4 — failure feedback and fresh attempt from the originating workspace |
| US-05 | F5 — explicit-source checks, project switching and queued execution, with F6 supplying the effective approval |
| AC-01 | F1 — approved-look branch and frame dispatch |
| AC-02 | F2 — approved-look branch preserves the clip's requested motion and action |
| AC-03 | F3 — English verification and literal restoration before dispatch, with a failure branch |
| AC-04 | F4 — stop before dispatch, explain failure and prepare anew on retry; F2 preflights the entire multi-job request |
| AC-05 | F5 — explicit foreign source with unverified access |
| AC-06 | F5 — current-film source and independent lookup on a separate request after switching films |
| AC-07 | F5 — reject an explicit accessible foreign source and allow ordinary shot-text mentions through normal preparation |
| AC-08 | F1 and F2 — no-look branches when the stage permits generation; F3 — same English requirement when approval is absent |
| AC-09 | F1 and F2 — approved style controls conflicts while requested subjects and action survive |
| AC-10 | F5 — original job uses bound context after switching films or changing approval, and a separate request loads its own current context |

**Runtime follow-up.** The current polling-driven long-take tracker retains terminal failure and recoverable partial results. This is the failure sink for F5. A broker, dead-letter queue and new backoff policy would require a separate architecture decision. Define the exact claim and attempt-key representation in data-model and retain the existing segment retry limit.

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
