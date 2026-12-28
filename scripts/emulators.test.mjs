import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const emulatorsSh = join(here, "emulators.sh");
const testAndroidBgSh = join(here, "test-android-bg.sh");

test("emulators.sh usage lists all 4 canonical AVDs and SDK lines", () => {
  const r = spawnSync("sh", [emulatorsSh, "help"], { encoding: "utf8" });
  assert.equal(r.status, 2);
  for (const name of ["ks-phone-36", "ks-tv-36", "lumio-9-55in-tv14", "ludo-android17", "android-34;google-tv"]) {
    assert.match(r.stdout, new RegExp(name));
  }
  assert.doesNotMatch(r.stdout, /ks-tv-55in|ks-tv-34|tv-55/);
});

test("emulators.sh rejects tv-55 and names lumio and phone-17", () => {
  for (const cmd of ["serial", "stop", "start"]) {
    const r = spawnSync("sh", [emulatorsSh, cmd, "tv-55"], { encoding: "utf8" });
    assert.equal(r.status, 2, `${cmd} tv-55 should exit 2`);
    assert.match(r.stderr, /phone-17/);
    assert.match(r.stderr, /lumio/);
  }
});

test("emulators.sh sets 3 GB RAM and 4 cores for lumio-9-55in-tv14", () => {
  const src = readFileSync(emulatorsSh, "utf8");
  assert.match(src, /hw\.ramSize=3072/);
  assert.match(src, /hw\.cpu\.ncore=4/);
});

test("test-android-bg.sh help lists lumio and phone-17 and rejects tv-55", () => {
  const help = spawnSync("bash", [testAndroidBgSh, "--help"], { encoding: "utf8" });
  assert.equal(help.status, 2);
  assert.match(help.stderr, /phone\|phone-17\|tv\|lumio/);
  assert.doesNotMatch(help.stderr, /tv-55/);

  const bad = spawnSync("bash", [testAndroidBgSh, "app.apk", "com.ks.app.dev", "--avd", "tv-55"], { encoding: "utf8" });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /Invalid AVD target 'tv-55'/);
});

test("docs and scripts have no stale ks-tv-55in, ks-tv-34, or tv-55 references", () => {
  const cleanFiles = [
    "AGENTS.md",
    "agents/google-tv.md",
    "skills/google-tv-dev/SKILL.md",
    "scripts/emulators.sh",
    "scripts/test-android-bg.sh",
  ];
  for (const rel of cleanFiles) {
    const text = readFileSync(join(root, rel), "utf8");
    assert.doesNotMatch(text, /ks-tv-55in|ks-tv-34|--avd tv-55|\btv-55\b/, `stale AVD reference in ${rel}`);
  }
  const googleTvAgent = readFileSync(join(root, "agents/google-tv.md"), "utf8");
  assert.match(googleTvAgent, /--avd lumio/);
  assert.match(googleTvAgent, /--avd tv\b/);
  execFileSync("sh", ["-n", emulatorsSh]);
  execFileSync("bash", ["-n", testAndroidBgSh]);
});
