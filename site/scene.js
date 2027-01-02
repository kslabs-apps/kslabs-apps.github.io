// The 3D board on the home page: plain CSS boxes, no library. app.js fetches this file after the store is on screen.
// Nothing runs while nothing moves: one animation frame at a time, only until the board has caught up with the pointer.
"use strict";
window.ksScene = (() => {
  let api = null;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const icon = (a) => `/icons/apps/${a.slug}.webp`;
  const face = (w,h,tr,st,inner='')=>`<div class="f" data-s="width:${w}px;height:${h}px;transform:${tr};${st}">${inner}</div>`;
  function boxOf(w,d,h,c,o={}){const X=-90;return face(w,d,`translateZ(${h}px)`,o.top||`background-color:${c[0]}`,o.topIn)+face(w,h,`translate3d(0,${d}px,${h}px) rotateX(${X}deg)`,o.front||`background-color:${c[1]}`)+face(d,h,`translate3d(0,0,${h}px) rotateX(${X}deg) rotateY(-90deg)`,`background-color:${c[2]}`)+face(d,h,`translate3d(${w}px,${d}px,${h}px) rotateX(${X}deg) rotateY(90deg)`,`background-color:${c[1]}`)+face(w,h,`translate3d(${w}px,0,${h}px) rotateX(${X}deg) rotateY(180deg)`,`background-color:${c[2]}`)}
  function scene(){const R='#c8341f',Gr='#1b7a46',B='#2250c4',Y='#f2b01e',u=26,S=15*u;let g='';
   for(let i=0;i<15;i++)for(let j=6;j<9;j++){if(i>5&&i<9)continue;const k=j===7&&i>0&&i<14;g+=`<rect x="${i*u}" y="${j*u}" width="${u}" height="${u}" fill="${k?(i<6?R:Y):'#fff'}"/><rect x="${j*u}" y="${i*u}" width="${u}" height="${u}" fill="${k?(i<6?Gr:B):'#fff'}"/>`}
   const home=(a,b,c)=>`<rect x="${a*u}" y="${b*u}" width="${6*u}" height="${6*u}" fill="${c}"/><rect x="${(a+.7)*u}" y="${(b+.7)*u}" width="${4.6*u}" height="${4.6*u}" rx="20" fill="#fff"/>`;
   const svg=`<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><g stroke="#10201e" stroke-width="1.2">${g}${home(0,0,R)}${home(9,0,Gr)}${home(0,9,B)}${home(9,9,Y)}<path d="M${6*u} ${6*u}l${1.5*u} ${1.5*u}-${1.5*u} ${1.5*u}z" fill="${R}"/><path d="M${6*u} ${6*u}h${3*u}l-${1.5*u} ${1.5*u}z" fill="${Gr}"/><path d="M${9*u} ${6*u}v${3*u}l-${1.5*u}-${1.5*u}z" fill="${Y}"/><path d="M${6*u} ${9*u}h${3*u}l-${1.5*u}-${1.5*u}z" fill="${B}"/></g></svg>`;
   const at=(x,y,z,n,h,cls='ob')=>`<div data-s="position:absolute;transform:translate3d(${x}px,${y}px,${z}px)"><div class="${cls}" data-s="transition-delay:${n*80}ms">${h}</div></div>`;
    const shade=p=>`color-mix(in srgb,var(--c) ${p}%,#000)`;
   const tile=(id,x0,y0,s,n)=>{const a=api.apps.find(y=>y.id===id);return a?at(x0,y0,18,n,`<a class="tile c-${id}" data-app="${id}">${boxOf(s,s,13,['var(--c)',shade(72),shade(50)],{top:`background:var(--c) url(${icon(a)}) center/cover`})}</a>`):''};
   const scr=(n)=>`background:#0a1012 url(/shots/${n}-s.webp) center/cover`;
   const bx=120,by=200;
   return at(bx,by,0,0,`<div class="sh" data-s="width:${S}px;height:${S}px;left:-16px;top:22px"></div>`+boxOf(S,S,18,['#fff','#c9a25c','#a37f40'],{topIn:svg}))+
   tile('ludo',bx+44,by+44,68,3)+tile('jai',bx+9*u+24,by+24,48,4)+tile('griha',bx+9*u+84,by+24,48,5)+tile('beam',bx+9*u+24,by+84,48,6)+tile('sushma',bx+9*u+84,by+84,48,7)+tile('khata',bx+24,by+9*u+54,48,5)+tile('vault',bx+84,by+9*u+54,48,6)+
   tile('karya',bx+9*u+24,by+9*u+24,48,6)+tile('forge',bx+9*u+84,by+9*u+24,48,7)+tile('garuda',bx+9*u+24,by+9*u+84,48,7)+tile('potli',bx+9*u+84,by+9*u+84,48,8)+
   at(120,70,0,4,`<a data-dev="tv"><div class="sh" data-s="width:330px;height:60px;left:-10px;top:-6px"></div><div data-s="position:absolute;transform:translate3d(90px,-10px,0)">${boxOf(150,46,7,['#3a4750','#1c262c','#131b20'])}</div><div data-s="position:absolute;transform:translate3d(0,6px,20px)">${boxOf(330,12,190,['#3a4750','#0a1012','#131b20'],{front:scr('griha-tv')+';border:6px solid #0a1012;background-origin:content-box;background-repeat:no-repeat'})}</div></a>`)+
   at(538,300,0,5,`<a data-dev="mac"><div class="sh" data-s="width:238px;height:160px;left:-10px;top:10px"></div>${boxOf(230,150,9,['#b9c4c8','#8b989d','#77858a'],{topIn:'<div data-s="position:absolute;left:16px;top:12px;width:198px;height:78px;border-radius:6px;background:repeating-linear-gradient(90deg,#27333a 0 15px,#b9c4c8 15px 18px)"></div><div data-s="position:absolute;left:78px;top:98px;width:74px;height:44px;border-radius:6px;background:#a4b1b6"></div>'})}<div class="pv" data-s="transform:translateZ(9px)"><div class="pv lid" data-s="--shut:rotateX(-178deg);transform:rotateX(-76deg)"><div class="f" data-s="width:230px;height:150px;top:-150px;border-radius:8px 8px 0 0;border:6px solid #0a1012;${scr('karya-side')};background-origin:content-box"></div><div class="f" data-s="width:230px;height:150px;top:-150px;transform-origin:50% 50%;transform:rotateY(180deg);background:#a4b1b6;border-radius:8px 8px 0 0"></div></div></div></a>`)+
   at(-20,390,0,7,`<a data-dev="android"><div class="sh" data-s="width:112px;height:70px;left:-12px;top:-28px"></div><div class="pv" data-s="transform:rotateX(-82deg)"><div class="pv" data-s="transform:translate3d(0,-212px,-10px)">${face(100,212,'translateZ(10px)',`border-radius:13px;border:4px solid #0a1012;${scr('ludo-game')};background-size:cover;background-origin:content-box`)}${face(10,196,'translate3d(0,8px,0) rotateY(-90deg)','background-color:#55646b')}${face(10,196,'translate3d(100px,8px,10px) rotateY(90deg)','background-color:#55646b')}${face(92,10,'translate3d(4px,0,0) rotateX(90deg)','background-color:#6d7c83')}</div></div></a>`)+
   `<div data-s="position:absolute;transform:translate3d(${bx+S/2}px,${by+S/2}px,18px)"><div class="ob" data-s="transition-delay:800ms"><button class="dice" aria-label="Roll the dice" data-s="position:absolute"><div class="sh" id="dsh" data-s="width:70px;height:70px;left:-42px;top:-28px"></div><div id="jump"><div class="cube" id="cube" data-s="transform:translateZ(33px)">${['','rotateX(-90deg)','rotateX(-90deg) rotateY(-90deg)','rotateX(-90deg) rotateY(90deg)','rotateX(90deg)','rotateX(180deg)'].map((r,i)=>{const o=['ludo','khata','vault','jai','beam','griha'][i];return`<div class="f in" data-s="transform:${r} translateZ(31px)"></div><div class="f" data-o="${o}" data-s="transform:${r} translateZ(33px);background-image:url(${icon(api.apps.find(y=>y.id===o))})${i===2?';background-color:#dfe8e6':i===1?';background-color:#f0f5f4':''}"></div>`}).join('')}</div></div></button></div></div>`}

  /** Builds the board. Its sizes are set through the DOM: the page's security rules allow no style attributes in HTML. */
  function build() {
    const world = document.createElement("div");
    world.className = "world";
    world.id = "world";
    world.innerHTML = scene();
    for (const e of world.querySelectorAll("[data-s]")) { e.style.cssText = e.dataset.s; e.removeAttribute("data-s"); }
    $("#stage").replaceChildren(world);
  }
  function fit() {
    const w = $("#stage").clientWidth, h = $("#stage").clientHeight;
    if (!w) return;
    $("#world").style.setProperty("--k", Math.min(w / 790, h / 520).toFixed(3));
    $("#world").style.setProperty("--up", `${(h * 0.07).toFixed(0)}px`);
  }
  /** Names and addresses in the page's language. */
  function labels() {
    const name = (e, v) => { e.title = v; e.setAttribute("aria-label", v); };
    for (const e of $$("[data-app]")) { const a = api.apps.find((y) => y.id === e.dataset.app); name(e, api.nameOf(a)); e.href = api.appUrl(a, a.devs.includes(api.mine) ? api.mine : a.devs[0]); }
    for (const e of $$("[data-dev]")) { name(e, $(`[data-tab="${e.dataset.dev}"]`)?.lastChild.textContent ?? ""); e.href = api.listUrl(e.dataset.dev); }
    name($(".dice"), $("#roll").textContent);
    fit();
  }

  let rolling = false, last = "";
  /** Throws the dice: an app of the device on screen lands on top. `quiet`: only for show. */
  function roll(quiet) {
    if (rolling) return;
    const d = api.device(), all = api.apps.filter((a) => a.devs.includes(d) && !a.soon && a.id !== last);
    if (!all.length) return;
    const a = all[Math.floor(Math.random() * all.length)], top = $("#cube [data-o]"), face = () => { top.style.backgroundImage = `url(${icon(a)})`; };
    last = a.id;
    const done = () => {
      rolling = false;
      if (quiet) return;
      const link = document.createElement("a"), put = (tag, text) => Object.assign(document.createElement(tag), { textContent: text }), words = document.createElement("span");
      words.append(put("small", api.word("rolled")), put("b", api.nameOf(a)));
      link.href = api.appUrl(a, d);
      link.append(Object.assign(new Image(46, 46), { src: icon(a), alt: "" }), words, put("u", api.word("see")));
      $("#won").replaceChildren(link);
    };
    if (api.calm) { face(); done(); return; }
    rolling = true;
    setTimeout(face, 420);
    $("#jump").animate([{ transform: "translateZ(0)" }, { transform: "translateZ(215px)", offset: 0.4, easing: "ease-in" }, { transform: "translateZ(0)", offset: 0.72, easing: "ease-out" }, { transform: "translateZ(40px)", offset: 0.85, easing: "ease-in" }, { transform: "translateZ(0)" }], { duration: 1250, easing: "ease-out" });
    $("#dsh").animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0.35, transform: "scale(1.5)", offset: 0.4 }, { opacity: 1, transform: "scale(1)", offset: 0.72 }, { opacity: 1 }], { duration: 1250 });
    $("#cube").animate([{ transform: "translateZ(33px) rotateX(0) rotateY(0) rotateZ(0)" }, { transform: `translateZ(33px) rotateX(${Math.random() < 0.5 ? -720 : 720}deg) rotateY(360deg) rotateZ(360deg)` }], { duration: 1150, easing: "cubic-bezier(.3,.5,.3,1)" });
    setTimeout(done, 1260);
  }

  // the board turns with the pointer and the scrolling, and rests when nothing moves
  let goalX = 0, goalY = 0, x = 0, y = 0, frame = 0;
  function turn() {
    x += (goalX - x) * 0.1;
    y += (goalY - y) * 0.1;
    $("#world").style.setProperty("--rz", `${x.toFixed(2)}deg`);
    $("#world").style.setProperty("--rx", `${y.toFixed(2)}deg`);
    frame = Math.abs(goalX - x) + Math.abs(goalY - y) > 0.03 ? requestAnimationFrame(turn) : 0;
  }
  function aim(a, b) { goalX = a; goalY = b; frame ||= requestAnimationFrame(turn); }

  function start(given) {
    api = given;
    build();
    labels();
    addEventListener("resize", fit);
    const stage = $("#stage");
    if (api.calm) { stage.classList.remove("pre"); return; }
    let px = 0, py = 0;
    $(".hero").addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; px = (e.clientX / innerWidth - 0.5) * 16; py = (0.5 - e.clientY / innerHeight) * 9; aim(px, py); }, { passive: true });
    addEventListener("scroll", () => { if (scrollY < 700 && !document.body.classList.contains("solo")) aim(px + scrollY * 0.045, py - scrollY * 0.022); }, { passive: true });
    requestAnimationFrame(() => setTimeout(() => { stage.classList.remove("pre"); setTimeout(() => roll(true), 1700); }, 120));
  }
  return { start, roll: () => roll(false), labels, resting: () => !frame && !rolling };
})();
