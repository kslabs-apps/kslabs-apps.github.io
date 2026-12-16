// node --test scripts/win-selftest-guard.test.mjs
// Static rules for Windows PowerShell 5.1 (always run) and real runs of scripts/win-selftest-guard.ps1 on temporary folders
// (run with the first PowerShell found: KS_GUARD_SHELL, else pwsh, else powershell.exe; skipped when there is none).
// scripts-test.yml runs this file on ubuntu with pwsh 7 and on windows-2025 with Windows PowerShell 5.1.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GUARD = join(ROOT, "scripts/win-selftest-guard.ps1");
const IS_WIN = process.platform === "win32";

function findShell() {
  const candidates = process.env.KS_GUARD_SHELL ? [process.env.KS_GUARD_SHELL] : ["pwsh", "powershell.exe"];
  for (const cmd of candidates) {
    const r = spawnSync(cmd, ["-NoProfile", "-NonInteractive", "-Command", "$PSVersionTable.PSVersion.ToString()"], { encoding: "utf8" });
    if (r.status === 0) return { cmd, version: r.stdout.trim() };
  }
  return null;
}
const SHELL = findShell();
const skipRun = SHELL ? false : "no PowerShell on this machine (pwsh or powershell.exe)";

function guard(args) {
  const r = spawnSync(SHELL.cmd, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", GUARD, ...args], { encoding: "utf8" });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

// ---- static rules: the script must stay valid Windows PowerShell 5.1 ---------------------------------------------------------
test("win-selftest-guard.ps1 keeps to Windows PowerShell 5.1: ASCII, no PowerShell 7 syntax, no silent skips", () => {
  const bytes = readFileSync(GUARD);
  for (const b of bytes) assert.ok(b < 0x80, "only ASCII bytes (or add a UTF-8 BOM and drop this rule)");
  const text = bytes.toString("utf8");
  const code = text.replace(/<#[\s\S]*?#>/, ""); // the help block is prose
  const banned = [
    [/\?\?/, "?? (PowerShell 7)"],
    [/\?\./, "?. (PowerShell 7)"],
    [/&&|\|\|/, "&& or || pipeline chain (PowerShell 7)"],
    [/\$\w+\s*=\s*[^'"\n]*\s\?\s[^'"\n]*\s:\s/, "ternary operator (PowerShell 7)"],
    [/#requires\s+-version\s+[67]/i, "#requires -Version 6/7"],
    [/-Parallel\b/, "ForEach-Object -Parallel"],
    [/-AdditionalChildPath/, "Join-Path -AdditionalChildPath"],
    [/GetRelativePath/, "[IO.Path]::GetRelativePath (not in .NET Framework)"],
    [/-AsHashtable|-AsByteStream|-LeafBase|-NoNewline:\$false|utf8NoBOM/i, "a PowerShell 7 parameter or encoding name"],
    [/\$Is(Windows|Linux|MacOS)\b/, "$IsWindows / $IsLinux / $IsMacOS (do not exist in 5.1)"],
    [/\b(Out-File|Set-Content|Add-Content)\b/, "a cmdlet whose encoding differs between 5.1 and 7 (use [IO.File])"],
    [/SilentlyContinue/, "-ErrorAction SilentlyContinue (an unreadable file must fail, never be skipped)"],
    [/catch\s*\{\s*\}/, "an empty catch"],
  ];
  for (const [re, why] of banned) assert.doesNotMatch(code, re, `win-selftest-guard.ps1 uses ${why}`);
  assert.doesNotMatch(text, /\/Users\/[A-Za-z0-9_.-]+/);
});

test("win-selftest-guard.ps1 handles \\\\?\\ paths, locked files and exits nonzero on a problem", () => {
  const text = readFileSync(GUARD, "utf8");
  assert.ok(text.includes("'\\\\?\\'"), "adds and removes the \\\\?\\ prefix");
  assert.ok(text.includes("'\\\\?\\UNC\\'"), "handles \\\\?\\UNC\\");
  assert.match(text, /FileShare\]::ReadWrite/, "reads files that another process has open with sharing");
  assert.match(text, /'F\|UNREADABLE'/, "an unreadable file is recorded as such");
  assert.match(text, /Write-Fail "unreadable|\$script:problems\.Add\("unreadable file/);
  assert.match(text, /\bexit 1\b/);
  assert.match(text, /\bexit 2\b/);
  assert.match(text, /SHA256\]::Create/);
  assert.match(text, /0x400/, "links are recorded, not followed");
});

test("the script is also parsed by the shell in use (nothing is run)", { skip: skipRun }, () => {
  const parser = `$e = $null; $t = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($args[0], [ref]$t, [ref]$e); if ($e.Count -gt 0) { $e | ForEach-Object { Write-Output $_.Message }; exit 1 }`;
  const dir = mkdtempSync(join(tmpdir(), "ks-guard-parse-"));
  try {
    const p = join(dir, "parse.ps1");
    writeFileSync(p, parser);
    const r = spawnSync(SHELL.cmd, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", p, GUARD], { encoding: "utf8" });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- real runs ---------------------------------------------------------------------------------------------------------------
function workspace() {
  const t = mkdtempSync(join(tmpdir(), "ks-guard-"));
  const prod1 = join(t, "prod1");
  const prod2 = join(t, "prod 2");
  const dev = join(t, "KS Test DEV");
  mkdirSync(join(prod1, "sub"), { recursive: true });
  mkdirSync(prod2, { recursive: true });
  mkdirSync(dev, { recursive: true });
  writeFileSync(join(prod1, "a.txt"), "alpha\n");
  writeFileSync(join(prod1, "sub", "b.bin"), Buffer.from([1, 2, 3, 4]));
  writeFileSync(join(prod2, "c.txt"), "gamma\n");
  writeFileSync(join(dev, "app.txt"), "dev\n");
  return { t, prod1, prod2, dev, prods: `${prod1}|${prod2}`, snap: join(t, "snap.txt") };
}

const identity = (w, extra) => guard(["-Mode", "Identity", "-App", "KS Test", "-Path", w.dev, "-DevPath", w.dev, "-ProductionPath", w.prods, ...extra]);
const snapshot = (w, prods = w.prods) => guard(["-Mode", "Snapshot", "-ProductionPath", prods, "-SnapshotFile", w.snap]);
const verify = (w) => guard(["-Mode", "Verify", "-SnapshotFile", w.snap]);

test("Identity: the DEV path passes; production, non-DEV and unexpected paths are refused", { skip: skipRun }, () => {
  const w = workspace();
  try {
    const ok = identity(w, []);
    assert.equal(ok.status, 0, ok.out);
    assert.match(ok.out, /0 failed/);

    const asProd = guard(["-Mode", "Identity", "-App", "KS Test", "-Path", w.prod1, "-DevPath", w.prod1, "-ProductionPath", w.prods]);
    assert.equal(asProd.status, 1, "production folder as the DEV path");
    const insideProd = guard(["-Mode", "Identity", "-App", "KS Test", "-Path", join(w.prod1, "sub"), "-DevPath", w.dev, "-ProductionPath", w.prods]);
    assert.equal(insideProd.status, 1, "a path inside production");
    const noDevName = join(w.t, "KS Test");
    mkdirSync(noDevName);
    const notDev = guard(["-Mode", "Identity", "-App", "KS Test", "-Path", noDevName, "-DevPath", noDevName, "-ProductionPath", w.prods]);
    assert.equal(notDev.status, 1, "a path without a DEV part");
    assert.match(notDev.out, /no DEV part/);
    const other = guard(["-Mode", "Identity", "-App", "KS Test", "-Path", noDevName, "-DevPath", w.dev, "-ProductionPath", w.prods]);
    assert.equal(other.status, 1, "not the expected DEV path");
    const missing = join(w.t, "Gone DEV");
    assert.equal(guard(["-Mode", "Identity", "-App", "KS Test", "-Path", missing, "-DevPath", missing, "-ProductionPath", w.prods]).status, 1, "missing path");
    const parentIsProd = guard(["-Mode", "Identity", "-App", "KS Test", "-Path", w.dev, "-DevPath", w.dev, "-ProductionPath", w.t]);
    assert.equal(parentIsProd.status, 1, "DEV path inside a production folder");
    assert.equal(guard(["-Mode", "Identity", "-App", "KS Test", "-Path", w.dev, "-DevPath", w.dev]).status, 2, "no production path is a usage error");
    assert.equal(guard(["-Mode", "Bogus"]).status, 2);
  } finally {
    rmSync(w.t, { recursive: true, force: true });
  }
});

test("Identity: an .exe must carry the DEV product name", { skip: skipRun || !IS_WIN }, () => {
  const w = workspace();
  try {
    const exe = join(w.dev, "app.exe");
    writeFileSync(exe, readFileSync(join(process.env.SystemRoot, "System32", "whoami.exe")));
    const r = guard(["-Mode", "Identity", "-App", "KS Test", "-Path", exe, "-DevPath", exe, "-ProductionPath", w.prods]);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /product name is/);
  } finally {
    rmSync(w.t, { recursive: true, force: true });
  }
});

test("Snapshot and Verify: unchanged passes; one changed, added or removed entry fails", { skip: skipRun }, () => {
  const w = workspace();
  try {
    const absent = join(w.t, "never-created");
    const s = snapshot(w, `${w.prods}|${absent}`);
    assert.equal(s.status, 0, s.out);
    const same = verify(w);
    assert.equal(same.status, 0, same.out);
    assert.match(same.out, /unchanged: .*never-created/);

    // changed: same length, one byte different
    writeFileSync(join(w.prod1, "a.txt"), "alphb\n");
    const changed = verify(w);
    assert.equal(changed.status, 1, changed.out);
    assert.match(changed.out, /CHANGED\s+a\.txt/);
    writeFileSync(join(w.prod1, "a.txt"), "alpha\n");
    assert.equal(verify(w).status, 0, "restored");

    writeFileSync(join(w.prod2, "new.txt"), "x");
    const added = verify(w);
    assert.equal(added.status, 1, added.out);
    assert.match(added.out, /ADDED\s+new\.txt/);
    rmSync(join(w.prod2, "new.txt"));

    mkdirSync(join(w.prod2, "emptydir"));
    assert.equal(verify(w).status, 1, "an added empty folder");
    rmSync(join(w.prod2, "emptydir"), { recursive: true });

    rmSync(join(w.prod1, "sub", "b.bin"));
    const removed = verify(w);
    assert.equal(removed.status, 1, removed.out);
    assert.match(removed.out, /REMOVED\s+sub.b\.bin/);
    writeFileSync(join(w.prod1, "sub", "b.bin"), Buffer.from([1, 2, 3, 4]));

    mkdirSync(absent);
    assert.equal(verify(w).status, 1, "a folder that did not exist before");
    rmSync(absent, { recursive: true });
    assert.equal(verify(w).status, 0, "back to the recorded state");

    rmSync(w.prod2, { recursive: true });
    assert.equal(verify(w).status, 1, "a removed production folder");
  } finally {
    rmSync(w.t, { recursive: true, force: true });
  }
});

test("Verify without a usable snapshot fails; Snapshot of a folder it cannot fully read writes nothing", { skip: skipRun }, () => {
  const w = workspace();
  try {
    assert.equal(verify(w).status, 1, "no snapshot file");
    writeFileSync(w.snap, "garbage\n");
    assert.equal(verify(w).status, 1, "not a snapshot");
    rmSync(w.snap);
    assert.equal(guard(["-Mode", "Snapshot", "-ProductionPath", w.prods]).status, 2, "no -SnapshotFile");
    assert.equal(snapshot(w, join(w.prod1, "a.txt")).status, 1, "a file given as a production folder");
    assert.ok(!existsSync(w.snap), "no snapshot after a failure");
  } finally {
    rmSync(w.t, { recursive: true, force: true });
  }
});

test("an unreadable file fails the snapshot (no access)", { skip: skipRun || IS_WIN || process.getuid?.() === 0 }, () => {
  const w = workspace();
  try {
    const f = join(w.prod1, "locked.txt");
    writeFileSync(f, "secret");
    chmodSync(f, 0o000);
    const s = snapshot(w);
    assert.equal(s.status, 1, s.out);
    assert.match(s.out, /unreadable file: locked\.txt/);
    assert.ok(!existsSync(w.snap));
  } finally {
    try { chmodSync(join(w.prod1, "locked.txt"), 0o600); } catch { /* removed below anyway */ }
    rmSync(w.t, { recursive: true, force: true });
  }
});

test("Windows: a file held without sharing fails the snapshot; \\\\?\\ paths work", { skip: skipRun || !IS_WIN }, async () => {
  const w = workspace();
  let holder;
  try {
    const long = (p) => `\\\\?\\${p}`;
    const viaPrefix = guard(["-Mode", "Identity", "-App", "KS Test", "-Path", long(w.dev), "-DevPath", w.dev, "-ProductionPath", w.prods]);
    assert.equal(viaPrefix.status, 0, viaPrefix.out);
    const prefixedSnap = snapshot(w, `${long(w.prod1)}|${long(w.prod2)}`);
    assert.equal(prefixedSnap.status, 0, prefixedSnap.out);
    assert.equal(verify(w).status, 0);
    rmSync(w.snap);

    const locked = join(w.prod1, "held.txt");
    writeFileSync(locked, "x");
    const hold = `$f = [IO.File]::Open($args[0], 'Open', 'Read', 'None'); Write-Host ready; Start-Sleep -Seconds 60`;
    const script = join(w.t, "hold.ps1");
    writeFileSync(script, hold);
    holder = spawn(SHELL.cmd, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, locked], { stdio: ["ignore", "pipe", "ignore"] });
    await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error("the lock holder did not start")), 30000);
      holder.stdout.on("data", (d) => { if (String(d).includes("ready")) { clearTimeout(timer); res(); } });
      holder.on("error", rej);
    });
    const s = snapshot(w);
    assert.equal(s.status, 1, s.out);
    assert.match(s.out, /unreadable file: held\.txt/);
  } finally {
    if (holder) holder.kill();
    await new Promise((r) => setTimeout(r, 500));
    rmSync(w.t, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
