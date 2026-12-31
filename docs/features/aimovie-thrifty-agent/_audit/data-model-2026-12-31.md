# Data model audit — aimovie-thrifty-agent

Date: 2026-12-31. Mode: brownfield, size S, route quick.

## Migrations

None, staged or live. The store is local JSON files, and the repository has no SQL files or migration tool, so there is no promote-time number to assign. The changes are made in the skill tools during `implement`. All new parts are optional, so no change needs separate phases. There are no seeds.

## Convention sources

`docs/architecture-map.md` does not exist. Conventions come from `sad.md` §4, §5, §6 and §8, ADR-0001 to 0004, the data models of the three earlier features, and the current `setup-rules.cjs`, `setup.cjs`, `download.cjs`, `journal.cjs`, and `files.cjs`.

## Drift: current code against the model

The new parts are missing from the code, as expected before `implement`. These existing behaviours also differ from the model.

| Finding | Evidence | Needed in `implement` |
|---|---|---|
| `download start` builds a new `download` with only five fields | Read in `setup.cjs`, `downloadStart` | Take over the facts for resuming |
| `download start` returns the running download and says nothing about a second agreed one | Read in the same function | Put the second one in the queue |
| `chooseDownload` takes the first consent that fits, image before video | Read in `setup.cjs` | Continue the current download first, and skip given-up ones without the director's words |
| Starting a download with another consent drops the rows of the partial files of the first, and nothing may then reuse them | Read in `downloadStart` and `partialFor` | Look in `givenUpDownloads` too |
| The process accepts one download ID for its whole life | Read in `download.cjs`, `runDownload` | Continue with the ID of the waiting download |
| `download stop` leaves no trace of the director's request if the process dies first | Read in `downloadStop` | Write `stopRequestedAt` before the signal |
| `download status` only reads | Read in `downloadStatus` | Remove the news in a write under the lock |

Checked by running today's tools in a temporary folder: the setup record and a journal keep the new parts when saved, `save` refuses `savedElsewhere`, a `conversations` folder is not listed as a film, and git ignores it.

## Decisions made in this stage

These go beyond the text of `sad.md` and should be confirmed in review.

1. A finished download that was not reported yet has its own list. Otherwise the second download would overwrite the news about the first.
2. A given-up download keeps its consent and partial files. The director can return to it later without a new download from zero. It can be given up also when nothing waits, so that the agent stops asking about it.
3. A stop that arrives just as the first download finishes also holds back the waiting one. The agent asks.
4. Damages are counted for each file and never reset, so a third damaged copy also leads to a question.
5. After an automatic resume, the amount received is compared with the amount at the latest resume, whoever agreed to it.
6. The name of a note is a checksum of the `session_id`, because that text comes from outside.
7. A film without a journal can be stated by its studio project ID.
8. The note records what the agent stated before the command has run. If the user then declines the command, the statement stays noted. It remains visible in the conversation.

## Open points

No `TBD` marks. The model lists five open points with defaults.

## Self-check

| Check | Result |
|---|---|
| Naming matches the repository | Pass: camelCase fields and lower-case values |
| Reversible migrations | Not applicable: no migrations. Today's tools keep the new parts |
| Index on every foreign key | Not applicable: no database. References are checked on every write of the setup record |
| Convention adherence | Pass, with one difference that `sad.md` §8 decides: a note grows line by line and is not replaced as a whole |
| ER diagram | Pass: rendered with mermaid-cli |
