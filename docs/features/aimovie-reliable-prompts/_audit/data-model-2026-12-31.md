# Data model audit — aimovie-reliable-prompts

Date: 2026-12-31. Brownfield file storage, size S, route quick.

## Migrations

Zero staged or live migrations. The architecture adds optional JSON state and process-local data. The repository has no SQL migrations or SQL migration promotion convention for these stores. A promote-time ordinal, foreign-key index and SQL rollback pair are inapplicable. Implementation introduces the optional records through application writes. There are no seeds or bulk backfills. The [compatibility and rollback plan](../data-model.md#compatibility-and-rollback) covers private records and older static serving.

## Convention sources

- [SAD](../sad.md) §4–6 and §8, [ADR 0001](../adr/0001-store-approved-look-in-project-metadata.md) and [ADR 0002](../adr/0002-prepare-and-freeze-prompts-before-dispatch.md). There is no repository architecture map.
- Backend uses snake_case project metadata and generation state. Guided journals use camelCase, an integer revision under lock, and atomic JSON replacement. Project response defaults are display values. Stored creation identity or the verified legacy linkage determines film ownership.
- Use the existing per-project vault directory, journal lookup and route job maps. The model requires an explicit server-private namespace and a stable instance ID for undated project bindings. These are application state, with static access tests and no public project response fields.

## Drift findings

These are differences between current implementation and the accepted feature model. They are application changes for implementation. SQL drift fixes do not apply.

| Current implementation | Evidence | Required change |
|---|---|---|
| The project store has no effective approved-look record. A project response can manufacture a timestamp if the source value is absent. | [Project metadata and responses](../../../../backend/api/routes_projects.py) | Keep an optional private record and resolve identity from persisted project data. Bind an undated legacy project to a server-issued lifetime ID through verified linkage. |
| The vault is mounted as a static tree. Deleting a project removes its directory and handles agent files separately. | [Static vault mount](../../../../backend/app.py), [project deletion](../../../../backend/api/routes_projects.py) | Exclude the private subtree from static and generic asset access, including aliases. Keep the file inside project lifecycle coordination. |
| Approval keeps the combined idea description, wording and timestamp. Journal-wide revision advances also for unrelated writes. | [Guided journal](../../../../.agents/skills/aimovie-guide/scripts/journal.cjs), [progress input fields](../../../../.agents/skills/aimovie-guide/scripts/progress.cjs) | Add explicitly approved visual text and capture its approval revision once. Track pending and confirmed sync. Compare acknowledgement against the active approval event under lock. |
| Legacy journal identity links can match an undated project by ID after Director confirmation. Multiple exact matches are rejected. | [Guided journal](../../../../.agents/skills/aimovie-guide/scripts/journal.cjs), [backend journal discovery](../../../../backend/core/agent_files.py) | Keep current matching and confirmation rules. Pin future approval sync and deferred writes to the live project identity, including for a reused ID. |
| Long-take state stores prompts and model IDs. Polling can assemble new text, re-resolve drivers after admission and advance across provider awaits. | [Shot routes](../../../../backend/api/routes_shots.py), [video driver](../../../../backend/core/drivers/comfy_video.py) | Preflight and freeze each child workflow and destination. Claim a child attempt once and reuse its result. Revalidate film identity before late result writes. |
| Existing request classes validate prompt lengths, and shot recipes already have optional resolved prompt fields. | [Driver request schemas](../../../../backend/core/drivers/base.py), [shot schemas](../../../../backend/core/schemas/shot.py) | Check effective instructions after expansion. Keep frozen bundles in request or existing job state. The feature requires no blanket public recipe change. |

## Self-check

| Check | Result |
|---|---|
| Naming | Matches current backend snake_case and journal camelCase. |
| Down reversibility | No migrations. Optional records remain compatible with versions that deny private static access. Older versions require controlled relocation before serving the vault. |
| Foreign-key indexes | No database foreign keys. Each file or map lookup has a concrete flow and validates ownership before a write. |
| Convention adherence | Follows the existing JSON storage, journal CAS and job lifecycle. Adds scoped protection and coordination to support the new state. |
| Entity and drift coverage | Covers project, private record, journal sync, job, prepared unit and dispatch claim. No unresolved field placeholders or SQL drift files. |
| ER diagram | Rendered successfully with Mermaid CLI. All eight declared entities appear in the relationship graph. |
