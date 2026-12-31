---
id: T6
title: "Check viewing, searching, and external tools before they run"
layer: "ports"
deps: ["T1", "T5"]
blocks: ["T7"]
acs: ["AC-09"]
files_hint: [".agents/hooks/media-boundary.cjs", "tests/skills/media-boundary.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T6 — Check viewing, searching, and external tools before they run

## Place in the sequence

- **Blocked by:** T1 — Record what Claude Code and Codex really send to a hook, T5 — Decide which media is open · **Blocks:** T7 — Check shell commands and note statements in them · **Wave:** 4, because it needs the results of T1 and T5.
- **Lane:** shares `media-boundary.cjs` with T7 — serialized.

## Why (user story)

> **As a** director
> **I want** the agent to use only my film's media and what I gave it
> **So that** nothing foreign gets into the film and no effort goes into files I never mentioned
>
> — `spec.md` §4, US-04, verbatim · full text: [spec.md](../spec.md)

This is the check itself for every action except shell commands, which follow in T7.

## Inlined context

> | Aspect | Target | Measurement |
> |---|---|---|
> | Unreadable action | 100% of actions whose format the check does not recognize go ahead with a notice that they were not checked, as with the existing guard; if only the file being opened cannot be worked out, the action goes ahead without a notice and the instructions apply | automated test |
>
> — `spec.md` §6, Unreadable action, abridged · full text: [spec.md](../spec.md)

> - Claude Code and Codex start a hook as a separate process before an action and pass JSON on stdin. Both pass `session_id`, `cwd`, `tool_name`, and `tool_input`. Exit code 2 with a reason on stderr refuses the action. `systemMessage` shows a notice without refusing.
> - Matching hooks of one event run at the same time, so one hook cannot rely on the result of another.
>
> — `sad.md` §2, technical, abridged · full text: [sad.md](../sad.md)

> - If the file cannot be worked out, the action goes ahead without a notice. If the format of a checked action is unknown, it goes ahead with a notice that it was not checked.
> - The refusal names the place, what is open now, and the two ways on: use the film's media, or ask the director.
>
> — `sad.md` §6, rules behind the media check, abridged · full text: [sad.md](../sad.md)

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Unusual commands, such as a script in a file, hide which media they open | Low | The instructions apply, as for the existing guard | neskor |
>
> — `sad.md` §11, risk, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> - **Start:** the earliest `at` in the note. A resumed conversation can add another `start` line, which therefore changes nothing. If the hook did not run at the beginning, the first check writes the line, and earlier files do not count as made by the agent.
> - The hook notes a statement before the command runs, so the film or file may not exist. Such a line opens nothing, and the command tells the agent.
>
> — `data-model.md` §`note_line`, rules, abridged · full text: [data-model.md](../data-model.md)

## API contract

> | Event | What it does |
> |---|---|
> | Start of a conversation | Notes the start, and removes notes unchanged for 30 days. Prints nothing |
> | Before an action | Judges the action, then notes the statements in it if it was not refused |
>
> | Answer | Exit | Output |
> |---|---|---|
> | No objection | 0 | Nothing |
> | Not checked | 0 | stdout: `{"systemMessage": "The media check could not read this action, so it was not checked."}` |
> | Refused | 2 | stderr: the code, a colon, and the reason in plain English |
>
> | Code | When | What the agent does |
> |---|---|---|
> | `media.outside_boundary` | The action would open media beyond the boundary | Uses the film's media, or asks the director. If the director has already named it, states it and repeats the action |
> | `media.search_outside` | The action searches for media by type in a place that is not open | The same. In the studio's repository, searches the files Git knows, with `git ls-files` |
>
> A refusal names the place, what is open now, the statement command, and the two ways on. It says separately when no film is stated yet, and when the file belongs to another film. The agent never tries another way to the same file (AC-09).
>
> — `contracts/cli.md` §4, events, answers, and codes, abridged · full text: [cli.md](../contracts/cli.md)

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

- [ ] `media-boundary.cjs`: read one JSON object from stdin. Like the gateway hook, it runs when it is loaded, because Codex starts it with `require`
- [ ] Start of a conversation: note the start, remove old notes, print nothing
- [ ] Viewing: take the path from the fields that T1 recorded for each agent
- [ ] `Glob` and `Grep`: a pattern or type that asks for media is a search from its folder. A pattern without a media type goes ahead
- [ ] External tools: judge every text in the input that is a path to a media file, and leave other text alone
- [ ] Judge with the rules of T5 and give the three answers of the contract. Leave shell commands without an objection until T7
- [ ] If the note has no start, write it at the first check

## Edge cases

| Case | Behaviour |
|---|---|
| Input that is not JSON, or a known tool with unknown fields | Goes ahead with the notice |
| An external tool without a path in its input | Goes ahead without a notice |
| A file that does not exist | Goes ahead. The action fails by itself |
| A text or model file outside the project | Goes ahead. Only media is limited |
| The notes folder cannot be written | The action is judged by what is known, and nothing crashes |

## Definition of Done

- [ ] media-boundary.test.cjs sends the samples of T1 to the hook process and gets the exit code and output of the contract for each answer
- [ ] `node --test tests/skills/media-boundary.test.cjs` passes
- [ ] the hook never writes to stdout when it has no objection
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
