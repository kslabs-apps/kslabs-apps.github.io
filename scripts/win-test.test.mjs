// node --test scripts/win-test.test.mjs
// The wrapper's verdict logic (pure) and its exit codes against fake ssh/scp programs on PATH.
// Nothing here touches a real Windows machine.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { EXIT, UsageError, winAccount, winHost, assertStatusPath, assertWinPath, buildRunnerScript, evaluateStatus, finalVerdict, main, parseRunnerOutput, scriptArgs } from "./win-test.mjs";

// The laptop is not named in this repository: a fake account and the default host alias stand in for it.
process.env.KS_WIN_ACCOUNT = "TESTPC\\tester";
delete process.env.KS_WIN_HOST;

const SCRIPT = fileURLToPath(new URL("./win-test.mjs", import.meta.url));
const ID = "b4240b41-3ec2-40ad-a6b2-b767932f37ce";
const OLD = "14a4f36f-c4b6-4403-8606-583cdf6bea3a";
const j = (runId, result) => JSON.stringify({ runId, result });

test("importing win-test.mjs runs nothing; unknown or incomplete commands are usage errors", () => {
  assert.equal(typeof main, "function");
  for (const argv of [[], ["nonsense"], ["run-ui-task"], ["install-msi"]]) assert.throws(() => main(argv), UsageError);
  const res = spawnSync(process.execPath, [SCRIPT, "nonsense"], { encoding: "utf8" });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /win-test\.mjs: usage/);
});

// issue: AST-008
test("evaluateStatus: the six AST-T-001 cases", () => {
  const cases = [
    ["1 success", j(ID, "PASS"), true, "PASS", EXIT.PASS],
    ["2 failure", j(ID, "FAIL"), false, "FAIL", EXIT.FAIL],
    ["3 malformed", '{"result":', false, "MALFORMED", EXIT.BAD_STATUS],
    ["4 empty", "", false, "EMPTY", EXIT.BAD_STATUS],
    ["5 missing", null, false, "MISSING", EXIT.NO_STATUS],
    ["6 stale", j(OLD, "PASS"), false, "RUN_ID_MISMATCH", EXIT.RUN_MISMATCH],
  ];
  for (const [name, raw, ok, verdict, code] of cases) {
    const r = evaluateStatus(raw, ID);
    assert.deepEqual([r.ok, r.verdict, r.code], [ok, verdict, code], name);
  }
});

// issue: AST-008
test("evaluateStatus: BOM, CRLF, log lines above, blank lines and spaces", () => {
  assert.equal(evaluateStatus(`\uFEFF${j(ID, "PASS")}`, ID).ok, true);
  assert.equal(evaluateStatus(`${j(ID, "PASS")}\r\n`, ID).ok, true);
  assert.equal(evaluateStatus(`step 1 ok\r\nstep 2 ok\r\n\r\n  ${j(ID, "PASS")}  \r\n\r\n`, ID).ok, true);
  assert.equal(evaluateStatus(`\uFEFFlog\r\n${j(ID, "FAIL")}\r\n`, ID).code, EXIT.FAIL);
  // only the LAST line decides: an earlier PASS for the run does not rescue a final FAIL, and the reverse
  assert.equal(evaluateStatus(`${j(ID, "PASS")}\n${j(ID, "FAIL")}`, ID).code, EXIT.FAIL);
  assert.equal(evaluateStatus(`${j(ID, "FAIL")}\n${j(ID, "PASS")}`, ID).ok, true);
  assert.equal(evaluateStatus("   \r\n\r\n", ID).verdict, "EMPTY");
});

// issue: AST-008
test("evaluateStatus: wrong types, wrong values, foreign run IDs and legacy text never pass", () => {
  const notOk = (raw, verdict, code) => {
    const r = evaluateStatus(raw, ID);
    assert.deepEqual([r.ok, r.verdict, r.code], [false, verdict, code], String(raw));
  };
  notOk(JSON.stringify({ runId: 7, result: "PASS" }), "MALFORMED", 3);
  notOk(JSON.stringify({ runId: ID, result: true }), "MALFORMED", 3);
  notOk(JSON.stringify({ runId: ID }), "MALFORMED", 3);
  notOk(JSON.stringify({ runId: ID, result: "pass" }), "MALFORMED", 3);
  notOk(JSON.stringify({ runId: ID, result: "SKIP" }), "MALFORMED", 3);
  notOk(JSON.stringify([ID, "PASS"]), "MALFORMED", 3);
  notOk("null", "MALFORMED", 3);
  notOk('"PASS"', "MALFORMED", 3);
  notOk("12", "MALFORMED", 3);
  notOk(`{"runId":"${ID}","result":"PASS"`, "MALFORMED", 3);
  notOk(`${j(ID, "PASS")} trailing`, "MALFORMED", 3);
  notOk(j(OLD, "FAIL"), "RUN_ID_MISMATCH", 4);
  notOk(j(`${ID}x`, "PASS"), "RUN_ID_MISMATCH", 4);
  notOk(j(ID.toUpperCase(), "PASS"), "RUN_ID_MISMATCH", 4);
  // unmarked (legacy) statuses are never zero
  notOk("PASS", "UNVERIFIED", 7);
  notOk("ALL CHECKS OK", "UNVERIFIED", 7);
  notOk('{"result":"PASS"}', "UNVERIFIED", 7);
  assert.throws(() => evaluateStatus(j(ID, "PASS"), ""), TypeError);
});

// issue: AST-008
test("finalVerdict combines the task result with the status", () => {
  const run = (state, taskResult, raw) => finalVerdict({ state, taskResult, raw }, ID);
  assert.equal(run("DONE", 0, j(ID, "PASS")).code, EXIT.PASS);
  assert.equal(run("DONE", 1, j(ID, "PASS")).verdict, "TASK_FAILED");
  assert.equal(run("DONE", 0, j(ID, "FAIL")).code, EXIT.FAIL);
  assert.equal(run("DONE", 1, j(ID, "FAIL")).code, EXIT.FAIL);
  assert.equal(run("DONE", 1, null).code, EXIT.TASK_FAILED);
  assert.equal(run("DONE", 1, "").code, EXIT.TASK_FAILED);
  assert.equal(run("DONE", null, j(ID, "PASS")).code, EXIT.TASK_FAILED);
  assert.equal(run("DONE", 0, null).code, EXIT.NO_STATUS);
  assert.equal(run("DONE", 0, j(OLD, "PASS")).code, EXIT.RUN_MISMATCH);
  assert.equal(run("TIMEOUT", null, j(ID, "PASS")).code, EXIT.NO_STATUS);
  assert.equal(run(null, null, null).code, EXIT.ERROR);
});

test("the runner's output lines are read exactly; other run IDs and bad base64 are ignored", () => {
  const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
  const out = `noise\r\nKSWT_STATE=DONE\r\nKSWT_TASK_RESULT=0\r\nKSWT_DATA:${ID}:${b64(`\uFEFFlog\r\n${j(ID, "PASS")}\r\n`)}\r\n`;
  const p = parseRunnerOutput(out, ID);
  assert.deepEqual([p.state, p.taskResult], ["DONE", 0]);
  assert.equal(finalVerdict(p, ID).ok, true);
  assert.equal(parseRunnerOutput(`KSWT_STATE=DONE\nKSWT_TASK_RESULT=0\nKSWT_DATA:${OLD}:${b64("x")}`, ID).raw, null);
  assert.equal(parseRunnerOutput(`KSWT_STATE=DONE\nKSWT_TASK_RESULT=0\nKSWT_DATA:${ID}:!!!`, ID).raw, null);
  assert.equal(parseRunnerOutput("KSWT_STATE=DONE\nKSWT_TASK_RESULT=-2147024894\nKSWT_FILE=missing", ID).taskResult, -2147024894);
  assert.equal(parseRunnerOutput(`KSWT_DATA:${ID}:`, ID).raw, "");
});

// issue: AST-008
test("Windows paths with quotes, line breaks or NUL are refused", () => {
  for (const bad of ["C:\\a'b\\s.txt", 'C:\\a"b\\s.txt', "C:\\a\nb", "C:\\a\rb", "C:\\a\0b", ""]) assert.throws(() => assertWinPath(bad, "path"), UsageError, JSON.stringify(bad));
  assert.equal(assertWinPath("C:\\Users\\tester\\a b\\s.txt", "path"), "C:\\Users\\tester\\a b\\s.txt");
});

// issue: AST-008
test("the runner passes -RunId and -StatusFile, stops a timed-out task before removing it, and is ASCII", () => {
  const ps = buildRunnerScript({ runId: ID, taskName: "KS-Session1-1", remoteScriptWin: "C:\\T\\ks-ui-1.ps1", statusWinPath: "C:\\w\\status.txt", timeoutSec: 30 });
  assert.match(ps, new RegExp(`-File "C:\\\\T\\\\ks-ui-1\\.ps1" -RunId ${ID} -StatusFile "C:\\\\w\\\\status\\.txt"`));
  assert.ok(ps.indexOf("Stop-ScheduledTask") < ps.indexOf("Unregister-ScheduledTask"));
  assert.match(ps, /finally \{[^]*if \(\$state -ne 'DONE'\) \{ Stop-ScheduledTask[^]*Unregister-ScheduledTask/); // stopped in finally unless it ended normally
  assert.match(ps, /-NoProfile -NonInteractive -ExecutionPolicy Bypass/); // a missing mandatory parameter fails at once
  assert.match(ps, /LastTaskResult/);
  assert.match(ps, /AddSeconds\(30\)/);
  assert.doesNotMatch(ps, /RunLevel Highest/);
  assert.match(buildRunnerScript({ runId: ID, taskName: "t", remoteScriptWin: "C:\\T\\a.ps1", statusWinPath: "C:\\s", timeoutSec: 5, highest: true }), /-RunLevel Highest/);
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(ps));
  assert.throws(() => buildRunnerScript({ runId: "not-a-uuid", taskName: "t", remoteScriptWin: "C:\\T\\a.ps1", statusWinPath: "C:\\s", timeoutSec: 5 }), UsageError);
});

// ---- the wrapper against fake ssh and scp programs ----

const SSH_SHIM = `#!/usr/bin/env node
const fs = require("fs"), path = require("path");
const dir = process.env.KSWT_SHIM_DIR;
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, "ssh.log"), JSON.stringify(args) + "\\n");
const m = /-File (\\S+)/.exec(args[1] || "");
if (!m) process.exit(0);
const copy = path.join(dir, "scp", m[1].split("\\\\").pop());
if (!fs.existsSync(copy)) process.exit(0);
const text = fs.readFileSync(copy, "utf8");
if (!text.includes("KSWT_STATE")) process.exit(0);
const id = /KSWT_DATA:([0-9a-f-]{36}):/.exec(text)[1];
const sc = JSON.parse(fs.readFileSync(process.env.KSWT_SHIM_SCENARIO, "utf8"));
if (sc.sshExit) { process.stderr.write("ssh: fake transport failure\\n"); process.exit(sc.sshExit); }
const out = [];
if (sc.noise) out.push(sc.noise);
if (sc.state !== null) out.push("KSWT_STATE=" + sc.state);
if (sc.taskResult !== null) out.push("KSWT_TASK_RESULT=" + sc.taskResult);
if (sc.state === "DONE") {
  if (sc.raw === null) out.push("KSWT_FILE=missing");
  else out.push("KSWT_DATA:" + id + ":" + Buffer.from(sc.raw.split("{ID}").join(id), "utf8").toString("base64"));
}
process.stdout.write(out.join("\\r\\n") + "\\r\\n");
`;
const SCP_SHIM = `#!/usr/bin/env node
const fs = require("fs"), path = require("path");
const dir = process.env.KSWT_SHIM_DIR;
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, "scp.log"), JSON.stringify(args) + "\\n");
if (process.env.KSWT_SCP_FAIL) process.exit(Number(process.env.KSWT_SCP_FAIL) || 1);
fs.mkdirSync(path.join(dir, "scp"), { recursive: true });
fs.copyFileSync(args[0], path.join(dir, "scp", args[1].split("/").pop()));
`;

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "ks-wt-test-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  for (const [name, src] of [["ssh", SSH_SHIM], ["scp", SCP_SHIM]]) {
    writeFileSync(join(bin, name), src);
    chmodSync(join(bin, name), 0o755);
  }
  const fixture = join(dir, "fixture.ps1");
  writeFileSync(fixture, "# harmless fixture\n");
  const wrapper = (scenario, args = [fixture, "C:\\aiDevTest\\status.txt", "5"], extraEnv = {}) => {
    writeFileSync(join(dir, "scenario.json"), JSON.stringify(scenario));
    const res = spawnSync(process.execPath, [SCRIPT, "run-ui-task", ...args], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, KSWT_SHIM_DIR: dir, KSWT_SHIM_SCENARIO: join(dir, "scenario.json"), ...extraEnv },
    });
    return res;
  };
  return { dir, fixture, wrapper, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const done = (taskResult, raw, more = {}) => ({ state: "DONE", taskResult, raw, ...more });

// issue: AST-008
test("wrapper exit codes (fake ssh and scp)", () => {
  const sb = sandbox();
  try {
    const cases = [
      ["PASS", done(0, "log\r\n{\"runId\":\"{ID}\",\"result\":\"PASS\"}\r\n"), 0, /VERDICT=PASS EXIT=0/],
      ["PASS with BOM", done(0, "\uFEFF{\"runId\":\"{ID}\",\"result\":\"PASS\"}"), 0, /VERDICT=PASS/],
      ["FAIL", done(0, "{\"runId\":\"{ID}\",\"result\":\"FAIL\"}"), 2, /VERDICT=FAIL EXIT=2/],
      ["malformed", done(0, "{\"result\":"), 3, /VERDICT=MALFORMED EXIT=3/],
      ["empty", done(0, ""), 3, /VERDICT=EMPTY EXIT=3/],
      ["stale", done(0, `{"runId":"${OLD}","result":"PASS"}`), 4, /VERDICT=RUN_ID_MISMATCH EXIT=4/],
      ["missing file", done(0, null), 5, /VERDICT=MISSING EXIT=5/],
      ["timeout", { state: "TIMEOUT", taskResult: null, raw: null }, 5, /VERDICT=TIMEOUT EXIT=5/],
      ["task failed", done(1, "{\"runId\":\"{ID}\",\"result\":\"PASS\"}"), 6, /VERDICT=TASK_FAILED EXIT=6/],
      ["task crashed before status", done(-196608, null), 6, /VERDICT=TASK_FAILED EXIT=6/],
      ["legacy status", done(0, "PASS"), 7, /VERDICT=UNVERIFIED EXIT=7[^]*UNVERIFIED:/],
      ["no state at all", { state: null, taskResult: null, raw: null }, 1, /VERDICT=TRANSPORT_ERROR EXIT=1/],
      ["ssh failure", { sshExit: 255 }, 1, /VERDICT=TRANSPORT_ERROR EXIT=1/],
    ];
    for (const [name, scenario, code, pattern] of cases) {
      const res = sb.wrapper(scenario);
      assert.equal(res.status, code, `${name}: ${res.stdout}${res.stderr}`);
      assert.match(res.stdout, pattern, name);
      assert.doesNotMatch(res.stdout, /^STATUS=/m, name);
    }
  } finally { sb.cleanup(); }
});

// issue: AST-008
test("wrapper prints the raw status between ID-bound markers and passes -RunId and -StatusFile to the task", () => {
  const sb = sandbox();
  try {
    const res = sb.wrapper(done(0, "step ok\r\n{\"runId\":\"{ID}\",\"result\":\"PASS\"}\r\n"));
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const id = /^RUN_ID=([0-9a-f-]{36})$/m.exec(res.stdout)[1];
    assert.match(res.stdout, new RegExp(`KSWT_BEGIN:${id}\\nRAW: step ok\\nRAW: \\{"runId":"${id}","result":"PASS"\\}\\nKSWT_END:${id}`));
    assert.doesNotMatch(res.stdout, /^\{/m); // raw lines never start a line of their own: callers use the exit code
    const copies = readdirSync(join(sb.dir, "scp"));
    const runner = copies.map((f) => readFileSync(join(sb.dir, "scp", f), "utf8")).find((t) => t.includes("KSWT_STATE"));
    assert.ok(runner.includes(`-RunId ${id} -StatusFile "C:\\aiDevTest\\status.txt"`), runner);
    // a second run gets a fresh ID
    const again = sb.wrapper(done(0, "{\"runId\":\"{ID}\",\"result\":\"PASS\"}"));
    assert.notEqual(/^RUN_ID=(\S+)$/m.exec(again.stdout)[1], id);
  } finally { sb.cleanup(); }
});

// issue: AST-008
test("wrapper refuses bad paths and options before any ssh or scp call", () => {
  const sb = sandbox();
  try {
    const scenario = done(0, "{\"runId\":\"{ID}\",\"result\":\"PASS\"}");
    for (const args of [
      [sb.fixture, "C:\\a'b\\s.txt", "5"],
      [sb.fixture, 'C:\\a"b\\s.txt', "5"],
      [sb.fixture, "C:\\a\nb\\s.txt", "5"],
      [sb.fixture, "C:\\s.txt", "0"],
      [sb.fixture, "C:\\s.txt", "abc"],
      [sb.fixture, "C:\\s.txt", "5", "admin"],
      [join(sb.dir, "missing.ps1"), "C:\\s.txt", "5"],
    ]) {
      const res = sb.wrapper(scenario, args);
      assert.equal(res.status, 1, JSON.stringify(args));
      assert.match(res.stderr, /win-test\.mjs:/);
    }
    assert.equal(existsSync(join(sb.dir, "ssh.log")), false);
    assert.equal(existsSync(join(sb.dir, "scp.log")), false);
  } finally { sb.cleanup(); }
});

test("a failing scp stops the run with a nonzero exit", () => {
  const sb = sandbox();
  try {
    const res = sb.wrapper(done(0, "{\"runId\":\"{ID}\",\"result\":\"PASS\"}"), undefined, { KSWT_SCP_FAIL: "1" });
    assert.equal(res.status, 1);
    assert.doesNotMatch(res.stdout, /VERDICT=PASS/);
  } finally { sb.cleanup(); }
});

// issue: AST-008
test("extra script arguments are passed after -RunId and -StatusFile, and refused when they could break out", () => {
  assert.equal(scriptArgs(["-Msi", "C:\\ks-windows-test\\dev\\ks jp.msi", "-Media", "C:\\m.mp4"]), ' -Msi "C:\\ks-windows-test\\dev\\ks jp.msi" -Media C:\\m.mp4');
  assert.equal(scriptArgs([]), "");
  for (const bad of ["a'b", 'a"b', "a\nb", "a\rb", "a\0b", "", "-RunId", "-statusfile", "-RUNID"]) assert.throws(() => scriptArgs([bad]), UsageError, JSON.stringify(bad));
  const ps = buildRunnerScript({ runId: ID, taskName: "t", remoteScriptWin: "C:\\T\\a.ps1", statusWinPath: "C:\\w\\s.txt", timeoutSec: 5, extraArgs: ["-Setup", "C:\\x\\dm-setup.exe"] });
  assert.ok(ps.includes(`-RunId ${ID} -StatusFile "C:\\w\\s.txt" -Setup C:\\x\\dm-setup.exe'`), ps);
});

// issue: AST-008
test("the status path must be absolute with a drive letter", () => {
  for (const ok of ["C:\\a\\s.txt", "d:/a/s.txt"]) assert.equal(assertStatusPath(ok), ok);
  for (const bad of ["s.txt", "a\\s.txt", "\\\\server\\share\\s.txt", "\\s.txt", "C:s.txt", ""]) assert.throws(() => assertStatusPath(bad), UsageError, JSON.stringify(bad));
});

// issue: AST-008
test("evaluateStatus: UTF-16 text is UNVERIFIED, never a pass", () => {
  const utf16 = (text) => Buffer.from(`\uFEFF${text}`, "utf16le").toString("utf8"); // what the wrapper sees after decoding the bytes as UTF-8
  const r = evaluateStatus(utf16(`${j(ID, "PASS")}\r\n`), ID);
  assert.deepEqual([r.ok, r.verdict, r.code], [false, "UNVERIFIED", EXIT.UNVERIFIED]);
  assert.equal(evaluateStatus(utf16(j(ID, "FAIL")), ID).code, EXIT.UNVERIFIED);
  assert.equal(evaluateStatus(`log \uFFFD from a legacy code page\n${j(ID, "PASS")}`, ID).ok, true); // damage above the last line does not matter
});

// issue: AST-008
test("scp and ssh failures always exit 1, whatever code they return; extra arguments reach the task", () => {
  const sb = sandbox();
  try {
    const scenario = done(0, "{\"runId\":\"{ID}\",\"result\":\"PASS\"}");
    for (const code of ["2", "3", "4", "5", "6", "7"]) {
      const res = sb.wrapper(scenario, undefined, { KSWT_SCP_FAIL: code });
      assert.equal(res.status, 1, `scp exit ${code}: ${res.stdout}${res.stderr}`);
    }
    assert.equal(sb.wrapper({ sshExit: 6 }).status, 1);
    const ok = sb.wrapper(scenario, [sb.fixture, "C:\\aiDevTest\\status.txt", "5", "--", "-Msi", "C:\\x\\a.msi"]);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const runner = readdirSync(join(sb.dir, "scp")).sort().map((f) => readFileSync(join(sb.dir, "scp", f), "utf8")).filter((t) => t.includes("KSWT_STATE")).at(-1); // the newest run
    assert.match(runner, /-StatusFile "C:\\aiDevTest\\status.txt" -Msi C:\\x\\a\.msi'/);
    // extras are checked before anything is sent
    const bad = sb.wrapper(scenario, [sb.fixture, "C:\\aiDevTest\\s2.txt", "5", "--", "-Msi", "a'b"]);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /script argument/);
    assert.equal(sb.wrapper(scenario, [sb.fixture, "relative.txt", "5"]).status, 1);
  } finally { sb.cleanup(); }
});

// The laptop's host alias and account come from the environment; nothing about it is in this repository.
test("the host alias and the account come from KS_WIN_HOST and KS_WIN_ACCOUNT; a missing account says what to set", () => {
  assert.equal(winHost(), "win-test");
  process.env.KS_WIN_HOST = "lab-box";
  try { assert.equal(winHost(), "lab-box"); process.env.KS_WIN_HOST = "bad host;rm"; assert.throws(() => winHost(), /KS_WIN_HOST/); } finally { delete process.env.KS_WIN_HOST; }
  assert.equal(winAccount(), "TESTPC\\tester");
  const saved = process.env.KS_WIN_ACCOUNT;
  try {
    delete process.env.KS_WIN_ACCOUNT;
    assert.throws(() => winAccount(), /KS_WIN_ACCOUNT is not set[^]*devices\.md of the private repository/);
    process.env.KS_WIN_ACCOUNT = "tester";
    assert.throws(() => winAccount(), /MACHINE\\user/);
    process.env.KS_WIN_ACCOUNT = "TESTPC\\te'ster";
    assert.throws(() => winAccount(), UsageError);
  } finally { process.env.KS_WIN_ACCOUNT = saved; }
  assert.match(buildRunnerScript({ runId: ID, taskName: "t", remoteScriptWin: "C:\\T\\a.ps1", statusWinPath: "C:\\s", timeoutSec: 5 }), /-UserId 'TESTPC\\tester'/);
  const res = spawnSync(process.execPath, [SCRIPT, "doctor"], { encoding: "utf8", env: { ...process.env, KS_WIN_ACCOUNT: "" } });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /win-test\.mjs: KS_WIN_ACCOUNT is not set/);
});

test("the wrapper reaches the laptop under KS_WIN_HOST and uses the account's own temporary folder", () => {
  const sb = sandbox();
  try {
    const run = sb.wrapper(done(0, "{\"runId\":\"{ID}\",\"result\":\"PASS\"}"), undefined, { KS_WIN_HOST: "lab-box" });
    assert.equal(run.status, 0, run.stderr);
    const ssh = readFileSync(join(sb.dir, "ssh.log"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const scp = readFileSync(join(sb.dir, "scp.log"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.ok(ssh.every((a) => a[0] === "lab-box"), "every ssh call goes to the configured host");
    assert.ok(scp.every((a) => a[1].startsWith("lab-box:C:/Users/tester/AppData/Local/Temp/")), "scp copies into the account's temp folder");
    assert.match(ssh[0][1], /-File C:\\Users\\tester\\AppData\\Local\\Temp\\ks-wt-/);
  } finally { sb.cleanup(); }
});
