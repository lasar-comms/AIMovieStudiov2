---
id: "T9"
title: "Synchronise guided approval through the gateway"
layer: "ports"
deps: ["T8"]
blocks: ["T18"]
acs: ["AC-06", "AC-08", "AC-10"]
files_hint: [".agents/skills/aimovie-guide/scripts/progress.cjs", ".agents/skills/aimovie-guide/scripts/flow.cjs", ".agents/skills/aimovie-guide/scripts/journal.cjs", ".agents/skills/aimovie-cli/scripts/studio.cjs", ".agents/skills/aimovie-cli/scripts/policy.cjs", ".agents/skills/aimovie-guide/SKILL.md", ".agents/skills/aimovie-cli/SKILL.md", "tests/skills/identity.test.cjs", "tests/skills/look-approval.test.cjs"]
owner: "<TBD lead>"
estimate: "8h"
context_budget: "M"
status: "done"
step: "COMMIT"
dod: "Guided CLI fake-server tests prove pending-before-send, matching confirmation, lost-ack retry, stale acknowledgement safety and exact legacy visual confirmation."
file: "docs/features/aimovie-reliable-prompts/tasks/sync-guided-approval.md"
---

# T9 — Synchronise guided approval through the gateway

## Place in the sequence

- **Blocked by** — T8 — Expose project-scoped approval synchronisation.
- **Blocks** — T18 — Forward film context and recovery through CLI generation.
- **Wave 3** — starts after the prerequisite task results are available.
- **Lane** — `.agents/skills/aimovie-cli/SKILL.md` with T18, `.agents/skills/aimovie-cli/scripts/policy.cjs` with T18, `.agents/skills/aimovie-cli/scripts/studio.cjs` with T18.

## Why (user story)

> **As a** Director
> **I want** to use only the approved look from the film I am working on
> **So that** a different film’s visual decisions cannot leak into this one.
>
> — `spec.md §4, US-05, verbatim` · [Full text](../spec.md)

This task records, retries and confirms the Director’s approval through their normal guided workflow.

## Inlined context

> **Chosen** — Project metadata with an approval handoff. The backend has one lookup for both UI and CLI generation in existing topologies. The journal records the Director's approval and the studio record carries the effective approval for generation.
>
> — `adr/0001-store-approved-look-in-project-metadata.md §Decision outcome, Private project metadata, abridged` · [Full text](../adr/0001-store-approved-look-in-project-metadata.md)

> The guided client uses exact approved visual text when it is unambiguous, or asks the Director to confirm the text. It records a pending revision and sends it through the gateway. A valid newer revision becomes effective after the private record is committed. Repeating the same revision and text confirms the existing record. A mismatched project, stale or conflicting revision, or failed write leaves the prior effective approval in place. If no effective approval exists, generation follows the stage's normal no-look rule.
>
> — `sad.md §6, F6, abridged` · [Full text](../sad.md)

> Key sync to project identity and approval revision. Return partial failure and retry idempotently. Cover concurrent approval and generation.
>
> — `sad.md §11, Journal/server drift, abridged` · [Full text](../sad.md)

> Reuse exact approved visual text when available. Otherwise let the Director identify and approve the visual text through the existing guided workflow. Existing generation remains usable while there is no approved look in the studio.
>
> — `sad.md §11, Combined legacy descriptions, abridged` · [Full text](../sad.md)

> **Confirmed scope of AC-01, AC-02, AC-04 and AC-10.** A look becomes effective for generation when the studio confirms synchronisation. While a revision is pending, use the last successfully synced look when present. Otherwise apply the normal no-look rule in AC-08, subject to the existing stage guard. A legacy combined description must yield an unambiguous record of already approved visual text or go back to the Director for confirmation.
>
> — `sad.md §1, Effective approval, abridged` · [Full text](../sad.md)

If a slice is insufficient, ambiguous or contradicts the code, read the linked upstream source and follow it.

## Data delta

No DB changes.

> | Field | Type | Constraints and use |
> |---|---|---|
> | `flow.idea.lookApproval` | Optional object | Missing in old journals until exact visual text is identified or approved by the Director. Existing idea description, approval words and history remain available. |
> | `approvalRevision` | Integer | Capture the journal revision assigned to the approval event. A retry or status update keeps this value even as the enclosing journal revision advances. |
> | `lookText` | String | Exact approved visual text. The existing approval event links the Director's evidence to this value. |
> | `syncStatus` | String | `pending` after a local approval and `confirmed` after the server confirms this exact revision. A rejection, timeout or no acknowledgement leaves it pending. |
> | `legacyInstanceId` | String or absent | Server-issued identity for an undated project. Legacy bindings participate in the existing identity reconciliation before synchronisation. |
>
> Persist the approval as pending before calling the server. A sync acknowledgement is applied under the journal lock only if it matches the current approval revision. A late acknowledgement cannot confirm a newer approval. A lost acknowledgement is recovered by repeating the same revision and text. A delayed request for an older revision cannot replace a newer effective record. If a legacy combined description has no unambiguous approved visual text, use the existing confirmation flow.
>
> — `data-model.md §Entities, Film journal and look approval sync, abridged` · [Full text](../data-model.md)

## API contract

> `progress.cjs approve-idea` reads the existing stdin JSON fields `key`, `revision`, `description` and `words`. The draft adds `lookText` for exact Director-approved visual text. For legacy material, use unambiguous approved visual text or obtain confirmation through the guided flow. Capture the journal approval revision once and save pending state before invoking the Studio gateway. In the journal result, use `flow.idea.lookApproval.syncStatus` to report `pending` or `confirmed`. HTTP rejection, write failure, timeout or missing acknowledgement leaves the approval pending with safe feedback. Retrying sync repeats the recorded revision and text. A delayed acknowledgement cannot confirm another revision.
>
> — `contracts/cli.md §Guided look approval, approve-idea, abridged` · [Full text](../contracts/cli.md)

> `PUT /api/projects/{project_id}/approved-look`. Body `LookApprovalSync` uses `approval_revision (0 through 9007199254740991)`, `look_text (non-empty)`, `project_created_at and legacy_instance_id (exactly one non-null`, `non-empty)`. Path/query inputs include `project_id`. Success returns only `approval_revision`. Responses include 200 `LookApprovalAcknowledgement`, 404 `Error`, 409 `Error`, 422 `Error`, 503 `Error`.
>
> — `contracts/openapi.yaml §paths, sync_approved_look_api_projects__project_id__approved_look_put, abridged` · [Full text](../contracts/openapi.yaml)

> | API-01 | `design` | Decide the replay scope, request equivalence, retention TTL and rollout for the required `Idempotency-Key` on asynchronous admissions. Current clients omit this header. The model only defines process-local child claims and revision-based approval replay. Decide whether F6 should use revision-only idempotency and whether admission keys require an explicit compatibility phase. Resolve behavior for a replay after expiration or process restart before locking the interface. |
> | API-02 | `sequences` | Add the first verified binding exchange for an undated project. Existing journal confirmation and the server-issued instance ID are modeled, but F6 begins once the film is resolved and omits how the CLI securely receives the ID. Define how a pending same-revision sync is re-entered through existing commands and how the CLI reports and exits when it saved approval locally but the Studio has not confirmed it. |
> | API-03 | `sequences` | Clarify how the Studio clients transition from FastAPI `detail` responses to `{code,message,details?}`, including validation and target-not-found errors currently absent from the runtime diagrams. The web helper reads `detail`; the CLI wraps a failed HTTP response. Confirm the safe status mapping and cover preparation, scope and approval failures through both consumers before locking the payload. |
>
> — `contracts/api-sync-report.md §Open questions, API-01 / API-02 / API-03, abridged` · [Full text](../contracts/api-sync-report.md)

## Acceptance criteria

### AC-06 (US-05) — cross-context

> **Given** two films have different approved looks
> **When** the Director switches between those films and generates in each
> **Then** each final prompt uses its own film’s approved look.
>
> — `spec.md §5, AC-06, verbatim` · [Full text](../spec.md)

### AC-08 (US-03) — compatibility

> **Given** a new or existing film has no approved look and its current stage already permits generation
> **When** the Director generates or regenerates a frame or clip
> **Then** generation can proceed without an added look. If the model is local, all generation instructions must still be in English.
>
> — `spec.md §5, AC-08, verbatim` · [Full text](../spec.md)

### AC-10 (US-05) — queued generation

> **Given** the Director requests frame or clip generation and then changes the approved look or switches films before the model starts
> **When** the queued generation runs
> **Then** it uses the film named by that request and the look approved for that film when the request was made. A separate regeneration request uses the approval in effect for its own film when that request is made.
>
> — `spec.md §5, AC-10, verbatim` · [Full text](../spec.md)

## Checklist

- [ ] The agent writes the visual text in English, explains it to the Director in their language, and synchronises the English text they approved. The studio adds this text to prompts, and local models accept only English.
- [ ] Capture exact Director-approved `lookText` and the approval revision in `.agents/skills/aimovie-guide/scripts/progress.cjs`, `.agents/skills/aimovie-guide/scripts/flow.cjs` and `.agents/skills/aimovie-guide/scripts/journal.cjs`. Preserve journal revision and locking behavior. Apply the verified legacy identity exchange once API-02 is resolved.
- [ ] Use the existing gateway policy boundary in `.agents/skills/aimovie-cli/scripts/studio.cjs` and `.agents/skills/aimovie-cli/scripts/policy.cjs`. Call sync after saving pending, report the settled pending result and confirm only the matching revision under lock. Keep skill instructions in their source folders.
- [ ] Cover identity reconciliation and sync outcomes in `tests/skills/identity.test.cjs` and `tests/skills/look-approval.test.cjs`.

## Edge cases

| Case | Behaviour |
|---|---|
| Combined journal description lacks exact approved visuals | Ask for approval of the visual text through the guided flow. |
| Write failure, network timeout or missing acknowledgement | Keep pending and retry with the same approval revision and text. |
| Acknowledgement arrives after newer approval | Do not mark the newer revision confirmed. |

## Definition of Done

- [ ] Guided CLI fake-server tests prove pending-before-send, matching confirmation, lost-ack retry, stale acknowledgement safety and exact legacy visual confirmation.
- [ ] Verify the applicable hard rules and pass the repository’s relevant lint and static checks.
