---
id: "T18"
title: "Forward film context and recovery through CLI generation"
layer: "ports"
deps: ["T9", "T11", "T13", "T15"]
blocks: ["T19"]
acs: ["AC-04", "AC-05", "AC-06", "AC-07", "AC-08", "AC-10"]
files_hint: [".agents/skills/aimovie-cli/scripts/studio.cjs", ".agents/skills/aimovie-cli/scripts/policy.cjs", ".agents/skills/aimovie-cli/SKILL.md", "tests/skills/gateway-generation-context.test.cjs"]
owner: "<TBD lead>"
estimate: "7h"
context_budget: "M"
status: "todo"
step: ""
dod: "Gateway CLI tests cover film-bound and standalone admissions, original-job resume and safe preparation failures with the selected model and existing exit behavior."
file: "docs/features/aimovie-reliable-prompts/tasks/forward-cli-generation-context.md"
---

# T18 — Forward film context and recovery through CLI generation

## Place in the sequence

- **Blocked by** — T9 — Synchronise guided approval through the gateway, T11 — Preflight all model-backed angle variants, T13 — Prepare generic image and video submissions, T15 — Advance long takes using frozen inputs and attempt claims.
- **Blocks** — T19 — Verify release coverage at model and client boundaries.
- **Wave 8** — starts after the prerequisite task results are available.
- **Lane** — `.agents/skills/aimovie-cli/SKILL.md` with T9, `.agents/skills/aimovie-cli/scripts/policy.cjs` with T9, `.agents/skills/aimovie-cli/scripts/studio.cjs` with T9.

## Why (user story)

> **As a** Director
> **I want** to see why a generation cannot start
> **So that** I know what to correct before trying again.
>
> — `spec.md §4, US-04, verbatim` · [Full text](../spec.md)

> **As a** Director
> **I want** to use only the approved look from the film I am working on
> **So that** a different film’s visual decisions cannot leak into this one.
>
> — `spec.md §4, US-05, verbatim` · [Full text](../spec.md)

This task makes the existing agent commands observe the same film binding and retry behavior as Studio.

## Inlined context

> Guided approval supplies approved visual text and its revision. CLI generation forwards project context when already known and uses existing gateway rules.
>
> — `sad.md §5, .agents/skills/aimovie-guide/, abridged` · [Full text](../sad.md)

> The Director opens a film and generates from its storyboard or clip workspace. Explicit foreign sources stop before dispatch. If access to the other film is unverified, the rejection is generic and no foreign look is read. With confirmed access, the rejection can explain the current-film rule. Ordinary mentions are still shot text.
>
> — `sad.md §6, F5, abridged` · [Full text](../sad.md)

> A missing required look component or unverifiable English instructions stops the request before model startup. The originating workspace shows the reason and normal retry instructions. The Director may correct inputs and start again. Each attempt rebuilds the prompt using current inputs and the selected model, then either proceeds or reports the remaining problem in the same workspace.
>
> — `sad.md §6, F4, abridged` · [Full text](../sad.md)

> **Chosen** — Project metadata with an approval handoff. The backend has one lookup for both UI and CLI generation in existing topologies. The journal records the Director's approval and the studio record carries the effective approval for generation.
>
> — `adr/0001-store-approved-look-in-project-metadata.md §Decision outcome, Private project metadata, abridged` · [Full text](../adr/0001-store-approved-look-in-project-metadata.md)

> Subsequent child dispatches and internal provider retries reuse the frozen bundle, including the admitted workflow revision and driver destination of each child. If an admitted workflow or destination is unavailable, fail safely without switching it.
>
> — `adr/0002-prepare-and-freeze-prompts-before-dispatch.md §Decision outcome, Pinned destinations and workflows, abridged` · [Full text](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

## API contract

> | `studio.cjs shot`, `clip`, `regenerate` | Existing JSON input, including `project_id` and the relevant shot selection. Send available film context using the route's body or query parameters. The server verifies the context. Regeneration admits a fresh request using the approval then effective. |
> | `studio.cjs job <operation>` | Existing project, request and model selection. Preserve stage, consent and reservation rules. On preparation refusal, surface the safe reason and instruct the Director to repeat normal generation after correcting the problem. Keep the chosen model. |
> | `--submit-only` with `job`, `shot`, `clip` or `regenerate` | Return the existing reservation reference for admitted work, including jobs whose status has yet to be retrieved. |
> | `studio.cjs resume` or `finish` | Existing JSON with `project_id` and `reservation_id`. `--once` requests one status check. Progress remains bound to the admitted job after project or approval changes. |
> | `studio.cjs call <operation>` | Existing gateway operation keys and route discovery. Whenever an allowed call is film-bound, forward its project context via the declared route input. Preserve current gateway policy and classifications. |
>
> Successful command output remains JSON on stdout, with exit 0 when the command completes normally. Existing failed and partial job outcomes retain their nonzero exit behavior. HTTP refusals use the existing CLI error channel on stderr and exit 1. Keep the safe server message and retry guidance in that channel. Ordinary gateway policy refusals retain their existing exit 2 behavior.
>
> — `contracts/cli.md §Generate, regenerate and poll, Gateway commands, abridged` · [Full text](../contracts/cli.md)

> | API-01 | `design` | Decide the replay scope, request equivalence, retention TTL and rollout for the required `Idempotency-Key` on asynchronous admissions. Current clients omit this header. The model only defines process-local child claims and revision-based approval replay. Decide whether F6 should use revision-only idempotency and whether admission keys require an explicit compatibility phase. Resolve behavior for a replay after expiration or process restart before locking the interface. |
> | API-03 | `sequences` | Clarify how the Studio clients transition from FastAPI `detail` responses to `{code,message,details?}`, including validation and target-not-found errors currently absent from the runtime diagrams. The web helper reads `detail`; the CLI wraps a failed HTTP response. Confirm the safe status mapping and cover preparation, scope and approval failures through both consumers before locking the payload. |
>
> — `contracts/api-sync-report.md §Open questions, API-01 / API-03, abridged` · [Full text](../contracts/api-sync-report.md)

## Acceptance criteria

### AC-04 (US-04) — error

> **Given** the studio cannot prepare a final prompt that includes the existing approved look or meets the English instruction requirement for a local model
> **When** the Director requests that generation
> **Then** no model job starts, the studio does not switch models automatically, and the Director receives the reason and instructions for trying again through the normal generation action. A retry prepares the final prompt anew using the inputs in effect for that retry.
>
> — `spec.md §5, AC-04, verbatim` · [Full text](../spec.md)

### AC-05 (US-05) — authorization

> **Given** a generation request explicitly references an approved look from a different film that the Director cannot access
> **When** the studio prepares the generation
> **Then** the studio rejects the request before a model job starts and does not disclose the other film’s look.
>
> — `spec.md §5, AC-05, verbatim` · [Full text](../spec.md)

### AC-06 (US-05) — cross-context

> **Given** two films have different approved looks
> **When** the Director switches between those films and generates in each
> **Then** each final prompt uses its own film’s approved look.
>
> — `spec.md §5, AC-06, verbatim` · [Full text](../spec.md)

### AC-07 (US-05) — domain invariant

> **Given** the Director can access two films with distinct approved looks
> **When** a generation request explicitly references the other film's approved look as a source
> **Then** the studio rejects the request before a model job starts and explains that generation can only use the current film's approved look. A mention in ordinary shot text alone does not count as a source reference.
>
> — `spec.md §5, AC-07, verbatim` · [Full text](../spec.md)

### AC-08 (US-03) — compatibility

> **Given** a new or existing film has no approved look and its current stage already permits generation
> **When** the Director generates or regenerates a frame or clip
> **Then** generation can proceed without an added look or manual conversion. If the model is local, all generation instructions are still in English.
>
> — `spec.md §5, AC-08, verbatim` · [Full text](../spec.md)

### AC-10 (US-05) — queued generation

> **Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
> **When** the queued generation runs
> **Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.
>
> — `spec.md §5, AC-10, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] In `.agents/skills/aimovie-cli/scripts/studio.cjs`, forward available film context in the declared body or query for shot, clip, regenerate, job and allowed call. Preserve gateway stage, consent and reservation policy in `.agents/skills/aimovie-cli/scripts/policy.cjs`.
- [ ] Surface safe refusal and retry guidance through the current error channel and keep resume/finish bound to the admitted job. Apply settled API-01 and API-03 client behavior and update `.agents/skills/aimovie-cli/SKILL.md` for changed guidance.
- [ ] Use `tests/skills/gateway-generation-context.test.cjs` and the fake Studio to check the request shapes, stderr, exit outcomes and original reservation.

## Edge cases

| Case | Behaviour |
|---|---|
| Explicitly film-bound allowed call | Forward the trusted ledger context using the route’s declared input. |
| Preparation or foreign-source refusal | Expose safe reason and guidance with existing HTTP refusal exit behavior. |
| Resume after changing films | Use the original reservation and film context. |

## Definition of Done

- [ ] Gateway CLI tests cover film-bound and standalone admissions, original-job resume and safe preparation failures with the selected model and existing exit behavior.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
