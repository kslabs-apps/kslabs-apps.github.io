// Runs before the page is drawn: marks it as scripted, applies the saved theme, and sends a first visit to the right address.
"use strict";
(() => {
  const root = document.documentElement;
  root.classList.add("js");
  const saved = (key, allowed) => { try { const v = localStorage.getItem(key); return allowed.includes(v) ? v : null; } catch { return null; } };
  const theme = saved("kslabs.theme", ["light", "dark"]);
  if (theme) root.dataset.theme = theme;

  // Only when somebody comes from outside: never on reload, on Back, or on a click inside the store.
  if (history.state || document.referrer.startsWith(`${location.origin}/`)) return;
  const hindi = location.pathname.startsWith("/hi/");
  const choice = saved("kslabs.language", ["en", "hi"]);
  const own = (navigator.languages || [navigator.language || "en"]).map((l) => l.slice(0, 2).toLowerCase()).find((l) => l === "hi" || l === "en");
  // A saved choice always wins. The system's language only turns an English address into Hindi: a Hindi address was asked for.
  const toHindi = choice ? choice === "hi" : hindi || own === "hi";
  let path = location.pathname.replace(/^\/hi\//, "/");
  if (path === "/" && !location.hash && !navigator.userAgent.includes("compatible;")) {
    // The home page opens with the apps for this computer. A TV is never guessed; an iPad calls itself a Mac but has a touch screen.
    if (/Windows/.test(navigator.userAgent)) path = "/windows/";
    else if (/Macintosh/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1)) path = "/mac/";
  }
  path = (toHindi ? "/hi" : "") + path;
  if (path !== location.pathname) location.replace(path + location.search + location.hash);
})();
