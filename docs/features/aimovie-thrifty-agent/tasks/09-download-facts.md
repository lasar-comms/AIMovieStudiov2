---
id: T9
title: "Store the queue and the facts for resuming, and work out the next move"
layer: "domain"
deps: []
blocks: ["T10", "T11"]
acs: ["AC-07"]
files_hint: [".agents/skills/aimovie-start/scripts/setup-rules.cjs", "tests/skills/helpers/setup-records.cjs", "tests/skills/setup-next-move.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T9 — Store the queue and the facts for resuming, and work out the next move

## Place in the sequence

- **Blocked by:** nothing · **Blocks:** T10 — Let the background process take the waiting download, T11 — Show news, the next move, and the queue of downloads · **Wave:** 1, because it needs nothing first.
- **Lane:** own lane.

## Why (user story)

> **As a** director
> **I want** a stopped or failed download to be picked up where it was
> **So that** I do not have to watch it or start again
>
> — `spec.md` §4, US-03, verbatim · full text: [spec.md](../spec.md)

The rules for resuming hold in every conversation only if the record keeps the facts and one function decides.

## Inlined context

> **Chosen:** Option 1. The rules hold in every conversation and with every agent, and automated tests can cover each of them. The instructions only have to say how to put the answer into words.
>
> — `adr/0004-decide-resuming-in-setup-tool.md` §Decision outcome, decision, abridged · full text: [ADR-0004](../adr/0004-decide-resuming-in-setup-tool.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `download` | download | optional, existing | Current download: running, stopped, or the last finished one |
> | `waitingDownload` | waiting download | optional, at most one | The queue |
> | `givenUpDownloads` | array | optional, unique `consentId` | Downloads the director gave up |
> | `unreportedDownloads` | array | optional, unique `id` | Finished downloads the director has not heard about |
>
> `download`, `waitingDownload`, and `givenUpDownloads` never share a consent. An entry in `unreportedDownloads` may name the consent of `download`, as long as no other download has taken its place.
>
> — `data-model.md` §`setup_record` (extended), Entities: setup record, verbatim · full text: [data-model.md](../data-model.md)

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `stopRequestedAt` | string | optional | The director asked to stop. Written **before** the process gets its signal |
> | `automaticResumes` | whole number | optional, absent means 0 | Resumes without a question |
> | `lastResume` | object `{at, receivedBytes, words}` | optional | Latest resume. `words` only if the director agreed to it |
>
> - A start is a **resume** if it continues the consent of the current or a given-up download. It gets a new `id`, as today, and takes over `automaticResumes` and the partial files. `stopRequestedAt` is not taken over.
> - `lastResume.receivedBytes` is the amount at that moment: finished files in full, partial files as received, and `damaged` files as 0, because they start again from zero.
> - **New data arrived** if the amount received is now greater than `lastResume.receivedBytes`. If a source restarts a file from the beginning, the amount can be lower although data arrived. The tool then asks the director, which is the safe side.
>
> — `data-model.md` §`download` (extended), Entities: setup record, verbatim · full text: [data-model.md](../data-model.md)

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `damages` | whole number | optional, absent means 0 | How often this file turned out to be damaged. Raised in the write that sets `damaged`, and never lowered. `state` and `reason` cannot show this, because the next attempt clears them |
>
> — `data-model.md` §`partial_file` (extended), damages, abridged · full text: [data-model.md](../data-model.md)

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `id` | string | required, `download-<uuid>` | Kept when the download begins |
> | `consentId` | string | required, a `download` consent | |
> | `queuedAt` | string | required | |
> | `files` | array of partial file | at least 1, all `waiting` or carried over | Complete list, so that the process can begin without the agent or the engine |
>
> — `data-model.md` §`waiting_download`, fields, abridged · full text: [data-model.md](../data-model.md)

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `id`, `consentId`, `files` | — | required, as in `download` | The rows stay, because setup may only reuse or replace partial files that it has listed |
> | `automaticResumes`, `lastResume` | — | optional, as in `download` | |
> | `at`, `words` | string | required | The director's decision |
>
> — `data-model.md` §`given_up_download`, fields, abridged · full text: [data-model.md](../data-model.md)

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `id`, `consentId` | string | required | The consent items name the files, and so the model |
> | `finishedAt` | string | required | |
>
> — `data-model.md` §`unreported_download`, fields, abridged · full text: [data-model.md](../data-model.md)

> | Value | Rule |
> |---|---|
> | Broken off | No live process, not finished, and no `stopRequestedAt`. A shutdown leaves exactly this |
>
> | Condition | Next move |
> |---|---|
> | Process is running or starting | nothing |
> | `stopRequestedAt` is set, and the download is unfinished or another one waits | ask |
> | Finished or absent, nothing waits | nothing |
> | A file has `damages` of 2 or more | ask |
> | Reason `no_space`, or the space is missing now | ask |
> | `automaticResumes` is 0 | resume |
> | New data arrived since `lastResume` | resume |
> | Otherwise | ask |
>
> — `data-model.md` §Derived values, broken off and next move, abridged · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-07 (US-03) — error, the download broke off

> **Given** a model download broke off or a downloaded file turned out to be damaged
> **When** the agent next looks at it
> **Then** it tells the director the cause in plain words, resumes the download by itself under the consent already given, and goes on with other work; it may do so again after every later break, in any conversation and whatever the cause, as long as new data arrived since the previous resume; if no new data arrived, if the same file is damaged a second time, or if space is missing, the agent asks the director what to do instead of trying again
>
> — `spec.md` §5, AC-07, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] Accept the new parts in `validateRecord`, all optional, and refuse damaged ones: a consent used twice, a queue without files, an entry without words
- [ ] Add the amount received as the data model defines it: finished files in full, damaged ones as 0
- [ ] Add one function for the next move. It gets the record, whether the process runs, the amount on disk, and whether space is missing, and returns `move` and `reason` as in `contracts/cli.md` §2
- [ ] Add the functions that move a download between the current place, the queue, and the given-up list, so that each event is one write
- [ ] Builder functions for the download fixtures of the data model

## Edge cases

| Case | Behaviour |
|---|---|
| A finished download from before the update | No news and no question |
| A source restarted a file, and the amount is lower than before | Ask the director |
| The computer was shut down | Broken off, not stopped by the director |
| The first break, and no data arrived at all | Resume. Only later resumes need new data |
| A third damaged copy of a file | Ask again. `damages` is never lowered |

## Definition of Done

- [ ] setup-next-move.test.cjs has a passing case for every row of the next move table, and a record of the previous version opens unchanged
- [ ] `node --test tests/skills/setup-next-move.test.cjs` passes
- [ ] `setup-record.test.cjs` still passes
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
