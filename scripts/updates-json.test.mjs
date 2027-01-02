// updates.json, the in-app updater's manifest (D67 spec section 3): collect-apps.mjs against a local stub of the GitHub API.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildUpdates, changelogSection, isSafeSegment, isWithdrawn, listReleases, manifestText, summaryOf } from "../.github/scripts/collect-apps.mjs";

const COLLECT = fileURLToPath(new URL("../.github/scripts/collect-apps.mjs", import.meta.url));
const HEX = (c) => c.repeat(64);

const asset = (repo, tag, name, extra = {}) => ({ name, size: 1000, digest: `sha256:${HEX("a")}`,
  browser_download_url: `https://github.com/kslabs-apps/${repo}/releases/download/${tag}/${name}`, ...extra });
const release = (repo, tag, names, extra = {}) => ({ tag_name: tag, draft: false, prerelease: false, published_at: "2026-12-18T00:00:00Z",
  html_url: `https://github.com/kslabs-apps/${repo}/releases/tag/${tag}`, assets: names.map((n) => asset(repo, tag, n)), ...extra });

/** A GitHub API stub: repositories with a card, releases (or a status code) and changelogs by tag (or a status code). */
function stub(repos) {
  const calls = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    calls.push(req.url);
    const json = (o) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
    const fail = (code) => { res.statusCode = code; res.end("{}"); };
    if (url.pathname === "/orgs/kslabs-apps/repos") return json(repos.map((r) => ({ name: r.name, full_name: `kslabs-apps/${r.name}`, fork: false, archived: false, private: false })));
    const m = /^\/repos\/kslabs-apps\/([\w.-]+)\/(contents\/ks-suite\.json|contents\/CHANGELOG\.md|releases)$/.exec(url.pathname);
    const r = m && repos.find((x) => x.name === m[1]);
    if (!r) return fail(404);
    if (m[2] === "contents/ks-suite.json") return r.card ? res.end(JSON.stringify(r.card)) : fail(404);
    if (m[2] === "releases") return typeof r.releases === "number" ? fail(r.releases) : json(r.releases ?? []);
    const log = r.changelogs?.[url.searchParams.get("ref")];
    if (typeof log === "number") return fail(log);
    return log == null ? fail(404) : res.end(log);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}`, calls, close: () => server.close() })));
}

const card = (name, platforms) => ({ name, group: "devtools", icon: "x", platforms, tagline: { en: "t", hi: "t" } });
const ALL = ["android", "google-tv", "macos", "windows"];

async function collect(repos, { previous, registry } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kslabs-updates-"));
  const api = await stub(repos);
  try {
    const file = join(dir, "apps.json");
    writeFileSync(file, JSON.stringify({ groups: [{ id: "devtools", title: { en: "d", hi: "d" } }], apps: [] }));
    if (previous) writeFileSync(join(dir, "updates.json"), typeof previous === "string" ? previous : JSON.stringify(previous));
    const out = await new Promise((resolve) => {
      const child = spawn(process.execPath, [COLLECT, file], { env: { ...process.env, KS_GITHUB_API: api.url, KS_REGISTRY: join(dir, "none.json") }, stdio: ["ignore", "pipe", "pipe"] });
      let text = "";
      child.stdout.on("data", (d) => { text += d; });
      child.stderr.on("data", (d) => { text += d; });
      child.on("close", (code) => resolve({ code, text }));
    });
    assert.equal(out.code, 0, out.text);
    return { out: out.text, updates: JSON.parse(readFileSync(join(dir, "updates.json"), "utf8")), raw: readFileSync(join(dir, "updates.json"), "utf8"),
      apps: JSON.parse(readFileSync(file, "utf8")), calls: api.calls };
  } finally { api.close(); rmSync(dir, { recursive: true, force: true }); }
}

test("updates.json: app -> part -> platform with version, tag, asset and the digest's sha256; the page's own apps.json stays as before", async () => {
  const names = ["ks-jaiplayer-v1.17.1.apk", "ks-jaiplayer-v1.17.1-google-tv.apk", "ks-jaiplayer-v1.17.1-macos-arm64.dmg", "ks-jaiplayer-v1.17.1-windows-x64.msi", "SHA256SUMS", "SHA256SUMS.sig"];
  const rel = release("jaiplayer", "v1.17.1", names);
  rel.assets[0].digest = `sha256:${HEX("b")}`;
  rel.assets[1].digest = undefined; // no digest: no sha256 field
  const { updates, apps } = await collect([{ name: "jaiplayer", card: card("JaiPlayer", ALL), releases: [rel],
    changelogs: { "v1.17.1": "# Changelog\n\n## [1.17.1] - 2026-12-18\n\n- **Sound:** Dolby on 16 KB phones.\n- **Windows:** smaller window.\n" } }]);
  assert.equal(updates.schema, 1);
  assert.match(updates.generated, /^\d{4}-\d\d-\d\dT/);
  const j = updates.apps.jaiplayer;
  assert.deepEqual(Object.keys(j), ["app", "summary", "notesUrl"]);
  assert.deepEqual(j.app.android, { version: "1.17.1", tag: "v1.17.1", asset: "ks-jaiplayer-v1.17.1.apk", size: 1000, sha256: HEX("b") });
  assert.deepEqual(j.app["google-tv"], { version: "1.17.1", tag: "v1.17.1", asset: "ks-jaiplayer-v1.17.1-google-tv.apk", size: 1000 });
  assert.equal(j.app.windows.asset, "ks-jaiplayer-v1.17.1-windows-x64.msi");
  assert.equal(j.app.macos.sha256, HEX("a"));
  assert.deepEqual(j.summary, ["Sound: Dolby on 16 KB phones", "smaller window"]);
  assert.equal(j.notesUrl, "https://github.com/kslabs-apps/jaiplayer/releases/tag/v1.17.1");
  assert.equal(apps.apps[0].builds.windows.file, "ks-jaiplayer-v1.17.1-windows-x64.msi");
  assert.ok(!("digest" in apps.apps[0].builds.windows) && !("sha256" in apps.apps[0].builds.windows));
});

test("updates.json: no drafts, no pre-releases, the Chrome extension apart from the platforms; .exe beats .msi without changing apps.json's choice", async () => {
  const { updates, apps } = await collect([{ name: "garuda-downloader", card: card("Garuda", ["macos", "windows", "chrome"]), releases: [
    release("garuda-downloader", "v0.8.0", ["ks-dm-v0.8.0-windows-x64-setup.exe"], { draft: true }),
    release("garuda-downloader", "v0.7.5", ["ks-dm-v0.7.5-windows-x64-setup.exe"], { prerelease: true }),
    release("garuda-downloader", "v0.7.0", ["ks-dm-v0.7.0-macos-arm64.dmg", "ks-dm-v0.7.0-windows-x64.msi", "ks-dm-v0.7.0-windows-x64-setup.exe", "ks-dm-extension-v0.7.0.zip"]),
  ] }]);
  const e = updates.apps["garuda-downloader"];
  assert.deepEqual(Object.keys(e.app), ["macos", "windows"], "no chrome");
  // (the store shows the extension's version and size; no updater may take it for a platform)
  assert.deepEqual(e.extension, { version: "0.7.0", tag: "v0.7.0", asset: "ks-dm-extension-v0.7.0.zip", size: 1000, sha256: HEX("a") });
  assert.equal(e.app.windows.version, "0.7.0", "neither the draft nor the pre-release");
  assert.equal(e.app.windows.asset, "ks-dm-v0.7.0-windows-x64-setup.exe");
  assert.equal(apps.apps[0].builds.windows.tag, "v0.7.5", "apps.json still follows its own rules");
  assert.equal(apps.apps[0].builds.windows.file, "ks-dm-v0.7.5-windows-x64-setup.exe");
  const { parts } = buildUpdates([release("x", "v1.0.0", ["a.msi", "a-setup.exe"].map((n) => n))], { repo: "kslabs-apps/x", platforms: ["windows"] });
  assert.equal(parts.app.windows.asset, "a-setup.exe");
});

test("updates.json: griha-hub has the parts client and server, by an explicit rule on the file name; other apps only app", async () => {
  const tag = "v1.12.0";
  const { updates } = await collect([
    { name: "griha-hub", card: card("Griha Hub", ALL), releases: [release("griha-hub", tag, [
      "griha-hub-v1.12.0.apk", "griha-hub-v1.12.0-google-tv.apk", "griha-hub-v1.12.0-macos-arm64.dmg", "griha-hub-v1.12.0-windows-x64-setup.exe",
      "griha-hub-v1.12.0-server-macos-arm64.dmg", "griha-hub-v1.12.0-server-windows-x64-setup.exe"])] },
    { name: "potli-zip", card: card("Potli Zip", ["macos"]), releases: [release("potli-zip", "v1.0.0", ["potli-v1.0.0-server-macos-arm64.dmg"])] },
  ]);
  const g = updates.apps["griha-hub"];
  assert.deepEqual(Object.keys(g), ["client", "server", "summary", "notesUrl"]);
  assert.deepEqual(Object.keys(g.client), ["android", "google-tv", "macos", "windows"]);
  assert.deepEqual(Object.keys(g.server), ["macos", "windows"]);
  assert.equal(g.server.macos.asset, "griha-hub-v1.12.0-server-macos-arm64.dmg");
  assert.equal(g.client.macos.asset, "griha-hub-v1.12.0-macos-arm64.dmg");
  assert.deepEqual(Object.keys(updates.apps["potli-zip"]), ["app", "summary", "notesUrl"], "no guessing for other apps");
});

test("updates.json: the newest build per part and platform; one tag puts summary at app level, different tags put it in each platform entry", async () => {
  const log = (v, w) => `## [${v}] - 2026-12-01\n\n- **${w}:** x\n`;
  const { updates } = await collect([{ name: "kavach-vault", card: card("Kavach", ["android", "macos", "windows"]),
    releases: [
      release("kavach-vault", "android-v1.5.0", ["ks-vault-v1.5.0.apk"]),
      release("kavach-vault", "mac-v1.4.0", ["ks-vault-v1.4.0-macos-arm64.dmg"]),
      release("kavach-vault", "mac-v1.3.0", ["ks-vault-v1.3.0-macos-arm64.dmg"]),
      release("kavach-vault", "windows-v1.4.0", ["ks-vault-v1.4.0-windows-x64.msi"]),
    ],
    changelogs: { "android-v1.5.0": log("1.5.0", "Android news"), "mac-v1.4.0": "## [macOS 1.4.0] - 2026-12-01\n\n- **Mac news:** x\n\n## [Windows 1.4.0] - 2026-12-01\n\n- **Win news:** y\n", "windows-v1.4.0": "## [macOS 1.4.0] - d\n\n- **Mac news:** x\n\n## [Windows 1.4.0] - d\n\n- **Win news:** y\n" } }]);
  const k = updates.apps["kavach-vault"];
  assert.deepEqual(Object.keys(k), ["app"], "tags differ: no app-level summary");
  assert.deepEqual(k.app.android.summary, ["Android news: x"]);
  assert.equal(k.app.android.notesUrl, "https://github.com/kslabs-apps/kavach-vault/releases/tag/android-v1.5.0");
  assert.equal(k.app.macos.version, "1.4.0");
  assert.deepEqual(k.app.macos.summary, ["Mac news: x"], "the section of the platform's own tag");
  assert.deepEqual(k.app.windows.summary, ["Win news: y"]);
});

test("summaryOf: bold leads, plain fallback, limits, plain text only", () => {
  assert.deepEqual(summaryOf("- **Sound:** a\n- **Windows.** b\n- plain\n"), ["Sound: a", "b", "plain"]);
  assert.deepEqual(summaryOf("- **[Link](http://x) and `code`:** a\n"), ["Link and code: a"]);
  assert.deepEqual(summaryOf("- One [site](http://x) thing.\n- Two `b`:\n- Three **bold** here\n- Four\n"), ["One site thing", "Two b", "Three bold here", "Four"], "plain bullets");
  assert.equal(summaryOf("- **a**\n- **b**\n- **c**\n- **d**\n- **e**\n- **f**\n").length, 5);
  const long = summaryOf(`- ${"word ".repeat(100)}\n`);
  assert.equal(long.length, 1);
  assert.ok(long[0].length <= 100 && /word…$/.test(long[0]));
  const many = summaryOf(Array.from({ length: 5 }, (_, i) => `- **${"x".repeat(90)}${i}**`).join("\n"));
  assert.ok(many.join("").length <= 400 && many.length >= 4);
  assert.deepEqual(summaryOf(null), []);
  assert.deepEqual(summaryOf("no bullets"), []);
});

test("changelogSection reads every heading style and never the [Unreleased] section", () => {
  const text = "# Changelog\n\n## [Unreleased]\n\n- **Held:** x\n\n## 1.1.0 · 2026-12-18\n\n- **Dot:** a\n\n## [0.7.0] - 2026-12-18\n\n- **Bracket:** b\n\n## [macOS 0.2.1] - 2026-12-14\n\n- **Mac:** c\n\n## [Windows 0.2.1] - d\n\n- **Win:** e\n\n## v1.10.0\n\n- **Tenth:** f\n";
  assert.deepEqual(summaryOf(changelogSection(text, "1.1.0")), ["Dot: a"]);
  assert.deepEqual(summaryOf(changelogSection(text, "0.7.0")), ["Bracket: b"]);
  assert.deepEqual(summaryOf(changelogSection(text, "0.2.1", "macos")), ["c"]);
  assert.deepEqual(summaryOf(changelogSection(text, "0.2.1", "windows")), ["Win: e"]);
  assert.deepEqual(summaryOf(changelogSection(text, "1.10.0")), ["Tenth: f"]);
  assert.equal(changelogSection(text, "1.1"), null);
  assert.equal(changelogSection(text, "9.9.9"), null, "released notes still under [Unreleased]: no section, no summary");
  assert.equal(changelogSection(text, "1.10.0").includes("Dot"), false);
});

test("updates.json: a missing or unreadable changelog warns and gives [], and reads the file at the release's tag", async () => {
  const repos = [
    { name: "a-app", card: card("A", ["android"]), releases: [release("a-app", "v1.0.0", ["a-v1.0.0.apk"])], changelogs: { "v1.0.0": 500 } },
    { name: "b-app", card: card("B", ["android"]), releases: [release("b-app", "v2.0.0", ["b-v2.0.0.apk"])], changelogs: { "v2.0.0": "## [Unreleased]\n\n- **Held:** x\n" } },
    { name: "c-app", card: card("C", ["android"]), releases: [release("c-app", "v3.0.0", ["c-v3.0.0.apk"])] },
  ];
  const { updates, out, calls } = await collect(repos);
  for (const n of ["a-app", "b-app", "c-app"]) assert.deepEqual(updates.apps[n].summary, [], n);
  assert.match(out, /::warning::.*a-app.*CHANGELOG\.md at v1\.0\.0/);
  assert.match(out, /::warning::.*c-app.*no CHANGELOG\.md at v3\.0\.0/);
  assert.ok(calls.includes("/repos/kslabs-apps/b-app/contents/CHANGELOG.md?ref=v2.0.0"));
});

test("updates.json: an unsafe tag or file name is left out with a warning; isSafeSegment follows spec 4.4", async () => {
  for (const bad of ["", "a/b", "a\\b", "a..b", "a?b", "a#b", "a%2fb", "a\nb", " a", "a ", "x".repeat(201)]) assert.equal(isSafeSegment(bad), false, JSON.stringify(bad));
  assert.equal(isSafeSegment("ks-app-v1.2.3-windows-x64.msi"), true);
  const { updates, out } = await collect([{ name: "evil", card: card("Evil", ["android", "macos"]), releases: [
    release("evil", "v1.0.0", ["ok-v1.0.0.apk", "bad name%2f.dmg", "evil ..dmg"]),
  ] }]);
  assert.deepEqual(Object.keys(updates.apps.evil.app), ["android"]);
  assert.match(out, /::warning::updates\.json: left out evil/);
});

test("updates.json: a failed releases call keeps the app's previous entry, or leaves only that app out", async () => {
  const entry = { app: { android: { version: "1.0.0", tag: "v1.0.0", asset: "a.apk" } }, summary: ["Old"], notesUrl: "https://github.com/kslabs-apps/kept/releases/tag/v1.0.0" };
  const repos = [
    { name: "kept", card: card("Kept", ["android"]), releases: 500 },
    { name: "lost", card: card("Lost", ["android"]), releases: 502 },
    { name: "fine", card: card("Fine", ["android"]), releases: [release("fine", "v1.0.0", ["f-v1.0.0.apk"])] },
  ];
  const { updates, out } = await collect(repos, { previous: { schema: 1, generated: "2026-01-01T00:00:00Z", apps: { kept: entry, lost: undefined } } });
  assert.deepEqual(updates.apps.kept, entry);
  assert.ok(!("lost" in updates.apps));
  assert.ok(updates.apps.fine);
  assert.match(out, /no earlier entry for lost/);
});

test("updates.json: generated keeps its old value when nothing else changed, so the ETag is stable", async () => {
  const repos = [{ name: "fine", card: card("Fine", ["android"]), releases: [release("fine", "v1.0.0", ["f-v1.0.0.apk"])] }];
  const first = await collect(repos);
  const again = await collect(repos, { previous: first.raw });
  assert.equal(again.raw, first.raw);
  const old = { ...first.updates, generated: "2020-01-01T00:00:00Z" };
  assert.equal((await collect(repos, { previous: old })).updates.generated, "2020-01-01T00:00:00Z");
  const changed = await collect([{ ...repos[0], releases: [release("fine", "v1.1.0", ["f-v1.1.0.apk"])] }], { previous: old });
  assert.notEqual(changed.updates.generated, "2020-01-01T00:00:00Z");
  assert.equal(manifestText({ a: 1 }, { generated: "G", apps: { a: 1 } }, "N").includes('"generated": "G"'), true);
});

test("pages.yml deploys updates.json; only the workflow commits it", () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const y = read(".github/workflows/pages.yml");
  assert.match(y, /site\/updates\.json/);
  assert.match(y, /path: site\n/, "the whole site/ folder is uploaded");
  assert.doesNotMatch(read(".gitignore"), /^\/?site\/updates\.json$/m, "the CDN fallback (D73) needs it in main");
});

test("pages.yml: one job may write, and it commits only site/updates.json with [skip ci] (D73)", () => {
  const y = readFileSync(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");
  const jobs = y.slice(y.indexOf("\njobs:"));
  const job = (name) => { const i = jobs.indexOf(`\n  ${name}:\n`); const rest = jobs.slice(i + 1); const next = rest.slice(1).search(/\n  [a-z-]+:\n/); return next < 0 ? rest : rest.slice(0, next + 1); };
  assert.match(y.slice(0, y.indexOf("\njobs:")), /\npermissions:\n  contents: read\n/, "the workflow default stays read-only");
  assert.equal([...y.matchAll(/contents: write/g)].length, 1, "one job only");
  const commit = job("commit-manifest");
  assert.match(commit, /permissions:\n      contents: write\n/);
  assert.match(commit, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(commit, /git add -- site\/updates\.json\n/);
  assert.match(commit, /if \[ "\$staged" != "site\/updates\.json" \]; then .*exit 1; fi/);
  assert.match(commit, /commit -m "[^"]*\[skip ci\]"/);
  assert.match(commit, /git push origin HEAD:main\n/);
  assert.doesNotMatch(commit, /git add (-A|\.|--all)|git commit -a|--force|-f /);
  assert.match(commit, /JSON\.parse/);
  assert.match(job("build"), /permissions:\n      contents: read\n/);
});

test("issue ids are left out of the summary", () => {
  assert.deepEqual(summaryOf("- **Settings in drop-downs (JP-031):** all of them\n- **Update checks (JP-034, JP-035):** once"), ["Settings in drop-downs: all of them", "Update checks: once"]);
});

test("updates.json: withdrawn releases (<!-- ks-withdrawn -->) are excluded so the last good release is offered", () => {
  assert.equal(isWithdrawn({ body: "Notes\n\n<!-- ks-withdrawn -->\n> Withdrawn" }), true);
  assert.equal(isWithdrawn({ withdrawn: true }), true);
  assert.equal(isWithdrawn({ body: "Normal release notes" }), false);
  const { parts } = buildUpdates([
    release("kiran-beam", "mac-v1.9.0", ["ks-beam-v1.9.0-macos-arm64.dmg"], { body: "Bad\n\n<!-- ks-withdrawn -->" }),
    release("kiran-beam", "v1.8.1", ["ks-beam-v1.8.1-macos-arm64.dmg", "ks-beam-v1.8.1-windows-x64.msi"]),
    release("kiran-beam", "windows-v1.9.0", ["ks-beam-v1.9.0-windows-x64.msi"]),
  ], { repo: "kslabs-apps/kiran-beam", platforms: ["macos", "windows"] });
  assert.equal(parts.app.macos.tag, "v1.8.1", "withdrawn mac-v1.9.0 falls back to v1.8.1");
  assert.equal(parts.app.windows.tag, "windows-v1.9.0", "unwithdrawn platform stays on 1.9.0");
});

test("collect-apps: listReleases paginates past page 1 so rarely-released platforms never drop out", async () => {
  const seen = [];
  const page1 = Array.from({ length: 100 }, (_, i) => release("app", `android-v2.${i}.0`, [`a-v2.${i}.0.apk`]));
  const page2 = [release("app", "google-tv-v0.1.0", ["a-v0.1.0-google-tv.apk"])];
  const all = await listReleases("kslabs-apps/app", async (path) => {
    seen.push(path);
    if (path.endsWith("page=1")) return page1;
    if (path.endsWith("page=2")) return page2;
    return [];
  });
  assert.equal(seen.length, 2);
  assert.equal(seen[0], "/repos/kslabs-apps/app/releases?per_page=100&page=1");
  assert.equal(seen[1], "/repos/kslabs-apps/app/releases?per_page=100&page=2");
  assert.equal(all.length, 101);
  const { parts } = buildUpdates(all, { repo: "kslabs-apps/app", platforms: ["android", "google-tv"] });
  assert.equal(parts.app["google-tv"].tag, "google-tv-v0.1.0");
});

// Page 65 R1: the bold words alone said too little ("Mac", "Continue"). Lines from the apps' changelogs.
test("summaryOf: a platform label is dropped and the sentence stands alone (Griha Hub 1.14.2)", () => {
  const line = "- **Mac:** Griha Hub Server can convert films and read their details again. In 1.14.1 macOS refused to start the bundled ffmpeg and ffprobe.";
  assert.deepEqual(summaryOf(line), ["Griha Hub Server can convert films and read their details again"]);
  for (const label of ["**Windows**:", "**Android.**", "**Google TV:**"]) assert.deepEqual(summaryOf(`- ${label} Sound works again in 1.14.2. More.`), ["Sound works again in 1.14.2"]);
});

test("summaryOf: bold lead plus its first sentence (Karya 1.8.0)", () => {
  const text = `### Added
- **Work goes on without the window:** close it while an agent works, and Karya hides and finishes the work. Click it to come back. When all is done, it closes itself.
- **Updates wait:** "Install when finished" installs an update after the last answer.
- **Continue:** an answer that was cut off by a restart, a crash or an update goes on with one click.
- **The computer stays awake** while an agent works. The screen may go dark.

### Fixed
- **Installing an update** no longer cuts off running answers without asking.
- **Notices on Windows** also come when Karya is minimised and no other window is open.
`;
  assert.deepEqual(summaryOf(text), [
    "Work goes on without the window: close it while an agent works, and Karya hides and finishes…",
    "Updates wait: \"Install when finished\" installs an update after the last answer",
    "Continue: an answer that was cut off by a restart, a crash or an update goes on with one click",
    "The computer stays awake while an agent works",
    "Installing an update no longer cuts off running answers without asking",
  ]);
});

test("summaryOf: a lead that is its own sentence keeps its mark (Ludo 1.4.0, Potli Zip 1.3.0, Griha Hub 1.14.0)", () => {
  assert.deepEqual(summaryOf("- **The hiss is back:** a cut token hisses again. More.\n- **A real celebration:** a golden 3D cup drops in."),
    ["The hiss is back: a cut token hisses again", "A real celebration: a golden 3D cup drops in"]);
  assert.deepEqual(summaryOf("- **Updates that ask first:** the app looks for a new version only when you press Check for updates, or every 3 days if you turn that on. It shows what is new."),
    ["Updates that ask first: the app looks for a new version only when you press Check for updates…"]);
  assert.deepEqual(summaryOf("- **Forgot your PIN?** Set a new one. Your data stays.\n- **Restoring a backup works again.** In version 0.8.0 it always failed."),
    ["Forgot your PIN? Set a new one", "Restoring a backup works again. In version 0.8.0 it always failed"]);
  assert.deepEqual(summaryOf("- **Local \"Ends at\" clock:** Formats finish times, e.g. In the device's zone (JP-031). Next."),
    ["Local \"Ends at\" clock: Formats finish times, e.g. In the device's zone"]);
});

test("summaryOf: lines without bold, wrapped lines, version bumps and spec numbers", () => {
  assert.deepEqual(summaryOf("- An update waits while a download runs. Then it installs.\n- Moved `ks-utility` to `v0.33.1`.\n- Updated `ks-utility` to `v0.36.0` (more)."),
    ["An update waits while a download runs"]);
  assert.deepEqual(summaryOf("- **Sound:** plays\n  again after a pause. More.\n  - nested detail"), ["Sound: plays again after a pause"]);
  assert.deepEqual(summaryOf("- **Desktop window fits the video (Spec 51, J1):** yes\n- **Timing controls (J2, J3, J4):** new"), ["Desktop window fits the video: yes", "Timing controls: new"]);
});

test("summaryOf: at most 5 items, about 100 characters each and 400 in all, cut between words", () => {
  const out = summaryOf(Array.from({ length: 7 }, (_, i) => `- **Item ${i}:** ${"word ".repeat(40)}`).join("\n"));
  assert.equal(out.length, 5);
  assert.ok(out.join("").length <= 400);
  for (const item of out) assert.ok(item.length <= 100 && item.endsWith("word…"), item);
});
