---
name: board
description: Shows the project's sprint board, with every epic, its tickets and the pipeline stage each ticket is at (Requirements, Design, Build, QA, In review, Done, Blocked...), including work still running on branches. Use when Eric asks to see the board, the sprint board, the status of epics or tickets, or "where are things at". Read-only: never changes the repo.
---

# Board: show every epic and ticket by stage

> **Platform:** tool and command names below are Claude Code's. On another platform, use
> the equivalents in Foundry's `platforms/<platform>.md` (for example `platforms/codex.md`).

The board is built fresh each time from what's in git, so it's never out of date and never
committed. Ticket stages are written into the epic files by the pipeline (Orchestrate sets
them at every checkpoint; see `docs/epics/README.md` for the stages and their meaning).

## 1. Build it

From the main checkout (not a run worktree), run:

```
node <this skill's folder>/board.mjs --out <your scratchpad>/project-board.html
```

It fetches from GitHub, then reads:
- every epic in `docs/epics/` on `main`;
- every other branch on GitHub whose PR isn't merged or closed and that changes an epic or
  adds a run log. That's where running work lives, since each run pushes its branch after
  every stage. If a branch changes an epic, the board shows that branch's version of it;
- every PR (with `gh api`, the REST API, which works in cloud sessions too), to tell
  "running" from "in review" and to skip branches whose PR is merged or closed.

Ticket branches (ticket workers merge into the epic's branch, never `main`) have no PR of
their own. Once their epic's PR is merged they're skipped too, because their last commit is
inside that merged PR. So leftover ticket branches don't make a finished epic look running.

It prints a short summary in markdown and writes the board page. If it prints a warning
(couldn't reach GitHub or read PRs), pass it on to Eric. It doesn't stop the board.

## 2. Show it

- Publish the page with the Artifact tool, title **<Project> board** (the product name from `docs/foundry.md`), icon `board`. Keep
  one board link for Eric: if this conversation already published it, republish the same
  file path; otherwise list your artifacts, and if one is there, read it
  and republish to its URL. Only create a new one if none exists.
- Give Eric the link and the summary in a few lines: what's blocked (and why), what's
  waiting on him in review, and anything flagged "no activity". Never a bare ID: say what
  each epic or ticket is.
- No Artifact tool in this session (for example a cloud session): send the HTML file
  instead, or just give the summary.

Epics start folded up, showing just their name, progress bar and counts. Tap one to see its
tickets. Picking a stage chip opens the epics that have tickets at that stage.

## How it decides a ticket's stage

- The `Stage:` written on the ticket row, from the newest branch that changed the epic,
  or from `main` if none has.
- Ticked box or `Stage: Done` **on a branch** shows as **In review**: Land PR marks tickets
  Done just before opening the PR, and they're only really done once it's merged.
- Ticked box **on main** shows as **Done**.
- No `Stage:` written: Not started (or Done if ticked), so older epic files still work.
- A run branch with no PR and no commits for 2 days gets flagged "no activity". It has
  probably stopped (usage limit, or blocked) and Eric can tell its Maestro to "carry on".

## Rules

- Read-only. Never edit, commit or push anything from this skill. If a stage looks wrong,
  tell Eric; the fix belongs in the run that owns that epic.
- The page only contains what's already in the epic files and run logs. Don't add anything
  else to it.
- For testing, `--repo <path>` points at another checkout, `--no-fetch` skips the fetch,
  `--prs <file.json>` reads PRs from a file instead of GitHub (raw REST API JSON from
  `gh api repos/OWNER/REPO/pulls?state=all`, or the `gh pr list --json` shape with
  `headRefName`, `headRefOid`, `state: "MERGED"`), and `--json` prints the data.
- `--gh-repo owner/repo` names the GitHub repo. Without it the board uses `GITHUB_REPOSITORY`,
  then the last two parts of the origin URL (works with cloud-session proxy remotes).
- A branch with no PR is left off when it has had no commits for 7 days, or when every ticket
  in each epic it changes is already ticked on main. It never makes a ticket that's Done on
  main look less done.
