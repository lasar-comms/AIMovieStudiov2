---
id: T1
title: "Record what Claude Code and Codex really send to a hook"
layer: "tests"
deps: []
blocks: ["T6"]
acs: ["AC-09"]
files_hint: ["tests/skills/helpers/hook-inputs.cjs", "tests/skills/hook-inputs.test.cjs", "docs/features/aimovie-thrifty-agent/hook-inputs.md", "docs/features/aimovie-thrifty-agent/spec.md", "docs/features/aimovie-thrifty-agent/sad.md", "docs/features/aimovie-thrifty-agent/contracts/cli.md"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T1 — Record what Claude Code and Codex really send to a hook

## Place in the sequence

- **Blocked by:** nothing · **Blocks:** T6 — Check viewing, searching, and external tools before they run · **Wave:** 1, because it needs nothing first.
- **Lane:** own lane.

## Why (user story)

> **As a** director
> **I want** the agent to use only my film's media and what I gave it
> **So that** nothing foreign gets into the film and no effort goes into files I never mentioned
>
> — `spec.md` §4, US-04, verbatim · full text: [spec.md](../spec.md)

The check can only refuse what it can read, so this task replaces assumptions about its input with recorded facts.

## Inlined context

> - [ ] Which ways of opening media can the check see in each agent? Default now: treat Claude Code and Codex as different, prove each with a prototype, and leave to the instructions what an agent does not show to the check. — owner: neskor, due: before sdd:tasks
>
> — `spec.md` §8, question 2, abridged · full text: [spec.md](../spec.md)

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Open question of the spec: which ways of opening media can the check see in each agent? | Open question | Resolve before `sdd:tasks`; record the real input of Claude Code and Codex with a prototype. Look at `view_image` in Codex, and at whether subagents and resumed conversations keep the `session_id` in Claude Code. What an agent does not show stays with the instructions | neskor |
>
> — `sad.md` §11, open question, abridged · full text: [sad.md](../sad.md)

> | Point | Default in this model | Decide in |
> |---|---|---|
> | Some file systems do not give a creation time | The time of the last change is used instead | prototype before `sdd:tasks` |
> | Whether a resumed conversation or a subagent keeps the `session_id` | If not, the agent states everything again (sad §11) | prototype before `sdd:tasks` |
>
> — `data-model.md` §Open points, prototype rows, abridged · full text: [data-model.md](../data-model.md)

> The agent program starts it. An agent never does. It reads one JSON object from stdin with `session_id`, `cwd`, `hook_event_name`, `tool_name`, and `tool_input`.
>
> | Actions that start it | Claude Code | Codex |
> |---|---|---|
> | Viewing a file | `Read` | `view_image`, if the prototype shows that Codex passes it to hooks |
> | Searching | `Glob`, `Grep` | through the shell |
> | Shell | `Bash`, `PowerShell` | `Bash` |
> | External tools | `mcp__*` | `mcp__*` |
>
> Other actions never start it. The names are confirmed by the prototype that the spec requires before `sdd:tasks`.
>
> — `contracts/cli.md` §4, actions, abridged · full text: [cli.md](../contracts/cli.md)

The spec, the architecture, and the data model wanted this prototype before the breakdown. It was not made, so it comes first and holds back only T6 and what follows it.

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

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

## Checklist

- [ ] In a temporary copy of the repository outside this checkout, register a probe hook that writes its stdin to a file, for the start of a conversation and for every action. Never commit the probe or its settings
- [ ] Claude Code: record viewing an image, `Glob`, `Grep`, a shell command, an MCP tool, a subagent that opens a file, and a resumed conversation
- [ ] Codex: the owner trusts the copy and reviews the probe with `/hooks`. Then record the start of a conversation, a shell command, `view_image`, and an MCP tool
- [ ] Compare `session_id` between a conversation, its subagent, and the resumed conversation
- [ ] Check whether Node gives a real creation time (`birthtime`) for a file that is newly written, copied, moved, and downloaded. Name the systems tried, and mark the others as not tried
- [ ] Save the inputs as samples in `tests/skills/helpers/hook-inputs.cjs`, one for each agent and kind of action, with invented paths and IDs. Mark each one as recorded or as taken from the documentation
- [ ] Write the answers, versions, and dates to `hook-inputs.md`. Then close the question in `spec.md` §8 and `sad.md` §11, and correct the table of actions in `contracts/cli.md` §4 if a name differs

## Edge cases

| Case | Behaviour |
|---|---|
| Codex does not pass `view_image` to hooks | Recorded as not visible. The matcher leaves it out, and the instructions hold the boundary there |
| A subagent or a resumed conversation gets another `session_id` | Recorded. The agent states the film and the material again |
| A file system gives no creation time | The time of the last change is used instead |
| Codex cannot be tried now | Its samples are marked as taken from the documentation, and the live check moves to T17 |

## Definition of Done

- [ ] hook-inputs.md answers every open question about both agents, and hook-inputs.test.cjs proves that each recorded sample has the fields the check reads and holds no personal path
- [ ] `node --test tests/skills/hook-inputs.test.cjs` passes
- [ ] `hook-inputs.md` answers: tool names and fields, start of a conversation, `session_id`, `view_image`, creation time
- [ ] no probe hook, real path, or real ID is left in the repository
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
