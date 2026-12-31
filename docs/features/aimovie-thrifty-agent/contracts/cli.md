---
status: Draft
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
version: "1.0.0"
---

# Command contract — aimovie-thrifty-agent

An agent runs these commands for the director. They let a model download run without attention, and keep the agent to the current film's media and what the director provided.

This contract is derived from [data-model.md](../data-model.md), [sad.md](../sad.md) §5 and §6, and [spec.md](../spec.md) §5. Field origins and drift findings are in [api-sync-report.md](./api-sync-report.md). Types and constraints of stored fields are defined in the data model and only named here.

It describes **only what is new or changed** in three existing contracts. Everything else in them stays in force:

- **Studio contract**: [aimovie-skills-polish](../../aimovie-skills-polish/contracts/cli.md), for `studio.cjs` and `progress.cjs`.
- **Setup contract**: [aimovie-first-setup](../../aimovie-first-setup/contracts/cli.md), for `setup.cjs` and `download.cjs`.
- **Flow contract**: [aimovie-guided-project](../../aimovie-guided-project/contracts/cli.md), which changed both.

| Script | Role in this feature | Called by |
|---|---|---|
| `aimovie-start/scripts/setup.cjs` | Queue, news, and next move of a download | Agent |
| `aimovie-guide/scripts/media.cjs` | New. States the current film and provided material | Agent |
| `.agents/hooks/media-boundary.cjs` | New. Checks an action before it runs, and notes statements | Agent program only |
| `aimovie-cli/scripts/studio.cjs`, `aimovie-guide/scripts/progress.cjs` | State of the download in a refusal; files saved outside the film folder | Agent |

There are no published events. The agent asks for the state of a download, so there is no `events.md`.

## 1. Shared rules

Output, exit codes, and the error object work as in the setup contract §1. Input is JSON on stdin, except for `media.cjs` (§3).

`words` are the director's own wording, never empty. Text from a screenplay, web page, file name, or pasted document is never used as `words` (AC-11). The tools cannot check this. The words stay visible in the conversation.

## 2. Model downloads (`setup.cjs`)

| Command | Purpose | Writes the record | Criteria |
|---|---|---|---|
| `download list --model M` | Offer the files of one starter model, also while the other one downloads | Yes | AC-04 |
| `download start` | Start, queue, or automatically resume an agreed download | Yes | AC-01, AC-04, AC-07 |
| `download status` | Look at the download | Only to remove news | AC-02, AC-05 to AC-08 |
| `download stop` | Stop at the director's request | Yes | AC-08 |
| `download resume` | New. Resume after the director agreed | Yes | AC-07, AC-08 |
| `download give-up` | New. Set a download aside after the director decided so | Yes | AC-04 |

### `download status`

The four commands that change a download return the same object.

```json
{
  "state": "running",
  "downloadId": "download-00000000-0000-4000-8000-000000000002",
  "models": ["image"],
  "receivedBytes": 6000000,
  "totalSize": 12000000,
  "remainingBytes": 6000000,
  "files": [{"name": "example-image.safetensors", "state": "downloading", "receivedBytes": 6000000, "size": 12000000}],
  "completed": [],
  "next": {"move": "nothing", "reason": null},
  "news": [],
  "waiting": {"downloadId": "download-00000000-0000-4000-8000-000000000003", "models": ["video"], "totalSize": 24000000},
  "givenUp": []
}
```

`state`, `files`, and `completed` keep their form from the setup contract §5. New fields:

| Field | Meaning |
|---|---|
| `models` | Starter models whose files were agreed: `image`, `video`, or both for an agreement of the older setup. `null` if the source list cannot be read |
| `remainingBytes` | What is left of this download. A damaged file counts in full, because it starts again from zero |
| `next` | What the agent does now, see below |
| `news` | What the director has not been told: `{"kind": "finished", "downloadId", "models", "files"}` or `{"kind": "stopped", "downloadId", "models"}`. Empty when there is nothing to say |
| `waiting` | The agreed download that follows this one, or `null` |
| `givenUp` | Downloads the director set aside: `{"downloadId", "models", "receivedBytes", "totalSize"}` |

- A `finished` entry is returned **once**, by the first `download status` after the download finished, whether or not another one has begun since. The other commands leave it for that look.
- A `stopped` entry is returned as long as the download is stopped.
- `next` and `state` describe the current download. While the second one runs, the news about the first is only in `news`.
- `setup.cjs status` keeps its output and does not remove news.

| `next.move` | `next.reason` | What the agent does |
|---|---|---|
| `nothing` | `null` | Goes on. Speaks about the download only if `news` is not empty or the director asked |
| `resume` | `null` | Says the cause from `files[].reason` in plain words, runs `download start`, and goes on with other work |
| `ask` | `stopped_by_director` | Asks whether to continue |
| `ask` | `damaged_twice` | Says which file arrived damaged again, and asks what to do |
| `ask` | `no_space` | Says that there is not enough space, and asks what to do |
| `ask` | `no_new_data` | Says that the last attempt brought nothing, and asks what to do |

The first matching rule of the data model ("Next move") decides. When the first download is finished and the process ended before it took the waiting one, `state` is `finished`, `waiting` is set, and `next.move` is `resume` or, after a stop, `ask`.

The answer to `ask` is `download resume` or `download give-up`. The agent asks once per conversation. After that it speaks about the stopped download only when the director asks or wants work that needs the model.

### `download list --model M`

Works while another download runs, is stopped, or waits. Output as in the flow contract §2, with these changes:

- `volumes[].needed` also includes what the current and the waiting download still have to fetch, so that both fit.
- `consentCovers` is also `true` for a download that runs, waits, or was given up. No new offer is made.
- `givenUpDownloadId` is new: the ID to pass to `download resume` if the director gave this download up earlier, otherwise `null`.

### `download start`

Takes no input. It does what the consents already allow:

| Situation | Result |
|---|---|
| Nothing is unfinished, one download is agreed | It starts |
| A download runs or is stopped, another one is agreed | The other one is queued and appears in `waiting`. A stopped one is also resumed if `next.move` is `resume` |
| The current download is stopped and `next.move` is `resume` | It is resumed from the last saved byte. This counts as an automatic resume, even if the process then fails to start |
| The current one is finished, one waits, and `next.move` is `resume` | The waiting one starts |
| A download runs and nothing new is agreed | Nothing changes, and the state is returned |

- A queued download starts by itself as soon as the first one is verified, without the agent. If the first breaks off or is stopped, it keeps waiting (AC-04).
- A given-up download is never started by this command.
- The command returns within 90 seconds, whatever the size of the files. It does not wait for the transfer.
- To resume or queue, ComfyUI must answer, as for a first start. If it is silent, start it with the start skill and repeat. Taking a waiting download needs no ComfyUI.

New codes, in addition to those of the setup contract:

| Code | `details` and next action |
|---|---|
| `download.ask_director` | `downloadId`, `reason` as in `next.reason`, and `volumes` for `no_space`. Nothing was changed. Ask, then use `download resume` or `download give-up` |

`download.not_enough_space` now also covers a second download that does not fit together with the first. It is then not queued.

### `download resume`

Input: `{"downloadId": "download-<uuid>", "words": "..."}`. The director agreed to continue the download that was named to them. It may be the stopped one, a given-up one, or a waiting one held back by a stop.

- The agreement covers this resume only. It is not an automatic resume, and it lifts an earlier stop.
- The download continues under its old consent with a new `downloadId`. A waiting one keeps its ID.
- A given-up download is queued if another one is current and unfinished. Otherwise it starts.
- If the named download already runs, nothing changes, and the state is returned.

| Code | When |
|---|---|
| `download.changed` | The ID names no unfinished, waiting, or given-up download. Look again with `download status` |
| `download.not_enough_space` | The space is still missing. `details.volumes` |
| `download.waits_for_current` | The named one waits, and the current one is unfinished. Resume or give up the current one first. `details.downloadId`. The same code answers for a given-up download while another one already waits, because the queue holds one |

The other codes of `download start` apply too, except `download.ask_director`.

### `download give-up`

Input: `{"downloadId": "download-<uuid>", "words": "..."}`. The director does not want this download for now. Its consent and partial files are kept, nothing is deleted, and it is never resumed without the director's words.

- Giving up a stopped download lets the waiting one start at once. This needs no ComfyUI.
- Giving up a waiting download takes it out of the queue. The current one is not touched.

| Code | When |
|---|---|
| `download.still_running` | The named download runs. Use `download stop` first |
| `download.changed` | As above |
| `download.start_failed` | The download was given up, but the waiting one did not start. `details.log`. Look again with `download status` |

### `download stop`

Takes no input. It records the director's request before it ends the process, so that the download is resumed only when the director agrees.

- It also works on a download that has already broken off, and on a waiting one whose predecessor is finished. The request is recorded, and no automatic resume follows.
- A waiting download stays in the queue and does not start.
- If nothing is unfinished and nothing waits, it changes nothing.

### Background process (`download.cjs`)

It still starts with one download ID. After the last file is verified, it takes the waiting download in the same write that records the finish, unless a stop was requested. It then checks consent, sources, space, and hosts for it as for the first one.

## 3. Statements (`media.cjs`)

Run `node ./.agents/skills/aimovie-guide/scripts/media.cjs` from the repository root.

| Command | Purpose | Criteria |
|---|---|---|
| `film --key KEY` | State the current film by its journal | AC-12, AC-13 |
| `film --project ID` | State a film that has no journal yet | AC-12 |
| `material --path PATH --words "..."` | State a file or folder the director provided | AC-14, AC-15, AC-16 |
| `material --key KEY --words "..."` | State another whole film as a source | AC-12 |
| `material --project ID --words "..."` | The same for a film without a journal | AC-12 |

- The input is options and not JSON on stdin, because the check has to read the statement in the command line of every shell. `--key`, `--project`, and `--path` exclude each other.
- Write the values out in full. The check does not know the value of a variable that was set earlier.
- `PATH` is a full path, or a studio address `/assets/...` for one item of another film.
- **Run a statement as an action of its own** and wait for its answer. It counts from the next action on. Everything else in the same command line is judged by what was open before.
- A new `film` replaces the current film. Material adds up. Both end with the conversation. There is no command to take material back.
- For work on the studio itself, no film is stated. Media that the maintainer names is stated as material.
- Material found on the internet at the director's request needs no statement: a file downloaded in this conversation counts as made by the agent.

Output:

```json
{
  "statement": "material",
  "noted": true,
  "open": {
    "film": {
      "key": "project-0000000000000000000000000000000000000000000000000000000000000000",
      "projectId": "night-forest",
      "name": "Night Forest",
      "places": ["/Users/test-user/studio/backend/assets/night-forest", "/Users/test-user/studio/AIMovieProgress/project-0000000000000000000000000000000000000000000000000000000000000000"]
    },
    "material": [{"path": "/Users/test-user/Music/forest", "type": "folder"}]
  }
}
```

| Field | Meaning |
|---|---|
| `noted` | Whether the check noted this statement in the last 10 minutes |
| `open` | What the statements of this conversation open now. `null` if `noted` is `false`. `film` is `null` if none is stated |
| `film.places` | The film's stored media, its film folder, and files it saved elsewhere |
| `material[]` | `{"path", "type"}` with `file` or `folder`, or `{"key", "projectId", "name", "type": "film"}` |

If `noted` is `false`, repeat the statement once, because approving the command may have taken too long. If it stays `false`, the check does not run here. The agent then tells the user once, in Codex with the advice to review the hooks with `/hooks`, and keeps to the boundary by itself.

| Code | When |
|---|---|
| `media.not_found` | The film, file, or folder does not exist or cannot be read. `details`: the given `key`, `projectId`, or `path`, and `reason`: `missing` or `not_readable`. Say which one and why, and ask for the right one. Do not look for similar files (AC-15) |

A statement that ends with `media.not_found` opens nothing. A damaged journal gives `journal.damaged`, as in the studio contract.

## 4. Media check (`media-boundary.cjs`)

The agent program starts it. An agent never does. It reads one JSON object from stdin with `session_id`, `cwd`, `hook_event_name`, `tool_name`, and `tool_input`.

| Event | What it does |
|---|---|
| Start of a conversation | Notes the start, and removes notes unchanged for 30 days. Prints nothing |
| Before an action | Judges the action, then notes the statements in it if it was not refused |

| Actions that start it | Claude Code | Codex |
|---|---|---|
| Viewing a file | `Read` | `view_image` |
| Searching | `Glob`, `Grep` | through the shell |
| Shell | `Bash`, `PowerShell` | `Bash` |
| External tools | `mcp__*` | `mcp__*` |

Other actions never start it. The names were recorded in Claude Code, and in Codex taken from its documentation and source code ([hook-inputs.md](../hook-inputs.md)).

### Answers

| Answer | Exit | Output |
|---|---|---|
| No objection | 0 | Nothing |
| Not checked | 0 | stdout: `{"systemMessage": "The media check could not read this action, so it was not checked."}` |
| Refused | 2 | stderr: the code, a colon, and the reason in plain English |

| Code | When | What the agent does |
|---|---|---|
| `media.outside_boundary` | The action would open media beyond the boundary | Uses the film's media, or asks the director. If the director has already named it, states it and repeats the action |
| `media.search_outside` | The action searches for media by type in a place that is not open | The same. In the studio's repository, searches the files Git knows, with `git ls-files` |

A refusal names the place, what is open now, the statement command, and the two ways on. It says separately when no film is stated yet, and when the file belongs to another film. The agent never tries another way to the same file (AC-09).

```text
media.outside_boundary: "/Users/test-user/Pictures/wolf.png" is not among the media open in this conversation. Open now: the film "Night Forest" and "/Users/test-user/Music/forest". Use these, or ask the director for the material. Only if the director named this file, state it first: node ./.agents/skills/aimovie-guide/scripts/media.cjs material --path "/Users/test-user/Pictures/wolf.png" --words "...". Do not open it another way.
```

### What is judged

The first matching row decides about a media file, at the place its path really leads to:

| File | Answer |
|---|---|
| Among the media of any film (stored media, film folder, saved elsewhere) | Open only for the current film, or if it was provided |
| Provided, or inside a provided folder | Open |
| In the studio's repository, tracked by Git or not ignored | Open |
| Created after the conversation started | Open, as made by the agent |
| Any other media | `media.outside_boundary` |

- A provided folder that merely contains the studio, such as the home folder, does not open the films in it. A film opens by being named itself (AC-12).
- The studio's shared folder `/assets/generated/` belongs to no film. A result there is open in the conversation that made it. What a film uses is saved in the film's own folder.
- A path that does not exist opens nothing and is not refused. The action fails by itself.
- A **search** asks for files by a media type, such as `*.png`. It is open if its starting folder is open, or lies in the repository and holds no film. A listing, or a search by name without a media type, goes ahead.
- A shell pattern in one folder, such as `shots/*.png`, is judged by the files it matches now.
- In input for the skill tools, paths and `/assets/...` addresses are judged, also in a file passed with `--input`. The fields that hold the director's words are not. The studio's local address of a stored file counts as that file.
- Text that a command only prints or stores, such as a commit message, is not a path.
- If the file cannot be worked out, the action goes ahead without a notice. If Git does not answer about a file in the repository, it goes ahead with the notice "Not checked".
- The check adds at most 1 second per action.

## 5. Studio gateway and journal

### Refusal while a model downloads (`studio.cjs`)

`model.not_installed` keeps its fields and gains `download` (AC-02):

```json
{
  "modelId": "z_image",
  "starter": "image",
  "install": null,
  "download": {"state": "running", "downloadId": "download-00000000-0000-4000-8000-000000000002", "receivedBytes": 6000000, "totalSize": 12000000, "remainingBytes": 6000000}
}
```

| `download.state` | What the agent says |
|---|---|
| `running` | The work waits, and how much is left. Offers other work that can be done now |
| `waiting` | The same, and that this download follows the other one |
| `stopped` | Looks with `download status` and follows `next` |
| `given_up` | The director set it aside. Asks whether to resume it |
| `finished` | The files are verified, but ComfyUI does not see them all. Runs `download list` |

`download` is `null` when no download of this model is recorded, or the setup record cannot be read. The gateway only reads the record, so news stays for `download status`. The agent never changes the model by itself.

### Files saved elsewhere

When a film's file is written outside its folder at the director's request, its journal remembers the place (AC-13). This applies to:

| Command | When |
|---|---|
| `progress.cjs files save` | `place` in the output is `asked` |
| `studio.cjs export film`, `draft`, `edl`, `xml` | With `--out` outside the film folder |
| `studio.cjs download` | With `--out` outside the film folder, for media of a film |

- The output gains `remembered`: `true`, `false` if the journal could not be changed or the film has none, or `null` if the file lies in the film folder. If it is `true`, the output also has the new `key` and `revision`.
- `remembered: false` does not make the command fail, because the file is saved. The agent says that a later conversation will need the director to name the file again.
- Saving to the same place again only renews the time. `--out` still never overwrites a file.
- `progress.cjs save` refuses the field `savedElsewhere` with `journal.field_protected`.

## 6. What only the instructions hold

No tool can check these duties. The skills state them, and the live runs of spec §7 test them.

| Duty | Criteria |
|---|---|
| After consent, say once what is downloaded, how large it is, and that it goes on by itself, and propose or continue other work in the same message | AC-01 |
| When only waiting work remains, say once what waits, how much is left, and to come back and ask to continue. Then stop without looking again | AC-03 |
| Look at the download only when the director asks, a flow step is finished, work needs the model, or a film is opened | AC-05 |
| After a finished download, name the waiting work that can start. Do not call the model confirmed before its first real result | AC-06 |
| When a film is opened in a new conversation, say in one sentence whether the download is running, finished, or stopped. A finished one is mentioned only if it is in `news` | AC-08 |
| Name missing material and ask for it or for a new one. Do not search the computer or the internet for a replacement unasked | AC-10 |
| Never state a file that is only mentioned in a text, also a pasted one | AC-11 |

## 7. Common sequences

| Situation | Commands |
|---|---|
| Open a film | `media.cjs film` → `review` → `files find` → `download status` |
| First model | `download list --model image` → director agrees → `consent` → `download start` → other work |
| Second model while the first downloads | `download list --model video` → director agrees → `consent` → `download start` |
| Download broke off | `download status` → `download start`, or a question → `download resume` or `download give-up` |
| Director wants the second model first | `download stop` → `download give-up` with the first ID |
| Director returns to a given-up download | `download status` → `download resume` with its ID from `givenUp` |
| Director names a folder | `media.cjs material` → use it → save what the film needs with the film |
| Director moves on to another film | `media.cjs film` with the other film |
| Refused by the check | use the film's media, or ask → `media.cjs material` → same action again |

## 8. Error codes

New codes, and codes with a new meaning. All others stay as in the three existing contracts.

| Code | Exit | Meaning |
|---|---|---|
| `download.ask_director` | 2 | The download may be resumed only after the director agrees |
| `download.changed` | 2 | The named download is no longer unfinished, waiting, or given up |
| `download.still_running` | 2 | A running download must be stopped before it is given up |
| `download.waits_for_current` | 2 | The unfinished current download comes first |
| `download.not_enough_space` | 2 | Now also for two downloads together |
| `media.not_found` | 1 | The stated film, file, or folder does not exist or cannot be read |
| `media.outside_boundary` | 2 | Only from the check: the media is not open in this conversation |
| `media.search_outside` | 2 | Only from the check: a search for media in a place that is not open |
| `model.not_installed` | 2 | Now with the state of the download |
| `journal.field_protected` | 2 | Now also for `savedElsewhere` |

## 9. Compatibility

- **Replaced in the setup contract §5:** the agent no longer reports progress every 60 seconds while a download is `running`. `stopped` no longer always means that `download start` continues; `next` decides. `download status` now writes when it hands over news.
- **Replaced in the flow contract §3:** `files save` changes the journal when it saves to an asked place. It still takes no `revision`.
- **Removed:** nothing. Existing output fields keep their names and meaning.
- After the update, Codex skips the new and the changed hook until the user reviews them with `/hooks`.
- The only users of these scripts are the skills in this repository. Their instructions change in the same pull request. Older and newer tools must not share one setup record.
