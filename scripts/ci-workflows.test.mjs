// node --test scripts/ci-workflows.test.mjs
// D62: routine pushes and pull requests use no macOS runner. D61: the Windows guard runs on windows-2025 with PowerShell 5.1.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

/** The text of one top-level job of a workflow file (from `  <name>:` to the next job). */
function job(yaml, name) {
  const lines = yaml.split("\n");
  const start = lines.findIndex((l) => l === `  ${name}:`);
  assert.ok(start >= 0, `no job ${name}`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (/^  [A-Za-z0-9_-]+:\s*$/.test(lines[i])) { end = i; break; }
  return lines.slice(start, end).join("\n");
}
/** Every job name of a workflow file. */
const jobNames = (yaml) => [...yaml.slice(yaml.search(/^jobs:$/m)).matchAll(/^  ([A-Za-z0-9_-]+):\s*$/gm)].map((m) => m[1]);
const noComments = (s) => s.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");

test("pr-check.yml template: the Rust matrix is ubuntu-24.04 and windows-2025 only, no macOS runner anywhere", () => {
  const y = noComments(read("templates/workflows/pr-check.yml"));
  assert.match(y, /os: \[ubuntu-24\.04, windows-2025\]/);
  assert.doesNotMatch(y, /macos/i);
});

test("scripts-test.yml: the macOS job starts only by hand and nothing waits on it", () => {
  const y = read(".github/workflows/scripts-test.yml");
  const mac = job(y, "test-macos");
  assert.match(mac, /^    if: github\.event_name == 'workflow_dispatch'$/m);
  assert.match(mac, /runs-on: macos-15/);
  const others = noComments(y.replace(mac, ""));
  assert.doesNotMatch(others, /macos/i, "no other job uses a Mac runner");
  assert.doesNotMatch(others, /needs:.*test-macos/, "no job needs the macOS job");
  assert.doesNotMatch(y, /outputs:\s*\n\s+mac:/, "the old 'did the installer change' output is gone");
  assert.match(y, /^  workflow_dispatch:$/m);
});

test("scripts-test.yml: windows-2025 runs the guard with Windows PowerShell 5.1", () => {
  const y = read(".github/workflows/scripts-test.yml");
  const win = job(y, "test-windows-parse");
  assert.match(win, /runs-on: windows-2025/);
  assert.match(win, /KS_GUARD_SHELL: powershell\.exe/);
  assert.match(win, /node --test scripts\/win-selftest-guard\.test\.mjs/);
  assert.match(win, /shell: powershell/);
  assert.match(win, /win-selftest-guard\.ps1/, "the guard is also parsed");
});

const WORKFLOWS = ["templates/workflows", ".github/workflows"].flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => /\.ya?ml$/.test(f)).map((f) => `${d}/${f}`));

test("templates and root workflows: a production secret only in a job with environment: production, no pull_request_target", () => {
  let holders = 0;
  for (const f of WORKFLOWS) {
    const y = noComments(read(f));
    assert.doesNotMatch(y, /pull_request_target/, f);
    const jobs = jobNames(y);
    assert.ok(jobs.length, `${f}: no jobs found`);
    assert.doesNotMatch(y.slice(0, y.search(/^jobs:$/m)), /secrets[.[]/, `${f}: a secret outside every job`);
    for (const name of jobs) {
      const text = job(y, name);
      assert.doesNotMatch(text, /secrets\s*\[|toJSON\(\s*secrets/i, `${f} ${name}: secrets are named one by one`);
      const used = [...text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]).filter((n) => n !== "GITHUB_TOKEN" && !n.startsWith("DEV_"));
      if (used.length) { holders++; assert.match(text, /^    environment: production(?: #.*)?$/m, `${f} ${name} uses ${used.join(", ")}`); }
      if (/secrets: inherit/.test(text)) assert.match(text, /^    uses: kslabs-apps\/ks-(?:core|utility)\/\.github\/workflows\//m, `${f} ${name}: inherit only for ks-utility's shared workflows`);
    }
  }
  assert.ok(holders >= 1, "push-tags was looked at");
});

test("templates: ks-utility's workflows and actions are called at @release", () => {
  const calls = WORKFLOWS.flatMap((f) => [...noComments(read(f)).matchAll(/uses:\s*(\S*\/ks-(?:core|utility)\/\S+)/g)].map((m) => [f, m[1]]));
  assert.ok(calls.length);
  for (const [f, u] of calls) assert.match(u, /^kslabs-apps\/ks-(?:core|utility)\/\.github\/\S+@release$/, f);
});
