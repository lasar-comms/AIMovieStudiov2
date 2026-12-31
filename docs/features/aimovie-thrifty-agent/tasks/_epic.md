# Epic — aimovie-thrifty-agent

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) · **Commands:** [cli.md](../contracts/cli.md) · **ADRs:** [adr/](../adr/)

## Goal

A model download costs the director neither attention nor tokens, and work on the film goes on meanwhile. The agent works only with the film's media and what the director provided, and a check holds this boundary where it can read an action.

## Scope

- **In:** the queue, news, and resuming of downloads in `aimovie-start`; the statements, boundary rules, and journal in `aimovie-guide`; the refusal and the saved files in `aimovie-cli`; the new hook and its settings; the instructions of these three skills; tests in `tests/skills`.
- **Out:** waiting for images, video, or sound, continuing a film by itself after a download, limits on files that are not media, and protection against a deliberate bypass (spec §3). The studio itself does not change.

## Task map

```mermaid
flowchart LR
    T1["T1 real hook input"]
    T2["T2 command reader"]
    T3["T3 files saved elsewhere"]
    T4["T4 media statements"]
    T5["T5 boundary rules"]
    T6["T6 check viewing"]
    T7["T7 check commands"]
    T8["T8 turn on the check"]
    T9["T9 download facts"]
    T10["T10 next in queue"]
    T11["T11 download status"]
    T12["T12 download start"]
    T13["T13 the answer"]
    T14["T14 waiting work"]
    T15["T15 download instructions"]
    T16["T16 media instructions"]
    T17["T17 live run"]
    T3 --> T4
    T4 --> T5
    T1 --> T6
    T5 --> T6
    T2 --> T7
    T6 --> T7
    T7 --> T8
    T9 --> T10
    T9 --> T11
    T10 --> T12
    T11 --> T12
    T12 --> T13
    T11 --> T14
    T13 --> T15
    T14 --> T15
    T7 --> T16
    T8 --> T17
    T15 --> T17
    T16 --> T17
```

T1, T2, T3, and T9 can start together. The media boundary (T1 to T8, T16) and the downloads (T9 to T15) are two branches that meet only in shared files and in the live run. Tasks that share a file run one after another, even where the graph would allow more.

## Tasks

See [tracker.md](./tracker.md) for status. Machine contract: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| [T1](./01-real-hook-input.md) | Record what Claude Code and Codex really send to a hook | tests | — | hook-inputs.md answers every open question about both agents, and hook-inputs.test.cjs proves that each recorded sample has the fields the check reads and holds no personal path |
| [T2](./02-command-reader.md) | Move the reading of shell commands into a shared module | infra | — | gateway-guard.test.cjs passes without any change to it, and command-line.test.cjs reads the path forms of Windows, Git Bash, WSL, macOS, and Linux |
| [T3](./03-saved-elsewhere.md) | Remember the files a film saves outside its folder | infra | — | saved-elsewhere.test.cjs shows that every command in the contract remembers a file saved outside the film folder, and that the saved file survives a journal that cannot be changed |
| [T4](./04-media-statements.md) | State the current film and provided material | app | T3 | media-statements.test.cjs covers every note in the fixture list of the data model, each form of a statement, a missing and an unreadable target, and a statement that was not noted |
| [T5](./05-boundary-rules.md) | Decide which media is open | domain | T4 | media-rules.test.cjs has a passing case for every row and rule of the contract section "What is judged" that concerns a file or a folder |
| [T6](./06-check-viewing.md) | Check viewing, searching, and external tools before they run | ports | T1, T5 | media-boundary.test.cjs sends the samples of T1 to the hook process and gets the exit code and output of the contract for each answer |
| [T7](./07-check-commands.md) | Check shell commands and note statements in them | ports | T2, T6 | media-commands.test.cjs refuses copying, reading properties, uploading, and searching beyond the boundary in bash and PowerShell, and lets the harmless commands of the contract pass |
| [T8](./08-turn-on-check.md) | Turn the media check on and prove its limits | wiring | T7 | media-boundary-limits.test.cjs refuses 100% of at least 20 attempts, lets at least 20 allowed cases pass, and measures at most 1 second for each whole hook process |
| [T9](./09-download-facts.md) | Store the queue and the facts for resuming, and work out the next move | domain | — | setup-next-move.test.cjs has a passing case for every row of the next move table, and a record of the previous version opens unchanged |
| [T10](./10-next-in-queue.md) | Let the background process take the waiting download | infra | T9 | setup-download-queue.test.cjs runs two downloads in one process, and leaves the second waiting after a break, a damaged file, or a requested stop |
| [T11](./11-download-status.md) | Show news, the next move, and the queue of downloads | app | T9 | setup-download-status.test.cjs shows that a finish is news exactly once, also after another download began, and that every state gives the output of the contract |
| [T12](./12-download-start.md) | Start, queue, or resume a download under the consent already given | app | T10, T11 | setup-download-start.test.cjs covers every row of the start table, and a start from a slow source returns within 90 seconds while the transfer goes on |
| [T13](./13-directors-answer.md) | Carry out the director's answer about a download | app | T12 | setup-download-answers.test.cjs covers resume, give-up, and stop with every code of the contract, and a stop is recorded even if the process dies first |
| [T14](./14-waiting-work.md) | Say how much is left when work waits for a model | ports | T11 | models-in-work.test.cjs shows each download state in the refusal, no request to the studio, and an unchanged setup record |
| [T15](./15-download-instructions.md) | Tell the agent when to speak about a download | docs | T13, T14 | download-instructions.test.cjs finds each duty of the contract about downloads in the skills, and no instruction to report progress regularly |
| [T16](./16-media-instructions.md) | Tell the agent which media it may use | docs | T7 | media-instructions.test.cjs finds the statement, each duty about media, and the next action for every media code in the skills, and no advice to use files outside the library as candidates |
| [T17](./17-live-run.md) | Try it live with two downloads and two agents | tests | T8, T15, T16 | live-run.md records 2 of 2 live downloads with 0 unrequested progress messages, other film work done, and 0 outside media opened, and 10 of 10 prepared conversations that end with a question to the director |

## Coverage

| Criterion | Tasks |
|---|---|
| AC-01 | T12, T15, T17 |
| AC-02 | T14, T15 |
| AC-03 | T15, T17 |
| AC-04 | T10, T12, T13 |
| AC-05 | T11, T15, T17 |
| AC-06 | T11, T15 |
| AC-07 | T9, T12 |
| AC-08 | T11, T13, T15 |
| AC-09 | T1, T2, T6, T7, T8 |
| AC-10 | T16, T17 |
| AC-11 | T16, T17 |
| AC-12 | T4, T5, T16 |
| AC-13 | T3, T5, T8 |
| AC-14 | T4, T7, T16 |
| AC-15 | T4, T16 |
| AC-16 | T5, T8 |

## Risks / Hard rules

- **The prototype comes late.** The spec and the architecture wanted the real hook input before this breakdown. T1 records it now. If it shows that an agent hides an action, T6 to T8 become smaller, and the instructions in T16 carry more.
- **T1 and T17 need the owner:** Codex runs a hook only after a review with `/hooks`, and T17 downloads real models.
- **The existing guard keeps working.** `gateway-guard.test.cjs` passes unchanged after T2 and T7.
- **Older and newer tools must not share one setup record.** Finish T9 to T13 on one branch before using it with a real download.
- **The roadmap's step 2 changes `aimovie-cli` too.** T3, T14, T15, and T16 keep their changes there small. Merge one branch before the other touches these files.
- **Limits from spec §6:** 0 unrequested progress messages, a start within 90 seconds, 100% of the prepared attempts refused, 0 false refusals, and at most 1 second for each check.
- **One gap in the contract:** it names no code for resuming a given-up download while the queue is taken, which is possible only with an agreement of the older setup. T13 settles it with the owner.
