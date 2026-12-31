---
status: Accepted
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
ticket: "none"
---

# 0001 — Declare the current film and provided material by command

- **Status:** Accepted
- **Date:** 2026-12-31
- **Deciders:** neskor

## Context

The media check runs before an action and sees only that action, not the meaning of the conversation. To let the right files through, it must know which film is current and what the director provided. The spec left this question open for the design (spec §8).

## Decision drivers

- Spec §6 NFR: 0 false refusals in at least 20 prepared cases, and 100% of at least 20 prepared attempts beyond the boundary refused.
- Spec AC-11: a file that is only mentioned in pasted text does not become provided material.
- Spec AC-12 and AC-14: a permission covers what the director named and lasts for one conversation.
- `AGENTS.md`: instructions do not depend on one AI tool.

## Considered options

1. **The agent declares by command** — it runs a short command that names the film, or a file or folder with the director's words. The check sees the command and notes the statement under the `session_id` of the conversation.
2. **The check reads the director's messages** — a second hook takes file paths from each message and opens them. The film, and folders named in plain words, still need a command.

## Decision outcome

**Chosen:** Option 1. It works the same way in Claude Code and Codex, and each permission stays visible in the conversation. With option 2, a path inside a pasted screenplay would open by itself, which AC-11 forbids, and two mechanisms would have to agree.

The hook writes the note, because only the hook receives the `session_id`. The command checks that the film or file exists and reports what is open and whether the check noted the statement.

## Consequences

**Positive**
- One mechanism for films, files, folders, and items of another film.
- Two conversations can work on different films at the same time.

**Negative**
- Each new piece of material costs one short command.
- The check cannot prove that the quoted words are the director's. This duty stays with the instructions.

**Neutral**
- If an agent program gives a resumed conversation a new `session_id`, the agent states the film and the material again.

## Links

- Spec: [spec.md](../spec.md) US-04, US-05, AC-09 to AC-15, §8
- SAD: [sad.md](../sad.md) §4, §6
- Related ADR: [0002](./0002-check-media-in-separate-hook.md)
