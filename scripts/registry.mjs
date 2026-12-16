#!/usr/bin/env node
// The one place that turns a suite id (`ks-forge`) into its GitHub name ("owner/name"): suite-registry.json.
// Ids and local folder names never change; the registry holds each repository's `repo` ("owner/name") and display `name`.
// Scripts import this file; shell scripts call the command line:
//
//   node scripts/registry.mjs repo <id>          the repository of an app, ks-utility, or the root ("ks-suite") and the private one ("ks-suite-private")
//   node scripts/registry.mjs login <owner/name> the gh login that acts for that repository
//   node scripts/registry.mjs id <owner/name>    the suite id of a repository
//   node scripts/registry.mjs hub | private | site   the root, the private repository, the public site repository
//   node scripts/registry.mjs rows               one line per entry: id|repo|kind|state|name (ks-utility first)
//
// Exit 1 and no output when the id is unknown. KS_SUITE_ROOT points at another workspace root (used by the tests).

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(process.env.KS_SUITE_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), ".."));

/** The parsed suite-registry.json of `root`; throws when it is missing or not valid JSON. */
export function loadRegistry(root = ROOT) {
  return JSON.parse(readFileSync(join(root, "suite-registry.json"), "utf8"));
}

/** ks-utility first, then every app, in registry order. */
export function entries(reg) {
  return [...(reg.utility ? [reg.utility] : []), ...(reg.apps || [])];
}

/** "owner/name" of an app or ks-utility, or null. A bare slug "owner/name" that is a registered repository answers itself. */
export function repoOf(reg, id) {
  // The root and the private repository have no registry entry: their ids are "ks-suite" and "ks-suite-private".
  if (id === "ks-suite" || id === "hub") return reg.hub?.repo ?? null;
  if (id === "ks-suite-private" || id === "private") return reg.private?.repo ?? null;
  const e = entries(reg).find((x) => x.id === id || x.repo === id);
  return e?.repo ?? null;
}

/** The suite id of a repository ("owner/name" gives the id), or null. */
export function idOf(reg, repo) {
  return entries(reg).find((x) => x.repo === repo)?.id ?? null;
}

/** The gh login that acts for a repository: an organization has no login of its own, its admin's is used. */
export function loginOf(reg, repo) {
  const owner = String(repo).split("/")[0];
  return owner === reg.github?.org ? reg.github.login : owner;
}

export const hubRepo = (reg) => reg.hub?.repo ?? null;
export const privateRepo = (reg) => reg.private?.repo ?? null;
export const siteRepo = (reg) => reg.site?.repo ?? null;

/** Every entry as one printable line, for shell scripts: id|repo|kind|state|name. */
export function rows(reg) {
  return entries(reg).map((e) => [e.id, e.repo ?? "", e.kind ?? "", e.state ?? "", e.name ?? ""].join("|"));
}

function main(argv) {
  const [cmd, arg] = argv;
  const file = join(ROOT, "suite-registry.json");
  if (!existsSync(file)) { console.error(`registry: ${file} not found`); return 2; }
  const reg = loadRegistry();
  const answer = {
    repo: () => repoOf(reg, arg),
    login: () => loginOf(reg, arg),
    id: () => idOf(reg, arg),
    hub: () => hubRepo(reg),
    private: () => privateRepo(reg),
    site: () => siteRepo(reg),
    rows: () => rows(reg).join("\n"),
  }[cmd];
  if (!answer) { console.error("usage: registry.mjs repo <id> | login <owner/name> | id <owner/name> | hub | private | site | rows"); return 2; }
  const out = answer();
  if (!out) return 1;
  console.log(out);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
