---
id: T14
title: "Say how much is left when work waits for a model"
layer: "ports"
deps: ["T11"]
blocks: ["T15"]
acs: ["AC-02"]
files_hint: [".agents/skills/aimovie-cli/scripts/studio.cjs", ".agents/skills/aimovie-cli/references/api.md", "tests/skills/models-in-work.test.cjs"]
owner: "neskor"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T14 — Say how much is left when work waits for a model

## Place in the sequence

- **Blocked by:** T11 — Show news, the next move, and the queue of downloads · **Blocks:** T15 — Tell the agent when to speak about a download · **Wave:** 3, because it needs the results of T11.
- **Lane:** shares `aimovie-cli/scripts/studio.cjs` with T3; `aimovie-cli/references/api.md` with T16 — serialized.

## Why (user story)

> **As a** director
> **I want** the agent to go on with my film while a model downloads
> **So that** hours of downloading are not hours of waiting
>
> — `spec.md` §4, US-01, verbatim · full text: [spec.md](../spec.md)

The refusal itself carries the state of the download, so the agent can answer in one step.

## Inlined context

> - **The gateway tells how much is left.** When it refuses work because model files are missing, it adds the state of the download, so that the agent can answer in one step.
>
> — `sad.md` §4, further choices, abridged · full text: [sad.md](../sad.md)

> **Hard rule:**
>
> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Step 2 of the roadmap, reliable prompts, changes `.agents/skills/aimovie-cli` at the same time. This feature needs a small change there too, which the roadmap did not foresee | Medium | Keep that change to the refusal and the record of files saved elsewhere, and merge one branch before the other touches these places | neskor |
>
> — `sad.md` §11, risk, abridged · full text: [sad.md](../sad.md)

**Fallback:** if this is not enough or contradicts the code, read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> `model.not_installed` keeps its fields and gains `download` (AC-02):
>
> ```json
> {
>   "modelId": "z_image",
>   "starter": "image",
>   "install": null,
>   "download": {"state": "running", "downloadId": "download-00000000-0000-4000-8000-000000000002", "receivedBytes": 6000000, "totalSize": 12000000, "remainingBytes": 6000000}
> }
> ```
>
> | `download.state` | What the agent says |
> |---|---|
> | `running` | The work waits, and how much is left. Offers other work that can be done now |
> | `waiting` | The same, and that this download follows the other one |
> | `stopped` | Looks with `download status` and follows `next` |
> | `given_up` | The director set it aside. Asks whether to resume it |
> | `finished` | The files are verified, but ComfyUI does not see them all. Runs `download list` |
>
> `download` is `null` when no download of this model is recorded, or the setup record cannot be read. The gateway only reads the record, so news stays for `download status`. The agent never changes the model by itself.
>
> — `contracts/cli.md` §Refusal while a model downloads (`studio.cjs`), §5, verbatim · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-02 (US-01) — domain invariant, waiting work

> **Given** a model download is running
> **When** the director asks for work that needs this model
> **Then** that work does not start, the agent says that it waits for the download and how much is left, and offers other work that can be done now; the agent never switches to another model by itself, though the director may choose one, and the download is no reason to go past an unfinished flow step
>
> — `spec.md` §5, AC-02, verbatim · full text: [spec.md](../spec.md)

## Checklist

- [ ] `studio.cjs`: add `download` to `model.not_installed`, using the reading function of T11
- [ ] Keep the command alive when the setup record cannot be read: `download` is `null` then
- [ ] `api.md`: extend the row of `model.not_installed` with what to say for each state

## Edge cases

| Case | Behaviour |
|---|---|
| The model is not a starter model | `download` is `null`, and `install` stays as today |
| The first download finished and is still news | The refusal does not use the news up |
| The files are verified, but ComfyUI does not see them all | `finished`, and the agent runs `download list` |
| An older agreement covers both models | The state counts for each of them |

## Definition of Done

- [ ] models-in-work.test.cjs shows each download state in the refusal, no request to the studio, and an unchanged setup record
- [ ] `node --test tests/skills/models-in-work.test.cjs` passes
- [ ] no other behaviour of `studio.cjs` changes
- [ ] every hard rule quoted above still holds
- [ ] the whole suite passes, `node --test "tests/skills/*.test.cjs"`. The repository has no lint or vet command for these scripts
