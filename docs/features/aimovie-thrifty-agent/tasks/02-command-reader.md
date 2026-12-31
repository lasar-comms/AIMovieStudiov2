---
id: T2
title: "Move the reading of shell commands into a shared module"
layer: "infra"
deps: []
blocks: ["T7"]
acs: ["AC-09"]
files_hint: [".agents/hooks/studio-gateway.cjs", ".agents/hooks/command-line.cjs", "tests/skills/command-line.test.cjs"]
owner: "neskor"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T2 — Move the reading of shell commands into a shared module

## Place in the sequence

- **Blocked by:** nothing · **Blocks:** T7 — Check shell commands and note statements in them · **Wave:** 1, because it needs nothing first.
- **Lane:** shares `command-line.cjs` with T7 — serialized.

## Why (user story)

> **As a** director
> **I want** the agent to use only my film's media and what I gave it
> **So that** nothing foreign gets into the film and no effort goes into files I never mentioned
>
> — `spec.md` §4, US-04, verbatim · full text: [spec.md](../spec.md)

The media check needs the same careful reading of shell commands that the gateway hook already has.

## Inlined context

> **Chosen:** Option 1. A fault in the media rules cannot let a studio change pass unchecked, and each check can be tested alone. The programs run the hooks at the same time, and the existing one takes about 0.03 s, so a second process fits the limit.
>
> — `adr/0002-check-media-in-separate-hook.md` §Decision outcome, decision, abridged · full text: [ADR-0002](../adr/0002-check-media-in-separate-hook.md)

> - The existing guard on studio changes must keep working as it does today.
>
> — `adr/0002-check-media-in-separate-hook.md` §Decision drivers, driver, abridged · full text: [ADR-0002](../adr/0002-check-media-in-separate-hook.md)

> **Hard rule:**
>
> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Moving the command reader breaks the gateway hook | Medium | Its existing tests must pass unchanged before the new hook uses the module | neskor |
>
> — `sad.md` §11, risk, abridged · full text: [sad.md](../sad.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Paths | One spelling for Windows, Git Bash, WSL, macOS, and Linux. Upper and lower case count as equal | `command-line.cjs`, moved from the gateway hook |
>
> — `sad.md` §8, Paths, abridged · full text: [sad.md](../sad.md)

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

- [ ] Run `node --test tests/skills/gateway-guard.test.cjs` and keep the result as the reference
- [ ] `command-line.cjs`: move `plain`, `resolve`, `endOfQuote`, `quotedWord`, `readCommands`, `programOf`, `expand`, `withoutPrefix`, `valuesOf`, `innerLine`, and the word lists they need. It only exports functions and does nothing when loaded
- [ ] `studio-gateway.cjs`: import them. Its rules, answers, and texts stay as they are, and it still runs when it is loaded, because `.codex/hooks.json` starts it with `require`
- [ ] Test the module alone: quotes, here-documents, variables, loops, inner shells, PowerShell, and the path forms

## Edge cases

| Case | Behaviour |
|---|---|
| The gateway hook gets input that it cannot read | As today: the action goes ahead with its notice |
| The hook is started from another folder | It finds the module beside itself, not in the current folder |
| A path such as `C:\film`, `/c/film`, or `/mnt/c/film` | All three become `/film`, as today |

## Definition of Done

- [ ] gateway-guard.test.cjs passes without any change to it, and command-line.test.cjs reads the path forms of Windows, Git Bash, WSL, macOS, and Linux
- [ ] `node --test tests/skills/gateway-guard.test.cjs` passes, and `git diff` shows no change to that file
- [ ] `node --test tests/skills/command-line.test.cjs` passes
- [ ] every hard rule quoted above still holds
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
