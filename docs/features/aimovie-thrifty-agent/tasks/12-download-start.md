---
id: T12
title: "Start, queue, or resume a download under the consent already given"
layer: "app"
deps: ["T10", "T11"]
blocks: ["T13"]
acs: ["AC-01", "AC-04", "AC-07"]
files_hint: [".agents/skills/aimovie-start/scripts/setup.cjs", ".agents/skills/aimovie-start/references/setup.md", "tests/skills/helpers/file-source.cjs", "tests/skills/setup-download-start.test.cjs", "tests/skills/setup-instructions.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T12 — Start, queue, or resume a download under the consent already given

## Place in the sequence

- **Blocked by:** T10 — Let the background process take the waiting download, T11 — Show news, the next move, and the queue of downloads · **Blocks:** T13 — Carry out the director's answer about a download · **Wave:** 3, because it needs the results of T10 and T11.
- **Lane:** shares `aimovie-start/scripts/setup.cjs` with T11, T13; `aimovie-start/references/setup.md` with T13, T15; `tests/skills/setup-instructions.test.cjs` with T13 — serialized.

## Why (user story)

> **As a** director
> **I want** the agent to go on with my film while a model downloads
> **So that** hours of downloading are not hours of waiting
>
> — `spec.md` §4, US-01, verbatim · full text: [spec.md](../spec.md)

> **As a** director
> **I want** a stopped or failed download to be picked up where it was
> **So that** I do not have to watch it or start again
>
> — `spec.md` §4, US-03, verbatim · full text: [spec.md](../spec.md)

One command does everything the director already agreed to, and nothing more.

## Inlined context

> **Hard rule:**
>
> | Aspect | Target | Measurement |
> |---|---|---|
> | Starting a download | the agent is free for other work ≤ 90 s after consent, whatever the size of the files | timed automated test with a slow simulated source |
>
> — `spec.md` §6, Starting a download, abridged · full text: [spec.md](../spec.md)

> - Only the first automatic resume of a download needs no new data. Every later one, whatever the break, needs data that arrived since the previous resume.
> - `download start` obeys the same rules: it refuses to resume when the director must be asked, until the agent passes the director's words.
>
> — `sad.md` §6, rules behind downloads, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> | Event | Written together |
> |---|---|
> | Second download agreed while one runs | `waitingDownload` |
> | Download is resumed | New `download` with `lastResume`; `automaticResumes` raised if nobody was asked |
>
> — `data-model.md` §Changes in one write, events of a start, abridged · full text: [data-model.md](../data-model.md)

> - A start is a **resume** if it continues the consent of the current or a given-up download. It gets a new `id`, as today, and takes over `automaticResumes` and the partial files. `stopRequestedAt` is not taken over.
>
> — `data-model.md` §`download` (extended), rule, abridged · full text: [data-model.md](../data-model.md)

## API contract

> Takes no input. It does what the consents already allow:
>
> | Situation | Result |
> |---|---|
> | Nothing is unfinished, one download is agreed | It starts |
> | A download runs or is stopped, another one is agreed | The other one is queued and appears in `waiting`. A stopped one is also resumed if `next.move` is `resume` |
> | The current download is stopped and `next.move` is `resume` | It is resumed from the last saved byte. This counts as an automatic resume, even if the process then fails to start |
> | The current one is finished, one waits, and `next.move` is `resume` | The waiting one starts |
> | A download runs and nothing new is agreed | Nothing changes, and the state is returned |
>
> - A queued download starts by itself as soon as the first one is verified, without the agent. If the first breaks off or is stopped, it keeps waiting (AC-04).
> - A given-up download is never started by this command.
> - The command returns within 90 seconds, whatever the size of the files. It does not wait for the transfer.
> - To resume or queue, ComfyUI must answer, as for a first start. If it is silent, start it with the start skill and repeat. Taking a waiting download needs no ComfyUI.
>
> New codes, in addition to those of the setup contract:
>
> | Code | `details` and next action |
> |---|---|
> | `download.ask_director` | `downloadId`, `reason` as in `next.reason`, and `volumes` for `no_space`. Nothing was changed. Ask, then use `download resume` or `download give-up` |
>
> `download.not_enough_space` now also covers a second download that does not fit together with the first. It is then not queued.
>
> — `contracts/cli.md` §`download start`, §2, verbatim · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-01 (US-01) — happy path, work goes on

> **Given** the director consented to a model download and the film has work that does not need this model
> **When** the download starts
> **Then** the agent says once what is being downloaded, how large it is, and that it goes on by itself, and in the same message proposes or continues the next work that does not need the model
>
> — `spec.md` §5, AC-01, verbatim · full text: [spec.md](../spec.md)

### AC-04 (US-01) — cross-context, second model

> **Given** one starter model is downloading
> **When** the director consents to the download of the other one
> **Then** the consent is kept, the agent says that the second download will follow the first, and the second one starts by itself as soon as the first has finished, without another question and even if the agent has stopped; if the first one breaks off, the second waits until the first is resumed and finished, or until the director decides otherwise
>
> — `spec.md` §5, AC-04, verbatim · full text: [spec.md](../spec.md)

### AC-07 (US-03) — error, the download broke off

> **Given** a model download broke off or a downloaded file turned out to be damaged
> **When** the agent next looks at it
> **Then** it tells the director the cause in plain words, resumes the download by itself under the consent already given, and goes on with other work; it may do so again after every later break, in any conversation and whatever the cause, as long as new data arrived since the previous resume; if no new data arrived, if the same file is damaged a second time, or if space is missing, the agent asks the director what to do instead of trying again
>
> — `spec.md` §5, AC-07, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] `setup.cjs`: continue the current download first. Today the first fitting consent wins, image before video
- [ ] Queue another agreed download with its complete file list, after checking the space for both together
- [ ] Resume only when the next move is `resume`. Carry over `automaticResumes` and the partial files, and save `lastResume`
- [ ] Refuse with `download.ask_director` when the director must be asked and nothing else was changed
- [ ] Start a waiting download whose predecessor is finished. This needs no ComfyUI
- [ ] Look for partial files in the given-up list too, but never start a given-up download
- [ ] `file-source.cjs`: add a source that sends its data slowly
- [ ] Document the new code in `setup.md` and let `setup-instructions.test.cjs` read the codes of this contract too, because it compares both

## Edge cases

| Case | Behaviour |
|---|---|
| A stopped download that needs an answer, and a new agreement for the other model | The new one is queued, and the command succeeds |
| A second download does not fit together with the first | `download.not_enough_space`, not queued |
| The process fails to start after an automatic resume | `download.start_failed`. It still counts as a resume |
| Two conversations start at the same moment | One process runs, and both get its state |
| ComfyUI is silent | `engine.not_responding`, and nothing changes |

## Definition of Done

- [ ] setup-download-start.test.cjs covers every row of the start table, and a start from a slow source returns within 90 seconds while the transfer goes on
- [ ] `node --test tests/skills/setup-download-start.test.cjs` passes
- [ ] `setup-download.test.cjs` and `setup-instructions.test.cjs` pass
- [ ] every hard rule quoted above still holds
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
