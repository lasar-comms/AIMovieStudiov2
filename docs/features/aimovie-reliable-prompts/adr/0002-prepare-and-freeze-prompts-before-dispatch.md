---
status: Accepted
owner: "Tech Lead"
reviewers: []
updated_at: "2026-12-31"
feature_size: "S"
---

# 0002 — Prepare and freeze prompts before dispatch

- **Status** — Accepted
- **Date** — 2026-12-31
- **Deciders** — Feature owner and Tech Lead

## Context

Frame and clip routes assemble inputs independently, and some drivers add free-form text or accept request overrides late. A long take can produce keyframes and segments across status checks. Rules must apply to the actual model-bound text and queued children need the original request context.

## Decision drivers

- Apply the approved look consistently while keeping the shot's action and subjects.
- Keep local generation instructions in English without altering literal film text or sending film material to a new external service.
- Prevent any model job on a prompt preparation failure and keep queued work bound to the original approval.

## Considered options

1. **Shared preparation and admission with a frozen bundle.** Materialise the route and driver instructions and prepare all child work in the backend before dispatch.
2. **Route-specific preparation with shared final validation.** Keep composition per route and use a common check before provider submission.

## Decision outcome

**Chosen** — Shared preparation and admission with a frozen bundle. The preparation step reads the project approval for the request once, validates any explicit look source, keeps literal spans identified by quotation marks, existing tags or known names, resolves style conflicts and checks that the effective instructions for local execution are in English. It prepares all known segment and keyframe prompts before dispatching any work. Subsequent child dispatches and internal provider retries reuse the frozen bundle, including the admitted workflow revision and driver destination of each child. If an admitted workflow or destination is unavailable, fail safely without switching it.

The backend resolves local execution using the registered provider and execution configuration. It accepts prepared prompt fields as authoritative in the eventual provider payload. Workflow or provider options that can overwrite or rewrite these fields must be brought into preparation and validated. A supported path that cannot be verified blocks release readiness, including existing enhancement modes and supported custom workflow variants. The agent writes the instructions in English. The backend only checks the language, without a language model, and reports a refusal through the normal preparation error path.

### Amendment, 2026-12-31: the agent translates, the studio checks

The first version of this decision required an installed local language adapter. In a trial, a 4B local model kept film text intact but chose wrong words in 4 of 28 accepted prompts, and it added a download of several gigabytes and seconds of waiting per sentence. The agent already sees the film material and translates better, so it writes the instructions in English. The feature owner accepted that the studio window no longer takes instructions for local models in other languages.

## Consequences

- **Positive** — Common release evidence across entry points and fewer paths that can bypass preparation.
- **Negative** — Admission does more work up front, especially for long takes. Driver and workflow adapters must make their model-facing instructions visible to preparation.
- **Neutral** — Existing status tracking can retain the frozen bundle where it already stores delayed work. A deliberate regeneration is a new admission.

## Links

- [Spec](../spec.md) — AC-01–04 and AC-08–10.
- [SAD](../sad.md) — §4, §5, §6 and §10.
- [ADR 0001](./0001-store-approved-look-in-project-metadata.md) — defines the source of the project look.
