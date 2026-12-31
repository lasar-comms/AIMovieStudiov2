---
id: T11
title: "Show news, the next move, and the queue of downloads"
layer: "app"
deps: ["T9"]
blocks: ["T12", "T14"]
acs: ["AC-05", "AC-06", "AC-08"]
files_hint: [".agents/skills/aimovie-start/scripts/setup.cjs", "tests/skills/setup-download-status.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T11 — Show news, the next move, and the queue of downloads

## Place in the sequence

- **Blocked by:** T9 — Store the queue and the facts for resuming, and work out the next move · **Blocks:** T12 — Start, queue, or resume a download under the consent already given, T14 — Say how much is left when work waits for a model · **Wave:** 2, because it needs the results of T9.
- **Lane:** shares `aimovie-start/scripts/setup.cjs` with T12, T13 — serialized.

## Why (user story)

> **As a** director
> **I want** to hear about a download only when something changed or when I ask
> **So that** progress reports do not use up my attention and tokens
>
> — `spec.md` §4, US-02, verbatim · full text: [spec.md](../spec.md)

> **As a** director
> **I want** a stopped or failed download to be picked up where it was
> **So that** I do not have to watch it or start again
>
> — `spec.md` §4, US-03, verbatim · full text: [spec.md](../spec.md)

One look tells the agent whether there is anything to say and what to do.

## Inlined context

> - The setup tool returns the state, the amount received and left, whether there is news, and the next move. A finished download is news once, at the first look after it finished.
> - The queue holds one download, because there are two starter models. Free space is checked for both together when the second is queued, and again before each file.
>
> — `sad.md` §6, rules behind downloads, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> The entry is needed because the second download takes the place of the first in `download`, and the news about the first would be lost. `download status` removes the entry in the same write that prepares its answer. No other command and no other reader does this, so the gateway cannot use up the news.
>
> — `data-model.md` §`unreported_download`, rule, abridged · full text: [data-model.md](../data-model.md)

## API contract

> | Field | Meaning |
> |---|---|
> | `models` | Starter models whose files were agreed: `image`, `video`, or both for an agreement of the older setup. `null` if the source list cannot be read |
> | `remainingBytes` | What is left of this download. A damaged file counts in full, because it starts again from zero |
> | `next` | What the agent does now, see below |
> | `news` | What the director has not been told: `{"kind": "finished", "downloadId", "models", "files"}` or `{"kind": "stopped", "downloadId", "models"}`. Empty when there is nothing to say |
> | `waiting` | The agreed download that follows this one, or `null` |
> | `givenUp` | Downloads the director set aside: `{"downloadId", "models", "receivedBytes", "totalSize"}` |
>
> - A `finished` entry is returned **once**, by the first `download status` after the download finished, whether or not another one has begun since. The other commands leave it for that look.
> - A `stopped` entry is returned as long as the download is stopped.
> - `next` and `state` describe the current download. While the second one runs, the news about the first is only in `news`.
> - `setup.cjs status` keeps its output and does not remove news.
>
> The first matching rule of the data model ("Next move") decides. When the first download is finished and the process ended before it took the waiting one, `state` is `finished`, `waiting` is set, and `next.move` is `resume` or, after a stop, `ask`.
>
> — `contracts/cli.md` §`download status`, §2, abridged · full text: [cli.md](../contracts/cli.md)

> Works while another download runs, is stopped, or waits. Output as in the flow contract §2, with these changes:
>
> - `volumes[].needed` also includes what the current and the waiting download still have to fetch, so that both fit.
> - `consentCovers` is also `true` for a download that runs, waits, or was given up. No new offer is made.
> - `givenUpDownloadId` is new: the ID to pass to `download resume` if the director gave this download up earlier, otherwise `null`.
>
> — `contracts/cli.md` §`download list --model M`, §2, verbatim · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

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

- [ ] `setup.cjs`: extend the view of a download with `models`, `remainingBytes`, `next`, `waiting`, and `givenUp`
- [ ] `download status`: return the news and remove `finished` entries in the same write. Other commands and `setup.cjs status` leave them
- [ ] Read free space for the next move only when the download is unfinished. The look needs neither the studio nor ComfyUI
- [ ] `download list`: count what the current and the waiting download still need, set `consentCovers` for them and for given-up ones, and return `givenUpDownloadId`
- [ ] Export one function that only reads the state of the download for a starter model. T14 uses it

## Edge cases

| Case | Behaviour |
|---|---|
| Two looks at the same moment | Only one of them gets the `finished` news |
| The first finished while the second runs | `state` is `running`, and the first is only in `news` |
| The first is finished, and the process ended before it took the waiting one | `state` is `finished`, `waiting` is set, and `next.move` is `resume` |
| The source list cannot be read | `models` is `null`, and the rest is returned |
| The record is damaged | `record.damaged`, as today |

## Definition of Done

- [ ] setup-download-status.test.cjs shows that a finish is news exactly once, also after another download began, and that every state gives the output of the contract
- [ ] `node --test tests/skills/setup-download-status.test.cjs` passes
- [ ] `setup-download.test.cjs` still passes, and existing output fields keep their names
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
