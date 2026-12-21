# Platform: Claude Code

Foundry's skills are written with Claude Code's names, so this is the reference list. Every
other platform file maps the same actions.

| Action | Claude Code |
|---|---|
| App rules file | `AGENTS.md` (the app's `CLAUDE.md` is one line: `@AGENTS.md`) |
| Load Foundry in an app | `.claude/settings.json`: `extraKnownMarketplaces` + `enabledPlugins`, pinned by `ref` (see README) |
| Run a role (pm, designer, ...) | Agent tool, `subagent_type: "foundry:<role>"` (files in `agents/`, built from `roles/`) |
| Model per role | `tools/claude-agents.json`: architect and security on Opus (low effort), designer on Opus (medium effort), pm, developer and qa on Sonnet (low effort) |
| Start a worker (cloud) | `create_session` |
| Message a worker / the Maestro | `send_message` |
| Check on workers | `list_sessions` (`children: true`), `get_session`, `list_events` |
| Find own session id | `get_session` with no id |
| Watch a PR | `subscribe_pr_activity` (events wake the session) |
| Open / update / merge a PR | GitHub MCP tools (`create_pull_request`, `update_pull_request_branch`, `merge_pull_request`) or `gh api` |
| Show the board | Artifact tool, else send the HTML file |
| Resume after a usage limit | Eric says "carry on" to the Maestro (no scheduled check-ins) |
| Browser QA | The session's pre-installed Playwright + Chromium: `require('playwright')`, `chromium.launch()` with no options. Never `playwright install` |
