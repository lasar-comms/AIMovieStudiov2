---
id: T15
title: "Tell the agent when to speak about a download"
layer: "docs"
deps: ["T13", "T14"]
blocks: ["T17"]
acs: ["AC-01", "AC-02", "AC-03", "AC-05", "AC-06", "AC-08"]
files_hint: [".agents/skills/aimovie-start/references/setup.md", ".agents/skills/aimovie-guide/SKILL.md", ".agents/skills/aimovie-guide/references/flow.md", ".agents/skills/aimovie-cli/SKILL.md", "tests/skills/download-instructions.test.cjs"]
owner: "neskor"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T15 — Tell the agent when to speak about a download

## Place in the sequence

- **Blocked by:** T13 — Carry out the director's answer about a download, T14 — Say how much is left when work waits for a model · **Blocks:** T17 — Try it live with two downloads and two agents · **Wave:** 5, because it needs the results of T13 and T14.
- **Lane:** shares `aimovie-start/references/setup.md` with T12, T13; `aimovie-guide/SKILL.md` with T16; `aimovie-cli/SKILL.md` with T16 — serialized.

## Why (user story)

> **As a** director
> **I want** to hear about a download only when something changed or when I ask
> **So that** progress reports do not use up my attention and tokens
>
> — `spec.md` §4, US-02, verbatim · full text: [spec.md](../spec.md)

The tools report nothing by themselves, so the instructions decide when the director hears about a download.

## Inlined context

> **Hard rule:**
>
> | Aspect | Target | Measurement |
> |---|---|---|
> | Unrequested progress messages | 0 while a download runs without a change; messages that AC-01 to AC-04 and AC-06 to AC-08 require do not count | count in the saved conversation of each live run |
>
> — `spec.md` §6, Unrequested progress messages, abridged · full text: [spec.md](../spec.md)

> - The agent looks at a download only at the four moments of AC-05. Nothing in the tools reports by itself.
>
> — `sad.md` §6, rules behind downloads, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> | `next.move` | `next.reason` | What the agent does |
> |---|---|---|
> | `nothing` | `null` | Goes on. Speaks about the download only if `news` is not empty or the director asked |
> | `resume` | `null` | Says the cause from `files[].reason` in plain words, runs `download start`, and goes on with other work |
> | `ask` | `stopped_by_director` | Asks whether to continue |
> | `ask` | `damaged_twice` | Says which file arrived damaged again, and asks what to do |
> | `ask` | `no_space` | Says that there is not enough space, and asks what to do |
> | `ask` | `no_new_data` | Says that the last attempt brought nothing, and asks what to do |
>
> The answer to `ask` is `download resume` or `download give-up`. The agent asks once per conversation. After that it speaks about the stopped download only when the director asks or wants work that needs the model.
>
> — `contracts/cli.md` §`download status`, §2, next move, abridged · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-01 (US-01) — happy path, work goes on

> **Given** the director consented to a model download and the film has work that does not need this model
> **When** the download starts
> **Then** the agent says once what is being downloaded, how large it is, and that it goes on by itself, and in the same message proposes or continues the next work that does not need the model
>
> — `spec.md` §5, AC-01, verbatim · full text: [spec.md](../spec.md)

### AC-02 (US-01) — domain invariant, waiting work

> **Given** a model download is running
> **When** the director asks for work that needs this model
> **Then** that work does not start, the agent says that it waits for the download and how much is left, and offers other work that can be done now; the agent never switches to another model by itself, though the director may choose one, and the download is no reason to go past an unfinished flow step
>
> — `spec.md` §5, AC-02, verbatim · full text: [spec.md](../spec.md)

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

### AC-06 (US-02) — happy path, the download has finished

> **Given** a model download finished while the agent was doing something else
> **When** the agent next looks at it
> **Then** it tells the director once that the model's files are ready, names the waiting work that can now start, and does not call the model confirmed before its first real result
>
> — `spec.md` §5, AC-06, verbatim · full text: [spec.md](../spec.md)

### AC-08 (US-03) — cross-context, a new conversation

> **Given** a model download was started in an earlier conversation
> **When** the director opens a film in a new one
> **Then** the agent says in one sentence whether the download is running, finished, or stopped, and treats a stopped one as in AC-07; a finished download is mentioned only if the director has not been told about it yet; a download the director asked to stop is resumed only when the director agrees, while one that ended because the computer was shut down or the program failed counts as broken off
>
> — `spec.md` §5, AC-08, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] `setup.md`: replace "report progress at least every minute" with one message at the start, the four moments of a look, and what to do for each `next`
- [ ] `setup.md`: say that `stopped` no longer always means `download start`, and describe the queue and the given-up list
- [ ] `aimovie-guide/SKILL.md`: look at the download when a film is opened and when a step is finished. When only waiting work remains, say it once and stop
- [ ] `flow.md`: update the row about a missing starter model, and add the common sequences of `contracts/cli.md` §7 about downloads
- [ ] `aimovie-cli/SKILL.md`: say what to do when work waits for a model, and that only the director chooses another one

## Edge cases

| Case | Behaviour |
|---|---|
| The next move is `ask` | Asked once per conversation, then only when the director asks or wants work that needs the model |
| A finished download without news | Not mentioned |
| The director asks how the download is going | Answered with the amount received and left |
| A download runs, and an earlier step is unfinished | The download is no reason to skip the step |

## Definition of Done

- [ ] download-instructions.test.cjs finds each duty of the contract about downloads in the skills, and no instruction to report progress regularly
- [ ] `node --test tests/skills/download-instructions.test.cjs` passes
- [ ] `setup-instructions.test.cjs`, `setup-guide.test.cjs`, and `instructions.test.cjs` pass
- [ ] the instructions name no single AI tool as a requirement
- [ ] every hard rule quoted above still holds
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
