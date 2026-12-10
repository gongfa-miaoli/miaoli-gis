/* 苗圖紙：網站狀態（開站／公告／維修中）與許願池設定
   2026-12-10 17:33（Asia/Taipei，UTC+8）建立
   - 讀取同層的 status.json（不快取）。mode：open 開站、notice 頂端公告、maintenance 維修畫面。
   - 維修時，網址加 #preview 可略過維修畫面（只是介面開關，不是權限控管）。
   - 其他程式用 window.SITE（Promise）取得設定，例如許願池表單網址 wish（2026-12-10 21:15 改用 Google 表單）。 */
(function(){
  "use strict";
  var preview = /(^|[#&])preview(\b|=)/.test(location.hash);
  window.SITE = fetch("status.json?t=" + Date.now(), {cache: "no-store"})
    .then(function(r){ return r.ok ? r.json() : {}; })
    .catch(function(){ return {}; })
    .then(function(s){ s = s || {}; s.mode = s.mode || "open"; whenReady(function(){ apply(s); }); return s; });

  function whenReady(fn){ if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }
  function el(tag, cls, text){ var e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; }

  function apply(s){
    if(s.mode === "maintenance" && !preview) return closed(s);
    if((s.mode === "notice" || (s.mode === "maintenance" && preview)) && (s.message || s.mode === "maintenance")) notice(s);
  }

  function closed(s){
    var box = el("div", "site-closed"); box.setAttribute("role", "alertdialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "siteClosedTitle");
    var card = el("div", "sc-card");
    card.appendChild(el("div", "sc-mark", "苗"));
    var h = el("h1", null, "苗圖紙維修中"); h.id = "siteClosedTitle"; card.appendChild(h);
    card.appendChild(el("p", null, s.message || "網站正在更新資料與功能，請稍後再回來。"));
    if(s.until) card.appendChild(el("p", "sc-until", "預計恢復：" + s.until));
    if(s.wish){ var a = el("a", "sc-wish", "到許願池留言"); a.href = s.wish; a.target = "_blank"; a.rel = "noopener"; card.appendChild(a); }
    box.appendChild(card); document.body.appendChild(box);
    Array.prototype.forEach.call(document.body.children, function(c){ if(c !== box) c.setAttribute("inert", ""); });
    document.title = "維修中｜苗圖紙";
  }

  function notice(s){
    var key = "miaoli-notice:" + (s.message || "") + (s.until || "");
    try{ if(sessionStorage.getItem(key)) return; }catch(e){}
    var bar = el("div", "site-notice"); bar.setAttribute("role", "status");
    var t = (s.mode === "maintenance" ? "【預覽：網站目前對外顯示維修中】" : "") + (s.message || "") + (s.until ? "（" + s.until + "）" : "");
    bar.appendChild(el("span", null, t));
    var x = el("button", null, "×"); x.type = "button"; x.setAttribute("aria-label", "關閉公告");
    x.onclick = function(){ bar.remove(); try{ sessionStorage.setItem(key, "1"); }catch(e){} };
    bar.appendChild(x); document.body.appendChild(bar);
  }

  /* 樣式內嵌：維修畫面要在主樣式表載入失敗時也能顯示 */
  var css = ".site-closed{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#F5F3EF;font-family:\"PingFang TC\",\"Microsoft JhengHei\",\"Noto Sans TC\",system-ui,sans-serif;color:#2A2825;padding:24px}"
    + ".sc-card{max-width:420px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}"
    + ".sc-mark{width:56px;height:56px;border-radius:50%;border:3px solid #B93A2E;box-shadow:inset 0 0 0 3px #fff,inset 0 0 0 5px #B93A2E;color:#B93A2E;display:grid;place-items:center;font-size:24px;font-weight:700;transform:rotate(-10deg)}"
    + ".sc-card h1{margin:8px 0 0;font-size:22px;letter-spacing:.12em}.sc-card p{margin:0;font-size:15px;line-height:1.7;color:#5A564F}.sc-until{font-variant-numeric:tabular-nums}"
    + ".sc-wish{margin-top:8px;display:inline-block;padding:10px 20px;border-radius:999px;background:#F08A24;color:#2B2118;font-weight:700;text-decoration:none}"
    + ".site-notice{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147482000;max-width:calc(100% - 24px);display:flex;align-items:center;gap:8px;padding:6px 6px 6px 16px;border-radius:999px;background:#2A2825;color:#fff;font-size:13px;line-height:1.5;box-shadow:0 6px 20px rgba(0,0,0,.2)}"
    + ".site-notice button{width:28px;height:28px;border:0;border-radius:50%;background:rgba(255,255,255,.12);color:#fff;font-size:16px;line-height:1;cursor:pointer;flex-shrink:0}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
})();
