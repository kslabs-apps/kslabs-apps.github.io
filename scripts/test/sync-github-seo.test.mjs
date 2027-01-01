// node --test scripts/test/sync-github-seo.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  ORG_PROFILE,
  PERSONAL_PROFILE,
  REPO_SEO_CONFIG,
  buildOrgReadme,
  buildPersonalReadme,
  buildSeoPlan,
  buildStorefrontBadge,
  parseArgs,
  runSync,
} from "../sync-github-seo.mjs";
import { buildIndexNowPayload, extractSitemapUrls, runPing } from "../ping-search-index.mjs";

test("parseArgs defaults strictly to dry-run and requires explicit --apply", () => {
  assert.equal(parseArgs([]).apply, false);
  assert.equal(parseArgs(["--dry-run"]).apply, false);
  assert.equal(parseArgs(["--apply"]).apply, true);
  assert.deepEqual([...parseArgs(["--only", "user,pachisi-ludo"]).only], ["user", "pachisi-ludo"]);
  assert.throws(() => parseArgs(["--bogus"]));
});

test("runSync defaults to dry-run and executes zero live commands", () => {
  let called = 0;
  const fakeExec = () => {
    called++;
    return { status: 0, stdout: "", stderr: "" };
  };
  const res = runSync({}, fakeExec);
  assert.equal(res.mode, "dry-run");
  assert.equal(called, 0, "dry-run must NEVER invoke gh-ks.sh");
  assert.ok(res.actions.every((a) => a.status === "dry-run"));
  assert.ok(res.actions.length >= 2 + 13 * 2, `expected user+org+13+ repos actions, got ${res.actions.length}`);
});

test("runSync with explicit --apply dispatches through gh-ks.sh using sanitized payloads", () => {
  const calls = [];
  const fakeExec = (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    return { status: 0, stdout: "", stderr: "" };
  };
  const res = runSync({ apply: true, only: new Set(["user", "org", "pachisi-ludo"]) }, fakeExec);
  assert.equal(res.mode, "apply");
  assert.equal(calls.length, 4); // user PATCH, org PATCH, pachisi-ludo PATCH, pachisi-ludo topics PUT
  assert.ok(calls.every((c) => c.cmd.endsWith("scripts/gh-ks.sh")));
  assert.deepEqual(JSON.parse(calls[3].opts.input).names.slice(0, 2), ["ks-labs", "kslabs"]);
});

test("runSync with explicit --apply continues repo/topics updates when user/org return 403/404 missing scope", () => {
  const calls = [];
  const fakeExec = (_cmd, args) => {
    calls.push(args);
    if (args.includes("user")) {
      return { status: 1, stdout: "", stderr: "gh: HTTP 403: Resource not accessible by integration" };
    }
    if (args.includes("orgs/kslabs-apps")) {
      return { status: 1, stdout: "", stderr: "gh: HTTP 404: Not Found (missing admin:org scope)" };
    }
    return { status: 0, stdout: "", stderr: "" };
  };
  const res = runSync({ apply: true }, fakeExec);
  assert.equal(res.mode, "apply");
  assert.equal(calls.length, 30);
  const user = res.actions.find((a) => a.id === "user");
  const org = res.actions.find((a) => a.id === "org");
  assert.equal(user.status, "skipped-missing-scope");
  assert.equal(org.status, "skipped-missing-scope");
  assert.equal(user.hint, "gh auth refresh -h github.com -s user,admin:org");
  assert.equal(org.hint, "gh auth refresh -h github.com -s user,admin:org");
  assert.equal(res.counts.skippedMissingScope, 2);
  assert.equal(res.counts.applied, 28);
  assert.ok(
    res.actions.filter((a) => a.id.startsWith("repo:") || a.id.startsWith("topics:")).every((a) => a.status === "applied"),
  );
});

test("every repo SEO entry carries ks-labs + kslabs topics and non-stale descriptions", () => {
  assert.ok(REPO_SEO_CONFIG.length >= 13);
  for (const cfg of REPO_SEO_CONFIG) {
    assert.ok(cfg.topics.includes("ks-labs"), `${cfg.repo} missing ks-labs`);
    assert.ok(cfg.topics.includes("kslabs"), `${cfg.repo} missing kslabs`);
    assert.ok(cfg.topics.length >= 14 && cfg.topics.length <= 20, `${cfg.repo} topic count ${cfg.topics.length}`);
    assert.match(cfg.description, /KS Labs/);
    assert.doesNotMatch(cfg.description, /not released yet|In development|KS ZipExtractor/i, cfg.repo);
    assert.match(cfg.homepage, /^https:\/\/kslabs-apps\.github\.io\//);
  }
  assert.equal(PERSONAL_PROFILE.company, "@kslabs-apps");
  assert.equal(PERSONAL_PROFILE.blog, "https://kslabs-apps.github.io/");
  assert.equal(ORG_PROFILE.blog, "https://kslabs-apps.github.io/");
  assert.equal(ORG_PROFILE.name, "KS Labs");
});

test("generated README templates replace dead links and highlight Pachisi Ludo", () => {
  const dir = mkdtempSync(join(tmpdir(), "ks-seo-tpl-"));
  try {
    runSync({ writeTemplatesDir: dir }, () => {
      throw new Error("must not call exec");
    });
    const personal = readFileSync(join(dir, "kumasumit-README.md"), "utf8");
    const org = readFileSync(join(dir, "kslabs-apps-org-README.md"), "utf8");
    assert.equal(personal, buildPersonalReadme());
    assert.equal(org, buildOrgReadme());
    assert.doesNotMatch(personal, /kumasumit\/ks-suite|kumasumit\.github\.io/i);
    assert.match(personal, /Pachisi Ludo/);
    assert.match(personal, /https:\/\/kslabs-apps\.github\.io\/pachisi-ludo\//);
    assert.match(org, /Pachisi Ludo \(KS Labs Ludo\)/);
    assert.match(org, /https:\/\/github\.com\/kumasumit/);
    assert.match(org, /SHA256SUMS/);
    assert.ok(buildSeoPlan().some((a) => a.id === "repo:pachisi-ludo"));
    const badge = buildStorefrontBadge(REPO_SEO_CONFIG[0]);
    assert.match(badge, /Pachisi Ludo by KS Labs/);
    assert.match(badge, /https:\/\/kslabs-apps\.github\.io\/pachisi-ludo\//);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ping-search-index defaults to dry-run and parses 15+ sitemap URLs cleanly", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ks-ping-"));
  try {
    const sitemap = join(dir, "sitemap.xml");
    const urls = Array.from({ length: 15 }, (_, i) => `https://kslabs-apps.github.io/app-${i}/`);
    const xml = `<urlset>${urls.map((u) => `<url><loc>${u}</loc></url>`).join("")}</urlset>`;
    const { writeFileSync } = await import("node:fs");
    writeFileSync(sitemap, xml);
    assert.equal(extractSitemapUrls(xml).length, 15);
    assert.equal(buildIndexNowPayload(urls, "abc").host, "kslabs-apps.github.io");
    const res = await runPing({ apply: false, sitemapPath: sitemap, key: "" }, () => {
      throw new Error("dry-run must never fetch");
    });
    assert.equal(res.mode, "dry-run");
    assert.equal(res.count, 15);
    assert.equal(res.submitted, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
