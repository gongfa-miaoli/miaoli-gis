/* 三苗生活感分區專區：北苗／中苗／南苗的通俗區域（vernacular region）
   資料：web/data/sanmiao_summary.json、attrs/sanmiao_evidence.json（scripts/17_sanmiao.py 產出）
   方法：冠名證據 → 核密度（h=350 m）→ 歸屬機率 P(名稱|位置) → 核心／傾向／交界；另以 80% 最高密度區畫主要範圍。 */
(() => {
const $q = s => document.querySelector(s);
const TERMS = ["北苗", "中苗", "南苗"];
const COL = {北苗:"#2F6DB5", 中苗:"#C98A00", 南苗:"#B23A48", 交界:"#9AA0AC", 未涵蓋:"#E4E7EC"};
const ETYPE = {店家自稱:"#E8590C", 連鎖分店命名:"#F2A541", 地標與機構:"#5C6BC0", 地名站牌:"#1E2F5B", 市場:"#00897B", "公車站牌（以設施命名）":"#9E9E9E"};
const fmt = n => (+n).toLocaleString("zh-TW");
const km = n => (+n).toFixed(2);
let S = null, markers = [], anc = [], tags = [], yrOn = true, lblOn = true, saved = null;
const ABBR = {傳統市場:"市", 全聯:"全聯", 麥當勞:"M"};
const KEEP = new Set(["sanmiao_zone","sanmiao_evidence","sanmiao_anchor","roads","rail","buildings","landuse","boundary","water","villages"]);
function focus(on){            // 專區檢視：暫時關閉其他主題圖層、打開村里界，關閉專區時還原
  if(on && !saved){
    saved = {ids: LD.filter(d => !KEEP.has(d.id) && layerOn(d.id)).map(d => d.id), vil: layerOn("villages")};
    saved.ids.forEach(id => show(id, false)); if(!saved.vil) show("villages", true);
  } else if(!on && saved){
    saved.ids.forEach(id => show(id, true)); if(!saved.vil) show("villages", false); saved = null;
  }
}

function rows(){ return (typeof tbls !== "undefined" && tbls.sanmiao_evidence) || []; }
function layerOn(id){ const d = LDI[id]; return d && map.getLayer(d.vis[0]) && map.getLayoutProperty(d.vis[0], "visibility") !== "none"; }
function show(id, on){
  const cb = document.querySelector(`[data-l="${id}"]`); if(cb) cb.checked = on;
  const g = GROUP_OF[id]; if(g && on){ groupOn[g.id] = true; const gh = document.querySelector(`[data-g="${g.id}"]`); if(gh) gh.checked = true; const sub = $q("#sub-"+g.id); if(sub) sub.classList.remove("dim"); }
  setVis(id, on); syncMarkers();
}
function setZoneFilter(){
  const lv = [...document.querySelectorAll("#smLv input:checked")].map(i => i.value);
  if(map.getLayer("sanmiao_zone-f")) map.setFilter("sanmiao_zone-f", ["in", ["get","zk"], ["literal", lv.filter(v => v !== "hdr80")]]);
  if(map.getLayer("sanmiao_zone-l")) map.setFilter("sanmiao_zone-l", ["in", ["get","zk"], ["literal", lv.filter(v => v === "core" || v === "mix")]]);
  if(map.getLayer("sanmiao_zone-hdr")) map.setLayoutProperty("sanmiao_zone-hdr", "visibility", layerOn("sanmiao_zone") && lv.includes("hdr80") ? "visible" : "none");
}
function syncMarkers(){
  const on = layerOn("sanmiao_zone");
  if(on && !markers.length && S){
    TERMS.forEach(t => { const el = document.createElement("div"); el.className = "sm-label"; el.style.setProperty("--c", COL[t]); el.textContent = t;
      markers.push(new maplibregl.Marker({element:el}).setLngLat(S.terms[t].centroid).addTo(map)); });
  }
  markers.forEach(m => m.getElement().style.display = on ? "" : "none");
  if(on) setZoneFilter();
  const ao = layerOn("sanmiao_anchor");
  if(ao && !anc.length && S && S.anchors){
    S.anchors.forEach(a => { const el = document.createElement("button"); el.type = "button"; el.className = "sm-anc";
      el.style.setProperty("--c", SM_ANC[a.atype]); el.textContent = a.atype === "傳統市場" ? (a.name.includes("攤販") ? "南苗攤販集中場" : a.name.replace(/（.*?）/, "").replace("公有零售", "")) : ABBR[a.atype];
      el.title = a.name; el.setAttribute("aria-label", a.name);
      el.onclick = e => { e.stopPropagation(); select("sanmiao_anchor", a.aid); };
      anc.push(new maplibregl.Marker({element:el, anchor:"bottom"}).setLngLat([a.lon, a.lat]).addTo(map)); });
  }
  anc.forEach(m => m.getElement().style.display = ao ? "" : "none");
  syncNamed();
}
const ERA_RANGE = {"1979 以前":[0,1980],"1980–1999":[1980,2000],"2000–2009":[2000,2010],"2010–2019":[2010,2020],"2020 以後":[2020,9999]};
const eraOf = y => Object.keys(ERA_RANGE).find(k => y >= ERA_RANGE[k][0] && y < ERA_RANGE[k][1]);
const eras = () => [...document.querySelectorAll("#smEra input:checked")].map(i => i.value);
const short = n => n.replace(/(股份)?有限公司|分公司|營業處|門市部?|油品行銷事業部竹苗營業處|苗栗(?=南苗|北苗|中苗)/g, "").replace(/^(台灣大哥大|遠傳電信|寶雅國際|杏一醫療用品|富利餐飲|謙喆|合作金庫商業銀行|台灣中油)/, "$1 ").trim();
function syncNamed(){
  const ev = layerOn("sanmiao_evidence"), sel = eras();
  if(map.getLayer("sanmiao_evidence-yr")){
    map.setLayoutProperty("sanmiao_evidence-yr", "visibility", ev && yrOn ? "visible" : "none");
    map.setFilter("sanmiao_evidence-yr", ["all", ["==",["get","used"],"是"], [">",SM_YR,0],
      ["any", ...sel.map(k => ["all", [">=",SM_YR,Math.max(ERA_RANGE[k][0],1)], ["<",SM_YR,ERA_RANGE[k][1]]]), false]]);
  }
  if(!tags.length && S && S.named){
    S.named.items.forEach(r => { const el = document.createElement("button"); el.type = "button"; el.className = "sm-yr";
      const e = eraOf(r.year); el.dataset.era = e; el.style.setProperty("--e", SM_ERA[e]); el.style.setProperty("--t", COL[r.term]);
      el.innerHTML = `<b>${r.year}</b>${esc(short(r.name))}`; el.title = `${r.name}（${r.year} 年登記設立）`;
      el.onclick = ev => { ev.stopPropagation(); select("sanmiao_evidence", r.eid); };
      tags.push(new maplibregl.Marker({element:el, anchor:"left", offset:[9,0]}).setLngLat([r.lon, r.lat]).addTo(map)); });
  }
  const zok = map.getZoom() >= 14.5;
  tags.forEach(m => { const el = m.getElement(); el.style.display = ev && yrOn && lblOn && zok && sel.includes(el.dataset.era) ? "" : "none"; });
  document.querySelectorAll("#smBiz input").forEach(i => i.checked = i.value === "anchor" ? layerOn("sanmiao_anchor") : i.value === "evidence" ? ev : i.value === "yr" ? yrOn : lblOn);
  const fe = $q("#smEra"); if(fe) fe.disabled = !(ev && yrOn);
  if(typeof LEGEND !== "undefined") LEGEND.refresh();
}

function namedHtml(){
  if(!S.named) return "";
  const N = S.named.items, ord = ["傳統市場","全聯","麥當勞"];
  const A = [...S.anchors].sort((a, b) => ord.indexOf(a.atype) - ord.indexOf(b.atype));
  const cnt = (t, k) => N.filter(r => r.term === t && eraOf(r.year) === k).length;
  return `
  <h3 class="sm-h">冠名店家的設立年代（${N.length} 家有稅籍設立日期）</h3>
  <table class="iso-tbl sm-tbl sm-era-tbl"><thead><tr><th></th>${Object.keys(ERA_RANGE).map(k => `<th><i style="background:${SM_ERA[k]}"></i>${k.replace(" ", "<br>")}</th>`).join("")}</tr></thead><tbody>
  ${TERMS.map(t => `<tr><td><i style="background:${COL[t]}"></i>${t}</td>${Object.keys(ERA_RANGE).map(k => `<td>${cnt(t, k) || "—"}</td>`).join("")}</tr>`).join("")}
  </tbody></table>
  ${TERMS.map(t => `<details class="sm-ev" open><summary><i style="background:${COL[t]}"></i>${t}：依設立年份排列</summary><ol class="sm-tl">
    ${N.filter(r => r.term === t).map(r => `<li><button type="button" data-k="${r.eid}"><i class="pt" style="background:${SM_ERA[eraOf(r.year)]}"></i><b>${r.year}</b>${esc(r.name)}</button><span>${esc(r.etype)}</span></li>`).join("")}</ol></details>`).join("")}
  <p class="iso-note">${esc(S.named.caveat)}市場、地標、站牌沒有稅籍設立日期，地圖上維持原本的圓點。</p>
  <h3 class="sm-h">生活錨點：傳統市場、全聯、麥當勞</h3>
  <table class="iso-tbl sm-tbl"><thead><tr><th>錨點</th><th>所在分區</th><th>最近的冠名店家</th><th>300 m 內<br>冠名店家</th></tr></thead><tbody>
  ${A.map(a => `<tr><td><button type="button" class="sm-go" data-a="${a.aid}"><i style="background:${SM_ANC[a.atype]}"></i>${esc(a.name)}</button></td><td>${esc(a.sm_zone)}</td><td>${esc(a.near_named)}<br><span class="sm-sub">${fmt(a.near_named_m)} m</span></td><td>${fmt(a.named_300m)}</td></tr>`).join("")}
  </tbody></table>`;
}
function bar(v){
  const seg = ["北苗","中苗","南苗","交界","未涵蓋"].filter(k => v[k] > 0).map(k => `<i style="width:${v[k]}%;background:${COL[k]}" title="${k} ${v[k]}%"></i>`).join("");
  return `<span class="sm-bar" role="img" aria-label="${["北苗","中苗","南苗","交界","未涵蓋"].map(k => `${k} ${v[k]}%`).join("，")}">${seg}</span>`;
}
function render(){
  const T = S.terms, sens = S.sensitivity, R = rows();
  const used = R.filter(r => r.used === "是"), skip = R.filter(r => r.used !== "是");
  const life = t => { const z = (tbls.sanmiao_zone||[]).filter(r => r.term === t && (r.zk === "core" || r.zk === "lean"));
    return {a: z.reduce((s, r) => s + +r.area_km2, 0), p: z.reduce((s, r) => s + +r.pop, 0)}; };
  const range = t => { const v = ["250","350","500"].map(h => sens[h][t].core_km2); return `${km(Math.min(...v))}–${km(Math.max(...v))}`; };
  const vil = S.villages.filter(v => v.北苗 + v.中苗 + v.南苗 + v.交界 >= 10);
  $q("#smOut").innerHTML = `
  <table class="iso-tbl sm-tbl"><thead><tr><th>名稱</th><th>證據</th><th>生活感範圍<br>km²／人口</th><th>80% 主要範圍<br>km²／人口</th></tr></thead><tbody>
  ${TERMS.map(t => { const L = life(t); return `<tr><td><i style="background:${COL[t]}"></i>${t}</td><td>${T[t].n}</td><td>${km(L.a)}<br><span class="sm-sub">${fmt(L.p)} 人</span></td><td>${km(T[t].hdr80_km2)}<br><span class="sm-sub">${fmt(T[t].hdr80_pop)} 人</span></td></tr>`; }).join("")}
  <tr><td><i style="background:${COL.交界}"></i>交界帶</td><td>—</td><td>${km(T.交界.core_km2)}<br><span class="sm-sub">${fmt(T.交界.core_pop)} 人</span></td><td>—</td></tr>
  </tbody></table>
  <p class="iso-note">生活感範圍＝歸屬機率 P≥0.5（核心＋傾向）。帶寬改為 250／500 m 時，核心面積：北苗 ${range("北苗")}、中苗 ${range("中苗")}、南苗 ${range("南苗")} km²。中苗的核心在帶寬放大時消失，代表它是夾在南北之間的窄帶。</p>

  ${namedHtml()}
  <h3 class="sm-h">讀圖重點</h3>
  <ul class="sm-find">
    <li><b style="color:${COL.南苗}">南苗</b>證據最多（${T.南苗.n} 筆），連鎖分店也習慣以「南苗」命名，集中在中正路 850–1300 號、光復路與米市街，核心是南苗市場與城隍廟一帶的舊苗栗街。</li>
    <li><b style="color:${COL.北苗}">北苗</b>以北苗市場、中華路、為公路為核心，向北延伸到福星、清華，涵蓋人口最多，是車站與北側市街的生活圈。嘉盛一帶只有零星北苗冠名，歸屬偏弱。</li>
    <li><b style="color:${COL.中苗}">中苗</b>集中在中正路 390–530 號與中山路之間（中苗郵局、中苗市場、中苗黃昏市場），範圍窄，與北苗、南苗之間各有交界帶。</li>
    <li>名稱的分布大致沿中正路由北而南排成北苗、中苗、南苗，與行政里界不完全一致：建功、玉清、青苗、福麗等里被兩區分割。</li>
  </ul>

  <h3 class="sm-h">各里的三苗組成（人口比例）</h3>
  <div class="sm-legend">${["北苗","中苗","南苗","交界","未涵蓋"].map(k => `<span><i style="background:${COL[k]}"></i>${k}</span>`).join("")}</div>
  <table class="sm-vil"><tbody>${vil.map(v => `<tr><th>${v.village}</th><td>${bar(v)}</td></tr>`).join("")}</tbody></table>
  <p class="iso-note">只列三苗合計涵蓋 10% 以上人口的里。文山、文聖、新川、新英、南勢等里幾乎沒有三苗冠名，屬於另一套地方認同（例如西山、社寮岡、嘉盛等舊地名），值得另外研究。</p>

  <h3 class="sm-h">證據清單（${used.length} 筆納入）</h3>
  <div class="sm-legend">${Object.entries(ETYPE).map(([k, c]) => `<span><i class="pt" style="background:${c}"></i>${k}</span>`).join("")}</div>
  ${TERMS.map(t => `<details class="sm-ev" ${t === "中苗" ? "open" : ""}><summary><i style="background:${COL[t]}"></i>${t}（${used.filter(r => r.term === t).length}）</summary><ul>
    ${used.filter(r => r.term === t).map(r => `<li><button type="button" data-k="${r.key}"><i class="pt" style="background:${ETYPE[r.etype]||"#999"}"></i>${esc(r.name)}</button><span>${esc(r.etype)}${r.est_year ? `・${r.est_year} 設立` : ""}${r.qc ? `<em class="sm-qc" title="${esc(r.qc)}">待查</em>` : ""}</span></li>`).join("")}</ul></details>`).join("")}
  <details class="sm-ev"><summary><i style="background:#fff;border:1px solid #8A90A0"></i>未納入（${skip.length}）</summary><ul>
    ${skip.map(r => `<li><button type="button" data-k="${r.key}">${esc(r.name)}</button><span>${esc(r.note || "")}</span></li>`).join("")}</ul></details>

  <p class="iso-note">資料：財政部全國營業（稅籍）登記資料（2026-12-01 下載，營業中店家）、OpenStreetMap（2026-11-29）站牌與機構名稱、公有市場清單；地址以苗栗縣門牌座標定位，並逐筆自檢（地址里別與落點里別、與 OSM 同名地物距離），有疑義者標「待查」。方法依 Zelinsky（1980）商業名稱法與 Jones 等（2008）密度面模型。稅籍資料只含營業中店家，已歇業的老店不在其中，結果偏向「現存的生活感」。點選證據可在右側查看與標記。</p>`;
  $q("#smOut").querySelectorAll("button[data-a]").forEach(b => b.onclick = () => { show("sanmiao_anchor", true); select("sanmiao_anchor", b.dataset.a); });
  $q("#smOut").querySelectorAll("button[data-k]").forEach(b => b.onclick = () => { show("sanmiao_evidence", true); select("sanmiao_evidence", b.dataset.k); });
}
async function open(){
  if(!S) S = await fetch("data/sanmiao_summary.json?v=46").then(r => r.json());
  focus(true); show("sanmiao_zone", true); show("sanmiao_evidence", true); show("sanmiao_anchor", true); render(); syncNamed();
  const pad = {top:40, bottom:40, right:40, left: (innerWidth > 760 ? 400 : 40)};
  map.fitBounds([[120.806, 24.538], [120.836, 24.584]], {padding:pad, duration: REDUCED ? 0 : 600});
}
function boot(){
  const btn = $q("#smBtn"), panel = $q("#smPanel");
  btn.onclick = () => { const willOpen = panel.hidden; if(!willOpen) return close(); panel.hidden = false; btn.setAttribute("aria-expanded", "true");
    if(willOpen){ const ip = $q("#isoPanel"); if(ip && !ip.hidden){ ip.hidden = true; $q("#isoBtn").setAttribute("aria-expanded","false"); } open(); } };
  const close = () => { panel.hidden = true; btn.setAttribute("aria-expanded", "false"); focus(false); };
  $q("#smClose").onclick = close;
  $q("#isoBtn").addEventListener("click", () => { if(!$q("#isoPanel").hidden && !panel.hidden) close(); });
  $q("#smLv").onchange = setZoneFilter;
  $q("#smBiz").onchange = e => { const v = e.target.value, c = e.target.checked;
    if(v === "yr") yrOn = c; else if(v === "lbl") lblOn = c; else show(v === "anchor" ? "sanmiao_anchor" : "sanmiao_evidence", c);
    syncNamed(); };
  $q("#smEra").onchange = syncNamed;
  map.on("zoomend", syncNamed);
  $q("#layers").addEventListener("change", () => setTimeout(syncMarkers, 0));
  fetch("data/sanmiao_summary.json?v=46").then(r => r.json()).then(j => { S = j; syncMarkers(); });
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

/* 三苗分區圖例（web/legend.js） */
(() => {
  const C = {北苗:"#2F6DB5", 中苗:"#C98A00", 南苗:"#B23A48"};
  const ET = {店家自稱:"#E8590C", 連鎖分店命名:"#F2A541", 地標與機構:"#5C6BC0", 地名站牌:"#1E2F5B", 市場:"#00897B"};
  const lv = v => { const i = document.querySelector(`#smLv input[value="${v}"]`); return !i || i.checked; };
  LEGEND.add("sanmiao", {title:"三苗生活感分區", order:10,
    when: () => LEGEND.vis("sanmiao_zone-f") || LEGEND.vis("sanmiao_evidence") || LEGEND.vis("sanmiao_zone-hdr") || LEGEND.vis("sanmiao_anchor"),
    html: () => {
      let h = "";
      if(LEGEND.vis("sanmiao_zone-f") || LEGEND.vis("sanmiao_zone-hdr")){
        h += `<div class="lg-sub">歸屬機率（顏色越深，越以該名稱為主）</div><table class="lg-tbl"><tr><th></th>${lv("core")?"<th>核心<br>P≥0.7</th>":""}${lv("lean")?"<th>傾向<br>0.5–0.7</th>":""}${lv("hdr80")?"<th>80%<br>主要範圍</th>":""}</tr>`;
        for(const [t, c] of Object.entries(C)) h += `<tr><td>${t}</td>${lv("core")?`<td><i class="lg-fill" style="background:${c}5C;border:1px solid ${c}B3"></i></td>`:""}${lv("lean")?`<td><i class="lg-fill" style="background:${c}2B"></i></td>`:""}${lv("hdr80")?`<td><i class="lg-ln" style="border-top:2.5px dashed ${c}"></i></td>`:""}</tr>`;
        h += `</table>`;
        if(lv("mix")) h += LEGEND.sw("#7A7F8C3D", "交界帶（三者皆未過半）", "fill", "border:1px solid #7A7F8CB3");
        h += `<div class="lg-note">地圖上的大字是各區證據的重心</div>`;
      }
      if(LEGEND.vis("sanmiao_evidence")){
        const detail = typeof groupDetail !== "undefined" && groupDetail.sanmiao;
        h += `<div class="lg-sub">冠名店家與地標${detail ? "（依命名類型）" : "（依名稱）"}</div>`;
        h += Object.entries(detail ? ET : C).map(([k, c]) => LEGEND.sw(c, k, "pt")).join("");
        h += LEGEND.sw("#8A90A0", "未納入分析（重複、語意不符）", "ring");
      }
      if(LEGEND.vis("sanmiao_anchor")){
        h += `<div class="lg-sub">生活錨點</div>` + Object.entries(SM_ANC).map(([k, c]) => LEGEND.sw(c, k, "pt")).join("");
      }
      if(LEGEND.vis("sanmiao_evidence-yr")){
        const on = new Set([...document.querySelectorAll("#smEra input:checked")].map(i => i.value));
        h += `<div class="lg-sub">店家圓點的填色＝設立年代（稅籍登記）</div>` + Object.entries(SM_ERA).filter(([k]) => on.has(k)).map(([k, c]) => LEGEND.sw(c, k, "pt")).join("");
        h += `<div class="lg-sub">店家圓點的外框＝店名用的稱呼</div>` + Object.entries(C).map(([k, c]) => LEGEND.sw(c, `店名含「${k}」`, "ring", "border-width:3px;width:11px;height:11px")).join("");
        h += `<div class="lg-note">例：黃色實心配紅框＝2020 年後設立、店名含「南苗」。放大到街廓尺度會出現「年份＋店名」標籤，標籤左側色條是年代、年份字色是稱呼。</div>`;
      }
      return h;
    }});
})();
