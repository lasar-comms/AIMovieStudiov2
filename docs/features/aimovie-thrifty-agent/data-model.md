---
status: Draft
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
---

# Data model — aimovie-thrifty-agent

There is no database, so this feature has **no SQL migrations**. It adds one kind of file and extends two existing ones. All of them are local and ignored by git:

- **Conversation note** (new): `AIMovieProgress/conversations/<name>.jsonl`, one per conversation. It holds what the agent stated ([ADR-0001](./adr/0001-declare-film-and-material-by-command.md)).
- **Setup record** (extended): `AIMovieProgress/setup.json`, described in [aimovie-first-setup](../aimovie-first-setup/data-model.md). It gains the queue and the facts for resuming ([ADR-0003](./adr/0003-continue-queued-download-in-same-process.md), [ADR-0004](./adr/0004-decide-resuming-in-setup-tool.md)).
- **Journal** (extended): one per film, described in [aimovie-skills-polish](../aimovie-skills-polish/data-model.md) and [aimovie-guided-project](../aimovie-guided-project/data-model.md). It gains the places of files saved outside the film folder.

Entities below are objects inside these files, and types are JSON types. Only new or changed fields are listed for the existing files.

## ER diagram

```mermaid
erDiagram
    CONVERSATION_NOTE ||--|{ NOTE_LINE : "grows by"
    NOTE_LINE }o--o| JOURNAL : "names a film"
    JOURNAL ||--o{ SAVED_ELSEWHERE : remembers
    SETUP_RECORD ||--o{ CONSENT : records
    SETUP_RECORD ||--o| DOWNLOAD : current
    SETUP_RECORD ||--o| WAITING_DOWNLOAD : "comes next"
    SETUP_RECORD ||--o{ GIVEN_UP_DOWNLOAD : "set aside"
    SETUP_RECORD ||--o{ UNREPORTED_DOWNLOAD : "news"
    CONSENT ||--o{ DOWNLOAD : permits
    CONSENT ||--o| WAITING_DOWNLOAD : permits
    CONSENT ||--o| GIVEN_UP_DOWNLOAD : permits
    CONSENT ||--o| UNREPORTED_DOWNLOAD : "used up by"
    DOWNLOAD ||--o{ PARTIAL_FILE : fetches
    WAITING_DOWNLOAD ||--|{ PARTIAL_FILE : "will fetch"
    GIVEN_UP_DOWNLOAD ||--|{ PARTIAL_FILE : keeps

    CONVERSATION_NOTE {
        string name PK
    }
    NOTE_LINE {
        string type
        string at
        string key FK
        string projectId
        string path
        string words
    }
    JOURNAL {
        string key PK
        string projectId
    }
    SAVED_ELSEWHERE {
        string path PK
        string at
    }
    SETUP_RECORD {
        string updatedAt
    }
    CONSENT {
        string id PK
        string kind
        string words
    }
    DOWNLOAD {
        string id PK
        string consentId FK
        object process
        string stopRequestedAt
        number automaticResumes
        object lastResume
    }
    WAITING_DOWNLOAD {
        string id PK
        string consentId FK
        string queuedAt
    }
    GIVEN_UP_DOWNLOAD {
        string id PK
        string consentId FK
        string at
        string words
    }
    UNREPORTED_DOWNLOAD {
        string id PK
        string consentId FK
        string finishedAt
    }
    PARTIAL_FILE {
        string name PK
        string state
        number receivedBytes
        number damages
    }
```

**Conventions**, as in the existing files: camelCase fields; ISO 8601 UTC times ending in `At` or named `at`; lower-case values with underscores; IDs from `randomUUID()`. "Words" are the director's own wording, never empty. A part that does not apply is absent.

## Entities: conversation note

**Aggregate root:** the note owns its lines. A line is only added, never changed or removed.

### `conversation_note`

The file name is the SHA-256 of the agent program's `session_id`, in lower case, plus `.jsonl`. The identifier comes from outside, so it is never used as a path. Each line is one JSON object.

### `note_line`

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `type` | string | required: `start`, `film`, `material` | |
| `at` | string | required | |
| `key` | string | journal key | For a film with a journal. The key never changes, even after the journal is linked to another project |
| `projectId` | string | studio project ID | For a film that has no journal yet |
| `path` | string | `material` only, absolute | File or folder as the director named it. A studio address `/assets/...` is stored as the local file it stands for |
| `words` | string | required for `material` | |

| `type` | Names | Meaning |
|---|---|---|
| `start` | nothing | The conversation began |
| `film` | exactly one of `key`, `projectId` | The current film from now on |
| `material` | exactly one of `path`, `key`, `projectId` | Provided material. `key` or `projectId` means a whole other film as a source; a single item of it is named by `path` |

**Rules.**

- **Start:** the earliest `at` in the note. A resumed conversation can add another `start` line, which therefore changes nothing. If the hook did not run at the beginning, the first check writes the line, and earlier files do not count as made by the agent.
- **Current film:** the last `film` line. It replaces the earlier one.
- **Material:** all `material` lines together. They stay when the film changes and end with the conversation.
- The hook notes a statement before the command runs, so the film or file may not exist. Such a line opens nothing, and the command tells the agent.
- The real place of a `path` is worked out at each check and not stored, because a link can change.
- A line that cannot be read is skipped, and the others stay valid. At worst the agent has to state something again.

## Entities: setup record

**Aggregate root:** the setup record. All parts change together in one file replacement, under the existing lock.

### `setup_record` (extended)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `download` | download | optional, existing | Current download: running, stopped, or the last finished one |
| `waitingDownload` | waiting download | optional, at most one | The queue |
| `givenUpDownloads` | array | optional, unique `consentId` | Downloads the director gave up |
| `unreportedDownloads` | array | optional, unique `id` | Finished downloads the director has not heard about |

`download`, `waitingDownload`, and `givenUpDownloads` never share a consent. An entry in `unreportedDownloads` may name the consent of `download`, as long as no other download has taken its place.

### `download` (extended)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `stopRequestedAt` | string | optional | The director asked to stop. Written **before** the process gets its signal |
| `automaticResumes` | whole number | optional, absent means 0 | Resumes without a question |
| `lastResume` | object `{at, receivedBytes, words}` | optional | Latest resume. `words` only if the director agreed to it |

- A start is a **resume** if it continues the consent of the current or a given-up download. It gets a new `id`, as today, and takes over `automaticResumes` and the partial files. `stopRequestedAt` is not taken over.
- `lastResume.receivedBytes` is the amount at that moment: finished files in full, partial files as received, and `damaged` files as 0, because they start again from zero.
- **New data arrived** if the amount received is now greater than `lastResume.receivedBytes`. If a source restarts a file from the beginning, the amount can be lower although data arrived. The tool then asks the director, which is the safe side.

### `partial_file` (extended)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `damages` | whole number | optional, absent means 0 | How often this file turned out to be damaged. Raised in the write that sets `damaged`, and never lowered. `state` and `reason` cannot show this, because the next attempt clears them |

### `waiting_download`

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | string | required, `download-<uuid>` | Kept when the download begins |
| `consentId` | string | required, a `download` consent | |
| `queuedAt` | string | required | |
| `files` | array of partial file | at least 1, all `waiting` or carried over | Complete list, so that the process can begin without the agent or the engine |
| `automaticResumes`, `lastResume` | — | optional, as in `download` | Kept when a given-up download is queued again, so that the director's words are not lost |

The process checks the list against the consent and the approved sources when it takes the download, as it does for the first one.

### `given_up_download`

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id`, `consentId`, `files` | — | required, as in `download` | The rows stay, because setup may only reuse or replace partial files that it has listed |
| `automaticResumes`, `lastResume` | — | optional, as in `download` | |
| `at`, `words` | string | required | The director's decision |

It is never resumed without the director's words. When it is resumed, it leaves this list.

### `unreported_download`

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id`, `consentId` | string | required | The consent items name the files, and so the model |
| `finishedAt` | string | required | |

The entry is needed because the second download takes the place of the first in `download`, and the news about the first would be lost. `download status` removes the entry in the same write that prepares its answer. No other command and no other reader does this, so the gateway cannot use up the news.

### Changes in one write

| Event | Written together |
|---|---|
| Second download agreed while one runs | `waitingDownload` |
| Last file verified, nothing waits | File facts, consent item used, `unreportedDownloads` entry, `endedAt` |
| Last file verified, one waits, no stop requested | The same, but the waiting download becomes `download` with the same running process, and `waitingDownload` is removed |
| Last file verified, stop requested | As without a waiting download. The waiting one stays where it is |
| Transfer breaks off | State and reason of the file, `damages` if damaged, `endedAt`. The waiting download stays |
| Director stops | `stopRequestedAt` |
| Download is resumed | New `download` with `lastResume`; `automaticResumes` raised if nobody was asked |
| Director gives up a stopped download | It moves to `givenUpDownloads`. A waiting one becomes `download`, and its process is started next |

## Entities: journal

### `saved_elsewhere`

A new optional array `savedElsewhere` in the journal.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `path` | string | required, absolute, unique in the film | Real place of a file that the film saved outside its folder at the director's request |
| `at` | string | required | Last time it was saved there |

- Added by saving a working file, an export, or a download from the studio, after the file was written. Each addition raises `revision` and gets a history entry, as every change does.
- One entry stands for one file, not for its folder.
- An entry whose file is gone opens nothing and is kept. The feature does not delete such files with the film.

## Derived values

Computed on every read and never stored.

| Value | Rule |
|---|---|
| Stored media of a film | The folder `backend/assets/<projectId>/` |
| The film's own media | Stored media, film folder, and files in `savedElsewhere` |
| Media made by the agent | Created after the start of the conversation, and not among the media of any film |
| Broken off | No live process, not finished, and no `stopRequestedAt`. A shutdown leaves exactly this |
| News | `unreportedDownloads` is not empty, or the download is stopped |
| Next move | See below |

**Next move**, first match wins:

| Condition | Next move |
|---|---|
| Process is running or starting | nothing |
| `stopRequestedAt` is set, and the download is unfinished or another one waits | ask |
| Finished or absent, nothing waits | nothing |
| A file has `damages` of 2 or more | ask |
| Reason `no_space`, or the space is missing now | ask |
| `automaticResumes` is 0 | resume |
| New data arrived since `lastResume` | resume |
| Otherwise | ask |

## Write protection

| Data | Who may change it |
|---|---|
| Conversation note | Only `media-boundary.cjs`, by adding a line. No lock: one short line per write in append mode, so parallel actions lose nothing |
| Setup record | `setup.cjs` and `download.cjs`, under the lock `.setup.lock`. The gateway only reads the download state |
| `savedElsewhere` | Only the commands that save a file, under the journal lock. `save` refuses the field |

Notes are readable only by the user (mode 0600), as the setup record is. They hold paths and the director's words, no file contents. When a conversation begins, notes unchanged for 30 days are removed. Only files with a name of the form above are touched.

## Indexes

There are no stored indexes. Every file is small and read as a whole.

| Lookup | Fields | Query it serves |
|---|---|---|
| Note of this conversation | file name from `session_id` | Every media check (flow 1) |
| Statement just noted | same `type`, target, and `words` in recently changed notes | The statement command never receives the `session_id`. It finds the line to report whether the check noted it (flows 1 and 5) |
| Film of a statement | `key`, `projectId` | What is open (flows 1, 4, 5) |
| Consent of a download | `consentId` | Start, queue, and resume (flows 2 and 4) |
| Files saved elsewhere | `savedElsewhere[].path` | The current film's media in a later conversation (AC-13) |

## Compatibility

- **Forward:** all new parts are optional. Records and journals of today are valid and are not rewritten on reading. A download that finished before the update gives no news, because nobody knows whether it was reported.
- **Backward:** today's tools keep the new parts when they save (checked on 2026-12-31 with a temporary folder). Today's `download start` would still drop the facts for resuming, so older and newer tools must not share one record.
- **Conversations folder:** today's journal module does not take it for a film (checked in the same run).
- **Losing a note:** the agent states the film and the material again.

## Test fixtures

Builder functions in `tests/skills` create the files. Names are invented, such as `Night Forest`, sources use `example.test`, and media files are a few bytes.

| Fixture | Used for |
|---|---|
| Notes: only a start, one film, a change of film, material as file, folder, and other film, two starts, a damaged line, older than 30 days | AC-09, AC-12, AC-14 |
| Statement of a film or file that does not exist | AC-15 |
| Two films with stored media, one with a file saved elsewhere | AC-12, AC-13 |
| Record with a running download and a waiting one; the same with a stop requested | AC-04 |
| Broken download: first time, with new data, without, damaged once and twice, no space, stopped, process died | AC-07, AC-08 |
| Finished download, reported and unreported; the first finished while the second runs | AC-06, AC-08 |
| Given-up download with partial files | AC-04, AC-08 |
| Record and journal of the previous version | Compatibility |

## Open points

| Point | Default in this model | Decide in |
|---|---|---|
| How recent a line must be for the statement command to accept it. Approving the command can take the user some time | 10 minutes | `api` |
| Names of the commands and options for the director's answer: resume with words, give up | None stored here | `api` |
| `ask` is repeated at every look, but the director should not hear the same question after every step | The agent asks once per conversation, by instruction | `api` |
| Some file systems do not give a creation time | The time of the last change is used instead | prototype before `sdd:tasks` |
| Whether a resumed conversation or a subagent keeps the `session_id` | If not, the agent states everything again (sad §11) | prototype before `sdd:tasks` |
