---
status: Living
updated_at: "2026-12-31"
---

# Domain Context — aimovie-thrifty-agent

## Glossary

- agent — the chat assistant that follows the skills and acts on the director's behalf. NOT the studio: the agent operates it.
- consent — the director's explicit agreement to a named download or a named paid, deleting, or overwriting action. NOT a request for work that needs a model, which by itself permits no download.
- current film — the one film that the conversation is working on. NOT every film in the studio: the others are outside until the director names them.
- director — the person making the film, who does not write code or use a terminal. NOT a studio developer.
- maintainer — the person who develops the studio and looks after its repository. NOT a director, although one person can be both.
- media — images, video, and sound. NOT screenplays, notes, or model files.
- media boundary — the limit that separates the project's media and provided material from all other media, with the studio's own versioned files as an exception. NOT a security barrier: it prevents accidents and does not stop a deliberate bypass.
- model download — the transfer of the agreed files of one starter model, which runs on its own once started. NOT the consent that comes before it, and NOT a generation.
- project's media — the media of the current film: what the studio stores for it, and what lies in its film folder. NOT media of another film.
- provided material — media the director attached or named in the conversation, or that lies in a folder or place the director named for this purpose. NOT a file the agent came across itself, and NOT one that is only mentioned inside a screenplay, web page, or file name.
- starter model — one of the two local models with verified sources that the agent can download after consent. NOT every model the studio supports.
- waiting work — work that cannot start until a model download has finished. NOT work held back because an earlier flow step is missing.

## Invariants

- A model download can never hold up work that does not need its model.
- The agent can never search for or open media beyond the media boundary by its own decision.
- Permission to look beyond the project's media can never come from anyone but the director.
