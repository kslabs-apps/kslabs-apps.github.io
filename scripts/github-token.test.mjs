// D73: the suite's scripts never ask GitHub's API without a token (GITHUB_TOKEN or GH_TOKEN).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { githubToken, isLoopbackApi, MissingGithubToken, requireGithubToken } from "../.github/scripts/github-token.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !["GITHUB_TOKEN", "GH_TOKEN", "KS_GITHUB_API"].includes(k)));

test("GITHUB_TOKEN first, then GH_TOKEN; blank is none", () => {
  assert.equal(githubToken({ GITHUB_TOKEN: " a ", GH_TOKEN: "b" }), "a");
  assert.equal(githubToken({ GH_TOKEN: "b" }), "b");
  assert.equal(githubToken({ GITHUB_TOKEN: "  ", GH_TOKEN: "b" }), "b");
  assert.equal(githubToken({}), null);
});

test("only a server on this computer goes without a token", () => {
  for (const api of ["http://127.0.0.1:4000", "http://localhost:1", "http://[::1]:9", "http://127.10.0.3"]) assert.ok(isLoopbackApi(api), api);
  for (const api of ["https://api.github.com", "http://127.0.0.1.example.com", "http://10.0.0.1", "not a url"]) assert.ok(!isLoopbackApi(api), api);
  assert.throws(() => requireGithubToken("x.mjs", "https://api.github.com", {}), MissingGithubToken);
  assert.equal(requireGithubToken("x.mjs", "https://api.github.com", { GH_TOKEN: "t" }), "t");
  assert.equal(requireGithubToken("x.mjs", "http://127.0.0.1:1", {}), null);
});

// A server that counts requests stands in for GitHub; the scripts must stop before asking it.
async function counting(fn) {
  let asked = 0;
  const server = createServer((_, res) => { asked += 1; res.writeHead(500); res.end(); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  try { return { ...(await fn(`http://127.0.0.1:${server.address().port}`)), asked: () => asked }; } finally { await new Promise((ok) => server.close(ok)); }
}

for (const script of [".github/scripts/collect-apps.mjs", "scripts/count-downloads.mjs"]) {
  test(`${script} stops at once without a token`, () => {
    // An address that is not loopback: it would be GitHub. The script must not try it (the address does not resolve).
    const r = spawnSync(process.execPath, [script, "/dev/null"], { cwd: ROOT, env: { ...clean, KS_GITHUB_API: "https://api.github.invalid" }, encoding: "utf8", timeout: 20_000 });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /no GitHub token\. Set GITHUB_TOKEN or GH_TOKEN/);
  });

  test(`${script} sends GH_TOKEN when GITHUB_TOKEN is not set`, async () => {
    let auth = null;
    const server = createServer((req, res) => { auth ??= req.headers.authorization ?? ""; res.writeHead(404); res.end("{}"); });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    const dir = mkdtempSync(join(tmpdir(), "ks-token-"));
    const file = join(dir, "apps.json");
    copyFileSync(join(ROOT, "site/apps.json"), file);
    try {
      const api = `http://127.0.0.1:${server.address().port}`;
      await new Promise((ok) => {
        const c = spawn(process.execPath, [script, file], { cwd: ROOT, env: { ...clean, KS_GITHUB_API: api, GH_TOKEN: "tok-gh", KS_REGISTRY: join(dir, "none.json") }, stdio: "ignore" });
        c.on("exit", ok);
        setTimeout(() => c.kill(), 15_000);
      });
      assert.equal(auth, "Bearer tok-gh");
    } finally {
      await new Promise((ok) => server.close(ok));
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("a loopback stub still works without a token (the tests' way)", async () => {
  const r = await counting(async (api) => {
    return new Promise((ok) => {
      const c = spawn(process.execPath, ["scripts/count-downloads.mjs"], { cwd: ROOT, env: { ...clean, KS_GITHUB_API: api }, stdio: "ignore" });
      c.on("exit", (status) => ok({ status }));
      setTimeout(() => c.kill(), 15_000);
    });
  });
  assert.ok(r.asked() >= 1, "it asked the local stub");
});
