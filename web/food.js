/* 手搖飲店研究、早餐店研究：兩個獨立專區（2026-12-03 18:20，Asia/Taipei, UTC+8）
   資料：web/data/food_summary.json、attrs（scripts/29_drink_breakfast.py、30_food_access.py）
   方法：店家點位（Google 地圖＋SipSpot＋稅籍設立日）→ 步行路網多起點最短路徑 → 等時圈、最近店家商圈、村里涵蓋率 */
(() => {
const $q = s => document.querySelector(s);
const fmt = n => n == null ? "—" : (+n).toLocaleString("zh-TW");
const STUDY = {
  dr: {key:"drink", title:"手搖飲店", shops:"drink_shops", iso:"drink_iso", market:"drink_market", vil:"drink_villages", kinds:FD_DK, isoc:FD_ISO.drink,
       wname:"居民", wkey:"pop", cov:["cov_5","cov_10"], marketStep:[[0,"1,000 人以下"],[1000,"1,000–2,500"],[2500,"2,500–5,000"],[5000,"5,000 人以上"]],
       mcol:["#FBE9E7","#FFAB91","#FF7043","#BF360C"]},
  bf: {key:"bfast", title:"早餐店", shops:"bfast_shops", iso:"bfast_iso", market:"bfast_market", vil:"bfast_villages", kinds:FD_BK, isoc:FD_ISO.bfast,
       wname:"早餐外食人口", wkey:"w", cov:["cov_3","cov_5"], marketStep:[[0,"300 人以下"],[300,"300–700"],[700,"700–1,500"],[1500,"1,500 人以上"]],
       mcol:["#E3F2FD","#90CAF9","#42A5F5","#0D47A1"]}
};
let S = null; const saved = {}; const st = {dr:{set:"全部店家"}, bf:{set:"全部店家"}};
const KEEPB = ["roads","rail","buildings","landuse","boundary","water","villages"];
function layerOn(id){ const d = LDI[id]; return d && map.getLayer(d.vis[0]) && map.getLayoutProperty(d.vis[0], "visibility") !== "none"; }
function show(id, on){
  const cb = document.querySelector(`[data-l="${id}"]`); if(cb) cb.checked = on;
  const g = GROUP_OF[id]; if(g && on){ groupOn[g.id] = true; const gh = document.querySelector(`[data-g="${g.id}"]`); if(gh) gh.checked = true; const sub = $q("#sub-"+g.id); if(sub) sub.classList.remove("dim"); }
  setVis(id, on);
}
function focus(p, on){
  const C = STUDY[p], keep = new Set([...KEEPB, C.shops, C.iso, C.market, C.vil, ...(p === "bf" ? ["bfast_corridor","garbage_hotspots"] : [])]);
  if(on && !saved[p]){ saved[p] = LD.filter(d => !keep.has(d.id) && layerOn(d.id)).map(d => d.id); saved[p].forEach(id => show(id, false)); }
  else if(!on && saved[p]){ [C.shops, C.iso, C.market, C.vil, ...(p === "bf" ? ["bfast_corridor","garbage_hotspots"] : [])].forEach(id => show(id, false)); saved[p].forEach(id => show(id, true)); saved[p] = null; }
}
function applyFilters(p){
  const C = STUDY[p], P = $q(`#${p}Panel`);
  const kinds = [...P.querySelectorAll("[data-kind]:checked")].map(i => i.dataset.kind);
  if(map.getLayer(C.shops)) map.setFilter(C.shops, ["in", ["get","stype"], ["literal", kinds]]);
  const bands = [...P.querySelectorAll("[data-band]:checked")].map(i => +i.dataset.band);
  if(map.getLayer(C.iso+"-f")) map.setFilter(C.iso+"-f", ["all", ["==", ["get","shopset"], st[p].set], ["in", ["to-number",["get","minutes"]], ["literal", bands]]]);
  const L = {shops:C.shops, iso:C.iso, market:C.market, vil:C.vil, cor:"bfast_corridor", hs:"garbage_hotspots"};
  P.querySelectorAll("[data-lyr]").forEach(i => { if(layerOn(L[i.dataset.lyr]) !== i.checked) show(L[i.dataset.lyr], i.checked); });
  const cor = P.querySelector('[data-lyr="cor"]'); if(cor && layerOn("garbage_hotspots") !== cor.checked) show("garbage_hotspots", cor.checked);
  LEGEND.refresh();
}
function ctl(p){
  const C = STUDY[p], d = S[C.key];
  return `
  <fieldset class="sm-lv"><legend>地圖顯示</legend>
    <label><input type="checkbox" data-lyr="shops" checked autocomplete="off">店家點位</label>
    <label><input type="checkbox" data-lyr="iso" checked autocomplete="off">步行等時圈</label>
    <label><input type="checkbox" data-lyr="market" autocomplete="off">步行商圈</label>
    <label><input type="checkbox" data-lyr="vil" autocomplete="off">村里涵蓋率</label>
    ${p === "bf" ? `<label><input type="checkbox" data-lyr="cor" autocomplete="off">早餐軸線＋垃圾堆頭</label>` : ""}</fieldset>
  <fieldset class="sm-lv"><legend>店型</legend>
    ${Object.entries(C.kinds).map(([k, c]) => `<label><input type="checkbox" data-kind="${k}" checked autocomplete="off"><i class="fd-dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${c}"></i>${k}（${d.kinds[k] || 0}）</label>`).join("")}</fieldset>
  <fieldset class="sm-lv"><legend>等時圈</legend>
    <label><input type="radio" name="${p}set" value="全部店家" checked autocomplete="off">以全部店家計</label>
    <label><input type="radio" name="${p}set" value="連鎖店" autocomplete="off">只看連鎖店</label>
    ${d.bands.map(b => `<label><input type="checkbox" data-band="${b}" checked autocomplete="off"><i style="display:inline-block;width:10px;height:10px;background:${C.isoc[b]}"></i>步行 ${b} 分鐘</label>`).join("")}</fieldset>`;
}
function garb(g){
  const s = g.street, c = g.casecontrol.all.bf, cp = g.casecontrol.precise.bf, gb = g.grid.bf.bf, cr = Object.fromEntries(g.corridor.map(r => [r.corridor, r]));
  const row = (k, lab) => `<tr><td>${lab}</td><td>${s[k].rho}</td><td>${s[k].partial_biz}<br><span class="sm-sub">p=${s[k].p_partial}</span></td></tr>`;
  return `<h3 class="sm-h">早餐軸線與垃圾堆頭</h3>
  <table class="iso-tbl sm-tbl"><thead><tr><th>街道類型</th><th>每公里<br>堆頭</th><th>每百家<br>營業登記的堆頭</th></tr></thead><tbody>
  ${["早餐軸線","有早餐店","無早餐店"].map(k => `<tr><td><i style="background:${FD_COR[k]}"></i>${k}（${cr[k].n} 條）</td><td>${cr[k].hs_per_km}</td><td>${cr[k].hs_per_100biz}</td></tr>`).join("")}</tbody></table>
  <table class="iso-tbl sm-tbl"><thead><tr><th>${s.n} 條街道</th><th>相關係數 ρ</th><th>控制營業登記<br>後的偏相關</th></tr></thead><tbody>
  ${row("bf","早餐店")}${row("dr","手搖飲店（對照）")}${row("cv","便利商店（對照）")}</tbody></table>
  <ul class="sm-find">
    <li>早餐店多的街道，堆頭也多（ρ=${s.bf.rho}），但手搖飲店、便利商店也有同樣程度的相關。扣掉商家密度後，早餐店的偏相關降到 ${s.bf.partial_biz}，已不明顯。</li>
    <li>以 200 m 網格同時放入住家門牌、營業登記、通勤流量，早餐店的效果是 ${gb.irr} 倍（95% 信賴區間 ${gb.lo}–${gb.hi}），代表沒有額外影響；最強的解釋變數是住家密度。</li>
    <li>堆頭和隨機住家點相比（同村里內比較），150 m 內有早餐店的勝算比 ${c.or_}（${c.lo}–${c.hi}）；只用精確定位的 ${g.casecontrol.n_precise} 處堆頭為 ${cp.or_}，都未達統計顯著。</li>
    <li>結論：軸線周邊堆頭多是真的，主要來自「住的人多、店也多」，資料不支持早餐店或通勤流量本身是原因。按每百家商家計算，早餐軸線的堆頭反而最少。</li></ul>
  <p class="iso-note">堆頭為公所熱點、民眾通報與新聞（${g.casecontrol.n_all} 處），多以門牌近似定位，誤差可達百公尺，因此半徑取 80–150 m。熱鬧的街道看到的人多，也可能比較容易被通報。</p>`;
}
function out(p){
  const C = STUDY[p], d = S[C.key], set = st[p].set, cov = d.cover[set], b = d.bands;
  const kpi = `<div class="fd-kpi"><div><b>${d.n}</b><span>店家</span></div><div><b>${d.chain}</b><span>連鎖${p === "bf" ? "（含美而美系、速食）" : ""}</span></div><div><b>${cov[b[1]].w_pct}%</b><span>${C.wname}步行 ${b[1]} 分鐘內有店</span></div></div>`;
  const covt = `<table class="iso-tbl sm-tbl"><thead><tr><th>步行</th><th>全部店家</th><th>只看連鎖</th></tr></thead><tbody>
    ${b.map(x => `<tr><td>${x} 分鐘</td><td>${fmt(d.cover["全部店家"][x].w)}<br><span class="sm-sub">${d.cover["全部店家"][x].w_pct}%</span></td><td>${fmt(d.cover["連鎖店"][x].w)}<br><span class="sm-sub">${d.cover["連鎖店"][x].w_pct}%</span></td></tr>`).join("")}</tbody></table>
    <p class="iso-note">數字是${C.wname}（全市 ${fmt(p === "bf" ? S.people.eaters : S.people.pop)} 人）中，步行在時間內可到至少一家店的人數。${p === "bf" ? `早餐外食人口＝成人×${(S.people.bf_adult*100).toFixed(1)}%＋7–14 歲學童×69.5%（國健署國民營養健康狀況變遷調查）。` : ""}</p>`;
  const yb = d.years.bins, ymax = Math.max(...Object.values(yb), 1);
  const yrs = `<div class="fd-yr" style="--c:${p === "dr" ? "#E65100" : "#1565C0"}">${Object.entries(yb).map(([k, v]) => `<div style="height:${v / ymax * 100}%"><span>${v}</span></div>`).join("")}</div>
    <div class="fd-yrl">${Object.keys(yb).map(k => `<span>${k}</span>`).join("")}</div>
    <p class="iso-note">${d.years.n} 家在 30 m 內找到同業稅籍登記，取其設立年。加盟店通常以加盟主自己的登記開業，年份接近開店時間；屬性表的「對應稅籍名稱」可逐筆核對。</p>`;
  const brands = `<ul class="fd-list">${d.brands.map(r => `<li><span>${r.brand}</span><span>${r.n} 家・商圈居民 ${fmt(r.market_pop)}</span></li>`).join("")}</ul>`;
  const vil = [...d.villages].sort((a, b2) => (a[C.cov[1]] ?? -1) - (b2[C.cov[1]] ?? -1));
  const vt = `<table class="iso-tbl sm-tbl"><thead><tr><th>村里</th><th>店</th><th>${b[0]} 分／${b[1]} 分內</th><th>中位<br>步行</th></tr></thead><tbody>
    ${vil.map(v => { const a0 = v[C.cov[0]] ?? 0, a1 = v[C.cov[1]] ?? 0; return `<tr><td>${v.VILLNAME}</td><td>${v.shops}</td><td><span class="fd-cov" role="img" aria-label="${b[0]} 分鐘 ${a0}%、${b[1]} 分鐘 ${a1}%"><i style="width:${a0}%;background:${C.isoc[b[0]]}"></i><i style="width:${Math.max(0, a1 - a0)}%;background:${C.isoc[b[1]]}"></i></span><span class="sm-sub">${a0}%／${a1}%</span></td><td>${v.t_median == null ? "60+" : v.t_median + " 分"}</td></tr>`; }).join("")}</tbody></table>
    <p class="iso-note">比例以${C.wname}計。排在前面的是步行最不方便的里。</p>`;
  const top = `<ul class="fd-list">${d.shops.slice(0, 12).map(r => `<li><button type="button" data-k="${r.key}"><i style="background:${C.kinds[r.stype] || "#999"}"></i>${esc(r.name)}</button><span>${fmt(p === "bf" ? r.market_w : r.market_pop)}</span></li>`).join("")}</ul>
    <p class="iso-note">步行商圈：每個位置歸給步行最快到達的店（15 分鐘內），數字是商圈內的${C.wname}。商圈大代表附近同類店少，也代表這家店背後的潛在客群大。</p>`;
  const sites = Object.entries(d.sites).map(([k, v]) => `${k} ${v} 家`).join("、");
  $q(`#${p}Panel .fd-out`).innerHTML = `${kpi}
    <h3 class="sm-h">步行可及性（${set}）</h3>${covt}
    <h3 class="sm-h">村里涵蓋率</h3>${vt}
    <h3 class="sm-h">${p === "dr" ? "連鎖品牌" : "連鎖與美而美系品牌"}</h3>${brands}
    ${p === "bf" && d.garbage ? garb(d.garbage) : ""}
    <h3 class="sm-h">設立年份（稅籍）</h3>${yrs}
    <h3 class="sm-h">商圈最大的店家</h3>${top}
    <p class="iso-note">區位：${sites}（主要道路 25 m 內、學校 300 m 內）。</p>
    <p class="iso-note">店家來源：2026-12-03 Google 地圖關鍵字與品牌查詢${p === "dr" ? "，連鎖店另以 SipSpot 飲料地圖交叉核對" : ""}；只收苗栗市界內。Google 地圖可能仍列出已歇業店家，點選店家可在右側標記核對結果。步行速度 4.5 km/h，未計紅綠燈與過馬路等候，實際時間會再長一些。</p>`;
  $q(`#${p}Panel .fd-out`).querySelectorAll("button[data-k]").forEach(bt => bt.onclick = () => { show(C.shops, true); select(C.shops, bt.dataset.k); });
}
async function open(p){
  if(!S) S = await fetch("data/food_summary.json?v=5").then(r => r.json());
  ["dr","bf","pk","sm","iso","gb"].filter(x => x !== p).forEach(x => { const pn = $q(`#${x}Panel`); if(pn && !pn.hidden){ const cb = pn.querySelector(".iso-x"); cb && cb.click(); } });
  const P = $q(`#${p}Panel`); P.hidden = false; $q(`#${p}Btn`).setAttribute("aria-expanded", "true");
  P.querySelector(".fd-ctl").innerHTML = ctl(p); out(p);
  focus(p, true); applyFilters(p);
  P.querySelector(".fd-ctl").onchange = e => { if(e.target.name === `${p}set`){ st[p].set = e.target.value; out(p); } applyFilters(p); };
  const pad = {top:40, bottom:40, right:40, left:(innerWidth > 760 ? 400 : 40)};
  map.fitBounds([[120.800, 24.535], [120.845, 24.590]], {padding:pad, duration: REDUCED ? 0 : 600});
}
function close(p){ const P = $q(`#${p}Panel`); if(P.hidden) return; P.hidden = true; $q(`#${p}Btn`).setAttribute("aria-expanded", "false"); focus(p, false); LEGEND.refresh(); }
function boot(){
  ["dr","bf"].forEach(p => {
    $q(`#${p}Btn`).onclick = () => $q(`#${p}Panel`).hidden ? open(p) : close(p);
    $q(`#${p}Panel [data-close]`).onclick = () => close(p);
  });
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

/* 圖例 */
const isoOn = (C, p) => LEGEND.vis(C.iso + "-f");
for(const [p, C] of Object.entries(STUDY)){
  LEGEND.add(C.key, {title: C.title + "研究", order: p === "dr" ? 12 : 13,
    when: () => [C.shops, C.iso + "-f", C.market + "-f", C.vil + "-f", ...(p === "bf" ? ["bfast_corridor"] : [])].some(LEGEND.vis),
    html: () => {
      let h = ""; const det = typeof groupDetail !== "undefined" && groupDetail[C.key];
      const P = $q(`#${p}Panel`), panelOn = P && !P.hidden;
      if(LEGEND.vis(C.shops)){
        h += `<div class="lg-sub">店家（大點＝連鎖）</div>`;
        const kinds = (panelOn || det) ? Object.entries(C.kinds).filter(([k]) => !P || P.hidden || !P.querySelector(`[data-kind="${k}"]`) || P.querySelector(`[data-kind="${k}"]`).checked) : [[C.title, p === "dr" ? "#E65100" : "#1565C0"]];
        h += kinds.map(([k, c]) => LEGEND.sw(c, k, "pt", p === "dr" ? "border:1.5px solid #3E2723" : "")).join("");
      }
      if(LEGEND.vis(C.iso + "-f")){
        const bands = P && !P.hidden ? [...P.querySelectorAll("[data-band]:checked")].map(i => i.dataset.band) : Object.keys(C.isoc);
        h += `<div class="lg-sub">步行等時圈（${st[p].set}）</div>` + bands.map(b => LEGEND.sw(C.isoc[b] + "88", `${b} 分鐘內`)).join("");
      }
      if(LEGEND.vis(C.market + "-f")){
        h += `<div class="lg-sub">步行商圈內的${C.wname}</div>` + C.marketStep.map(([v, lab], i) => LEGEND.sw(C.mcol[i] + "AA", lab)).join("") + `<div class="lg-note">白線是商圈邊界：線內的人步行最快到同一家店</div>`;
      }
      if(p === "bf" && LEGEND.vis("bfast_corridor")){
        h += `<div class="lg-sub">街道：早餐店密度（40 m 內）</div>` + [["早餐軸線","每公里 4 家以上"],["有早餐店","1 家以上"],["無早餐店","沒有"]].map(([k, lab]) => LEGEND.sw(FD_COR[k], `${k}（${lab}）`, "line")).join("");
      }
      if(LEGEND.vis(C.vil + "-f")){
        const m = p === "dr" ? 10 : 5;
        h += `<div class="lg-sub">村里：${C.wname}步行 ${m} 分鐘內有店的比例</div>` + [["未滿 25%",0],["25–50%",1],["50–75%",2],["75% 以上",3]].map(([lab, i]) => LEGEND.sw(FD_COV[i][1] + "CC", lab)).join("");
      }
      return h;
    }});
}
})();
