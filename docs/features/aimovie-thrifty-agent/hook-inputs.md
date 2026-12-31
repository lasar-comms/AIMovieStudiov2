---
status: Draft
owner: "neskor"
updated_at: "2026-12-31"
---

# Hook input — aimovie-thrifty-agent

What each agent program really shows to a hook. The samples are in [hook-inputs.cjs](../../../tests/skills/helpers/hook-inputs.cjs).

| Agent | Version | How | Date |
|---|---|---|---|
| Claude Code | 2.1.358, macOS | **Recorded** by a probe hook in a temporary repository | 2026-12-31 |
| Codex | Source code of the `main` branch; the installed version is 0.180.0 | **Documented**, not recorded: published hook schemas, the code of `view_image` and of the tool registry, and the hooks page. A real run needs the owner's review with `/hooks` and is left to T17 | 2026-12-31 |

## Answers

| Question | Claude Code | Codex |
|---|---|---|
| Viewing a file | `Read`, `tool_input.file_path` | `view_image`, `tool_input.path`. The registry passes every local function tool to `PreToolUse`, and `view_image` has no exception. The hooks page does not name it |
| Searching | `Glob`: `pattern` and optional `path`. `Grep`: `pattern` and optional `path`, `glob` | Through the shell |
| Shell | `Bash`, `tool_input.command`. `PowerShell` was not tried, because it exists only on Windows | `Bash`, `tool_input.command`, also for the newer `exec_command` |
| External tools | `mcp__<server>__<tool>`, `tool_input` holds the arguments as given | The same |
| Start of a conversation | `SessionStart` with `source`: `startup` or `resume` recorded | `SessionStart` with `source`: `startup`, `resume`, `clear`, `compact`, or `fork` |
| Folder | `cwd`, absolute | The same |
| Subagent | The same `session_id`, plus `agent_id` and `agent_type` | The parent's `session_id`, by the hooks page |
| Resumed conversation | The same `session_id` | Not stated. If it differs, the agent states the film and the material again |

Not tried: a conversation that is forked or cleared, and any agent on Windows or Linux.

## Creation time of a file

Tried with Node 24.18.0 on macOS (APFS). Windows and Linux were **not tried**.

| File | `birthtime` |
|---|---|
| Newly written, or downloaded with `curl` | Now |
| Copied with `cp` | Now |
| Copied with `cp -p`, or with `copyFile` of Node | That of the original |
| Moved | Unchanged |
| Written now, then given an earlier time of change | The earlier time |

So a moved or an exactly copied old file does not become media made by the agent, which is the safe side. Where a file system gives no creation time, the time of the last change is used.
