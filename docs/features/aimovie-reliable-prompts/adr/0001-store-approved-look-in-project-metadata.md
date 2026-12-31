---
status: Accepted
owner: "Tech Lead"
reviewers: []
updated_at: "2026-12-31"
feature_size: "S"
---

# 0001 — Store the approved look in project metadata

- **Status** — Accepted
- **Date** — 2026-12-31
- **Deciders** — Feature owner and Tech Lead

## Context

Guided film approval stores a combined idea and look in its journal, while the backend generates from the project vault. The CLI can run on the host and the backend can run in a container. The current deployment mounts the vault, while the journal path depends on the CLI environment.

## Decision drivers

- All supported generation entry points need the same project-local source.
- Legacy films must remain usable without manual conversion.
- Project switching and a retried approval must preserve isolation and a consistent revision.

## Considered options

1. **Project metadata with an approval handoff.** Store an optional approved visual record as private project metadata and synchronise it through guided approval.
2. **Read the authoritative journal at preparation time.** Share the journal with the backend and resolve its current approval by project identity.

## Decision outcome

**Chosen** — Project metadata with an approval handoff. The backend has one lookup for both UI and CLI generation in existing topologies. The journal records the Director's approval and the studio record carries the effective approval for generation.

Bind sync to project ID and creation identity, using the repository's legacy identity linkage where applicable. Keep the look record as a separate service file in the persistent volume and exclude the private namespace from the static asset mount. Never include the look in normal project responses. Coordinate writes to each private record and publish updates through atomic replacement. Handle same-revision same-content retries idempotently, reject stale writes and conflicting payloads, and report a failed sync as pending rather than promising the new look is effective. A look becomes effective for generation only after confirmed synchronisation. While a new revision is pending, requests snapshot the last successfully synced approval when present. When none exists, the no-look rule applies if generation already passes stage guards. When an existing journal holds only a combined idea description, use exact visual text only if the Director has approved that text as the look. The existing guided approval can confirm the visual text later.

## Consequences

- **Positive** — Studio generation resolves the same look without sharing progress folders.
- **Negative** — Two records require an explicit sync result and repair path. The private file access restriction must be covered by release checks.
- **Neutral** — A missing look is valid where generation already passes stage guards. Model jobs keep their original snapshots during later approval changes.

## Links

- [Spec](../spec.md) — AC-01, AC-02, AC-05–08 and AC-10.
- [SAD](../sad.md) — §4 and §8.
- [ADR 0002](./0002-prepare-and-freeze-prompts-before-dispatch.md) — consumes the project look.
