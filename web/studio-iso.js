/* 路網分析引擎（studio 的效果共用）
   多起點最短路徑（OSM 路網 web/data/iso_graph.json）→ 20 m 網格到達時間 → 等值面、服務範圍、網格、區域統計、路段流量。
   人口：門牌推估人口點 web/data/pop_points.json（scripts/34，最小統計區人口按門牌平均分配）。
   速度為固定假設值，未計紅綠燈、轉向與壅塞。
   建立：2026-12-09 18:55；第二版（門牌人口、最近距離、服務負荷、區域彙整、路網流量）：2026-12-09 22:00（Asia/Taipei，UTC+8） */
"use strict";
window.STUDIO_ISO = (() => {
  const KMH = (o, d) => new Proxy(o, {get: (t, k) => (k in t ? t[k] : d)});
  const MODES = {
    walk:    {label:"步行", times:[5,10,15], oneway:false, speed:KMH({steps:2.5}, 4.5), note:"每小時 4.5 公里",
              allow:c => !["trunk","trunk_link"].includes(c)},
    bike:    {label:"腳踏車", times:[5,10,15], oneway:true, onewayExempt:["cycleway","footway","path","pedestrian"], note:"一般道路每小時 14 公里",
              speed:KMH({footway:6, pedestrian:6, path:10, track:10, cycleway:15, living_street:12}, 14),
              allow:c => !["trunk","trunk_link","steps"].includes(c)},
    scooter: {label:"機車", times:[3,5,10], oneway:true, cap:true, note:"依道路等級每小時 12 至 40 公里，不超過速限的八成五",
              speed:KMH({primary:40, primary_link:30, secondary:38, secondary_link:28, tertiary:32, tertiary_link:25, unclassified:28, residential:22, living_street:12, service:12, track:12}, 0),
              allow:c => ["primary","primary_link","secondary","secondary_link","tertiary","tertiary_link","unclassified","residential","living_street","service","track"].includes(c)},
    car:     {label:"汽車", times:[3,5,10], oneway:true, cap:true, note:"依道路等級每小時 10 至 70 公里，不超過速限的八成五",
              speed:KMH({trunk:70, trunk_link:40, primary:45, primary_link:30, secondary:40, secondary_link:28, tertiary:35, tertiary_link:25, unclassified:30, residential:22, living_street:10, service:12, track:10}, 0),
              allow:c => ["trunk","trunk_link","primary","primary_link","secondary","secondary_link","tertiary","tertiary_link","unclassified","residential","living_street","service","track"].includes(c)}
  };
  const WALK_MPS = 4.5 / 3.6, LAST_LEG_M = 100, CELL_M = 20, SNAP_M = 300, BUCKET_M = 200, POP_SNAP_M = 150;
  const POP_NOTE = "人口為門牌推估：最小統計區人口（113 年 12 月）按門牌平均分配";
  let G = null, VIL = null, POP = null, grid = null, loading = null;
  const adj = {};

  function load(){
    if(G) return Promise.resolve();
    if(loading) return loading;
    loading = Promise.all(["iso_graph.json", "villages.geojson", "pop_points.json"].map(f => fetch("data/" + f).then(r => { if(!r.ok) throw new Error(f + " 讀取失敗"); return r.json(); })))
      .then(([g, v, p]) => { G = g; VIL = v; POP = p; buildGrid(); });
    return loading;
  }
  function buildGrid(){
    let lon0 = Infinity, lon1 = -Infinity, lat0 = Infinity, lat1 = -Infinity;
    for(let i = 0; i < G.nodes.length; i += 2){ const x = G.nodes[i], y = G.nodes[i+1]; if(x < lon0) lon0 = x; if(x > lon1) lon1 = x; if(y < lat0) lat0 = y; if(y > lat1) lat1 = y; }
    lon0 -= .002; lon1 += .002; lat0 -= .002; lat1 += .002;
    const mLon = 111320 * Math.cos((lat0 + lat1) / 2 * Math.PI / 180), mLat = 110574;
    const dlon = CELL_M / mLon, dlat = CELL_M / mLat, W = Math.ceil((lon1 - lon0) / dlon), H = Math.ceil((lat1 - lat0) / dlat);
    grid = {lon0, lat1, dlon, dlat, W, H, mLon, mLat};
    // 村里網格：判斷格子在哪一里（區域彙整、網格只留市界內）
    const cv = new OffscreenCanvas(W, H), cx = cv.getContext("2d");
    VIL.features.forEach((f, i) => {
      cx.fillStyle = `rgb(${i+1},0,0)`; cx.beginPath();
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      polys.forEach(p => p.forEach(ring => ring.forEach(([lo, la], k) => { const x = (lo - lon0) / dlon, y = (lat1 - la) / dlat; k ? cx.lineTo(x, y) : cx.moveTo(x, y); })));
      cx.fill("evenodd");
    });
    const px = cx.getImageData(0, 0, W, H).data; grid.vil = new Int16Array(W * H);
    for(let i = 0; i < W * H; i++) grid.vil[i] = px[i*4] - 1;
    // 門牌人口點落在哪一格
    const n = POP.lon.length; grid.ptCell = new Int32Array(n);
    let tp = 0, tk = 0, to = 0;
    for(let i = 0; i < n; i++){
      const x = Math.floor((POP.lon[i] - lon0) / dlon), y = Math.floor((lat1 - POP.lat[i]) / dlat);
      grid.ptCell[i] = x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1;
      tp += POP.pop[i]; tk += POP.kid[i]; to += POP.old[i];
    }
    grid.popTotal = tp; grid.kidTotal = tk; grid.oldTotal = to;
  }
  // 門牌人口點接到最近的可通行節點（150 m 內，與第一代相同），到達時間＝節點時間＋直線距離步行
  const popNode = {};
  function popNodes(m){
    if(popNode[m]) return popNode[m];
    const A = buildAdj(m), n = POP.lon.length, node = new Int32Array(n), sec = new Float32Array(n), {mLon, mLat} = grid;
    for(let i = 0; i < n; i++){ const k = nearestNode(A, POP.lon[i], POP.lat[i], POP_SNAP_M); node[i] = k; sec[i] = k < 0 ? Infinity : Math.hypot((G.nodes[2*k] - POP.lon[i]) * mLon, (G.nodes[2*k+1] - POP.lat[i]) * mLat) / WALK_MPS; }
    return popNode[m] = {node, sec};
  }
  const ptTimes = (m, D) => { const {node, sec} = popNodes(m), t = new Float32Array(node.length), o = new Int32Array(node.length); for(let i = 0; i < node.length; i++){ const k = node[i]; t[i] = k < 0 ? Infinity : D.dist[k] + sec[i]; o[i] = k < 0 ? -1 : D.lab[k]; } return {t, o}; };
  const cellOf = (lo, la) => { const {lon0, lat1, dlon, dlat, W, H} = grid, x = Math.floor((lo - lon0) / dlon), y = Math.floor((lat1 - la) / dlat); return x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1; };
  function buildAdj(m){
    if(adj[m]) return adj[m];
    const M = MODES[m], n = G.nodes.length / 2, head = new Int32Array(n).fill(-1), nxt = [], to = [], from = [], w = [], orig = [];
    const usable = new Uint8Array(n);
    const push = (a, b, sec, e) => { to.push(b); from.push(a); w.push(sec); orig.push(e); nxt.push(head[a]); head[a] = to.length - 1; usable[a] = 1; usable[b] = 1; };
    for(let e = 0; e < G.u.length; e++){
      const c = G.cls[G.c[e]]; if(!M.allow(c)) continue;
      let kmh = M.speed[c]; if(!kmh) continue;
      if(M.cap && G.ms[e] > 0) kmh = Math.min(kmh, G.ms[e] * .85);
      const sec = (G.len_dm[e] / 10) / (kmh / 3.6);
      const ow = M.oneway && !(M.onewayExempt || []).includes(c) ? G.ow[e] : 0;
      if(ow >= 0) push(G.u[e], G.v[e], sec, e);
      if(ow <= 0) push(G.v[e], G.u[e], sec, e);
    }
    // 可通行節點的空間索引（200 m 桶）
    const bk = new Map(), {mLon, mLat} = grid;
    for(let i = 0; i < n; i++){ if(!usable[i]) continue; const k = Math.floor(G.nodes[2*i] * mLon / BUCKET_M) + "," + Math.floor(G.nodes[2*i+1] * mLat / BUCKET_M); (bk.get(k) || bk.set(k, []).get(k)).push(i); }
    return adj[m] = {head, nxt:Int32Array.from(nxt), to:Int32Array.from(to), from:Int32Array.from(from), w:Float64Array.from(w), orig:Int32Array.from(orig), usable, bk};
  }
  // 找最近的可通行節點（limit 公尺內）
  function nearestNode(A, lo, la, limit){
    const {mLon, mLat} = grid, bx = Math.floor(lo * mLon / BUCKET_M), by = Math.floor(la * mLat / BUCKET_M), r = Math.ceil(limit / BUCKET_M);
    let best = -1, bd = limit * limit;
    for(let y = by - r; y <= by + r; y++) for(let x = bx - r; x <= bx + r; x++){
      const arr = A.bk.get(x + "," + y); if(!arr) continue;
      for(const i of arr){ const dx = (G.nodes[2*i] - lo) * mLon, dy = (G.nodes[2*i+1] - la) * mLat, d = dx*dx + dy*dy; if(d < bd){ bd = d; best = i; } }
    }
    return best;
  }
  function snap(m, coords){
    const A = buildAdj(m); let missed = 0;
    const nodes = coords.map(([lo, la]) => { const k = nearestNode(A, lo, la, SNAP_M); if(k < 0) missed++; return k; });
    return {nodes, missed};
  }
  // 多起點最短路徑；lab 記錄每個節點最近的起點編號，pred 記錄路徑上一段
  function dijkstra(m, nodes, maxSec){
    const A = buildAdj(m), n = G.nodes.length / 2, dist = new Float64Array(n).fill(Infinity), lab = new Int32Array(n).fill(-1), pred = new Int32Array(n).fill(-1);
    const hk = [], hv = [];
    const up = i => { while(i){ const p = (i - 1) >> 1; if(hk[p] <= hk[i]) break; [hk[p], hk[i]] = [hk[i], hk[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; i = p; } };
    const down = i => { for(;;){ const l = 2*i+1, r = l+1; let s = i; if(l < hk.length && hk[l] < hk[s]) s = l; if(r < hk.length && hk[r] < hk[s]) s = r; if(s === i) break; [hk[s], hk[i]] = [hk[i], hk[s]]; [hv[s], hv[i]] = [hv[i], hv[s]]; i = s; } };
    nodes.forEach((s, k) => { if(s >= 0 && dist[s] > 0){ dist[s] = 0; lab[s] = k; hk.push(0); hv.push(s); up(hk.length - 1); } });
    while(hk.length){
      const d = hk[0], u = hv[0]; const lk = hk.pop(), lv = hv.pop(); if(hk.length){ hk[0] = lk; hv[0] = lv; down(0); }
      if(d > dist[u] || d > maxSec) continue;
      for(let e = A.head[u]; e !== -1; e = A.nxt[e]){ const v = A.to[e], nd = d + A.w[e]; if(nd < dist[v] && nd <= maxSec){ dist[v] = nd; lab[v] = lab[u]; pred[v] = e; hk.push(nd); hv.push(v); up(hk.length - 1); } }
    }
    return {dist, lab, pred};
  }
  // 從路網節點往外最後 100 m 用步行速度補到網格
  function surface({dist, lab}, maxSec){
    const {lon0, lat1, dlon, dlat, W, H} = grid, t = new Float32Array(W * H).fill(Infinity), own = new Int32Array(W * H).fill(-1), R = Math.ceil(LAST_LEG_M / CELL_M);
    for(let i = 0; i < dist.length; i++){
      const d = dist[i]; if(!(d <= maxSec)) continue;
      const cx = (G.nodes[2*i] - lon0) / dlon, cy = (lat1 - G.nodes[2*i+1]) / dlat, ix = Math.floor(cx), iy = Math.floor(cy);
      for(let y = Math.max(0, iy - R); y <= Math.min(H - 1, iy + R); y++) for(let x = Math.max(0, ix - R); x <= Math.min(W - 1, ix + R); x++){
        const mm = Math.hypot(x + .5 - cx, y + .5 - cy) * CELL_M; if(mm > LAST_LEG_M) continue;
        const v = d + mm / WALK_MPS, k = y * W + x; if(v < t[k]){ t[k] = v; own[k] = lab[i]; }
      }
    }
    return {t, own};
  }
  const toLL = ([x, y]) => [+(grid.lon0 + x * grid.dlon).toFixed(6), +(grid.lat1 - y * grid.dlat).toFixed(6)];
  function contours(t, times){
    const {W, H} = grid;
    const vals = Array.from(t, v => isFinite(v) ? -v / 60 : -9999);
    const gen = d3.contours().size([W, H]).thresholds(times.map(x => -x).sort((a, b) => a - b));
    return gen(vals).map(c => ({type:"Feature", properties:{min:-c.value, "時間（分鐘）":-c.value},
      geometry:{type:"MultiPolygon", coordinates:c.coordinates.map(p => p.map(r => r.map(toLL)))}}));
  }
  function maskPoly(mask){
    const {W, H} = grid, c = d3.contours().size([W, H]).thresholds([.5])(mask)[0];
    return c && c.coordinates.length ? {type:"MultiPolygon", coordinates:c.coordinates.map(p => p.map(r => r.map(toLL)))} : null;
  }
  const pct = (a, b) => b ? a / b * 100 : 0;
  function stats(t, times, PT){
    const {W, H, popTotal} = grid, cellKm2 = CELL_M * CELL_M / 1e6;
    return times.map(m => { let n = 0, pop = 0, kid = 0, old = 0; const lim = m * 60;
      for(let i = 0; i < W * H; i++) if(t[i] <= lim) n++;
      for(let i = 0; i < PT.t.length; i++) if(PT.t[i] <= lim){ pop += POP.pop[i]; kid += POP.kid[i]; old += POP.old[i]; }
      return {min:m, km2:n * cellKm2, pop:Math.round(pop), kid:Math.round(kid), old:Math.round(old), pct:pct(pop, popTotal)}; });
  }
  async function prep(mode, origins, maxMin, groups){
    await load();
    if(!origins.length) throw new Error("起點圖資裡沒有可用的位置。");
    const {nodes, missed} = snap(mode, origins);
    if(missed === origins.length) throw new Error(`這些起點在「${MODES[mode].label}」可通行的路網上找不到 300 公尺內的接入點。`);
    const maxSec = maxMin * 60, D = dijkstra(mode, nodes, maxSec);
    if(groups) for(let i = 0; i < D.lab.length; i++) if(D.lab[i] >= 0) D.lab[i] = groups[D.lab[i]];
    return {nodes, missed, maxSec, D, S:surface(D, maxSec), PT:ptTimes(mode, D)};
  }
  const base = (t0, origins, missed) => ({used:origins.length - missed, missed, ms:Math.round(performance.now() - t0), popTotal:Math.round(grid.popTotal), popNote:POP_NOTE});

  /* 等時圈 */
  async function run({mode, origins, times}){
    times = [...new Set(times.filter(v => v > 0))].sort((a, b) => a - b);
    if(!times.length) throw new Error("請至少填一個時間分段。");
    const t0 = performance.now(), {missed, S, PT} = await prep(mode, origins, times[times.length - 1]);
    const features = contours(S.t, times).filter(f => f.geometry.coordinates.length);
    return {features, stats:stats(S.t, times, PT), times, ...base(t0, origins, missed)};
  }
  /* 每個起點的服務範圍與人口（最近距離的範圍模式、服務負荷共用） */
  function catchments(S, PT, maxSec, names){
    const {W, H} = grid, k = names.length, pop = new Float64Array(k), kid = new Float64Array(k), old = new Float64Array(k), cells = new Int32Array(k);
    for(let i = 0; i < W * H; i++){ const o = S.own[i]; if(o >= 0 && S.t[i] <= maxSec && grid.vil[i] >= 0) cells[o]++; }
    let un = 0;
    for(let i = 0; i < PT.t.length; i++){ const o = PT.t[i] <= maxSec ? PT.o[i] : -1; if(o >= 0){ pop[o] += POP.pop[i]; kid[o] += POP.kid[i]; old[o] += POP.old[i]; } else un += POP.pop[i]; }
    const feats = [];
    for(let o = 0; o < k; o++){
      if(!cells[o]) continue;
      const mask = new Float32Array(W * H); for(let i = 0; i < W * H; i++) if(S.own[i] === o && S.t[i] <= maxSec && grid.vil[i] >= 0) mask[i] = 1;
      const g = maskPoly(mask); if(!g) continue;
      feats.push({type:"Feature", properties:{o, name:names[o], 服務人口:Math.round(pop[o]), "0–14 歲":Math.round(kid[o]), "65 歲以上":Math.round(old[o]), "範圍面積（km²）":+(cells[o] * CELL_M * CELL_M / 1e6).toFixed(3)}, geometry:g});
    }
    return {feats, un:Math.round(un), pop};
  }
  /* 最近距離：100 m 網格的分鐘數，或每處的服務範圍 */
  async function nearest({mode, origins, groups, names, maxMin, as}){
    const t0 = performance.now(), {missed, maxSec, S, PT} = await prep(mode, origins, maxMin, groups);
    if(as === "catchment"){
      const {feats, un} = catchments(S, PT, maxSec, names);
      return {features:feats, as, maxMin, unreached:un, ...base(t0, origins, missed)};
    }
    const {W, H, ptCell} = grid, B = 5, bw = Math.ceil(W / B), bh = Math.ceil(H / B), sum = new Float64Array(bw * bh), cnt = new Int32Array(bw * bh), inC = new Int32Array(bw * bh), bp = new Float64Array(bw * bh);
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const i = y * W + x, b = Math.floor(y / B) * bw + Math.floor(x / B); if(grid.vil[i] < 0) continue; inC[b]++; if(isFinite(S.t[i])){ sum[b] += S.t[i]; cnt[b]++; } }
    const bu = new Float64Array(bw * bh), lim = maxMin * 60;   // 2026-12-10：每格未涵蓋人口（以每一門牌點的步行時間判斷）
    for(let i = 0; i < ptCell.length; i++){ const c = ptCell[i]; if(c < 0) continue; const b = Math.floor(Math.floor(c / W) / B) * bw + Math.floor((c % W) / B); bp[b] += POP.pop[i]; if(!(PT.t[i] <= lim)) bu[b] += POP.pop[i]; }
    const feats = [], hist = [0, 0, 0, 0];
    for(let by = 0; by < bh; by++) for(let bx = 0; bx < bw; bx++){
      const b = by * bw + bx; if(inC[b] < B * B / 2) continue;
      const min = cnt[b] >= inC[b] / 2 ? +(sum[b] / cnt[b] / 60).toFixed(1) : maxMin + 1;
      const ring = [[bx * B, by * B], [(bx + 1) * B, by * B], [(bx + 1) * B, (by + 1) * B], [bx * B, (by + 1) * B], [bx * B, by * B]].map(toLL);
      feats.push({type:"Feature", properties:{"步行分鐘":min, "超過上限":min > maxMin ? "是" : "否", 人口:Math.round(bp[b]), 未涵蓋人口:Math.round(bu[b]), "涵蓋比例（%）":bp[b] > 0 ? Math.round((1 - bu[b] / bp[b]) * 1000) / 10 : null}, geometry:{type:"Polygon", coordinates:[ring]}});
    }
    for(let i = 0; i < PT.t.length; i++){ const m = PT.t[i] / 60; hist[m <= 5 ? 0 : m <= 10 ? 1 : m <= maxMin ? 2 : 3] += POP.pop[i]; }
    return {features:feats, as:"grid", maxMin, hist:hist.map(Math.round), ...base(t0, origins, missed)};
  }
  /* 服務負荷：每處服務範圍內的人口 */
  async function load_({mode, origins, groups, names, maxMin}){
    const t0 = performance.now(), {missed, maxSec, S, PT} = await prep(mode, origins, maxMin, groups);
    const {feats, un, pop} = catchments(S, PT, maxSec, names);
    const served = pop.reduce((a, b) => a + b, 0), active = feats.length;
    return {features:feats, maxMin, served:Math.round(served), unreached:un, avg:active ? Math.round(served / active) : 0, perOrigin:Array.from(pop, Math.round), ...base(t0, origins, missed)};
  }
  /* 區域彙整：各里的點數與 N 分鐘內人口比例 */
  async function zonal({mode, origins, points, maxMin}){
    const t0 = performance.now(), {missed, maxSec, PT} = await prep(mode, origins, maxMin);
    const k = VIL.features.length, pts = new Int32Array(k), vp = new Float64Array(k), cov = new Float64Array(k);
    (points || origins).forEach(([lo, la]) => { const c = cellOf(lo, la); if(c >= 0 && grid.vil[c] >= 0) pts[grid.vil[c]]++; });
    for(let i = 0; i < PT.t.length; i++){ const v = POP.v[i]; if(v < 0) continue; vp[v] += POP.pop[i]; if(PT.t[i] <= maxSec) cov[v] += POP.pop[i]; }
    const features = VIL.features.map((f, i) => ({type:"Feature", geometry:f.geometry, properties:{VILLNAME:f.properties.VILLNAME, 點數:pts[i], 人口:Math.round(vp[i], 0), [`${maxMin} 分鐘內人口`]:Math.round(cov[i]), "涵蓋比例（%）":+pct(cov[i], vp[i]).toFixed(1), "每萬人點數":vp[i] ? +(pts[i] / vp[i] * 1e4).toFixed(2) : 0}}));
    const all = cov.reduce((a, b) => a + b, 0);
    return {features, maxMin, covered:Math.round(all), pct:pct(all, grid.popTotal), ...base(t0, origins, missed)};
  }
  /* 每人分到多少面積（E2SFCA，Luo & Qi 2009）：2026-12-10 新增
     第一步：每一處分別算等時圈，圈內人口依分段權重加總為「加權需求」，可用面積 ÷ 加權需求＝每人分到的比率 R。
     第二步：每個門牌點把走得到的各處 R 依同一組權重加總，得到這個位置每人分到的面積。再彙整到約 100 公尺格。 */
  async function share({mode, origins, groups, names, supply, times, weights, std}){
    await load();
    const t0 = performance.now();
    times = [...new Set((times || [5, 10, 15]).filter(v => v > 0))].sort((a, b) => a - b);
    weights = times.map((_, j) => weights && isFinite(weights[j]) ? +weights[j] : [1, .68, .22][j] ?? .22);
    const lim = times.map(v => v * 60), maxSec = lim[lim.length - 1];
    const {nodes, missed} = snap(mode, origins);
    if(missed === origins.length) throw new Error(`這些設施在「${MODES[mode].label}」可通行的路網上找不到 300 公尺內的接入點。`);
    const k = names.length, np = POP.lon.length, A = new Float64Array(np), reach = new Uint8Array(np), per = [];
    for(let g = 0; g < k; g++){
      const sub = nodes.map((n, i) => groups[i] === g ? n : -1);
      const w = new Float32Array(np); let dem = 0, raw = 0;
      if(sub.some(n => n >= 0)){
        const PT = ptTimes(mode, dijkstra(mode, sub, maxSec));
        for(let i = 0; i < np; i++){ const t = PT.t[i]; if(!(t <= maxSec)) continue; let j = 0; while(t > lim[j]) j++; w[i] = weights[j]; dem += POP.pop[i] * w[i]; raw += POP.pop[i]; }
      }
      const R = dem > 0 ? supply[g] / dem : 0;
      for(let i = 0; i < np; i++) if(w[i] > 0){ A[i] += R * w[i]; reach[i] = 1; }
      per.push({name:names[g], supply:Math.round(supply[g]), demand:Math.round(dem), pop:Math.round(raw), R:Math.round(R * 100) / 100});
    }
    const {W, ptCell} = grid, B = 5, bw = Math.ceil(W / B), bh = Math.ceil(grid.H / B);
    const bp = new Float64Array(bw * bh), ba = new Float64Array(bw * bh), bg = new Float64Array(bw * bh), bn = new Float64Array(bw * bh);
    let tot = 0, sumA = 0, below = 0, none = 0;
    for(let i = 0; i < np; i++){
      const p = POP.pop[i]; tot += p; sumA += p * A[i]; if(A[i] < std) below += p; if(!reach[i]) none += p;
      const c = ptCell[i]; if(c < 0) continue; const b = Math.floor(Math.floor(c / W) / B) * bw + Math.floor((c % W) / B);
      bp[b] += p; ba[b] += p * A[i]; bg[b] += p * Math.max(0, std - A[i]); if(!reach[i]) bn[b] += p;
    }
    const feats = [];
    for(let by = 0; by < bh; by++) for(let bx = 0; bx < bw; bx++){
      const b = by * bw + bx; if(bp[b] < 1) continue;
      const a = ba[b] / bp[b], ring = [[bx * B, by * B], [(bx + 1) * B, by * B], [(bx + 1) * B, (by + 1) * B], [bx * B, (by + 1) * B], [bx * B, by * B]].map(toLL);
      feats.push({type:"Feature", properties:{"每人分到（m²）":Math.round(a * 10) / 10, 人口:Math.round(bp[b]), 達標:bn[b] >= bp[b] * .5 ? "走不到" : a >= std ? "達標" : "未達標", "缺口（m²）":Math.round(bg[b])}, geometry:{type:"Polygon", coordinates:[ring]}});
    }
    return {features:feats, times, weights, std, per, meanA:tot ? Math.round(sumA / tot * 10) / 10 : 0, belowPct:tot ? below / tot * 100 : 0, nonePop:Math.round(none), ...base(t0, origins, missed)};
  }
  /* 路網流量：每戶走到最近一處的路徑疊加，推估各路段使用人次 */
  async function flow({mode, origins, maxMin, topPct}){
    const t0 = performance.now(), {missed, maxSec, D} = await prep(mode, origins, maxMin), A = buildAdj(mode);
    const f = new Float64Array(G.u.length), PN = popNodes(mode); let routed = 0, lost = 0;
    for(let i = 0; i < POP.lon.length; i++){
      let v = PN.node[i];
      if(v < 0 || !(D.dist[v] <= maxSec)){ lost += POP.pop[i]; continue; }
      routed += POP.pop[i];
      for(let guard = 0; D.pred[v] >= 0 && guard < 1e5; guard++){ const j = D.pred[v]; f[A.orig[j]] += POP.pop[i]; v = A.from[j]; }
    }
    const used = []; for(let e = 0; e < f.length; e++) if(f[e] >= 1) used.push(e);
    used.sort((a, b) => f[b] - f[a]);
    const keep = topPct >= 100 ? used : used.slice(0, Math.max(1, Math.ceil(used.length * topPct / 100)));
    const nodeLL = n => [G.nodes[2*n], G.nodes[2*n+1]];
    const features = keep.map(e => ({type:"Feature", properties:{推估人次:Math.round(f[e]), 路段等級:G.cls[G.c[e]]}, geometry:{type:"LineString", coordinates:[nodeLL(G.u[e]), nodeLL(G.v[e])]}}));
    return {features, maxMin, topPct, segs:used.length, routed:Math.round(routed), lost:Math.round(lost), ...base(t0, origins, missed)};
  }
  /* 再設一處：保留現有點位，在路口候選中找新增涵蓋人口最多的位置（最大涵蓋問題的貪婪近似，2026-12-10） */
  async function addOne({mode, origins, maxMin, k}){
    await load();
    const t0 = performance.now(), A = buildAdj(mode), maxSec = maxMin * 60, PN = popNodes(mode), n = G.nodes.length / 2, np = POP.lon.length, {mLon, mLat} = grid;
    k = Math.max(1, Math.min(5, k || 1));
    const covered = new Uint8Array(np); let missed = 0;
    if(origins.length){ const s = snap(mode, origins); missed = s.missed;
      if(s.missed < origins.length){ const D = dijkstra(mode, s.nodes, maxSec); for(let i = 0; i < np; i++){ const v = PN.node[i]; if(v >= 0 && D.dist[v] + PN.sec[i] <= maxSec) covered[i] = 1; } } }
    // 每個路網節點掛哪些門牌人口點（CSR）
    const start = new Int32Array(n + 1);
    for(let i = 0; i < np; i++){ const v = PN.node[i]; if(v >= 0 && PN.sec[i] <= maxSec) start[v + 1]++; }
    for(let v = 0; v < n; v++) start[v + 1] += start[v];
    const pid = new Int32Array(start[n]), fill = start.slice(0, n);
    for(let i = 0; i < np; i++){ const v = PN.node[i]; if(v >= 0 && PN.sec[i] <= maxSec) pid[fill[v]++] = i; }
    // 候選：三岔以上的路口，60 公尺內只留一處
    const nb = new Map(); for(let e = 0; e < A.to.length; e++){ const a = A.from[e]; if(!nb.has(a)) nb.set(a, new Set()); nb.get(a).add(A.to[e]); }
    const seen = new Set(), cand = [];
    for(let v = 0; v < n; v++){ if(!A.usable[v] || (nb.get(v)?.size || 0) < 3) continue; const key = Math.floor(G.nodes[2*v] * mLon / 60) + "," + Math.floor(G.nodes[2*v+1] * mLat / 60); if(seen.has(key)) continue; seen.add(key); cand.push(v); }
    // 單一起點、有上限的最短路徑（重複使用陣列）
    const dist = new Float64Array(n).fill(Infinity), touched = [];
    function reach(src){
      touched.length = 0; const hk = [0], hv = [src]; dist[src] = 0; touched.push(src);
      const up = i => { while(i){ const p = (i - 1) >> 1; if(hk[p] <= hk[i]) break; [hk[p], hk[i]] = [hk[i], hk[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; i = p; } };
      const down = i => { for(;;){ const l = 2*i+1, r = l+1; let s = i; if(l < hk.length && hk[l] < hk[s]) s = l; if(r < hk.length && hk[r] < hk[s]) s = r; if(s === i) break; [hk[s], hk[i]] = [hk[i], hk[s]]; [hv[s], hv[i]] = [hv[i], hv[s]]; i = s; } };
      while(hk.length){ const d = hk[0], u = hv[0]; const lk = hk.pop(), lv = hv.pop(); if(hk.length){ hk[0] = lk; hv[0] = lv; down(0); }
        if(d > dist[u]) continue;
        for(let e = A.head[u]; e !== -1; e = A.nxt[e]){ const v = A.to[e], nd = d + A.w[e]; if(nd < dist[v] && nd <= maxSec){ if(dist[v] === Infinity) touched.push(v); dist[v] = nd; hk.push(nd); hv.push(v); up(hk.length - 1); } } }
    }
    function gain(src, mark){
      reach(src); let g = 0, o = 0;
      for(const v of touched){ const d = dist[v]; for(let j = start[v]; j < start[v + 1]; j++){ const i = pid[j]; if(covered[i] || d + PN.sec[i] > maxSec) continue; g += POP.pop[i]; o += POP.old[i]; if(mark) covered[i] = 1; } }
      for(const v of touched) dist[v] = Infinity;
      return [g, o];
    }
    let before = 0; for(let i = 0; i < np; i++) if(covered[i]) before += POP.pop[i];
    // 第一輪：全部候選都算；之後用懶惰貪婪（新增涵蓋只會變少）
    const first = cand.map(v => { const [g, o] = gain(v); return {v, g, o}; }).sort((a, b) => b.g - a.g);
    const top10 = first.slice(0, 10).map(x => ({...x})), heap = first.map(x => ({...x, r:0})), picks = [];
    for(let r = 1; r <= k && heap.length; r++){
      if(r > 1) for(;;){ const c = heap[0]; if(c.r === r) break; const [g, o] = gain(c.v); c.g = g; c.o = o; c.r = r; heap.sort((a, b) => b.g - a.g); }
      const c = heap.shift(); if(c.g <= 0) break;
      const [g, o] = gain(c.v, true); picks.push({v:c.v, g, o, rank:r});
    }
    let after = 0; for(let i = 0; i < np; i++) if(covered[i]) after += POP.pop[i];
    const LL = v => [G.nodes[2*v], G.nodes[2*v+1]];
    const near = v => { if(!origins.length) return null; const [x, y] = LL(v); let b = Infinity; origins.forEach(([lo, la]) => { const d = Math.hypot((lo - x) * mLon, (la - y) * mLat); if(d < b) b = d; }); return Math.round(b); };
    const feats = picks.map(p => ({type:"Feature", geometry:{type:"Point", coordinates:LL(p.v)}, properties:{結果:"建議增設", 順序:p.rank, 新增涵蓋人口:Math.round(p.g), "其中 65 歲以上":Math.round(p.o), "離最近現有點（m）":near(p.v)}}));
    const chosen = new Set(picks.map(p => p.v));
    top10.filter(x => !chosen.has(x.v)).forEach((x, j) => feats.push({type:"Feature", geometry:{type:"Point", coordinates:LL(x.v)}, properties:{結果:"其他候選", 順序:null, 新增涵蓋人口:Math.round(x.g), "其中 65 歲以上":Math.round(x.o), "離最近現有點（m）":near(x.v)}}));
    return {features:feats, maxMin, k, picks:picks.length, cands:cand.length, before:Math.round(before), after:Math.round(after), pctBefore:pct(before, grid.popTotal), pctAfter:pct(after, grid.popTotal), ...base(t0, origins, missed)};
  }
  // 第九版：讓一般效果（studio-fx.js）共用門牌人口與村里界
  const data = () => load().then(() => ({POP, VIL}));
  return {MODES, load, run, nearest, load_:load_, zonal, flow, addOne, share, data, POP_NOTE};
})();
