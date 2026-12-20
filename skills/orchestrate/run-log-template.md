# Run: <short title>

- **Date:** YYYY-MM-DD
- **Request (Eric's words):** <quote>
- **Lane:** Light | UI | Full. <why>
- **Epic and tickets:** <docs/epics/NN-name.md and the ticket ids. Required: every change has tickets>
- **Branch / worktree:** `<branch>` / `.worktrees/<slug>`
- **Built from Eric's prototype branch:** `<branch>`, or "none"
- **Status in one line:** <kept current by Orchestrate: last verdict and what's next>
- **Stage:** <current stage, kept up to date by Orchestrate; see docs/epics/README.md>


## Stages run
<!-- One line per stage, written by Orchestrate when the agent returns. Land PR checks this.
     Each stage is a separate agent run; never a self-review. -->
- PM: Ran: foundry:pm · VERDICT:
- Designer: Ran: foundry:designer · VERDICT:   (UI and Full lanes)
- Architect: Ran: foundry:architect · VERDICT:   (Full lane)
- Developer: Ran: foundry:developer · VERDICT:
- Security: Ran: foundry:security · VERDICT:
- QA: Ran: foundry:qa · VERDICT: · Browser check: phone/desktop/light/dark, or "no visible change"
- PM final review: Ran: foundry:pm · VERDICT:   (not Light)

## Acceptance criteria
<!-- Copied from the tickets in the epic file (the source of truth). QA tests exactly these. -->
- [ ] AC-1:
- [ ] AC-2:

## PM: requirements

## Designer: spec

## Architect: design and migration

## Developer: implementation

## Security: verification

## QA: verification

## PM: final review

## Design system additions
<!-- Designer only. Every component, variant, token or icon minted in docs/design-system/
     this run, with a one-line reason. Copied into the PR. "None" if nothing was added. -->
| Added | Why |
|---|---|

## Decisions and deviations
<!-- Every agent adds to this. It is copied into the PR. Eric reads this. -->
| Who | What | Why |
|---|---|---|
