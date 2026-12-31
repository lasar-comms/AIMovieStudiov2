# Tracker — aimovie-reliable-prompts

The implement stage updates **Status** and **Step** as tasks progress. Status values are `todo`, `in_progress`, `blocked`, `review` and `done`. Step values are `SELECT`, `RED`, `GREEN`, `REFACTOR`, `GATE`, `REVIEW` and `COMMIT`. Before a task starts the step is “—”. For a blocked task the step records the reason.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | [Inventory generation paths and final prompt writers](./inventory-generation-paths.md) | docs | TBD lead | 4h | — | done | COMMIT |
| T2 | [Persist private film look revisions](./persist-private-look.md) | infra | TBD lead | 8h | — | done | COMMIT |
| T3 | [Check that local model prompts are in English](./check-prompt-language.md) | infra | TBD lead | 8h | — | done | COMMIT |
| T4 | [Expose and preserve hosted driver prompt fields](./adapt-hosted-drivers.md) | infra | TBD lead | 6h | T1 | done | COMMIT |
| T5 | [Expose ComfyUI image and angle text slots](./adapt-comfy-image-drivers.md) | infra | TBD lead | 6h | T4 | done | COMMIT |
| T6 | [Expose ComfyUI video text and enhancement before submission](./adapt-comfy-video-drivers.md) | infra | TBD lead | 8h | T5 | done | COMMIT |
| T7 | [Compose and freeze authoritative generation inputs](./prepare-effective-generation-inputs.md) | app | TBD lead | 8h | T2, T3, T4 | done | COMMIT |
| T8 | [Expose project-scoped approval synchronisation](./expose-look-sync.md) | ports | TBD lead | 5h | T2 | done | COMMIT |
| T9 | [Synchronise guided approval through the gateway](./sync-guided-approval.md) | ports | TBD lead | 8h | T8 | done | COMMIT |
| T10 | [Prepare frame, regeneration and variation submissions](./admit-frames-and-variations.md) | ports | TBD lead | 6h | T5, T7 | done | COMMIT |
| T11 | [Preflight all model-backed angle variants](./admit-camera-angle-batches.md) | ports | TBD lead | 5h | T10 | done | COMMIT |
| T12 | [Prepare clip generation and retake submissions](./admit-clips-and-retakes.md) | ports | TBD lead | 6h | T6, T7 | done | COMMIT |
| T13 | [Prepare generic image and video submissions](./admit-generic-generation.md) | ports | TBD lead | 7h | T6, T7 | done | COMMIT |
| T14 | [Freeze every long-take segment and prompt-only keyframe](./preflight-long-take-units.md) | ports | TBD lead | 8h | T11, T12 | done | COMMIT |
| T15 | [Advance long takes using frozen inputs and attempt claims](./dispatch-frozen-long-take-units.md) | app | TBD lead | 8h | T14 | done | COMMIT |
| T16 | [Show actionable generation feedback in the storyboard](./show-storyboard-preparation-feedback.md) | ui | TBD lead | 7h | T11 | done | COMMIT |
| T17 | [Show actionable generation feedback in the clip workspace](./show-clip-preparation-feedback.md) | ui | TBD lead | 6h | T13, T15, T16 | done | COMMIT |
| T18 | [Forward film context and recovery through CLI generation](./forward-cli-generation-context.md) | ports | TBD lead | 7h | T9, T11, T13, T15 | done | COMMIT |
| T19 | [Verify release coverage at model and client boundaries](./verify-model-bound-generation-coverage.md) | tests | TBD lead | 8h | T17, T18 | done | COMMIT |

**Total** — 19 tasks, 129 hours (about 16.1 person-days).
