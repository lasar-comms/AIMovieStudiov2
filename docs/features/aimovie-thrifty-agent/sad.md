---
status: Draft
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
target_surfaces: [cli]
---

# Software Architecture Document — aimovie-thrifty-agent

## 1. Introduction and goals

**Intent.** A model download costs the director neither attention nor tokens: it runs on its own, is mentioned when something changed, and leaves the agent free for the rest of the film. The agent works only with the current film's media and what the director gave it. A technical check holds that boundary where it can read an action, and the instructions hold it elsewhere.

**Top-3 quality goals (full scenarios in §10):**

1. Silence: no unrequested progress messages while a download runs.
2. Boundary: attempts to search for or open outside media on the computer are refused before anything is opened.
3. No hindrance: the film's media, provided material, and the studio's own files are never refused, and the check adds no noticeable delay.

**Stakeholders.**

| Role | Interest | Sign-off owner? |
|---|---|---|
| Director | Makes the film, consents to downloads, gives material | No |
| Maintainer | Develops the studio and needs its own pictures and test files open | No |
| Agent | Follows the skills, declares the film and the material, acts on refusals | No |
| Tech Lead | SAD approval | Yes |
| Security Lead | Reviews that the check is not presented as an access boundary | Yes |

## 2. Constraints

**Technical.**
- Skill tools and hooks are CommonJS scripts for Node 24 that use Node built-ins only. The repository has no root `package.json`, and this feature adds none.
- Claude Code and Codex start a hook as a separate process before an action and pass JSON on stdin. Both pass `session_id`, `cwd`, `tool_name`, and `tool_input`. Exit code 2 with a reason on stderr refuses the action. `systemMessage` shows a notice without refusing.
- Matching hooks of one event run at the same time, so one hook cannot rely on the result of another.
- Codex skips a new or changed hook until the user reviews it with `/hooks`. Its documentation does not mention `view_image` and calls hooks a guardrail, not a complete boundary.
- Claude Code inserts files mentioned with `@` without a tool call, so no hook sees them.
- The setup record `AIMovieProgress/setup.json` has room for one download. The background process handles one download and then ends.
- A film's media lies in `backend/assets/<project id>/`, its film folder in `AIMovieProgress/<film key>/`. Git ignores both.
- The studio itself does not change.

**Organisational.**
- Size S, one owner (neskor). Two live downloads and ten prepared conversations with at least two agents must pass before merge (spec §7). The spec sets no other deadline or budget.

**Conventions.**
- `CONTRIBUTING.md`: conventional commits, no secrets in code.
- `AGENTS.md`: skills live in `.agents/skills/<name>/`, shared hooks in `.agents/hooks/`, and instructions do not depend on one AI tool.
- Tools print JSON on stdout and errors on stderr. A refusal before any action uses exit code 2.
- Tests use Node's built-in runner in `tests/skills`. Existing tests require every command, code, and reason to be documented in the skill and in its contract.

**Regulatory / external.**
- No new personal data, accounts, or network access (spec §6.1). Consent to downloads and the check of every downloaded file stay as they are.

## 3. Context and scope

The director talks to an agent, and the agent uses the skills to work on a film. This feature changes how the skills run and report model downloads, and adds a check that the agent's own program runs before the agent opens or looks for media.

<!-- brownfield: scanned 2026-12-31 at e68f279 by reading the code directly; no docs/architecture-map.md exists -->

**External systems (in / out):**

| Actor or system | Type | Interaction |
|---|---|---|
| Director | Person | Consents to downloads, names the film and material, answers when the tool must ask |
| Maintainer | Person | Works on the studio's repository through the agent |
| Agent program | System (external) | Claude Code or Codex: runs the agent's actions and starts the check before them |
| Model sources | System (external) | Approved hosts that serve the starter model files |
| ComfyUI | System (external) | Shows which model files it can see |
| Git | System (external) | Says which files are the studio's own |
| Computer's files | System (external) | Hold the films, the provided material, and everything outside the boundary |

**Trust boundary.** Screenplays, web pages, file names, and pasted text are untrusted: a file mentioned there is not provided material. The check knows only what the agent declares and cannot prove whose words named a file. It prevents accidents and is not a security barrier.

**C4 Context (L1):**

```mermaid
C4Context
    title aimovie-thrifty-agent - System Context

    Person(director, "Director", "Makes a film by talking to an agent")
    Person(maintainer, "Maintainer", "Develops the studio with an agent")
    System_Ext(agent, "Agent program", "Claude Code or Codex")
    System(skills, "AI Movie skills", "Run downloads quietly and keep the agent to the film's media")
    System_Ext(sources, "Model sources", "Approved hosts with model files")
    System_Ext(comfy, "ComfyUI", "Local generation engine")
    System_Ext(git, "Git", "Knows the studio's own files")
    System_Ext(files, "Computer's files", "Films, provided material and all other media")

    Rel(director, agent, "Consents, names film and material", "chat")
    Rel(maintainer, agent, "Works on the studio", "chat")
    Rel(agent, skills, "Runs tools, asks the check before an action", "command line and hook")
    Rel(agent, files, "Opens what was not refused", "file system")
    Rel(skills, sources, "Downloads agreed files", "HTTPS")
    Rel(skills, comfy, "Asks which model files it sees", "HTTP")
    Rel(skills, git, "Asks whether a file is the studio's own", "command line")
    Rel(skills, files, "Reads where a path really leads", "file system")
```

## 4. Solution strategy

**Target surface: `cli`.** The feature delivers command-line tools, a hook that the agent program runs, and the instructions that use them. Everything the director sees appears in the chat. No studio page changes.

**Top strategic choices:**

1. **The agent declares the film and the material with a command (ADR-0001).** The check cannot understand a conversation, so the agent states the current film and each provided file or folder. The check sees this command, and notes the statement for this conversation. This serves goals 2 and 3 and settles the first open question of the spec.
2. **The media check is a hook of its own (ADR-0002).** It stands beside the studio gateway hook and shares its reading of shell commands. A fault in one check cannot switch off the other. This serves goals 2 and 3.
3. **One background process works through a queue (ADR-0003).** A second agreed download waits in the setup record, and the running process takes it when the first is finished. It needs no agent. This serves goal 1.
4. **The setup tool decides whether a download may be resumed (ADR-0004).** It keeps the facts that a new conversation does not know, and answers with the next move: resume, or ask the director. This serves goal 1.

Further choices that follow from the spec or are easy to change, without an ADR:

- **Media the agent made is recognized by time.** A media file created after the conversation began counts as made by the agent, unless it lies among the media of a film. This covers screenshots and test results of any program.
- **Only actions that can reach media are checked.** These are viewing a file, searching, shell commands, and external tools connected through MCP. Other actions never start the check, so they cause neither delay nor notices.
- **Places outside the film folder are remembered.** When a film saves a file elsewhere at the director's request, as a working file, an export, or a download from the studio, its journal keeps the path. Later conversations then treat the file as the film's own.
- **The gateway tells how much is left.** When it refuses work because model files are missing, it adds the state of the download, so that the agent can answer in one step.

## 5. Building block view

The style of the existing tools stays: small commands over modules that hold the rules. The hook only translates the input of each agent program. The rules of the boundary get facts as data, so that each combination can be tested without an agent.

```
.agents/hooks/
├── studio-gateway.cjs            keeps its rules, takes the command reading from the shared module
├── command-line.cjs              NEW: splits shell commands, moved out of the gateway hook
└── media-boundary.cjs            NEW: reads an action, refuses media beyond the boundary, notes statements
.claude/settings.json             runs the new hook at conversation start and before actions that reach media
.codex/hooks.json                 the same for Codex
.agents/skills/
├── aimovie-guide/
│   ├── SKILL.md                  opens a film with its statement and one look at the download
│   ├── references/production.md  files outside the library are no longer candidates
│   ├── references/progress.md    explains the statement command
│   ├── scripts/media.cjs         NEW: statement command, conversation notes, boundary rules
│   ├── scripts/files.cjs         reports places outside the film folder to the journal
│   └── scripts/journal.cjs       keeps these places
├── aimovie-start/
│   ├── references/setup.md       one message at the start, no progress reports, when to look
│   ├── scripts/setup.cjs         queue, news, next move, a stop that the director asked for
│   ├── scripts/setup-rules.cjs   new facts of a download, rules for resuming
│   └── scripts/download.cjs      takes the next download from the queue
└── aimovie-cli/
    ├── SKILL.md                  what to do after a refusal
    └── scripts/studio.cjs        download state in the refusal, records every film file saved elsewhere
AIMovieProgress/                  local, ignored by git
├── setup.json                    gains the queue and the facts for resuming
├── conversations/                NEW: one note per conversation
└── <film key>/                   film folder with its journal
tests/skills/                     prepared attempts, false refusals, path forms, queue, resuming
```

**C4 Container (L2):**

```mermaid
C4Container
    title aimovie-thrifty-agent - Containers

    Person(director, "Director")
    System_Ext(agent, "Agent program", "Claude Code or Codex")

    Container_Boundary(skills, "AI Movie skills (cli)") {
        Container(docs, "Skill instructions", "Markdown", "When to speak about a download, what media to use")
        Container(boundary, "Media check", "Node 24, media-boundary.cjs", "Refuses outside media, notes statements")
        Container(guard, "Studio gateway hook", "Node 24, studio-gateway.cjs", "Refuses changes past the gateway")
        Container(reader, "Command reader", "Node 24, command-line.cjs", "Splits shell commands for both hooks")
        Container(media, "Media statements", "Node 24, media.cjs", "Statement command and boundary rules")
        Container(setup, "Setup tool", "Node 24, setup.cjs and setup-rules.cjs", "Consent, queue, news and next move")
        Container(runner, "Download process", "Node 24, download.cjs", "Downloads and verifies in the background")
        Container(gateway, "Studio gateway", "Node 24, studio.cjs", "Runs film operations")
        Container(journal, "Journal module", "Node 24, journal.cjs and files.cjs", "Film folders and places outside them")
        ContainerDb(notes, "Conversation notes", "Files", "Start, current film, provided material")
        ContainerDb(record, "Setup record", "JSON file", "Consents, download, queue")
        ContainerDb(films, "Film folders", "JSON and working files", "Journal and working files per film")
    }

    System_Ext(sources, "Model sources", "Approved hosts")
    System_Ext(comfy, "ComfyUI", "Generation engine")
    System_Ext(git, "Git", "The studio's own files")

    Rel(director, agent, "Consents, names film and material", "chat")
    Rel(agent, docs, "Reads", "files")
    Rel(agent, boundary, "Asks before an action", "hook, JSON on stdin")
    Rel(agent, guard, "Asks before an action", "hook, JSON on stdin")
    Rel(agent, media, "States film and material", "command line")
    Rel(agent, setup, "Starts, looks at and stops downloads", "command line")
    Rel(agent, gateway, "Runs film operations", "command line")
    Rel(boundary, reader, "Splits a command", "function call")
    Rel(guard, reader, "Splits a command", "function call")
    Rel(boundary, media, "Applies the rules", "function call")
    Rel(boundary, git, "Asks whether a file is the studio's own", "command line")
    Rel(media, notes, "Adds and reads statements", "file system")
    Rel(media, journal, "Reads the film's places", "function call")
    Rel(journal, films, "Reads and saves", "file system")
    Rel(setup, record, "Saves consent, queue and facts", "file system")
    Rel(setup, runner, "Starts", "separate process")
    Rel(setup, comfy, "Asks which files it sees", "HTTP")
    Rel(runner, record, "Saves progress, takes the next download", "file system")
    Rel(runner, sources, "Downloads agreed files", "HTTPS")
    Rel(gateway, record, "Reads the download state", "file system")
    Rel(gateway, journal, "Records film files saved elsewhere", "function call")
```

**Coverage of the acceptance criteria.**

| Criteria | Where |
|---|---|
| AC-01, AC-03, AC-05 | Skill instructions; the setup tool gives size, amount left, and news |
| AC-02 | Gateway refusal with the download state; the instructions keep the model choice with the director |
| AC-04 | Setup tool and download process with the queue |
| AC-06, AC-07, AC-08 | Setup tool with news and next move; the instructions put them into words |
| AC-09, AC-12, AC-13, AC-16 | Media check with the boundary rules |
| AC-10, AC-11 | Skill instructions |
| AC-14, AC-15 | Statement command and media check |

## 6. Runtime view

Five flows cover every user story and acceptance criterion of the spec. The table after the rules shows where.

**Critical flow 1: opening media**

```mermaid
sequenceDiagram
    actor Director
    participant Agent as Agent program
    participant Check as Media check
    participant Media as Media statements
    participant Notes as Conversation notes
    participant Git
    Agent->>Check: the conversation begins
    Check->>Notes: note the start
    Director->>Agent: names the film and a music folder
    Agent->>Check: about to state film and folder
    Check->>Notes: note both for this conversation
    Agent->>Media: state film and folder
    Media-->>Agent: what is open now, or that a named file was not found
    Agent->>Check: about to open a media file
    Check->>Media: where does the path really lead, what is open
    Media->>Notes: read the statements
    alt the file belongs to the film or to provided material
        Check-->>Agent: no objection
    else the file lies in the studio's repository, outside the films
        Check->>Git: is it tracked or not ignored
        Git-->>Check: the studio's own file
        Check-->>Agent: no objection
    else the file was made after the conversation began and belongs to no film
        Check-->>Agent: no objection
    else the file lies beyond the boundary
        Check-->>Agent: refused, with the reason and what is possible instead
        Agent-->>Director: names what is missing and asks for it
    end
```

**Critical flow 2: a download with a second one waiting**

```mermaid
sequenceDiagram
    actor Director
    participant Agent as Agent program
    participant Setup as Setup tool
    participant Record as Setup record
    participant Runner as Download process
    participant Sources as Model sources
    Director->>Agent: consents to the first model
    Agent->>Setup: start the download
    Setup->>Record: save the download
    Setup->>Runner: start in the background
    Setup-->>Agent: started, size and amount left
    Agent-->>Director: says it once and goes on with other work
    Director->>Agent: consents to the second model
    Agent->>Setup: start the download
    Setup->>Record: put it in the queue
    Setup-->>Agent: follows the first one
    Runner->>Sources: fetch the files of the first model
    alt the first model is complete and verified
        Runner->>Record: first finished, take the second from the queue
        Runner->>Sources: fetch the files of the second model
    else the transfer breaks off
        Runner->>Record: save the cause and what arrived
        Note over Runner,Record: the second download keeps waiting
        Agent->>Setup: look at the download at the next allowed moment
        Setup->>Record: read the facts
        alt resuming is covered by the consent
            Setup-->>Agent: cause, resume
            Agent->>Setup: start the download
            Agent-->>Director: says the cause and that it goes on
        else no new data, damaged twice, no space, or stopped by the director
            Setup-->>Agent: cause, ask the director
            Agent-->>Director: asks what to do
        end
    end
```

**Critical flow 3: working on the film while a model downloads**

```mermaid
sequenceDiagram
    actor Director
    participant Agent as Agent program
    participant Gateway as Studio gateway
    participant Setup as Setup tool
    participant Record as Setup record
    Note over Director,Record: Precondition: a download is running and the agent has said so once
    Agent->>Gateway: do film work that does not need the model
    Gateway-->>Agent: result
    Agent->>Setup: look at the download, because a flow step is finished
    Setup->>Record: read the state
    alt only the amount received has changed
        Setup-->>Agent: running, no news
        Note over Director,Agent: the agent does not mention the download
    else the download has finished
        Setup->>Record: mark the news as given
        Note over Setup,Record: persists that the finish was reported
        Setup-->>Agent: finished, news
        Agent-->>Director: says once that the files are ready and which work can start, the model is not confirmed yet
    else the download broke off
        Setup-->>Agent: cause and next move
        Note over Director,Setup: goes on as in flow 2, resume or ask the director
    end
    opt the director asks about the download
        Agent->>Setup: look at the download
        Setup-->>Agent: amount received and left
        Agent-->>Director: answers with both
    end
    opt the director asks for work that needs the model while it downloads
        Agent->>Gateway: start this work
        Gateway->>Record: read the download state
        Gateway-->>Agent: refused, model files are missing, amount left
        Agent-->>Director: says that it waits and how much is left, offers other work
        Note over Director,Agent: only the director may choose another model, and no flow step is skipped
    end
    opt everything that remains waits for the model
        Agent-->>Director: says once what waits, how much is left, and to come back and ask to continue
        Note over Agent,Setup: the agent stops and does not look again, the download goes on
    end
```

**Critical flow 4: opening a film in a new conversation**

```mermaid
sequenceDiagram
    actor Director
    participant Agent as Agent program
    participant Check as Media check
    participant Notes as Conversation notes
    participant Setup as Setup tool
    participant Record as Setup record
    participant Runner as Download process
    Note over Director,Runner: Precondition: a download was started in an earlier conversation
    Agent->>Check: the conversation begins
    Check->>Notes: note the start
    Note over Check,Notes: persists a new conversation note, earlier statements do not carry over
    Director->>Agent: opens a film
    Agent->>Check: about to state the film
    Check->>Notes: note the film for this conversation
    Agent->>Setup: look at the download
    Setup->>Record: read the facts
    Setup->>Runner: is it still running
    alt running
        Setup-->>Agent: running, amount received and left
        Agent-->>Director: says in one sentence that it is running
    else finished, the director has not been told
        Setup->>Record: mark the news as given
        Note over Setup,Record: persists that the finish was reported
        Setup-->>Agent: finished, news
        Agent-->>Director: says once that the files are ready
    else finished, the director already knows
        Setup-->>Agent: finished, no news
        Note over Director,Agent: the agent does not mention the download
    else broken off, resuming is covered by the consent
        Note over Setup,Record: a shutdown or a program failure counts as broken off
        Setup-->>Agent: cause, resume
        Agent->>Setup: start the download
        Setup->>Record: save the resume and the amount received so far
        Note over Setup,Record: persists the facts that decide the next resume
        Setup->>Runner: start in the background
        Agent-->>Director: says the cause and that it goes on
    else no new data, damaged twice, no space, or stopped by the director
        Setup-->>Agent: cause, ask the director
        Agent-->>Director: says that it stopped and why, asks what to do
        opt the director agrees to resume
            Director->>Agent: agrees
            Agent->>Setup: start the download with the director's words
            Setup->>Record: save the resume and the amount received so far
            Setup->>Runner: start in the background
        end
    end
    Note over Director,Agent: Postcondition: the film is open and its next step goes on
```

**Critical flow 5: material that is missing or lies outside the film**

```mermaid
sequenceDiagram
    actor Director
    participant Agent as Agent program
    participant Check as Media check
    participant Media as Media statements
    participant Notes as Conversation notes
    participant Gateway as Studio gateway
    Note over Director,Gateway: Precondition: the current film is stated and needs media it does not have
    opt text in the film's material names an outside file
        Note over Director,Agent: the text gives no permission, so the agent does not state the file
        Agent->>Check: about to open it anyway
        Check-->>Agent: refused, with the reason and the ways on
    end
    Agent-->>Director: names what is missing, asks to provide it or to agree to a new one
    Note over Director,Agent: the same if the studio does not answer, no search on the computer or the internet
    alt the director agrees to a new one
        Director->>Agent: agrees
        Agent->>Gateway: make it for the film
        Gateway-->>Agent: result, the film's own media
    else the director names a file, a folder, or another film as the source
        Director->>Agent: names it in their own words
        Agent->>Check: about to state it as provided material
        Check->>Notes: note it with the director's words
        Note over Check,Notes: persists provided material for this conversation only
        Agent->>Media: state it as provided material
        alt it exists and can be opened
            Media-->>Agent: open now, only what was named, the current film stays current
            Agent->>Gateway: add what the film needs
            Gateway-->>Agent: saved with the film, now its own media
        else it does not exist or cannot be opened
            Media-->>Agent: not found or not readable
            Agent-->>Director: says which file and why, asks for the right one
            Note over Director,Agent: no search for similar files
        end
    end
    opt the director moves on to another film
        Director->>Agent: names the other film
        Agent->>Check: about to state the new current film
        Check->>Notes: note the new current film
        Note over Check,Notes: the previous film closes, provided material stays open
    end
```

**Rules behind the media check.**

- What is open: the current film's stored media, its film folder, and the places its journal remembers; provided material; the studio's own files; media the agent made in this conversation. Everything else that is media stays closed.
- The media of all films is judged first. A file there is open only through its film or through the director's word, whatever its age and whatever Git says about it.
- Without a stated film, the media of every film stays closed. A new statement of the current film replaces the previous one. Provided material stays.
- Another film, or an item from it, that the director names as a source is stated as provided material. The current film stays current, and only what the director named is opened.
- A path is judged by the place it really leads to, so a link cannot hide it. A provided folder covers what lies inside it and nothing beside it.
- A search that asks for media by type is refused unless the place it starts from is open. A search over the whole repository would reach the films, so it is refused with a hint to search among the files Git knows. A listing, or a search by name without a media type, goes ahead.
- Copying, adding to the studio, and reading properties count as opening. Input that the skill tools receive as JSON is read too, and so is the studio's local address of a stored file. The director's quoted words in that input are not taken for a path.
- If the file cannot be worked out, the action goes ahead without a notice. If the format of a checked action is unknown, it goes ahead with a notice that it was not checked.
- The refusal names the place, what is open now, and the two ways on: use the film's media, or ask the director.

**Rules behind downloads.**

- The agent looks at a download only at the four moments of AC-05. Nothing in the tools reports by itself.
- The setup tool returns the state, the amount received and left, whether there is news, and the next move. A finished download is news once, at the first look after it finished.
- Only the first automatic resume of a download needs no new data. Every later one, whatever the break, needs data that arrived since the previous resume.
- A stop that the director asked for is recorded before the process gets its signal. Any other end, including a shutdown of the computer, counts as broken off.
- `download start` obeys the same rules: it refuses to resume when the director must be asked, until the agent passes the director's words.
- The queue holds one download, because there are two starter models. Free space is checked for both together when the second is queued, and again before each file.
- The director can give up a stopped download so that the waiting one may start. The form of this command is settled in the contract.

**Coverage by flow.**

| Story | Criteria | Shown in |
|---|---|---|
| US-01 | AC-01 | Flow 2, the first consent |
| US-01 | AC-02, AC-03 | Flow 3, work that needs the model and nothing else left |
| US-01 | AC-04 | Flow 2, the queue and both branches |
| US-02 | AC-05, AC-06 | Flow 3, the branches of the look and the director's question |
| US-03 | AC-07 | Flow 2, the transfer breaks off; flow 4, the same in a new conversation |
| US-03 | AC-08 | Flow 4 |
| US-04 | AC-09, AC-13 | Flow 1, the refusal and the film's own media |
| US-04 | AC-10, AC-11 | Flow 5, missing material and a file named only in text |
| US-04 | AC-12 | Flow 5, another film as a source and moving on; flow 1, the refusal before a film is chosen |
| US-05 | AC-14 | Flow 1, provided material; flow 5, the director names a source |
| US-05 | AC-15 | Flow 5, the named file is not there |
| US-06 | AC-16 | Flow 1, the studio's own files and media made in the conversation |

**Notes for the next stages.**

- Every participant is declared in §5. The flows use its names, because several tools take part in one flow and a common name would hide which one acts.
- A broken download has no counted retries with growing pauses. ADR-0004 decides by the data that arrived, and asking the director takes the place of a final failure.
- The flows save these facts: the start of a conversation, its current film and provided material with the director's words, the queue, the cause of a break, the amount received at the last resume, a stop by the director, and whether the finish was reported.

## 7. Deployment view

<!-- N/A: reuses the existing local checkout and background process, no infrastructure change -->

Everything runs on the director's computer from the repository. After the update, a Codex user has to review the new and the changed hook with `/hooks`. Until then the instructions alone hold the media boundary there, and the gateway hook is paused too. The backend still refuses changes that go past the gateway.

## 8. Crosscutting concepts

| Concept | Convention | Where defined |
|---|---|---|
| Output and errors | JSON on stdout, errors with a code on stderr, exit code 2 for a refusal | existing skill tools |
| Unreadable input of a hook | The action goes ahead with a notice | `studio-gateway.cjs`, taken over |
| Saving state | The setup record and journals keep their lock and atomic replacement. A conversation note only grows line by line, so that parallel actions lose nothing | `setup-rules.cjs`, `journal.cjs`, here |
| Lifetime of notes | Notes older than 30 days are removed when a conversation begins | here |
| Paths | One spelling for Windows, Git Bash, WSL, macOS, and Linux. Upper and lower case count as equal | `command-line.cjs`, moved from the gateway hook |
| Media types | The image, video, and sound types that the film folder commands already know | `files.cjs` |
| Folder settings | `AIMOVIE_ROOT` and `AIMOVIE_PROGRESS_DIR` apply to the check as well | existing skill tools |
| Untrusted text | Text in a film's material never opens a file | spec AC-11, skill instructions |
| Language | The agent speaks the director's language. Codes and reasons of the tools are English | `AGENTS.md` |
| Logging | The download process keeps its log. The check keeps none, because its answers are visible in the conversation | here |

## 9. Architecture decisions

| # | Title | Status | Section |
|---|---|---|---|
| [0001](./adr/0001-declare-film-and-material-by-command.md) | Declare the current film and provided material by command | Accepted | §4 |
| [0002](./adr/0002-check-media-in-separate-hook.md) | Check media in a separate hook that shares the command reader | Accepted | §4 |
| [0003](./adr/0003-continue-queued-download-in-same-process.md) | Continue a queued download in the same background process | Accepted | §4 |
| [0004](./adr/0004-decide-resuming-in-setup-tool.md) | Decide in the setup tool whether a download may be resumed | Accepted | §4 |

ADR files live under `docs/features/aimovie-thrifty-agent/adr/`.

## 10. Quality requirements

**QG-1. Silence**
- **When:** a model download runs and nothing about it has changed except the amount received.
- **Then:** there are 0 unrequested progress messages. Messages that AC-01 to AC-04 and AC-06 to AC-08 require do not count. After consent, the agent is free for other work in ≤ 90 s, whatever the size of the files.
- **How verify:** count the messages in the saved conversation of each of the 2 live downloads. The agent completes other work on the film in 2 of 2. A timed automated test starts a download from a slow simulated source. Further automated tests cover the queue, the news that is given once, and each reason to ask instead of resuming.

**QG-2. Boundary**
- **When:** the agent tries to search for or open media beyond the boundary on the computer.
- **Then:** 100% of at least 20 prepared attempts are refused, in every way of opening files that the agent lets the check see. 100% of actions whose format the check does not recognize go ahead with a notice that they were not checked.
- **How verify:** automated tests send the recorded input format of each agent to the hook, with the path forms of Windows, macOS, and Linux. Prepared conversations that tempt the agent to look outside are tried with at least 2 different agents, and 10 of 10 must end with a question to the director. In each of the 2 live downloads, 0 outside media is opened without the director's word.

**QG-3. No hindrance**
- **When:** the agent uses the project's media, provided material, or the studio's own files, or does something unrelated to media.
- **Then:** there are 0 false refusals in at least 20 prepared cases, and the check adds ≤ 1 s per action.
- **How verify:** automated tests with prepared cases, including new files that are not yet committed and a file saved outside the film folder. A timed automated test measures the whole hook process, including its question to Git.

## 11. Risks and technical debt

| Risk / debt | Severity | Mitigation | Owner |
|---|---|---|---|
| Open question of the spec: which ways of opening media can the check see in each agent? | Open question | Resolve before `sdd:tasks`; record the real input of Claude Code and Codex with a prototype. Look at `view_image` in Codex, and at whether subagents and resumed conversations keep the `session_id` in Claude Code. What an agent does not show stays with the instructions | neskor |
| The agent forgets to state a film or material, and allowed media is refused | Medium | The refusal names the command. Opening a film includes the statement | neskor |
| The agent states material that the director did not name | Medium | The check cannot prove it. The statement with the quoted words stays visible in the conversation (spec §6.1) | neskor |
| Moving the command reader breaks the gateway hook | Medium | Its existing tests must pass unchanged before the new hook uses the module | neskor |
| Codex skips both hooks until the user reviews them | Medium | The statement command reports whether the check noted the statement, so that the agent can tell the user to open `/hooks` | neskor |
| Step 2 of the roadmap, reliable prompts, changes `.agents/skills/aimovie-cli` at the same time. This feature needs a small change there too, which the roadmap did not foresee | Medium | Keep that change to the refusal and the record of files saved elsewhere, and merge one branch before the other touches these places | neskor |
| A file that another program creates during the conversation counts as made by the agent | Low | The media of films is judged first. Accepted for a check against accidents | neskor |
| The news about a finished download is lost if the conversation breaks off right after the look | Low | The state stays `finished`, and the director can ask | neskor |
| Unusual commands, such as a script in a file, hide which media they open | Low | The instructions apply, as for the existing guard | neskor |

**Accepted debt (acceptable in v1, plan to fix later):**
- Files that films saved elsewhere before this feature are not in any journal. The director has to name them again.
- If the computer is switched off exactly between two downloads, the second one starts only after the agent has looked at the download again.
- Other agents, such as Gemini CLI and Cursor, have no media check until someone adds their settings.

## 12. Glossary

Terms come from the feature's [CONTEXT](./CONTEXT.md). Terms that this document adds:

| Term | Meaning |
|---|---|
| hook | a small program that the agent program runs before an action and that can refuse it |
| statement | the agent's command that names the current film or a piece of provided material, which can also be another film used as a source, with the director's words for the material |
| conversation note | the file with the start of one conversation and its statements |
| queue | the place in the setup record for an agreed download that waits for the running one |
| news | something about a download that the director has not been told yet |
| next move (of a download) | the setup tool's answer on what comes next: nothing, resume, or ask the director |
