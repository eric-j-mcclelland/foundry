# Platform: OpenAI Codex

Status: **not yet used for a real run.** The shared parts (roles, skills, profile, app
rules) work in Codex as they are. The rows marked *to confirm* were written without access
to OpenAI's docs (blocked from the session that wrote this, 2026-12-12) and must be checked
against https://developers.openai.com/codex the first time Eric runs Foundry on Codex. Fix
this file then, and drop the marks.

## What already works

- **App rules:** Codex reads `AGENTS.md` natively.
- **Skills:** Codex uses the same `SKILL.md` folder format (skills launched in Codex around
  December 2025). Foundry's `skills/` can be used as they are.
- **Profile:** `docs/foundry.md` is plain markdown.
- **Roles:** `roles/*.md` are plain instructions with no Claude-specific header.

## Mapping

| Action | Codex |
|---|---|
| App rules file | `AGENTS.md` |
| Load Foundry in an app | Codex plugins bundle skills. *To confirm:* manifest path, how an app repo declares a plugin from a GitHub repo, and whether it can pin a tag |
| Run a role | Codex subagents. Reported to live in `.codex/agents/` as TOML files, and **not** bundled in plugins. *To confirm:* exact fields. Then add a generator for them to `tools/build.mjs` (from `roles/`), and decide how they reach each app |
| Model per role | Set in each subagent file. *To choose:* the OpenAI models for "strong reviewer" (architect, security) and "everyday" (the rest) |
| Start a worker (cloud) | Codex cloud tasks. *To confirm:* whether one task can start another; if not, the Maestro tells Eric which tasks to start (one line each) |
| Message a worker / the Maestro | *To confirm.* Fallback: workers report through the epic branch's run log and PR, which the Maestro reads |
| Check on workers | *To confirm.* Fallback: the board (`skills/board`) shows every run's stage from git |
| Watch a PR | Codex GitHub integration (`@codex review`, automations on "pull request opened"). Fallback: read check status with `gh api` when woken |
| Open / update / merge a PR | `gh api` (works the same on any platform) |
| Show the board | Send the HTML file |
| Resume after a usage limit | Eric says "carry on" |
| Browser QA | *To confirm.* Use any headless Chromium/Playwright available in the Codex sandbox; if none, QA records that browser QA couldn't run |
