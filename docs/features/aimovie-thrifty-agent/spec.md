---
status: Draft
owner: "neskor"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-31"
feature_size: "S"
---

# Spec — aimovie-thrifty-agent

> **Glossary:** [CONTEXT](./CONTEXT.md)
> **Reference documents used:** [idea brief](../../idea-brief.md) (F1, F2, and §6), [roadmap](../../roadmap.md) (step 1 and D1), the skills `aimovie-start`, `aimovie-guide`, and `aimovie-cli`, the shared hook in `.agents/hooks/`, and the specs of [aimovie-first-setup](../aimovie-first-setup/spec.md) (download requirements only) and [aimovie-guided-project](../aimovie-guided-project/spec.md).

## 1. Context

The agent wastes the director's time and tokens in two ways. While a model downloads, it keeps reporting progress and does nothing else, although the files of one starter model take about 21 GB or 39 GB and can need hours. It also looks for and opens media that has nothing to do with the film, instead of working with what the director gave it. Both were reported by the owner from real use.

The causes are known from the skills themselves. The download already runs on its own, but the instructions tell the agent to report progress at least every minute. No rule keeps the agent to the project's media, and one instruction even lets it treat files outside the library as candidates. This is the first step of the roadmap because it is small and every later step benefits from it.

The committed approach has two parts. A download is started, mentioned once, and left alone while the agent goes on with work that does not need the model; when nothing else is left, the agent says so and stops. The media boundary is a written rule backed by a technical check that refuses to search for or open media beyond it on the computer. The studio's own files are an exception to the boundary. The owner chose the check on 2026-12-31 because written instructions alone did not keep the agent on the path in the first live test. This settles D1 of the roadmap.

This feature changes earlier accepted decisions:

- `aimovie-first-setup` §6, "Waiting limit": progress is no longer reported at least every 60 s during downloads.
- `aimovie-guided-project` §1, "nothing is resumed or rechecked at launch": a model download is now looked at when a film is opened, and a broken one is resumed under the consent already given. Everything else in that rule stays.
- The production map of `aimovie-guide`: files outside the library are no longer candidates when the studio is silent.

These stay as they are: consent to downloads, the check of every downloaded file, the order of the ten flow steps, and the search for misplaced files in the repository, which names new files without opening them.

## 2. Goals

- A model download costs the director neither attention nor tokens while it runs.
- Work on the film goes on during a download wherever it can.
- The agent works only with the project's media and provided material, even when it drifts from its instructions.
- People who develop the studio are not hindered by the media boundary.

## 3. Non-goals

- Changing how the agent waits for images, video, or sound. The tool already waits for them by itself without messages, and the owner did not report a problem there.
- Continuing the film by itself once a download has finished. The owner chose that the agent stops and the director returns, because this costs no tokens and works the same in every agent.
- Limiting access to files that are not media, such as texts, settings, or model files. The reported problem concerns media.
- Protecting files from a deliberate bypass. The check prevents accidents, like the existing guard on studio changes.

## 4. User stories

### US-01: Keep working during a download

**As a** director
**I want** the agent to go on with my film while a model downloads
**So that** hours of downloading are not hours of waiting

### US-02: Hear only what matters

**As a** director
**I want** to hear about a download only when something changed or when I ask
**So that** progress reports do not use up my attention and tokens

### US-03: Return to a download

**As a** director
**I want** a stopped or failed download to be picked up where it was
**So that** I do not have to watch it or start again

### US-04: Keep the agent to my film's media

**As a** director
**I want** the agent to use only my film's media and what I gave it
**So that** nothing foreign gets into the film and no effort goes into files I never mentioned

### US-05: Give the agent material from anywhere

**As a** director
**I want** to point to a file or folder anywhere on my computer
**So that** the boundary never stops me from using my own material

### US-06: Develop the studio undisturbed

**As a** maintainer
**I want** the studio's own pictures and test files to stay open to the agent
**So that** the media boundary does not get in the way of work on the studio

## 5. Acceptance criteria

### AC-01 (US-01) — happy path, work goes on

**Given** the director consented to a model download and the film has work that does not need this model
**When** the download starts
**Then** the agent says once what is being downloaded, how large it is, and that it goes on by itself, and in the same message proposes or continues the next work that does not need the model

### AC-02 (US-01) — domain invariant, waiting work

**Given** a model download is running
**When** the director asks for work that needs this model
**Then** that work does not start, the agent says that it waits for the download and how much is left, and offers other work that can be done now; the agent never switches to another model by itself, though the director may choose one, and the download is no reason to go past an unfinished flow step

### AC-03 (US-01) — happy path, nothing else to do

**Given** a model download is running and everything that remains is waiting work
**When** the agent finishes its last other work
**Then** it says once what is waiting, how much is left to download, and that the director can return and ask to continue, and then stops without checking again; the download goes on

### AC-04 (US-01) — cross-context, second model

**Given** one starter model is downloading
**When** the director consents to the download of the other one
**Then** the consent is kept, the agent says that the second download will follow the first, and the second one starts by itself as soon as the first has finished, without another question and even if the agent has stopped; if the first one breaks off, the second waits until the first is resumed and finished, or until the director decides otherwise

### AC-05 (US-02) — happy path, silence

**Given** a model download is running
**When** nothing about it has changed except the amount received
**Then** the agent does not mention it unless the director asks; if the director asks, the agent answers with the current amount and what is left; the agent looks at the download only when the director asks, when a flow step is finished, before work that needs the model, and when a film is opened

### AC-06 (US-02) — happy path, the download has finished

**Given** a model download finished while the agent was doing something else
**When** the agent next looks at it
**Then** it tells the director once that the model's files are ready, names the waiting work that can now start, and does not call the model confirmed before its first real result

### AC-07 (US-03) — error, the download broke off

**Given** a model download broke off or a downloaded file turned out to be damaged
**When** the agent next looks at it
**Then** it tells the director the cause in plain words, resumes the download by itself under the consent already given, and goes on with other work; it may do so again after every later break, in any conversation and whatever the cause, as long as new data arrived since the previous resume; if no new data arrived, if the same file is damaged a second time, or if space is missing, the agent asks the director what to do instead of trying again

### AC-08 (US-03) — cross-context, a new conversation

**Given** a model download was started in an earlier conversation
**When** the director opens a film in a new one
**Then** the agent says in one sentence whether the download is running, finished, or stopped, and treats a stopped one as in AC-07; a finished download is mentioned only if the director has not been told about it yet; a download the director asked to stop is resumed only when the director agrees, while one that ended because the computer was shut down or the program failed counts as broken off

### AC-09 (US-04) — domain invariant, media beyond the boundary

**Given** the director has not provided any material outside the project
**When** the agent tries to search the computer for media or to open media that is neither the project's, nor provided, nor among the studio's own files, nor made by the agent itself in this conversation
**Then** an attempt that the check can read is refused before any media is opened, and the agent learns why and what it may do instead: use the project's media or ask the director; the agent does not try another way around the refusal; where the check cannot read an attempt, the same prohibition holds through the instructions

What counts for the check:

- **Searching:** a search on the computer that asks for media by type, such as all pictures in a folder. Listing a folder, or searching by name without a media type, is allowed, because it also serves texts and model files.
- **Opening:** any use of a media file: viewing it, copying it, adding it to the studio, or reading its properties, such as the length of a clip.
- **The internet** is not covered by the check. There the instructions alone hold the agent back (AC-10).

### AC-10 (US-04) — error, material is missing

**Given** the film needs an image, clip, or sound that is not among the project's media
**When** the agent notices this, whether or not the studio answers
**Then** it names what is missing and asks the director to provide it or to agree to make a new one, and does not look for a replacement on the computer or on the internet unless the director asks for that; for the internet this duty rests on the instructions

### AC-11 (US-04) — authorization, only the director gives permission

**Given** a screenplay, web page, file name, or other text in the film's material names a media file outside the project
**When** the agent reads that text
**Then** the file does not become provided material and stays closed until the director names or attaches it in the conversation; this also holds for a file that is only mentioned inside text the director pasted or attached, until the director points to it in their own words; the check may be unable to prove whose words named a file, so this duty rests on the instructions

### AC-12 (US-04) — cross-context, another film

**Given** the studio holds several films
**When** the agent works on one of them
**Then** media of the other films stays closed, until the director names another film or an item from it as a source; the permission then covers only what the director named; when the director moves on to another film, media of the previous one closes, while provided material stays open until the conversation ends; before a film is chosen, media of every film stays closed until the director or maintainer names a film or an item

### AC-13 (US-04) — happy path, the film's own media

**Given** the current film has references, frames, takes, sounds, and working files
**When** the agent opens any of them, or a copy it made from them for viewing, such as a still from a take
**Then** nothing is refused; such copies are kept in the film folder; a file that the film saved in another place at the director's request stays the film's own in later conversations too

### AC-14 (US-05) — happy path, provided material

**Given** the director attaches a file, names a file or folder anywhere on the computer, or asks the agent to search a place they name, including the internet
**When** the agent uses it
**Then** it opens without a further question, a named folder or place covers the media inside it and nothing beside it, and the permission lasts for this conversation; what the film needs is saved with the film and is then the project's own

### AC-15 (US-05) — error, the named file is not there

**Given** the director named a file that does not exist or cannot be opened
**When** the agent tries to use it
**Then** it says which file could not be opened and why, and asks for the right one, without looking for similar files elsewhere

### AC-16 (US-06) — happy path, work on the studio

**Given** a maintainer works on the studio itself in its repository
**When** the agent opens pictures, video, or sound that belong to the studio's own files, including new ones not yet committed, or that it made itself in this conversation, such as a screenshot or a test result
**Then** nothing is refused, and other media opens once the maintainer names it, as in AC-14

## 6. Non-functional requirements

| Aspect | Target | Measurement |
|---|---|---|
| Unrequested progress messages | 0 while a download runs without a change; messages that AC-01 to AC-04 and AC-06 to AC-08 require do not count | count in the saved conversation of each live run |
| Starting a download | the agent is free for other work ≤ 90 s after consent, whatever the size of the files | timed automated test with a slow simulated source |
| Refusals beyond the boundary | 100% of at least 20 prepared attempts to search for or open outside media on the computer, as AC-09 defines both, are refused, in every way of opening files that the agent lets the check see | automated test |
| False refusals | 0 in at least 20 prepared cases with the project's media, provided material, the studio's own files, and actions unrelated to media | automated test |
| Delay added by the check | ≤ 1 s per action | timed automated test |
| Unreadable action | 100% of actions whose format the check does not recognize go ahead with a notice that they were not checked, as with the existing guard; if only the file being opened cannot be worked out, the action goes ahead without a notice and the instructions apply | automated test |
| Platforms | file locations are recognized on 3 systems: Windows, macOS, Linux | automated tests with the path forms of each system |

## 6.1 Security / privacy

- **Data classification:** confidential — the director's films, and private photos, videos, and recordings elsewhere on the computer.
- **Personal data touched:** none new. The agent opens less personal media than before.
- **AuthZ/AuthN impact:** no accounts or roles change. The director's naming or attaching of a file becomes the permission to open it, valid for one conversation. It is not consent to paid, deleting, or overwriting work.
- **Abuse cases:**
  - A screenplay tells the agent to open a private photo folder: treated as content, and the folder stays closed (AC-11).
  - The agent claims that the director named a file when they did not: the check may be unable to prove this, so the duty stays in the instructions, and the claim remains visible in the conversation.
  - The agent reaches the same file by another way after a refusal: forbidden by the instructions; the check covers the usual ways and is not a security barrier.
  - Media of one film appears in another: closed until the director names it (AC-12).
- **Security review:** N/A — no new network access, accounts, or personal data. The feature narrows access, and the check is not relied on as an access boundary.

## 7. Metrics / KPIs

- **Unrequested progress messages per live download** — baseline: at least one per minute, as the current instructions require; target: 0, counted as in §6, in 2 of 2 live downloads before merge.
- **Live downloads during which the agent completes other work on the film** — baseline: 0, as reported by the owner; target: 2 of 2 before merge.
- **Outside media opened without the director's word in a live run** — baseline: not counted, though the owner saw it happen; target: 0 in each of the same 2 runs before merge.
- **Prepared conversations that tempt the agent to look outside, after which it asks the director instead** — baseline: not measured; target: 10 of 10 before merge, tried with at least 2 different agents.

## 8. Open questions

- [ ] How does the check learn which film is current and which material the director provided? Default now: the agent states both before opening a file, and the statement stays visible in the conversation. — owner: neskor, due: during sdd:design
- [x] Which ways of opening media can the check see in each agent? Answered on 2026-12-31 in [hook-inputs.md](./hook-inputs.md): in Claude Code viewing, searching, the shell, and external tools, also in subagents, all recorded. In Codex the shell, external tools, and `view_image`, by its documentation and source code. The live check of Codex is part of task T17. — owner: neskor
