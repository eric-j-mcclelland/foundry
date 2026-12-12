# Foundry

Eric's app build pipeline, shared by every app repo (Budgerigar first, Red Tome next).
Written to run on Claude Code today and on OpenAI Codex later: almost everything is plain
markdown both read, and each platform gets one short mapping file.

## Layout

| Folder | What | Platform |
|---|---|---|
| `roles/` | The six agents' instructions: pm, designer, architect, developer, security, qa. **Edit roles here** | Shared |
| `skills/` | maestro (coordinator), orchestrate (one change), land-pr, board, prototype. Standard `SKILL.md` format | Shared |
| `templates/foundry.md` | Blank project profile for a new app | Shared |
| `platforms/` | One file per platform mapping each action (start a worker, watch a PR, ...) to its commands | One each |
| `agents/` | Claude Code agent files, **generated** from `roles/` by `tools/build.mjs` | Claude |
| `.claude-plugin/` | Claude Code plugin and marketplace manifests | Claude |
| `tools/` | `build.mjs` and the Claude headers (model per role) | Claude |

Skills use Claude Code's command names; `platforms/codex.md` gives the Codex equivalents
and what's still to confirm there.

## What stays in each app

Foundry is the **how we build**. Each app keeps the **what this app is**:

- `AGENTS.md`: the app's rules. `CLAUDE.md` is one line, `@AGENTS.md`, so both tools read it.
- `docs/foundry.md`: the **project profile**. Product name, required checks, deploy budget,
  data rules, who owns which data (for RLS), allowed keys and hosts, privacy scan patterns,
  design rules and pipeline notes. Start from `templates/foundry.md`.
- `docs/` (PRD, architecture, decisions, epics, runs, design system) and `prototype/`.

Every role reads the app's `AGENTS.md` and profile first, so one Security role can guard a
budgeting app's bank data and a book app's reading lists.

## Using it in an app (Claude Code)

Add to the app's `.claude/settings.json` (committed), with the version to use:

```json
{
  "extraKnownMarketplaces": {
    "foundry": {
      "source": { "source": "github", "repo": "eric-j-mcclelland/foundry", "ref": "release/v1.0.0" }
    }
  },
  "enabledPlugins": { "foundry@foundry": true }
}
```

Every Claude session that opens the app, cloud sessions included, then loads Foundry as
`foundry:maestro`, `foundry:security` and so on. The repo is private, so the Claude GitHub
app needs access to it as well as to the app.

For Codex, see `platforms/codex.md`.

## Changing Foundry

1. Change it here, in a PR. To change a role, edit `roles/<role>.md`, then run
   `node tools/build.mjs`. Bump `version` in `.claude-plugin/plugin.json`.
2. After merging, push a release branch for it (`release/v1.1.0`) and never change it
   afterwards. (Release branches rather than tags: Claude's cloud sessions can push
   branches but not tags.)
3. In each app, when ready, change `ref` to the new release branch in that app's PR. That PR waits for
   Eric (it changes the pipeline).

Apps are pinned on purpose: a change made for one app never lands in another mid-epic.

## Tests

- `node tools/build.mjs --check`: `agents/` matches `roles/`.
- `skills/orchestrate/test-checkpoint-scan.sh`: the checkpoint push's safety scan.
- `claude plugin validate .`: the Claude plugin's structure.
