---
id: T5
title: "Decide which media is open"
layer: "domain"
deps: ["T4"]
blocks: ["T6"]
acs: ["AC-12", "AC-13", "AC-16"]
files_hint: [".agents/skills/aimovie-guide/scripts/media.cjs", ".agents/skills/aimovie-guide/scripts/files.cjs", "tests/skills/media-rules.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T5 — Decide which media is open

## Place in the sequence

- **Blocked by:** T4 — State the current film and provided material · **Blocks:** T6 — Check viewing, searching, and external tools before they run · **Wave:** 3, because it needs the results of T4.
- **Lane:** shares `aimovie-guide/scripts/files.cjs` with T3; `aimovie-guide/scripts/media.cjs` with T4 — serialized.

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

These rules give one answer for each file or search, whatever program asks.

## Inlined context

> - What is open: the current film's stored media, its film folder, and the places its journal remembers; provided material; the studio's own files; media the agent made in this conversation. Everything else that is media stays closed.
> - The media of all films is judged first. A file there is open only through its film or through the director's word, whatever its age and whatever Git says about it.
> - A path is judged by the place it really leads to, so a link cannot hide it. A provided folder covers what lies inside it and nothing beside it.
> - A search that asks for media by type is refused unless the place it starts from is open. A search over the whole repository would reach the films, so it is refused with a hint to search among the files Git knows. A listing, or a search by name without a media type, goes ahead.
>
> — `sad.md` §6, rules behind the media check, abridged · full text: [sad.md](../sad.md)

> - **Media the agent made is recognized by time.** A media file created after the conversation began counts as made by the agent, unless it lies among the media of a film. This covers screenshots and test results of any program.
>
> — `sad.md` §4, further choices, abridged · full text: [sad.md](../sad.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Media types | The image, video, and sound types that the film folder commands already know | `files.cjs` |
>
> — `sad.md` §8, Media types, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> | Value | Rule |
> |---|---|
> | Stored media of a film | The folder `backend/assets/<projectId>/` |
> | The film's own media | Stored media, film folder, and files in `savedElsewhere` |
> | Media made by the agent | Created after the start of the conversation, and not among the media of any film |
>
> — `data-model.md` §Derived values, media rows, abridged · full text: [data-model.md](../data-model.md)

## API contract

> The first matching row decides about a media file, at the place its path really leads to:
>
> | File | Answer |
> |---|---|
> | Among the media of any film (stored media, film folder, saved elsewhere) | Open only for the current film, or if it was provided |
> | Provided, or inside a provided folder | Open |
> | In the studio's repository, tracked by Git or not ignored | Open |
> | Created after the conversation started | Open, as made by the agent |
> | Any other media | `media.outside_boundary` |
>
> - A provided folder that merely contains the studio, such as the home folder, does not open the films in it. A film opens by being named itself (AC-12).
> - The studio's shared folder `/assets/generated/` belongs to no film. A result there is open in the conversation that made it. What a film uses is saved in the film's own folder.
> - A path that does not exist opens nothing and is not refused. The action fails by itself.
> - A **search** asks for files by a media type, such as `*.png`. It is open if its starting folder is open, or lies in the repository and holds no film. A listing, or a search by name without a media type, goes ahead.
> - If the file cannot be worked out, the action goes ahead without a notice. If Git does not answer about a file in the repository, it goes ahead with the notice "Not checked".
>
> — `contracts/cli.md` §What is judged, §4, abridged · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-12 (US-04) — cross-context, another film

> **Given** the studio holds several films
> **When** the agent works on one of them
> **Then** media of the other films stays closed, until the director names another film or an item from it as a source; the permission then covers only what the director named; when the director moves on to another film, media of the previous one closes, while provided material stays open until the conversation ends; before a film is chosen, media of every film stays closed until the director or maintainer names a film or an item
>
> — `spec.md` §5, AC-12, verbatim · full text: [spec.md](../spec.md)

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

- [ ] `files.cjs`: export the media types, the real place of a path, and the question to Git, so that they exist only once
- [ ] `media.cjs`: judge one file with facts given as data (films, note, Git, creation time). The first matching row of the contract decides
- [ ] Judge a search by the folder it starts from: open, in the repository without a film inside, or refused
- [ ] Return the code and the reason in plain English: the place, what is open now, the statement command, and the two ways on. Say separately when no film is stated, and when the file belongs to another film
- [ ] Ask Git with a time limit well below 1 second. No answer means "not checked"
- [ ] Use the creation time as T1 found it, or the time of the last change where there is none

## Edge cases

| Case | Behaviour |
|---|---|
| A link in an open folder that leads to a private photo | Judged by the photo: refused |
| The director provided the home folder, which contains the studio | Media of films stays closed |
| An old file in a film folder that Git would track | Still judged as media of the film |
| A new picture in the repository that is not committed | Open |
| A screenshot made in this conversation | Open, unless it lies among the media of another film |
| A search over the whole repository | Refused with the hint to use `git ls-files` |
| The same path in upper and lower case | Treated as equal |

## Definition of Done

- [ ] media-rules.test.cjs has a passing case for every row and rule of the contract section "What is judged" that concerns a file or a folder
- [ ] `node --test tests/skills/media-rules.test.cjs` passes
- [ ] the rules open no media file themselves
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
