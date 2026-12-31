---
status: Accepted
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
ticket: "none"
---

# 0003 — Continue a queued download in the same background process

- **Status:** Accepted
- **Date:** 2026-12-31
- **Deciders:** neskor

## Context

A second starter model must begin to download by itself when the first is finished, even if the agent has stopped (AC-04). Today a separate process downloads one agreed list and ends, and the setup record has room for one download.

## Decision drivers

- Spec AC-04: the second download needs no further question and no agent. If the first breaks off, it waits.
- Only one download process may run at a time (aimovie-first-setup ADR-0002).
- The setup record may be read and changed by several conversations.

## Considered options

1. **The same process takes the next download** — the agreed second download waits in the setup record, and the running process continues with it.
2. **A new process for each download** — the first process starts a second one just before it ends.

## Decision outcome

**Chosen:** Option 1. There is always one process, so the existing protection against double starts stays valid. With option 2, a failure at the moment of the handover would leave the second download unstarted without anyone noticing, and starting a process from a background process would need separate proof on Windows.

## Consequences

**Positive**
- Finishing the first download and taking the second is one change of the record under its lock.
- The second download has its own consent and its own list of files, checked by the same rules.

**Negative**
- The setup record gets a place for the waiting download, and the process has to handle more than one.

**Neutral**
- If the computer is switched off, both downloads stand still until the agent next looks at them. The spec allows this.

## Links

- Spec: [spec.md](../spec.md) US-01, AC-04
- SAD: [sad.md](../sad.md) §4, §6
- Related ADR: extends [aimovie-first-setup 0002](../../aimovie-first-setup/adr/0002-download-in-background-process.md), [0004](./0004-decide-resuming-in-setup-tool.md)
