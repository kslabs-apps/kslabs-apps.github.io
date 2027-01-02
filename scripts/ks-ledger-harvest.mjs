#!/usr/bin/env node
/**
 * Spec 96 zero-network local issue ledger harvester.
 *
 * Collects `fault-journal.jsonl` (auto-caught telemetry, D113/D114) and
 * `user-notes.jsonl` (1-tap offline user notes) from:
 *   - local Mac ledger directories (`--local-dir <dir>`, repeatable)
 *   - optional Windows host via local SSH (`--win-host <host>`)
 *   - optional Android/TV device via ADB wrapped in `scripts/ks-lock.sh --nonblock`
 *     (`--adb`, `--adb-serial <serial>`, `--lock-name <name>`)
 *
 * Defaults to `--dry-run`. With `--apply`, writes new entries to the target
 * `specs/issues.md` FIRST, and marks harvested `user-notes.jsonl` entries
 * `status: "harvested"` ONLY after the `specs/issues.md` write succeeds.
 *
 * Security: strict path containment and symlink rejection on every local read
 * and write path component. Never follows symlinks or writes outside targetRoot.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { entries as registryEntries, loadRegistry } from "./registry.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_LOCK_SCRIPT = join(SCRIPT_DIR, "ks-lock.sh");
export const FAULT_JOURNAL_FILE = "fault-journal.jsonl";
export const USER_NOTES_FILE = "user-notes.jsonl";
export const LOCK_BUSY_EXIT_CODE = 75;
const NO_LEDGER_MARKER = "<<<NO_LEDGER_ACCESSIBLE>>>";
const INACCESSIBLE_PATTERN = /permission denied|not debuggable|run-as:|no such file|inaccessible|operation not permitted/i;

const P0_LEVELS = new Set(["p0", "critical", "blocker"]);
const P0_KINDS = new Set(["crash", "data-integrity", "data_integrity", "security", "p0"]);

/** Error thrown when a path escapes its allowed root or traverses a symlink. */
export class PathSecurityError extends Error {
  constructor(message) {
    super(message);
    this.name = "PathSecurityError";
  }
}

/**
 * Validate that `candidatePath` stays strictly inside `rootDir` and that
 * no path component from `rootDir` to `candidatePath` (inclusive of existing
 * leaf) is a symlink.
 *
 * Returns the normalized absolute path inside `rootDir`.
 */
export function assertContainedNoSymlink(rootDir, candidatePath, { mustExist = false } = {}) {
  if (typeof rootDir !== "string" || !rootDir || rootDir.includes("\0")) {
    throw new PathSecurityError("Invalid root directory path");
  }
  if (typeof candidatePath !== "string" || !candidatePath || candidatePath.includes("\0")) {
    throw new PathSecurityError("Invalid candidate path");
  }

  const absRoot = resolve(rootDir);
  if (!existsSync(absRoot)) {
    throw new PathSecurityError(`Root directory does not exist: ${absRoot}`);
  }
  const rootLstat = lstatSync(absRoot);
  if (rootLstat.isSymbolicLink()) {
    throw new PathSecurityError(`Root directory must not be a symlink: ${absRoot}`);
  }
  if (!rootLstat.isDirectory()) {
    throw new PathSecurityError(`Root path is not a directory: ${absRoot}`);
  }

  const realRoot = realpathSync(absRoot);
  const absCandidate = isAbsolute(candidatePath) ? resolve(candidatePath) : resolve(absRoot, candidatePath);

  let walkRoot = absRoot;
  let relFromRoot = relative(absRoot, absCandidate);
  if (relFromRoot === ".." || relFromRoot.startsWith(`..${sep}`) || isAbsolute(relFromRoot)) {
    const relFromRealRoot = relative(realRoot, absCandidate);
    if (relFromRealRoot === ".." || relFromRealRoot.startsWith(`..${sep}`) || isAbsolute(relFromRealRoot)) {
      throw new PathSecurityError(`Path escapes allowed root: ${candidatePath}`);
    }
    walkRoot = realRoot;
    relFromRoot = relFromRealRoot;
  }

  // Walk every component from walkRoot down to absCandidate checking for symlinks.
  const parts = relFromRoot ? relFromRoot.split(sep).filter(Boolean) : [];
  let cursor = walkRoot;
  for (const part of parts) {
    if (part === "." || part === "..") {
      throw new PathSecurityError(`Disallowed traversal segment in path: ${candidatePath}`);
    }
    cursor = join(cursor, part);
    let st;
    try {
      st = lstatSync(cursor);
    } catch (err) {
      if (err && err.code === "ENOENT") {
        if (mustExist) {
          throw new PathSecurityError(`Path does not exist: ${cursor}`);
        }
        // Remaining segments do not exist yet; containment is already verified.
        return join(realRoot, ...parts);
      }
      throw err;
    }
    if (st.isSymbolicLink()) {
      throw new PathSecurityError(`Symlink rejected: ${cursor}`);
    }
  }

  const finalReal = realpathSync(absCandidate);
  const relFromReal = relative(realRoot, finalReal);
  if (relFromReal === ".." || relFromReal.startsWith(`..${sep}`) || isAbsolute(relFromReal)) {
    throw new PathSecurityError(`Resolved path escapes allowed root: ${candidatePath}`);
  }
  return finalReal;
}

/**
 * Atomic write with strict containment and symlink rejection on the target
 * path and its parent directory.
 */
function atomicWriteContained(rootDir, targetPath, content) {
  const safeTarget = assertContainedNoSymlink(rootDir, targetPath, { mustExist: false });
  const parentDir = dirname(safeTarget);
  mkdirSync(parentDir, { recursive: true });
  // Re-verify parent and target after mkdirSync in case anything changed.
  assertContainedNoSymlink(rootDir, parentDir, { mustExist: true });
  assertContainedNoSymlink(rootDir, safeTarget, { mustExist: false });

  const tmpName = `.ks-harvest-${process.pid}-${randomBytes(6).toString("hex")}.tmp`;
  const tmpPath = join(parentDir, tmpName);
  assertContainedNoSymlink(rootDir, tmpPath, { mustExist: false });
  try {
    writeFileSync(tmpPath, content, { encoding: "utf8", flag: "wx" });
    renameSync(tmpPath, safeTarget);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // ignore cleanup errors
    }
    throw err;
  }
  return safeTarget;
}

/** Determine whether a ledger entry belongs in the P0 fast lane. */
export function isP0Entry(entry) {
  if (!entry || typeof entry !== "object") return false;
  const level = String(entry.priority ?? entry.severity ?? "").trim().toLowerCase();
  if (P0_LEVELS.has(level)) return true;

  const kind = String(entry.kind ?? entry.type ?? entry.category ?? "").trim().toLowerCase();
  if (P0_KINDS.has(kind)) return true;

  if (Array.isArray(entry.tags)) {
    for (const tag of entry.tags) {
      const norm = String(tag ?? "").trim().toLowerCase();
      if (P0_LEVELS.has(norm) || P0_KINDS.has(norm)) return true;
    }
  }
  return false;
}

/** Parse JSONL text, keeping raw lines and line indices for safe rewriting. */
export function parseJsonl(text) {
  const records = [];
  const rawLines = text === "" ? [] : text.split(/\r?\n/);
  let malformedLines = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const data = JSON.parse(trimmed);
      if (data && typeof data === "object" && !Array.isArray(data)) {
        records.push({ lineIndex: i, data });
      } else {
        malformedLines += 1;
      }
    } catch {
      malformedLines += 1;
    }
  }

  return { records, rawLines, malformedLines };
}

function stableNoteKey(note) {
  if (note.id) return String(note.id);
  const ts = String(note.ts ?? note.timestamp ?? note.createdAt ?? "");
  const app = String(note.app ?? "");
  const msg = String(note.text ?? note.note ?? note.message ?? note.summary ?? "");
  return `${app}|${ts}|${msg}`;
}

function toEpochSeconds(ts) {
  if (typeof ts === "number" && Number.isFinite(ts)) {
    return ts >= 1e12 ? Math.floor(ts / 1000) : Math.floor(ts);
  }
  const parsed = Date.parse(String(ts));
  if (Number.isFinite(parsed)) return Math.floor(parsed / 1000);
  return Math.floor(Date.now() / 1000);
}

function defaultExec(cmd, args, options = {}) {
  return spawnSync(cmd, args, {
    encoding: "utf8",
    timeout: options.timeoutMs ?? 15000,
    maxBuffer: 8 * 1024 * 1024,
  });
}

function readLocalLedgerDir(dir, allowedRoot) {
  const root = allowedRoot ?? dir;
  const safeDir = assertContainedNoSymlink(root, dir, { mustExist: true });
  const faultPath = join(safeDir, FAULT_JOURNAL_FILE);
  const notesPath = join(safeDir, USER_NOTES_FILE);

  let faultText = "";
  let notesText = "";
  let safeNotesPath = null;

  if (existsSync(faultPath)) {
    const safeFault = assertContainedNoSymlink(root, faultPath, { mustExist: true });
    faultText = readFileSync(safeFault, "utf8");
  }
  if (existsSync(notesPath)) {
    safeNotesPath = assertContainedNoSymlink(root, notesPath, { mustExist: true });
    notesText = readFileSync(safeNotesPath, "utf8");
  }

  return {
    source: `local:${safeDir}`,
    status: "ok",
    faultText,
    notesText,
    notesPath: safeNotesPath,
    notesRoot: root,
  };
}

function readRemoteWinHost(winHost, winLedgerDir, execFn) {
  if (!/^[A-Za-z0-9._@-]+$/.test(winHost)) {
    return {
      source: `win:${winHost}`,
      status: "skipped-error",
      reason: "Invalid SSH host name",
      faultText: "",
      notesText: "",
    };
  }
  let dirExpr;
  if (!winLedgerDir) {
    dirExpr = `(Join-Path $env:LOCALAPPDATA 'KSLabs\\ledger')`;
  } else if (winLedgerDir.startsWith("$env:LOCALAPPDATA\\")) {
    const rest = winLedgerDir.slice("$env:LOCALAPPDATA\\".length).replace(/'/g, "''");
    dirExpr = `(Join-Path $env:LOCALAPPDATA '${rest}')`;
  } else {
    dirExpr = `'${winLedgerDir.replace(/'/g, "''")}'`;
  }
  const ps = [
    "$ErrorActionPreference='SilentlyContinue'",
    `$d=${dirExpr}`,
    `if (Test-Path (Join-Path $d '${FAULT_JOURNAL_FILE}')) { Write-Output '<<<FAULT>>>'; Get-Content -Raw (Join-Path $d '${FAULT_JOURNAL_FILE}') }`,
    `if (Test-Path (Join-Path $d '${USER_NOTES_FILE}')) { Write-Output '<<<NOTES>>>'; Get-Content -Raw (Join-Path $d '${USER_NOTES_FILE}') }`,
  ].join("; ");

  const res = execFn("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=5", winHost, "powershell", "-NoProfile", "-Command", ps]);
  if (res.error || res.status !== 0) {
    return {
      source: `win:${winHost}`,
      status: "skipped-offline",
      reason: res.error?.message || (res.stderr || "").trim() || `exit ${res.status}`,
      faultText: "",
      notesText: "",
    };
  }

  const out = String(res.stdout ?? "");
  const faultIdx = out.indexOf("<<<FAULT>>>");
  const notesIdx = out.indexOf("<<<NOTES>>>");

  let faultText = "";
  let notesText = "";
  if (faultIdx !== -1) {
    const end = notesIdx !== -1 && notesIdx > faultIdx ? notesIdx : out.length;
    faultText = out.slice(faultIdx + "<<<FAULT>>>".length, end).trim();
  }
  if (notesIdx !== -1) {
    notesText = out.slice(notesIdx + "<<<NOTES>>>".length).trim();
  }

  return { source: `win:${winHost}`, status: "ok", faultText, notesText };
}

export function isSafeAdbRemoteDir(remoteDir) {
  if (typeof remoteDir !== "string" || !/^\/[A-Za-z0-9._/-]+$/.test(remoteDir)) return false;
  return !remoteDir.split("/").some((seg) => seg === "..");
}

function parseExportRecords(rawText) {
  const trimmed = rawText.trim();
  const faults = [];
  const notes = [];
  let malformedLines = 0;
  if (!trimmed) return { faults, notes, malformedLines };

  const classifyEntry = (entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      malformedLines += 1;
      return;
    }
    const ledgerHint = String(entry.ledger ?? entry.file ?? "").toLowerCase();
    const looksLikeNote =
      ledgerHint === USER_NOTES_FILE ||
      ledgerHint === "user-notes" ||
      entry.text !== undefined ||
      entry.note !== undefined ||
      entry.message !== undefined ||
      entry.summary !== undefined ||
      entry.id !== undefined;
    const looksLikeFault =
      ledgerHint === FAULT_JOURNAL_FILE ||
      ledgerHint === "fault-journal" ||
      entry.eventCode !== undefined ||
      entry.code !== undefined ||
      entry.event !== undefined;
    if (looksLikeNote) notes.push(entry);
    else if (looksLikeFault) faults.push(entry);
    else notes.push(entry);
  };

  const ingestArray = (arr, target) => {
    for (const item of arr) {
      if (item && typeof item === "object" && !Array.isArray(item)) target.push(item);
      else malformedLines += 1;
    }
  };

  // Support SAF JSON bundles (object with known bundle keys or JSON array).
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    let parsedJson = null;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch {
      parsedJson = null;
    }
    if (Array.isArray(parsedJson)) {
      for (const item of parsedJson) classifyEntry(item);
      return { faults, notes, malformedLines };
    }
    if (parsedJson && typeof parsedJson === "object") {
      const bundleKeys = ["faults", "faultJournal", "fault_journal", "notes", "userNotes", "user_notes", "entries", "files"];
      if (bundleKeys.some((k) => k in parsedJson)) {
        for (const k of ["faults", "faultJournal", "fault_journal"]) {
          if (Array.isArray(parsedJson[k])) ingestArray(parsedJson[k], faults);
        }
        for (const k of ["notes", "userNotes", "user_notes"]) {
          if (Array.isArray(parsedJson[k])) ingestArray(parsedJson[k], notes);
        }
        if (Array.isArray(parsedJson.entries)) {
          for (const item of parsedJson.entries) classifyEntry(item);
        }
        if (parsedJson.files && typeof parsedJson.files === "object" && !Array.isArray(parsedJson.files)) {
          for (const [name, content] of Object.entries(parsedJson.files)) {
            const target = name.includes("fault") ? faults : name.includes("note") ? notes : null;
            if (typeof content === "string") {
              const p = parseJsonl(content);
              malformedLines += p.malformedLines;
              for (const rec of p.records) {
                if (target) target.push(rec.data);
                else classifyEntry(rec.data);
              }
            } else if (Array.isArray(content)) {
              for (const item of content) {
                if (target) ingestArray([item], target);
                else classifyEntry(item);
              }
            }
          }
        }
        return { faults, notes, malformedLines };
      }
    }
  }

  // Fallback: JSONL export (single-line or multi-line).
  const parsed = parseJsonl(rawText);
  malformedLines += parsed.malformedLines;
  for (const rec of parsed.records) classifyEntry(rec.data);
  return { faults, notes, malformedLines };
}

function readImportExportFile(filePath, allowedRoot) {
  const absFile = resolve(filePath);
  const root = allowedRoot ?? dirname(absFile);
  const safePath = assertContainedNoSymlink(root, filePath, { mustExist: true });
  const st = lstatSync(safePath);
  if (!st.isFile()) {
    throw new PathSecurityError(`Import export path is not a regular file: ${safePath}`);
  }
  const rawText = readFileSync(safePath, "utf8");
  const { faults, notes, malformedLines } = parseExportRecords(rawText);
  return {
    source: `export:${safePath}`,
    status: "ok",
    faults,
    notes,
    malformedLines,
  };
}

function readAdbLedger({ adbSerial, lockName, lockScript, adbRemoteDir, execFn }) {
  const safeLockName = (lockName || (adbSerial ? `adb-${adbSerial}` : "pixel")).replace(/[^A-Za-z0-9_.-]/g, "_");
  const remoteDir = adbRemoteDir || "/sdcard/Android/data/com.ks/files/ledger";
  if (!isSafeAdbRemoteDir(remoteDir)) {
    return {
      source: `adb:${safeLockName}`,
      status: "skipped-error",
      reason: `Unsafe adbRemoteDir rejected: ${remoteDir}`,
      faultText: "",
      notesText: "",
    };
  }
  const adbArgs = [];
  if (adbSerial) adbArgs.push("-s", adbSerial);
  adbArgs.push(
    "shell",
    [
      `if [ ! -d "${remoteDir}" ]; then echo "${NO_LEDGER_MARKER}missing";`,
      `elif [ ! -r "${remoteDir}" ] || [ ! -x "${remoteDir}" ]; then echo "${NO_LEDGER_MARKER}inaccessible";`,
      `else found=0;`,
      `for f in ${FAULT_JOURNAL_FILE} ${USER_NOTES_FILE}; do`,
      `if [ -f "${remoteDir}/$f" ]; then`,
      `if [ -r "${remoteDir}/$f" ]; then echo "<<<$f>>>"; cat "${remoteDir}/$f" && found=1 || echo "${NO_LEDGER_MARKER}read-failed:$f";`,
      `else echo "${NO_LEDGER_MARKER}permission-denied:$f"; fi;`,
      `fi; done;`,
      `if [ "$found" -eq 0 ]; then echo "${NO_LEDGER_MARKER}no-ledger-files"; fi; fi`,
    ].join(" "),
  );

  const res = execFn(lockScript, ["--device", safeLockName, "--nonblock", "--", "adb", ...adbArgs]);
  if (res.error) {
    return {
      source: `adb:${safeLockName}`,
      status: "skipped-error",
      reason: res.error.message,
      faultText: "",
      notesText: "",
    };
  }
  if (res.status === LOCK_BUSY_EXIT_CODE) {
    return {
      source: `adb:${safeLockName}`,
      status: "skipped-busy",
      reason: `Device lock busy (${safeLockName})`,
      faultText: "",
      notesText: "",
    };
  }

  const out = String(res.stdout ?? "");
  const err = String(res.stderr ?? "").trim();
  const markerIdx = out.indexOf(NO_LEDGER_MARKER);
  const markerReason =
    markerIdx !== -1 ? out.slice(markerIdx + NO_LEDGER_MARKER.length).split(/\r?\n/, 1)[0].trim() : "";

  if (res.status !== 0) {
    if (markerIdx !== -1 || INACCESSIBLE_PATTERN.test(err) || INACCESSIBLE_PATTERN.test(out)) {
      return {
        source: `adb:${safeLockName}`,
        status: "no-ledger-accessible",
        reason: markerReason || err || `Android ledger inaccessible (exit ${res.status})`,
        faultText: "",
        notesText: "",
      };
    }
    return {
      source: `adb:${safeLockName}`,
      status: "skipped-offline",
      reason: err || `exit ${res.status}`,
      faultText: "",
      notesText: "",
    };
  }

  const faultTag = `<<<${FAULT_JOURNAL_FILE}>>>`;
  const notesTag = `<<<${USER_NOTES_FILE}>>>`;
  const faultIdx = out.indexOf(faultTag);
  const notesIdx = out.indexOf(notesTag);

  if (markerIdx !== -1 || (faultIdx === -1 && notesIdx === -1)) {
    return {
      source: `adb:${safeLockName}`,
      status: "no-ledger-accessible",
      reason: markerReason || err || `No accessible ledger at ${remoteDir} (use app SAF export + --import-export)`,
      faultText: "",
      notesText: "",
    };
  }

  let faultText = "";
  let notesText = "";
  if (faultIdx !== -1) {
    const end = notesIdx !== -1 && notesIdx > faultIdx ? notesIdx : out.length;
    faultText = out.slice(faultIdx + faultTag.length, end).trim();
  }
  if (notesIdx !== -1) {
    notesText = out.slice(notesIdx + notesTag.length).trim();
  }

  return { source: `adb:${safeLockName}`, status: "ok", faultText, notesText };
}

function escapeCell(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function formatDate(ts) {
  if (typeof ts === "string" && /^\d{4}-\d{2}-\d{2}/.test(ts)) return ts.slice(0, 10);
  if (typeof ts === "number" && Number.isFinite(ts)) {
    const ms = ts >= 1e12 ? ts : ts * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function resolvePrefix(appId, registry) {
  if (!registry || !appId) return "KS";
  const all = registryEntries(registry);
  const hit = all.find((e) => e.id === appId || e.name === appId);
  return hit?.issuePrefix || "KS";
}

function nextIssueNumber(markdown, prefix) {
  const re = new RegExp(`\\|\\s*${prefix}-(\\d+)\\s*\\|`, "g");
  let max = 0;
  for (const m of markdown.matchAll(re)) {
    const n = Number.parseInt(m[1], 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

function insertRowsIntoIssuesMd(existingMd, newRows) {
  if (newRows.length === 0) return existingMd;
  const headerRe = /^\|[^\n]*\|\s*\n\|(?:\s*:?-+:?\s*\|)+\s*\n/m;
  const match = headerRe.exec(existingMd);
  const block = `${newRows.join("\n")}\n`;
  if (match) {
    const insertAt = match.index + match[0].length;
    return existingMd.slice(0, insertAt) + block + existingMd.slice(insertAt);
  }
  const base = existingMd.trimEnd();
  const tableHeader = [
    "# Issues",
    "",
    "| ID | Found | Platform | Issue | Status | Fixed in | Test |",
    "|---|---|---|---|---|---|---|",
    "",
  ].join("\n");
  return base ? `${base}\n\n${tableHeader}${block}` : `${tableHeader}${block}`;
}

function markNotesHarvested(parsed, harvestedLineIndices, harvestedAt) {
  const harvestedAtSecs = toEpochSeconds(harvestedAt);
  const lines = [...parsed.rawLines];
  for (const idx of harvestedLineIndices) {
    const rec = parsed.records.find((r) => r.lineIndex === idx);
    if (!rec) continue;
    const updated = { ...rec.data, status: "harvested", harvested_at: harvestedAtSecs };
    lines[idx] = JSON.stringify(updated);
  }
  return `${lines.join("\n")}${lines.length > 0 && !lines[lines.length - 1].endsWith("\n") ? "\n" : ""}`;
}

/**
 * Core harvest function exported for direct unit testing.
 */
export function harvestLedgers(options = {}) {
  const {
    localDirs = [],
    allowedLocalRoots = [],
    importExports = [],
    allowedImportRoots = [],
    winHost = null,
    winLedgerDir = null,
    adb = false,
    adbSerial = null,
    lockName = null,
    lockScript = DEFAULT_LOCK_SCRIPT,
    adbRemoteDir = null,
    apply = false,
    targetRoot = process.cwd(),
    issuesFile = "specs/issues.md",
    registry = null,
    now = new Date().toISOString(),
    execFn = defaultExec,
    writeFileFn = atomicWriteContained,
  } = options;

  const sources = [];
  const p0 = [];
  const routine = [];
  const faultSummary = {};
  const localNotePatches = [];
  let malformedLines = 0;
  let skippedAlreadyHarvested = 0;
  const seenNoteKeys = new Set();

  // 1. Collect from local Mac paths with strict containment & symlink rejection.
  for (let i = 0; i < localDirs.length; i++) {
    const dir = localDirs[i];
    const allowedRoot = allowedLocalRoots[i] ?? dir;
    const result = readLocalLedgerDir(dir, allowedRoot);
    sources.push({ source: result.source, status: result.status });

    const faultParsed = parseJsonl(result.faultText);
    malformedLines += faultParsed.malformedLines;
    for (const rec of faultParsed.records) {
      const code = String(rec.data.eventCode ?? rec.data.code ?? rec.data.event ?? "unknown");
      faultSummary[code] = (faultSummary[code] ?? 0) + Number(rec.data.count ?? 1);
      if (isP0Entry(rec.data)) {
        p0.push({ source: result.source, file: FAULT_JOURNAL_FILE, ...rec.data });
      }
    }

    const notesParsed = parseJsonl(result.notesText);
    malformedLines += notesParsed.malformedLines;
    const openIndices = [];
    for (const rec of notesParsed.records) {
      const status = String(rec.data.status ?? "open").toLowerCase();
      if (status !== "open") {
        skippedAlreadyHarvested += 1;
        continue;
      }
      const key = stableNoteKey(rec.data);
      if (seenNoteKeys.has(key)) continue;
      seenNoteKeys.add(key);

      const item = { source: result.source, file: USER_NOTES_FILE, ...rec.data };
      if (isP0Entry(rec.data)) {
        p0.push(item);
      } else {
        routine.push(item);
      }
      openIndices.push(rec.lineIndex);
    }

    if (result.notesPath && openIndices.length > 0) {
      localNotePatches.push({
        notesRoot: result.notesRoot,
        notesPath: result.notesPath,
        parsed: notesParsed,
        openIndices,
      });
    }
  }

  // 2. Optional Windows host via local SSH.
  if (winHost) {
    const result = readRemoteWinHost(winHost, winLedgerDir, execFn);
    sources.push({ source: result.source, status: result.status, ...(result.reason ? { reason: result.reason } : {}) });
    if (result.status === "ok") {
      const faultParsed = parseJsonl(result.faultText);
      malformedLines += faultParsed.malformedLines;
      for (const rec of faultParsed.records) {
        const code = String(rec.data.eventCode ?? rec.data.code ?? rec.data.event ?? "unknown");
        faultSummary[code] = (faultSummary[code] ?? 0) + Number(rec.data.count ?? 1);
        if (isP0Entry(rec.data)) {
          p0.push({ source: result.source, file: FAULT_JOURNAL_FILE, ...rec.data });
        }
      }
      const notesParsed = parseJsonl(result.notesText);
      malformedLines += notesParsed.malformedLines;
      for (const rec of notesParsed.records) {
        if (String(rec.data.status ?? "open").toLowerCase() !== "open") {
          skippedAlreadyHarvested += 1;
          continue;
        }
        const key = stableNoteKey(rec.data);
        if (seenNoteKeys.has(key)) continue;
        seenNoteKeys.add(key);
        const item = { source: result.source, file: USER_NOTES_FILE, ...rec.data };
        if (isP0Entry(rec.data)) p0.push(item);
        else routine.push(item);
      }
    }
  }

  // 3. Optional ADB pull via scripts/ks-lock.sh --nonblock.
  if (adb) {
    const result = readAdbLedger({ adbSerial, lockName, lockScript, adbRemoteDir, execFn });
    sources.push({ source: result.source, status: result.status, ...(result.reason ? { reason: result.reason } : {}) });
    if (result.status === "ok") {
      const faultParsed = parseJsonl(result.faultText);
      malformedLines += faultParsed.malformedLines;
      for (const rec of faultParsed.records) {
        const code = String(rec.data.eventCode ?? rec.data.code ?? rec.data.event ?? "unknown");
        faultSummary[code] = (faultSummary[code] ?? 0) + Number(rec.data.count ?? 1);
        if (isP0Entry(rec.data)) {
          p0.push({ source: result.source, file: FAULT_JOURNAL_FILE, ...rec.data });
        }
      }
      const notesParsed = parseJsonl(result.notesText);
      malformedLines += notesParsed.malformedLines;
      for (const rec of notesParsed.records) {
        if (String(rec.data.status ?? "open").toLowerCase() !== "open") {
          skippedAlreadyHarvested += 1;
          continue;
        }
        const key = stableNoteKey(rec.data);
        if (seenNoteKeys.has(key)) continue;
        seenNoteKeys.add(key);
        const item = { source: result.source, file: USER_NOTES_FILE, ...rec.data };
        if (isP0Entry(rec.data)) p0.push(item);
        else routine.push(item);
      }
    }
  }

  // 4. Optional SAF-exported ledger files (JSONL or JSON bundle), read-only with strict symlink rejection.
  for (let i = 0; i < importExports.length; i++) {
    const exportPath = importExports[i];
    const allowedRoot = allowedImportRoots[i];
    const result = readImportExportFile(exportPath, allowedRoot);
    sources.push({ source: result.source, status: result.status });
    malformedLines += result.malformedLines;

    for (const fault of result.faults) {
      const code = String(fault.eventCode ?? fault.code ?? fault.event ?? "unknown");
      faultSummary[code] = (faultSummary[code] ?? 0) + Number(fault.count ?? 1);
      if (isP0Entry(fault)) {
        p0.push({ source: result.source, file: FAULT_JOURNAL_FILE, ...fault });
      }
    }
    for (const note of result.notes) {
      if (String(note.status ?? "open").toLowerCase() !== "open") {
        skippedAlreadyHarvested += 1;
        continue;
      }
      const key = stableNoteKey(note);
      if (seenNoteKeys.has(key)) continue;
      seenNoteKeys.add(key);
      const item = { source: result.source, file: USER_NOTES_FILE, ...note };
      if (isP0Entry(note)) p0.push(item);
      else routine.push(item);
    }
  }

  const allToWrite = [...p0, ...routine];
  let writtenIssues = 0;
  let harvestedNotes = 0;
  let issuesPathResolved = null;

  if (apply && allToWrite.length > 0) {
    // Validate target containment & symlink safety BEFORE any write.
    issuesPathResolved = assertContainedNoSymlink(targetRoot, issuesFile, { mustExist: false });
    const existingMd = existsSync(issuesPathResolved) ? readFileSync(issuesPathResolved, "utf8") : "";

    const counters = new Map();
    const newRows = allToWrite.map((item) => {
      const prefix = resolvePrefix(item.app, registry);
      if (!counters.has(prefix)) counters.set(prefix, nextIssueNumber(existingMd, prefix));
      const num = counters.get(prefix);
      counters.set(prefix, num + 1);
      const id = `${prefix}-${String(num).padStart(3, "0")}`;
      const lane = isP0Entry(item) ? "P0" : "routine";
      const found = formatDate(item.ts ?? item.timestamp ?? now);
      const platform = escapeCell(item.platform ?? "unknown");
      const kind = escapeCell(item.kind ?? item.type ?? (item.file === FAULT_JOURNAL_FILE ? "fault" : "note"));
      const msg = escapeCell(item.text ?? item.note ?? item.message ?? item.eventCode ?? item.code ?? "ledger entry");
      const screen = item.screen_id ? ` (${escapeCell(item.screen_id)})` : "";
      const appTag = item.app ? `[${escapeCell(item.app)}] ` : "";
      return `| ${id} | ${found} | ${platform} | [${lane}/${kind}] ${appTag}${msg}${screen} | open | | pending D80 test |`;
    });

    const updatedMd = insertRowsIntoIssuesMd(existingMd, newRows);

    // Step A: Write specs/issues.md FIRST. If this throws, user-notes.jsonl is NOT modified.
    writeFileFn(targetRoot, issuesPathResolved, updatedMd);
    writtenIssues = newRows.length;

    // Step B: ONLY after specs/issues.md succeeds, mark harvested user-notes.jsonl entries.
    for (const patch of localNotePatches) {
      const updatedNotes = markNotesHarvested(patch.parsed, patch.openIndices, now);
      writeFileFn(patch.notesRoot, patch.notesPath, updatedNotes);
      harvestedNotes += patch.openIndices.length;
    }
  }

  return {
    mode: apply ? "apply" : "dry-run",
    sources,
    p0,
    routine,
    faultSummary,
    malformedLines,
    skippedAlreadyHarvested,
    writtenIssues,
    harvestedNotes,
    issuesFile: issuesPathResolved ?? issuesFile,
  };
}

export function parseArgs(argv) {
  const opts = {
    localDirs: [],
    allowedLocalRoots: [],
    importExports: [],
    allowedImportRoots: [],
    winHost: null,
    winLedgerDir: null,
    adb: false,
    adbSerial: null,
    lockName: null,
    adbRemoteDir: null,
    apply: false,
    targetRoot: resolve(SCRIPT_DIR, ".."),
    issuesFile: "specs/issues.md",
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--local-dir") {
      const val = argv[++i];
      if (!val) throw new Error("--local-dir requires a path");
      opts.localDirs.push(val);
    } else if (arg === "--allowed-root") {
      const val = argv[++i];
      if (!val) throw new Error("--allowed-root requires a path");
      opts.allowedLocalRoots.push(val);
    } else if (arg === "--import-export") {
      const val = argv[++i];
      if (!val) throw new Error("--import-export requires a path");
      opts.importExports.push(val);
    } else if (arg === "--win-host") {
      const val = argv[++i];
      if (!val) throw new Error("--win-host requires a host");
      opts.winHost = val;
    } else if (arg === "--win-ledger-dir") {
      const val = argv[++i];
      if (!val) throw new Error("--win-ledger-dir requires a path");
      opts.winLedgerDir = val;
    } else if (arg === "--adb") {
      opts.adb = true;
    } else if (arg === "--adb-serial") {
      const val = argv[++i];
      if (!val) throw new Error("--adb-serial requires a serial");
      opts.adbSerial = val;
    } else if (arg === "--lock-name") {
      const val = argv[++i];
      if (!val) throw new Error("--lock-name requires a name");
      opts.lockName = val;
    } else if (arg === "--adb-remote-dir") {
      const val = argv[++i];
      if (!val) throw new Error("--adb-remote-dir requires a path");
      opts.adbRemoteDir = val;
    } else if (arg === "--apply") {
      opts.apply = true;
    } else if (arg === "--dry-run") {
      opts.apply = false;
    } else if (arg === "--target-root") {
      const val = argv[++i];
      if (!val) throw new Error("--target-root requires a path");
      opts.targetRoot = val;
    } else if (arg === "--issues-file") {
      const val = argv[++i];
      if (!val) throw new Error("--issues-file requires a path");
      opts.issuesFile = val;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return opts;
}

function usage() {
  return [
    "Usage: scripts/ks-ledger-harvest.mjs [options]",
    "",
    "  --local-dir <dir>       Read fault-journal.jsonl / user-notes.jsonl (repeatable)",
    "  --allowed-root <dir>    Enforce containment root for corresponding --local-dir",
    "  --import-export <file>  Import SAF-exported JSONL or JSON ledger bundle (repeatable, read-only)",
    "  --win-host <host>       Optional Windows SSH host (gracefully skipped if offline)",
    "  --win-ledger-dir <dir>  Remote Windows ledger directory path",
    "  --adb                   Pull via scripts/ks-lock.sh --nonblock -- adb",
    "  --adb-serial <serial>   Optional adb device serial",
    "  --lock-name <name>      Optional ks-lock device name (default: pixel)",
    "  --adb-remote-dir <dir>  Remote Android ledger directory",
    "  --target-root <dir>     Containment root for --issues-file writes",
    "  --issues-file <path>    Target issues markdown file (default: specs/issues.md)",
    "  --dry-run               Preview only (default)",
    "  --apply                 Write specs/issues.md, then mark user-notes harvested",
    "  --json                  Output structured JSON",
  ].join("\n");
}

function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    console.error(usage());
    return 2;
  }
  if (opts.help) {
    console.log(usage());
    return 0;
  }

  let registry = null;
  try {
    registry = loadRegistry(opts.targetRoot);
  } catch {
    // Registry is optional when running against an isolated targetRoot.
  }

  let report;
  try {
    report = harvestLedgers({ ...opts, registry });
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    return 1;
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `ks-ledger-harvest [${report.mode}] sources=${report.sources.length} p0=${report.p0.length} routine=${report.routine.length} written=${report.writtenIssues} harvested=${report.harvestedNotes} malformed=${report.malformedLines}`,
    );
    for (const s of report.sources) {
      console.log(`  - ${s.source}: ${s.status}${s.reason ? ` (${s.reason})` : ""}`);
    }
  }
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
