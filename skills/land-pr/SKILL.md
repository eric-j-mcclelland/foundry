---
name: land-pr
description: Opens the pull request at the end of a Foundry pipeline run. Use only when Orchestrate hands off a finished run (worktree path and run log). Checks preconditions, pushes the branch, opens the PR from the standard template, waits for checks and the deploy preview, ticks the epic's tickets, labels anything that must wait for Eric, then stops. Never merges.
---

# Land PR: open the PR, then stop

> **Platform:** tool and command names below are Claude Code's. On another platform, use
> the equivalents in Foundry's `platforms/<platform>.md` (for example `platforms/codex.md`).

## 1. Preconditions: refuse to run unless all are true

Read the run log. If any of these fail, stop and tell Orchestrate which one:

- [ ] **Every stage the lane needs has its own agent run recorded** in the run log's
      "Stages run" (`Ran: foundry:<agent> · VERDICT: PASS`): UI and Full lanes need the
      Designer; Full needs the Architect; every lane needs Security and QA. A stage done
      by the worker itself, a "self-review", or skipped "to save usage" doesn't count. If
      one is missing, refuse and say which stage (Orchestrate reports it to the Maestro).
- [ ] If the change alters what users see (anything in `src/` screens, components,
      styles or copy): the lane is UI or Full, the Designer's spec compares the screens to
      the prototype and design system, and QA recorded a real browser check at phone
      (~390px) and desktop (~1280px), light and dark if the app has themes. Screenshots
      are not in the diff.
- [ ] QA follow-ups marked "needs a Designer decision" are tickets in an epic file.
- [ ] Security verdict is **PASS**, and it checked the final code (no Developer commits
      after the Security pass).
- [ ] QA verdict is **PASS**, with a result for every acceptance criterion.
- [ ] PM final review is **PASS** (Light lane: Orchestrate's check instead).
- [ ] The change has tickets with acceptance criteria in a `docs/epics/` epic file (written
      on this branch). No tickets, no PR, however small the change.
- [ ] Build and tests pass. Re-run them in the worktree yourself; don't trust the log alone.
- [ ] If there's a database migration, it's flagged in the run log with rollback notes, and
      Security checked RLS.
- [ ] No secrets in the diff: no admin keys, no `.env` files, no real personal data.
      (`git diff origin/main --stat`, then scan the changes.)

## 2. Bookkeeping, before pushing (so it's in the PR)

- Tick the finished tickets in the epic file (`- [x]`) and set them to `· Stage: Done`.
  If every ticket in the epic is now done, set the epic's `Status: Done`. Set the run
  log's Stage to Done. (The board shows these as "In review" until the PR is merged.)
- Make sure `docs/PRD.md`, `docs/ARCHITECTURE.md` and `docs/decisions/` reflect the change.
- Commit these in the worktree.

## 3. Open the PR

**Plan-only PR:** if Orchestrate hands you a run that stopped after the PM stage because
the project wants to review the plan first (a new epic, for example), skip the build
preconditions that can't apply yet (Security, QA, build), open the PR with only the
tickets and requirements, say "Plan only: no code yet" at the top of **What changed and
why**, and add the `needs-eric` label. The build is added to this same PR after the owner's
go-ahead; when it's done, Land PR runs again in full and updates the PR body. Don't open
a second PR for the build.

1. `git push -u origin <branch>` (the branch may already be on GitHub from Orchestrate's
   checkpoint pushes; that's expected).
2. Write the PR body from `pr-template.md` in this folder. Fill every section; write "None"
   rather than deleting a section. The **Decisions and deviations** section is copied from
   the run log and must be complete. It's Eric's only view of what the agents decided.
   Copy **Design system additions** from the run log the same way.
   Plain language. Never a bare ID: every FR, ticket or ADR gets a short note on what it is.
3. Open the PR against `main` with the GitHub tools this session has: `gh pr create --base
   main --head <branch> --title "<short title>" --body-file <file>` on a computer, or the
   GitHub MCP tools (`create_pull_request`) in a cloud session, which has no `gh`.
4. Add the label `migration` if there's a database migration (create the label if it doesn't exist).
5. **Decide whether the PR must wait for Eric.** Add the label `needs-eric` (create it if
   needed) if **any** of these is true, and list every reason in the PR's **Merge** section:
   - It has a database migration.
   - It's the PRD / epic slicing PR (first full build).
   - It changes the pipeline or the rules: `AGENTS.md`, `CLAUDE.md`, anything under `.claude/`, `.codex/` or
     `.github/` (including the Foundry version the project uses), or a decision record
     about security or privacy.
   - It changes sign-in, accounts, or who can see which data (auth or RLS).
   - It makes the app talk to any outside service the profile doesn't already allow.
   - Anything else the profile's **Pipeline notes** says always waits for Eric.
   - Security or the PM left anything marked **for Eric** in the run log, or a check
     was skipped or couldn't run. (Eric's private watchlist isn't available to cloud
     sessions and he has said it isn't needed; pattern scans only. "Watchlist checked: No"
     doesn't count as a skipped check and isn't a reason for `needs-eric` on its own.)
   - The run wasn't started by the Maestro (Eric ran Orchestrate himself).
   - It's a plan-only PR (tickets, no code yet).
   - The project profile's **Checks and deploys** says merges deploy to production and
     anything in this PR makes that riskier than the profile allows the Maestro to merge.
   Otherwise the PR may be merged by the Maestro, but don't write "Maestro may merge" in the
   **Merge** section yet: that waits until the checks have passed (step 4). When in doubt,
   add the label.

## 4. Wait for checks and the preview

- Watch the checks once: `gh pr checks <number> --watch` on a computer (in the background if
  it may take a while), or `subscribe_pr_activity` in a cloud session, which delivers check
  results as they finish. Don't poll in a loop.
- Get the deploy preview URL from the checks or PR comments and add it to the PR body
  if it isn't already there.
- What counts as passed (the same rule as the Maestro's, section 5 of its skill):
  - No check on the PR failed, was cancelled, timed out, or is still queued or running.
  - The required ones (the profile's **Checks and deploys**) succeeded with a green tick.
    A required check that is missing, skipped or neutral hasn't passed.
  - The profile's information-only checks may finish neutral or skipped; ignore them.
- If any check fails, is cancelled or times out, or a required one never shows up on the PR
  (the workflow didn't start) or ends skipped or neutral: report it to Orchestrate with the
  failure. Don't fix it here. Write "Maestro may merge" only once all of the above holds.

## 5. Clean up and stop

- Remove the worktree: `git worktree remove .worktrees/<slug>` (the branch stays on GitHub).
- In the PR's **Merge** section, say what merging does according to the profile's
  **Checks and deploys** (for example "merging deploys to production"), rather than
  assuming. Never write "merging doesn't deploy" unless the profile says so.
- Return to Orchestrate: PR URL, preview URL, check status.
- **Stop. Do not merge, approve, or enable auto-merge.** Merging is the Maestro's job
  (only for PRs without `needs-eric`) or Eric's.
