/* 等時圈計算器：多起點最短路徑（實際路網）＋ d3-contour 等值面＋村里人口估算
   路網：web/data/iso_graph.json（scripts/15_isochrone_data.py 產出，OSM 道路）
   速度為固定假設值，未計紅綠燈、轉向與壅塞。 */
(() => {
const KMH = (o, d) => new Proxy(o, {get: (t, k) => (k in t ? t[k] : d)});
const MODES = {
  walk:    {label:"走路",   times:[5,10,15], oneway:false, speed:KMH({steps:2.5}, 4.5),
            allow:c => !["trunk","trunk_link"].includes(c)},
  bike:    {label:"腳踏車", times:[5,10,15], oneway:true, onewayExempt:["cycleway","footway","path","pedestrian"],
            speed:KMH({footway:6, pedestrian:6, path:10, track:10, cycleway:15, living_street:12}, 14),
            allow:c => !["trunk","trunk_link","steps"].includes(c)},
  scooter: {label:"機車",   times:[3,5,10], oneway:true, cap:true,
            speed:KMH({primary:40, primary_link:30, secondary:38, secondary_link:28, tertiary:32, tertiary_link:25, unclassified:28, residential:22, living_street:12, service:12, track:12}, 0),
            allow:c => ["primary","primary_link","secondary","secondary_link","tertiary","tertiary_link","unclassified","residential","living_street","service","track"].includes(c)},
  car:     {label:"汽車",   times:[3,5,10], oneway:true, cap:true,
            speed:KMH({trunk:70, trunk_link:40, primary:45, primary_link:30, secondary:40, secondary_link:28, tertiary:35, tertiary_link:25, unclassified:30, residential:22, living_street:10, service:12, track:10}, 0),
            allow:c => ["trunk","trunk_link","primary","primary_link","secondary","secondary_link","tertiary","tertiary_link","unclassified","residential","living_street","service","track"].includes(c)}
};
const KINDS = [
  ["公園綠地", ["綠地型公園","公園","廣場"]], ["運動", ["運動設施"]],
  ["學校", ["幼兒園","國小","國中","高中職","大專院校","其他學校"]],
  ["信仰祭祀", ["土地公廟","地方公廟與大廟"]],
  ["自煮採買", ["傳統市場","黃昏市場","連鎖超市（全聯）","量販與社區超市"]],
  ["外食與便利", ["國際連鎖速食","本土連鎖速食與早餐","餐廳","便利商店"]],
  ["生活服務", ["醫療","社區福利","文化藝文","行政治安"]], ["交通", ["公車站"]]
];
const BAND_COL = ["#5B2A86","#9C4F96","#D79BC6"];
const WALK_MPS = 4.5/3.6, LAST_LEG_M = 100, CELL_M = 20;
let G = null, SRC = [], VIL = null, adj = {}, picked = [], mode = "walk", grid = null;

async function loadData(){
  if(G) return;
  [G, SRC, VIL] = await Promise.all(["iso_graph.json","iso_sources.json","villages.geojson"].map(f => fetch("data/"+f).then(r => r.json())));
  const lons = G.nodes.filter((_, i) => i % 2 === 0), lats = G.nodes.filter((_, i) => i % 2 === 1);
  const lon0 = Math.min(...lons) - .002, lon1 = Math.max(...lons) + .002, lat0 = Math.min(...lats) - .002, lat1 = Math.max(...lats) + .002;
  const mLon = 111320 * Math.cos((lat0 + lat1) / 2 * Math.PI / 180), mLat = 110574;
  const dlon = CELL_M / mLon, dlat = CELL_M / mLat;
  const W = Math.ceil((lon1 - lon0) / dlon), H = Math.ceil((lat1 - lat0) / dlat);
  grid = {lon0, lat1, dlon, dlat, W, H, mLon, mLat};
  // 村里柵格（每格所屬村里），用於人口估算
  const cv = new OffscreenCanvas(W, H), cx = cv.getContext("2d");
  VIL.features.forEach((f, i) => {
    cx.fillStyle = `rgb(${i+1},0,0)`; cx.beginPath();
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    polys.forEach(p => p.forEach(ring => ring.forEach(([lo, la], k) => { const x = (lo - lon0) / dlon, y = (lat1 - la) / dlat; k ? cx.lineTo(x, y) : cx.moveTo(x, y); })));
    cx.fill("evenodd");
  });
  const px = cx.getImageData(0, 0, W, H).data; grid.vil = new Int16Array(W * H); const cnt = new Float64Array(VIL.features.length);
  for(let i = 0; i < W * H; i++){ const v = px[i*4] - 1; grid.vil[i] = v; if(v >= 0) cnt[v]++; }
  grid.dens = VIL.features.map((f, i) => cnt[i] ? (+f.properties.pop || 0) / cnt[i] : 0);
  grid.popTotal = VIL.features.reduce((s, f) => s + (+f.properties.pop || 0), 0);
}
function buildAdj(m){
  if(adj[m]) return adj[m];
  const M = MODES[m], n = G.nodes.length / 2, head = new Int32Array(n).fill(-1), nxt = [], to = [], w = [];
  const push = (a, b, sec) => { to.push(b); w.push(sec); nxt.push(head[a]); head[a] = to.length - 1; };
  for(let e = 0; e < G.u.length; e++){
    const c = G.cls[G.c[e]]; if(!M.allow(c)) continue;
    let kmh = M.speed[c]; if(!kmh) continue;
    if(M.cap && G.ms[e] > 0) kmh = Math.min(kmh, G.ms[e] * .85);
    const sec = (G.len_dm[e] / 10) / (kmh / 3.6);
    const ow = M.oneway && !(M.onewayExempt || []).includes(c) ? G.ow[e] : 0;
    if(ow >= 0) push(G.u[e], G.v[e], sec);
    if(ow <= 0) push(G.v[e], G.u[e], sec);
  }
  return adj[m] = {head, nxt:Int32Array.from(nxt), to:Int32Array.from(to), w:Float64Array.from(w)};
}
function dijkstra(m, sources, maxSec){
  const A = buildAdj(m), n = G.nodes.length / 2, dist = new Float64Array(n).fill(Infinity);   // 須用倍精度，單精度會使比較誤判而提前停止
  const hk = [], hv = [];                                    // 二元堆積
  const up = i => { while(i){ const p = (i - 1) >> 1; if(hk[p] <= hk[i]) break; [hk[p], hk[i]] = [hk[i], hk[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; i = p; } };
  const down = i => { for(;;){ const l = 2*i+1, r = l+1; let s = i; if(l < hk.length && hk[l] < hk[s]) s = l; if(r < hk.length && hk[r] < hk[s]) s = r; if(s === i) break; [hk[s], hk[i]] = [hk[i], hk[s]]; [hv[s], hv[i]] = [hv[i], hv[s]]; i = s; } };
  sources.forEach(s => { if(dist[s] > 0){ dist[s] = 0; hk.push(0); hv.push(s); up(hk.length - 1); } });
  while(hk.length){
    const d = hk[0], u = hv[0]; const lk = hk.pop(), lv = hv.pop(); if(hk.length){ hk[0] = lk; hv[0] = lv; down(0); }
    if(d > dist[u] || d > maxSec) continue;
    for(let e = A.head[u]; e !== -1; e = A.nxt[e]){ const v = A.to[e], nd = d + A.w[e]; if(nd < dist[v] && nd <= maxSec){ dist[v] = nd; hk.push(nd); hv.push(v); up(hk.length - 1); } }
  }
  return dist;
}
function surface(dist, maxSec){
  const {lon0, lat1, dlon, dlat, W, H} = grid, t = new Float32Array(W * H).fill(Infinity), R = Math.ceil(LAST_LEG_M / CELL_M);
  for(let i = 0; i < dist.length; i++){
    const d = dist[i]; if(!(d <= maxSec)) continue;
    const cx = (G.nodes[2*i] - lon0) / dlon, cy = (lat1 - G.nodes[2*i+1]) / dlat, ix = Math.floor(cx), iy = Math.floor(cy);
    for(let y = Math.max(0, iy - R); y <= Math.min(H - 1, iy + R); y++) for(let x = Math.max(0, ix - R); x <= Math.min(W - 1, ix + R); x++){
      const m = Math.hypot(x + .5 - cx, y + .5 - cy) * CELL_M; if(m > LAST_LEG_M) continue;
      const v = d + m / WALK_MPS, k = y * W + x; if(v < t[k]) t[k] = v;
    }
  }
  return t;
}
function contours(t, timesMin){
  const {lon0, lat1, dlon, dlat, W, H} = grid;
  const vals = Array.from(t, v => isFinite(v) ? -v / 60 : -9999);
  const gen = d3.contours().size([W, H]).thresholds(timesMin.map(x => -x).sort((a, b) => a - b));
  return gen(vals).map(c => ({type:"Feature", properties:{min:-c.value},
    geometry:{type:"MultiPolygon", coordinates:c.coordinates.map(p => p.map(r => r.map(([x, y]) => [lon0 + x * dlon, lat1 - y * dlat])))}}));
}
function stats(t, timesMin){
  const {W, H, vil, dens, popTotal, dlon} = grid; const cellKm2 = CELL_M * CELL_M / 1e6;
  return timesMin.map(m => { let n = 0, pop = 0; const lim = m * 60;
    for(let i = 0; i < W * H; i++) if(t[i] <= lim){ n++; const v = vil[i]; if(v >= 0) pop += dens[v]; }
    return {min:m, km2:n * cellKm2, pop:Math.round(pop), pct:popTotal ? pop / popTotal * 100 : 0}; });
}
/* ---------- 介面 ---------- */
const $q = s => document.querySelector(s);
function srcNodes(){
  const set = new Set(); const feats = [];
  picked.forEach(p => SRC.filter(s => p.match(s)).forEach(s => { (s.a[mode] || []).forEach(n => set.add(n)); feats.push(s); }));
  return {nodes:[...set], feats};
}
function renderChips(){
  $q("#isoChips").innerHTML = picked.length ? picked.map((p, i) => `<span class="iso-chip">${p.label}<b>${SRC.filter(s => p.match(s)).length}</b><button type="button" data-rm="${i}" aria-label="移除${p.label}">×</button></span>`).join("")
    : `<span class="iso-empty">尚未加入設施。選類型後按「加入」，或在地圖上點選一處設施再按「加入選取」。</span>`;
}
function setMode(m){
  mode = m; document.querySelectorAll("#isoModes button").forEach(b => b.classList.toggle("on", b.dataset.m === m));
  MODES[m].times.forEach((v, i) => $q(`#isoT${i}`).value = v);
}
function ensureLayers(){
  if(map.getSource("iso")) return;
  map.addSource("iso", {type:"geojson", data:{type:"FeatureCollection", features:[]}});
  map.addSource("iso-src", {type:"geojson", data:{type:"FeatureCollection", features:[]}});
  const before = map.getLayer("boundary") ? "boundary" : undefined;
  map.addLayer({id:"iso-fill", type:"fill", source:"iso", paint:{"fill-color":["get","col"], "fill-opacity":["get","op"]}}, before);
  map.addLayer({id:"iso-line", type:"line", source:"iso", paint:{"line-color":["get","col"], "line-width":1.4, "line-opacity":.9}}, before);
  map.addLayer({id:"iso-src", type:"circle", source:"iso-src", paint:{"circle-radius":5, "circle-color":"#FFD21F", "circle-stroke-color":"#1E2F5B", "circle-stroke-width":2}});
}
async function run(){
  const btn = $q("#isoRun"); btn.disabled = true; btn.textContent = "計算中…";
  try{
    await loadData(); ensureLayers();
    const times = [0,1,2].map(i => +$q(`#isoT${i}`).value).filter(v => v > 0).sort((a, b) => a - b);
    const {nodes, feats} = srcNodes();
    if(!nodes.length){ $q("#isoOut").innerHTML = `<p class="iso-warn">這些設施在「${MODES[mode].label}」可通行的路網上找不到接入點。</p>`; return; }
    const t0 = performance.now();
    const dist = dijkstra(mode, nodes, times[times.length - 1] * 60);
    const t = surface(dist, times[times.length - 1] * 60);
    const fs = contours(t, times).sort((a, b) => b.properties.min - a.properties.min);
    fs.forEach(f => { const i = times.indexOf(f.properties.min); f.properties.col = BAND_COL[i]; f.properties.op = [.34, .24, .2][i]; });
    map.getSource("iso").setData({type:"FeatureCollection", features:fs});
    map.getSource("iso-src").setData({type:"FeatureCollection", features:feats.map(s => ({type:"Feature", properties:{name:s.name}, geometry:{type:"Point", coordinates:[s.lon, s.lat]}}))});
    const st = stats(t, times), ms = Math.round(performance.now() - t0);
    $q("#isoOut").innerHTML = `<table class="iso-tbl"><thead><tr><th>時間</th><th>面積</th><th>涵蓋人口（估）</th><th>占全市</th></tr></thead><tbody>${
      st.map((s, i) => `<tr><td><i style="background:${BAND_COL[i]}"></i>${s.min} 分鐘</td><td>${s.km2.toFixed(2)} km²</td><td>${s.pop.toLocaleString()} 人</td><td>${s.pct.toFixed(1)}%</td></tr>`).join("")}</tbody></table>
      <p class="iso-note">${MODES[mode].label}・${feats.length} 處設施・${nodes.length} 個路網接入點・運算 ${ms} ms。人口依村里面積比例估算（115 年 10 月）；速度為固定假設，未計紅綠燈與壅塞。</p>`;
    const b = fs.length ? fs[0].geometry.coordinates.flat(3) : []; if(b.length){ let x0=180,y0=90,x1=-180,y1=-90; for(let i = 0; i < b.length; i += 2){ x0=Math.min(x0,b[i]); x1=Math.max(x1,b[i]); y0=Math.min(y0,b[i+1]); y1=Math.max(y1,b[i+1]); } map.fitBounds([[x0,y0],[x1,y1]], {padding:60, duration:REDUCED?0:500}); }
  } finally { btn.disabled = false; btn.textContent = "計算等時圈"; }
}
function clearIso(){ ["iso","iso-src"].forEach(s => map.getSource(s) && map.getSource(s).setData({type:"FeatureCollection", features:[]})); $q("#isoOut").innerHTML = ""; }
function init(){
  const sel = $q("#isoKind");
  sel.innerHTML = KINDS.map(([g, ks]) => `<optgroup label="${g}">${ks.map(k => `<option>${k}</option>`).join("")}</optgroup>`).join("");
  $q("#isoAdd").onclick = async () => { await loadData(); const k = sel.value; if(!picked.some(p => p.id === "k:"+k)) picked.push({id:"k:"+k, label:k, match:s => s.kind === k}); renderChips(); };
  $q("#isoAddSel").onclick = async () => { await loadData(); const s = state.sel; if(!s){ $q("#isoOut").innerHTML = `<p class="iso-warn">請先在地圖或表格選取一處設施。</p>`; return; }
    const hit = SRC.find(x => x.layer === s.layer && x.key === String(s.key));
    if(!hit){ $q("#isoOut").innerHTML = `<p class="iso-warn">目前選取的物件不在可計算的設施清單（公園、運動設施、學校、宮廟、市場、超市、速食、便利商店、醫療、社福、文化、行政、公車站）。</p>`; return; }
    if(!picked.some(p => p.id === "s:"+hit.layer+hit.key)) picked.push({id:"s:"+hit.layer+hit.key, label:hit.name || hit.kind, match:x => x === hit}); renderChips(); };
  $q("#isoChips").onclick = e => { const i = e.target.dataset.rm; if(i != null){ picked.splice(+i, 1); renderChips(); } };
  $q("#isoModes").onclick = e => { const m = e.target.closest("button")?.dataset.m; if(m) setMode(m); };
  $q("#isoRun").onclick = () => { if(!picked.length){ $q("#isoOut").innerHTML = `<p class="iso-warn">請先加入至少一種設施。</p>`; return; } run(); };
  $q("#isoClear").onclick = () => { picked = []; renderChips(); clearIso(); };
  $q("#isoBtn").onclick = () => { const p = $q("#isoPanel"); const open = p.hidden; p.hidden = !open; $q("#isoBtn").setAttribute("aria-expanded", String(open)); if(open) loadData(); };
  $q("#isoClose").onclick = () => { $q("#isoPanel").hidden = true; $q("#isoBtn").setAttribute("aria-expanded", "false"); };
  setMode("walk"); renderChips();
}
window.ISO = {run, MODES, dijkstra:(m, s, x) => dijkstra(m, s, x), loadData, get G(){ return G; }, get grid(){ return grid; }, get SRC(){ return SRC; }, picked:() => picked, setMode};
init();
})();
