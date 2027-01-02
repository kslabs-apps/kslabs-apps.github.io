import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  PathSecurityError,
  assertContainedNoSymlink,
  harvestLedgers,
  isP0Entry,
  isSafeAdbRemoteDir,
  parseArgs,
} from "./ks-ledger-harvest.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const LOCK_SCRIPT = resolve(SCRIPT_DIR, "ks-lock.sh");

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "ks-harvest-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function writeJsonl(filePath, items) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, items.map((x) => JSON.stringify(x)).join("\n") + "\n", "utf8");
}

test("isP0Entry separates P0 fast-lane items from routine batch", () => {
  assert.equal(isP0Entry({ priority: "P0", note: "crash on launch" }), true);
  assert.equal(isP0Entry({ severity: "critical", note: "bad checksum" }), true);
  assert.equal(isP0Entry({ kind: "security", note: "key leak" }), true);
  assert.equal(isP0Entry({ kind: "data-integrity", note: "corrupt db" }), true);
  assert.equal(isP0Entry({ tags: ["ui", "crash"] }), true);

  assert.equal(isP0Entry({ kind: "ux-polish", note: "button padding" }), false);
  assert.equal(isP0Entry({ kind: "idea", priority: "P2", note: "add theme" }), false);
});

test("dry-run is the default and writes nothing to specs/issues.md or user-notes.jsonl", () => {
  withTempDir((tmp) => {
    const ledgerDir = join(tmp, "ledger");
    const issuesFile = join(tmp, "specs", "issues.md");
    mkdirSync(dirname(issuesFile), { recursive: true });
    writeFileSync(
      issuesFile,
      "# Issues\n\n| ID | Found | Platform | Issue | Status | Fixed in | Test |\n|---|---|---|---|---|---|---|\n",
      "utf8",
    );

    const originalNotes = [
      { id: "n1", app: "ks-vault", kind: "crash", platform: "android", note: "Unlock crash", status: "open", ts: "2027-01-01T10:00:00Z" },
      { id: "n2", app: "ks-expense-manager", kind: "ux-polish", platform: "android", note: "Tighten card spacing", status: "open", ts: "2027-01-01T11:00:00Z" },
    ];
    writeJsonl(join(ledgerDir, "user-notes.jsonl"), originalNotes);
    writeJsonl(join(ledgerDir, "fault-journal.jsonl"), [
      { eventCode: "db_lock_retry", count: 3 },
      { eventCode: "slow_open_ms", count: 1 },
    ]);

    const parsedArgs = parseArgs([]);
    assert.equal(parsedArgs.apply, false);

    const report = harvestLedgers({
      localDirs: [ledgerDir],
      allowedLocalRoots: [tmp],
      targetRoot: tmp,
      issuesFile: "specs/issues.md",
    });

    assert.equal(report.mode, "dry-run");
    assert.equal(report.p0.length, 1);
    assert.equal(report.routine.length, 1);
    assert.equal(report.faultSummary.db_lock_retry, 3);
    assert.equal(report.writtenIssues, 0);
    assert.equal(report.harvestedNotes, 0);

    // Ensure files remain untouched.
    const notesAfter = readFileSync(join(ledgerDir, "user-notes.jsonl"), "utf8");
    assert.ok(notesAfter.includes('"status":"open"'));
    assert.ok(!notesAfter.includes('"harvested"'));
    const mdAfter = readFileSync(issuesFile, "utf8");
    assert.ok(!mdAfter.includes("Unlock crash"));
  });
});

test("apply writes specs/issues.md and marks user-notes.jsonl harvested atomically", () => {
  withTempDir((tmp) => {
    const ledgerDir = join(tmp, "ledger");
    const issuesFile = join(tmp, "specs", "issues.md");
    mkdirSync(dirname(issuesFile), { recursive: true });
    writeFileSync(
      issuesFile,
      "# Issues\n\n| ID | Found | Platform | Issue | Status | Fixed in | Test |\n|---|---|---|---|---|---|---|\n| EM-001 | 2026-12-30 | android | Old | open | | t |\n",
      "utf8",
    );

    writeJsonl(join(ledgerDir, "user-notes.jsonl"), [
      { id: "n1", app: "ks-vault", priority: "P0", platform: "android", note: "Export key bug", status: "open", ts: "2027-01-01T10:00:00Z" },
      { id: "n2", app: "ks-expense-manager", kind: "idea", platform: "android", note: "CSV filter", status: "open", ts: "2027-01-01T11:00:00Z" },
      { id: "n3", app: "ks-expense-manager", kind: "bug", platform: "android", note: "Already done", status: "harvested", ts: "2026-12-20T00:00:00Z" },
    ]);

    const registry = {
      apps: [
        { id: "ks-vault", issuePrefix: "VL" },
        { id: "ks-expense-manager", issuePrefix: "EM" },
      ],
    };

    const report = harvestLedgers({
      localDirs: [ledgerDir],
      allowedLocalRoots: [tmp],
      targetRoot: tmp,
      issuesFile: "specs/issues.md",
      apply: true,
      registry,
      now: "2027-01-01T12:00:00Z",
    });

    assert.equal(report.mode, "apply");
    assert.equal(report.p0.length, 1);
    assert.equal(report.routine.length, 1);
    assert.equal(report.skippedAlreadyHarvested, 1);
    assert.equal(report.writtenIssues, 2);
    assert.equal(report.harvestedNotes, 2);

    const md = readFileSync(issuesFile, "utf8");
    assert.match(md, /\| VL-001 \| 2027-01-01 \| android \| \[P0\/note\] \[ks-vault\] Export key bug \|/);
    assert.match(md, /\| EM-002 \| 2027-01-01 \| android \| \[routine\/idea\] \[ks-expense-manager\] CSV filter \|/);
    assert.match(md, /\| EM-001 \| 2026-12-30 \| android \| Old \|/);

    const notesLines = readFileSync(join(ledgerDir, "user-notes.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    assert.equal(notesLines[0].status, "harvested");
    assert.equal(notesLines[0].harvested_at, Math.floor(Date.parse("2027-01-01T12:00:00Z") / 1000));
    assert.equal(notesLines[0].harvestedAt, undefined);
    assert.equal(notesLines[1].status, "harvested");
    assert.equal(notesLines[2].status, "harvested");

    // Re-running is idempotent and writes nothing new.
    const second = harvestLedgers({
      localDirs: [ledgerDir],
      allowedLocalRoots: [tmp],
      targetRoot: tmp,
      issuesFile: "specs/issues.md",
      apply: true,
      registry,
    });
    assert.equal(second.p0.length, 0);
    assert.equal(second.routine.length, 0);
    assert.equal(second.writtenIssues, 0);
    assert.equal(second.harvestedNotes, 0);
  });
});

test("user-notes.jsonl stays open if writing specs/issues.md fails", () => {
  withTempDir((tmp) => {
    const ledgerDir = join(tmp, "ledger");
    writeJsonl(join(ledgerDir, "user-notes.jsonl"), [
      { id: "n1", app: "ks-ludo", kind: "bug", platform: "android", note: "Dice jitter", status: "open" },
    ]);

    assert.throws(
      () =>
        harvestLedgers({
          localDirs: [ledgerDir],
          allowedLocalRoots: [tmp],
          targetRoot: tmp,
          issuesFile: "specs/issues.md",
          apply: true,
          writeFileFn: () => {
            throw new Error("simulated disk full");
          },
        }),
      /simulated disk full/,
    );

    const notesAfter = JSON.parse(readFileSync(join(ledgerDir, "user-notes.jsonl"), "utf8").trim());
    assert.equal(notesAfter.status, "open");
    assert.equal(notesAfter.harvested_at, undefined);
  });
});

test("strict path containment and symlink rejection on reads and writes", () => {
  withTempDir((tmp) => {
    const root = join(tmp, "root");
    const outside = join(tmp, "outside");
    mkdirSync(join(root, "specs"), { recursive: true });
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(outside, "secret.md"), "secret", "utf8");

    // Traversal outside target root must fail.
    assert.throws(
      () => assertContainedNoSymlink(root, "../outside/secret.md"),
      PathSecurityError,
    );
    assert.throws(
      () => assertContainedNoSymlink(root, join(outside, "secret.md")),
      PathSecurityError,
    );

    // Symlink target file must fail.
    const symlinkFile = join(root, "specs", "issues.md");
    symlinkSync(join(outside, "secret.md"), symlinkFile);
    assert.throws(
      () => assertContainedNoSymlink(root, symlinkFile),
      PathSecurityError,
    );

    // Symlink parent directory must fail.
    const symlinkDir = join(root, "linked-dir");
    symlinkSync(outside, symlinkDir);
    assert.throws(
      () => assertContainedNoSymlink(root, join(symlinkDir, "user-notes.jsonl")),
      PathSecurityError,
    );

    // Symlink inside harvest apply must not touch user-notes.jsonl.
    const ledgerDir = join(root, "ledger");
    writeJsonl(join(ledgerDir, "user-notes.jsonl"), [
      { id: "n1", app: "ks-vault", kind: "bug", platform: "android", note: "Should stay open", status: "open" },
    ]);
    assert.throws(
      () =>
        harvestLedgers({
          localDirs: [ledgerDir],
          allowedLocalRoots: [root],
          targetRoot: root,
          issuesFile: "specs/issues.md",
          apply: true,
        }),
      PathSecurityError,
    );
    const notesAfter = JSON.parse(readFileSync(join(ledgerDir, "user-notes.jsonl"), "utf8").trim());
    assert.equal(notesAfter.status, "open");
  });
});

test("adb and win-host skip gracefully when busy or offline", () => {
  const calls = [];
  const execFn = (cmd, args) => {
    calls.push({ cmd, args });
    if (cmd.endsWith("ks-lock.sh")) {
      return { status: 75, stdout: "", stderr: "LOCK TIMEOUT after 0s" };
    }
    if (cmd === "ssh") {
      return { status: 255, stdout: "", stderr: "Connection timed out" };
    }
    return { status: 1, stdout: "", stderr: "unexpected" };
  };

  const report = harvestLedgers({
    adb: true,
    adbSerial: "PIXEL123",
    winHost: "win-test",
    execFn,
  });

  assert.equal(report.sources.length, 2);
  assert.equal(report.sources[0].status, "skipped-offline");
  assert.equal(report.sources[1].status, "skipped-busy");
  assert.ok(calls.some((c) => c.cmd.endsWith("ks-lock.sh") && c.args.includes("--nonblock")));
});

test("ks-lock.sh --nonblock exits 75 immediately when lock is held", () => {
  withTempDir((tmp) => {
    const lockDir = join(tmp, "locks");
    mkdirSync(lockDir, { recursive: true });
    const env = { ...process.env, KS_DEVICE_LOCK_DIR: lockDir };

    // Hold lock briefly in background using Python flock, then verify --nonblock exits 75.
    const res = spawnSync(
      "python3",
      [
        "-c",
        `
import fcntl, os, subprocess, sys, time
lock_file = os.path.join(sys.argv[1], "device-testdev.lock")
fd = os.open(lock_file, os.O_CREAT | os.O_RDWR, 0o644)
fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
try:
    p = subprocess.run([sys.argv[2], "--device", "testdev", "--nonblock", "--", "true"], capture_output=True, text=True)
    print(p.returncode)
finally:
    fcntl.flock(fd, fcntl.LOCK_UN)
    os.close(fd)
`,
        lockDir,
        LOCK_SCRIPT,
      ],
      { env, encoding: "utf8", timeout: 5000 },
    );

    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stdout.trim(), "75");
  });
});

test("D80 schema parity: Rust/Kotlin text field, harvested_at i64, and epoch-seconds ts", () => {
  withTempDir((tmp) => {
    const ledgerDir = join(tmp, "ledger");
    const issuesFile = join(tmp, "specs", "issues.md");
    mkdirSync(dirname(issuesFile), { recursive: true });
    writeFileSync(
      issuesFile,
      "# Issues\n\n| ID | Found | Platform | Issue | Status | Fixed in | Test |\n|---|---|---|---|---|---|---|\n",
      "utf8",
    );

    const tsSecs = 1798797600; // 2027-01-01T10:00:00Z
    const nowIso = "2027-01-01T12:00:00Z";
    const expectedHarvestedAt = Math.floor(Date.parse(nowIso) / 1000);
    writeJsonl(join(ledgerDir, "user-notes.jsonl"), [
      {
        id: "note-1",
        ts: tsSecs,
        kind: "ux_polish",
        status: "open",
        app: "dhan-khata",
        version: "2.5.0",
        platform: "android",
        screen_id: "home",
        text: "Round card corners slightly more",
      },
    ]);

    const report = harvestLedgers({
      localDirs: [ledgerDir],
      allowedLocalRoots: [tmp],
      targetRoot: tmp,
      issuesFile: "specs/issues.md",
      apply: true,
      now: nowIso,
    });
    assert.equal(report.writtenIssues, 1);

    const md = readFileSync(issuesFile, "utf8");
    assert.match(md, /\| KS-001 \| 2027-01-01 \| android \| \[routine\/ux_polish\] \[dhan-khata\] Round card corners slightly more \(home\) \|/);
    assert.ok(!md.includes("ledger entry"));

    const persisted = JSON.parse(readFileSync(join(ledgerDir, "user-notes.jsonl"), "utf8").trim());
    assert.equal(persisted.status, "harvested");
    assert.equal(persisted.harvested_at, expectedHarvestedAt);
    assert.equal(Number.isInteger(persisted.harvested_at), true);
    assert.equal("harvestedAt" in persisted, false);
  });
});

test("D80 command safety: win-host expands $env:LOCALAPPDATA and adbRemoteDir rejects metacharacters/traversal", () => {
  const calls = [];
  const execFn = (cmd, args) => {
    calls.push({ cmd, args });
    return { status: 0, stdout: "", stderr: "" };
  };

  // Valid win-host default path must NOT single-quote $env:LOCALAPPDATA.
  const okReport = harvestLedgers({ winHost: "win-test", execFn });
  assert.equal(okReport.sources[0].status, "ok");
  const psCmd = calls[0].args[calls[0].args.length - 1];
  assert.ok(psCmd.includes("(Join-Path $env:LOCALAPPDATA 'KSLabs\\ledger')"), psCmd);
  assert.ok(!psCmd.includes("'$env:LOCALAPPDATA"), psCmd);

  // Custom winLedgerDir with backslashes and $() must be single-quoted (no mangling or PS injection).
  calls.length = 0;
  harvestLedgers({ winHost: "win-test", winLedgerDir: "C:\\Users\\foo\\ledger", execFn });
  const psCustom = calls[0].args[calls[0].args.length - 1];
  assert.ok(psCustom.includes("$d='C:\\Users\\foo\\ledger';"), psCustom);

  calls.length = 0;
  harvestLedgers({ winHost: "win-test", winLedgerDir: "C:\\tmp\\$(calc.exe)'s", execFn });
  const psInject = calls[0].args[calls[0].args.length - 1];
  assert.ok(psInject.includes("$d='C:\\tmp\\$(calc.exe)''s';"), psInject);

  calls.length = 0;
  harvestLedgers({ winHost: "win-test", winLedgerDir: "$env:LOCALAPPDATA\\MyApp\\ledger", execFn });
  const psEnvSub = calls[0].args[calls[0].args.length - 1];
  assert.ok(psEnvSub.includes("$d=(Join-Path $env:LOCALAPPDATA 'MyApp\\ledger');"), psEnvSub);

  // Unsafe adbRemoteDir values must be rejected before spawning adb.
  assert.equal(isSafeAdbRemoteDir("/sdcard/Android/data/com.ks/files/ledger"), true);
  assert.equal(isSafeAdbRemoteDir("/sdcard/Android/../etc/passwd"), false);
  assert.equal(isSafeAdbRemoteDir("/sdcard/ledger; rm -rf /"), false);
  assert.equal(isSafeAdbRemoteDir("/sdcard/$(id)"), false);
  assert.equal(isSafeAdbRemoteDir("relative/path"), false);

  calls.length = 0;
  const badAdbReport = harvestLedgers({
    adb: true,
    adbRemoteDir: "/sdcard/ledger;id",
    execFn,
  });
  assert.equal(badAdbReport.sources[0].status, "skipped-error");
  assert.equal(calls.length, 0);
});

test("D80 A7: adb reports no-ledger-accessible for missing/inaccessible release ledger (never ok)", () => {
  const cases = [
    {
      name: "empty stdout with status 0",
      res: { status: 0, stdout: "", stderr: "" },
    },
    {
      name: "explicit missing directory marker",
      res: { status: 0, stdout: "<<<NO_LEDGER_ACCESSIBLE>>>missing\n", stderr: "" },
    },
    {
      name: "explicit permission denied marker",
      res: { status: 0, stdout: "<<<NO_LEDGER_ACCESSIBLE>>>permission-denied\n", stderr: "" },
    },
    {
      name: "run-as denied on release build (status 0)",
      res: { status: 0, stdout: "", stderr: "run-as: package not debuggable: com.ks.khata" },
    },
    {
      name: "cat permission denied (status 1)",
      res: { status: 1, stdout: "", stderr: "cat: /sdcard/Android/data/com.ks/files/ledger/fault-journal.jsonl: Permission denied" },
    },
    {
      name: "missing dir (status 1)",
      res: { status: 1, stdout: "", stderr: "ls: /sdcard/Android/data/com.ks/files/ledger: No such file or directory" },
    },
  ];

  for (const tc of cases) {
    const report = harvestLedgers({
      adb: true,
      adbSerial: "PIXEL123",
      execFn: () => tc.res,
    });
    assert.equal(report.sources.length, 1, tc.name);
    assert.equal(report.sources[0].status, "no-ledger-accessible", tc.name);
    assert.notEqual(report.sources[0].status, "ok", tc.name);
    assert.ok(report.sources[0].reason, `expected reason for ${tc.name}`);
  }

  // Real readable ledger with marker still reports ok.
  const okReport = harvestLedgers({
    adb: true,
    adbSerial: "PIXEL123",
    execFn: () => ({
      status: 0,
      stdout: '<<<fault-journal.jsonl>>>\n{"eventCode":"db_lock_retry","count":2}\n',
      stderr: "",
    }),
  });
  assert.equal(okReport.sources[0].status, "ok");
  assert.equal(okReport.faultSummary.db_lock_retry, 2);

  // Genuine device offline still reports skipped-offline.
  const offlineReport = harvestLedgers({
    adb: true,
    adbSerial: "PIXEL123",
    execFn: () => ({ status: 1, stdout: "", stderr: "adb: no devices/emulators found" }),
  });
  assert.equal(offlineReport.sources[0].status, "skipped-offline");
});

test("D80 A7: --import-export parses repeatable CLI flags and supports dry-run and apply for JSONL and JSON bundles", () => {
  const parsed = parseArgs(["--import-export", "a.jsonl", "--import-export", "b.json"]);
  assert.deepEqual(parsed.importExports, ["a.jsonl", "b.json"]);
  assert.equal(parsed.apply, false);

  withTempDir((tmp) => {
    const exportsDir = join(tmp, "exports");
    mkdirSync(exportsDir, { recursive: true });
    const issuesFile = join(tmp, "specs", "issues.md");
    mkdirSync(dirname(issuesFile), { recursive: true });
    writeFileSync(
      issuesFile,
      "# Issues\n\n| ID | Found | Platform | Issue | Status | Fixed in | Test |\n|---|---|---|---|---|---|---|\n",
      "utf8",
    );

    const jsonlExport = join(exportsDir, "saf-export.jsonl");
    writeJsonl(jsonlExport, [
      { eventCode: "op_permission_denied", severity: "P0", platform: "android", app: "dhan-khata", count: 2, ts: "2027-01-02T01:00:00Z" },
      { id: "exp-n1", app: "dhan-khata", kind: "bug", platform: "android", text: "Exported note from SAF", status: "open", ts: "2027-01-02T01:05:00Z" },
      { id: "exp-n2", app: "dhan-khata", kind: "bug", platform: "android", text: "Already harvested note", status: "harvested", ts: "2027-01-01T00:00:00Z" },
    ]);
    const originalJsonl = readFileSync(jsonlExport, "utf8");

    const bundleExport = join(exportsDir, "saf-bundle.json");
    const bundlePayload = {
      faults: [{ eventCode: "decode_fallback", count: 4, platform: "android", app: "dhan-khata" }],
      notes: [
        { id: "exp-n1", app: "dhan-khata", kind: "bug", platform: "android", text: "Duplicate note across exports", status: "open", ts: "2027-01-02T01:05:00Z" },
        { id: "exp-n3", app: "ks-vault", priority: "P0", platform: "android", text: "Bundle P0 note", status: "open", ts: "2027-01-02T02:00:00Z" },
      ],
    };
    writeFileSync(bundleExport, JSON.stringify(bundlePayload, null, 2), "utf8");
    const originalBundle = readFileSync(bundleExport, "utf8");

    const registry = {
      apps: [
        { id: "dhan-khata", issuePrefix: "EM" },
        { id: "ks-vault", issuePrefix: "VL" },
      ],
    };

    // Dry-run is default: reports items, writes nothing.
    const dry = harvestLedgers({
      importExports: [jsonlExport, bundleExport],
      allowedImportRoots: [exportsDir, exportsDir],
      targetRoot: tmp,
      issuesFile: "specs/issues.md",
      registry,
    });
    assert.equal(dry.mode, "dry-run");
    assert.equal(dry.sources.length, 2);
    assert.equal(dry.sources[0].status, "ok");
    assert.equal(dry.sources[1].status, "ok");
    assert.equal(dry.faultSummary.op_permission_denied, 2);
    assert.equal(dry.faultSummary.decode_fallback, 4);
    assert.equal(dry.p0.length, 2); // P0 fault + Bundle P0 note
    assert.equal(dry.routine.length, 1); // exp-n1 deduplicated across exports
    assert.equal(dry.skippedAlreadyHarvested, 1);
    assert.equal(dry.writtenIssues, 0);
    assert.ok(!readFileSync(issuesFile, "utf8").includes("Exported note from SAF"));

    // Apply merges new entries into specs/issues.md without mutating export files.
    const applied = harvestLedgers({
      importExports: [jsonlExport, bundleExport],
      allowedImportRoots: [exportsDir, exportsDir],
      targetRoot: tmp,
      issuesFile: "specs/issues.md",
      apply: true,
      registry,
      now: "2027-01-02T05:00:00Z",
    });
    assert.equal(applied.mode, "apply");
    assert.equal(applied.writtenIssues, 3);
    assert.equal(applied.harvestedNotes, 0);

    const md = readFileSync(issuesFile, "utf8");
    assert.match(md, /\| EM-001 \| 2027-01-02 \| android \| \[P0\/fault\] \[dhan-khata\] op_permission_denied \|/);
    assert.match(md, /\| VL-001 \| 2027-01-02 \| android \| \[P0\/note\] \[ks-vault\] Bundle P0 note \|/);
    assert.match(md, /\| EM-002 \| 2027-01-02 \| android \| \[routine\/bug\] \[dhan-khata\] Exported note from SAF \|/);
    assert.ok(!md.includes("Already harvested note"));
    assert.ok(!md.includes("Duplicate note across exports"));

    // Export files remain unmodified snapshots.
    assert.equal(readFileSync(jsonlExport, "utf8"), originalJsonl);
    assert.equal(readFileSync(bundleExport, "utf8"), originalBundle);
  });
});

test("D80 A7: --import-export rejects symlinks and paths escaping allowed root", () => {
  withTempDir((tmp) => {
    const allowed = join(tmp, "allowed");
    const outside = join(tmp, "outside");
    mkdirSync(allowed, { recursive: true });
    mkdirSync(outside, { recursive: true });

    const realExport = join(outside, "real-export.jsonl");
    writeJsonl(realExport, [{ id: "s1", app: "dhan-khata", text: "Should never load", status: "open" }]);

    // Symlink leaf file must be rejected.
    const symlinkExport = join(allowed, "link-export.jsonl");
    symlinkSync(realExport, symlinkExport);
    assert.throws(
      () =>
        harvestLedgers({
          importExports: [symlinkExport],
          allowedImportRoots: [allowed],
          targetRoot: tmp,
          issuesFile: "specs/issues.md",
          apply: true,
        }),
      PathSecurityError,
    );

    // Symlink parent directory must be rejected.
    const symlinkDir = join(allowed, "linked-dir");
    symlinkSync(outside, symlinkDir);
    assert.throws(
      () =>
        harvestLedgers({
          importExports: [join(symlinkDir, "real-export.jsonl")],
          allowedImportRoots: [allowed],
          targetRoot: tmp,
          issuesFile: "specs/issues.md",
          apply: true,
        }),
      PathSecurityError,
    );

    // Direct escape outside allowedImportRoots must be rejected.
    assert.throws(
      () =>
        harvestLedgers({
          importExports: [realExport],
          allowedImportRoots: [allowed],
          targetRoot: tmp,
          issuesFile: "specs/issues.md",
          apply: true,
        }),
      PathSecurityError,
    );

    // Symlink leaf without explicit allowedImportRoots must still be rejected.
    assert.throws(
      () =>
        harvestLedgers({
          importExports: [symlinkExport],
          targetRoot: tmp,
          issuesFile: "specs/issues.md",
          apply: true,
        }),
      PathSecurityError,
    );
  });
});
