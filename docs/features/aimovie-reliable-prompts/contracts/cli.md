---
status: Draft
owner: Backend Lead
reviewers: []
updated_at: "2026-12-31"
feature_size: S
---

# CLI contract — aimovie-reliable-prompts

The existing [Studio gateway](../../../../.agents/skills/aimovie-cli/scripts/studio.cjs) remains the entry point for film generation. Its command and input conventions come from the [CLI skill](../../../../.agents/skills/aimovie-cli/SKILL.md). F1–F5 and US-01–05 govern generation. The existing [guided journal CLI](../../../../.agents/skills/aimovie-guide/scripts/progress.cjs) supplies approval evidence for F6 and US-05.

## Generate, regenerate and poll

| Existing entry point | Input and result |
|---|---|
| `studio.cjs shot`, `clip`, `regenerate` | Existing JSON input, including `project_id` and the relevant shot selection. Send available film context using the route's body or query parameters. The server verifies the context. Regeneration admits a fresh request using the approval then effective. |
| `studio.cjs job <operation>` | Existing project, request and model selection. Preserve stage, consent and reservation rules. On preparation refusal, surface the safe reason and instruct the Director to repeat normal generation after correcting the problem. Keep the chosen model. |
| `--submit-only` with `job`, `shot`, `clip` or `regenerate` | Return the existing reservation reference for admitted work, including jobs whose status has yet to be retrieved. |
| `studio.cjs resume` or `finish` | Existing JSON with `project_id` and `reservation_id`. `--once` requests one status check. Progress remains bound to the admitted job after project or approval changes. |
| `studio.cjs call <operation>` | Existing gateway operation keys and route discovery. Whenever an allowed call is film-bound, forward its project context via the declared route input. Preserve current gateway policy and classifications. |

Successful command output remains JSON on stdout, with exit 0 when the command completes normally. Existing failed and partial job outcomes retain their nonzero exit behavior. HTTP refusals use the existing CLI error channel on stderr and exit 1. Keep the safe server message and retry guidance in that channel. Ordinary gateway policy refusals retain their existing exit 2 behavior. Generation admission requires no replay header. Continue admitted work with its reservation. Prefer the structured server message on failure and fall back to the existing `detail` response.

Example continued-status input to `resume --once`

```json
{"project_id":"test-film","reservation_id":"test-reservation"}
```

Example existing gateway error shape for failed preparation

```json
{"code":"studio.request_failed","message":"Generation did not start. Instructions for a local model must be in English. Translate these words and generate again: туман над річкою. Correct the request, then repeat the same command and model.","details":{"status":422,"reason":"generation.prompt_preparation_failed"}}
```

## Guided look approval

`progress.cjs approve-idea` reads the existing stdin JSON fields `key`, `revision`, `description` and `words`. The draft adds `lookText` for exact Director-approved visual text. For legacy material, use unambiguous approved visual text or obtain confirmation through the guided flow. Capture the journal approval revision once and save pending state before invoking the Studio gateway. In the journal result, use `flow.idea.lookApproval.syncStatus` to report `pending` or `confirmed`. HTTP rejection, write failure, timeout or missing acknowledgement leaves the approval pending with safe feedback. Retrying sync repeats the recorded revision and text. A delayed acknowledgement cannot confirm another revision.

Example approval input

```json
{"key":"test-journal","revision":3,"description":"A cyclist stops beside a lamp.","words":"I approve this look.","lookText":"Soft backlight and muted blue shadows."}
```

The [HTTP contract](./openapi.yaml) carries `approval_revision`, `look_text` and the resolved creation identity. The journal keeps its existing camelCase convention. For an undated film, the existing identity reconciliation confirms the association before requesting the binding. Store the server-issued instance ID with that journal. On guided resume, retry a pending sync using its stored revision and text. A locally saved approval still exits 0 with its pending status and retry guidance in the JSON result when the Studio has yet to acknowledge it.
