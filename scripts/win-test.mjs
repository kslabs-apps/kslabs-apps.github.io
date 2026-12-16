#!/usr/bin/env node
/**
 * Safe, deterministic Windows 11 test laptop verification harness (reached by `ssh`; see KS_WIN_HOST and KS_WIN_ACCOUNT below).
 * Avoids OpenSSH `cmd.exe` 8191-char & quoting limits, guarantees `-AllowStartIfOnBatteries`,
 * preserves `KS StreamFlix Server`, and cleans up temporary tasks & installers.
 *
 * The laptop is not named in this repository. The environment says where it is and who runs the tests:
 *   KS_WIN_HOST      the ssh host alias of the laptop (default `win-test`)
 *   KS_WIN_ACCOUNT   the signed-in account as MACHINE\user (no default: the value is in devices.md of the private repository)
 *
 * Subcommands:
 *   node scripts/win-test.mjs doctor
 *   node scripts/win-test.mjs push <local-file> [remote-dir=C:/ks-windows-test/dev]
 *   node scripts/win-test.mjs install-msi <remote-msi-winpath>
 *   node scripts/win-test.mjs uninstall-msi <remote-msi-winpath>
 *   node scripts/win-test.mjs run-ui-task <local-ps1> <status-winpath> [timeout-sec=120] [highest] [-- <script args>...]
 *       (highest: with admin rights, for per-machine MSIs; <script args> are passed on to the script after -RunId and -StatusFile)
 *
 * run-ui-task status contract (AST-008, specs/testing.md "Windows UI tasks"):
 *   The wrapper makes a run ID (crypto.randomUUID) and starts the script in the interactive session as
 *     powershell -File <script> -RunId <id> -StatusFile "<status-winpath>"
 *   The script writes the status file (temp file, then rename). Its LAST non-empty line is the JSON
 *     {"runId":"<id>","result":"PASS"}   or   {"runId":"<id>","result":"FAIL"}
 *   (log lines above it are allowed; the file must be UTF-8, a BOM is tolerated, UTF-16 is UNVERIFIED). The wrapper waits until the task is no longer
 *   running (or the timeout, then stops it), requires LastTaskResult 0, prints the raw status between
 *   KSWT_BEGIN:<id> and KSWT_END:<id> (each line prefixed `RAW: `: callers read the exit code or VERDICT=, never
 *   the raw text), then `VERDICT=<name>` and exits:
 *     0 PASS · 2 FAIL reported · 3 empty or malformed status · 4 run ID mismatch (stale or foreign)
 *     5 timeout or no status file · 6 task failed (LastTaskResult not 0) · 7 UNVERIFIED (unmarked legacy
 *     status: never 0) · 1 usage or transport error (scp and ssh failures always exit 1).
 */

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXIT = Object.freeze({
  PASS: 0,
  ERROR: 1,
  FAIL: 2,
  BAD_STATUS: 3,
  RUN_MISMATCH: 4,
  NO_STATUS: 5,
  TASK_FAILED: 6,
  UNVERIFIED: 7,
});

/** A failure the command line reports as `win-test.mjs: <message>` and a nonzero exit. */
export class UsageError extends Error {
  constructor(message, code = 1) {
    super(message);
    this.exitCode = code;
  }
}

function die(msg) {
  throw new UsageError(msg);
}

/** The ssh host alias of the Windows test laptop (KS_WIN_HOST, default `win-test`). */
export function winHost() {
  const host = process.env.KS_WIN_HOST || 'win-test';
  if (!/^[\w.-]+$/.test(host)) die(`KS_WIN_HOST is not a valid ssh host alias: ${JSON.stringify(host)}`);
  return host;
}

/** The laptop's signed-in account as MACHINE\user (KS_WIN_ACCOUNT). Missing or malformed: an error that says what to set. */
export function winAccount() {
  const account = process.env.KS_WIN_ACCOUNT;
  if (!account) die('KS_WIN_ACCOUNT is not set. Set it to MACHINE\\user of the Windows test laptop (the value is in devices.md of the private repository).');
  if (!/^[\w.-]+\\[\w.-]+$/.test(account)) die(`KS_WIN_ACCOUNT must look like MACHINE\\user, got ${JSON.stringify(account)}`);
  return account;
}

/** The laptop user's temporary folder, with forward slashes (scp) or backslashes (Windows). */
function winTemp(slash = '\\') {
  const user = winAccount().split('\\')[1];
  return ['C:', 'Users', user, 'AppData', 'Local', 'Temp'].join(slash);
}

/** Windows paths go into PowerShell single-quoted strings and cmd.exe lines: refuse what breaks out of them. */
export function assertWinPath(value, what) {
  if (typeof value !== 'string' || !value) die(`${what} is missing`);
  if (/['"\r\n\0]/.test(value)) die(`${what} must not contain quotes or line breaks: ${JSON.stringify(value)}`);
  return value;
}

/**
 * Decides one status file against the run ID. Pure.
 * `raw` is the file's text (null when there is no file). The verdict looks only at the LAST non-empty line.
 * Returns { ok, verdict, code, detail }.
 */
export function evaluateStatus(raw, runId) {
  if (typeof runId !== 'string' || !runId) throw new TypeError('runId must be a non-empty string');
  const bad = (verdict, code, detail) => ({ ok: false, verdict, code, detail });
  if (raw === null || raw === undefined) return bad('MISSING', EXIT.NO_STATUS, 'no status file');
  const lines = String(raw).replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return bad('EMPTY', EXIT.BAD_STATUS, 'the status file is empty');
  const last = lines[lines.length - 1];
  // UTF-8 only: UTF-16 text (what PowerShell 5.1's `>` and Out-File write) decodes with NULs or U+FFFD.
  if (/[\u0000\uFFFD]/.test(last)) return bad('UNVERIFIED', EXIT.UNVERIFIED, 'the status is not UTF-8 text (UTF-16 is not accepted)');
  let obj;
  try {
    obj = JSON.parse(last);
  } catch {
    // Not JSON. A line that starts like JSON is a damaged marker; anything else is a legacy plain-text status.
    if (last.startsWith('{')) return bad('MALFORMED', EXIT.BAD_STATUS, 'the last line is incomplete JSON');
    return bad('UNVERIFIED', EXIT.UNVERIFIED, 'the status carries no run ID (legacy format); not accepted');
  }
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return bad('MALFORMED', EXIT.BAD_STATUS, 'the last line is not a JSON object');
  if (!('runId' in obj)) {
    return bad('UNVERIFIED', EXIT.UNVERIFIED, 'the status carries no run ID (legacy format); not accepted');
  }
  if (typeof obj.runId !== 'string' || typeof obj.result !== 'string') {
    return bad('MALFORMED', EXIT.BAD_STATUS, 'runId and result must be strings');
  }
  if (obj.runId !== runId) return bad('RUN_ID_MISMATCH', EXIT.RUN_MISMATCH, `status is for run ${JSON.stringify(obj.runId)}, expected ${runId}`);
  if (obj.result === 'PASS') return { ok: true, verdict: 'PASS', code: EXIT.PASS, detail: 'the current run reported PASS' };
  if (obj.result === 'FAIL') return bad('FAIL', EXIT.FAIL, 'the current run reported FAIL');
  return bad('MALFORMED', EXIT.BAD_STATUS, `unknown result ${JSON.stringify(obj.result)}`);
}

/**
 * Combines what the remote runner saw with the status verdict. Pure.
 * run = { state: 'DONE'|'TIMEOUT', taskResult: number|null, raw: string|null }
 */
export function finalVerdict(run, runId) {
  const mk = (verdict, code, detail) => ({ ok: code === 0, verdict, code, detail });
  if (run.state === 'TIMEOUT') return mk('TIMEOUT', EXIT.NO_STATUS, 'the task did not finish before the deadline and was stopped');
  if (run.state !== 'DONE') return mk('TRANSPORT_ERROR', EXIT.ERROR, 'the remote runner reported no state');
  const taskFailed = run.taskResult !== 0;
  const taskDetail = `LastTaskResult=${run.taskResult === null ? 'unknown' : run.taskResult}`;
  const s = evaluateStatus(run.raw, runId);
  if (s.ok) return taskFailed ? mk('TASK_FAILED', EXIT.TASK_FAILED, `status says PASS but ${taskDetail}`) : s;
  if (taskFailed && (s.verdict === 'MISSING' || s.verdict === 'EMPTY')) {
    return mk('TASK_FAILED', EXIT.TASK_FAILED, `${taskDetail}, ${s.detail}`);
  }
  return taskFailed ? { ...s, detail: `${s.detail} (${taskDetail})` } : s;
}

const B64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** Reads the runner's KSWT_* lines from ssh's stdout. Pure. */
export function parseRunnerOutput(stdout, runId) {
  const out = { state: null, taskResult: null, raw: null };
  for (const line of String(stdout).split(/\r?\n/)) {
    let m;
    if ((m = /^KSWT_STATE=(DONE|TIMEOUT)$/.exec(line))) out.state = m[1];
    else if ((m = /^KSWT_TASK_RESULT=(-?\d+)$/.exec(line))) out.taskResult = Number(m[1]);
    else if (line === 'KSWT_FILE=missing') out.raw = null;
    else if (line.startsWith(`KSWT_DATA:${runId}:`)) {
      const b64 = line.slice(`KSWT_DATA:${runId}:`.length).trim();
      if (B64.test(b64)) out.raw = Buffer.from(b64, 'base64').toString('utf8');
    }
  }
  return out;
}

function runSync(bin, args, opts = {}) {
  const res = spawnSync(bin, args, { stdio: 'inherit', ...opts });
  if (res.status !== 0) throw new UsageError(`${bin} failed (exit ${res.status ?? 'signal'})`, EXIT.ERROR); // transport errors are always 1, never a verdict code
}

function remoteTemp(prefix) {
  const name = `${prefix}-${process.pid}-${Date.now()}.ps1`;
  return { name, scp: `${winHost()}:${winTemp('/')}/${name}`, win: `${winTemp()}\\${name}` };
}

/** Copies a PowerShell script to the laptop, runs it over ssh, deletes it, returns { status, stdout }. */
function runRemotePsFile(psContent, { capture = false, timeoutMs } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ks-wt-'));
  const localPs = join(dir, 'run.ps1');
  const remote = remoteTemp('ks-wt');
  try {
    writeFileSync(localPs, psContent, 'utf8');
    runSync('scp', [localPs, remote.scp]);
    const res = spawnSync(
      'ssh',
      [winHost(), `powershell -NoProfile -ExecutionPolicy Bypass -File ${remote.win}`],
      capture
        ? { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', timeout: timeoutMs }
        : { stdio: 'inherit' },
    );
    spawnSync('ssh', [winHost(), `cmd /c del /f /q ${remote.win} 2>nul`], { stdio: 'ignore' });
    if (capture) return { status: res.status, stdout: res.stdout || '' };
    if (res.status !== 0) throw new UsageError(`remote script failed (exit ${res.status ?? 'signal'})`, EXIT.ERROR);
    return { status: 0, stdout: '' };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const RESERVED = /^-(runid|statusfile)$/i;

/** Extra arguments for the script, as text for the task's command line: refused if they could break out of it. */
export function scriptArgs(args) {
  return args.map((a) => {
    assertWinPath(a, 'script argument');
    if (RESERVED.test(a)) die(`${a} is set by the wrapper and cannot be passed as a script argument`);
    return /\s/.test(a) ? ` "${a}"` : ` ${a}`;
  }).join('');
}

/** The status path must be an absolute drive-letter path: the task runs in another working folder. */
export function assertStatusPath(value) {
  assertWinPath(value, 'status path');
  if (!/^[A-Za-z]:[\\/]/.test(value)) die(`the status path must be absolute with a drive letter (C:\\...), got ${JSON.stringify(value)}`);
  return value;
}

/** The PowerShell that registers, starts, waits for and removes the interactive task. ASCII only. */
export function buildRunnerScript({ runId, taskName, remoteScriptWin, statusWinPath, timeoutSec, highest = false, extraArgs = [], account = winAccount() }) {
  if (!/^[\w.-]+\\[\w.-]+$/.test(account)) die(`the account must look like MACHINE\\user, got ${JSON.stringify(account)}`);
  for (const [v, w] of [[remoteScriptWin, 'script path'], [statusWinPath, 'status path']]) assertWinPath(v, w);
  const extra = scriptArgs(extraArgs);
  if (!/^[0-9a-f-]{36}$/.test(runId)) die('run ID must be a UUID');
  return `$ErrorActionPreference = 'Stop'
$status = '${statusWinPath}'
$task = '${taskName}'
Remove-Item -Force -ErrorAction SilentlyContinue -LiteralPath $status
$act = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "${remoteScriptWin}" -RunId ${runId} -StatusFile "${statusWinPath}"${extra}'
$pr = New-ScheduledTaskPrincipal -UserId '${account}' -LogonType Interactive${highest ? ' -RunLevel Highest' : ''}
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $task -Action $act -Principal $pr -Settings $set -Force | Out-Null
$state = 'TIMEOUT'
$result = 'none'
try {
  Start-ScheduledTask -TaskName $task
  $deadline = (Get-Date).AddSeconds(${timeoutSec})
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 500
    $t = Get-ScheduledTask -TaskName $task
    $i = Get-ScheduledTaskInfo -TaskName $task
    # 267009 = running, 267011 = not run yet
    if ($t.State -ne 'Running' -and $i.LastTaskResult -ne 267009 -and $i.LastTaskResult -ne 267011) { $state = 'DONE'; $result = [string]$i.LastTaskResult; break }
  }
  Write-Output ('KSWT_STATE=' + $state)
  Write-Output ('KSWT_TASK_RESULT=' + $result)
  if ($state -eq 'DONE') {
    if (Test-Path -LiteralPath $status) {
      $bytes = [System.IO.File]::ReadAllBytes($status)
      Write-Output ('KSWT_DATA:${runId}:' + [Convert]::ToBase64String($bytes))
    } else {
      Write-Output 'KSWT_FILE=missing'
    }
  }
} finally {
  # a task that did not end normally (timeout, or an error above) is stopped before it is removed
  if ($state -ne 'DONE') { Stop-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue }
  Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
  Remove-Item -Force -ErrorAction SilentlyContinue -LiteralPath '${remoteScriptWin}'
}
`;
}

function parseTimeout(raw) {
  if (!/^\d+$/.test(String(raw)) || Number(raw) < 1 || Number(raw) > 7200) die(`timeout-sec must be a whole number from 1 to 7200, got ${JSON.stringify(raw)}`);
  return Number(raw);
}

/** Runs one UI task and returns { runId, ...verdict }. Prints the evidence. */
export function runUiTask(argv, { runId = randomUUID() } = {}) {
  const dash = argv.indexOf('--');
  const [localPs, statusWinPath, timeoutSecRaw = '120', runLevel = ''] = dash === -1 ? argv : argv.slice(0, dash);
  const extraArgs = dash === -1 ? [] : argv.slice(dash + 1);
  if (!localPs || !existsSync(localPs) || !statusWinPath) {
    die('usage: win-test.mjs run-ui-task <local-ps1> <status-winpath> [timeout-sec] [highest] [-- <script args>...]');
  }
  assertStatusPath(statusWinPath);
  scriptArgs(extraArgs); // refuse before anything is sent
  if (runLevel && runLevel !== 'highest') die(`unknown option ${JSON.stringify(runLevel)} (only "highest")`);
  const timeoutSec = parseTimeout(timeoutSecRaw);
  const remoteScript = remoteTemp('ks-ui');
  const script = buildRunnerScript({
    runId,
    taskName: `KS-Session1-${Date.now()}`,
    remoteScriptWin: remoteScript.win,
    statusWinPath,
    timeoutSec,
    highest: runLevel === 'highest',
    extraArgs,
  });
  runSync('scp', [localPs, remoteScript.scp]);
  let run;
  try {
    run = runRemotePsFile(script, { capture: true, timeoutMs: (timeoutSec + 90) * 1000 });
  } finally {
    spawnSync('ssh', [winHost(), `cmd /c del /f /q ${remoteScript.win} 2>nul`], { stdio: 'ignore' });
  }
  console.log(`RUN_ID=${runId}`);
  let verdict;
  if (run.status !== 0) {
    verdict = { ok: false, verdict: 'TRANSPORT_ERROR', code: EXIT.ERROR, detail: `ssh exited ${run.status ?? 'by signal or timeout'}; the task may still exist: run \`doctor\`` };
  } else {
    const parsed = parseRunnerOutput(run.stdout, runId);
    verdict = finalVerdict(parsed, runId);
    if (parsed.raw !== null) {
      const raw = parsed.raw.replace(/^\uFEFF/, '').replace(/\r?\n$/, '');
      console.log(`KSWT_BEGIN:${runId}\n${raw.split(/\r?\n/).map((l) => `RAW: ${l}`).join('\n')}\nKSWT_END:${runId}`);
    }
    console.log(`TASK_RESULT=${parsed.taskResult ?? 'none'} STATE=${parsed.state ?? 'none'}`);
  }
  console.log(`VERDICT=${verdict.verdict} EXIT=${verdict.code} (${verdict.detail})`);
  if (verdict.verdict === 'UNVERIFIED') console.log('UNVERIFIED: the script must write {"runId":"<-RunId>","result":"PASS"} as its last status line.');
  return { runId, ...verdict };
}

/** Runs the command line. Returns the exit code. */
export function main(argv) {
  const [cmd, ...rest] = argv;
  switch (cmd) {
    case 'doctor': {
      runRemotePsFile(`
$ErrorActionPreference = 'Stop'
Write-Output ("HOST=" + $env:COMPUTERNAME + " USER=" + $env:USERNAME)
$batt = (Get-CimInstance -ClassName Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1)
if ($batt) { Write-Output ("BATTERY=" + $batt.EstimatedChargeRemaining + "% Status=" + $batt.BatteryStatus) }
$sf = Get-Process | Where-Object { $_.Path -eq 'C:\\Program Files\\KS StreamFlix Server\\KS StreamFlix Server.exe' } | Select-Object -First 1
Write-Output ("STREAMFLIX_SERVER_RUNNING=" + ($null -ne $sf))
$stale = Get-ScheduledTask -TaskName 'KS-*' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty TaskName
Write-Output ("STALE_KS_TASKS=" + (($stale -join ',') -replace '^$', 'none'))
`);
      return 0;
    }
    case 'push': {
      const [localFile, remoteDir = 'C:/ks-windows-test/dev'] = rest;
      if (!localFile || !existsSync(localFile)) die(`missing local file: ${localFile}`);
      assertWinPath(remoteDir, 'remote directory');
      assertWinPath(basename(localFile), 'file name');
      const winDir = remoteDir.replaceAll('/', '\\');
      runSync('ssh', [winHost(), `cmd /c mkdir "${winDir}" 2>nul & exit /b 0`]);
      runSync('scp', [localFile, `${winHost()}:${remoteDir}/`]);
      const remoteWin = `${winDir}\\${basename(localFile)}`;
      runRemotePsFile(`Write-Output ("WIN_SHA256=" + (Get-FileHash -Algorithm SHA256 '${remoteWin}').Hash.ToLowerInvariant())`);
      return 0;
    }
    case 'install-msi':
    case 'uninstall-msi': {
      const [remoteMsi] = rest;
      if (!remoteMsi) die(`usage: win-test.mjs ${cmd} <remote-msi-winpath>`);
      assertWinPath(remoteMsi, 'MSI path');
      const flag = cmd === 'install-msi' ? '/i' : '/x';
      runRemotePsFile(`
$ErrorActionPreference = 'Stop'
$log = '${winTemp()}\\ks-msi-${cmd}.log'
$p = Start-Process msiexec.exe -ArgumentList @('${flag}', '${remoteMsi}', '/qn', '/norestart', '/l*v', $log) -Wait -PassThru
Write-Output ("MSI_EXIT=" + $p.ExitCode)
if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 3010) {
  if (Test-Path $log) { Get-Content $log -Tail 40 }
  exit $p.ExitCode
}
Remove-Item -Force -ErrorAction SilentlyContinue $log
`);
      return 0;
    }
    case 'run-ui-task':
      return runUiTask(rest).code;
    default:
      die('usage: node scripts/win-test.mjs <doctor|push|install-msi|uninstall-msi|run-ui-task> ...');
  }
}

// Runs only as a command, never when a test imports this file.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(`win-test.mjs: ${e.message}`);
    process.exit(e.exitCode);
  }
}
