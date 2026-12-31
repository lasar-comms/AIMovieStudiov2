# Epic — aimovie-reliable-prompts

[Spec](../spec.md) · [Design](../sad.md) · [Data model](../data-model.md) · [HTTP contract](../contracts/openapi.yaml) · [ADRs](../adr/)

## Goal

Apply each film’s effective approved look across frame and clip generation while preserving the shot’s subjects and action. Verify complete English instructions for local execution, preserve exact film text and surface preparation failures through the Director’s existing generation actions.

## Scope

- **In** — Private project approval and guided synchronisation, provider preparation, frame and clip admissions, frozen long-take progression, existing Studio and CLI feedback, and release verification.
- **Out** — Series look inheritance, quality review of generated work and stage document production.

## Task map

```mermaid
flowchart LR
    T1["T1 Inventory generation paths and final prompt writers"]
    T2["T2 Persist private film look revisions"]
    T3["T3 Qualify the installed local prompt language adapter"]
    T4["T4 Expose and preserve hosted driver prompt fields"]
    T5["T5 Expose ComfyUI image and angle text slots"]
    T6["T6 Expose ComfyUI video text and enhancement before submission"]
    T7["T7 Compose and freeze authoritative generation inputs"]
    T8["T8 Expose project-scoped approval synchronisation"]
    T9["T9 Synchronise guided approval through the gateway"]
    T10["T10 Prepare frame, regeneration and variation submissions"]
    T11["T11 Preflight all model-backed angle variants"]
    T12["T12 Prepare clip generation and retake submissions"]
    T13["T13 Prepare generic image and video submissions"]
    T14["T14 Freeze every long-take segment and prompt-only keyframe"]
    T15["T15 Advance long takes using frozen inputs and attempt claims"]
    T16["T16 Show actionable generation feedback in the storyboard"]
    T17["T17 Show actionable generation feedback in the clip workspace"]
    T18["T18 Forward film context and recovery through CLI generation"]
    T19["T19 Verify release coverage at model and client boundaries"]
    T1 --> T4
    T4 --> T5
    T5 --> T6
    T2 --> T7
    T3 --> T7
    T4 --> T7
    T2 --> T8
    T8 --> T9
    T5 --> T10
    T7 --> T10
    T10 --> T11
    T6 --> T12
    T7 --> T12
    T6 --> T13
    T7 --> T13
    T11 --> T14
    T12 --> T14
    T14 --> T15
    T11 --> T16
    T13 --> T17
    T15 --> T17
    T16 --> T17
    T9 --> T18
    T11 --> T18
    T13 --> T18
    T15 --> T18
    T17 --> T19
    T18 --> T19
```

T1 inventories the generation paths, T2 builds the private approval store and T3 qualifies the local language adapter. Those three tasks can start in parallel. The shared shot route, driver fixtures and gateway files each create an overlapping file lane. The dependency graph keeps admission after its required preparation adapters and results after their owning job state.

The browser scenarios can use mocked HTTP and polling responses while the model-facing cases are verified by the backend suite.

## Tasks

[Tracker](./tracker.md) · [Machine-readable tasks](../tasks.json)

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| T1 | [Inventory generation paths and final prompt writers](./inventory-generation-paths.md) | docs | — | The coverage matrix check maps every enabled frame and clip entry point, provider, workflow variant and text slot to a disposition and a model-boundary fixture. |
| T2 | [Persist private film look revisions](./persist-private-look.md) | infra | — | Vault tests prove atomic revision updates, legacy instance stability, project recreation isolation and exclusion from assets, enumeration and project responses. |
| T3 | [Qualify the installed local prompt language adapter](./qualify-local-language-adapter.md) | infra | — | Local adapter qualification fixtures verify readiness, mixed-language conversion and literal preservation, with safe failure on unavailable or unverifiable output. |
| T4 | [Expose and preserve hosted driver prompt fields](./adapt-hosted-drivers.md) | infra | T1 | Hosted payload fixture tests prove that final prompt fields survive vendor payload construction and extra_params cannot replace them. |
| T5 | [Expose ComfyUI image and angle text slots](./adapt-comfy-image-drivers.md) | infra | T4 | ComfyUI image fixture tests capture prepared positive, negative and camera/workflow text at actual submit and reject a missing required slot. |
| T6 | [Expose ComfyUI video text and enhancement before submission](./adapt-comfy-video-drivers.md) | infra | T5 | Video payload fixture tests prove prepared motion, camera, H3 and LTX IA2V text reaches the configured workflow without a later unchecked rewrite. |
| T7 | [Compose and freeze authoritative generation inputs](./prepare-effective-generation-inputs.md) | app | T2, T3, T4 | Preparation tests check style precedence, exact protected literal restoration, allowed no-look input and both foreign-source branches, with safe failure and zero provider submissions. |
| T8 | [Expose project-scoped approval synchronisation](./expose-look-sync.md) | ports | T2 | Approval endpoint contract tests cover a newer write, an exact repeat, invalid identity, a stale or conflicting revision and an unavailable write while the prior approval remains effective. |
| T9 | [Synchronise guided approval through the gateway](./sync-guided-approval.md) | ports | T8 | Guided CLI fake-server tests prove pending-before-send, matching confirmation, lost-ack retry, stale acknowledgement safety and exact legacy visual confirmation. |
| T10 | [Prepare frame, regeneration and variation submissions](./admit-frames-and-variations.md) | ports | T5, T7 | Frame and variation route tests capture model-bound text for new and repeated requests and assert zero driver calls for preparation refusal or foreign source. |
| T11 | [Preflight all model-backed angle variants](./admit-camera-angle-batches.md) | ports | T10 | Angle batch tests prove a failing later variant starts zero jobs and textless transformation keeps its existing result behavior. |
| T12 | [Prepare clip generation and retake submissions](./admit-clips-and-retakes.md) | ports | T6, T7 | Clip and retake route tests capture prepared motion with approved-style precedence and verify refusal, fresh retry and permitted no-look behavior. |
| T13 | [Prepare generic image and video submissions](./admit-generic-generation.md) | ports | T6, T7 | Generic route tests prove that bound requests use their own film approval, standalone requests omit it, and local instruction refusal starts zero jobs. |
| T14 | [Freeze every long-take segment and prompt-only keyframe](./preflight-long-take-units.md) | ports | T11, T12 | Long-take admission tests show that a late keyframe or segment refusal starts zero jobs and successful preflight freezes each unit including a separate keyframe destination. |
| T15 | [Advance long takes using frozen inputs and attempt claims](./dispatch-frozen-long-take-units.md) | app | T14 | Controlled concurrent-poll tests prove one dispatch per attempt, eligible retry with the original text, safe terminal failure and correct ownership of partial results. |
| T16 | [Show actionable generation feedback in the storyboard](./show-storyboard-preparation-feedback.md) | ui | T11 | The SCR-02 browser scenarios exercise preparation refusal, foreign-source feedback, fresh retry and result ownership for the initiating frame action. |
| T17 | [Show actionable generation feedback in the clip workspace](./show-clip-preparation-feedback.md) | ui | T13, T15, T16 | The SCR-03 browser scenarios cover preparation refusal, retry with current inputs, film switching, and a playable partial take with its terminal reason and segment count. |
| T18 | [Forward film context and recovery through CLI generation](./forward-cli-generation-context.md) | ports | T9, T11, T13, T15 | Gateway CLI tests cover film-bound and standalone admissions, original-job resume and safe preparation failures with the selected model and existing exit behavior. |
| T19 | [Verify release coverage at model and client boundaries](./verify-model-bound-generation-coverage.md) | tests | T17, T18 | The release matrix suite proves coverage for every supported route and provider variant, zero cross-film look uses and zero job starts on every tested preparation failure. |

## Risks / Hard rules

- Respect the existing access boundary and keep private approval data out of public asset access, project responses and logs. Keep local prompt preparation inside the Studio environment.
- Apply effective approval only after synchronisation. Resolve the film and approval exactly once per admission. A Director-initiated retry reads current inputs. Delayed children and provider retries use their original prepared inputs.
- Preflight every required child before the first provider submission. Treat effective prepared slots as authoritative, including camera, built-in enhancement and custom workflow text. Preserve literal dialogue, names and signage.
- The release checks require full coverage of supported frame and clip entry points and provider routes, zero cross-film looks and actionable feedback for every tested preparation failure.
- API-01 (admission replay and rollout), API-02 (legacy identity exchange and pending CLI flow) and API-03 (error envelope rollout) are upstream decisions. Tasks mark where their wire behavior depends on those decisions. The draft contracts remain the source for those open questions. [Contract sync report](../contracts/api-sync-report.md#open-questions)
