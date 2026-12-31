---
slug: none
date: 2026-12-31
triage: no-spec
acs: []
commit: 1341f22
recurrence_of: none
---

# Fix: a clicked project gives no sign that it is opening

## Symptom

Clicking a project on the projects page, expected an immediate sign that it is opening, got an unchanged page for a while and then the project. Reported by the owner. It affects every user, and most of all the first open after `npm run dev` starts: about 3.5 s in a cold run on the owner's machine.

## Root cause

The card in `frontend/src/app/projects/page.tsx` was a plain `Link` with no pending state, and `/project/[id]` has no `loading.tsx`. Next.js keeps the old page on screen until the new one has arrived. In development that includes compiling the page; in production it includes a server response and about 360 kB of page code. The "Loading workspace…" message belongs to the new page, so it cannot appear earlier. Nothing caught this because the frontend had no tests.

## The pinning test

`frontend/e2e/open-project.spec.ts`, "a clicked project shows that it is opening until its page arrives" (e2e, run with `npm run test:e2e` in `frontend`). It holds back the page of the project and checks the card. Before the fix:

```
> 29 |   await expect(fox.getByRole("status")).toHaveText("Opening…");
Expected: "Opening…"
Error: element(s) not found
```

A second test checks that opening a project in a new tab does not mark the card on this page. It fails when the modifier-key check is removed.

## Spec patch

No spec to patch: the existing specs cover the AI agent's skills, and none describes the projects page. Survey recommended.

## Follow-ups

- Creating a project closes the form and then opens the project with the same silent wait.
- "/project/default" on the landing page has the same silent wait.
- The frontend has no ESLint config, so `npm run lint` checks nothing until one is added.
- The new e2e tests do not run in CI yet.
