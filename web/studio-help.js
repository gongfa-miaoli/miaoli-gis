/* 苗圖紙：新手引導（歡迎卡、60 秒導覽、任務卡、一次性提示、「?」選單）
   2026-12-10 22:20（Asia/Taipei，UTC+8）建立；聚光燈使用 driver.js（MIT，vendor/driver.js.iife.js）
   內容在 help/tour.json，改文字不必改程式。介面動作透過 window.STUDIO.ui（studio.js 提供）。 */
(function(){
  "use strict";
  const KEY = "miaoli-help";   // 瀏覽器本機：{seen:true, done:{park:true,…}, hints:{side:true}}
  const st = (() => { try{ return JSON.parse(localStorage.getItem(KEY)) || {}; }catch(e){ return {}; } })();
  st.done = st.done || {}; st.hints = st.hints || {};
  const save = () => { try{ localStorage.setItem(KEY, JSON.stringify(st)); }catch(e){} };
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[c]);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let T = null, active = null;
  const loadT = () => T ? Promise.resolve(T) : fetch("help/tour.json?v=1").then(r => r.json()).then(j => (T = j));

  /* ---------- 介面動作 ---------- */
  const UI = () => window.STUDIO && window.STUDIO.ui;
  async function before(act){
    const ui = UI(); if(!ui || !act) return;
    if(act === "cat"){ ui.unfold(); ui.showTab("cat"); }
    else if(act === "lay"){ ui.unfold(); ui.showTab("lay"); }
    else if(act === "open"){ ui.unfold(); }
    else if(act === "fold"){ if(ui.narrow()) ui.fold(); }
    else if(act === "close"){ ui.closeMenus(); if(ui.narrow()) ui.fold(); }
    else if(/^kid\d*$/.test(act)){ ui.openKid(+(act.slice(3) || 1) - 1); await wait(350); }
    else if(act === "toolbox"){ ui.openToolbox(); await wait(250); }
  }
  async function need(id){
    const ui = UI(); if(!ui || !id) return;
    if(!ui.hasTheme(id)){ await ui.openTheme(id); await wait(600); }
  }

  /* ---------- 聚光燈導覽 ---------- */
  async function run(def, onDone){
    if(!window.driver || !window.driver.js) return;
    if(active){ active.destroy(); active = null; }
    closeMenu(); $("#welcomeDlg")?.open && $("#welcomeDlg").close();
    await need(def.need);
    const steps = def.steps.map((s, i) => ({
      element: () => document.querySelector(s.element) || document.querySelector("#map"),
      popover: {title: s.title, description: s.text, side: "bottom", align: "start"},
      onHighlightStarted: undefined, _before: s.before
    }));
    let finished = false;
    const drv = window.driver.js.driver({
      showProgress: true, progressText: "{{current}} / {{total}}",
      nextBtnText: "下一步", prevBtnText: "上一步", doneBtnText: "完成",
      allowClose: true, overlayOpacity: .45, stagePadding: 6, stageRadius: 14, popoverClass: "mg-pop",
      steps: steps.map(({_before, ...s}) => s),
      onNextClick: async () => { const i = drv.getActiveIndex(); if(i >= steps.length - 1){ finished = true; drv.destroy(); return; } await before(steps[i + 1]._before); drv.moveNext(); },
      onPrevClick: async () => { const i = drv.getActiveIndex(); if(i <= 0) return; await before(steps[i - 1]._before); drv.movePrevious(); },
      onDestroyed: () => { active = null; if(finished && onDone) onDone(); }
    });
    active = drv;
    await before(steps[0]._before);
    drv.drive();
  }
  async function tour(){ const t = await loadT(); const ui = UI(); run(ui && ui.narrow() ? t.tours.mobile : t.tours.desktop, () => { st.done.tour = true; save(); }); }
  async function task(id){ const t = await loadT(); const k = t.tasks.find(x => x.id === id); if(k) run(k, () => { st.done[id] = true; save(); }); }

  /* ---------- 歡迎卡 ---------- */
  async function welcome(){
    const t = await loadT(), w = t.welcome, ui = UI(), names = ui ? ui.themes() : {};
    let d = $("#welcomeDlg");
    if(!d){ d = document.createElement("dialog"); d.id = "welcomeDlg"; d.className = "about welcome"; d.setAttribute("aria-labelledby", "welcomeTitle"); document.body.appendChild(d); }
    d.innerHTML = `<div class="about-head"><h2 id="welcomeTitle">${esc(w.title)}</h2><button class="icon-btn" type="button" data-wl="close" aria-label="關閉">✕</button></div>
      <div class="about-body"><p class="wl-lead">${esc(w.lead)}</p>
      <div class="wl-themes">${w.themes.filter(id => names[id]).map(id => `<button type="button" class="wl-theme" data-wl-theme="${esc(id)}"><b>${esc(names[id].title)}</b><span>${esc(names[id].desc)}</span></button>`).join("")}</div>
      <div class="wl-acts"><button class="btn primary" type="button" data-wl="tour">${esc(w.tour)}</button><button class="btn secondary" type="button" data-wl="close">${esc(w.skip)}</button></div>
      <p class="hint">之後可以按標頭的「?」重看導覽、任務卡與操作說明。</p></div>`;
    d.onclick = async e => {
      const b = e.target.closest("[data-wl],[data-wl-theme]"); if(!b && e.target !== d) return;
      st.seen = true; save(); d.close();
      if(b && b.dataset.wlTheme){ await UI()?.openTheme(b.dataset.wlTheme); }
      else if(b && b.dataset.wl === "tour"){ tour(); }
    };
    d.showModal();
  }

  /* ---------- 「?」選單 ---------- */
  function closeMenu(){ const m = $("#helpMenu"); if(m) m.hidden = true; $("#helpBtn")?.setAttribute("aria-expanded", "false"); }
  async function menu(){
    const t = await loadT(), m = $("#helpMenu"), b = $("#helpBtn"); if(!m || !b) return;
    if(!m.hidden){ closeMenu(); return; }
    const ok = id => st.done[id] ? `<span class="hm-ok" aria-label="已完成">✓</span>` : "";
    m.innerHTML = `<button type="button" role="menuitem" data-hm="tour">${esc(t.tours.desktop.title)}${ok("tour")}</button>
      <hr><span class="hm-h">任務卡</span>${t.tasks.map(k => `<button type="button" role="menuitem" data-hm="task" data-id="${esc(k.id)}" title="${esc(k.lead)}">${esc(k.title)}${ok(k.id)}</button>`).join("")}
      <hr><a role="menuitem" href="help.html" target="_blank" rel="noopener">操作說明（新分頁）</a>
      <button type="button" role="menuitem" data-hm="welcome">重看歡迎卡</button>`;
    const r = b.getBoundingClientRect(); m.hidden = false; b.setAttribute("aria-expanded", "true");
    m.style.top = `${r.bottom + 6}px`; m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8))}px`;
  }
  document.addEventListener("click", e => {
    if(e.target.closest("#helpBtn")){ e.stopPropagation(); menu(); return; }
    const h = e.target.closest("[data-hm]");
    if(h){ closeMenu(); if(h.dataset.hm === "tour") tour(); else if(h.dataset.hm === "task") task(h.dataset.id); else if(h.dataset.hm === "welcome") welcome(); return; }
    if(e.target.closest("[data-help-go]")){ const ui = UI(); if(ui){ ui.unfold(); ui.showTab(e.target.closest("[data-help-go]").dataset.helpGo); } return; }
    if(!e.target.closest("#helpMenu")) closeMenu();
    // 一次性提示：第一次打開分析步驟的結果
    if(e.target.closest('[data-act="kopen"]') && !st.hints.side && !active){
      st.hints.side = true; save();
      setTimeout(async () => { const t = await loadT(), h = t.hints.side; if(!window.driver || !$("#sideBox") || $("#sideBox").hidden) return;
        const d = window.driver.js.driver({popoverClass:"mg-pop", overlayOpacity:.25, stagePadding:4, stageRadius:14, doneBtnText:"知道了", showButtons:["close","next"], nextBtnText:"知道了", onNextClick:() => d.destroy()});
        d.highlight({element:"#sideBox", popover:{title:h.title, description:h.text, side:"left", align:"start"}}); }, 700);
    }
  });
  document.addEventListener("keydown", e => { if(e.key === "Escape") closeMenu(); });

  /* ---------- 第一次進站 ---------- */
  document.addEventListener("studio-ready", () => {
    const fromLink = /(^|[#&])p=/.test(location.hash);
    if(!st.seen && !fromLink) setTimeout(welcome, 400);
  });
  window.STUDIO_HELP = {tour, task, welcome};
})();
