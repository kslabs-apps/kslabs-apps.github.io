// Comfort on top of pages that are complete without it: changes pages without a reload, searches while you type, remembers language
// and theme, shows pictures large and explains the next steps after Install. No library, no request to another server.
"use strict";

// ---- search (also run by the tests) ----
function editDistanceAtMostOne(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (la > lb) i++; else if (lb > la) j++; else { i++; j++; }
  }
  return edits + (la - i) + (lb - j) <= 1;
}
/** "feelm", "philm" and "film" sound alike. */
const soundsLike = (s) => s.replace(/ph/g, "f").replace(/([bjgktd])h/g, "$1").replace(/[aeiou]+/g, "a").replace(/(.)\1+/g, "$1");
/** Does an app with these (lower-case) search words answer the query? Finds small typing mistakes and other spellings too. */
function ksMatch(words, query) {
  const q = query.trim().toLowerCase();
  if (!q || words.includes(q)) return true;
  const all = words.split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 3);
  return q.split(/\s+/).every((w) => words.includes(w) || (w.length > 3 && all.some((c) => editDistanceAtMostOne(w, c) || (soundsLike(w).length > 2 && soundsLike(c).startsWith(soundsLike(w))))));
}
// ---- end of search ----

(() => {
  const doc = document, root = doc.documentElement, body = doc.body;
  const $ = (s, r = doc) => r.querySelector(s), $$ = (s, r = doc) => [...r.querySelectorAll(s)];
  const apps = JSON.parse($("#ks-data").textContent), DEVICES = ["android", "tv", "windows", "mac"];
  const stamp = new URL(doc.currentScript.src).search, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const keep = (key, value) => { try { if (value === "system") localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* storage blocked: for this visit only */ } };
  const kept = (key, allowed) => { try { const v = localStorage.getItem(key); return allowed.includes(v) ? v : "system"; } catch { return "system"; } };
  let langChoice = kept("kslabs.language", ["en", "hi"]), themeChoice = kept("kslabs.theme", ["light", "dark"]);

  const ua = navigator.userAgent, touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  const mine = /Windows/.test(ua) ? "windows" : /Macintosh/.test(ua) && !touchMac ? "mac" : "android";
  const hindi = () => root.lang === "hi", base = (hi = hindi()) => (hi ? "/hi/" : "/");
  const listUrl = (d, hi) => base(hi) + (d === "android" ? "" : `${d}/`);
  const appUrl = (a, d) => `${base()}${a.slug}/${a.devs.length > 1 ? `#${d}` : ""}`;
  const nameOf = (a) => a.name[hindi() ? 1 : 0], word = (k) => $("#words").dataset[k];
  const inLang = (path, hi) => base(hi) + path.replace(/^\/(hi\/)?/, "");

  // ---- the page on screen
  let device = "android", cat = "all";
  const kind = () => body.dataset.k;
  /** Shows the parts of one device on an app's page or the help page, and marks its tab. */
  function setDevice() {
    const before = device, want = location.hash.slice(1), here = new Set($$("#view .dev").map((e) => e.dataset.d));
    device = !here.size ? body.dataset.d0 : here.has(want) ? want : here.has(mine) ? mine : body.dataset.d0;
    if (here.size) for (const e of $$("#view [data-d]")) e.hidden = !e.dataset.d.split(" ").includes(device);
    for (const e of $$("[data-tab]")) { if (e.dataset.tab === device && kind() !== "gone") e.setAttribute("aria-current", "page"); else e.removeAttribute("aria-current"); }
    $("#store").classList.toggle("tv", device === "tv");
    $("#storeHome").href = listUrl(device);
    $("#hlp").href = `${base()}help/#${device}`;
    line(before);
  }
  /** The line under the chosen tab; it slides over from the tab `from`. */
  function line(from) {
    const nav = $(".tabs"), now = nav && $("[aria-current]", nav), bar = nav && $("i", nav);
    if (!now) return;
    const put = (e) => { bar.style.width = `${e.offsetWidth}px`; bar.style.transform = `translateX(${e.offsetLeft}px)`; };
    const old = from && $(`[data-tab="${from}"]`, nav);
    if (old && old !== now) { bar.style.transition = "none"; put(old); void bar.offsetWidth; bar.style.transition = ""; }
    put(now);
    if (now.offsetLeft + now.offsetWidth > nav.clientWidth) nav.scrollLeft = now.offsetLeft;
  }
  function menus() {
    for (const [id, value] of [["lang", langChoice], ["theme", themeChoice]]) {
      const s = $(`#${id}`);
      s.value = value;
      $(`#d-${id} span`).textContent = value === "system" ? s.title : s.selectedOptions[0].textContent;
    }
  }
  const eye = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { e.target.style.visibility = ""; e.target.classList.add("seen"); eye.unobserve(e.target); } }), { rootMargin: "0px 0px -6% 0px" });
  /** Cards rise as they come into view. On the first page only those below the screen wait, so nothing flickers. */
  function reveal(first) {
    if (calm) return;
    for (const e of $$("#view .rv")) { if (first && e.getBoundingClientRect().top < innerHeight) continue; e.style.visibility = "hidden"; eye.observe(e); }
  }
  function setUp(first) { setDevice(); menus(); reveal(first); cat = "all"; window.ksScene?.labels(); }

  // ---- from page to page without a reload
  const pages = new Map();
  const load = (path) => {
    if (!pages.has(path)) pages.set(path, fetch(path).then((r) => { if (!r.ok || r.redirected) throw new Error(String(r.status)); return r.text(); }).catch((e) => { pages.delete(path); throw e; }));
    return pages.get(path);
  };
  const smoothly = (run) => {
    if (calm || doc.hidden || !doc.startViewTransition) return run();
    const v = doc.startViewTransition(run);
    for (const p of [v.ready, v.finished, v.updateCallbackDone]) p.catch(() => {});
  };
  const toStore = (now) => scrollTo({ top: $("#store").getBoundingClientRect().top + scrollY - 72, behavior: now || calm ? "instant" : "smooth" });
  function put(next) {
    const lang = next.documentElement.lang, changed = lang !== root.lang, swap = (s) => $(s).replaceWith(doc.adoptNode($(s, next)));
    root.lang = lang;
    doc.title = next.title;
    swap("#view");
    if (changed) for (const s of [".skip", "#top", "#bar", "#words", "#shot"]) swap(s);
    swap("#foot");
    const hero = $(".hero"), nextHero = $(".hero", next);
    if (nextHero && !hero) $("main").before(doc.adoptNode(nextHero));
    else if (nextHero && hero.lang !== lang) { $("#say").replaceWith(doc.adoptNode($("#say", next))); }
    if (nextHero) $(".hero").lang = lang;
    Object.assign(body.dataset, { k: next.body.dataset.k, d0: next.body.dataset.d0 });
    body.classList.toggle("solo", next.body.classList.contains("solo"));
  }
  let shown = location.pathname + location.hash, turn = 0, saving = 0;
  const save = () => { clearTimeout(saving); if (history.state?.y !== scrollY) history.replaceState({ ...history.state, y: scrollY }, ""); };
  addEventListener("scroll", () => { clearTimeout(saving); saving = setTimeout(save, 150); }, { passive: true });
  history.scrollRestoration = "manual";

  /** Opens an address of the store. o: pop (Back or Forward), replace, still (keep the place), search (keep the query), store (go to the store), got. */
  async function open(to, o = {}) {
    const url = new URL(to, location.href), my = ++turn, was = kind(), samePage = url.pathname === shown.split("#")[0];
    let next = null;
    if (!samePage) {
      try { next = new DOMParser().parseFromString(await load(url.pathname), "text/html"); } catch { location.assign(url.href); return; }
      if (my !== turn) return;
    }
    if (!o.pop) { save(); history[o.replace ? "replaceState" : "pushState"]({ y: 0 }, "", url.href); }
    clearTimeout(saving);
    shown = url.pathname + url.hash;
    const typed = $("#q").value, typing = doc.activeElement?.id, place = scrollY;
    smoothly(() => {
      if (next) put(next);
      setUp();
      $("#q").value = o.search ? typed : "";
      if (o.search || cat !== "all") regrid();
      if (o.got) done();
      if (o.search || ["q", "lang", "theme"].includes(typing)) $(`#${typing ?? "q"}`)?.focus({ preventScroll: true });
      else if (!doc.activeElement || doc.activeElement === body) $("#store").focus({ preventScroll: true });
      if (o.still) scrollTo({ top: place, behavior: "instant" });
      else if (o.pop) scrollTo({ top: history.state?.y ?? 0, behavior: "instant" });
      else if (kind() !== "list" || o.top) scrollTo({ top: 0, behavior: "instant" });
      else if (o.store) toStore();
      else if (was !== "list") toStore(true);
      wantScene();
    });
  }
  addEventListener("popstate", () => {
    clearTimeout(saving);
    const box = $("#shot"), state = history.state ?? {};
    if (box.open && !state.shot) box.close();
    let { pathname, hash } = location;
    if (langChoice !== "system" && inLang(pathname, langChoice === "hi") !== pathname && kind() !== "gone") { pathname = inLang(pathname, langChoice === "hi"); history.replaceState(state, "", pathname + hash); }
    if (pathname + hash !== shown) open(pathname + hash, { pop: true });
    else if (state.shot) show(state.shot - 1);
  });

  // ---- search and chips
  function regrid() {
    const q = $("#q").value, hit = (a) => ksMatch(a.words, q);
    let n = 0;
    for (const c of $$("#grid .card")) {
      const on = (cat === "all" || c.dataset.c === cat) && hit(apps.find((a) => a.id === c.dataset.a));
      c.hidden = !on;
      n += on;
    }
    for (const b of $$("[data-cat]")) b.setAttribute("aria-pressed", String(b.dataset.cat === cat));
    $("#feat").hidden = !!q.trim() || cat !== "all";
    $("#none").hidden = n > 0;
    const other = n ? [] : apps.filter((a) => !a.devs.includes(device) && hit(a)), box = $("#else");
    box.hidden = !other.length;
    $("span", box).replaceChildren(...other.map((a) => Object.assign(doc.createElement("a"), { className: "link", href: appUrl(a, a.devs.includes(mine) ? mine : a.devs[0]), textContent: nameOf(a) })));
  }
  doc.addEventListener("input", (e) => {
    if (e.target.id !== "q") return;
    if (kind() !== "list") { open(listUrl(device), { search: true }); return; }
    cat = "all";
    regrid();
  });

  // ---- pictures
  const shots = () => $$("#view .dev:not([hidden]) [data-shot]");
  let at = 0;
  function show(n) {
    const all = shots(), a = all[(at = (n + all.length) % all.length)], box = $("#shot");
    if (!a) return;
    const small = $("img", a), big = $("img", box);
    big.width = small.width; big.height = small.height;
    big.src = a.href; big.alt = small.alt;
    $("p", box).textContent = small.alt;
    if (!box.open) box.showModal();
  }
  const shut = () => { if (history.state?.shot) history.back(); else $("#shot").close(); };
  doc.addEventListener("cancel", (e) => { if (e.target.id === "shot") { e.preventDefault(); shut(); } }, true);
  doc.addEventListener("keydown", (e) => { if ($("#shot").open && (e.key === "ArrowLeft" || e.key === "ArrowRight")) show(at + (e.key === "ArrowLeft" ? -1 : 1)); });

  // ---- install, share
  function done() {
    const b = $("#view .dev:not([hidden]) .did");
    if (!b) return;
    b.hidden = false;
    if (innerWidth < 820) b.scrollIntoView({ behavior: calm ? "instant" : "smooth", block: "center" });
  }
  function toast(text) {
    const e = Object.assign(doc.createElement("div"), { className: "toast", textContent: text });
    e.setAttribute("role", "status");
    body.append(e);
    setTimeout(() => e.remove(), 2400);
  }
  function share() {
    const url = `https://kslabs-apps.github.io${location.pathname}`;
    if (navigator.share && /Android|iPhone|iPad/.test(ua)) navigator.share({ title: doc.title, url }).catch(() => {});
    else Promise.resolve().then(() => navigator.clipboard.writeText(url)).then(() => toast(word("copied")), () => toast(url));
  }

  // ---- clicks
  doc.addEventListener("click", (e) => {
    const c = (s) => e.target.closest?.(s), plain = !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button);
    let b;
    if ((b = c("[data-get]"))) {
      if (!plain) return;
      // the browser fetches the file; a moment later the page says what comes next
      const to = b.dataset.get;
      setTimeout(() => { if (to) open(to, { got: true }); else done(); }, 900);
    } else if ((b = c("[data-shot]"))) {
      if (!plain) return;
      e.preventDefault();
      save();
      const n = shots().indexOf(b);
      history.pushState({ y: scrollY, shot: n + 1 }, "");
      show(n);
    } else if ((b = c("[data-sh]"))) show(at + Number(b.dataset.sh));
    else if (c("[data-sx]") || (c("#shot") && !c("#shot img, #shot button"))) shut();
    else if ((b = c("[data-cat]"))) { cat = b.dataset.cat; regrid(); }
    else if (c("[data-clear]")) { cat = "all"; $("#q").value = ""; regrid(); }
    else if (c("[data-share]")) share();
    else if (c("#roll, .dice")) wantScene(true).then((s) => s.roll(), () => {});
    else if ((b = c("a[href]")) && plain && !b.target && b.origin === location.origin) {
      if (b.hash === "#store") { e.preventDefault(); toStore(); return; }
      if (/\.\w+$/.test(b.pathname)) return;
      e.preventDefault();
      if (b.id === "other") { langChoice = b.lang; keep("kslabs.language", langChoice); open(b.pathname + location.hash, { replace: true, still: true }); return; }
      const home = b.matches(".logo, .head p a"), to = home ? listUrl(mine) : b.pathname + b.hash;
      if (to === shown) { if (b.matches(".logo")) scrollTo({ top: 0, behavior: calm ? "instant" : "smooth" }); else if (c(".world")) toStore(); return; }
      open(to, { top: b.matches(".logo"), store: !!c(".world") });
    }
  });
  // a page is fetched as soon as somebody points at its link
  for (const on of ["pointerover", "touchstart", "focusin"]) doc.addEventListener(on, (e) => {
    const a = e.target.closest?.("a[href]");
    if (a && !a.target && a.origin === location.origin && !a.dataset.get && !/\.\w+$/.test(a.pathname) && a.pathname !== location.pathname) load(a.pathname).catch(() => {});
  }, { passive: true });

  // ---- language and theme
  doc.addEventListener("change", (e) => {
    const v = e.target.value;
    if (e.target.id === "theme") {
      themeChoice = v;
      keep("kslabs.theme", v);
      smoothly(() => { if (v === "system") delete root.dataset.theme; else root.dataset.theme = v; menus(); });
    } else if (e.target.id === "lang") {
      langChoice = v;
      keep("kslabs.language", v);
      const own = [...(navigator.languages || [navigator.language])].map((l) => l.slice(0, 2).toLowerCase()).find((l) => l === "hi" || l === "en");
      const hi = (v === "system" ? own : v) === "hi";
      if (hi === hindi() || kind() === "gone") { if (hi !== hindi()) location.assign(base(hi)); else menus(); } else open(inLang(location.pathname, hi) + location.hash, { replace: true, still: true });
    }
  });

  // cards lean towards the pointer
  if (matchMedia("(hover: hover)").matches && !calm) {
    let last = null;
    doc.addEventListener("pointermove", (e) => {
      const v = e.target.closest?.(".card")?.querySelector(".cov");
      if (last && last !== v) { last.style.removeProperty("--tx"); last.style.removeProperty("--ty"); }
      last = v;
      if (!v) return;
      const r = v.getBoundingClientRect();
      v.style.setProperty("--ty", `${((e.clientX - r.left) / r.width - 0.5) * 14}deg`);
      v.style.setProperty("--tx", `${(0.5 - (e.clientY - r.top) / r.height) * 9}deg`);
    }, { passive: true });
  }

  // ---- the 3D board: fetched after the store is there, only where it is seen
  let scene = null;
  function wantScene(now) {
    if (!$("#stage")) return Promise.reject(new Error("no stage"));
    scene ??= new Promise((ok, no) => {
      const start = () => doc.head.append(Object.assign(doc.createElement("script"), { src: `/scene.js${stamp}`, onload: () => { window.ksScene.start({ apps, mine, calm, device: () => device, listUrl, appUrl, nameOf, word }); ok(window.ksScene); }, onerror: no }));
      if (now) start();
      else if (doc.readyState === "complete") setTimeout(start, 60);
      else addEventListener("load", () => setTimeout(start, 60), { once: true });
    });
    return scene;
  }

  addEventListener("resize", () => line());
  if ($(".hero")) $(".hero").lang = root.lang;
  setUp(true);
  const old = apps.find((a) => `#${a.slug}` === location.hash && kind() === "list"); // an address of the old page: /#pachisi-ludo
  if (old) open(appUrl(old, old.devs.includes(mine) ? mine : old.devs[0]), { replace: true });
  else {
    const y = history.state?.y;
    history.replaceState({ y: y ?? 0 }, "");
    if (y != null) scrollTo({ top: y, behavior: "instant" });
    else if (kind() === "list" && location.hash) toStore(true);
    else if (location.hash) addEventListener("load", () => { if (!history.state?.y || history.state.y < 400) scrollTo({ top: 0, behavior: "instant" }); }, { once: true });
    wantScene().catch(() => {});
  }
  if ($("#q").value && kind() === "list") regrid(); // a reload keeps what was typed
})();
