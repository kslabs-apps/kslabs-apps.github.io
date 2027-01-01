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
  parseArgs,
  runSync,
} from "../sync-github-seo.mjs";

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
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
