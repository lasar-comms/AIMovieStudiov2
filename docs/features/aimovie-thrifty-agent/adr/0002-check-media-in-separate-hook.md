---
status: Accepted
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
ticket: "none"
---

# 0002 — Check media in a separate hook that shares the command reader

- **Status:** Accepted
- **Date:** 2026-12-31
- **Deciders:** neskor

## Context

`.agents/hooks/studio-gateway.cjs` already refuses changes that go past the studio gateway. It contains a careful reader of shell commands, which the media check needs too. The media check looks at more kinds of actions: viewing files, searching, and external tools.

## Decision drivers

- Spec §6 NFR: ≤ 1 s per action, 100% of unreadable actions go ahead with a notice.
- The existing guard on studio changes must keep working as it does today.
- `AGENTS.md`: one shared copy of each hook, and only small settings files for each AI tool.

## Considered options

1. **A separate hook with a shared command reader** — `media-boundary.cjs` stands beside the gateway hook, and both use `command-line.cjs`.
2. **Extend the existing hook** — the media rules go into `studio-gateway.cjs`, which then runs for more actions.

## Decision outcome

**Chosen:** Option 1. A fault in the media rules cannot let a studio change pass unchecked, and each check can be tested alone. The programs run the hooks at the same time, and the existing one takes about 0.03 s, so a second process fits the limit.

## Consequences

**Positive**
- Each hook has one duty and its own list of actions.
- The command reader is maintained in one place.

**Negative**
- Two processes start for each shell command.
- The existing hook must be split, and its tests have to prove that nothing changed.

**Neutral**
- Codex users have to review both hooks once after the update. Extending the existing hook would have asked for a review as well.

## Links

- Spec: [spec.md](../spec.md) US-04, US-06, AC-09, AC-16, §6
- SAD: [sad.md](../sad.md) §4, §5, §8
- Related ADR: [0001](./0001-declare-film-and-material-by-command.md), [aimovie-guided-project 0005](../../aimovie-guided-project/adr/0005-refuse-studio-changes-past-the-gateway.md)
