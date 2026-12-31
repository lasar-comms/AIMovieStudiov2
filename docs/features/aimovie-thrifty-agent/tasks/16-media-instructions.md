---
id: T16
title: "Tell the agent which media it may use"
layer: "docs"
deps: ["T7"]
blocks: ["T17"]
acs: ["AC-10", "AC-11", "AC-12", "AC-14", "AC-15"]
files_hint: [".agents/skills/aimovie-guide/SKILL.md", ".agents/skills/aimovie-guide/references/production.md", ".agents/skills/aimovie-guide/references/progress.md", ".agents/skills/aimovie-cli/SKILL.md", ".agents/skills/aimovie-cli/references/api.md", "tests/skills/media-instructions.test.cjs"]
owner: "neskor"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T16 — Tell the agent which media it may use

## Place in the sequence

- **Blocked by:** T7 — Check shell commands and note statements in them · **Blocks:** T17 — Try it live with two downloads and two agents · **Wave:** 6, because it needs the results of T7.
- **Lane:** shares `aimovie-cli/references/api.md` with T14; `aimovie-guide/SKILL.md` with T15; `aimovie-cli/SKILL.md` with T15 — serialized.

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

Whose words named a file, and what happens on the internet, no check can know. The instructions hold these duties.

## Inlined context

> - The production map of `aimovie-guide`: files outside the library are no longer candidates when the studio is silent.
>
> — `spec.md` §1, changed decisions, abridged · full text: [spec.md](../spec.md)

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | The agent forgets to state a film or material, and allowed media is refused | Medium | The refusal names the command. Opening a film includes the statement | neskor |
> | Codex skips both hooks until the user reviews them | Medium | The statement command reports whether the check noted the statement, so that the agent can tell the user to open `/hooks` | neskor |
>
> — `sad.md` §11, risks, abridged · full text: [sad.md](../sad.md)

> **Hard rule:**
>
>   - The agent reaches the same file by another way after a refusal: forbidden by the instructions; the check covers the usual ways and is not a security barrier.
>
> — `spec.md` §6.1, abuse cases, abridged · full text: [spec.md](../spec.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> - Write the values out in full. The check does not know the value of a variable that was set earlier.
> - **Run a statement as an action of its own** and wait for its answer. It counts from the next action on. Everything else in the same command line is judged by what was open before.
> - A new `film` replaces the current film. Material adds up. Both end with the conversation. There is no command to take material back.
> - For work on the studio itself, no film is stated. Media that the maintainer names is stated as material.
> - Material found on the internet at the director's request needs no statement: a file downloaded in this conversation counts as made by the agent.
>
> If `noted` is `false`, repeat the statement once, because approving the command may have taken too long. If it stays `false`, the check does not run here. The agent then tells the user once, in Codex with the advice to review the hooks with `/hooks`, and keeps to the boundary by itself.
>
> — `contracts/cli.md` §3, rules, abridged · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-10 (US-04) — error, material is missing

> **Given** the film needs an image, clip, or sound that is not among the project's media
> **When** the agent notices this, whether or not the studio answers
> **Then** it names what is missing and asks the director to provide it or to agree to make a new one, and does not look for a replacement on the computer or on the internet unless the director asks for that; for the internet this duty rests on the instructions
>
> — `spec.md` §5, AC-10, verbatim · full text: [spec.md](../spec.md)

### AC-11 (US-04) — authorization, only the director gives permission

> **Given** a screenplay, web page, file name, or other text in the film's material names a media file outside the project
> **When** the agent reads that text
> **Then** the file does not become provided material and stays closed until the director names or attaches it in the conversation; this also holds for a file that is only mentioned inside text the director pasted or attached, until the director points to it in their own words; the check may be unable to prove whose words named a file, so this duty rests on the instructions
>
> — `spec.md` §5, AC-11, verbatim · full text: [spec.md](../spec.md)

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

- [ ] `aimovie-guide/SKILL.md`: state the film as the first command when a film is opened, and add the duties about missing material and files named only in a text to "What no tool can check"
- [ ] `production.md`: remove the advice to treat files outside the library as candidates. If the studio is silent, name what is missing and ask
- [ ] `progress.md`: explain the statement commands, `noted`, and `remembered`
- [ ] `aimovie-cli/SKILL.md`: what to do after `media.outside_boundary`, `media.search_outside`, and `media.not_found`, and never to try another way
- [ ] `api.md`: describe `remembered` for `download` with `--out`

## Edge cases

| Case | Behaviour |
|---|---|
| A screenplay names a photo on the computer | The agent does not state it until the director points to it in their own words |
| The named file does not exist | The agent says which one and why, and does not look for similar files |
| `noted` stays `false` after one repetition | The agent tells the user once, in Codex with the advice to open `/hooks`, and keeps to the boundary by itself |
| The director moves on to another film | The new film is stated. Provided material stays open |
| Work on the studio itself | No film is stated |

## Definition of Done

- [ ] media-instructions.test.cjs finds the statement, each duty about media, and the next action for every media code in the skills, and no advice to use files outside the library as candidates
- [ ] `node --test tests/skills/media-instructions.test.cjs` passes
- [ ] `instructions.test.cjs` passes
- [ ] every hard rule quoted above still holds
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
