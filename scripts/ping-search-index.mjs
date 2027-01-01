#!/usr/bin/env node
// Spec 97 — IndexNow + sitemap verification helper for kslabs-apps.github.io.
// DEFAULTS TO --dry-run (zero network requests). Pass --apply --key <indexnow-key> only after owner approval.
//
// Usage:
//   node scripts/ping-search-index.mjs [--sitemap site/sitemap.xml] [--dry-run] [--apply --key <key>]

import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SITE_HOST = "kslabs-apps.github.io";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

export function extractSitemapUrls(xml) {
  return [...String(xml).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()).filter(Boolean);
}

export function buildIndexNowPayload(urls, key, host = SITE_HOST) {
  return {
    host,
    key: key || "<INDEXNOW_KEY>",
    keyLocation: `https://${host}/${key || "<INDEXNOW_KEY>"}.txt`,
    urlList: urls,
  };
}

export function parsePingArgs(argv) {
  let apply = false;
  let sitemapPath = resolve("site/sitemap.xml");
  let key = "";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") apply = true;
    else if (a === "--dry-run") apply = false;
    else if (a === "--sitemap" && argv[i + 1]) sitemapPath = resolve(argv[++i]);
    else if (a === "--key" && argv[i + 1]) key = argv[++i];
    else if (a === "--help" || a === "-h") return { help: true };
    else throw new Error(`Unknown argument: ${a}`);
  }
  return { help: false, apply, sitemapPath, key };
}

export async function runPing(opts, fetchImpl = fetch) {
  const xml = readFileSync(opts.sitemapPath, "utf8");
  const urlList = extractSitemapUrls(xml);
  if (urlList.length < 1) throw new Error(`No URLs found in ${opts.sitemapPath}`);
  const payload = buildIndexNowPayload(urlList, opts.key);
  if (!opts.apply) {
    return { mode: "dry-run", count: urlList.length, payload, submitted: false };
  }
  if (!opts.key) throw new Error("--apply requires --key <indexnow-key>");
  const res = await fetchImpl(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`IndexNow returned HTTP ${res.status}`);
  return { mode: "apply", count: urlList.length, payload, submitted: true, status: res.status };
}

async function main() {
  const opts = parsePingArgs(process.argv.slice(2));
  if (opts.help) {
    console.log("Usage: node scripts/ping-search-index.mjs [--sitemap site/sitemap.xml] [--dry-run] [--apply --key <key>]");
    return;
  }
  const out = await runPing(opts);
  console.log(`Mode: ${out.mode.toUpperCase()} (${out.count} sitemap URLs)`);
  for (const u of out.payload.urlList) console.log(`  - ${u}`);
  if (out.mode === "dry-run") {
    console.log("\nNo network requests were made. Re-run with --apply --key <key> only after owner approval.");
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
