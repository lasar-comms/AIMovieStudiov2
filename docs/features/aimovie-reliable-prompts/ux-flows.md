---
status: draft
feature_size: "S"
updated_at: "2026-12-31"
---

# UX flows — aimovie-reliable-prompts

Source [Reliable prompts specification](./spec.md).

## Platform decisions

- **Posture** — Desktop-first, using the current studio. Confirmed for this feature. A repository design system is pending.
- The Director uses the existing generation actions and receives preparation feedback where generation was requested. Each workspace below groups existing entry points for the same task, including repeat generation.

## Screen inventory

| ID | Screen | Purpose | Entry | Exit |
|---|---|---|---|---|
| SCR-01 | Projects | Open a film or switch films | Studio navigation | Open the selected film's storyboard or clip workspace |
| SCR-02 | Storyboard | Describe a shot and generate or regenerate its frame | Open a film's storyboard or select one of its shots | Continue to clip work or return to Projects |
| SCR-03 | Clip workspace | Describe motion and generate or regenerate a clip | Open the film's clip workspace from the current film | Continue clip work or return to Projects |

## Flows

### Flow US-01 — Apply the look to frames

```mermaid
flowchart TD
    F1["SCR-02 Open the shot"]
    F2{"Can the final prompt be prepared?"}
    F3["SCR-02 Frame generation proceeds"]
    F4["SCR-02 Preparation reason and retry guidance"]
    F1 -->|Generate or regenerate frame| F2
    F2 -->|Approved look applies and shot content is preserved| F3
    F2 -->|No approved look and stage permits generation| F3
    F2 -->|Preparation fails| F4
    F4 -->|Return to the normal frame action| F1
```

The Director generates or regenerates a frame from the storyboard. The studio includes the film's approved look and gives it precedence over conflicting visual style instructions while preserving the shot's subjects and action. If generation is allowed and no look exists, generation proceeds without an added look. If preparation fails, the Director stays at the storyboard and gets the reason and retry guidance.

### Flow US-02 — Carry the look into clips

```mermaid
flowchart TD
    C1["SCR-03 Open the shot for clip generation"]
    C2{"Can the final prompt be prepared?"}
    C3["SCR-03 Clip generation proceeds"]
    C4["SCR-03 Preparation reason and retry guidance"]
    C1 -->|Generate or regenerate clip| C2
    C2 -->|Approved look applies and requested motion is preserved| C3
    C2 -->|No approved look and stage permits generation| C3
    C2 -->|Preparation fails| C4
    C4 -->|Return to the normal clip action| C1
```

The Director starts or repeats clip generation. The studio includes the film's approved look and uses it to resolve a visual style conflict while keeping the requested motion and subjects. If the stage allows generation without an approved look, the clip proceeds without an added look. A preparation failure stays in the clip workspace with the reason and retry guidance.

### Flow US-03 — Describe shots in the Director's language

```mermaid
flowchart TD
    L1["SCR-02 Storyboard or SCR-03 Clip workspace"]
    L2{"Are all instructions in English?"}
    L3["SCR-02 or SCR-03 Local generation proceeds"]
    L4["SCR-02 or SCR-03 Preparation reason and retry guidance"]
    L1 -->|Describe the shot and request local generation| L2
    L2 -->|English instructions and literal film text preserved| L3
    L2 -->|English instructions ready without an added look| L3
    L2 -->|Preparation fails| L4
```

The Director describes a shot to the agent in their language, and the agent requests it with English instructions. In the studio window the Director writes the instructions in English. The studio checks them together with its own additions and preserves the literal wording of spoken lines, proper names and intended on-screen text. Where the stage permits generation without an approved look, the same language rule applies. If preparation fails, the Director receives the reason and retry guidance on the originating workspace.

### Flow US-04 — Recover from prompt preparation failure

```mermaid
flowchart TD
    R1["SCR-02 Storyboard or SCR-03 Clip workspace"]
    R2{"Can the final prompt be prepared with current inputs?"}
    R3["SCR-02 or SCR-03 Generation proceeds with the requested model"]
    R4["SCR-02 or SCR-03 Reason and normal retry instructions"]
    R1 -->|Request generation| R2
    R2 -->|Yes| R3
    R2 -->|Required look or English instructions cannot be prepared| R4
    R4 -->|Correct the inputs if needed and retry through the normal action| R1
```

If the studio cannot prepare the required look or English instructions, the Director sees why the request stopped and how to repeat the normal generation action. No model job starts or switches models automatically. The Director can correct inputs before trying again. The retry prepares the prompt from the inputs in effect for that attempt and reports any remaining failure in the same workspace.

### Flow US-05 — Keep film looks isolated

```mermaid
flowchart TD
    I1["SCR-01 Open or switch films"]
    I2["SCR-02 Storyboard or SCR-03 Clip workspace of the selected film"]
    I3{"Does the request explicitly reference another film's look as a source?"}
    I4{"Can the Director access that film?"}
    I5["SCR-02 or SCR-03 Request rejected without disclosing the other look"]
    I6["SCR-02 or SCR-03 Request rejected with the current-film explanation"]
    I7["SCR-02 or SCR-03 Generation uses this request's film and approval"]
    I1 --> I2
    I2 -->|Request generation or regeneration| I3
    I3 -->|Yes| I4
    I3 -->|No or ordinary shot-text mention| I7
    I4 -->|No| I5
    I4 -->|Yes| I6
    I5 -->|Return to the originating workspace| I2
    I6 -->|Return to the originating workspace| I2
    I7 -->|Switch films while the request is queued| I1
```

The Director opens a film and requests generation in its storyboard or clip workspace. An explicit source reference to another film's approved look blocks the request before a model starts. With access to that film, the Director sees the current-film rule. Without access, the other film's look stays private. Ordinary mentions in shot text follow the normal path. If the Director changes the approved look or switches films while the request waits, it keeps the original request's film and approval. A separate generation or regeneration uses the approval in effect when that request is made.

## AC coverage

| AC | Shown by | Notes |
|---|---|---|
| AC-01 | US-01 F1 → F2 → F3 | New and repeated frames apply the approved look. |
| AC-02 | US-02 C1 → C2 → C3 | New and repeated clips apply the look and preserve requested motion. |
| AC-03 | US-03 L1 → L2 → L3 | English local instructions with literal film text preserved. Verify the final prompt at the model boundary. |
| AC-04 | US-04 R2 → R4 → R1 | Explain the failure and repeat the normal action with current inputs. A repeated failure returns to R4. |
| AC-05 | US-05 I3 → I4 → I5 | Block before dispatch and conceal the inaccessible look. |
| AC-06 | US-05 I1 → I2 → I3 → I7 | After a film switch, a new request uses the selected film's approval. |
| AC-07 | US-05 I3 → I4 → I6, or I3 → I7 | Reject explicit foreign look selection. Ordinary prose proceeds normally. |
| AC-08 | US-01 F2 → F3, US-02 C2 → C3 and US-03 L2 → L3 | Where the stage permits, films without an approved look proceed. Local language rules still apply. |
| AC-09 | US-01 F2 → F3 and US-02 C2 → C3 | Approved style wins while subjects and action are preserved. Verify the final prompt at the model boundary. |
| AC-10 | US-05 I7 and I7 → I1 → I2 → I3 → I7 | A queued request retains its original film and approval. A separate request binds independently. |

All five user stories touch the studio. Generation and final-prompt checks in these flows record system outcomes and require no additional screen.
