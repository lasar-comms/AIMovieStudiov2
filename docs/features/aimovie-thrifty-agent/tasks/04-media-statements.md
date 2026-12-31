---
id: T4
title: "State the current film and provided material"
layer: "app"
deps: ["T3"]
blocks: ["T5"]
acs: ["AC-12", "AC-14", "AC-15"]
files_hint: [".agents/skills/aimovie-guide/scripts/media.cjs", "tests/skills/helpers/conversations.cjs", "tests/skills/media-statements.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T4 — State the current film and provided material

## Place in the sequence

- **Blocked by:** T3 — Remember the files a film saves outside its folder · **Blocks:** T5 — Decide which media is open · **Wave:** 2, because it needs the results of T3.
- **Lane:** shares `aimovie-guide/scripts/media.cjs` with T5 — serialized.

## Why (user story)

> **As a** director
> **I want** to point to a file or folder anywhere on my computer
> **So that** the boundary never stops me from using my own material
>
> — `spec.md` §4, US-05, verbatim · full text: [spec.md](../spec.md)

The statement turns what the director named into something the check can know, and says at once when it is not there.

## Inlined context

> The hook writes the note, because only the hook receives the `session_id`. The command checks that the film or file exists and reports what is open and whether the check noted the statement.
>
> — `adr/0001-declare-film-and-material-by-command.md` §Decision outcome, decision, abridged · full text: [ADR-0001](../adr/0001-declare-film-and-material-by-command.md)

> - Without a stated film, the media of every film stays closed. A new statement of the current film replaces the previous one. Provided material stays.
> - Another film, or an item from it, that the director names as a source is stated as provided material. The current film stays current, and only what the director named is opened.
>
> — `sad.md` §6, rules behind the media check, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> The file name is the SHA-256 of the agent program's `session_id`, in lower case, plus `.jsonl`. The identifier comes from outside, so it is never used as a path. Each line is one JSON object.
>
> — `data-model.md` §`conversation_note`, Entities: conversation note, verbatim · full text: [data-model.md](../data-model.md)

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `type` | string | required: `start`, `film`, `material` | |
> | `at` | string | required | |
> | `key` | string | journal key | For a film with a journal. The key never changes, even after the journal is linked to another project |
> | `projectId` | string | studio project ID | For a film that has no journal yet |
> | `path` | string | `material` only, absolute | File or folder as the director named it. A studio address `/assets/...` is stored as the local file it stands for |
> | `words` | string | required for `material` | |
>
> | `type` | Names | Meaning |
> |---|---|---|
> | `start` | nothing | The conversation began |
> | `film` | exactly one of `key`, `projectId` | The current film from now on |
> | `material` | exactly one of `path`, `key`, `projectId` | Provided material. `key` or `projectId` means a whole other film as a source; a single item of it is named by `path` |
>
> **Rules.**
>
> - **Start:** the earliest `at` in the note. A resumed conversation can add another `start` line, which therefore changes nothing. If the hook did not run at the beginning, the first check writes the line, and earlier files do not count as made by the agent.
> - **Current film:** the last `film` line. It replaces the earlier one.
> - **Material:** all `material` lines together. They stay when the film changes and end with the conversation.
> - The hook notes a statement before the command runs, so the film or file may not exist. Such a line opens nothing, and the command tells the agent.
> - The real place of a `path` is worked out at each check and not stored, because a link can change.
> - A line that cannot be read is skipped, and the others stay valid. At worst the agent has to state something again.
>
> — `data-model.md` §`note_line`, Entities: conversation note, verbatim · full text: [data-model.md](../data-model.md)

> | Data | Who may change it |
> |---|---|
> | Conversation note | Only `media-boundary.cjs`, by adding a line. No lock: one short line per write in append mode, so parallel actions lose nothing |
>
> Notes are readable only by the user (mode 0600), as the setup record is. They hold paths and the director's words, no file contents. When a conversation begins, notes unchanged for 30 days are removed. Only files with a name of the form above are touched.
>
> — `data-model.md` §Write protection, conversation note, abridged · full text: [data-model.md](../data-model.md)

## API contract

> | Command | Purpose | Criteria |
> |---|---|---|
> | `film --key KEY` | State the current film by its journal | AC-12, AC-13 |
> | `film --project ID` | State a film that has no journal yet | AC-12 |
> | `material --path PATH --words "..."` | State a file or folder the director provided | AC-14, AC-15, AC-16 |
> | `material --key KEY --words "..."` | State another whole film as a source | AC-12 |
> | `material --project ID --words "..."` | The same for a film without a journal | AC-12 |
>
> - The input is options and not JSON on stdin, because the check has to read the statement in the command line of every shell. `--key`, `--project`, and `--path` exclude each other.
> - `PATH` is a full path, or a studio address `/assets/...` for one item of another film.
>
> | Field | Meaning |
> |---|---|
> | `noted` | Whether the check noted this statement in the last 10 minutes |
> | `open` | What the statements of this conversation open now. `null` if `noted` is `false`. `film` is `null` if none is stated |
> | `film.places` | The film's stored media, its film folder, and files it saved elsewhere |
> | `material[]` | `{"path", "type"}` with `file` or `folder`, or `{"key", "projectId", "name", "type": "film"}` |
>
> | Code | When |
> |---|---|
> | `media.not_found` | The film, file, or folder does not exist or cannot be read. `details`: the given `key`, `projectId`, or `path`, and `reason`: `missing` or `not_readable`. Say which one and why, and ask for the right one. Do not look for similar files (AC-15) |
>
> A statement that ends with `media.not_found` opens nothing. A damaged journal gives `journal.damaged`, as in the studio contract.
>
> — `contracts/cli.md` §3, commands, output, and codes, abridged · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-12 (US-04) — cross-context, another film

> **Given** the studio holds several films
> **When** the agent works on one of them
> **Then** media of the other films stays closed, until the director names another film or an item from it as a source; the permission then covers only what the director named; when the director moves on to another film, media of the previous one closes, while provided material stays open until the conversation ends; before a film is chosen, media of every film stays closed until the director or maintainer names a film or an item
>
> — `spec.md` §5, AC-12, verbatim · full text: [spec.md](../spec.md)

### AC-14 (US-05) — happy path, provided material

> **Given** the director attaches a file, names a file or folder anywhere on the computer, or asks the agent to search a place they name, including the internet
> **When** the agent uses it
> **Then** it opens without a further question, a named folder or place covers the media inside it and nothing beside it, and the permission lasts for this conversation; what the film needs is saved with the film and is then the project's own
>
> — `spec.md` §5, AC-14, verbatim · full text: [spec.md](../spec.md)

### AC-15 (US-05) — error, the named file is not there

> **Given** the director named a file that does not exist or cannot be opened
> **When** the agent tries to use it
> **Then** it says which file could not be opened and why, and asks for the right one, without looking for similar files elsewhere
>
> — `spec.md` §5, AC-15, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] `media.cjs`: read a statement from the words of a command. The hook uses the same function, so both always understand a statement alike
- [ ] Note functions for the hook: name from the checksum of `session_id`, start line, added line, reading, and removal of notes older than 30 days
- [ ] Work out what a note opens: the start, the last film, all material, and the places of the film, including `savedElsewhere`
- [ ] The command: check that the film, file, or folder exists and can be read, look for the noted line of the last 10 minutes, and print the output of the contract
- [ ] Store a studio address `/assets/...` as the local file it stands for
- [ ] Follow `AIMOVIE_ROOT` and `AIMOVIE_PROGRESS_DIR`, as the other tools do

## Edge cases

| Case | Behaviour |
|---|---|
| A damaged line in a note | Skipped. The other lines stay valid |
| Two start lines | The earliest time counts |
| Two conversations noted the same statement within 10 minutes | `open` comes from the note with the latest line |
| The hook does not run | `noted` is `false` and `open` is `null`, with exit code 0 |
| A relative path, two targets, or empty words | `input.invalid`, nothing is stated |
| A file in the notes folder with another kind of name | Never touched by the removal |

## Definition of Done

- [ ] media-statements.test.cjs covers every note in the fixture list of the data model, each form of a statement, a missing and an unreadable target, and a statement that was not noted
- [ ] `node --test tests/skills/media-statements.test.cjs` passes
- [ ] the command never writes a note itself
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
