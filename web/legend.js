/* 地圖圖例框：各專案以 LEGEND.add() 註冊，圖層可見時自動出現在地圖左下角。
   註冊格式：LEGEND.add(id, {title, order, when: () => bool, html: () => string})
   每次地圖 idle 或圖層開關變動時重繪；內容沒變就不動 DOM。 */
(() => {
const items = new Map();
let box = null, last = "", collapsed = false;
const sw = (c, label, kind = "fill", extra = "") => {
  const s = kind === "pt" ? `<i class="lg-pt" style="background:${c};${extra}"></i>`
          : kind === "ring" ? `<i class="lg-pt" style="background:#fff;border:1.5px solid ${c};${extra}"></i>`
          : kind === "line" ? `<i class="lg-ln" style="border-top:3px solid ${c};${extra}"></i>`
          : kind === "dash" ? `<i class="lg-ln" style="border-top:2.5px dashed ${c};${extra}"></i>`
          : `<i class="lg-fill" style="background:${c};${extra}"></i>`;
  return `<span class="lg-row">${s}<span>${label}</span></span>`;
};
function vis(layerId){ return typeof map !== "undefined" && map.getLayer(layerId) && map.getLayoutProperty(layerId, "visibility") !== "none"; }
function render(){
  if(!box) return;
  const on = [...items.values()].filter(it => { try{ return it.when(); }catch(e){ return false; } }).sort((a, b) => (a.order||0) - (b.order||0));
  const html = on.map(it => `<section class="lg-sec"><h3>${it.title}</h3>${it.html()}</section>`).join("");
  if(html === last) return; last = html;
  box.hidden = !html;
  box.querySelector(".lg-body").innerHTML = html;
}
function boot(){
  box = document.createElement("aside"); box.id = "legend"; box.className = "legend"; box.hidden = true; box.setAttribute("aria-label", "圖例");
  box.innerHTML = `<header><h2>圖例</h2><button type="button" class="lg-t" aria-expanded="true" aria-label="收合圖例">－</button></header><div class="lg-body"></div>`;
  document.getElementById("mapwrap").appendChild(box);
  box.querySelector(".lg-t").onclick = e => { collapsed = !collapsed; box.classList.toggle("closed", collapsed); e.currentTarget.textContent = collapsed ? "＋" : "－"; e.currentTarget.setAttribute("aria-expanded", String(!collapsed)); };
  map.on("idle", render);
  document.addEventListener("change", () => setTimeout(render, 30));
  document.addEventListener("click", () => setTimeout(render, 60));
}
window.LEGEND = { add(id, spec){ items.set(id, spec); setTimeout(render, 0); }, refresh: () => { last = ""; render(); }, sw, vis };
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
