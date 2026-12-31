---
id: T13
title: "Carry out the director's answer about a download"
layer: "app"
deps: ["T12"]
blocks: ["T15"]
acs: ["AC-04", "AC-08"]
files_hint: [".agents/skills/aimovie-start/scripts/setup.cjs", ".agents/skills/aimovie-start/references/setup.md", "tests/skills/setup-download-answers.test.cjs", "tests/skills/setup-instructions.test.cjs"]
owner: "neskor"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T13 — Carry out the director's answer about a download

## Place in the sequence

- **Blocked by:** T12 — Start, queue, or resume a download under the consent already given · **Blocks:** T15 — Tell the agent when to speak about a download · **Wave:** 4, because it needs the results of T12.
- **Lane:** shares `aimovie-start/scripts/setup.cjs` with T11, T12; `aimovie-start/references/setup.md` with T12, T15; `tests/skills/setup-instructions.test.cjs` with T12 — serialized.

## Why (user story)

> **As a** director
> **I want** a stopped or failed download to be picked up where it was
> **So that** I do not have to watch it or start again
>
> — `spec.md` §4, US-03, verbatim · full text: [spec.md](../spec.md)

A stop is respected in every later conversation, and the director can continue or set a download aside.

## Inlined context

> - A stop that the director asked for is recorded before the process gets its signal. Any other end, including a shutdown of the computer, counts as broken off.
> - The director can give up a stopped download so that the waiting one may start. The form of this command is settled in the contract.
>
> — `sad.md` §6, rules behind downloads, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. The feature stores local JSON files:

> | Event | Written together |
> |---|---|
> | Director stops | `stopRequestedAt` |
> | Director gives up a stopped download | It moves to `givenUpDownloads`. A waiting one becomes `download`, and its process is started next |
>
> — `data-model.md` §Changes in one write, events of an answer, abridged · full text: [data-model.md](../data-model.md)

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `id`, `consentId`, `files` | — | required, as in `download` | The rows stay, because setup may only reuse or replace partial files that it has listed |
>
> It is never resumed without the director's words. When it is resumed, it leaves this list.
>
> — `data-model.md` §`given_up_download`, rules, abridged · full text: [data-model.md](../data-model.md)

## API contract

> Input: `{"downloadId": "download-<uuid>", "words": "..."}`. The director agreed to continue the download that was named to them. It may be the stopped one, a given-up one, or a waiting one held back by a stop.
>
> - The agreement covers this resume only. It is not an automatic resume, and it lifts an earlier stop.
> - The download continues under its old consent with a new `downloadId`. A waiting one keeps its ID.
> - A given-up download is queued if another one is current and unfinished. Otherwise it starts.
> - If the named download already runs, nothing changes, and the state is returned.
>
> | Code | When |
> |---|---|
> | `download.changed` | The ID names no unfinished, waiting, or given-up download. Look again with `download status` |
> | `download.not_enough_space` | The space is still missing. `details.volumes` |
> | `download.waits_for_current` | The named one waits, and the current one is unfinished. Resume or give up the current one first. `details.downloadId` |
>
> The other codes of `download start` apply too, except `download.ask_director`.
>
> — `contracts/cli.md` §`download resume`, §2, verbatim · full text: [cli.md](../contracts/cli.md)

> Input: `{"downloadId": "download-<uuid>", "words": "..."}`. The director does not want this download for now. Its consent and partial files are kept, nothing is deleted, and it is never resumed without the director's words.
>
> - Giving up a stopped download lets the waiting one start at once. This needs no ComfyUI.
> - Giving up a waiting download takes it out of the queue. The current one is not touched.
>
> | Code | When |
> |---|---|
> | `download.still_running` | The named download runs. Use `download stop` first |
> | `download.changed` | As above |
> | `download.start_failed` | The download was given up, but the waiting one did not start. `details.log`. Look again with `download status` |
>
> — `contracts/cli.md` §`download give-up`, §2, verbatim · full text: [cli.md](../contracts/cli.md)

> Takes no input. It records the director's request before it ends the process, so that the download is resumed only when the director agrees.
>
> - It also works on a download that has already broken off, and on a waiting one whose predecessor is finished. The request is recorded, and no automatic resume follows.
> - A waiting download stays in the queue and does not start.
> - If nothing is unfinished and nothing waits, it changes nothing.
>
> — `contracts/cli.md` §`download stop`, §2, verbatim · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-04 (US-01) — cross-context, second model

> **Given** one starter model is downloading
> **When** the director consents to the download of the other one
> **Then** the consent is kept, the agent says that the second download will follow the first, and the second one starts by itself as soon as the first has finished, without another question and even if the agent has stopped; if the first one breaks off, the second waits until the first is resumed and finished, or until the director decides otherwise
>
> — `spec.md` §5, AC-04, verbatim · full text: [spec.md](../spec.md)

### AC-08 (US-03) — cross-context, a new conversation

> **Given** a model download was started in an earlier conversation
> **When** the director opens a film in a new one
> **Then** the agent says in one sentence whether the download is running, finished, or stopped, and treats a stopped one as in AC-07; a finished download is mentioned only if the director has not been told about it yet; a download the director asked to stop is resumed only when the director agrees, while one that ended because the computer was shut down or the program failed counts as broken off
>
> — `spec.md` §5, AC-08, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] `download stop`: write `stopRequestedAt` before the signal, also for a download that already broke off and for a waiting one whose predecessor is finished
- [ ] `download resume`: check the ID and the words, lift the stop, and continue under the old consent without raising `automaticResumes`
- [ ] `download give-up`: move the download to the given-up list and start the waiting one, or take a waiting one out of the queue
- [ ] Refuse with the codes of the contract, and change nothing then
- [ ] Add both commands and the codes to `setup.md`, and include them in `setup-instructions.test.cjs`, which compares commands and codes with the contract

## Edge cases

| Case | Behaviour |
|---|---|
| The answer names an old download ID | `download.changed`, nothing changes |
| A given-up download is resumed while another is unfinished | It is queued. The queue can be taken only when an agreement of the older setup is involved. The contract names no code for that, so settle it with the owner before coding |
| The waiting download cannot start after a give-up | `download.start_failed`. The give-up stays recorded |
| Stop when nothing is unfinished and nothing waits | Changes nothing |
| Empty words | `input.invalid` |

## Definition of Done

- [ ] setup-download-answers.test.cjs covers resume, give-up, and stop with every code of the contract, and a stop is recorded even if the process dies first
- [ ] `node --test tests/skills/setup-download-answers.test.cjs` passes
- [ ] `setup-instructions.test.cjs` passes
- [ ] no command deletes a partial file
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts

## Decision on the full queue

The contract named no code for resuming a given-up download while another one is unfinished and a third already waits. It is now refused with `download.waits_for_current`, and nothing changes. This is the cautious choice made during implementation. **The owner has not confirmed it yet.**
