// node --test scripts/downloads.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBaseline, parseLedger, platformOf, report, summarize, tables } from "./downloads.mjs";

const app = "kumasumit/ks-app";

test("each file counts for the platform in specs/download-counts.md", () => {
  const cases = {
    "ks-app-v1.0.0-macos-arm64.dmg": "mac",
    "ks-app-v1.0.0-macos-x64.dmg": "mac",
    "ks-app-v1.0.0-windows-x64.msi": "windows",
    "ks-app-v1.0.0-windows-x64-setup-beta.exe": "windows",
    "ks-app-v1.0.0.apk": "android",
    "app-release.apk": "android",
    "ks-app-v1.0.0-google-tv.apk": "google-tv",
    "ks-app-extension-v1.0.0.zip": "chrome",
    "download-baseline.json": "skip",
    "SHA256SUMS": "skip",
    "SHA256SUMS.txt": "skip",
    "ks-app-v1.0.0.apk.sha256": "skip",
    "ks-app-v1.0.0-windows-x64.msi.sig": "skip",
    "ks-app.intoto.jsonl": "skip",
    "ks-app-v1.0.0.sigstore.json": "skip",
    "ks-app-v1.0.0.aab": "skip",
    "ffmpeg-7.1.tar.xz": "skip",
    "source.tar.gz": "skip",
    "notes.pdf": null,
    "something.zip": null,
  };
  for (const [name, platform] of Object.entries(cases)) assert.equal(platformOf(name, app), platform, name);
});

test("every ks-tv-launcher APK is a Google TV download", () => {
  for (const name of ["app-release.apk", "ks-tv-launcher-v1.0.0.apk"]) {
    assert.equal(platformOf(name, "kumasumit/ks-tv-launcher"), "google-tv", name);
  }
});

const asset = (name, download_count) => ({ name, download_count });
const release = (tag_name, day, assets, more = {}) => ({ tag_name, published_at: `2026-01-${day}T00:00:00Z`, draft: false, prerelease: false, assets, ...more });

test("latest is per platform, drafts and pre-releases aside, and totals add up", () => {
  const summary = summarize(app, [
    release("v1.0.0", "01", [asset("a.dmg", 5), asset("a.apk", 7), asset("SHA256SUMS", 99), asset("odd.bin", 3)]),
    release("android-v1.1.0", "02", [asset("a.apk", 2)]),
    release("v2.0.0-rc", "03", [asset("a.apk", 4)], { prerelease: true }),
    release("v9.0.0", "04", [asset("a.apk", 1000)], { draft: true }),
  ]);
  assert.deepEqual(summary.latest.platforms.android.tag, "android-v1.1.0");
  assert.deepEqual(summary.latest.platforms.mac.tag, "v1.0.0");
  assert.equal(summary.latest.total, 7);
  assert.equal(summary.all.counts.android, 13);
  assert.equal(summary.all.total, 18);
  const data = report([summary]);
  assert.equal(data.suite.all.total, 18);
  assert.equal(data.unclassified.length, 1);
  assert.match(tables(data), /\| ks-app \| 5 \| - \| 2 \| - \| - \| 7 \|/);
});

test("a release's baseline and our logged downloads are taken off, never below zero", () => {
  const ledger = [
    { app: "ks-app", release: "v1.1.0", file: "a.dmg", count: 2 },
    { app: "ks-app", release: "v1.1.0", file: "a.dmg", count: 1 },
    { app: "ks-app", release: "v1.0.0", file: "a.apk", count: 50 },
    { app: "ks-app", release: "v1.0.0", file: "typo.apk", count: 1 },
    { app: "ks-nothing", release: "v1.0.0", file: "a.apk", count: 1 },
  ];
  const summary = summarize(app, [
    release("v1.0.0", "01", [asset("a.apk", 7)]),
    release("v1.1.0", "02", [asset("a.dmg", 10), asset("a.apk", 4), asset("download-baseline.json", 6)]),
  ], { baselines: { "v1.1.0": { files: { "a.dmg": 3, "a.apk": 4 }, earlier: [] } }, ledger });
  const [clean, mixed] = summary.releases;
  assert.deepEqual([clean.counts.mac, clean.counts.android, clean.includesOwnDownloads], [4, 0, false]);
  assert.deepEqual([mixed.counts.android, mixed.includesOwnDownloads], [0, true]);
  assert.equal(summary.all.total, 4);
  const data = report([summary], { ledger });
  assert.deepEqual(data.unmatchedOwn.map((e) => `${e.app} ${e.file}`), ["ks-app typo.apk", "ks-nothing a.apk"]);
  assert.equal(data.unclassified.length, 0);
});

test("the earlier releases' files a release run downloaded are taken off those files", () => {
  const baseline = (apk, earlier) => ({ files: { "a.apk": apk }, earlier });
  const old = { release: "v1.0.0", file: "a.apk", count: 1 };
  const summary = summarize(app, [
    release("v1.0.0", "01", [asset("a.apk", 7)]),
    release("v1.1.0", "02", [asset("a.apk", 5)]),
    release("v1.2.0", "03", [asset("a.apk", 0)]),
  ], { baselines: { "v1.1.0": baseline(1, [old]), "v1.2.0": baseline(0, [{ ...old, count: 2 }, { ...old, release: "v1.1.0" }]) } });
  assert.deepEqual(summary.releases.map((r) => [r.tag, r.total, r.includesOwnDownloads]), [
    ["v1.2.0", 0, false], ["v1.1.0", 3, false], ["v1.0.0", 4, true],
  ]);
});

test("the report is titled as downloads by others and marks releases without a baseline", () => {
  const out = tables(report([summarize(app, [release("v1.0.0", "01", [asset("a.apk", 7)])])]));
  assert.match(out, /^Downloads by others \(approximate\), /);
  assert.match(out, /v1\.0\.0 \*/);
  assert.doesNotMatch(out, /install/i);
  assert.match(tables(report([], { ledgerFound: false })), /own\.json was not found/);
});

test("a baseline or ledger in another format stops the run", () => {
  assert.deepEqual(parseBaseline('{"files": {"a.apk": 2}}'), { files: { "a.apk": 2 }, earlier: [] });
  const earlier = [{ release: "v1", file: "a.apk", count: 1 }];
  assert.deepEqual(parseBaseline(JSON.stringify({ files: {}, earlier })), { files: {}, earlier });
  for (const bad of ['{"a.apk": 2}', '{"files": {"a.apk": "2"}}', '{"files": []}', '{"files": {}, "earlier": {}}', '{"files": {}, "earlier": [{"file": "a", "count": 1}]}', "null", "not json"]) assert.throws(() => parseBaseline(bad), bad);
  assert.deepEqual(parseLedger("[]"), []);
  for (const bad of ["{}", '[{"app": "ks-app", "release": "v1", "file": "a"}]', '[{"app": "", "release": "v1", "file": "a", "count": 1}]']) assert.throws(() => parseLedger(bad), bad);
});

test("a renamed repository keeps its suite id: the ledger and the TV rule go by the id, not the repository name", () => {
  const ledger = [{ app: "ks-tv-launcher", release: "v1.0.0", file: "t.apk", count: 2 }];
  const s = summarize("kslabs-apps/sushma-tv", [release("v1.0.0", "01", [asset("t.apk", 5)])], { ledger, id: "ks-tv-launcher" });
  assert.equal(s.id, "ks-tv-launcher");
  assert.equal(s.repo, "kslabs-apps/sushma-tv");
  assert.equal(s.all.counts["google-tv"], 3, "a TV launcher APK is a Google TV download, 2 of ours taken off");
  assert.equal(s.unmatched.length, 0);
  assert.equal(platformOf("t.apk", "kslabs-apps/sushma-tv"), "android", "the repository name alone says nothing");
});
