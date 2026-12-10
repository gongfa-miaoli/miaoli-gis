/* 公園近用專區（2026-12-03 19:30，Asia/Taipei, UTC+8）
   資料：web/data/park_summary.json、attrs（scripts/33_parks_access.py）
   公園分類：遊具（OSM playground 落在公園 30 m 內）× 樹蔭（正射影像推估樹冠 ≥30%）；步行等時圈、最近公園服務範圍、村里涵蓋率 */
(() => {
const $q = s => document.querySelector(s);
const fmt = n => n == null ? "—" : (+n).toLocaleString("zh-TW");
const IDS = {sites:"park_sites", play:"park_playgrounds", iso:"park_iso", sv:"park_service", vil:"park_villages"};
const VMET = {cov10:"全體居民 10 分鐘", cov10_kid:"0–14 歲 10 分鐘", cov10_old:"65 歲以上 10 分鐘", best10:"到遊具＋樹蔭公園 10 分鐘", cov5:"全體居民 5 分鐘"};
let S = null, saved = null; const st = {set:"全部公園", vmet:"cov10", grp:"pop"};
const KEEPB = ["roads","rail","buildings","landuse","boundary","water","villages"];
function layerOn(id){ const d = LDI[id]; return d && map.getLayer(d.vis[0]) && map.getLayoutProperty(d.vis[0], "visibility") !== "none"; }
function show(id, on){
  const cb = document.querySelector(`[data-l="${id}"]`); if(cb) cb.checked = on;
  const g = GROUP_OF[id]; if(g && on){ groupOn[g.id] = true; const gh = document.querySelector(`[data-g="${g.id}"]`); if(gh) gh.checked = true; const sub = $q("#sub-"+g.id); if(sub) sub.classList.remove("dim"); }
  setVis(id, on);
}
function focus(on){
  const keep = new Set([...KEEPB, ...Object.values(IDS)]);
  if(on && !saved){ saved = LD.filter(d => !keep.has(d.id) && layerOn(d.id)).map(d => d.id); saved.forEach(id => show(id, false)); }
  else if(!on && saved){ Object.values(IDS).forEach(id => show(id, false)); saved.forEach(id => show(id, true)); saved = null; }
}
function apply(){
  const P = $q("#pkPanel");
  P.querySelectorAll("[data-lyr]").forEach(i => { const id = IDS[i.dataset.lyr]; if(layerOn(id) !== i.checked) show(id, i.checked); });
  const bands = [...P.querySelectorAll("[data-band]:checked")].map(i => +i.dataset.band);
  if(map.getLayer("park_iso-f")) map.setFilter("park_iso-f", ["all", ["==", ["get","pset"], st.set], ["in", ["to-number",["get","minutes"]], ["literal", bands]]]);
  const types = [...P.querySelectorAll("[data-ptype]:checked")].map(i => i.dataset.ptype);
  ["park_sites-f","park_sites-l"].forEach(l => map.getLayer(l) && map.setFilter(l, ["in", ["get","ptype"], ["literal", types]]));
  if(map.getLayer("park_villages-f")) map.setPaintProperty("park_villages-f", "fill-color", ["step",["to-number",["get",st.vmet],-1],"#E0E0E0",0,"#B2182B",25,"#EF8A62",50,"#FDDBC7",75,"#D1E5F0"]);
  LEGEND.refresh();
}
function ctl(){
  return `
  <p class="sm-lead">苗栗市 ${S.parks.length} 處公園與廣場（不含寵物公園、學校運動場），依「有沒有遊樂設施」「有沒有樹蔭」分類，計算居民步行可及的程度。</p>
  <fieldset class="sm-lv"><legend>地圖顯示</legend>
    <label><input type="checkbox" data-lyr="sites" checked autocomplete="off">公園</label>
    <label><input type="checkbox" data-lyr="play" checked autocomplete="off">遊樂設施點</label>
    <label><input type="checkbox" data-lyr="iso" checked autocomplete="off">步行等時圈</label>
    <label><input type="checkbox" data-lyr="sv" autocomplete="off">服務範圍</label>
    <label><input type="checkbox" data-lyr="vil" autocomplete="off">村里涵蓋率</label></fieldset>
  <fieldset class="sm-lv"><legend>公園類型</legend>
    ${Object.entries(PK_T).map(([k, c]) => `<label><input type="checkbox" data-ptype="${k}" checked autocomplete="off"><i style="display:inline-block;width:10px;height:10px;background:${c}"></i>${k}（${S.types[k] || 0}）</label>`).join("")}</fieldset>
  <fieldset class="sm-lv"><legend>等時圈以哪些公園計</legend>
    ${["全部公園","遊具＋樹蔭","有遊具","有樹蔭"].map((k, i) => `<label><input type="radio" name="pkset" value="${k}" ${i ? "" : "checked"} autocomplete="off">${k}</label>`).join("")}
    ${S.bands.map(b => `<label><input type="checkbox" data-band="${b}" checked autocomplete="off"><i style="display:inline-block;width:10px;height:10px;background:${PK_ISO[b]}"></i>步行 ${b} 分鐘</label>`).join("")}</fieldset>
  <fieldset class="sm-lv"><legend>村里涵蓋率指標</legend>
    ${Object.entries(VMET).map(([k, lab], i) => `<label><input type="radio" name="pkvmet" value="${k}" ${i ? "" : "checked"} autocomplete="off">${lab}</label>`).join("")}</fieldset>
  <fieldset class="sm-lv"><legend>涵蓋表人口</legend>
    ${Object.entries(S.groups).map(([k, lab], i) => `<label><input type="radio" name="pkgrp" value="${k}" ${i ? "" : "checked"} autocomplete="off">${lab}</label>`).join("")}</fieldset>`;
}
function out(){
  const g = st.grp, G = S.groups[g], C = S.cover, sets = Object.keys(C);
  const kpi = `<div class="fd-kpi"><div><b>${S.parks.length}</b><span>公園與廣場</span></div><div><b>${S.types["遊具＋樹蔭"] || 0}</b><span>遊具＋樹蔭</span></div><div><b>${C["全部公園"]["10"].pop.pct}%</b><span>居民步行 10 分鐘內有公園</span></div></div>`;
  const covt = `<table class="iso-tbl sm-tbl"><thead><tr><th>${G}</th>${S.bands.map(b => `<th>${b} 分鐘</th>`).join("")}</tr></thead><tbody>
    ${sets.map(k => `<tr><td>${k}</td>${S.bands.map(b => `<td>${C[k][b][g].pct}%<br><span class="sm-sub">${fmt(C[k][b][g].n)} 人</span></td>`).join("")}</tr>`).join("")}</tbody></table>
    <p class="iso-note">全市${G} ${fmt(S.totals[g])} 人。百分比是步行在時間內可到達至少一處該類公園的比例（以公園邊界為入口，步行 4.5 km/h）。</p>`;
  const parks = `<table class="iso-tbl sm-tbl"><thead><tr><th>公園</th><th>面積<br>m²</th><th>服務範圍<br>居民／兒童</th><th>每人<br>m²</th></tr></thead><tbody>
    ${S.parks.map(r => `<tr><td><button type="button" class="sm-go" data-k="${r.pid}"><i style="background:${PK_T[r.ptype]}"></i>${esc(r.name)}</button><br><span class="sm-sub">${r.ptype}・樹冠 ${r.tree_pct}%${r.n_play ? `・遊具 ${r.n_play}` : ""}</span></td><td>${fmt(r.area_m2)}</td><td>${fmt(r.sv_pop)}<br><span class="sm-sub">${fmt(r.sv_kid)}</span></td><td>${r.m2_per_res ?? "—"}</td></tr>`).join("")}</tbody></table>
    <p class="iso-note">服務範圍：每個位置歸給步行最快到達的公園（15 分鐘內）。「每人 m²」是公園面積除以服務範圍居民，數字小代表一處小公園要服務很多人。屬性表另有各公園 10 分鐘步行範圍內的居民（不扣掉其他公園）。</p>`;
  const vil = [...S.villages].sort((a, b) => (a[st.vmet] ?? -1) - (b[st.vmet] ?? -1));
  const vt = `<table class="iso-tbl sm-tbl"><thead><tr><th>村里</th><th>公園</th><th>${VMET[st.vmet]}</th><th>中位<br>步行</th></tr></thead><tbody>
    ${vil.map(v => { const a = v[st.vmet] ?? 0; return `<tr><td>${v.VILLNAME}</td><td>${v.parks}</td><td><span class="fd-cov"><i style="width:${a}%;background:#2E7D32"></i></span><span class="sm-sub">${a}%</span></td><td>${v.t_median == null ? "60+" : v.t_median + " 分"}</td></tr>`; }).join("")}</tbody></table>`;
  const sens = Object.entries(S.shade_sens).map(([th, r]) => `樹冠 ≥${th}%：有樹蔭 ${r.n_shade} 處、遊具＋樹蔭 ${r.n_best} 處`).join("；");
  $q("#pkPanel .fd-out").innerHTML = `${kpi}
    <h3 class="sm-h">步行涵蓋</h3>${covt}
    <h3 class="sm-h">各公園的服務範圍</h3>${parks}
    <h3 class="sm-h">村里涵蓋率（由低到高）</h3>${vt}
    <p class="iso-note">樹蔭門檻敏感度：${sens}。遊樂設施取自 OSM（共 ${S.n_play_points} 筆），可能漏登，點選公園可在右側標記現勘結果。樹冠比例由國土測繪中心正射影像推估，非實測。人口為 113 年 12 月最小統計區，按門牌平均分配。</p>`;
  $q("#pkPanel .fd-out").querySelectorAll("button[data-k]").forEach(b => b.onclick = () => { show("park_sites", true); select("park_sites", b.dataset.k); });
}
async function open(){
  if(!S) S = await fetch("data/park_summary.json?v=1").then(r => r.json());
  ["dr","bf","sm","iso","gb"].forEach(x => { const pn = $q(`#${x}Panel`); if(pn && !pn.hidden){ const cb = pn.querySelector(".iso-x"); cb && cb.click(); } });
  const P = $q("#pkPanel"); P.hidden = false; $q("#pkBtn").setAttribute("aria-expanded", "true");
  P.querySelector(".fd-ctl").innerHTML = ctl(); out(); focus(true); apply();
  P.querySelector(".fd-ctl").onchange = e => {
    if(e.target.name === "pkset") st.set = e.target.value;
    if(e.target.name === "pkvmet"){ st.vmet = e.target.value; const v = P.querySelector('[data-lyr="vil"]'); if(!v.checked) v.checked = true; out(); }
    if(e.target.name === "pkgrp"){ st.grp = e.target.value; out(); }
    apply();
  };
  const pad = {top:40, bottom:40, right:40, left:(innerWidth > 760 ? 400 : 40)};
  map.fitBounds([[120.795, 24.530], [120.850, 24.595]], {padding:pad, duration: REDUCED ? 0 : 600});
}
function close(){ const P = $q("#pkPanel"); if(P.hidden) return; P.hidden = true; $q("#pkBtn").setAttribute("aria-expanded", "false"); focus(false); LEGEND.refresh(); }
function boot(){
  $q("#pkBtn").onclick = () => $q("#pkPanel").hidden ? open() : close();
  $q('#pkPanel [data-close]').onclick = close;
  // 其他專區開啟時關閉公園專區
  ["drBtn","bfBtn","smBtn","isoBtn","gbBtn"].forEach(id => { const b = $q("#" + id); b && b.addEventListener("click", () => close()); });
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
LEGEND.add("park", {title:"公園近用專區", order:11,
  when: () => ["park_sites-f","park_playgrounds","park_iso-f","park_service-f","park_villages-f"].some(LEGEND.vis),
  html: () => {
    let h = "";
    if(LEGEND.vis("park_sites-f")) h += `<div class="lg-sub">公園類型（樹蔭＝樹冠 ≥30%）</div>` + Object.entries(PK_T).map(([k, c]) => LEGEND.sw(c, k)).join("");
    if(LEGEND.vis("park_playgrounds")) h += LEGEND.sw("#F9A825", "遊樂設施（OSM）", "pt", "border:1.4px solid #5D4037");
    if(LEGEND.vis("park_iso-f")) h += `<div class="lg-sub">步行等時圈（${st.set}）</div>` + Object.entries(PK_ISO).map(([b, c]) => LEGEND.sw(c + "88", `${b} 分鐘內`)).join("");
    if(LEGEND.vis("park_service-f")) h += `<div class="lg-sub">服務範圍：每位居民分得的公園面積</div>` + [["#FFF3E0","0.5 m² 以下"],["#C5E1A5","0.5–2 m²"],["#7CB342","2–10 m²"],["#33691E","10 m² 以上"]].map(([c, l]) => LEGEND.sw(c + "AA", l)).join("") + `<div class="lg-note">白線內的居民步行最快到同一處公園</div>`;
    if(LEGEND.vis("park_villages-f")) h += `<div class="lg-sub">村里：${VMET[st.vmet]}內可到公園的比例</div>` + [["未滿 25%","#B2182B"],["25–50%","#EF8A62"],["50–75%","#FDDBC7"],["75% 以上","#D1E5F0"]].map(([l, c]) => LEGEND.sw(c + "CC", l)).join("");
    return h;
  }});
})();
