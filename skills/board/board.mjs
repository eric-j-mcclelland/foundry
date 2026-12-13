#!/usr/bin/env node
// <Project> board: reads every epic (on main and on in-flight run branches) and writes a
// self-contained HTML board plus a short markdown summary on stdout.
//
// Usage: node board.mjs --out <file.html> [--repo <path>] [--no-fetch] [--json]
//                       [--gh-repo owner/repo] [--prs <file.json>]
//
// Reads only from git (origin/* refs) and the GitHub REST API via `gh api`. Never writes to the repo.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

// ---------- args ----------
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : args[i + 1];
};
const repo = opt("--repo") || process.cwd();
const out = opt("--out");
const doFetch = !args.includes("--no-fetch");
const wantJson = args.includes("--json");
if (!out && !wantJson) {
  console.error("Usage: node board.mjs --out <file.html> [--repo <path>] [--no-fetch] [--json]");
  process.exit(2);
}

// ---------- helpers ----------
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const tryGit = (...a) => { try { return git(...a); } catch { return null; } };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const warnings = [];
// Product name from the project profile (docs/foundry.md, "- **Name:** ..."), else the folder name.
const PROJECT = (() => {
  try { const m = readFileSync(`${repo}/docs/foundry.md`, "utf8").match(/^- \*\*Name:\*\*\s*(.+)$/m); if (m) return m[1].trim(); } catch {}
  return repo.replace(/\/+$/, "").split("/").pop();
})();

const STAGES = [
  { key: "not-started", label: "Not started", tone: "idle" },
  { key: "requirements", label: "Requirements", tone: "plan" },
  { key: "design", label: "Design", tone: "plan" },
  { key: "architecture", label: "Architecture", tone: "plan" },
  { key: "build", label: "Build", tone: "work" },
  { key: "security", label: "Security", tone: "work" },
  { key: "qa", label: "QA", tone: "work" },
  { key: "in-review", label: "In review", tone: "review" },
  { key: "done", label: "Done", tone: "done" },
  { key: "blocked", label: "Blocked", tone: "blocked" },
];
const STAGE_BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s]));
const ALIASES = {
  "not started": "not-started", todo: "not-started", "to do": "not-started", planned: "not-started",
  requirements: "requirements", pm: "requirements", planning: "requirements",
  design: "design", designer: "design",
  architecture: "architecture", architect: "architecture",
  build: "build", developer: "build", development: "build", dev: "build",
  security: "security",
  qa: "qa",
  "in review": "in-review", review: "in-review",
  done: "done", merged: "done",
  blocked: "blocked",
};

// "QA" -> {key:"qa"}, "Blocked (needs a sample CSV)" -> {key:"blocked", note:"needs a sample CSV"}
function parseStage(raw) {
  if (!raw) return null;
  const m = raw.trim().match(/^([^(]+?)\s*(?:\((.*)\))?\s*$/);
  const name = (m ? m[1] : raw).trim();
  const key = ALIASES[name.toLowerCase()];
  return { key: key || "unknown", label: key ? STAGE_BY_KEY[key].label : name, note: m && m[2] ? m[2].trim() : "" };
}

function ago(iso) {
  if (!iso) return "";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

// ---------- parse an epic file ----------
function parseEpic(text, file) {
  const lines = text.split("\n");
  const field = (name) => {
    const l = lines.find((x) => x.startsWith(`**${name}:**`));
    return l ? l.slice(name.length + 5).trim() : "";
  };
  const title = (lines.find((l) => l.startsWith("# ")) || `# ${file}`).slice(2).trim();
  const tm = title.match(/^Epic\s+(\d+)\s*:\s*(.*)$/i);
  const tickets = [];
  for (const l of lines) {
    const m = l.match(/^\s*- \[( |x|X)\]\s+(T-[\w.-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    let desc = m[3].trim();
    let stage = null;
    const sm = desc.match(/^(.*?)\s*[·|—–-]\s*Stage:\s*(.+)$/);
    if (sm) { desc = sm[1].trim(); stage = parseStage(sm[2]); }
    tickets.push({ id: m[2], desc, checked: m[1].toLowerCase() === "x", stage });
  }
  return {
    file,
    num: tm ? tm[1] : "",
    name: tm ? tm[2] : title,
    goal: field("Goal"),
    status: field("Status"),
    stageField: parseStage(field("Stage")),
    tickets,
  };
}

function parseRunLog(text, file) {
  const lines = text.split("\n");
  const field = (name) => {
    const l = lines.find((x) => x.includes(`**${name}:**`));
    return l ? l.split(`**${name}:**`)[1].trim() : "";
  };
  const title = (lines.find((l) => l.startsWith("# Run:")) || "").replace("# Run:", "").trim() || file;
  const epic = field("Epic").replace(/`/g, "");
  return {
    file,
    title,
    lane: (field("Lane").match(/^(Small|UI|Full)/i) || [""])[0],
    epic: /^none\b/i.test(epic) || !epic ? null : epic.split(/[\s,]/)[0],
    stage: parseStage(field("Stage")),
  };
}

// ---------- gather ----------
if (doFetch && tryGit("fetch", "origin", "--prune", "--quiet") === null) {
  warnings.push("Couldn't reach GitHub, so this board may be out of date.");
}

const MAIN = "origin/main";
const listEpics = (ref) =>
  (tryGit("ls-tree", "--name-only", ref, "docs/epics/") || "")
    .split("\n").map((s) => s.trim())
    .filter((f) => /\/\d+[^/]*\.md$/.test(f));
const show = (ref, path) => tryGit("show", `${ref}:${path}`);

// PRs by branch (latest PR per branch wins). Read with the GitHub REST API through `gh api`,
// which works both on a computer and in cloud sessions (where `gh pr list` is refused).
let prs = null;
// owner/repo for the GitHub API. In cloud sessions the git remote is a proxy URL that `gh`
// can't resolve {owner}/{repo} from, so we work it out ourselves:
// --gh-repo, then GITHUB_REPOSITORY, then the last two path parts of the origin URL.
function ghRepo() {
  const valid = (s) => (s && /^[\w.-]+\/[\w.-]+$/.test(s) ? s : null);
  if (valid(opt("--gh-repo"))) return opt("--gh-repo");
  if (valid(process.env.GITHUB_REPOSITORY)) return process.env.GITHUB_REPOSITORY;
  const url = (tryGit("remote", "get-url", "origin") || "").trim();
  const m = url.replace(/\/+$/, "").replace(/\.git$/, "").match(/[/:]([\w.-]+)\/([\w.-]+)$/);
  return m ? `${m[1]}/${m[2]}` : "{owner}/{repo}"; // last resort: let gh fill it in
}
// Accepts both the REST API shape (head.ref, merged_at, ...) and the `gh pr list --json`
// shape (headRefName, headRefOid, state: "MERGED").
function normalisePr(p) {
  if (p.headRefName !== undefined) return { ...p, state: String(p.state || "").toUpperCase() };
  return {
    number: p.number, title: p.title, headRefName: p.head?.ref, headRefOid: p.head?.sha,
    state: p.merged_at ? "MERGED" : p.state === "open" ? "OPEN" : "CLOSED",
    url: p.html_url, isDraft: !!p.draft, labels: (p.labels || []).map((l) => ({ name: l.name })), updatedAt: p.updated_at,
  };
}
function readPrs() {
  // --prs <file>: read PRs from a JSON file instead of GitHub (for testing with fake data)
  if (opt("--prs")) return JSON.parse(readFileSync(opt("--prs"), "utf8")).map(normalisePr);
  const all = [];
  const slug = ghRepo();
  for (let page = 1; page <= 20; page++) {
    const raw = execFileSync("gh", ["api", `repos/${slug}/pulls?state=all&per_page=100&page=${page}`],
      { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const batch = JSON.parse(raw);
    for (const p of batch) all.push(normalisePr(p));
    if (batch.length < 100) break;
  }
  return all;
}
let prList = [];
try {
  prList = readPrs().sort((a, b) => a.number - b.number);
  prs = {};
  for (const p of prList) prs[p.headRefName] = p;
} catch {
  warnings.push("Couldn't read pull requests from GitHub, so finished-but-unmerged work may show as still running.");
}

// Ticket branches (one epic, several ticket workers) merge into the epic's branch, not into
// main, so they never get a PR of their own. Once the epic's PR is merged, such a branch is
// finished, not "running". We spot it because its last commit is inside a merged PR's branch.
const mergedHeads = prList.filter((p) => p.state === "MERGED").flatMap((p) => {
  const heads = [];
  if (p.headRefOid) heads.push(p.headRefOid);
  if (p.headRefName && tryGit("rev-parse", "--verify", "--quiet", `origin/${p.headRefName}`)) heads.push(`origin/${p.headRefName}`);
  return heads;
});
const hasCommit = (sha) => tryGit("cat-file", "-e", `${sha}^{commit}`) !== null;
if (doFetch && mergedHeads.some((h) => !h.startsWith("origin/") && !hasCommit(h))) {
  // Merged PRs whose branch was deleted: fetch their commits (no local refs are created).
  tryGit("fetch", "--quiet", "origin", "refs/pull/*/head");
}
const usableHeads = [...new Set(mergedHeads)].filter((h) => h.startsWith("origin/") || hasCommit(h));
const insideMergedPr = (ref) => usableHeads.some((h) => tryGit("merge-base", "--is-ancestor", ref, h) !== null);

const ticketDone = (t) => t.checked || t.stage?.key === "done";
const allDone = (e) => e.tickets.length > 0 && e.tickets.every(ticketDone);

// In-flight branches: any origin branch (not main) whose PR isn't merged or closed and that
// changes an epic or adds a run log.
const branches = [];
for (const line of (tryGit("for-each-ref", "--format=%(refname:short)|%(committerdate:iso-strict)", "refs/remotes/origin") || "").split("\n")) {
  const [ref, date] = line.split("|");
  if (!ref || ref === "origin" || ref === MAIN || ref === "origin/HEAD") continue;
  const name = ref.replace(/^origin\//, "");
  const pr = prs ? prs[name] || null : null;
  if (pr && pr.state !== "OPEN") continue;
  if (!pr && insideMergedPr(ref)) continue; // a ticket branch whose epic PR has merged
  const changed = (tryGit("diff", "--name-status", `${MAIN}...${ref}`, "--", "docs/epics", "docs/runs") || "")
    .split("\n").filter(Boolean).map((l) => { const [s, ...p] = l.split("\t"); return { status: s, path: p[p.length - 1] }; });
  const epicFiles = changed.filter((c) => /^docs\/epics\/\d+[^/]*\.md$/.test(c.path) && c.status !== "D").map((c) => c.path);
  const runLogs = changed.filter((c) => /^docs\/runs\/\d{4}-.*\.md$/.test(c.path) && c.status.startsWith("A")).map((c) => c.path);
  if (!epicFiles.length && !runLogs.length) continue;
  if (!pr) {
    // Leftover branch with no PR and no commits for over a week: stale, leave it off.
    if (Date.now() - new Date(date).getTime() > 7 * 86400000) continue;
    // Every epic it touches is already fully done on main: nothing in flight here.
    if (epicFiles.length && epicFiles.every((f) => { const t = show(MAIN, f); return t && allDone(parseEpic(t, f)); })) continue;
  }
  branches.push({ ref, name, date, pr, epicFiles, runLogs });
}
branches.sort((a, b) => new Date(b.date) - new Date(a.date)); // newest first

// Epics: start from main, then overlay the newest branch that changes each epic.
const epics = new Map();
for (const f of listEpics(MAIN)) {
  const t = show(MAIN, f);
  if (t) epics.set(f, { ...parseEpic(t, f), source: null });
}
for (const b of branches) {
  for (const f of b.epicFiles) {
    const existing = epics.get(f);
    if (existing && existing.source) {
      existing.alsoOn = [...(existing.alsoOn || []), b.name];
      continue;
    }
    const t = show(b.ref, f);
    if (!t) continue;
    const onBranch = parseEpic(t, f);
    if (existing && !b.pr) {
      // A branch with no PR mustn't make a ticket that's Done on main look less done.
      const mainById = new Map(existing.tickets.map((x) => [x.id, x]));
      onBranch.tickets = onBranch.tickets.map((x) => (mainById.get(x.id) && ticketDone(mainById.get(x.id)) ? { ...mainById.get(x.id), fromMain: true } : x));
      if (onBranch.tickets.every((x) => mainById.get(x.id) && ticketDone(mainById.get(x.id)))) continue;
    }
    epics.set(f, { ...onBranch, source: b, alsoOn: [] });
  }
}

// Runs (from run logs on in-flight branches)
const others = [];
for (const b of branches) {
  for (const f of b.runLogs) {
    const t = show(b.ref, f);
    if (!t) continue;
    const run = { ...parseRunLog(t, f), branch: b };
    const epic = run.epic && epics.get(run.epic);
    if (epic) { epic.run = run; continue; }
    if (b.epicFiles.length) { // run changed an epic but didn't name it cleanly
      const e = epics.get(b.epicFiles[0]);
      if (e && !e.run) { e.run = run; continue; }
    }
    others.push(run);
  }
}

// Effective stage per ticket
function effectiveStage(ticket, epic) {
  const onBranch = !!epic.source && !ticket.fromMain;
  let s = ticket.stage || (ticket.checked ? parseStage("Done") : parseStage("Not started"));
  if (onBranch && (s.key === "done" || ticket.checked)) s = { ...parseStage("In review"), note: epic.source.pr ? "" : "PR being opened" };
  if (!onBranch && ticket.checked && s.key !== "done") s = parseStage("Done");
  return s;
}

const epicList = [...epics.values()].sort((a, b) => (Number(a.num) || 999) - (Number(b.num) || 999) || a.file.localeCompare(b.file));
for (const e of epicList) {
  for (const t of e.tickets) t.eff = effectiveStage(t, e);
  e.counts = {};
  for (const t of e.tickets) e.counts[t.eff.key] = (e.counts[t.eff.key] || 0) + 1;
  e.stale = e.source && !e.source.pr && Date.now() - new Date(e.source.date).getTime() > 2 * 86400000;
}
for (const o of others) {
  o.eff = o.stage || parseStage("Not started");
  if (o.eff.key === "done" || o.branch.pr) o.eff = o.eff.key === "blocked" ? o.eff : parseStage("In review");
  o.stale = !o.branch.pr && Date.now() - new Date(o.branch.date).getTime() > 2 * 86400000;
}

const totals = {};
for (const e of epicList) for (const [k, v] of Object.entries(e.counts)) totals[k] = (totals[k] || 0) + v;
const ticketTotal = Object.values(totals).reduce((a, b) => a + b, 0);

if (wantJson) {
  console.log(JSON.stringify({ epics: epicList.map(({ source, run, ...e }) => ({ ...e, branch: source?.name, pr: source?.pr?.url, lane: run?.lane })), others: others.map(({ branch, ...o }) => ({ ...o, branch: branch.name, pr: branch.pr?.url })), totals, warnings }, null, 2));
  if (!out) process.exit(0);
}

// ---------- markdown summary (stdout) ----------
const md = [];
md.push(`Epics: ${epicList.length} · Tickets: ${ticketTotal} · Other changes in flight: ${others.length}`);
if (ticketTotal) md.push("By stage: " + STAGES.filter((s) => totals[s.key]).map((s) => `${s.label} ${totals[s.key]}`).join(", "));
md.push("");
if (epicList.length) {
  md.push("| Epic | Where | Tickets by stage |", "|---|---|---|");
  for (const e of epicList) {
    const where = e.source ? `${e.source.pr ? `PR #${e.source.pr.number}` : "running"} (\`${e.source.name}\`, ${ago(e.source.date)})${e.stale ? ", no activity" : ""}` : "main";
    const by = STAGES.filter((s) => e.counts[s.key]).map((s) => `${s.label} ${e.counts[s.key]}`).join(", ") || "no tickets";
    md.push(`| ${e.num ? `Epic ${e.num}: ` : ""}${e.name} | ${where} | ${by} |`);
  }
}
for (const o of others) md.push(`- Other change: ${o.title} (${o.lane || "lane ?"}) · ${o.eff.label}${o.eff.note ? ` (${o.eff.note})` : ""} · \`${o.branch.name}\``);
for (const w of warnings) md.push(`- Warning: ${w}`);
console.log(md.join("\n"));

if (!out) process.exit(0);

// ---------- HTML ----------
// Design system colours, embedded so the page stands alone. @font-face rules are dropped
// (fonts aren't published with the board), so it falls back to system fonts.
const tokens = (show(MAIN, "docs/design-system/tokens.css") || "").replace(/@font-face\s*{[^}]*}/g, "");

const pill = (s) => `<span class="pill t-${STAGE_BY_KEY[s.key]?.tone || "idle"}">${esc(s.label)}</span>${s.note ? `<span class="note">${esc(s.note)}</span>` : ""}`;

function strip(counts, total) {
  if (!total) return "";
  return `<div class="strip" role="img" aria-label="${esc(STAGES.filter((s) => counts[s.key]).map((s) => `${counts[s.key]} ${s.label}`).join(", "))}">` +
    STAGES.filter((s) => counts[s.key]).map((s) => `<span class="seg t-${s.tone}" style="flex:${counts[s.key]}" title="${esc(`${s.label}: ${counts[s.key]}`)}"></span>`).join("") +
    (counts.unknown ? `<span class="seg t-idle" style="flex:${counts.unknown}"></span>` : "") + `</div>`;
}

function whereLine(e) {
  if (!e.source) return `<span class="where">On main</span>`;
  const b = e.source;
  const pr = b.pr ? `<a href="${esc(b.pr.url)}">PR #${b.pr.number}</a>` : "No PR yet";
  const lane = e.run?.lane ? ` · ${esc(e.run.lane)} lane` : "";
  const stale = e.stale ? ` · <span class="stale">no activity for ${esc(ago(b.date).replace(" ago", ""))}</span>` : "";
  const also = e.alsoOn?.length ? ` · <span class="stale">also changed on ${e.alsoOn.map((n) => `<code>${esc(n)}</code>`).join(", ")}</span>` : "";
  return `<span class="where">${pr}${lane} · <code>${esc(b.name)}</code> · updated ${esc(ago(b.date))}${stale}${also}</span>`;
}

const epicHtml = epicList.map((e) => {
  const total = e.tickets.length;
  const done = e.counts.done || 0;
  const rows = e.tickets.map((t) => `<li data-stage="${esc(t.eff.key)}"><span class="tid">${esc(t.id)}</span><span class="tdesc">${esc(t.desc)}</span><span class="tstage">${pill(t.eff)}</span></li>`).join("");
  return `<details class="epic" data-stages="${esc(Object.keys(e.counts).join(" "))}">
  <summary>
    <div class="ehead">
      <span class="enum">${e.num ? `Epic ${esc(e.num)}` : "Epic"}</span>
      <span class="ename">${esc(e.name)}</span>
      <span class="ecount">${done}/${total} done</span>
    </div>
    ${e.goal ? `<p class="goal">${esc(e.goal)}</p>` : ""}
    ${whereLine(e)}
    ${strip(e.counts, total)}
  </summary>
  ${total ? `<ul class="tickets">${rows}</ul>` : `<p class="empty">No tickets yet.</p>`}
</details>`;
}).join("\n");

const otherHtml = others.length ? `<h2>Other changes in flight</h2><p class="sub">Fixes and tweaks that aren't part of an epic.</p><ul class="tickets others">` +
  others.map((o) => `<li data-stage="${esc(o.eff.key)}"><span class="tid">${esc(o.lane || "—")}</span><span class="tdesc">${esc(o.title)}<br><span class="where">${o.branch.pr ? `<a href="${esc(o.branch.pr.url)}">PR #${o.branch.pr.number}</a>` : "No PR yet"} · <code>${esc(o.branch.name)}</code> · updated ${esc(ago(o.branch.date))}${o.stale ? ` · <span class="stale">no activity</span>` : ""}</span></span><span class="tstage">${pill(o.eff)}</span></li>`).join("") + `</ul>` : "";

const chips = STAGES.filter((s) => totals[s.key] || others.some((o) => o.eff.key === s.key))
  .map((s) => `<button class="chip t-${s.tone}" data-filter="${s.key}" aria-pressed="false"><span class="dot"></span>${esc(s.label)} <b>${(totals[s.key] || 0) + others.filter((o) => o.eff.key === s.key).length}</b></button>`).join("");

const generated = new Date().toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(PROJECT)} board</title>
<style>
${tokens}
:root { color-scheme: dark; --ff: "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; --fm: "Geist Mono", ui-monospace, "SF Mono", Menlo, monospace; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg-canvas, #0E0E14); color: var(--text-primary, #ECEAF3); font: 15px/1.45 var(--ff); }
main { max-width: 980px; margin: 0 auto; padding: 28px 18px 60px; }
h1 { font-size: 22px; margin: 0 0 2px; letter-spacing: -0.01em; }
h2 { font-size: 16px; margin: 32px 0 2px; }
.sub { color: var(--text-muted, #8C899E); margin: 0 0 14px; font-size: 13px; }
a { color: var(--text-link, #B197FC); }
code { font: 12px var(--fm); color: var(--text-secondary, #B6B3C6); }
.summary { display: flex; gap: 24px; flex-wrap: wrap; margin: 18px 0 14px; }
.stat b { display: block; font: 600 24px var(--fm); }
.stat span { color: var(--text-muted, #8C899E); font-size: 12px; }
.chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 20px; }
.chip { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border, #2E2E3B); background: var(--bg-tile, #14141C); color: var(--text-secondary, #B6B3C6); border-radius: 999px; padding: 5px 11px; font: 13px var(--ff); cursor: pointer; }
.chip b { font-family: var(--fm); color: var(--text-primary, #ECEAF3); font-weight: 500; }
.chip[aria-pressed="true"] { border-color: var(--border-focus, #22D3EE); background: var(--bg-raised, #1A1A24); color: var(--text-primary, #ECEAF3); }
.chip .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); }
.warn { border: 1px solid var(--status-warn, #FBBF24); background: var(--status-warn-soft, rgba(251,191,36,.12)); border-radius: 10px; padding: 10px 14px; margin-bottom: 16px; font-size: 13px; }
.epic { background: var(--bg-tile, #14141C); border: 1px solid var(--border-subtle, #24242F); border-radius: 14px; margin-bottom: 12px; }
.epic > summary { list-style: none; cursor: pointer; padding: 16px 18px 14px; }
.epic > summary::-webkit-details-marker { display: none; }
.ehead { display: flex; align-items: baseline; gap: 10px; }
.enum { font: 12px var(--fm); color: var(--text-brand, #9D7BFA); white-space: nowrap; }
.ename { font-weight: 600; font-size: 16px; flex: 1; }
.ecount { font: 12px var(--fm); color: var(--text-muted, #8C899E); white-space: nowrap; }
.goal { margin: 4px 0 6px; color: var(--text-secondary, #B6B3C6); font-size: 14px; }
.where { display: block; color: var(--text-muted, #8C899E); font-size: 12px; margin-top: 2px; }
.stale { color: var(--status-warn, #FBBF24); }
.strip { display: flex; gap: 2px; height: 6px; margin-top: 12px; border-radius: 3px; overflow: hidden; }
.seg { background: var(--c); }
.tickets { list-style: none; margin: 0; padding: 0 8px 8px; }
.tickets li { display: grid; grid-template-columns: 82px 1fr auto; gap: 12px; align-items: center; padding: 9px 10px; border-top: 1px solid var(--border-subtle, #24242F); }
.others { background: var(--bg-tile, #14141C); border: 1px solid var(--border-subtle, #24242F); border-radius: 14px; padding: 4px 8px; }
.others li:first-child { border-top: 0; }
.tid { font: 12px var(--fm); color: var(--text-muted, #8C899E); }
.tdesc { font-size: 14px; }
.tstage { text-align: right; white-space: nowrap; }
.pill { display: inline-block; font-size: 12px; font-weight: 500; padding: 2px 9px; border-radius: 999px; color: var(--c); background: var(--cs); }
.note { display: block; font-size: 11px; color: var(--text-muted, #8C899E); margin-top: 2px; white-space: normal; max-width: 220px; margin-left: auto; }
.empty { color: var(--text-muted, #8C899E); padding: 0 18px 16px; margin: 0; font-size: 13px; }
.blank { text-align: center; padding: 60px 20px; color: var(--text-muted, #8C899E); border: 1px dashed var(--border, #2E2E3B); border-radius: 14px; }
.t-idle    { --c: var(--text-muted, #8C899E);   --cs: var(--bg-raised, #1A1A24); }
.t-plan    { --c: var(--violet-300, #B197FC);   --cs: var(--bg-brand-soft, rgba(139,92,246,.14)); }
.t-work    { --c: var(--status-info, #22D3EE);  --cs: var(--status-info-soft, rgba(34,211,238,.12)); }
.t-review  { --c: var(--status-warn, #FBBF24);  --cs: var(--status-warn-soft, rgba(251,191,36,.12)); }
.t-done    { --c: var(--status-good, #4ADE80);  --cs: var(--status-good-soft, rgba(74,222,128,.12)); }
.t-blocked { --c: var(--status-over, #FB7185);  --cs: var(--status-over-soft, rgba(251,113,133,.13)); }
.hidden { display: none !important; }
@media (max-width: 560px) {
  .tickets li { grid-template-columns: 1fr auto; gap: 4px 10px; }
  .tid { grid-column: 1 / -1; }
}
</style></head>
<body><main>
<h1>${esc(PROJECT)} board</h1>
<p class="sub">Updated ${esc(generated)} · from <code>main</code> and ${branches.length} in-flight branch${branches.length === 1 ? "" : "es"}</p>
${warnings.map((w) => `<div class="warn">${esc(w)}</div>`).join("")}
<div class="summary">
  <div class="stat"><b>${epicList.length}</b><span>epics</span></div>
  <div class="stat"><b>${ticketTotal}</b><span>tickets</span></div>
  <div class="stat"><b>${totals.done || 0}</b><span>done</span></div>
  <div class="stat"><b>${(totals["in-review"] || 0)}</b><span>in review</span></div>
  <div class="stat"><b>${(totals.blocked || 0) + others.filter((o) => o.eff.key === "blocked").length}</b><span>blocked</span></div>
</div>
${chips ? `<div class="chips" role="group" aria-label="Filter by stage">${chips}</div>` : ""}
${epicList.length ? epicHtml : `<div class="blank">No epics yet. The PM agent creates them when it slices the prototype into epics.</div>`}
${otherHtml}
</main>
<script>
const chips = [...document.querySelectorAll(".chip")];
let active = null;
chips.forEach((c) => c.addEventListener("click", () => {
  active = active === c.dataset.filter ? null : c.dataset.filter;
  chips.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.filter === active)));
  document.querySelectorAll("li[data-stage]").forEach((li) => li.classList.toggle("hidden", !!active && li.dataset.stage !== active));
  document.querySelectorAll(".epic").forEach((e) => e.classList.toggle("hidden", !!active && !e.dataset.stages.split(" ").includes(active)));
  // Picking a stage opens the epics that have it; clearing the filter folds them all again.
  document.querySelectorAll(".epic").forEach((e) => (e.open = !!active && !e.classList.contains("hidden")));
}));
</script>
</body></html>`;

writeFileSync(out, html);
console.error(`Board written to ${out}`);
