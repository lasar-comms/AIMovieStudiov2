---
status: living
updated_at: "2026-12-31"
---

# Roadmap — AIMovieStudiov2

> **A decomposition, not a promise.** The overall idea broken into incremental steps: what each
> step is, where it comes from, how big it is — or that nobody has looked at it yet — and in which
> order, and parallel lanes, we walk them. **No dates** (except shipped history), **no scores** —
> order is the prioritization. The *solution* for any step lives in its `docs/features/<slug>/`
> spec, not here.

## Destination

A director makes a film or a whole series in the studio with an agent that leads through finished stages, and the look, characters, and materials set up once carry over from episode to episode.

## Steps

| # | Step | Source | Size | Status |
|---|---|---|:---:|---|
| 1 | [Thrifty agent](./features/aimovie-thrifty-agent/): models download in the background while work goes on, and the agent stays within the project's media | [idea-brief.md](./idea-brief.md) "7. Recommendation", F1 and F2 | S | spec'd |
| 2 | Reliable prompts: every frame and clip gets the approved look automatically, and local models receive prompts only in English | [idea-brief.md](./idea-brief.md) "7. Recommendation", F4 | S | idea |
| 3 | Quality check of images and takes: the director sees results already checked for physics, contact, and scale | [idea-brief.md](./idea-brief.md) "7. Recommendation", F3 | S | idea |
| 4 | Adaptive film brief: a draft at once, few questions, and a separate list of assumptions | [idea-brief.md](./idea-brief.md) "7. Recommendation" | S | idea |
| 5 | Series in the studio: a series groups its episodes and gives them one shared library | [idea-brief.md](./idea-brief.md) "7. Recommendation" | M | idea |
| 6 | Stage documents and handoffs: each stage leaves a readable document, and large boundaries offer a clean conversation | [idea-brief.md](./idea-brief.md) "7. Recommendation" | M | idea |
| 7 | Versions of shared materials: an unfinished episode shows a newer version and the director decides | [idea-brief.md](./idea-brief.md) "7. Recommendation" | M | idea |
| 8 | Fresh-eye reviews: a subagent reviews the screenplay with the plan, and each storyboard | [idea-brief.md](./idea-brief.md) "7. Recommendation" | S | idea |
| 9 | The agent leads a series: creating it and starting new episodes in conversation | [idea-brief.md](./idea-brief.md) "7. Recommendation" | M | idea |
| 10 | Series reviews: a subagent reviews the shared materials and compares a finished episode with its series | [idea-brief.md](./idea-brief.md) "7. Recommendation" | S | idea |
| 11 | Consistency between images: characters, clothes, props, places, and light match from frame to frame and with the references, down to the smallest details | [idea-brief.md](./idea-brief.md) "7. Recommendation", F5 | S | idea |

## Not yet specified

None. Every step can be stated precisely; what is still undecided is in [Open decisions](#open-decisions).

## Out of scope

- Tailoring the feature to one particular series — the studio is a universal tool.
- All episodes inside one project — scenes, editing, export, and the journal are built for one video.
- Editing stage documents by hand — they are for reading, and changes are requested in the conversation.

## Open decisions

| # | Question | Type | Owner | Blocks |
|---|---|:---:|:---:|:---:|
| D2 | Does the main agent or a subagent check frames and takes, and how reliably does it notice a physics mistake such as the drone on the grass? | prototype | agent | 3 |
| D3 | Do music, the intro, and the film's models belong to the shared materials? | grilling | human | 5 |
| D4 | Can an existing film become an episode, and what does it then take from the series? | grilling | human | 5 |
| D5 | What happens to the episodes and shared materials when a series is deleted? | grilling | human | 5 |
| D6 | Are stage documents in the director's language, and spoken lines in the film's language, although everything else is English? | grilling | human | 2, 6 |
| D8 | Is the consistency check a separate skill or a stage with a subagent, and when does it run? | grilling | human | 11 |
| D7 | Record the Windows live run T22, which the owner reports as passed but the repository marks as blocked | task | human | — |

## Decisions so far

They live in [idea-brief.md](./idea-brief.md), section "7. Recommendation", unless another source is named:

- Each episode is its own studio project with the same ten steps; the series sits above.
- Finished episodes never change; unfinished ones ask before taking a newer version.
- Series are built into the studio itself, not only into the skills.
- Documents are for reading only; a clean conversation is offered at large boundaries.
- The film brief adapts its questions; the order of steps and the director's approvals never change.
- Subagents review at four points and return at most five findings.
- Staying within the project's media is held by the instructions and by a technical check (D1, [spec](./features/aimovie-thrifty-agent/spec.md)).

## Dependency graph

```mermaid
flowchart LR
  s1["1 · Thrifty agent"]
  s2["2 · Reliable prompts"]
  s3["3 · Quality check"]
  s4["4 · Adaptive brief"]
  s5["5 · Series in the studio"]
  s6["6 · Stage documents"]
  s7["7 · Versions"]
  s8["8 · Fresh-eye reviews"]
  s9["9 · Agent leads a series"]
  s10["10 · Series reviews"]
  s11["11 · Consistency between images"]
  s3 -->|the same way of checking images| s11
  s2 -->|the shared look is applied the same way| s5
  s5 -->|versions belong to shared materials| s7
  s6 -->|the reviewer reads stage documents| s8
  s4 -->|creating a series uses the same interview| s9
  s5 -->|a series must exist in the studio| s9
  s6 -->|shared materials end with a document and handoff| s9
  s7 -->|the agent asks about newer versions| s9
  s8 -->|the same way of reviewing| s10
  s9 -->|a series led by the agent is what gets reviewed| s10
```

## Execution path

There is no `docs/architecture-map.md`, so the zones come from a targeted reading of the code and are a first cut. Steps that change skill instructions also share `tests/skills/instructions.test.cjs`: expect a small merge there. Steps 4, 6, 8, 9, and 10 all change `.agents/skills/aimovie-guide`, so no two of them share a wave, even where neither depends on the other. Steps 3, 8, 10, and 11 are kept apart the same way because of `.agents/skills/aimovie-director`. If D8 makes step 11 a stage of `aimovie-guide`, it can no longer share a wave with step 4.

| Wave | Steps | Zone per step (why parallel-safe) | Unlocks |
|:---:|---|---|---|
| 1 | 1 ∥ 2 ∥ 3 | 1: `.agents/skills/aimovie-start`, `.agents/skills/aimovie-guide/references`, `.agents/hooks` · 2: `backend/core/logic`, `backend/api/routes_shots.py`, `.agents/skills/aimovie-cli` · 3: `.agents/skills/aimovie-director` (disjoint) | 5, 11 |
| 2 | 4 ∥ 5 ∥ 11 | 4: `.agents/skills/aimovie-guide` · 5: `backend/api`, `frontend/src/app/projects`, `frontend/src/components/library`, `.agents/skills/aimovie-cli/scripts/policy.cjs` · 11: `.agents/skills/aimovie-director` or a new skill folder (disjoint) | 7 |
| 3 | 6 ∥ 7 | 6: `.agents/skills/aimovie-guide` · 7: `backend/api`, `frontend/src/components/library` (disjoint) | 8, 9 |
| 4 | 8 | `.agents/skills/aimovie-guide`, `.agents/skills/aimovie-director` | — |
| 5 | 9 | `.agents/skills/aimovie-guide` | 10 |
| 6 | 10 | `.agents/skills/aimovie-guide`, `.agents/skills/aimovie-director` | — |

## Shipped

None yet.
