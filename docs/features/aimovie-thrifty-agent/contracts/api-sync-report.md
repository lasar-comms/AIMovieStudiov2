---
status: Draft
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
---

# Contract sync report — aimovie-thrifty-agent

Contract: [cli.md](./cli.md). The form comes from `target_surfaces: [cli]` in `sad.md`. Sources: `data-model.md`, `sad.md` §4 to §6, `spec.md` §4 and §5, ADR-0001 to 0004, the contracts of [aimovie-skills-polish](../../aimovie-skills-polish/contracts/cli.md), [aimovie-first-setup](../../aimovie-first-setup/contracts/cli.md), and [aimovie-guided-project](../../aimovie-guided-project/contracts/cli.md), and the current scripts, hook, and studio code. The contract covers only changes to those three. There is no `events.md`, because the feature publishes no events.

## Section A — field origins

Fields with the same origin share a row. **high**: a field of the data model. **medium**: computed, or response-only. **low**: taken only from a sequence message.

| Field | Origin | Confidence |
|---|---|---|
| all director decisions: `words` | data-model.md → `words` of note line, `lastResume`, given-up download | high |
| `downloadId` in output and input | data-model.md → `id` of download, waiting, given-up, and unreported download | high |
| `models` | data-model.md → unreported download, "the consent items name the files, and so the model" | medium |
| `remainingBytes` | spec AC-02, AC-05; data-model.md → `lastResume.receivedBytes` for damaged files | medium |
| `next.move`, `next.reason` | data-model.md → Next move | high |
| `news[]` with `finished` | data-model.md → `unreportedDownloads` | high |
| `news[]` with `stopped` | data-model.md → Derived values, News | high |
| `waiting` | data-model.md → `waitingDownload` | high |
| `givenUp[]`, `givenUpDownloadId` | data-model.md → `givenUpDownloads` | high |
| `download list` → `volumes[].needed` | sad.md §6 → Rules behind downloads, space for both together | medium |
| `download.ask_director` → `reason`, `volumes` | data-model.md → Next move; ADR-0004 | high |
| `media.cjs` → `--key`, `--project`, `--path`, `--words` | data-model.md → note line `key`, `projectId`, `path`, `words` | high |
| `statement` | data-model.md → note line `type` | high |
| `noted` | sad.md §11, Codex risk; data-model.md → Indexes, "Statement just noted" | medium |
| `open.film.places` | data-model.md → Derived values, The film's own media | medium |
| `open.material[]` → `type` | data-model.md → note line, `material` names a path or a whole film | medium |
| `media.not_found` → `reason` | spec AC-15; sad.md §6 critical flow 5 | medium |
| hook input: `session_id`, `cwd`, `tool_name`, `tool_input` | sad.md §2; `studio-gateway.cjs` | medium |
| hook input: `hook_event_name`; tool name `view_image` | sad.md §2, §11: to be recorded with the prototype | low |
| hook answers: exit 2, `systemMessage` | sad.md §2, §8; `studio-gateway.cjs` | medium |
| `model.not_installed` → `download` | sad.md §4, "The gateway tells how much is left"; §6 critical flow 3 | medium |
| `remembered`, `key`, `revision` of saved files | data-model.md → `savedElsewhere` | medium |

The **low** row is settled by the prototype that is due before `sdd:tasks`.

## Section B — drift checklist

| # | Point | Result |
|---|---|---|
| 1 | Command ↔ data model (core) | ✓ Every command reads or writes the setup record, a conversation note, or `savedElsewhere` |
| 2 | Error code ↔ repo definition (core) | ✓ No error registry found: codes are string literals in the scripts. New codes are this contract's proposal; run `--reconcile` once the code defines them |
| 3 | Validation ↔ constraint (core) | ✓ Statement types, targets, IDs, reasons, and the single queue place match the model |
| 4 | Contract ↔ sequences (supporting) | ✗ Every §6 branch has a result or a code, but some commands and codes have no branch. See finding 1 |

### Coverage

- All 16 criteria are referenced in the contract. AC-01, AC-03, AC-10, and AC-11 are met only by the instructions, and AC-05, AC-06, and AC-08 partly. Contract §6 lists them.
- `next.reason` holds the four reasons that §6 names in flows 2 and 4.

## Findings

| # | Finding | Resolution |
|---|---|---|
| 1 | §6 has no branch for: a stop by the director, giving a download up, a statement that the check did not note, and a second download agreed while the first is stopped. The rules below the flows name the first two only | Saved as an open question, see OQ-1. The contract follows the rules in `sad.md` and the data model |
| 2 | "Changes in one write" in the data model has no row for giving up a **waiting** download, or for resuming a given-up one while another is unfinished | The entities already hold every field that this needs. Saved as an open question, see OQ-2 |

## Decisions made here

These go beyond the sources and should be confirmed in review.

| Topic | Decision |
|---|---|
| Director's answer about a stopped download (open point of the data model) | Two commands, `download resume` and `download give-up`, with JSON on stdin like other decisions. `sad.md` speaks of `download start` with the director's words. The effect is the same, but the ID keeps an old answer from reaching another download |
| How recent a noted statement must be (open point) | 10 minutes, as proposed. After that, `noted` is `false` and the statement is repeated |
| Repeated question (open point) | The agent asks once per conversation, then only when the director asks or wants work that needs the model |
| Stop of a download that already broke off | It is recorded too. Otherwise the next look would resume it against the director's wish |
| Giving up the waiting download | Allowed, so that the director can cancel a second download without touching the first |
| `download start` with a stopped download and a new agreement | It queues the new one and succeeds. It refuses only when nothing was changed |
| ComfyUI for a waiting download | Not needed, because its complete file list is stored. Resuming still needs it, as today |
| Statements as options | They break with JSON on stdin, because the check cannot read input that PowerShell builds with a pipe |
| Statement and use in one command line | The statement counts only from the next action on |
| A provided folder that contains the studio | It does not open the films inside |
| Shared folder `/assets/generated/` | It belongs to no film. Local images first land there (read in `comfy_image.py`), and the gateway saves a copy with the film |
| Shell pattern in one folder | Judged by the files it matches. `sad.md` looks only at the starting folder, which would refuse a pattern over the agent's own screenshots |
| Git does not answer | The action goes ahead with a notice, because the check must not stop work on the studio |
| Path that does not exist | Not refused, because nothing is opened |
| Journal cannot remember a place | The command still succeeds with `remembered: false`, because the file is saved |

## Open questions

| # | Question | Owner | Due |
|---|---|---|---|
| OQ-1 | Add the missing branches of finding 1 to §6 | `sequences` (neskor) | before the contract is finalized |
| OQ-2 | Add the two rows of finding 2 to "Changes in one write", and mark the first three open points of the data model as settled here | `data-model` (neskor) | before the contract is finalized |
| OQ-3 | Which tool names and fields do Claude Code and Codex really pass to the check? Already open in spec §8 and `sad.md` §11 | prototype (neskor) | before `sdd:tasks` |
