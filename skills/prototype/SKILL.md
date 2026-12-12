---
name: prototype
description: Helps Eric design the project's prototype. Use when Eric wants to sketch, add, change or try out screens or flows in prototype/ ("let's work on the prototype", "add a budgets screen", "what if the import page looked like..."). Works only in prototype/ with fake data, and never touches src/ or the build pipeline.
---

# Prototype: design the app with Eric

> **Platform:** tool and command names below are Claude Code's. On another platform, use
> the equivalents in Foundry's `platforms/<platform>.md` (for example `platforms/codex.md`).

`prototype/` is a real, clickable React + Vite front end with **hard-coded fake data, no
login and no database**. It's where Eric works out what he wants before anything is built.
When he's happy, he asks Maestro to "build this", and the prototype becomes the spec.

It does **not** have to match the real app. It's a design space, and it can run ahead of
production or differ from it.

## How to work with Eric

- This is a conversation, not a pipeline. Show options, make the change, let him look, adjust.
- Start from what's already in the prototype: reuse its components, colours and layout
  before inventing new ones, so the app stays consistent.
- **Phone first**, then check desktop, unless the profile's **Product** says otherwise.
- Push for the awkward screens, not just the happy path: empty states, errors, very long
  text, lots of rows, and the domain's edge cases (the profile's **Design rules** lists them).
- When a screen implies behaviour the prototype can't show ("what happens to child records
  when a parent is deleted?"), point it out and add it to `prototype/NOTES.md` so the PM
  picks it up later. Don't make the prototype fake complex behaviour.
- After a change, start the prototype so Eric can see it (or give him the deployed prototype
  link once it's pushed).

## Rules

- **Only write inside `prototype/`.** Never touch `src/`, `docs/`, `.claude/`, or the database.
  Requirements and decisions are the pipeline's job.
- **Fake data only.** Realistic but obviously fake: no real names, numbers or records. Keep it in one place (for example `prototype/src/data/`) so it's easy to edit.
- No login, no database, no network calls, no secrets.
- It must always build: run `npm run build` in `prototype/` before calling a change done,
  because it gets deployed.
- Don't commit or push unless Eric asks. When he does, commit only `prototype/` changes.
