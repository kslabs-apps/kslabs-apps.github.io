// Applies the saved theme before the page is drawn, so there is no flash of
// the wrong theme. Loaded without defer; app.js handles the switch itself.
// It also marks the page as scripted ("js") and, for a link into the store (#store, #devtools, #pillar-…, #<app>), shows the
// store view from the first paint; without JavaScript both views stay visible.
"use strict";
try {
  const theme = localStorage.getItem("kslabs.theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch { /* storage blocked: follow the system */ }
document.documentElement.classList.add("js");
if (location.hash && !/^#(home|top)?$/.test(location.hash)) document.documentElement.classList.add("at-store");
