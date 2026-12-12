#!/usr/bin/env node
// Builds each platform's agent files from the shared roles/ (the one place to edit a role).
//   node tools/build.mjs          write agents/*.md (Claude Code)
//   node tools/build.mjs --check  exit 1 if agents/ is out of date with roles/
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname;
const meta = JSON.parse(readFileSync(`${root}tools/claude-agents.json`, "utf8"));
const check = process.argv.includes("--check");
let stale = [];
for (const file of readdirSync(`${root}roles`).filter((f) => f.endsWith(".md"))) {
  const role = file.replace(/\.md$/, "");
  const fm = meta[role];
  if (!fm) { console.error(`No Claude header for role "${role}" in tools/claude-agents.json`); process.exit(1); }
  const header = Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join("\n");
  const out = `---\n${header}\n---\n<!-- Generated from roles/${file} by tools/build.mjs. Edit the role, not this file. -->\n\n${readFileSync(`${root}roles/${file}`, "utf8")}`;
  const path = `${root}agents/${file}`;
  if (check) { if (!existsSync(path) || readFileSync(path, "utf8") !== out) stale.push(path); }
  else writeFileSync(path, out);
}
if (check && stale.length) { console.error("Out of date, run node tools/build.mjs:\n" + stale.join("\n")); process.exit(1); }
console.log(check ? "agents/ up to date" : "agents/ rebuilt from roles/");
