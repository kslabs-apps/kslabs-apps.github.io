// node --test scripts/design-stack.test.mjs
// D54 design stack: DESIGN.md, the three skills (licence, notice, pinned commit, no scripts), their links, bootstrap.sh flags.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");
const SKILLS = {
  "frontend-design": { licence: "LICENSE.txt", match: /Apache License/ },
  "ui-ux-pro-max": { licence: "LICENSE", match: /MIT License/ },
  unslop: { licence: "LICENSE", match: /Attribution 4\.0 International/ },
};

function walk(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath ?? e.path, e.name));
}

test("DESIGN.md is compact, offline, linked from AGENTS.md, and covers every toolkit", () => {
  const d = read("DESIGN.md");
  assert.ok(d.trimEnd().split("\n").length <= 100, "DESIGN.md is about 100 lines at most");
  assert.match(read("AGENTS.md"), /\[DESIGN\.md\]\(DESIGN\.md\)/);
  for (const word of ["shadcn/ui", "gpui-component", "Material 3", "Devanagari", "light-dark(", "960 x 540", "Offline", "pre-release"]) assert.ok(d.includes(word) || d.toLowerCase().includes(word.toLowerCase()), `DESIGN.md mentions ${word}`);
  assert.doesNotMatch(d, /fonts\.googleapis|fonts\.gstatic|cdn\.|unpkg|jsdelivr/i);
  // the token values come from specs/design-tokens.css, not from memory
  const theme = read("specs/design-tokens.css");
  for (const hex of ["#f4f7fb", "#0b0f17", "#ffffff", "#131a26", "#0f766e", "#2dd4bf", "#0f172a", "#f1f5f9"]) {
    assert.ok(d.includes(hex) && theme.includes(hex), `${hex} is in DESIGN.md and specs/design-tokens.css`);
  }
});

test("each design skill has front matter, its licence, a notice with the pinned commit, and no code", () => {
  for (const [name, cfg] of Object.entries(SKILLS)) {
    const dir = `skills/${name}`;
    const skill = read(`${dir}/SKILL.md`);
    assert.match(skill, new RegExp(`^---\\nname: ${name}\\n`), `${name}: front matter name`);
    assert.match(skill, /\ndescription: .{40,}/);
    assert.match(read(`${dir}/${cfg.licence}`), cfg.match, `${name}: licence text`);
    const notice = read(`${dir}/NOTICE.md`);
    assert.match(notice, /commit `[0-9a-f]{40}`/, `${name}: pinned source commit`);
    assert.match(notice, /github\.com\/(anthropics\/skills|nextlevelbuilder\/ui-ux-pro-max-skill|heydamir\/unslop)/);
    for (const f of walk(join(ROOT, dir))) {
      assert.doesNotMatch(f, /\.(py|mjs|js|cjs|ts|sh|ps1|bat|exe|dll|so|dylib|webp|png|mp4)$/i, `${name}: no code or binaries (${f})`);
    }
    assert.match(skill, /DESIGN\.md/, `${name}: points to DESIGN.md`);
  }
  assert.match(read("skills/unslop/SKILL.md"), /Damir Sokolovsky/);
  assert.match(read("skills/unslop/SKILL.md"), /CC BY 4\.0/);
  assert.match(read("skills/ui-ux-pro-max/LICENSE"), /Copyright \(c\) 2024 Next Level Builder/);
  assert.match(read("skills/unslop/SKILL.md"), /pre-release pass/);
});

test("the skills hold no network or telemetry instructions", () => {
  for (const name of Object.keys(SKILLS)) {
    for (const f of walk(join(ROOT, "skills", name))) {
      if (!/\.(md|csv)$/.test(f)) continue;
      const t = readFileSync(f, "utf8");
      assert.doesNotMatch(t, /\b(curl|wget|npx|pip install|npm install)\b/i, `${f}: no install or fetch command`);
      assert.doesNotMatch(t, /fonts\.googleapis\.com|fonts\.gstatic\.com/i, `${f}: no CDN font link`);
    }
  }
});

test("the skills are discoverable: .claude/skills links, and .agents/skills.json covers skills/", () => {
  for (const name of Object.keys(SKILLS)) {
    const link = join(ROOT, ".claude/skills", name);
    assert.ok(existsSync(join(link, "SKILL.md")), `${name}: .claude/skills link resolves`);
    assert.equal(realpathSync(link), realpathSync(join(ROOT, "skills", name)));
  }
  const entries = JSON.parse(read(".agents/skills.json")).entries.map((e) => e.path);
  assert.ok(entries.includes("skills"));
});

test("bootstrap.sh links the design skills and installs the pinned agent-browser only with its flag", () => {
  const src = read("scripts/bootstrap.sh");
  assert.match(src, /AGENT_BROWSER_VERSION="0\.45\.1"/);
  assert.match(src, /--ignore-scripts/);
  const tmp = mkdtempSync(join(tmpdir(), "ks-bootstrap-ab-"));
  try {
    const shim = join(tmp, "agent-browser");
    writeFileSync(shim, "#!/bin/sh\necho agent-browser 0.0.1\n");
    chmodSync(shim, 0o755);
    const env = { ...process.env, PATH: `${tmp}:${process.env.PATH}` };
    const without = spawnSync(join(ROOT, "scripts/bootstrap.sh"), ["--dry-run"], { encoding: "utf8", env });
    assert.equal(without.status, 0, without.stderr);
    assert.doesNotMatch(without.stdout, /agent-browser/, "no flag, no agent-browser");
    for (const name of Object.keys(SKILLS)) assert.match(without.stdout, new RegExp(`link \\.claude/skills/${name} -> \\.\\./\\.\\./skills/${name}`));
    const withFlag = spawnSync(join(ROOT, "scripts/bootstrap.sh"), ["--dry-run", "--install-agent-browser"], { encoding: "utf8", env });
    assert.equal(withFlag.status, 0, withFlag.stderr);
    assert.match(withFlag.stdout, /npm install -g agent-browser@0\.45\.1 --ignore-scripts/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("agent-browser is not a dependency of any root package", () => {
  assert.doesNotMatch(read("scripts/package.json"), /agent-browser/);
});
