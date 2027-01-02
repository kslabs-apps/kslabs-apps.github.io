// Opens the built store in the installed Chrome, headless, at four sizes and clicks through all of it: every page, every inside link,
// every Install button (the download itself is held back), menus, search, pictures, dice, Back; language x theme with measured contrast;
// then once more without JavaScript. Nothing is installed and nothing leaves this computer.
//
//   node scripts/site-browser-check.mjs            renders site/ first, then checks it (about a minute)
//   KS_CHROME=/path/to/chrome node scripts/site-browser-check.mjs
//
// Not part of CI's `node --test`: it needs a Chrome. Run it after every change of site/ (D80).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url))), SITE = join(ROOT, "site");
const CHROME = process.env.KS_CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(existsSync);
if (!CHROME) { console.error("No Chrome found; set KS_CHROME."); process.exit(2); }
const built = spawnSync(process.execPath, [join(ROOT, ".github/scripts/render-static.mjs"), SITE], { encoding: "utf8" });
if (built.status) { console.error(built.stderr); process.exit(1); }

const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const results = new Map();
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "POST") { let b = ""; req.on("data", (d) => { b += d; }); req.on("end", () => { results.set(url.pathname.slice(1), b); res.end(); }); return; }
  if (url.pathname === "/__check") { res.setHeader("content-type", TYPE[".html"]); res.end("<!doctype html><body style=margin:0><script src=/__check.js></script>"); return; }
  const check = url.pathname === "/__check.js";
  const file = check ? join(ROOT, "scripts/test/store-clicks.js") : join(SITE, decodeURIComponent(url.pathname), url.pathname.endsWith("/") ? "index.html" : "");
  const ok = (check || file.startsWith(SITE)) && existsSync(file) && extname(file);
  res.statusCode = ok ? 200 : 404;
  res.setHeader("content-type", TYPE[extname(ok ? file : "x.html")] ?? "application/octet-stream");
  res.end(readFileSync(ok ? file : join(SITE, "404.html")));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port, temp = mkdtempSync(join(tmpdir(), "ks-site-check-"));
// width, height, languages, dark system, less motion
const RUNS = [[320, 700, "hi-IN", true, false], [375, 812, "en-IN", false, false], [768, 1024, "mr-IN,hi-IN,en", false, true], [1280, 860, "en-IN", true, false]];
const children = RUNS.map(([w, h, lang, dark, calm]) => spawn(CHROME, ["--headless=new", `--user-data-dir=${join(temp, String(w))}`, "--no-first-run", "--window-size=1400,1100", `--accept-lang=${lang}`, `--lang=${lang.split(",")[0]}`,
  `--blink-settings=preferredColorScheme=${dark ? 0 : 1}`, ...(calm ? ["--force-prefers-reduced-motion"] : []), `http://127.0.0.1:${port}/__check?w=${w}&h=${h}`], { stdio: "ignore" }));
const end = Date.now() + 240_000;
while (results.size < RUNS.length && Date.now() < end) await new Promise((ok) => setTimeout(ok, 300));
for (const c of children) c.kill();
server.closeAllConnections();
server.close();
await Promise.all(children.map((c) => (c.exitCode !== null || c.signalCode ? null : new Promise((ok) => c.once("exit", ok)))));
try { rmSync(temp, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Chrome may still hold a file; the system clears its temp folder */ }
let failed = 0;
for (const [w] of RUNS) {
  const r = results.has(String(w)) ? JSON.parse(results.get(String(w))) : { ok: [], bad: ["no answer within 4 minutes"] };
  failed += r.bad.length;
  console.log(`${w} px: ${r.ok.length} checks passed, ${r.bad.length} failed (${r.env ?? ""})${r.bad.map((b) => `\n  FAILED ${b}`).join("")}`);
}
process.exit(failed ? 1 : 0);
