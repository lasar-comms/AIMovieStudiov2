---
id: T3
title: "Remember the files a film saves outside its folder"
layer: "infra"
deps: []
blocks: ["T4"]
acs: ["AC-13"]
files_hint: [".agents/skills/aimovie-guide/scripts/journal.cjs", ".agents/skills/aimovie-guide/scripts/files.cjs", ".agents/skills/aimovie-cli/scripts/studio.cjs", "tests/skills/helpers/journals.cjs", "tests/skills/saved-elsewhere.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T3 — Remember the files a film saves outside its folder

## Place in the sequence

- **Blocked by:** nothing · **Blocks:** T4 — State the current film and provided material · **Wave:** 1, because it needs nothing first.
- **Lane:** shares `aimovie-guide/scripts/files.cjs` with T5; `aimovie-cli/scripts/studio.cjs` with T14 — serialized.

## Why (user story)

> **As a** director
> **I want** the agent to use only my film's media and what I gave it
> **So that** nothing foreign gets into the film and no effort goes into files I never mentioned
>
> — `spec.md` §4, US-04, verbatim · full text: [spec.md](../spec.md)

A file the film saved in another place stays its own in later conversations only if the journal keeps the place.

## Inlined context

> - **Places outside the film folder are remembered.** When a film saves a file elsewhere at the director's request, as a working file, an export, or a download from the studio, its journal keeps the path. Later conversations then treat the file as the film's own.
>
> — `sad.md` §4, further choices, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> A new optional array `savedElsewhere` in the journal.
>
> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `path` | string | required, absolute, unique in the film | Real place of a file that the film saved outside its folder at the director's request |
> | `at` | string | required | Last time it was saved there |
>
> - Added by saving a working file, an export, or a download from the studio, after the file was written. Each addition raises `revision` and gets a history entry, as every change does.
> - One entry stands for one file, not for its folder.
> - An entry whose file is gone opens nothing and is kept. The feature does not delete such files with the film.
>
> — `data-model.md` §`saved_elsewhere`, Entities: journal, verbatim · full text: [data-model.md](../data-model.md)

> | Data | Who may change it |
> |---|---|
> | `savedElsewhere` | Only the commands that save a file, under the journal lock. `save` refuses the field |
>
> — `data-model.md` §Write protection, savedElsewhere, abridged · full text: [data-model.md](../data-model.md)

## API contract

> When a film's file is written outside its folder at the director's request, its journal remembers the place (AC-13). This applies to:
>
> | Command | When |
> |---|---|
> | `progress.cjs files save` | `place` in the output is `asked` |
> | `studio.cjs export film`, `draft`, `edl`, `xml` | With `--out` outside the film folder |
> | `studio.cjs download` | With `--out` outside the film folder, for media of a film |
>
> - The output gains `remembered`: `true`, `false` if the journal could not be changed or the film has none, or `null` if the file lies in the film folder. If it is `true`, the output also has the new `key` and `revision`.
> - `remembered: false` does not make the command fail, because the file is saved. The agent says that a later conversation will need the director to name the file again.
> - Saving to the same place again only renews the time. `--out` still never overwrites a file.
> - `progress.cjs save` refuses the field `savedElsewhere` with `journal.field_protected`.
>
> — `contracts/cli.md` §Files saved elsewhere, §5, verbatim · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-13 (US-04) — happy path, the film's own media

> **Given** the current film has references, frames, takes, sounds, and working files
> **When** the agent opens any of them, or a copy it made from them for viewing, such as a still from a take
> **Then** nothing is refused; such copies are kept in the film folder; a file that the film saved in another place at the director's request stays the film's own in later conversations too
>
> — `spec.md` §5, AC-13, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] `journal.cjs`: accept the optional `savedElsewhere` with unique absolute paths, and refuse a damaged one
- [ ] `journal.cjs`: add one function that remembers a saved file by `key`, under the journal lock. It needs no `revision` from the caller, raises it, and writes a history entry. The same path only gets a new time
- [ ] `journal.cjs`: `save` refuses the field with `journal.field_protected`. Today it gives `input.invalid`
- [ ] `files.cjs`: `files save` remembers the file when `place` is `asked`
- [ ] `studio.cjs`: `export film`, `draft`, `edl`, `xml`, and `download` remember the file after it is written. `download` finds the film by the project ID in the address, also when the target needs no film folder
- [ ] Add `remembered`, and with `true` the new `key` and `revision`, to the output of each command

## Edge cases

| Case | Behaviour |
|---|---|
| The journal is locked, damaged, or missing | The file stays, the command succeeds, and `remembered` is `false` |
| The file lands in the film folder | `remembered` is `null`, and the journal does not change |
| The target folder is a link | The real place of the file is stored |
| A draft render could not be written to `--out` | Nothing is remembered |
| `download` of a file from `/assets/generated/` | It belongs to no film: `remembered` is `false` |
| A journal of the previous version | Opens unchanged and is not rewritten on reading |

## Definition of Done

- [ ] saved-elsewhere.test.cjs shows that every command in the contract remembers a file saved outside the film folder, and that the saved file survives a journal that cannot be changed
- [ ] `node --test tests/skills/saved-elsewhere.test.cjs` passes
- [ ] `film-files.test.cjs`, `export-film.test.cjs`, and `journal-storage.test.cjs` still pass
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
