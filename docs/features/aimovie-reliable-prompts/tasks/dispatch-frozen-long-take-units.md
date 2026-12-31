---
id: "T15"
title: "Advance long takes using frozen inputs and attempt claims"
layer: "app"
deps: ["T14"]
blocks: ["T17", "T18"]
acs: ["AC-04", "AC-06", "AC-10"]
files_hint: ["backend/api/routes_shots.py", "backend/core/logic/long_take_progress.py", "backend/tests/test_long_take_progress.py"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Controlled concurrent-poll tests prove one dispatch per attempt, eligible retry with the original text, safe terminal failure and correct ownership of partial results."
file: "docs/features/aimovie-reliable-prompts/tasks/dispatch-frozen-long-take-units.md"
---

# T15 — Advance long takes using frozen inputs and attempt claims

## Place in the sequence

- **Blocked by** — T14 — Freeze every long-take segment and prompt-only keyframe.
- **Blocks** — T17 — Show actionable generation feedback in the clip workspace, T18 — Forward film context and recovery through CLI generation.
- **Wave 7** — starts after the prerequisite task results are available.
- **Lane** — `backend/api/routes_shots.py` with T10, T11, T12, T14. Close both with one gate if the new job shape requires simultaneous producer and consumer changes.

## Why (user story)

> **As a** Director
> **I want** to use only the approved look from the film I am working on
> **So that** a different film’s visual decisions cannot leak into this one.
>
> — `spec.md §4, US-05, verbatim` · [Full text](../spec.md)

This task keeps queued work and partial results tied to the original film, approval and selected model.

## Inlined context

> For an admitted request, changing the approved look or switching films leaves the original job binding intact. A repeated status check returns the recorded state or advances one eligible child. An eligible segment failure is retried once with the same prepared instructions. After retry exhaustion or loss of the pinned destination, the job reports terminal failure and retains any recoverable partial clip. A separate generation reads the selected film's current approval independently.
>
> — `sad.md §6, F5, abridged` · [Full text](../sad.md)

> Subsequent child dispatches and internal provider retries reuse the frozen bundle, including the admitted workflow revision and driver destination of each child. If an admitted workflow or destination is unavailable, fail safely without switching it.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Pinned destinations and workflows, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

> Report path, preparation outcome and failure class without logging raw film material or exposing foreign look data. Apply redaction to existing raw prompt logs on these paths, including long-take keyframes. Reuse existing provider consent and routing.
>
> — `sad.md §8, Privacy and observability, abridged` · [Full text](../sad.md)

> Existing job tracking is process-local for delayed long-take work. Keep the prepared bundle with that work. Reuse job sequencing, with one admission per child even when status checks or internal retries overlap. Classify the selected execution destination from backend registry and configuration. A ComfyUI URL does not establish that a new prompt-preparation service is trusted.
>
> — `sad.md §5, Job tracker, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

> **Aggregate root** — Generation job. Its claim key is the tuple `(job_id, unit_kind, unit_index, attempt_number)`. Existing polling and retry paths share a single per-parent coordination boundary so inspecting state and claiming the next attempt is atomic within the owning process.
> | Field | Type | Constraints and use |
> |---|---|---|
> | `attempt_number` | Integer | Zero for initial dispatch. One for an existing eligible segment retry. |
> | `state` | String | Internal claim progression: `claimed`, `submitted` or `terminal`. A repeated poll returns recorded progress instead of resubmitting. |
> | `provider_job_id` | String or null | Store immediately when the provider returns a reference. Delayed progress reads reuse it. |
> | `failure_class` | String or null | Safe reason category for terminal failures, with prompt text excluded. |
> If an outbound dispatch loses its result and provider acceptance is unknown, retain the ambiguous attempt and use provider reconciliation where available. Do not claim another attempt on that uncertainty alone. A verified eligible provider failure uses the existing single segment retry. Terminal status and recoverable partial takes remain tied to the original job and film. Before saving a late result, revalidate any film identity used for the write so it cannot land under a reused project ID.
>
> — `data-model.md §Entities, Dispatch attempt, abridged` · [Full text](../data-model.md)

## API contract

> `GET /api/shots/long-take/status/{job_id}`. Path/query inputs include `job_id`. Success reports original job `status` and `progress`; a recovered partial can include `video_url`, `take_id` and `shot_id`. Responses include 200 `LongTakeStatus`, 404 `generation.not_found`.
>
> — `contracts/openapi.yaml §paths, check_long_take_status_api_shots_long_take_status__job_id__get, abridged` · [Full text](../contracts/openapi.yaml)

> - The owning Studio process coordinates the parent job. Competing polls share the tuple `(job_id, unit_kind, unit_index, attempt_number)`. A later poll observes the recorded state of an already claimed child.
> - The initial attempt uses index zero. An eligible segment retries once using attempt one. If provider acceptance is unknown, hold the claim and reconcile through the provider where available. Uncertainty alone cannot trigger another attempt.
> - Terminal failure stops dispatch and is delivered through existing polling and retention. This terminal state is the failure sink. A broker, dead-letter queue and new backoff policy would require a separate design decision.
>
> — `contracts/events.md §Ordering, retry and failure handling, Poll and retry, abridged` · [Full text](../contracts/events.md)

## Acceptance criteria

### AC-04 (US-04) — error

> **Given** the studio cannot prepare a final prompt that includes the existing approved look or meets the English instruction requirement for a local model
> **When** the Director requests that generation
> **Then** no model job starts, the studio does not switch models automatically, and the Director receives the reason and instructions for trying again through the normal generation action. A retry prepares the final prompt anew using the inputs in effect for that retry.
>
> — `spec.md §5, AC-04, verbatim` · [Full text](../spec.md)

### AC-06 (US-05) — cross-context

> **Given** two films have different approved looks
> **When** the Director switches between those films and generates in each
> **Then** each final prompt uses its own film’s approved look.
>
> — `spec.md §5, AC-06, verbatim` · [Full text](../spec.md)

### AC-10 (US-05) — queued generation

> **Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
> **When** the queued generation runs
> **Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.
>
> — `spec.md §5, AC-10, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] In `backend/core/logic/long_take_progress.py` and `backend/api/routes_shots.py`, atomically claim the current job, unit and attempt under parent coordination. Submit pinned effective text, destination and workflow for every delayed child, binding generated assets and the seed separately.
- [ ] Use the existing one-retry rule for verified eligible segment failures. Hold ambiguous acceptance for reconciliation. In `backend/api/routes_shots.py`, retain terminal status and save recoverable partial results only after original film identity revalidation.
- [ ] Test repeated and concurrent polls, project switch, updated approval, retired destination and reused project ID in `backend/tests/test_long_take_progress.py`.

## Edge cases

| Case | Behaviour |
|---|---|
| Concurrent same-attempt polls | Observe recorded claim or progress and submit once. |
| Provider acceptance unknown | Hold the same attempt for reconciliation. |
| Eligible segment failure | Claim retry one with the same prepared bundle and a fresh seed. |
| Retry exhausted or pinned destination unavailable | Stop advancing and retain terminal outcome plus any recoverable partial take in the original valid film. |

## Definition of Done

- [ ] Controlled concurrent-poll tests prove one dispatch per attempt, eligible retry with the original text, safe terminal failure and correct ownership of partial results.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
