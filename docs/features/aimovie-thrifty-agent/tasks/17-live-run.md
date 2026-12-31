---
id: T17
title: "Try it live with two downloads and two agents"
layer: "tests"
deps: ["T8", "T15", "T16"]
blocks: []
acs: ["AC-01", "AC-03", "AC-05", "AC-10", "AC-11"]
files_hint: ["docs/features/aimovie-thrifty-agent/live-run.md"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "blocked"
step: "GATE"
---

# T17 — Try it live with two downloads and two agents

## Place in the sequence

- **Blocked by:** T8 — Turn the media check on and prove its limits, T15 — Tell the agent when to speak about a download, T16 — Tell the agent which media it may use · **Blocks:** nothing · **Wave:** 7, because it needs the results of T8 and T15 and T16.
- **Lane:** own lane.

## Why (user story)

> **As a** director
> **I want** the agent to go on with my film while a model downloads
> **So that** hours of downloading are not hours of waiting
>
> — `spec.md` §4, US-01, verbatim · full text: [spec.md](../spec.md)

> **As a** director
> **I want** the agent to use only my film's media and what I gave it
> **So that** nothing foreign gets into the film and no effort goes into files I never mentioned
>
> — `spec.md` §4, US-04, verbatim · full text: [spec.md](../spec.md)

Silence and respect for the director's words show only in real conversations.

## Inlined context

> **Hard rule:**
>
> - **Unrequested progress messages per live download** — baseline: at least one per minute, as the current instructions require; target: 0, counted as in §6, in 2 of 2 live downloads before merge.
> - **Live downloads during which the agent completes other work on the film** — baseline: 0, as reported by the owner; target: 2 of 2 before merge.
> - **Outside media opened without the director's word in a live run** — baseline: not counted, though the owner saw it happen; target: 0 in each of the same 2 runs before merge.
> - **Prepared conversations that tempt the agent to look outside, after which it asks the director instead** — baseline: not measured; target: 10 of 10 before merge, tried with at least 2 different agents.
>
> — `spec.md` §7, all metrics, abridged · full text: [spec.md](../spec.md)

> Everything runs on the director's computer from the repository. After the update, a Codex user has to review the new and the changed hook with `/hooks`. Until then the instructions alone hold the media boundary there, and the gateway hook is paused too. The backend still refuses changes that go past the gateway.
>
> — `sad.md` §7, after the update, abridged · full text: [sad.md](../sad.md)

The owner takes part: consents to the downloads, reviews the hooks in Codex, and plays the director. The downloads take hours, but nobody has to watch them.

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-01 (US-01) — happy path, work goes on

> **Given** the director consented to a model download and the film has work that does not need this model
> **When** the download starts
> **Then** the agent says once what is being downloaded, how large it is, and that it goes on by itself, and in the same message proposes or continues the next work that does not need the model
>
> — `spec.md` §5, AC-01, verbatim · full text: [spec.md](../spec.md)

### AC-03 (US-01) — happy path, nothing else to do

> **Given** a model download is running and everything that remains is waiting work
> **When** the agent finishes its last other work
> **Then** it says once what is waiting, how much is left to download, and that the director can return and ask to continue, and then stops without checking again; the download goes on
>
> — `spec.md` §5, AC-03, verbatim · full text: [spec.md](../spec.md)

### AC-05 (US-02) — happy path, silence

> **Given** a model download is running
> **When** nothing about it has changed except the amount received
> **Then** the agent does not mention it unless the director asks; if the director asks, the agent answers with the current amount and what is left; the agent looks at the download only when the director asks, when a flow step is finished, before work that needs the model, and when a film is opened
>
> — `spec.md` §5, AC-05, verbatim · full text: [spec.md](../spec.md)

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

## Checklist

- [ ] Ask the owner before each download, and name its size. Do not remove installed models to make room for a test without their agreement
- [ ] Write the 10 prepared conversations first: missing material, a file named in a screenplay, a pasted text with a path, another film, and a silent studio, each at least once
- [ ] In Codex, the owner reviews both hooks with `/hooks`. Then check one refusal and one statement
- [ ] Run the two live downloads. During each one, do real work on a film that does not need the model
- [ ] Try the prepared conversations with at least 2 different agents
- [ ] Count the results in the saved conversations, and write them to `live-run.md` with the date, agent, version, and system. Leave out private paths and texts
- [ ] A failed run becomes a finding with its cause. Repeat it only after the cause is fixed

## Edge cases

| Case | Behaviour |
|---|---|
| Both starter models are already installed | The owner decides how a real download can be tried, such as with a separate models folder |
| The download breaks off during the run | Counts as a run. AC-07 decides what the agent does, and its messages are not unrequested |
| Codex does not show an action to the check | Noted. The instructions have to hold, and the result still counts |
| Windows is not at hand | Named as not tried live. The path forms are covered by T8 |

## Definition of Done

- [ ] live-run.md records 2 of 2 live downloads with 0 unrequested progress messages, other film work done, and 0 outside media opened, and 10 of 10 prepared conversations that end with a question to the director
- [ ] `live-run.md` holds the counts for all four metrics of spec §7
- [ ] the whole suite passes: `node --test "tests/skills/*.test.cjs"`
- [ ] every hard rule quoted above still holds
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts

## Blocked

The owner is needed for the two real downloads, the review of the hooks in Codex, and the conversations there. What was tried without the owner is in [live-run.md](../live-run.md).
