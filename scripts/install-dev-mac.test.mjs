// node --test scripts/install-dev-mac.test.mjs   (macOS only: it mounts real disk images)
// Every test uses a temporary HOME, a DMG made from synthetic app bundles and PATH shims. Nothing outside
// the temporary folder is touched, and /Applications is never read or written.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./install-dev-mac.sh", import.meta.url));
const mac = process.platform === "darwin";
let n = 0;

/** A DMG holding the given .app bundles. app = { name, id, marker, exe } */
function makeDmg(dir, apps, label = "dmg") {
  const src = mkdtempSync(join(dir, "src-"));
  for (const a of apps) {
    const contents = join(src, a.name, "Contents");
    mkdirSync(join(contents, "MacOS"), { recursive: true });
    writeFileSync(join(contents, "Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${a.id}</string>${a.exe === null ? "" : "<key>CFBundleExecutable</key><string>run</string>"}</dict></plist>
`);
    writeFileSync(join(contents, "MacOS", "run"), "#!/bin/sh\nexit 0\n");
    chmodSync(join(contents, "MacOS", "run"), 0o755);
    writeFileSync(join(contents, "marker.txt"), a.marker);
  }
  const out = join(dir, `${label}-${++n}.dmg`);
  execFileSync("hdiutil", ["create", "-quiet", "-srcfolder", src, "-volname", `KSTEST${process.pid}${n}`, "-fs", "HFS+", "-format", "UDZO", out]);
  return out;
}

function setup() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "ks-inst-test-")));
  const home = join(dir, "home");
  mkdirSync(home);
  const dest = join(home, "Applications", "aiDevTest");
  const bin = join(dir, "bin");
  mkdirSync(bin);
  const shim = (name, body) => { writeFileSync(join(bin, name), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, name), 0o755); };
  const run = (dmg, { env = {}, homeDir = home } = {}) =>
    spawnSync("/bin/bash", [SCRIPT, dmg], { encoding: "utf8", env: { ...process.env, HOME: homeDir, PATH: `${bin}${delimiter}${process.env.PATH}`, ...env } });
  const installed = (name = "KS Test DEV.app") => join(dest, name);
  const marker = (name = "KS Test DEV.app") => readFileSync(join(installed(name), "Contents", "marker.txt"), "utf8");
  const stagesLeft = () => (existsSync(dest) ? readdirSync(dest).filter((f) => f.startsWith(".install.")) : []);
  const mounts = () => readdirSync("/Volumes").filter((v) => v.startsWith(`KSTEST${process.pid}`));
  return { dir, home, dest, bin, shim, run, installed, marker, stagesLeft, mounts, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const dev = (marker, extra = {}) => ({ name: "KS Test DEV.app", id: "com.ks.test.dev", marker, ...extra });
const opts = { skip: !mac && "needs macOS (hdiutil)" };

// issue: AST-009
test("a fresh install and a replacement both end with the new app and no staging folder", opts, () => {
  const t = setup();
  try {
    const first = t.run(makeDmg(t.dir, [dev("v1")]));
    assert.equal(first.status, 0, first.stderr);
    assert.equal(t.marker(), "v1");
    const second = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /installed: .*KS Test DEV\.app \(com\.ks\.test\.dev\)/);
    assert.equal(t.marker(), "v2");
    assert.deepEqual(t.stagesLeft(), []);
    assert.deepEqual(t.mounts(), []);
  } finally { t.cleanup(); }
});

// issue: AST-009
test("a failed copy leaves the installed app untouched", opts, () => {
  const t = setup();
  try {
    assert.equal(t.run(makeDmg(t.dir, [dev("v1")])).status, 0);
    t.shim("ditto", "echo 'ditto: fake copy failure' >&2; exit 1");
    const res = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.notEqual(res.status, 0);
    assert.equal(t.marker(), "v1");
    assert.ok(existsSync(join(t.installed(), "Contents", "MacOS", "run")));
    assert.deepEqual(t.stagesLeft(), []);
    assert.deepEqual(t.mounts(), []);
  } finally { t.cleanup(); }
});

// issue: AST-009
test("a failed final move puts the previous app back", opts, () => {
  const t = setup();
  try {
    assert.equal(t.run(makeDmg(t.dir, [dev("v1")])).status, 0);
    // fail the move of the staged copy into place; every other mv is real
    t.shim("mv", 'first=""; for a; do [[ "$a" == -* ]] || { [[ -n "$first" ]] || first="$a"; last="$a"; }; done\nif [[ "$first" == */previous.app || "$last" == */previous.app ]]; then exec /bin/mv "$@"; fi\n[[ "$last" == *.app ]] || exec /bin/mv "$@"\necho "mv: fake failure" >&2; exit 1');
    const res = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /previous copy restored/);
    assert.equal(t.marker(), "v1");
    assert.deepEqual(t.stagesLeft(), []);
  } finally { t.cleanup(); }
});

// issue: AST-009
test("if the old copy cannot be restored the staging folder is kept with it", opts, () => {
  const t = setup();
  try {
    assert.equal(t.run(makeDmg(t.dir, [dev("v1")])).status, 0);
    // only moving the old copy aside works; moving anything into place, including the restore, fails
    t.shim("mv", 'for a; do last="$a"; done\ncase "$last" in */previous.app) exec /bin/mv "$@" ;; *) echo "mv: fake failure" >&2; exit 1 ;; esac');
    const res = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /could not be restored/);
    const [kept] = t.stagesLeft();
    assert.ok(kept, "the stage must survive");
    assert.equal(readFileSync(join(t.dest, kept, "previous.app", "Contents", "marker.txt"), "utf8"), "v1");
  } finally { t.cleanup(); }
});

// issue: AST-009
test("an interruption after the old copy was moved aside keeps the staging folder with it", opts, () => {
  const t = setup();
  try {
    assert.equal(t.run(makeDmg(t.dir, [dev("v1")])).status, 0);
    // the old copy moves aside for real; then the script is terminated (as by a signal) before the new one is moved in
    t.shim("mv", 'for a; do last="$a"; done\ncase "$last" in */previous.app) /bin/mv "$@"; kill -TERM $PPID; sleep 5; exit 1 ;; *) exec /bin/mv "$@" ;; esac');
    const res = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.notEqual(res.status, 0);
    const [kept] = t.stagesLeft();
    assert.ok(kept, "the stage must survive an interruption");
    assert.equal(readFileSync(join(t.dest, kept, "previous.app", "Contents", "marker.txt"), "utf8"), "v1");
  } finally { t.cleanup(); }
});

test("a DEV app with a new name, without KS in front, is installed", opts, () => {
  const t = setup();
  try {
    const res = t.run(makeDmg(t.dir, [{ name: "Karya Code DEV.app", id: "com.ks.code.dev", marker: "v1" }]));
    assert.equal(res.status, 0, res.stderr);
    assert.equal(t.marker("Karya Code DEV.app"), "v1");
    assert.deepEqual(t.stagesLeft(), []);
  } finally { t.cleanup(); }
});

// issue: AST-009
test("a wrong bundle ID, a PROD-style name, two apps or no executable are refused and the old app stays", opts, () => {
  const t = setup();
  try {
    assert.equal(t.run(makeDmg(t.dir, [dev("v1")])).status, 0);
    const refused = [
      ["wrong ID", [dev("bad", { id: "com.example.other" })], /refusing bundle ID/],
      ["PROD ID", [dev("bad", { id: "com.ks.test" })], /refusing bundle ID/],
      ["PROD-style name", [{ name: "KS Test.app", id: "com.ks.test.dev", marker: "bad" }], /refusing non-DEV app bundle name/],
      ["new PROD-style name", [{ name: "Karya Code.app", id: "com.ks.test.dev", marker: "bad" }], /refusing non-DEV app bundle name/],
      ["DEV name with a PROD ID", [{ name: "Karya Code DEV.app", id: "com.ks.code", marker: "bad" }], /refusing bundle ID/],
      ["name with other signs", [{ name: "$(x) DEV.app", id: "com.ks.test.dev", marker: "bad" }], /refusing non-DEV app bundle name/],
      ["two apps", [dev("a"), { name: "KS Other DEV.app", id: "com.ks.other.dev", marker: "b" }], /expected exactly one \.app/],
      ["no executable", [dev("bad", { exe: null })], /no executable/],
    ];
    for (const [name, apps, pattern] of refused) {
      const res = t.run(makeDmg(t.dir, apps));
      assert.notEqual(res.status, 0, name);
      assert.match(res.stderr, pattern, name);
      assert.equal(t.marker(), "v1", name);
      assert.deepEqual(t.stagesLeft(), [], name);
    }
    assert.deepEqual(readdirSync(t.dest), ["KS Test DEV.app"]);
    assert.deepEqual(t.mounts(), []);
  } finally { t.cleanup(); }
});

// issue: AST-009
test("a symlinked target or destination is refused and nothing outside is touched", opts, () => {
  const t = setup();
  try {
    const outside = join(t.dir, "outside");
    mkdirSync(join(outside, "KS Test DEV.app"), { recursive: true });
    writeFileSync(join(outside, "KS Test DEV.app", "keep.txt"), "keep");
    mkdirSync(t.dest, { recursive: true });
    symlinkSync(join(outside, "KS Test DEV.app"), join(t.dest, "KS Test DEV.app"));
    let res = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /symlink target/);
    assert.equal(readFileSync(join(outside, "KS Test DEV.app", "keep.txt"), "utf8"), "keep");
    assert.deepEqual(readdirSync(join(outside, "KS Test DEV.app")), ["keep.txt"]);
    assert.ok(lstatSync(join(t.dest, "KS Test DEV.app")).isSymbolicLink());
    // the destination folder itself is a symlink
    rmSync(t.dest, { recursive: true });
    symlinkSync(outside, t.dest);
    res = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /refusing symlinked/);
    assert.deepEqual(readdirSync(outside), ["KS Test DEV.app"]);
    // and ~/Applications
    rmSync(t.dest);
    rmSync(join(t.home, "Applications"), { recursive: true });
    symlinkSync(outside, join(t.home, "Applications"));
    res = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /refusing symlinked/);
    assert.deepEqual(readdirSync(outside), ["KS Test DEV.app"]);
    assert.deepEqual(t.mounts(), []);
  } finally { t.cleanup(); }
});

// issue: AST-009
test("a running app is not replaced", opts, () => {
  const t = setup();
  try {
    assert.equal(t.run(makeDmg(t.dir, [dev("v1")])).status, 0);
    t.shim("ps", `echo "${t.installed()}/Contents/MacOS/run"`);
    const res = t.run(makeDmg(t.dir, [dev("v2")]));
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /is running; quit it first/);
    assert.equal(t.marker(), "v1");
    assert.deepEqual(t.stagesLeft(), []);
  } finally { t.cleanup(); }
});

// issue: AST-009
test("a HOME that is itself reached through a symlink still installs to the real folder", opts, () => {
  const t = setup();
  try {
    const link = join(t.dir, "home-link");
    symlinkSync(t.home, link);
    const res = t.run(makeDmg(t.dir, [dev("v1")]), { homeDir: link });
    assert.equal(res.status, 0, res.stderr);
    assert.equal(t.marker(), "v1");
  } finally { t.cleanup(); }
});

test("a missing file or argument is refused", opts, () => {
  const t = setup();
  try {
    assert.notEqual(t.run(join(t.dir, "missing.dmg")).status, 0);
    assert.equal(existsSync(t.dest), false);
  } finally { t.cleanup(); }
});
