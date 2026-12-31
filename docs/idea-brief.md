---
status: Draft
owner: "neskor"
updated_at: "2026-12-31"
depth: "medium"
---

# Idea brief — aimovie-series

## 1. Raw idea

> https://github.com/genkovich/sdd
>   Чи можемо ми перейняти якісь рішення звідси. Тобто я працюю з проектами цим плагіноп для
>   порограмування і він працює прекрасно. Чи можна адаптувати і покращити нашу стодію (скіли
>   і пайплай) що досвід був аналогічний але під задачі адаптований цієї студії.
>   Також зараз не реалізовано функціоналу багатосеріїності - один проект це один
>   відеопродукт. Але може бути потреба коли ми ст ворюватимемо багатосерійний проект. І
>   налаштована стилістика та референси та всі матеріали мають використовуватися із серії в
>   серію

Added by the owner the same day:

> У рамках цієї фічі ще мають бути фікси існуючих скілів

> Перше - економія токенів. Зараз коли юзер просить агента завантажити певно мобель - агент це робить, але з певним інтервалом онорвлює статус і зупиняє роботу. Я думаю що варто просто поставити завантаження на фон і далі поки йде завантаження робити якісь інші кроки які не блокуються відсутністю моделі. Також, потрібно обмежити агента контекстом проектую Він не повинен шукати та переглядати медіа файли за межами проекту. Працює лише із тими зщо надав  юзер

> Потрпібно щоб при валідації на якомусь із етапів була перевірка на якість. Наприклад був кейс коли дрон стояв на траві, але не провалювався у неї. Тобто з точки щору фізики не реально. АБо стоюяв не реалістично (навіть при тому що ми робили мультфільм). Тобто це всі кидаєтсья у око і фізику потрібно перевіряти

> Також правка - всі промпти які переда.тсья у локальні моделі мають бути англійською. Комунікація з юзером його мовою. Все інше - інгліш

> Також потрібно додати окремий скіл який перевірятиме консистентність (до найменших деталей) або етап із субагентом

## 2. Problem

- One project is one video product. A project made of several episodes has nowhere to keep a shared look, references, and materials (owner-reported; source-verified, see §6).
- Working in the studio does not feel like working with SDD. What the owner misses most is finished stages (a summary, what to review, and what to run next, in a clean conversation) and a readable document from each stage (owner-reported, 2026-12-31).
- During a model download the agent keeps reporting its status and does no other work, which wastes tokens and time (owner-reported; the cause is source-verified, see §6).
- The agent looks for and opens media files that do not belong to the project (owner-reported; the skills do not forbid it, see §6).
- Generated images can look physically wrong, and nobody catches it: a drone stood on grass without sinking into it, which was obvious even in a cartoon (owner-reported).
- Desired outcome: the look, references, and materials set up once are used from episode to episode, and each stage of a film ends with a document the director can open and a clear handoff (owner-reported; the exact form is not established).

## 3. Users

- The director: the person making the film, who does not write code or use a terminal (existing definition in `docs/features/aimovie-guided-project/CONTEXT.md`).

## 4. Why now

No deadline or first series established. The owner expects that series may be needed and wants the studio ready for any of them (owner-reported, 2026-12-31).

## 5. Out of scope

- Tailoring the feature to one particular series. The studio is a universal tool and must suit any series (owner decision, 2026-12-31).

## 6. Risks

- Weakest assumption: an episode can take shared materials from its series without breaking the studio's current rule that everything belongs to one project. Class: assumption, to be checked during design.
- With fewer questions, the agent may assume something important without asking. Mitigation: assumptions are listed separately in the film brief, and work does not go on until the director approves it.
- Subagent reviews cost tokens, while F1 asks to save them. Whether four review points pay off is an assumption, to be checked on a real film.
- The studio's stored data and window change. Existing films must keep working without conversion by hand; how is not established.
- T22 is reported as passed, but the repository still marks it `blocked` and has no `live-run.md`. Class: owner-reported.

| Claim | Class | Source | Finding / limit |
|---|---|---|---|
| The studio has no series or episodes | source-verified | `backend/api/routes_projects.py`, `backend/core/schemas/project.py` (9e17777) | A project has a name, a description, and its own scenes, shots, and assets. Nothing links two projects |
| Characters, places, and references belong to one project | source-verified | `backend/api/routes_assets.py`, `_load_assets` (9e17777) | Each project has its own `assets.json` |
| An image can be copied into another project, but the copy has no link to the original | source-verified | `backend/api/routes_assets.py`, `save_generated_image` (9e17777) | It reads any `/assets/...` path and saves a new asset. Read in code, not run |
| The studio does not apply a shared look | source-verified | `backend/core/schemas/style_bible.py` (9e17777) | `StyleBible` is defined, but no route, screen, or skill script uses it |
| The approved look is one text in the film's journal | source-verified | `.agents/skills/aimovie-guide/scripts/journal.cjs:532-536` (9e17777) | `flow.idea.description`, for that film only |
| The live Windows run (T22) is done and everything works | owner-reported | Interview, 2026-12-31 | Not recorded in the repository: `tasks/22-live-run.md` still says `blocked` |
| The download already runs in the background; the instructions cause the waiting | source-verified | `aimovie-start/scripts/setup.cjs:466-480`, `aimovie-start/references/setup.md`, "Downloading and checking files" (9e17777) | A detached process does the download, but the text says to "report progress at least every minute" |
| No rule keeps the agent to the project's media | source-verified | the five `SKILL.md` files; `aimovie-guide/references/production.md`, "Project state" (9e17777) | That reference even allows files outside the library as "candidates" when the studio is silent |
| A quality checklist exists, but no skill points to it | source-verified | `aimovie-director/craft/assets/qc-checklist.md` (G3 covers weight, contact, and gravity); `aimovie-director/SKILL.md` (9e17777) | The review after generation compares a frame with the shot's job, the fixed list, and its neighbours, not with physics |
| The approved look does not reach generation by itself | source-verified | `flow.idea` in `aimovie-guide/scripts/` (9e17777) | The scripts save it and check that it exists. Putting it into prompts is left to the agent |
| A prompt can contain text in another language even when the agent writes it in English | source-verified | `backend/api/routes_shots.py:370-382`; `aimovie-director/references/studio.md`, "Words the studio adds" and "Frame prompt" (9e17777) | The skill already asks for English frame prompts, but the studio adds the scene's own description to them |
| SDD can be adapted | source-verified | `LICENSE` in `genkovich/sdd`, inspected 2026-12-31 | MIT: copied parts must keep the copyright notice. Version read in detail: 2.4.1; the latest is 2.5.6 |

## 7. Recommendation

A series sits above its episodes and keeps one shared set of decisions and materials that every episode reads, as SDD keeps one architecture map and one design system that every feature reads.

Owner decisions (2026-12-31):

- Each episode is its own studio project and goes through the same ten steps. Single films work as they do now.
- The series holds the shared look, characters, places, and voices.
- When a shared material changes, finished episodes stay as they are. Unfinished ones show that a newer version exists and the director decides in each. New episodes take the latest version. An episode may differ on purpose.
- The series and its shared library are built into the studio itself, both storage and window, and the skills use them. This replaces the constraint of `aimovie-guided-project` not to change the studio.
- Every step ends with a summary. At the large boundaries (shared series materials, approved plan, finished scene, export) the agent also offers a clean conversation with a ready line to continue. Continuing in the same conversation stays possible. This narrows the earlier rule of always continuing in the same conversation.
- Each stage leaves a readable document made from the journal. Documents are for reading only; changes are requested in the conversation.
- The film brief (step 4) uses an adaptive interview:
  - It opens with one open request to describe the film. A sentence, a finished screenplay, or reference files are all enough to start.
  - The agent drafts the brief at once and separates what the director said from what it assumed.
  - It asks only when a wrong guess would change the whole film (story, look, length, frame format), one question at a time with its own advice: usually up to 3, at most 5. Creating a series allows up to 10, because a mistake there reaches every episode.
  - The director changes the depth at any moment ("decide yourself", "ask me more"). There is no opening question about a mode.
  - A new episode takes the look and characters from its series, and the agent asks only about what is new.
  - Depth never changes the order of the ten steps, the director's approvals, or consent to paid, deleting, and overwriting work.
- A subagent with a fresh view reviews the work at four points, not after every step: the shared series materials; the screenplay and plan before approval; a scene's storyboard before generation; a finished episode before export, compared with its series.
  - It only reads, receives only the documents it needs, and returns at most five findings: what is wrong, where, and what it threatens.
  - The agent corrects obvious mistakes in the draft and says so. Creative questions go to the director.
  - One review per point. A repeat covers only what changed, after large changes. The director can skip a review.
  - The film brief and small edits get no subagent. Who checks single frames and takes is open, see F3.
  - Where the agent has no subagents, it goes through the same checks itself and says that the review was not independent.
- Fixes to the existing skills belong to this work. The list is open; the owner is naming them:
  - F1. A model download runs in the background without regular status reports. Meanwhile the agent continues with work that does not need that model.
  - F2. The agent neither searches for nor opens media outside the project. It works only with the project's media and what the director provided.
  - F3. Generated images and takes are checked for quality before the director sees them, including physics: weight, contact with the ground, and scale. This holds for animation too.
  - F4. Everything sent to local models as a prompt is in English. The agent talks to the director in the director's language. Everything else is in English.
  - F5. Images are checked for consistency down to the smallest details: frames and takes are compared with each other and with the references (faces, hair, clothes, props, place, light, colors, and the position of objects). F3 looks at one image alone; this compares several. It is a separate skill or a stage with a subagent; which one is open.
- The approved look is applied to generation automatically, first in every film and then in series.

Split and order accepted by the owner on 2026-12-31. `docs/roadmap.md` holds the steps, which refine these parts: (1) fixes to the existing skills; (2) the adaptive film brief, stage documents and handoffs, and reviews, for every film; (3) series and the shared library in the studio; (4) leading a series through the skills, with its own reviews.

Main tradeoff: a larger first delivery and a change to stored data, in exchange for series that are visible and manageable without the agent.

Rejected: all episodes in one project, because scenes, editing, export, and the journal are built for one video; copying from the previous episode, because the copies drift apart; skills alone, because the owner wants series in the studio at once; editable documents, because the owner chose read-only ones.

The stress test was done inline by the interviewer. There was no independent critique.

Outcome: ready-for-roadmap

Next action: specify the first step of `docs/roadmap.md`.

## 8. Open questions

- Which other fixes do the existing skills need? F1 to F5 are recorded. Consequence: later problems become new steps | nonblocking | add them to `docs/roadmap.md` | neskor
- Who checks single frames and takes, the main agent or a subagent? Consequence: tokens against independence, and an agent sees only still frames of a video | nonblocking for the roadmap | try both on real images, including the drone | neskor
- Which language do stage documents and spoken lines use? Consequence: F4 says everything but conversation is English, while the director reads the documents and a film's dialogue has its own language | nonblocking for the roadmap | proposed: documents in the director's language, dialogue in the film's language; ask the owner | neskor
- Is F2 held by instructions alone or also by a technical check? | resolved 2026-12-31: by both, see the [specification](./features/aimovie-thrifty-agent/spec.md) | neskor
- Is the consistency check (F5) a separate skill or a stage with a subagent? Consequence: when it runs and how many tokens it costs | nonblocking for the roadmap | settle in the specification of its step | neskor
- Is the proposed split accepted? | resolved 2026-12-31: yes, with a quality check and automatic look added | neskor
- Do music, intro, and the film's models belong to the shared materials? Consequence: what an episode takes from its series; today models are chosen per film | nonblocking for the roadmap | settle in the specification | neskor
- How does an existing film become an episode? Consequence: whether finished work can start a series | nonblocking for the roadmap | settle in the specification | neskor
- Will the T22 result be recorded? Consequence: the repository contradicts the owner's report | nonblocking | add `live-run.md` and update the task's status | neskor
