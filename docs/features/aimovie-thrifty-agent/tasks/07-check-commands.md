---
id: T7
title: "Check shell commands and note statements in them"
layer: "ports"
deps: ["T2", "T6"]
blocks: ["T8", "T16"]
acs: ["AC-09", "AC-14"]
files_hint: [".agents/hooks/media-boundary.cjs", ".agents/hooks/command-line.cjs", "tests/skills/media-commands.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T7 — Check shell commands and note statements in them

## Place in the sequence

- **Blocked by:** T2 — Move the reading of shell commands into a shared module, T6 — Check viewing, searching, and external tools before they run · **Blocks:** T8 — Turn the media check on and prove its limits, T16 — Tell the agent which media it may use · **Wave:** 5, because it needs the results of T2 and T6.
- **Lane:** shares `command-line.cjs` with T2; `media-boundary.cjs` with T6 — serialized.

## Why (user story)

> **As a** director
> **I want** the agent to use only my film's media and what I gave it
> **So that** nothing foreign gets into the film and no effort goes into files I never mentioned
>
> — `spec.md` §4, US-04, verbatim · full text: [spec.md](../spec.md)

> **As a** director
> **I want** to point to a file or folder anywhere on my computer
> **So that** the boundary never stops me from using my own material
>
> — `spec.md` §4, US-05, verbatim · full text: [spec.md](../spec.md)

Most ways of opening media, and every statement, go through the shell.

## Inlined context

> - Copying, adding to the studio, and reading properties count as opening. Input that the skill tools receive as JSON is read too, and so is the studio's local address of a stored file. The director's quoted words in that input are not taken for a path.
> - If the file cannot be worked out, the action goes ahead without a notice. If the format of a checked action is unknown, it goes ahead with a notice that it was not checked.
>
> — `sad.md` §6, rules behind the media check, abridged · full text: [sad.md](../sad.md)

> 1. **The agent declares by command** — it runs a short command that names the film, or a file or folder with the director's words. The check sees the command and notes the statement under the `session_id` of the conversation.
>
> — `adr/0001-declare-film-and-material-by-command.md` §Considered options, option 1, chosen, abridged · full text: [ADR-0001](../adr/0001-declare-film-and-material-by-command.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> - The hook notes a statement before the command runs, so the film or file may not exist. Such a line opens nothing, and the command tells the agent.
>
> — `data-model.md` §`note_line`, rules, abridged · full text: [data-model.md](../data-model.md)

## API contract

> - A **search** asks for files by a media type, such as `*.png`. It is open if its starting folder is open, or lies in the repository and holds no film. A listing, or a search by name without a media type, goes ahead.
> - A shell pattern in one folder, such as `shots/*.png`, is judged by the files it matches now.
> - In input for the skill tools, paths and `/assets/...` addresses are judged, also in a file passed with `--input`. The fields that hold the director's words are not. The studio's local address of a stored file counts as that file.
> - Text that a command only prints or stores, such as a commit message, is not a path.
> - If the file cannot be worked out, the action goes ahead without a notice. If Git does not answer about a file in the repository, it goes ahead with the notice "Not checked".
>
> — `contracts/cli.md` §What is judged, §4, abridged · full text: [cli.md](../contracts/cli.md)

> - Write the values out in full. The check does not know the value of a variable that was set earlier.
> - **Run a statement as an action of its own** and wait for its answer. It counts from the next action on. Everything else in the same command line is judged by what was open before.
>
> — `contracts/cli.md` §3, rules, abridged · full text: [cli.md](../contracts/cli.md)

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

### AC-14 (US-05) — happy path, provided material

> **Given** the director attaches a file, names a file or folder anywhere on the computer, or asks the agent to search a place they name, including the internet
> **When** the agent uses it
> **Then** it opens without a further question, a named folder or place covers the media inside it and nothing beside it, and the permission lasts for this conversation; what the film needs is saved with the film and is then the project's own
>
> — `spec.md` §5, AC-14, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] Read the command line with `command-line.cjs`, including folders changed with `cd`, variables set in the same line, inner shells, and files read with `<`
- [ ] Judge each word that names an existing media file. Leave out text that is only printed or stored, such as a commit message
- [ ] Recognize searches for media by type, such as `find -name "*.png"`, `rg --files -g`, `mdfind`, and `Get-ChildItem -Recurse -Filter`
- [ ] Judge a pattern in one folder, such as `shots/*.png`, by the files it matches now
- [ ] Skill tools: judge paths and `/assets/...` addresses in `--json`, here-documents, and files passed with `--input`, except the fields that hold the director's words
- [ ] Count the studio's local address of a stored file, such as `http://localhost:8001/assets/...`, as that file
- [ ] Find statements with the function of T4. Judge the whole line by what was open before, then note them if nothing was refused

## Edge cases

| Case | Behaviour |
|---|---|
| A statement and the use of the file in one line | Refused. The statement counts from the next action, so nothing is noted either |
| The path is in a variable that was set earlier | Goes ahead without a notice |
| `words` that contain a path to a photo | Not judged |
| `git commit -m "add wolf.png"`, `echo photo.jpg` | Goes ahead |
| `ls ~/Pictures`, or `find . -name "forest*"` | Goes ahead, because no media type is asked for |
| `ffmpeg` that writes a new file | Its result does not exist yet and is not refused. Its inputs are judged |

## Definition of Done

- [ ] media-commands.test.cjs refuses copying, reading properties, uploading, and searching beyond the boundary in bash and PowerShell, and lets the harmless commands of the contract pass
- [ ] `node --test tests/skills/media-commands.test.cjs` passes
- [ ] `gateway-guard.test.cjs` still passes unchanged
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
