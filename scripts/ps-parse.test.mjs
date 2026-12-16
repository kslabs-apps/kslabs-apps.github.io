import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findPowerShell, generatedScripts, parseFiles, main } from "./ps-parse.mjs";

const shell = findPowerShell(null);
const opts = { skip: !shell && "no PowerShell on this machine (the Windows CI job requires one)" };

// issue: AST-014
test("the generated scripts exist in every shape and are ASCII", () => {
  const all = generatedScripts();
  assert.deepEqual(Object.keys(all), ["plain", "highest", "script arguments"]);
  for (const text of Object.values(all)) { assert.match(text, /KSWT_STATE/); assert.doesNotMatch(text, /[^\x00-\x7f]/); }
});

// issue: AST-014
test("PowerShell's parser accepts the generated scripts and refuses a broken one", opts, () => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "ks-ps-test-"));
  try {
    const good = [];
    for (const [label, text] of Object.entries(generatedScripts())) { const f = join(dir, `${label.replace(/\W+/g, "-")}.ps1`); writeFileSync(f, text); good.push(f); }
    const ok = parseFiles(shell, good);
    assert.equal(ok.ok, true, ok.output);
    const broken = join(dir, "broken.ps1");
    writeFileSync(broken, "if ($x { Write-Output 'unclosed'\n");
    const bad = parseFiles(shell, [...good, broken]);
    assert.equal(bad.ok, false);
    assert.match(bad.output, /PARSE ERROR .*broken\.ps1:1/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// issue: AST-014
test("main: --require fails without PowerShell; a missing extra file fails", () => {
  assert.equal(main(["/no/such/file.ps1"]), 1);
  if (shell) assert.equal(main(["--shell", "no-such-powershell-xyz", "--require"]), 1);
});
