#!/usr/bin/env node
/**
 * Live visibility & stuck-runner radar for KS-Suite + child repos.
 * Combines local git/dirty/ks-utility pin state, GitHub Actions run/job radar,
 * Claude live heartbeat (../ks-suite-private/claude-status.md), and Architect Queue.
 *
 * Usage:
 *   node scripts/suite-pulse.mjs [--offline] [--json] [--stuck-mins=10] [--all]
 */

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { githubToken, isLoopbackApi } from "../.github/scripts/github-token.mjs";
import {
  ROOT,
  detectWorkflowRef,
  kotlinPin,
  newestUtilityTag,
  tauriPin,
  utilityTags,
} from "./suite-status.mjs";

// The gh login whose token is used (one login acts for the organization too); KS_OWNER overrides it.
let OWNER = process.env.KS_OWNER || "kumasumit";
const API_BASE = process.env.KS_GITHUB_API || "https://api.github.com";
const FETCH_TIMEOUT_MS = 8000;
const PRIVATE_DIR = resolve(ROOT, "..", "ks-suite-private");

/**
 * Classify a repository's workflow_runs into stuck/queued/running/failures/OK.
 * Pure function so unit tests can verify every state offline.
 */
export function classifyRuns(runs, nowMs = Date.now(), stuckMins = 10) {
  const sorted = (Array.isArray(runs) ? runs : [])
    .filter((r) => r && typeof r === "object")
    .slice()
    .sort((a, b) => {
      const ta = Date.parse(a.created_at || a.updated_at || "") || 0;
      const tb = Date.parse(b.created_at || b.updated_at || "") || 0;
      return tb - ta;
    });

  const stuck = [];
  const queued = [];
  const running = [];
  const latestCompletedByFlow = new Map();
  let latestOk = null;

  for (const r of sorted) {
    const status = r.status;
    if (status === "queued" || status === "waiting" || status === "pending") {
      const ts = Date.parse(r.created_at || r.updated_at || "");
      const ageMin = Number.isFinite(ts) ? Math.max(0, Math.round((nowMs - ts) / 60000)) : 0;
      if (ageMin >= stuckMins) {
        stuck.push({ ...r, ageMin, classification: "STUCK_QUEUED" });
      } else {
        queued.push({ ...r, ageMin, classification: "QUEUED" });
      }
      continue;
    }
    if (status === "in_progress") {
      const ts = Date.parse(r.run_started_at || r.created_at || r.updated_at || "");
      const ageMin = Number.isFinite(ts) ? Math.max(0, Math.round((nowMs - ts) / 60000)) : 0;
      running.push({ ...r, ageMin, classification: "RUNNING" });
      continue;
    }
    if (status === "completed") {
      if (!latestOk && r.conclusion === "success") latestOk = r;
      const flowKey = `${r.workflow_id || r.name || "workflow"}::${r.head_branch || ""}`;
      if (!latestCompletedByFlow.has(flowKey)) latestCompletedByFlow.set(flowKey, r);
    }
  }

  const failures = [];
  for (const r of latestCompletedByFlow.values()) {
    if (r.conclusion === "failure" || r.conclusion === "timed_out") {
      failures.push({ ...r, classification: "FAILED" });
    }
  }

  let summaryState = "OK";
  if (stuck.length) summaryState = "STUCK_QUEUED";
  else if (failures.length) summaryState = "FAILED";
  else if (running.length) summaryState = "RUNNING";
  else if (queued.length) summaryState = "QUEUED";

  return { summaryState, stuck, queued, running, failures, latestOk };
}

function runGit(cwd, args) {
  const res = spawnSync("git", args, { cwd, encoding: "utf8", timeout: 6000 });
  return { ok: res.status === 0, stdout: (res.stdout || "").trim() };
}

export function loadPulseTargets() {
  const regPath = join(ROOT, "suite-registry.json");
  const targets = [
    { id: "ks-suite", path: ROOT, kind: "hub", state: "active", githubRepo: null },
  ];
  if (existsSync(regPath)) {
    const reg = JSON.parse(readFileSync(regPath, "utf8"));
    // Every GitHub name ("owner/name") comes from suite-registry.json; ids stay the local folder names.
    if (reg.github?.login && !process.env.KS_OWNER) OWNER = reg.github.login;
    if (reg.hub?.repo) targets[0].githubRepo = reg.hub.repo;
    if (reg.utility) {
      targets.push({
        id: reg.utility.id,
        path: join(ROOT, reg.utility.id),
        kind: "utility",
        state: reg.utility.state || "active",
        githubRepo: reg.utility.repo || null,
      });
    }
    for (const a of reg.apps || []) {
      if (a.state === "planned") continue;
      targets.push({
        id: a.id,
        path: join(ROOT, a.id),
        kind: a.kind || "kotlin",
        state: a.state || "active",
        githubRepo: a.repo || null,
      });
    }
  }
  if (existsSync(PRIVATE_DIR)) {
    targets.push({
      id: "ks-suite-private",
      path: PRIVATE_DIR,
      kind: "private",
      state: "active",
      githubRepo: null,
    });
  }
  return targets;
}

function inspectLocal(target, newestTag, tags) {
  const cloned = existsSync(join(target.path, ".git"));
  if (!cloned) {
    return {
      id: target.id,
      kind: target.kind,
      state: target.state,
      cloned: false,
      branch: null,
      head: null,
      dirtyCount: 0,
      pinStatus: null,
      pinLabel: null,
    };
  }
  const branch = runGit(target.path, ["rev-parse", "--abbrev-ref", "HEAD"]).stdout || "?";
  const head = runGit(target.path, ["rev-parse", "--short", "HEAD"]).stdout || "?";
  const st = runGit(target.path, ["status", "--porcelain"]).stdout;
  const dirtyCount = st ? st.split("\n").filter(Boolean).length : 0;

  let pinStatus = null;
  let pinLabel = null;
  if (target.kind === "kotlin" || target.kind === "tauri") {
    const workflowRef = detectWorkflowRef(target.path);
    const pin =
      target.kind === "kotlin"
        ? kotlinPin(target.path, { tags, workflowRef })
        : tauriPin(target.path, { tags, workflowRef });
    const pinRef = pin.tag || pin.ref || pin.status;
    if (pin.status === "ok" && (!newestTag || pin.tag === newestTag)) {
      pinStatus = "OK";
      pinLabel = `OK (${pinRef})`;
    } else if (pin.status === "dev-pin" && (!newestTag || pin.tag === newestTag)) {
      pinStatus = "DEV_PIN";
      pinLabel = `DEV-PIN (${pinRef})`;
    } else {
      pinStatus = "BEHIND";
      const actual = pin.status === "ok" || pin.status === "dev-pin" ? pinRef : `${pin.status}${pin.ref ? `:${pin.ref}` : ""}`;
      pinLabel = `BEHIND (${actual} != ${newestTag || "?"})`;
    }
  }

  return {
    id: target.id,
    kind: target.kind,
    state: target.state,
    cloned: true,
    branch,
    head,
    dirtyCount,
    pinStatus,
    pinLabel,
  };
}

function resolveGhToken() {
  const fromEnv = githubToken();
  if (fromEnv) return fromEnv;
  try {
    const tok = execFileSync("gh", ["auth", "token", "-u", OWNER], {
      encoding: "utf8",
      timeout: 4000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (tok) return tok;
  } catch { /* no token: the GitHub part is skipped (D73), never asked anonymously */ }
  return null;
}

async function fetchJson(path, token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "ks-suite-pulse",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}${path}`, { headers, signal: controller.signal });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true, data: await res.json() };
  } catch (err) {
    return { ok: false, error: err?.name === "AbortError" ? "timeout" : (err?.message || "fetch error") };
  } finally {
    clearTimeout(timer);
  }
}

// repoSlug is "owner/name" from the registry.
async function fetchRepoPulse(repoSlug, token, nowMs, stuckMins) {
  const runsRes = await fetchJson(`/repos/${repoSlug}/actions/runs?per_page=8`, token);
  if (!runsRes.ok) return { ok: false, error: runsRes.error, summaryState: "ERROR" };
  const classified = classifyRuns(runsRes.data?.workflow_runs || [], nowMs, stuckMins);
  const interesting = [...classified.stuck, ...classified.failures, ...classified.running, ...classified.queued];
  const uniqueRunIds = [...new Set(interesting.map((r) => r.id).filter(Boolean))].slice(0, 2);

  const jobsByRunId = new Map();
  if (uniqueRunIds.length) {
    const jobResults = await Promise.all(
      uniqueRunIds.map(async (id) => {
        const jr = await fetchJson(`/repos/${repoSlug}/actions/runs/${id}/jobs?per_page=30`, token);
        if (!jr.ok) return [id, []];
        const names = (jr.data?.jobs || [])
          .filter((j) =>
            j.status === "queued" ||
            j.status === "waiting" ||
            j.status === "pending" ||
            j.status === "in_progress" ||
            j.conclusion === "failure" ||
            j.conclusion === "timed_out"
          )
          .map((j) => `${j.name}${j.conclusion === "failure" || j.conclusion === "timed_out" ? `(${j.conclusion})` : `[${j.status}]`}`);
        return [id, names];
      })
    );
    for (const [id, names] of jobResults) jobsByRunId.set(id, names);
  }

  const annotate = (list) =>
    list.map((r) => ({
      id: r.id,
      name: r.name,
      branch: r.head_branch,
      sha: (r.head_sha || "").slice(0, 7),
      status: r.status,
      conclusion: r.conclusion || null,
      ageMin: r.ageMin ?? null,
      jobs: jobsByRunId.get(r.id) || [],
    }));

  return {
    ok: true,
    summaryState: classified.summaryState,
    stuck: annotate(classified.stuck),
    failures: annotate(classified.failures),
    running: annotate(classified.running),
    queued: annotate(classified.queued),
    latestOk: classified.latestOk
      ? {
          id: classified.latestOk.id,
          name: classified.latestOk.name,
          branch: classified.latestOk.head_branch,
          sha: (classified.latestOk.head_sha || "").slice(0, 7),
        }
      : null,
  };
}

function readHeartbeat() {
  const p = join(PRIVATE_DIR, "claude-status.md");
  if (!existsSync(p)) return "(none yet)";
  const lines = readFileSync(p, "utf8").trimEnd().split(/\r?\n/).slice(0, 25);
  return lines.join("\n");
}

function parseArchitectQueue() {
  const p = join(PRIVATE_DIR, "architect-queue.md");
  if (!existsSync(p)) return [];
  const lines = readFileSync(p, "utf8").split(/\r?\n/);
  const rows = [];
  let inIndex = false;
  for (const line of lines) {
    if (/^##\s+Active Index\b/.test(line)) { inIndex = true; continue; }
    if (inIndex && /^##\s+/.test(line)) break;
    if (!inIndex || !line.startsWith("|")) continue;
    const cols = line.split("|").slice(1, -1).map((c) => c.trim().replace(/`/g, ""));
    if (cols.length < 5 || cols[0] === "ID" || /^-+$/.test(cols[0])) continue;
    rows.push({ id: cols[0], status: cols[1], repos: cols[2], worker: cols[3], summary: cols[4] });
  }
  return rows;
}

function parseArgs(argv) {
  let offline = false;
  let json = false;
  let all = false;
  let stuckMins = 10;
  for (const a of argv) {
    if (a === "--offline") offline = true;
    else if (a === "--json") json = true;
    else if (a === "--all") all = true;
    else if (a.startsWith("--stuck-mins=")) {
      const n = Number(a.slice("--stuck-mins=".length));
      if (Number.isFinite(n) && n >= 0) stuckMins = n;
    }
  }
  return { offline, json, all, stuckMins };
}

function formatRunLine(repoId, label, run) {
  const age = run.ageMin != null ? ` ${run.ageMin}m` : "";
  const jobs = run.jobs?.length ? ` -> jobs: ${run.jobs.join(", ")}` : "";
  return `  ${label.padEnd(12)} ${repoId.padEnd(20)} ${run.name} (${run.branch}@${run.sha}${age})${jobs}`;
}

function renderText(report, opts) {
  const out = [];
  const githubRepos = report.repos.filter((r) => r.ci);
  const stuckCount = githubRepos.reduce((n, r) => n + (r.ci.stuck?.length || 0), 0);
  const failCount = githubRepos.reduce((n, r) => n + (r.ci.failures?.length || 0), 0);
  const runCount = githubRepos.reduce((n, r) => n + (r.ci.running?.length || 0), 0);
  const dirtyRepos = report.repos.filter((r) => r.cloned && r.dirtyCount > 0);
  const behindRepos = report.repos.filter((r) => r.cloned && r.pinStatus && r.pinStatus !== "OK");

  out.push(
    `KS-Suite Pulse @ ${report.generatedAtIst} | ks-utility: ${report.newestUtilityTag || "none"} | ` +
    (opts.offline
      ? "CI: offline"
      : `CI stuck:${stuckCount} fail:${failCount} run:${runCount}`) +
    ` | dirty:${dirtyRepos.length} behind:${behindRepos.length}`
  );

  // Local Git, Dirty & Pin Section
  if (opts.all) {
    out.push("Local Git & Pins:");
    for (const r of report.repos) {
      if (!r.cloned) { out.push(`  ${r.id.padEnd(20)} (not cloned)`); continue; }
      const dirty = r.dirtyCount ? `dirty:${r.dirtyCount}` : "clean";
      const pin = r.pinLabel ? ` | ${r.pinLabel}` : "";
      out.push(`  ${r.id.padEnd(20)} ${r.branch}@${r.head} ${dirty}${pin}`);
    }
  } else if (dirtyRepos.length || behindRepos.length) {
    out.push("Local Attention (dirty / pin != newest):");
    const shown = new Set();
    for (const r of [...dirtyRepos, ...behindRepos]) {
      if (shown.has(r.id)) continue;
      shown.add(r.id);
      const dirty = r.dirtyCount ? `dirty:${r.dirtyCount}` : "clean";
      const pin = r.pinLabel ? ` | ${r.pinLabel}` : "";
      out.push(`  ${r.id.padEnd(20)} ${r.branch}@${r.head} ${dirty}${pin}`);
    }
  } else {
    out.push(`Local Git: all cloned repos clean & on ${report.newestUtilityTag || "latest"}`);
  }

  // GitHub Actions Radar
  if (!opts.offline) {
    out.push(`GitHub Actions Radar${report.hasToken ? "" : " (skipped: no GitHub token; set GITHUB_TOKEN or GH_TOKEN, or run gh auth login)"}:`);
    const okRepos = [];
    for (const r of githubRepos) {
      const ci = r.ci;
      if (!ci.ok) {
        out.push(`  ${"API_ERR".padEnd(12)} ${r.id.padEnd(20)} ${ci.error}`);
        continue;
      }
      if (ci.summaryState === "OK") {
        okRepos.push(r.id);
        if (opts.all) {
          const okInfo = ci.latestOk ? `${ci.latestOk.name} (${ci.latestOk.branch}@${ci.latestOk.sha})` : "no runs";
          out.push(`  ${"OK".padEnd(12)} ${r.id.padEnd(20)} ${okInfo}`);
        }
        continue;
      }
      for (const run of ci.stuck) out.push(formatRunLine(r.id, "STUCK_QUEUED", run));
      for (const run of ci.failures) out.push(formatRunLine(r.id, "FAILED", run));
      for (const run of ci.running) out.push(formatRunLine(r.id, "RUNNING", run));
      for (const run of ci.queued) out.push(formatRunLine(r.id, "QUEUED", run));
    }
    if (!opts.all && okRepos.length) out.push(`  OK (${okRepos.length}): ${okRepos.join(", ")}`);
  }

  // Claude Heartbeat
  out.push("Claude Heartbeat:");
  const hbLines = (report.claudeHeartbeat || "(none yet)").split("\n").filter((l) => l.trim() && !l.startsWith("# "));
  for (const l of hbLines.slice(0, 8)) out.push(`  ${l}`);

  // Architect Queue
  out.push("Architect Queue (Active Index):");
  if (!report.architectQueue.length) {
    out.push("  (empty)");
  } else {
    for (const q of report.architectQueue) {
      out.push(`  ${q.id} [${q.status}] ${q.repos} (${q.worker}): ${q.summary}`);
    }
  }
  return out.join("\n");
}

export async function main(argv = []) {
  const opts = parseArgs(argv);
  const utilTagInfo = newestUtilityTag();
  const newestTag = utilTagInfo?.tag || null;
  const tags = utilityTags();
  const targets = loadPulseTargets();
  const token = opts.offline ? null : resolveGhToken();
  const nowMs = Date.now();

  const ciMap = new Map();
  // D73: never an anonymous request (60 an hour for the whole network); without a token the radar is skipped.
  if (!opts.offline && (token || isLoopbackApi(API_BASE))) {
    const ghTargets = targets.filter((t) => t.githubRepo);
    const results = await Promise.all(
      ghTargets.map(async (t) => [t.id, await fetchRepoPulse(t.githubRepo, token, nowMs, opts.stuckMins)])
    );
    for (const [id, ci] of results) ciMap.set(id, ci);
  }

  const repos = targets.map((t) => ({
    ...inspectLocal(t, newestTag, tags),
    ...(ciMap.has(t.id) ? { ci: ciMap.get(t.id) } : {}),
  }));

  const report = {
    generatedAt: new Date(nowMs).toISOString(),
    generatedAtIst: new Date(nowMs).toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }) + " IST",
    newestUtilityTag: newestTag,
    offline: opts.offline,
    stuckMins: opts.stuckMins,
    hasToken: Boolean(token),
    repos,
    claudeHeartbeat: readHeartbeat(),
    architectQueue: parseArchitectQueue(),
  };

  if (opts.json) console.log(JSON.stringify(report, null, 2));
  else console.log(renderText(report, opts));
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = await main(process.argv.slice(2));
  process.exit(code);
}
