# Foundry project profile

<!-- Copy this to docs/foundry.md in an app repo and fill in every section.
     Foundry's agents and skills read it for everything that's specific to this app.
     Keep it short: it's read at the start of every agent's turn. -->

## Product
- **Name:** <App name, used in session titles and the board>
- **Slug:** <short-lowercase-name, used in session tags>
- **What it is:** <one line>
- **Who uses it:** <who, on what devices (phone first?)>

## Stack
- <front end, hosting, database/auth, where migrations live>

## Checks and deploys
- **Required checks (must be green to merge):** <names as they appear on the PR>
- **Information-only checks (may be neutral/skipped):** <names, or "none">
- **Deploy budget:** <e.g. about 20 production deploys a month on the free plan>
- **What merging to main does:** <e.g. "auto-deploys to production" or "nothing deploys on merge".
  If merges deploy, the Maestro treats every merge as a live release: it checks the deploy
  after each merge and tells Eric at once if it failed.>
- **How to check the production deploy:** <where to see it succeeded, or "not applicable">

## Browser QA
- **Start the app (inside a cloud session):** <install, build and start commands, and the URL/port it serves>
- **Fake the backend:** <how QA runs the app with no real database or accounts: a fake/demo
  mode, an env var, or "mock the API calls with Playwright page.route"; list the endpoints
  and the shape of fake responses; sample fake data>
- **Key screens and flows to drive:** <routes, and how to reach signed-in screens with fake auth>
- **Can't be started in a session?** <say so here; QA will record that in the run log>

## Data rules
- <money, dates, canonical record shapes, anything stored masked or never stored>

## Data isolation
- **Owning group:** <what a user's data belongs to, e.g. a household or a single user>, column `<group_id>`
- Every user-data table has RLS enabled, limiting rows to members of that group.

## Secrets and network
- **Allowed front-end env vars:** <list>
- **Admin keys that must never appear (plain-words name to use in prose):** <list>
- **Allowed network hosts:** <list>

## Privacy scan
- **Files that must never be committed:** <e.g. real exports: *.csv, *.pdf>
- **Extra patterns to look for:** <e.g. account numbers, ISBNs are fine, etc.>

## Design rules
- **Screen layouts:** <names of the design system's layouts>
- **Domain edge cases to design for:** <list>
- **Checklist:** <rules the Designer and QA check on every screen>

## Pipeline notes
- **Test database:** <where non-trivial migrations get tried first, and the ADR>
- **Always waits for Eric:** <anything beyond Foundry's own list, or "nothing extra">
- <decisions specific to this app that change how the pipeline behaves>
