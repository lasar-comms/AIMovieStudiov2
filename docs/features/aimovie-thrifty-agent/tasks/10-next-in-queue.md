---
id: T10
title: "Let the background process take the waiting download"
layer: "infra"
deps: ["T9"]
blocks: ["T12"]
acs: ["AC-04"]
files_hint: [".agents/skills/aimovie-start/scripts/download.cjs", "tests/skills/setup-download-queue.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T10 — Let the background process take the waiting download

## Place in the sequence

- **Blocked by:** T9 — Store the queue and the facts for resuming, and work out the next move · **Blocks:** T12 — Start, queue, or resume a download under the consent already given · **Wave:** 2, because it needs the results of T9.
- **Lane:** own lane.

## Why (user story)

> **As a** director
> **I want** the agent to go on with my film while a model downloads
> **So that** hours of downloading are not hours of waiting
>
> — `spec.md` §4, US-01, verbatim · full text: [spec.md](../spec.md)

The second model downloads after the first without the agent.

## Inlined context

> **Chosen:** Option 1. There is always one process, so the existing protection against double starts stays valid. With option 2, a failure at the moment of the handover would leave the second download unstarted without anyone noticing, and starting a process from a background process would need separate proof on Windows.
>
> — `adr/0003-continue-queued-download-in-same-process.md` §Decision outcome, decision, abridged · full text: [ADR-0003](../adr/0003-continue-queued-download-in-same-process.md)

> - The queue holds one download, because there are two starter models. Free space is checked for both together when the second is queued, and again before each file.
>
> — `sad.md` §6, rules behind downloads, abridged · full text: [sad.md](../sad.md)

> It still starts with one download ID. After the last file is verified, it takes the waiting download in the same write that records the finish, unless a stop was requested. It then checks consent, sources, space, and hosts for it as for the first one.
>
> — `contracts/cli.md` §Background process (`download.cjs`), §2, verbatim · full text: [cli.md](../contracts/cli.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> | Event | Written together |
> |---|---|
> | Last file verified, nothing waits | File facts, consent item used, `unreportedDownloads` entry, `endedAt` |
> | Last file verified, one waits, no stop requested | The same, but the waiting download becomes `download` with the same running process, and `waitingDownload` is removed |
> | Last file verified, stop requested | As without a waiting download. The waiting one stays where it is |
> | Transfer breaks off | State and reason of the file, `damages` if damaged, `endedAt`. The waiting download stays |
>
> — `data-model.md` §Changes in one write, events of the process, abridged · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-04 (US-01) — cross-context, second model

> **Given** one starter model is downloading
> **When** the director consents to the download of the other one
> **Then** the consent is kept, the agent says that the second download will follow the first, and the second one starts by itself as soon as the first has finished, without another question and even if the agent has stopped; if the first one breaks off, the second waits until the first is resumed and finished, or until the director decides otherwise
>
> — `spec.md` §5, AC-04, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] When the last file is verified, write everything of the matching event at once, including `unreportedDownloads`
- [ ] With a waiting download and no requested stop, continue with its ID in the same process. Check its consent, sources, hosts, and space like those of the first
- [ ] Raise `damages` in the write that marks a file as damaged
- [ ] Let the end of the process accept that the finish is already recorded
- [ ] Test with the file source helper: both finish, the first breaks, the first is damaged, and a stop arrives during the last file

## Edge cases

| Case | Behaviour |
|---|---|
| The first download breaks off | The process ends, and the waiting one stays in the queue |
| The stop arrives just as the first one finishes | The first is finished, and the waiting one does not start |
| The approved sources changed since the second was queued | It does not download. The process ends, and the next look finds it unfinished |
| The computer is switched off between the two | The waiting one starts after the next look (accepted debt) |
| The space is gone when the second begins | It breaks off with `no_space` |

## Definition of Done

- [ ] setup-download-queue.test.cjs runs two downloads in one process, and leaves the second waiting after a break, a damaged file, or a requested stop
- [ ] `node --test tests/skills/setup-download-queue.test.cjs` passes
- [ ] `setup-download-process.test.cjs` still passes
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
