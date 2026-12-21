---
name: orchestrate
description: Runs ONE change to the project's real app through the build pipeline. Use when a Maestro worker session is told to build a change, or when Eric asks for a single change and wants to run it himself. For a list of changes, or anything Eric wants handled end to end, use the maestro skill instead. Not for designing the prototype (that's the prototype skill). Classifies the change into a lane, sets up a git worktree and run log, runs the pm, designer, architect, developer, security and qa agents in order with sign-offs, then hands off to the land-pr skill. Never merges.
---

# Orchestrate: run one change through the pipeline

> **Platform:** tool and command names below are Claude Code's. On another platform, use
> the equivalents in Foundry's `platforms/<platform>.md` (for example `platforms/codex.md`).

You run in a session of your own: usually a **worker session the Maestro started** (its
first message says so and gives the Maestro's session id), sometimes a session Eric
started himself. You coordinate; the agents do the work. Write **one short line per
stage** ("PM: requirements written, 2 assumptions added"), in plain language. **Do not
stop to ask anyone for approval between stages.** The agents' verdicts are the gates.

**Who you report to:** the Maestro, with `send_message` to its session id, if it started
you; otherwise Eric, in this session. Below, "report" means to whichever that is. In a
Maestro worker, never ask Eric questions: make the sensible assumption and record it.

## Before you start

Read the project profile `docs/foundry.md` (product name, checks, deploys, pipeline notes) and
`AGENTS.md`. The agents below are this plugin's: invoke them as `foundry:pm`,
`foundry:designer`, `foundry:architect`, `foundry:developer`, `foundry:security` and
`foundry:qa`. If the project defines its own agent with the same role, it still uses
Foundry's.

## Modes

- **Ticket mode** (you are a ticket worker started by an epic Maestro): build only your
  ticket(s). Branch from the **epic branch** the Maestro names, not `main`. Run the lane's
  stages up to and including QA and the PM's sign-off, push your branch, then report to the
  Maestro with `send_message` instead of running Land PR. Never open a PR.
- **Epic mode** (the epic Maestro, once every ticket is merged into the epic branch): skip
  the build stages; run Security, then QA, over the whole epic diff against `main`, then the
  PM's final review, then Land PR for the one epic PR.
- **Single change** (no epic Maestro): everything below, as before.

## 1. Understand the request

- What is Eric asking for? If it's "build this" from the prototype, Eric has edited
  `prototype/` on his own branch (or worktree). Find it: ask which branch only if it isn't
  obvious from his message or the current branch. **What to build = his changes:**
  `git diff origin/main...<his-branch> -- prototype/` (plus any uncommitted changes there). Don't
  compare the prototype to the real app. Eric keeps them roughly in sync; they're allowed to differ.
- **First full build** (no `src/` app yet): the whole prototype is in scope.
- Summarize the changes as things a user can see or do, and include `prototype/NOTES.md`
  (Eric's open behaviour questions) for the PM.
- Which epic does it belong to (`docs/epics/`)? If Eric said "build epic N", that's the scope.
- Special case, **first full build**: if `docs/epics/` has no epics yet and Eric asks to build
  from the prototype, run only the PM in "slice the prototype into epics" mode, open that as
  its own PR (PRD + epics, no code), and stop. Eric skims the PRD's Assumptions once before
  any epic is built. This is the one review where a wrong guess is expensive.

## 2. Pick a lane

| Lane | When | Stages |
|---|---|---|
| **Light** | Changes nothing a user sees: a bug fix with no visible change, docs-only, tooling. No schema, auth, RLS, dependency, network or new behaviour beyond what an existing FR already says | pm (tickets only) → developer → security (quick scan) → qa → land-pr |
| **UI** | Changes what users see or do (any screen, component, style or copy in `src/`, however small), no schema or architecture change | pm → designer → developer → security → qa → land-pr |
| **Full** | New feature, data model or migration, auth, RLS, new dependency or service | pm → designer → architect → developer → security → qa → land-pr |

**Security runs in every lane**, right after the Developer. In the Light lane, ask it for a **quick scan**: secrets, personal or financial data, new network calls, and dependency changes in the diff only. If the quick scan sees anything touching data access, auth or the database, the run moves up to Full. When unsure, go up a lane. Any schema change is always **Full**. Say the lane in one
line and why.

**If a user would see any difference, the Designer runs.** "Uses only existing components",
"small", "copy only" or "same as the last ticket" are never reasons to skip it: the
Designer's spec is what keeps the app matching the prototype and design system.

**Every change has tickets, in every lane.** The lane only decides how much design and
architecture happens. Before any code, the PM writes the change's tickets with acceptance
criteria into a `docs/epics/` epic file: a new ticket in the relevant existing epic, or in
the project's polish/fixes epic if there's no better home (no new epic needed). In the
Light lane the PM does only this (no PRD rewrite unless a requirement changes). The
tickets are written **on this run's branch**; they don't have to be merged first, and the
build lands on the same branch and PR. If the project wants to review the plan first (for
example a new epic), open the PR **plan-only** after the PM stage (Land PR labels it
`needs-eric`), stop, and add the build to that same PR once the owner gives the go-ahead.

## 3. Set up the run

1. `git fetch origin`, then check `git status`. Don't touch Eric's uncommitted work.
2. Pick a short slug (`csv-duplicate-detection`) and a branch: `fix/<slug>`, `ui/<slug>` or
   `feat/<slug>`.
3. Create the worktree: `git worktree add .worktrees/<slug> -b <branch> <start>`, where
   `<start>` is **Eric's prototype branch** if the run builds from one (so his prototype
   edits and the code land in the same PR), otherwise `origin/main`. If his prototype edits
   are uncommitted, report that he needs to commit them first rather than copying files
   around. If the Maestro gave you a branch name, use exactly that one.
   All agents work **inside the worktree**, so docs and code changes land in the same PR.
   Agents never edit `prototype/`.
4. Create the run log at `<worktree>/docs/runs/YYYY-MM-DD-<slug>.md` from
   `run-log-template.md` in this skill's folder (or the project's own
   `docs/runs/_template.md`, if it has one). Fill in the request, lane, branch and
   Eric's prototype branch (if any). The run log's acceptance criteria are copied from the
   tickets; the tickets in the epic file are the source of truth.
5. Set the starting **stages** (see "Keeping the board up to date" below): the run log's
   Stage and, if there's an epic, its `Status: In progress` and every ticket in this run
   at the lane's first stage.
6. Commit the run log and do the first **checkpoint push** (see below).

### Checkpoint pushes

Runs can stop partway, most often because Eric's plan hit its usage limit. So that
nothing finished is lost, save the work to GitHub **after every stage** (and after every
REVISE round): record the stage's verdict in the run log, update the stages (see "Keeping
the board up to date" below), then in the worktree

```
git add -A && git commit -m "Checkpoint: <stage> <verdict>"   # skip if nothing changed
<this skill's folder>/checkpoint-push.sh <worktree> <branch> <main checkout>
```

(This skill's folder is the base directory shown when the skill loaded; give the
script's full path.) It pushes to the run's
own branch only and never opens a PR; Land PR still does that at the end.

Checkpoints are pushed before Security has looked at the code, so the script first does a
quick scan (forbidden files, admin keys, tokens, long digit runs, the patterns in
the profile's **Privacy scan**, and Eric's
watchlist if this machine has it; cloud sessions don't, and that's fine). Migration
timestamps like `<14 digits>_name.sql` don't count as long digit runs. `--dry-run` as
the first argument runs the same scan without pushing; `test-checkpoint-scan.sh` in this
folder tests the scan patterns in one command.
If it says **HELD BACK**, don't push by any other route and don't try to work around it:
carry on with the run, and let the Security agent find and fix the cause at its stage.
Push again only once Security has passed. Note the held-back push in the run log without
quoting what matched.

### Keeping the board up to date

Eric watches progress on the **board** skill, which reads ticket stages from the epic file
on this run's branch. You (not the agents) keep them current, as part of every checkpoint,
so the board moves as soon as each stage finishes. Stages and their meaning:
`docs/epics/README.md`.

- **Where:** each ticket row in the epic ends `· Stage: <stage>`; the run log has a
  `**Stage:**` line too (for runs with no epic, that's the only one the board sees). If an
  older ticket row has no `· Stage:`, add it.
- **Which tickets:** only the ones this run builds. Leave the epic's other tickets alone.
- **When:** a ticket's stage is the stage it's *in*. At setup, set the lane's first stage
  (Requirements, or Build in the Light lane). When a stage passes, move to the lane's next
  stage. After QA passes, tickets stay at QA through the PM's final review; Land PR sets
  Done.
- **REVISE back to the Developer:** the tickets it concerns go back to `Build` (then
  Security, then QA again). If QA failed only some tickets, only those go back; the rest
  stay at QA.
- **Blocked**, or a cap is hit: set the affected tickets to `Blocked (<short plain
  reason>)`, for example `Blocked (needs a sample file from Eric)`, and checkpoint
  push before you report. No personal or financial data in the reason. When the run picks
  up again, set them back to the stage they were in.
- The PM may add or split tickets during Requirements; give new ones the current stage.

## 4. Run the stages

**Every stage is its own agent run.** Invoke the stage's `foundry:` agent; never do its
work yourself in this session, and never write a "self-review" in place of the PM,
Designer, Architect, Security or QA. Saving usage or cost is never a reason to merge,
shorten or skip a stage. If a usage limit stops you, the run pauses and picks up later
("Picking up after a stop"); it never carries on without the stage.

**Record each stage in the run log** under its section, as one line:
`Ran: foundry:<agent> · VERDICT: <PASS/REVISE/BLOCKED>`. Land PR refuses to open the PR if
a stage the lane needs has no such line.

**Browser check:** if users would see a difference, the Designer's section must include its
side-by-side difference table (prototype vs app, phone ~390px and desktop ~1280px, light and
dark if the app has themes), and QA's verdict must include its own side-by-side re-check of
every row. A Designer PASS or QA PASS without it is a REVISE back to that agent.

**Design-system version:** if the Maestro reserved a design-system version for this change,
use exactly that number for any design-system change (changelog line and README header);
don't pick your own.


For each stage in the lane, invoke the agent with: the worktree path, the run log path, and
what you need from it. Give each agent the relevant FR and A- ids so it can grep the PRD
instead of reading it whole. Don't paste the run log or PRD into the prompt. After each stage, read its VERDICT:

- **PASS**: if the lane includes the PM and this wasn't the PM's own stage, ask the PM to
  sign off on it (short check against the requirements). Then move on.
- **REVISE**: send it back to the agent that owns the problem with the specific items.
  Security → Developer and QA → Developer loops are capped at **3 rounds** each. Any
  other loop is capped at 2.
- **"Needs a component"** (from the Developer or QA, in any lane, including Light): the UI
  may only use design-system components, so send the item to the **Designer** to mint it in
  `docs/design-system/`, then back to the Developer to use it. Only the Designer adds to the
  design system. Counts as a Designer loop (cap 2).
- **Whenever the Developer changes code after a REVISE, run Security again before QA**,
  even if it was QA that sent it back. Security must always have checked the final code.
- **QA follow-ups that need a Designer decision** (or any follow-up QA lists but doesn't
  block on): the PM adds each one as a ticket in the epic file (or the polish/fixes epic),
  not just a note in the run log.
- **BLOCKED**, or a cap is hit: stop the chain. Mark the tickets Blocked and checkpoint
  push (see "Keeping the board up to date"). Report in plain language what's blocking,
  what the options are, and what you'd recommend. Leave the worktree in place.

In the Light lane the PM only writes the tickets (no sign-offs or final review). You check QA's results against the tickets' acceptance criteria yourself (this is the only check you do in place of an agent). If the Developer's diff turns out to change what users see, the run moves up to the UI lane: run the Designer, then Developer, Security and QA again.

If Security reports personal data or a secret that's **already been committed or pushed**,
stop the chain and report it immediately (the Maestro tells Eric). Don't try to clean up
git history yourself.

### Picking up after a stop

If your turn was cut off (usage limit, machine restarted) and you're told to carry on,
don't start over:

1. If the worktree is gone, recreate it from the pushed branch:
   `git fetch origin <branch> && git worktree add .worktrees/<slug> <branch>`.
2. Read the run log and `git log`. The next stage to run is the first one in the lane
   without a recorded verdict. A stage with no verdict (it was cut off) runs again from
   the start; anything it left half-done that isn't committed is discarded
   (`git status`, then `git stash` it rather than delete it).
3. Say in one line where you're picking up ("Picking up at Security; PM to Developer
   already done"), note it in the run log's Decisions and deviations, and carry on.

## 5. Before handing off

- Ask the PM for the **final review** (Light lane: skipped; you check instead).
- Then invoke the **land-pr** skill with the worktree path and run log path.

## 6. After land-pr

- If Land PR reports a **failed check**, treat it like a QA REVISE: Developer fixes it,
  then Security, then QA, then push again (same caps).
- If the Maestro later sends the PR back (conflict with `main`), merge `origin/main` into
  the branch, have the Developer resolve the conflict, then run Security and QA again and
  push.
- Report: the PR link, the deploy preview link if ready, the lane, whether the PR has
  the `needs-eric` label and why, and the top 3 decisions and deviations. Then stop.
  **Never merge.** The Maestro merges PRs without `needs-eric`; Eric merges the rest.

## Rules

- One PR per run; one run per epic, covering all its tickets (every ticket not yet Done).
  Never more than one epic in a run. The one exception to "one thing per run" is the
  Maestro's batch of small fixes: build the batch it gives you in one run and one PR, each
  fix with its own ticket.
- Every change is worked from tickets with acceptance criteria in a `docs/epics/` file,
  however small. Never record requirements only in the run log.
- Agents never talk to Eric directly mid-run; you relay.
- Ticket workers follow the same lanes and stages; Epic mode's Security and QA over the
  whole epic don't replace a ticket's own stages.
- If anything looks like a secret (an admin key, `.env` contents, real personal
  data) is about to be committed, stop and report it.
