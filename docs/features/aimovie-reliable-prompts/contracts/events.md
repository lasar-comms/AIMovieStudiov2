---
status: Draft
owner: Backend Lead
reviewers: []
updated_at: "2026-12-31"
feature_size: S
---

# Async dispatch — aimovie-reliable-prompts

[Runtime flows F1–F5](../sad.md#6-runtime-view) use direct provider calls and existing job polling. The names below identify transitions for integration and release checks. The service uses the registered driver's request and response protocol at the provider boundary.

| Transition | Producer | Consumer | Payload and origin |
|---|---|---|---|
| `generation.unit_dispatched.v1` | Studio admission or long-take progression | Selected image or video driver | The Studio claim is keyed by `job_id: string`, `unit_kind: string`, `unit_index: integer`, and `attempt_number: integer`. The driver receives that unit's pinned destination, validated workflow and restored instruction slots as objects adapted to its existing protocol. F1–F3 submit prepared inputs; F5 advances a child using the same bundle. |
| `generation.unit_progressed.v1` | Registered driver via its existing submission or status response | Studio job tracker | `provider_job_id: string or null`, existing driver job status, and the result when available. The Studio binds it to the original attempt and records a safe `failure_class: string or null` for a terminal failure. F5 returns the existing job status to the caller. |
| `generation.segment_retried.v1` | Studio long-take progression | Originally pinned video driver | Same parent and segment key, `attempt_number: 1`, the same validated workflow and instruction slots, and a fresh seed under existing progression rules. F5 claims the retry only after a verified eligible segment failure. |
| `generation.job_terminated.v1` | Studio long-take tracker | Existing status caller and original film's take persistence | `job_id: string` from the status request, terminal status `completed`, `failed` or `partial_failure`, and the existing progress or saved take fields from the status response. F5 preserves recoverable partial work under the original film after revalidating its identity. |

The [data model](../data-model.md#generation-job-and-prepared-unit) defines the internal payload fields and [attempt state](../data-model.md#dispatch-attempt). The [HTTP contract](./openapi.yaml) defines client-visible status. Frozen prompts, private approval text and credentials stay out of polling payloads and transition telemetry.

## Ordering, retry and failure handling

- The owning Studio process coordinates the parent job. Competing polls share the tuple `(job_id, unit_kind, unit_index, attempt_number)`. A later poll observes the recorded state of an already claimed child.
- Admission creates fresh work. Clients resume an admitted request through its existing job or reservation reference. The process-local claim does not survive a restart.
- The initial attempt uses index zero. An eligible segment retries once using attempt one. If provider acceptance is unknown, hold the claim and reconcile through the provider where available. Uncertainty alone cannot trigger another attempt.
- Terminal failure stops dispatch and is delivered through existing polling and retention. This terminal state is the failure sink. A broker, dead-letter queue and new backoff policy would require a separate design decision.
- Approval synchronisation in F6 is a direct request/acknowledgement. A lost acknowledgement is recovered by resubmitting the same revision and text. Under the journal lock, a response confirms only the revision still pending at that point.
