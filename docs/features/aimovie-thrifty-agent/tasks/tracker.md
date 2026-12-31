# Tracker — aimovie-thrifty-agent

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| [T1](./01-real-hook-input.md) | Record what Claude Code and Codex really send to a hook | tests | neskor | M | — | done | COMMIT |
| [T2](./02-command-reader.md) | Move the reading of shell commands into a shared module | infra | neskor | S | — | done | COMMIT |
| [T3](./03-saved-elsewhere.md) | Remember the files a film saves outside its folder | infra | neskor | M | — | done | COMMIT |
| [T4](./04-media-statements.md) | State the current film and provided material | app | neskor | M | T3 | done | COMMIT |
| [T5](./05-boundary-rules.md) | Decide which media is open | domain | neskor | M | T4 | done | COMMIT |
| [T6](./06-check-viewing.md) | Check viewing, searching, and external tools before they run | ports | neskor | M | T1, T5 | done | COMMIT |
| [T7](./07-check-commands.md) | Check shell commands and note statements in them | ports | neskor | M | T2, T6 | done | COMMIT |
| [T8](./08-turn-on-check.md) | Turn the media check on and prove its limits | wiring | neskor | M | T7 | done | COMMIT |
| [T9](./09-download-facts.md) | Store the queue and the facts for resuming, and work out the next move | domain | neskor | M | — | done | COMMIT |
| [T10](./10-next-in-queue.md) | Let the background process take the waiting download | infra | neskor | M | T9 | done | COMMIT |
| [T11](./11-download-status.md) | Show news, the next move, and the queue of downloads | app | neskor | M | T9 | done | COMMIT |
| [T12](./12-download-start.md) | Start, queue, or resume a download under the consent already given | app | neskor | M | T10, T11 | done | COMMIT |
| [T13](./13-directors-answer.md) | Carry out the director's answer about a download | app | neskor | M | T12 | done | COMMIT |
| [T14](./14-waiting-work.md) | Say how much is left when work waits for a model | ports | neskor | S | T11 | done | COMMIT |
| [T15](./15-download-instructions.md) | Tell the agent when to speak about a download | docs | neskor | S | T13, T14 | done | COMMIT |
| [T16](./16-media-instructions.md) | Tell the agent which media it may use | docs | neskor | S | T7 | done | COMMIT |
| [T17](./17-live-run.md) | Try it live with two downloads and two agents | tests | neskor | M | T8, T15, T16 | blocked | GATE |

**Total:** 17 tasks. Estimates are sizes, S or M, and none is larger than one working day of a person.
