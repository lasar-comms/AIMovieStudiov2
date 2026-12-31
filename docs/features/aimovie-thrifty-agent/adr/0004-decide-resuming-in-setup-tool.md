---
status: Accepted
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
ticket: "none"
---

# 0004 — Decide in the setup tool whether a download may be resumed

- **Status:** Accepted
- **Date:** 2026-12-31
- **Deciders:** neskor

## Context

A broken download is resumed without a question only under certain conditions (AC-07, AC-08). They depend on earlier events: whether new data arrived since the last resume, whether the same file was damaged before, and whether the director asked to stop. An agent in a new conversation knows none of this. Today a stop by the director and a shutdown of the computer leave the same trace.

## Decision drivers

- Spec AC-07: after the first automatic resume of a download, resume only if new data arrived since the previous one, otherwise ask.
- Spec AC-08: a download the director stopped is resumed only when the director agrees.
- Spec §1: written instructions alone did not keep the agent on the path in the first live test.

## Considered options

1. **The setup tool decides** — it stores the facts, returns the next move with its reason, and refuses to resume when the director must be asked.
2. **The agent decides by instruction** — the tool shows the facts, and the agent compares them with the rules.

## Decision outcome

**Chosen:** Option 1. The rules hold in every conversation and with every agent, and automated tests can cover each of them. The instructions only have to say how to put the answer into words.

## Consequences

**Positive**
- A download cannot be repeated in vain or against the director's wish by mistake.
- The instructions about downloads become shorter.

**Negative**
- The setup record gets more fields, and the tool needs a way to pass on the director's answer.

**Neutral**
- The tool cannot prove that the director's words are genuine, as with every recorded consent today.

## Links

- Spec: [spec.md](../spec.md) US-03, AC-07, AC-08
- SAD: [sad.md](../sad.md) §4, §6
- Related ADR: [0003](./0003-continue-queued-download-in-same-process.md), [aimovie-first-setup 0003](../../aimovie-first-setup/adr/0003-keep-setup-record-beside-film-journals.md)
