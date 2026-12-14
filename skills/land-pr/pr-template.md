## Merge
<!-- Land PR fills this in. Either "Maestro may merge", or "Waiting for Eric" plus every
     reason (migration, pipeline or rules change, auth/RLS, outside service, plan-only PR,
     item for Eric). Also say what merging does, as the profile's "Checks and deploys"
     states it (e.g. "merging deploys to production"). -->

## What changed and why
<!-- Two to five plain-language bullets. What can Eric now do that he couldn't before? -->

## Try it
- **Deploy preview:** <preview URL>
- **What to click:** <short steps to see the change>

## Links
- **Epic and tickets:** <docs/epics/NN-name.md: short name, and the ticket ids built here>
- **Decision records:** <docs/decisions/NNNN-title.md: what was decided, or "None">
- **Run log:** <docs/runs/YYYY-MM-DD-slug.md>
- **Lane:** Light | UI | Full
- **Plan only (no code yet):** Yes / No

## Acceptance criteria
<!-- Taken from the tickets' acceptance criteria. -->
| # | Criterion | Result | Evidence |
|---|---|---|---|
| AC-1 | | PASS / FAIL | |

## Decisions and deviations
<!-- The most important section. Everything the agents interpreted, assumed, or did
     differently from Eric's request or prototype, and why. "None" only if truly none. -->
| Who | What | Why |
|---|---|---|

## Design system additions
<!-- From the run log. New components, variants, tokens or icons the Designer minted in
     docs/design-system/. They change the design system for every future screen. -->
| Added | Why |
|---|---|

**New assumptions added to the PRD:** <A-n: one line each, or "None">

## Database migration
- **Migration in this PR:** Yes / No
- **What it does:** 
- **Reversible:** Yes / No
- **RLS checked by Security (group A can't see group B):** Yes / Not applicable

## Security and privacy
- **Personal or financial data in this PR:** None found (watchlist checked: Yes / No)
- **Data sent outside the app:** None / <what and why>
- **Secrets:** None found
- **Dependencies:** <npm audit summary; new dependencies and why>

## Rollback
<!-- How to undo this if it goes wrong after merging. For code only: "Revert this PR."
     For migrations: the exact steps. -->

---
🤖 Generated with [Claude Code](https://claude.com/claude-code)
