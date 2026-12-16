// node --test scripts/suite-pulse.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { classifyRuns, loadPulseTargets } from "./suite-pulse.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PULSE = join(ROOT, "scripts/suite-pulse.mjs");
const NOW = Date.parse("2026-12-15T18:00:00Z");
const minsAgo = (m) => new Date(NOW - m * 60000).toISOString();

test("classifyRuns detects STUCK_QUEUED (>10m), QUEUED (<10m), RUNNING, FAILED, and OK", () => {
  const stuck = classifyRuns([
    { id: 1, name: "CI", head_branch: "dev", status: "queued", created_at: minsAgo(15) },
    { id: 2, name: "CI", head_branch: "main", status: "completed", conclusion: "success", created_at: minsAgo(30) },
  ], NOW, 10);
  assert.equal(stuck.summaryState, "STUCK_QUEUED");
  assert.equal(stuck.stuck.length, 1);
  assert.equal(stuck.stuck[0].ageMin, 15);
  assert.equal(stuck.queued.length, 0);

  const queuedFresh = classifyRuns([
    { id: 3, name: "CI", head_branch: "dev", status: "queued", created_at: minsAgo(3) },
  ], NOW, 10);
  assert.equal(queuedFresh.summaryState, "QUEUED");
  assert.equal(queuedFresh.queued.length, 1);
  assert.equal(queuedFresh.stuck.length, 0);

  const running = classifyRuns([
    { id: 4, name: "CI", head_branch: "dev", status: "in_progress", created_at: minsAgo(4) },
  ], NOW, 10);
  assert.equal(running.summaryState, "RUNNING");
  assert.equal(running.running.length, 1);

  const failed = classifyRuns([
    { id: 5, name: "Build", head_branch: "dev", status: "completed", conclusion: "failure", created_at: minsAgo(20) },
    { id: 6, name: "Lint", head_branch: "dev", status: "completed", conclusion: "success", created_at: minsAgo(5) },
  ], NOW, 10);
  assert.equal(failed.summaryState, "FAILED");
  assert.equal(failed.failures.length, 1);
  assert.equal(failed.failures[0].id, 5);

  const recoveredOk = classifyRuns([
    { id: 7, name: "Build", head_branch: "dev", status: "completed", conclusion: "failure", created_at: minsAgo(40) },
    { id: 8, name: "Build", head_branch: "dev", status: "completed", conclusion: "success", created_at: minsAgo(10) },
  ], NOW, 10);
  assert.equal(recoveredOk.summaryState, "OK");
  assert.equal(recoveredOk.failures.length, 0);
  assert.equal(recoveredOk.latestOk.id, 8);
});

test("suite-pulse.mjs --offline --json emits valid JSON with repos and architectQueue", () => {
  const res = spawnSync(process.execPath, [PULSE, "--offline", "--json"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.offline, true);
  assert.ok(Array.isArray(data.repos) && data.repos.length >= 2);
  assert.ok(data.repos.some((r) => r.id === "ks-suite"));
  assert.ok(Array.isArray(data.architectQueue));
});

test("the CI radar asks GitHub for the repository the registry names, by owner/name", () => {
  const byId = Object.fromEntries(loadPulseTargets().map((t) => [t.id, t.githubRepo]));
  assert.equal(byId["ks-suite"], "kslabs-apps/kslabs-apps.github.io");
  assert.equal(byId["ks-forge"], "kslabs-apps/agni-forge");
  assert.equal(byId["ks-utility"], "kslabs-apps/ks-utility");
  assert.equal(byId["ks-suite-private"] ?? null, null, "the private repository is never asked");
});
