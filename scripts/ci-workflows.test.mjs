// node --test scripts/ci-workflows.test.mjs
// D62: routine pushes and pull requests use no macOS runner. D61: the Windows guard runs on windows-2025 with PowerShell 5.1.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
