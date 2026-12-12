# Foundry

Eric's app build pipeline, packaged as a Claude Code plugin so every app repo shares one
copy. Budgerigar uses it; Red Tome and later apps can too.

## What's in it

| Part | What it does |
|---|---|
| `skills/maestro` | The coordinator Eric talks to: splits a list into changes, starts one cloud worker per change, merges safe PRs, holds risky ones for Eric |
| `skills/orchestrate` | Runs one change through the agents, in a lane (Light, UI, Full), with checkpoint pushes |
| `skills/land-pr` | Opens the PR, labels `needs-eric` when risky, waits for checks, stops. Never merges |
| `skills/board` | Builds the sprint board from the epic files |
| `skills/prototype` | Helps Eric design in `prototype/` with fake data |
| `agents/` | `pm`, `designer`, `architect`, `developer`, `security`, `qa` |

Inside an app the skills and agents are named `foundry:maestro`, `foundry:security` and so on.

## What stays in each app

Foundry is the **how we build**. Each app keeps the **what this app is**:

- `CLAUDE.md`: the app's rules and conventions.
- `.claude/foundry.md`: the **project profile**. The product name, required checks, deploy
  budget, data rules, who owns which data (for RLS), allowed keys and hosts, privacy scan
  patterns, design rules and pipeline notes. Start from `templates/foundry.md`.
- `docs/` (PRD, architecture, decisions, epics, runs, design system) and `prototype/`.

The agents always read the app's `CLAUDE.md` and profile first, so one Security agent can
guard a budgeting app's bank data and a book app's reading lists.

## Using it in an app

Add this to the app's `.claude/settings.json` (committed), with the version to use:

```json
{
  "extraKnownMarketplaces": {
    "foundry": {
      "source": { "source": "github", "repo": "eric-j-mcclelland/foundry", "ref": "v1.0.0" }
    }
  },
  "enabledPlugins": { "foundry@foundry": true }
}
```

Every Claude session that opens the app, including cloud sessions, then loads Foundry.
The repo is private, so the Claude GitHub app needs access to it as well as to the app.

## Changing Foundry

1. Change it here, in a PR. Bump `version` in `.claude-plugin/plugin.json`.
2. After merging, tag the release: `v1.1.0`.
3. In each app, when you're ready, change `ref` to the new tag in that app's PR. That PR
   waits for Eric (it changes the pipeline).

Apps are pinned on purpose: a change made for one app never lands in another halfway
through an epic.

## Tests

`skills/orchestrate/test-checkpoint-scan.sh` tests the checkpoint push's safety scan.
`claude plugin validate .` checks the plugin's structure.
