#!/usr/bin/env node
/**
 * PowerShell parse check (AST-014): the scripts the Windows wrapper generates and sends to the laptop, and any
 * producer scripts named on the command line, are parsed with PowerShell's own parser (nothing is run).
 *
 *   node scripts/ps-parse.mjs [--require] [--shell <pwsh|powershell|powershell.exe>] [<extra .ps1 files>...]
 *
 * Without --require, a machine with no PowerShell exits 0 and says so; with it, that is a failure (CI uses it).
 * The producers live in the app repositories, so a run inside this repository's CI checks the generated scripts
 * only; on the owner's Mac, pass `ks-jaiplayer/scripts/windows/jp-checks.ps1` and the other producers.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, realpathSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRunnerScript } from "./win-test.mjs";

const PARSER = `$bad = 0
foreach ($f in $args) {
  $tokens = $null; $errors = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$tokens, [ref]$errors)
  if ($errors.Count -gt 0) {
    $bad++
    foreach ($e in $errors) { Write-Output ("PARSE ERROR " + $f + ":" + $e.Extent.StartLineNumber + ": " + $e.Message) }
  } else { Write-Output ("parsed ok: " + $f) }
}
if ($bad -gt 0) { exit 1 }
`;

/** The first PowerShell found: the one asked for, else pwsh, else Windows PowerShell. Returns the command or null. */
export function findPowerShell(preferred) {
  const candidates = preferred ? [preferred] : ["pwsh", "powershell", "powershell.exe"];
  for (const c of candidates) {
    const r = spawnSync(c, ["-NoProfile", "-NonInteractive", "-Command", "$PSVersionTable.PSVersion.ToString()"], { encoding: "utf8" });
    if (r.status === 0) return { cmd: c, version: r.stdout.trim() };
  }
  return null;
}

/** The runner script in each shape the wrapper can send (plain, elevated, with script arguments). */
export function generatedScripts() {
  const base = { runId: "00000000-0000-4000-8000-000000000000", taskName: "KS-Session1-1", account: "TESTPC\\tester", remoteScriptWin: "C:\\Users\\tester\\AppData\\Local\\Temp\\ks-ui-1-1.ps1", statusWinPath: "C:\\ks-windows-test\\status.txt", timeoutSec: 30 };
  return {
    plain: buildRunnerScript(base),
    highest: buildRunnerScript({ ...base, highest: true }),
    "script arguments": buildRunnerScript({ ...base, extraArgs: ["-Msi", "C:\\ks windows test\\a.msi", "-Media", "C:\\m.mp4"] }),
  };
}

/** Parse files with PowerShell's parser. Returns { ok, output }. */
export function parseFiles(shell, files) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "ks-ps-parse-"));
  try {
    const parser = join(dir, "parse.ps1");
    writeFileSync(parser, PARSER);
    const r = spawnSync(shell.cmd, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", parser, ...files], { encoding: "utf8" });
    return { ok: r.status === 0, output: `${r.stdout}${r.stderr}`.trim() };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

export function main(argv) {
  const require = argv.includes("--require");
  const i = argv.indexOf("--shell");
  const preferred = i === -1 ? null : argv[i + 1];
  const extra = argv.filter((a, k) => !a.startsWith("--") && (i === -1 || k !== i + 1));
  for (const f of extra) if (!existsSync(f)) { console.error(`no such file: ${f}`); return 1; }
  const shell = findPowerShell(preferred);
  if (!shell) {
    console.log("no PowerShell found: the parse check was skipped");
    return require ? 1 : 0;
  }
  console.log(`PowerShell ${shell.cmd} ${shell.version}`);
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "ks-ps-gen-"));
  try {
    const files = [...extra];
    for (const [label, text] of Object.entries(generatedScripts())) {
      const f = join(dir, `${label.replace(/\W+/g, "-")}.ps1`);
      writeFileSync(f, text);
      files.push(f);
    }
    const res = parseFiles(shell, files);
    console.log(res.output);
    return res.ok ? 0 : 1;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
