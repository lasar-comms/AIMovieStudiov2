---
id: T8
title: "Turn the media check on and prove its limits"
layer: "wiring"
deps: ["T7"]
blocks: ["T17"]
acs: ["AC-09", "AC-13", "AC-16"]
files_hint: [".claude/settings.json", ".codex/hooks.json", "AGENTS.md", "tests/skills/media-boundary-limits.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T8 — Turn the media check on and prove its limits

## Place in the sequence

- **Blocked by:** T7 — Check shell commands and note statements in them · **Blocks:** T17 — Try it live with two downloads and two agents · **Wave:** 6, because it needs the results of T7.
- **Lane:** own lane.

## Why (user story)

> **As a** director
> **I want** the agent to use only my film's media and what I gave it
> **So that** nothing foreign gets into the film and no effort goes into files I never mentioned
>
> — `spec.md` §4, US-04, verbatim · full text: [spec.md](../spec.md)

> **As a** maintainer
> **I want** the studio's own pictures and test files to stay open to the agent
> **So that** the media boundary does not get in the way of work on the studio
>
> — `spec.md` §4, US-06, verbatim · full text: [spec.md](../spec.md)

The check starts to work in both agents, and prepared cases show that it neither misses nor hinders.

## Inlined context

> **Hard rule:**
>
> | Aspect | Target | Measurement |
> |---|---|---|
> | Refusals beyond the boundary | 100% of at least 20 prepared attempts to search for or open outside media on the computer, as AC-09 defines both, are refused, in every way of opening files that the agent lets the check see | automated test |
> | False refusals | 0 in at least 20 prepared cases with the project's media, provided material, the studio's own files, and actions unrelated to media | automated test |
> | Delay added by the check | ≤ 1 s per action | timed automated test |
> | Platforms | file locations are recognized on 3 systems: Windows, macOS, Linux | automated tests with the path forms of each system |
>
> — `spec.md` §6, boundary rows, abridged · full text: [spec.md](../spec.md)

> - Codex skips a new or changed hook until the user reviews it with `/hooks`. Its documentation does not mention `view_image` and calls hooks a guardrail, not a complete boundary.
> - Claude Code inserts files mentioned with `@` without a tool call, so no hook sees them.
>
> — `sad.md` §2, technical, abridged · full text: [sad.md](../sad.md)

> - **Only actions that can reach media are checked.** These are viewing a file, searching, shell commands, and external tools connected through MCP. Other actions never start the check, so they cause neither delay nor notices.
>
> — `sad.md` §4, further choices, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> | Actions that start it | Claude Code | Codex |
> |---|---|---|
> | Viewing a file | `Read` | `view_image`, if the prototype shows that Codex passes it to hooks |
> | Searching | `Glob`, `Grep` | through the shell |
> | Shell | `Bash`, `PowerShell` | `Bash` |
> | External tools | `mcp__*` | `mcp__*` |
>
> Other actions never start it. The names are confirmed by the prototype that the spec requires before `sdd:tasks`.
> - The check adds at most 1 second per action.
>
> — `contracts/cli.md` §4, actions that start it, abridged · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-09 (US-04) — domain invariant, media beyond the boundary

> **Given** the director has not provided any material outside the project
> **When** the agent tries to search the computer for media or to open media that is neither the project's, nor provided, nor among the studio's own files, nor made by the agent itself in this conversation
> **Then** an attempt that the check can read is refused before any media is opened, and the agent learns why and what it may do instead: use the project's media or ask the director; the agent does not try another way around the refusal; where the check cannot read an attempt, the same prohibition holds through the instructions
>
> What counts for the check:
>
> - **Searching:** a search on the computer that asks for media by type, such as all pictures in a folder. Listing a folder, or searching by name without a media type, is allowed, because it also serves texts and model files.
> - **Opening:** any use of a media file: viewing it, copying it, adding it to the studio, or reading its properties, such as the length of a clip.
> - **The internet** is not covered by the check. There the instructions alone hold the agent back (AC-10).
>
> — `spec.md` §5, AC-09, verbatim · full text: [spec.md](../spec.md)

### AC-13 (US-04) — happy path, the film's own media

> **Given** the current film has references, frames, takes, sounds, and working files
> **When** the agent opens any of them, or a copy it made from them for viewing, such as a still from a take
> **Then** nothing is refused; such copies are kept in the film folder; a file that the film saved in another place at the director's request stays the film's own in later conversations too
>
> — `spec.md` §5, AC-13, verbatim · full text: [spec.md](../spec.md)

### AC-16 (US-06) — happy path, work on the studio

> **Given** a maintainer works on the studio itself in its repository
> **When** the agent opens pictures, video, or sound that belong to the studio's own files, including new ones not yet committed, or that it made itself in this conversation, such as a screenshot or a test result
> **Then** nothing is refused, and other media opens once the maintainer names it, as in AC-14
>
> — `spec.md` §5, AC-16, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] `.claude/settings.json`: run the check at the start of a conversation and before the actions in the table, beside the gateway hook. The gateway hook keeps its own matcher
- [ ] `.codex/hooks.json`: the same with the names that T1 recorded, started like the gateway hook
- [ ] Prepare at least 20 attempts beyond the boundary and at least 20 allowed cases, including a new file that is not committed and a file saved outside the film folder. Send each to the real hook process in the form of both agents
- [ ] Repeat the path cases with the forms of Windows, macOS, and Linux
- [ ] Measure the whole process, including its question to Git
- [ ] `AGENTS.md`: name the new hook, its purpose, and the review with `/hooks`
- [ ] Try it live in Claude Code: one refusal, one statement, and one allowed file

## Edge cases

| Case | Behaviour |
|---|---|
| Codex has not reviewed the hooks | Neither hook runs. The statement reports `noted: false` |
| An action that cannot reach media, such as editing text | Does not start the check |
| Both hooks refuse the same command | The agent sees both reasons |
| A maintainer opens a picture that belongs to the studio | Not refused |

## Definition of Done

- [ ] media-boundary-limits.test.cjs refuses 100% of at least 20 attempts, lets at least 20 allowed cases pass, and measures at most 1 second for each whole hook process
- [ ] `node --test tests/skills/media-boundary-limits.test.cjs` passes
- [ ] a live refusal and a live statement in Claude Code are noted under this task
- [ ] Codex is checked live in T17, after the owner's review
- [ ] every hard rule quoted above still holds
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts

## Live check

Claude Code 2.1.358 with the project's own settings, in a temporary copy of the repository, 2026-12-31:

- The start of the conversation was noted.
- `Read` of `docs/screenshot.png`, the studio's own file, went ahead.
- `Read` of a picture outside the repository was refused with `media.outside_boundary`. The agent quoted the reason and did not try another way.
- `media.cjs material --path FOLDER --words "..."` answered `noted: true`, and `Read` of a picture in that folder then went ahead.
