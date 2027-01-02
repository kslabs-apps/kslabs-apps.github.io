// node --test scripts/test/seo-static.test.mjs
// What search engines read outside the site itself. The pages: scripts/store-pages.test.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

test("README.md links Pachisi Ludo to live repo, releases, and page (no 'In development')", () => {
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  const row = readme.split("\n").find((l) => l.includes("**Pachisi Ludo**"));
  assert.ok(row, "missing Pachisi Ludo row in README.md");
  assert.doesNotMatch(row, /In development/i);
  assert.match(row, /https:\/\/github\.com\/kslabs-apps\/pachisi-ludo/);
  assert.match(row, /https:\/\/github\.com\/kslabs-apps\/pachisi-ludo\/releases/);
  assert.match(row, /https:\/\/kslabs-apps\.github\.io\/pachisi-ludo\//);
});
