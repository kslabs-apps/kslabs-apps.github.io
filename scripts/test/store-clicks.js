// The browser part of scripts/site-browser-check.mjs: runs in a page around an iframe with the store and clicks like a person.
"use strict";
(async () => {
  const q = new URLSearchParams(location.search), ok = [], bad = [], T = (name, pass, more = "") => (pass ? ok : bad).push(pass ? name : `${name} ${more}`.trim());
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms = 3000) => { for (const end = performance.now() + ms; performance.now() < end; await wait(15)) { try { if (f()) return true; } catch { /* not there yet */ } } return false; };
  const frame = (src, attrs = {}) => new Promise((r) => { const f = Object.assign(document.createElement("iframe"), { onload: () => r(f) }); f.style.cssText = `border:0;display:block;width:${q.get("w")}px;height:${q.get("h")}px`; for (const [k, v] of Object.entries(attrs)) f.setAttribute(k, v); f.src = src; document.body.append(f); });
  const DEVICES = ["android", "tv", "windows", "mac"];
  const env = `${navigator.languages} ${matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"}`;
  try {
    const sitemap = await (await fetch("/sitemap.xml")).text(), paths = [...sitemap.matchAll(/<loc>https:\/\/[^/]+([^<]+)<\/loc>/g)].map((m) => m[1]);
    const ownHindi = (navigator.languages.map((l) => l.slice(0, 2)).find((l) => l === "hi" || l === "en")) === "hi", ownDark = matchMedia("(prefers-color-scheme: dark)").matches;

    // somebody comes from outside: the right language and this computer's apps
    const first = await frame("/", { referrerpolicy: "no-referrer" }), home = navigator.platform.startsWith("Win") ? "windows/" : navigator.platform.startsWith("Mac") ? "mac/" : "";
    T("first visit", await until(() => first.contentWindow.location.pathname === (ownHindi ? "/hi/" : "/") + home), first.contentWindow.location.pathname);
    first.remove();
    const shared = await frame("/hi/pachisi-ludo/", { referrerpolicy: "no-referrer" });
    await wait(150);
    T("a Hindi link stays Hindi", shared.contentWindow.location.pathname === "/hi/pachisi-ludo/");
    shared.remove();

    const f = await frame("/"), W = f.contentWindow, D = f.contentDocument, root = D.documentElement;
    const $ = (s, r = D) => r.querySelector(s), $$ = (s, r = D) => [...r.querySelectorAll(s)];
    const errors = [], svt = D.startViewTransition;
    W.addEventListener("error", (e) => errors.push(e.message)); W.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason)));
    D.addEventListener("securitypolicyviolation", (e) => errors.push(`CSP ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`));
    const data = JSON.parse($("#ks-data").textContent), at = () => W.location.pathname + W.location.hash;
    const plain = (on) => { D.startViewTransition = on ? undefined : svt; };
    // Chrome allows a page about 200 address changes in 10 seconds and then ignores them, so nobody may click faster than this.
    let changes = 0, since = performance.now();
    const pace = async () => { if (++changes < 80) return; const left = 10_500 - (performance.now() - since); if (left > 0) await wait(left); changes = 0; since = performance.now(); };
    const go = async (to) => { await pace(); const a = Object.assign(D.createElement("a"), { href: to }); D.body.append(a); a.click(); a.remove(); await until(() => at() === to); await wait(5); };
    const back = async () => { W.history.back(); await wait(120); };
    const hide = (e) => { for (const y of $$(".rv", e)) y.style.visibility = ""; };
    const tab = () => $(".tabs [aria-current]")?.dataset.tab, cards = () => $$("#grid .card").filter((c) => !c.hidden).length;
    plain(true);

    // ---- every page in both languages: nothing sideways, nothing cut, everything big enough to touch
    const routes = paths.flatMap((p) => { const a = data.find((y) => p.endsWith(`/${y.slug}/`)); return p.endsWith("/help/") ? DEVICES.map((d) => `${p}#${d}`) : a && a.devs.length > 1 ? a.devs.map((d) => `${p}#${d}`) : [p]; });
    const over = new Set, small = new Set, wrong = new Set, covered = new Set, links = new Map;
    for (const r of routes) {
      await go(r);
      hide(D);
      if (at() !== r) wrong.add(`${r} > ${at()}`);
      const dev = r.split("#")[1];
      if (dev && (tab() !== dev || $$("#view .dev:not([hidden])").length !== 1)) wrong.add(`device ${r}`);
      if (root.scrollWidth > W.innerWidth) over.add(r);
      for (const e of $$("#view a, #view button, .top a, .bar a, .acts a, .acts button, .foot a")) {
        const b = e.getBoundingClientRect();
        if (!b.width) continue;
        if (e.offsetHeight < 43 && !e.closest("h3, .head, h2")) small.add(`${e.className}|${e.textContent.trim().slice(0, 20)} ${e.offsetHeight}`);
        if (b.right > W.innerWidth + 1 && !e.closest(".shots, .tabs")) over.add(`${r} ${e.textContent.slice(0, 15)}`);
        if (e.origin === location.origin && !e.hasAttribute("data-shot") && !links.has(e.getAttribute("href"))) links.set(e.getAttribute("href"), r);
      }
      for (const e of $$("#view .pill, #view h1, #view h2, #view h3, .facts b")) if (e.offsetWidth > 1 && e.scrollWidth > e.clientWidth + 1) over.add(`cut ${r} ${e.textContent.slice(0, 18)}`);
      for (const e of $$(".big")) for (const k of $$(".tx > *", e)) if (k.getBoundingClientRect().bottom > e.getBoundingClientRect().bottom) over.add(`big cut ${r}`);
      if (/\bundefined\b|\[object|\bNaN\b/.test($("#view").innerHTML)) wrong.add(`text ${r}`);
      for (const e of $$(".top a, .top select, .hero .acts > *, .bar a, #view a, #view button, #view summary, .foot a")) {
        const b = e.getBoundingClientRect();
        if (!b.width || e.closest("[hidden]")) continue;
        e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        const c = e.getBoundingClientRect(), h = D.elementFromPoint(Math.min(W.innerWidth - 2, Math.max(1, c.left + c.width / 2)), c.top + c.height / 2);
        if (!(h && (e.contains(h) || h.closest("a, button") === e)) && !(e.closest(".card h3") && h?.closest(".card") === e.closest(".card"))) covered.add(`${r} ${(e.textContent.trim() || e.ariaLabel || "").slice(0, 20)} > ${h ? h.className || h.tagName : "-"}`);
      }
    }
    T(`${routes.length} pages fit`, !over.size, [...over].slice(0, 6).join(" | "));
    T("touch sizes", !small.size, [...small].slice(0, 8).join(" | "));
    T("texts and addresses", !wrong.size, [...wrong].slice(0, 6).join(" | "));
    T("nothing covered", !covered.size, [...covered].slice(0, 5).join(" | "));

    // ---- really click every inside link once
    const missed = [];
    for (const [href, from] of links) {
      if (href === "#store") continue;
      await go(from);
      const e = $$("a").find((y) => y.getAttribute("href") === href && y.getBoundingClientRect().width);
      if (!e) { missed.push(`gone ${href}`); continue; }
      await pace();
      const own = e.matches(".logo, .head p a"), other = e.id === "other";
      e.click();
      const want = own ? (from.startsWith("/hi/") ? "/hi/" : "/") + home : other ? href + (from.includes("#") ? `#${from.split("#")[1]}` : "") : href;
      if (!(await until(() => at() === want, 1500))) missed.push(`${from}: ${href} > ${at()}`);
      await wait(5);
      if (other) { const s = $("#lang"); s.value = "system"; s.dispatchEvent(new W.Event("change", { bubbles: true })); await wait(60); }
    }
    T(`every inside link (${links.size})`, !missed.length, missed.slice(0, 5).join(" | "));

    // ---- search, chips, tabs
    const type = (v) => { $("#q").value = v; $("#q").dispatchEvent(new W.Event("input", { bubbles: true })); };
    const count = (d) => data.filter((a) => a.devs.includes(d)).length;
    for (const d of DEVICES) { await go(d === "android" ? "/" : `/${d}/`); T(`${d} apps`, cards() === count(d) && count(d) > 2, String(cards())); }
    await go("/");
    $("[data-cat=media]").click(); T("chip", cards() === 3 && $("#feat").hidden); type("zzz"); T("empty message", !$("#none").hidden && cards() === 0);
    type("किरण"); T("Hindi search on the English page", cards() === 1);
    type("terminal"); T("search finds other devices' apps", cards() === 0 && $$("#else a").length === 1 && !$("#else").hidden); $("#else a").click(); await until(() => W.location.pathname === "/agni-forge/"); T("and leads there", $("#view h1").textContent === "Agni Forge");
    await back(); T("Back to the list", await until(() => at() === "/"));
    type("zzz"); $("[data-clear]").click(); T("show all", cards() === count("android") && !$("#q").value);
    type("ludo"); $('.tabs a[data-tab="tv"]').click(); await until(() => at() === "/tv/"); T("search cleared on tab change", cards() === count("tv") && !$("#q").value);
    $("#grid .card h3 a").click(); await until(() => D.body.dataset.k === "app"); T("hero hidden on an app page", W.getComputedStyle($(".hero")).display === "none");
    $("#q").focus(); type("beam"); await until(() => at() === "/tv/"); await wait(30); T("search from an app page", cards() === 1 && $("#q").value === "beam" && D.activeElement.id === "q");

    // ---- pictures
    await go("/pachisi-ludo/");
    const box = $("#shot");
    $(".shots a").click(); await wait(60); T("picture opens", box.open && $("img", box).src.endsWith("ludo-game.webp"));
    $('[data-sh="1"]').click(); T("next picture", $("img", box).src.endsWith("ludo-start.webp")); $('[data-sh="-1"]').click(); $('[data-sh="-1"]').click(); T("previous picture, round the corner", $("img", box).src.endsWith("ludo-winner.webp"));
    await back(); T("Back closes the picture", !box.open && at() === "/pachisi-ludo/");
    $(".shots a").click(); await wait(60); $("[data-sx]").click(); await wait(120); T("Close closes it", !box.open && at() === "/pachisi-ludo/");
    $(".shots a").click(); await wait(60); box.dispatchEvent(new W.Event("cancel", { cancelable: true })); await wait(120); T("Esc closes it", !box.open && at() === "/pachisi-ludo/");
    $("summary").click(); T("the file's hash", $("details").open && /^[0-9a-f]{64}$/.test($("details code").textContent));

    // ---- every Install button; the download is held back
    const held = [], inst = [], hold = (e) => { const a = e.target.closest('a[href*="/releases/download/"]'); if (a) { held.push(a.href); e.preventDefault(); } };
    W.addEventListener("click", hold);
    for (const d of DEVICES) for (const a of data.filter((y) => y.devs.includes(d))) {
      await go(d === "android" ? "/" : `/${d}/`);
      const b = $(`#grid [data-a="${a.id}"] .pill`), n = held.length, direct = "get" in b.dataset;
      b.click();
      const there = await until(() => W.location.pathname === `/${a.slug}/`, 2500), now = $("#view .dev:not([hidden])");
      await wait(5);
      const good = a.soon ? !$("#view [data-get], #view details") && !!$(".soon") : direct ? held.length === n + 1 && !$(".did", now).hidden && $$(".did li", now).length === 3 : $$(".two [data-get]", now).length === 2;
      if (!there || !good || now.dataset.d !== d) inst.push(`${a.id} ${d}`);
    }
    T(`every Install button (${held.length} downloads)`, !inst.length, inst.join(", "));
    await go("/griha-hub/#mac"); $(".dev:not([hidden]) .two [data-get]").click(); T("next steps after a click on the app's page", await until(() => !$("#view .dev:not([hidden]) .did").hidden));
    W.removeEventListener("click", hold);

    // ---- language x theme: right words, readable text
    const set = async (id, v) => { $(`#${id}`).value = v; $(`#${id}`).dispatchEvent(new W.Event("change", { bubbles: true })); await wait(120); };
    await go("/dhan-khata/");
    await set("lang", "hi"); T("Hindi on", at() === "/hi/dhan-khata/" && $("#view h1").textContent === "धन खाता" && root.lang === "hi" && $("#lang").value === "hi" && W.localStorage.getItem("kslabs.language") === "hi");
    await go("/hi/"); T("3D board in Hindi", await until(() => $("[data-app=ludo]")?.title === "पचीसी लूडो" && $("[data-app=ludo]").getAttribute("href") === "/hi/pachisi-ludo/"));
    await go("/hi/dhan-khata/"); $("[data-share]").click(); T("share answers", await until(() => $(".toast")));
    const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((n) => { n /= 255; return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const ground = (e) => { for (; e; e = e.parentElement) { const s = W.getComputedStyle(e); if (s.backgroundImage !== "none") return null; const m = s.backgroundColor.match(/[\d.]+/g); if (m.length < 4 || +m[3] === 1) return s.backgroundColor; } return "rgb(255, 255, 255)"; };
    const dim = new Set, english = new Set;
    let pairs = 0;
    for (const lg of ["system", "en", "hi"]) for (const th of ["system", "light", "dark"]) {
      await set("lang", lg); await set("theme", th);
      const hi = lg === "system" ? ownHindi : lg === "hi", dark = th === "system" ? ownDark : th === "dark";
      const page = W.getComputedStyle(D.body).backgroundColor;
      if ((root.lang === "hi") !== hi || $("#lang").value !== lg || $("#theme").value !== th || (lum(page) < 0.2) !== dark) dim.add(`state ${lg} ${th} ${root.lang} ${page}`);
      pairs++;
      for (const r of ["", "tv/", "windows/", "help/#android", "help/#tv", "griha-hub/#windows", "sushma-tv/", "pachisi-ludo/", "dhan-khata/"]) {
        await go((hi ? "/hi/" : "/") + r);
        hide(D); for (const e of $$(".rv")) e.classList.remove("rv", "seen");
        const walk = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode());) {
          const e = n.parentElement, s = n.textContent.trim();
          if (!s || e.closest("script, .world, dialog, .drop select, .toast") || !e.offsetParent) continue;
          const g = ground(e);
          if (!g) continue;
          const st = W.getComputedStyle(e), a = lum(st.color), b = lum(g), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (k < (parseFloat(st.fontSize) >= 24 ? 3 : 4.5)) dim.add(`${lg} ${th} /${r} ${s.slice(0, 14)} ${k.toFixed(1)}`);
          if (hi && !e.closest("code, .drop, #other") && !/[\u0900-\u097F]/.test(s) && /[A-Za-z]{3}/.test(s) && !/^(KS Labs|Google TV|Windows|Mac|LinkedIn|SHA-256|ks-[\w.-]+)$/.test(s)) english.add(s.slice(0, 30));
        }
      }
    }
    T(`${pairs} pairs of language and theme readable`, !dim.size, [...dim].slice(0, 6).join(" | "));
    T("no English left in Hindi", !english.size, [...english].slice(0, 6).join(" | "));
    await set("theme", "system"); T("theme back to system", !root.dataset.theme && !W.localStorage.getItem("kslabs.theme"));
    await set("lang", "en"); await set("lang", "system"); W.localStorage.removeItem("kslabs.language");

    // ---- as people really use it, with the moving page changes
    plain(false);
    const top = () => $("#store").getBoundingClientRect().top;
    await go("/windows/"); await wait(500); $(".logo").click(); await until(() => at() === `/${home}`); await wait(700); T("the logo leads home", W.scrollY === 0 && tab() === (home.slice(0, -1) || "android"), `${at()} ${W.scrollY}`);
    await until(() => $("#world"), 5000); await wait(900);
    $("#browse").click(); T("Browse goes to the store", await until(() => Math.abs(top() - 72) < 20 && W.scrollY > 50)); await wait(700);
    W.scrollTo({ top: 0, behavior: "instant" }); await wait(300);
    const list = at(); $(".world [data-app=ludo]").click(); T("a tile opens its app", await until(() => W.location.pathname.endsWith("/pachisi-ludo/") && W.scrollY === 0)); await wait(500);
    await back(); await wait(600); T("Back to the same place", at() === list && W.scrollY === 0, `${at()} ${W.scrollY}`);
    $(".world [data-dev=tv]").click(); T("the TV opens the TV apps", await until(() => tab() === "tv" && Math.abs(top() - 72) < 20, 4000)); await wait(300);
    W.scrollBy({ top: 300, behavior: "instant" }); await wait(300); const y0 = W.scrollY; $("#grid .card h3 a").click(); await until(() => D.body.dataset.k === "app"); await wait(600); await back(); await wait(700); T("Back keeps the place", Math.abs(W.scrollY - y0) < 5, `${y0} ${W.scrollY}`);
    await go(list); await wait(500); W.scrollTo({ top: 0, behavior: "instant" }); $("#roll").click(); T("the dice shows an app", await until(() => $("#won a"), 5000)); $("#won a").click(); T("and its link opens it", await until(() => D.body.dataset.k === "app"));
    await go(list); await wait(600); W.scrollTo({ top: 0, behavior: "instant" });
    T("the board rests", await until(() => W.ksScene.resting() && D.getAnimations().every((a) => a.playState !== "running"), 6000), D.getAnimations().map((a) => a.animationName || a.transitionProperty || "js").slice(0, 4).join());
    T("no reload on the way", f.contentDocument === D);
    T("no script error, nothing blocked", !errors.length, [...new Set(errors)].slice(0, 4).join(" | "));
    const texts = await Promise.all(paths.map(async (p) => (await fetch(p)).text()));
    const pics = [...new Set([...texts.join("").matchAll(/\/(?:shots|icons)\/[\w/-]+\.(?:webp|jpg|svg)/g)].map((m) => m[0]))];
    const broken = (await Promise.all(pics.map((src) => { const i = new Image; i.src = src; return i.decode().then(() => null, () => src); }))).filter(Boolean);
    T(`${pics.length} pictures load`, !broken.length, broken.slice(0, 4).join());
    f.remove();

    // ---- the same pages without JavaScript
    const nojs = [];
    for (const p of paths) {
      const s = await frame(p, { sandbox: "allow-same-origin" }), d = s.contentDocument, seen = (e) => e.getBoundingClientRect().width > 0;
      if (d.documentElement.scrollWidth > s.contentWindow.innerWidth) nojs.push(`wide ${p}`);
      if ([...d.querySelectorAll(".js, .did, select")].some(seen)) nojs.push(`dead control ${p}`);
      const a = data.find((y) => p.endsWith(`/${y.slug}/`)), files = [...d.querySelectorAll("a[data-get]")].filter(seen);
      if (a && !a.soon && files.length < a.devs.length) nojs.push(`downloads ${p} ${files.length}`);
      if (!a && !p.endsWith("/help/") && [...d.querySelectorAll("#grid .card")].filter(seen).length < 3) nojs.push(`cards ${p}`);
      if (p.endsWith("/help/") && [...d.querySelectorAll(".steps")].filter(seen).length !== 4) nojs.push(`help ${p}`);
      if (d.querySelectorAll("h1").length !== 1) nojs.push(`h1 ${p}`);
      s.remove();
    }
    T(`${paths.length} pages work without JavaScript`, !nojs.length, nojs.slice(0, 6).join(" | "));
  } catch (e) { bad.push(`stopped: ${e.stack}`); }
  await fetch(`/${q.get("w")}`, { method: "POST", body: JSON.stringify({ ok, bad, env }) });
})();
