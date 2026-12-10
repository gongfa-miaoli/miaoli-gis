/* 垃圾清運與堆頭專區
   資料：web/data/garbage_summary.json、attrs/garbage_hotspots.json（scripts/18、19 產出）
   方法：清運點門牌定位 → 道路網最短路徑重建行經路線 → 門牌至最近清運點路網距離 → 堆頭與全市建物對照 */
(() => {
const $q = s => document.querySelector(s);
const TYPE = {"沿線型":"#C2185B", "服務缺口型":"#6A1B9A", "集中產生型（市場）":"#EF6C00", "外來傾倒型":"#5D4037"};
const TYPE_TXT = {
  "沿線型":"就在垃圾車行經路線旁。原本推測問題在收運時間，逐點檢驗後，這些地點的收運時間並不比同類道路早（見「收運時間與跨區來源」），成因仍待釐清。",
  "服務缺口型":"離行經路線超過 50 m 或最近清運點超過 200 m，屬路線沒有進去的社區、巷尾。",
  "集中產生型（市場）":"市場周邊 120 m 內，垃圾來自攤商與商家，需要另外的清運安排。",
  "外來傾倒型":"河濱、橋下、舊道等少有住戶之處，或為營建、裝潢廢棄物，屬執法問題，與家戶清運無直接關係。"};
const fmt = n => (+n).toLocaleString("zh-TW");
let S = null, saved = null;
const MEM = ["garbage_hotspotA","garbage_hotspots","garbage_routes","garbage_fixed","garbage_fixed_iso"];
const TIERS = ["A 公所熱點", "B 反覆通報（≥2 筆）", "B 單次通報", "C 新聞報導"];
const TIER_SHORT = {"A 公所熱點":"A", "B 反覆通報（≥2 筆）":"B 反覆", "B 單次通報":"B 單次", "C 新聞報導":"C"};
const TIME_RAMP = ["interpolate", ["linear"], ["to-number", ["get", "pass_min"]], 930, "#FDE725", 1020, "#5DC863", 1080, "#21908C", 1140, "#3B528B", 1230, "#440154"];
let routePaint = null;
const KEEP = new Set(["garbage_hotspotA","morning_candidates","garbage_upstream","garbage_hotspots","garbage_routes","garbage_stops","garbage_fixed","garbage_fixed_iso","garbage_gap","roads","rail","buildings","landuse","boundary","water","villages"]);
function layerOn(id){ const d = LDI[id]; return d && map.getLayer(d.vis[0]) && map.getLayoutProperty(d.vis[0], "visibility") !== "none"; }
function show(id, on){
  const cb = document.querySelector(`[data-l="${id}"]`); if(cb) cb.checked = on;
  const g = GROUP_OF[id]; if(g && on){ groupOn[g.id] = true; const gh = document.querySelector(`[data-g="${g.id}"]`); if(gh) gh.checked = true; const sub = $q("#sub-"+g.id); if(sub) sub.classList.remove("dim"); }
  setVis(id, on);
}
function focus(on){
  if(on && !saved){ saved = {ids: LD.filter(d => !KEEP.has(d.id) && layerOn(d.id)).map(d => d.id), vil: layerOn("villages")};
    saved.ids.forEach(id => show(id, false)); if(!saved.vil) show("villages", true); }
  else if(!on && saved){ saved.ids.forEach(id => show(id, true)); if(!saved.vil) show("villages", false); saved = null; }
}
function tierFilter(){
  const on = [...document.querySelectorAll("#gbTier input[data-t]")].filter(i => i.checked).map(i => i.dataset.t);
  if(map.getLayer("garbage_hotspots")) map.setFilter("garbage_hotspots", on.length === TIERS.length ? null : ["in", ["get", "tier2"], ["literal", on]]);
}
function routeTime(on){
  ["garbage_routes", "garbage_routes-low"].forEach(id => { if(!map.getLayer(id)) return;
    if(!routePaint) routePaint = {};
    if(!(id in routePaint)) routePaint[id] = map.getPaintProperty(id, "line-color");
    map.setPaintProperty(id, "line-color", on ? TIME_RAMP : routePaint[id]); });
  window.GB_TIMECOLOR = on;
}
function xfer(on){ if(map.getLayer("garbage_routes-xfer")) map.setLayoutProperty("garbage_routes-xfer", "visibility", on && layerOn("garbage_routes") ? "visible" : "none"); }
function upstream(hid){
  const f = hid ? ["==", ["get", "hid"], hid] : ["==", ["get", "hid"], "__none"];
  ["garbage_upstream-f", "garbage_upstream-l"].forEach(id => map.getLayer(id) && map.setFilter(id, f));
  if(hid && !layerOn("garbage_upstream")) show("garbage_upstream", true);
  const box = $q("#gbUp"); if(!box) return;
  const r = (S && S.timing.list.find(x => x.hid === hid));
  box.innerHTML = !hid ? "" : r ? (+r.up_n ? `<b>${esc(r.name)}</b>：抽樣住戶中有 ${r.up_n} 戶的通勤最短路徑會經過這裡，距離中位數 ${Math.round(r.up_dist_med)} m，跨里 ${Math.round(r.up_other_vil_pct)}%、跨三苗分區 ${Math.round(r.up_other_zone_pct)}%（住在三苗範圍以外也算跨區，所以可能高於跨里）。藍色虛線範圍＝這些住戶的分布（排除 150 m 內近鄰）。這是「可能路過的人」，並非「棄置者」。`
    : `<b>${esc(r.name)}</b>：模擬的通勤路徑都沒有經過這裡，它位在巷弄或路徑末端；路過順手丟的機會小，較可能是附近住戶或特意前來。`) : `此處屬單次通報，未計算上游範圍。`;
}
function pct(a, b){ return `<b>${a}%</b><span class="sm-sub">（全市建物 ${b}%）</span>`; }
function hyp(){
  const Hh = S.hyp; if(!Hh) return "";
  const g = Object.fromEntries(Hh.groups.map(x => [x.group, x])), t = Hh.tests, nb = Object.fromEntries(Hh.nb_events.map(x => [x.var, x])), nb2 = Object.fromEntries(Hh.nb_repeat.map(x => [x.var, x]));
  const R = g["反覆堆頭"], O = g["單次堆頭"], A = g["全部堆頭"], B = g["全市建物（抽樣）"];
  const irr = v => `${v.irr}（95% 區間 ${v.lo}–${v.hi}，p=${v.p}）`;
  return `<h3 class="sm-h">追加假設：通勤要道與高齡人口</h3>
  <table class="iso-tbl sm-vt"><thead><tr><th></th><th>反覆堆頭</th><th>單次堆頭</th><th>全市建物</th></tr></thead><tbody>
   <tr><td>處數</td><td>${R.n}</td><td>${O.n}</td><td>抽樣 ${B.n}</td></tr>
   <tr><td>40 m 內通勤流量（中位數）</td><td>${R.flow40_med}</td><td>${O.flow40_med}</td><td>${B.flow40_med}</td></tr>
   <tr><td>位在流量前 10% 路段</td><td>${R.on_top10_pct}%</td><td>${O.on_top10_pct}%</td><td>${B.on_top10_pct}%</td></tr>
   <tr><td>主要道路 50 m 內</td><td>${R.art50_pct}%</td><td>${O.art50_pct}%</td><td>${B.art50_pct}%</td></tr>
   <tr><td>所在統計區 65 歲以上</td><td>${R.old_ma_med}%</td><td>${O.old_ma_med}%</td><td>${B.old_ma_med}%</td></tr>
   <tr><td>300 m 內 65 歲以上</td><td>${R.old300_med}%</td><td>${O.old300_med}%</td><td>${B.old300_med}%</td></tr></tbody></table>
  <ul class="sm-find">
    <li><b>通勤要道：成立。</b>堆頭周邊的模擬通勤流量是一般建物的兩倍（中位數 ${A.flow40_med} 對 ${B.flow40_med}，p=${t.flow_all_vs_bldg}），位在主要道路 50 m 內的比例也較高（${A.art50_pct}% 對 ${B.art50_pct}%）。在最小統計區的多變量模型中，控制高齡、集合住宅與清運點距離後，離主要道路每遠 100 m，每人棄置事件率為 ${irr(nb.d_art_100m)}，也就是越靠近主要道路越多。反覆堆頭的流量更高（${R.flow40_med}），但只有 ${R.n} 處，差異未達顯著（p=${t.flow_repeat_vs_bldg}）。</li>
    <li><b>高齡人口：控制條件後成立，單看不成立。</b>單純比較，堆頭所在統計區的高齡比例（${A.old_ma_med}%）與一般建物（${B.old_ma_med}%）相近。放進模型同時控制道路與住宅型態後，65 歲以上比例每高 10 個百分點，每人事件率為 ${irr(nb.old_pct_10)}。高齡比例高的統計區，集合住宅比例較低（等級相關 ρ=−0.16），而集合住宅附近本來就較多堆頭；再加上模型看的是「每人」事件率，單純比較位置時這兩股力量互相抵銷，所以單看不出來。</li>
    <li><b>需要保留的另一種解釋：</b>事件來自市民通報。長者白天在家的時間多，也可能是「較常看見、較常通報」，而不一定是「較常丟」。只看反覆堆頭的模型，高齡的效果為 ${irr(nb2.old_pct_10)}，未達顯著。要區分這兩種解釋，需要清潔隊實際清除紀錄或監視器告發的發生地點。</li>
  </ul>
  <p class="iso-note">通勤流量：從全市門牌抽樣 4,000 戶，沿機車路網以最短路徑分別前往出城口（主要道路與市界交點 ${Hh.dest["出城"]} 處）、購物地點（全聯、量販、傳統市場 ${Hh.dest["購物"]} 處）與苗栗車站，累計每個路網節點被經過的次數（三類平均）。模型：最小統計區（${Hh.n_ma} 區，人口 ≥ 20）負二項迴歸，以人口為 offset；事件＝環保通報筆數＋公所熱點×3。人口為內政部 113 年 12 月最小統計區資料，全市 65 歲以上 ${Hh.city_old_pct}%。</p>`;
}
function timing(){
  const T = S.timing; if(!T) return "";
  const R = Object.fromEntries(T.rows.map(r => [r.group, r])), t = T.tests;
  const g = k => R[k] || {}, m = k => R[`└ 配對路網點（${k}）`] || {};
  const tr = (lab, h, c, pk) => `<tr><td>${lab}</td><td>${h.n}</td><td>${h.t_last_med}</td><td>${h.early18}%</td><td>${c.t_last_med || ""}</td><td>${c.early18 != null ? c.early18 + "%" : ""}</td><td>${pk != null ? pk : ""}</td></tr>`;
  const sc = Object.fromEntries(T.scen.map(x => [x.group, x])), sh = sc["A＋B 全部"], sm = sc["配對路網點"];
  const E = T.edge;
  return `<h3 class="sm-h">收運時間與跨區來源（分級檢驗）</h3>
  <p class="iso-note" style="margin-top:0;border-left:3px solid #C62828;padding-left:8px"><b>修正中：</b>以現地指認的位置重查，上述三處熱點的垃圾車經過時間是 16:10–16:51，早於本表 A 級中位數；「垃圾車太早到整體不成立」的結論建立在未校正的定位上，待重算。</p>
  <p class="iso-note" style="margin-top:0">把堆頭分成四級分開看：A 公所熱點 ${T.tier_counts["A 公所熱點"]} 處、B 反覆通報 ${T.tier_counts["B 反覆通報（≥2 筆）"]} 處、B 單次通報 ${T.tier_counts["B 單次通報"]} 處、C 新聞報導 ${T.tier_counts["C 新聞報導"]} 處。每處都配 20 個「通勤流量級距相同、是否在主要道路旁也相同」的路網點當對照，避免把「熱鬧路段本來就收得早或晚」誤當成原因。</p>
  <table class="iso-tbl sm-vt"><thead><tr><th>分級</th><th>處數</th><th>最晚經過<br>中位數</th><th>18:00 前<br>收完</th><th>對照點<br>最晚經過</th><th>對照點<br>18:00 前</th><th>p</th></tr></thead><tbody>
   ${tr("A 公所熱點", g("A 公所熱點"), m("A"), t["A 公所熱點"].t_last_vs_matched)}
   ${tr("B 反覆通報", g("B 反覆通報（≥2 筆）"), m("B反覆"), t["B 反覆通報（≥2 筆）"].t_last_vs_matched)}
   ${tr("B 單次通報", g("B 單次通報"), m("B單次"), t["B 單次通報"].t_last_vs_matched)}
   ${tr("A＋B 合計", g("A＋B 全部"), m("全部"), t["A＋B 全部"].t_last_vs_matched)}
   <tr><td>全市建物</td><td>${g("全市建物").n}</td><td>${g("全市建物").t_last_med}</td><td>${g("全市建物").early18}%</td><td></td><td></td><td></td></tr></tbody></table>
  <ul class="sm-find">
    <li><b>「垃圾車太早到」整體不成立。</b>A＋B 堆頭的垃圾車最晚經過時間中位數 ${g("A＋B 全部").t_last_med}，比對照路網點（${m("全部").t_last_med}）還晚（p=${t["A＋B 全部"].t_last_vs_matched}），與全市建物（${g("全市建物").t_last_med}）相近。18:00 前就收完的比例，堆頭 ${g("A＋B 全部").early18}%、對照點 ${m("全部").early18}%；依通報次數加權後為 ${T.weighted_B.early18}%。</li>
    <li><b>A 公所熱點略早，但樣本太少。</b>10 處的中位數 ${g("A 公所熱點").t_last_med}，半數在 18:00 前收完，對照點為 ${m("A").t_last_med}，差異不顯著（p=${t["A 公所熱點"].t_last_vs_matched}）。個別熱點（如收運較早的路段）仍可個案檢討，但不能推成通則。</li>
    <li><b>堆頭多在垃圾車重複經過的地方。</b>50 m 內有兩趟以上收運經過的比例，堆頭 ${g("A＋B 全部").multi_pass}%、對照點 ${m("全部").multi_pass}%（p&lt;0.001）。收運越頻繁的路口越像「固定丟垃圾的點」，這與破窗效應的解釋一致，也提醒：增加班次不一定能減少堆置。</li>
  </ul>
  <h3 class="sm-h">誰可能經過這些堆頭：跨區檢驗</h3>
  <p class="iso-note" style="margin-top:0">從全市門牌抽樣 ${fmt(T.n_origins)} 戶，用三種通勤情境模擬機車最短路徑：S1 各往最近的出城口、購物點、車站；S2 全部往北側出城口（往頭份、竹南、後龍，${T.north_exits} 處，跨區最多的情境）；S3 全部往縣政府（市中心上班）。路徑通過堆頭 40 m 內的住戶即為「潛在上游來源」，並排除堆頭 150 m 內的近鄰。「跨三苗分區」包含住在三苗核心與偏向範圍以外的住戶。</p>
  <table class="iso-tbl sm-vt"><thead><tr><th>情境</th><th>有人路過</th><th>來源距離<br>中位數</th><th>來源 &gt;1 km</th><th>跨三苗分區</th></tr></thead><tbody>
   ${["S1", "S2", "S3"].map(k => `<tr><td>${k} 堆頭<br><span class="sm-sub">對照點</span></td><td>${sh[k].pass_pct}%<br><span class="sm-sub">${sm[k].pass_pct}%</span></td><td>${sh[k].dist_med} m<br><span class="sm-sub">${sm[k].dist_med} m</span></td><td>${sh[k].far1k}%<br><span class="sm-sub">${sm[k].far1k}%</span></td><td>${sh[k].other_zone}%<br><span class="sm-sub">${sm[k].other_zone}%</span></td></tr>`).join("")}</tbody></table>
  <ul class="sm-find">
    <li><b>跨區確實存在，約三成路過者來自其他三苗分區。</b>在 S1 情境，路過堆頭的住戶有 ${sh.S1.other_zone}% 住在另一個分區，對照點為 ${sm.S1.other_zone}%（p=${t["A＋B 全部"].ozone_vs_matched}）；往縣府的 S3 情境更明顯（${sh.S3.other_zone}% 對 ${sm.S3.other_zone}%，p&lt;0.001）。「住南苗、在北苗丟」在路網上是可能的，不能預設堆頭只來自鄰里。</li>
    <li><b>但跨區比例偏高，主要來自堆頭的位置。</b>${T.edge_share.hs}% 的堆頭位在分區邊界 400 m 內（對照點 ${T.edge_share.ct}%）。比較同樣靠近邊界的點，差異就不顯著：${E.map(e => `${e.band}：堆頭 ${e.hs_ozone}%、對照 ${e.ct_ozone}%（p=${e.p}）`).join("；")}。堆頭本身就常落在分區交界的幹道上。</li>
    <li><b>遠距專程傾倒沒有得到支持。</b>路過堆頭的住戶，距離反而比對照點近（中位數 ${sh.S1.dist_med} m 對 ${sm.S1.dist_med} m，p=${t["A＋B 全部"].up_dist_vs_matched}），1 km 以外來源的比例也較低（${sh.S1.far1k}% 對 ${sm.S1.far1k}%）。往北通勤的 S2 情境，只有 ${sh.S2.pass_pct}% 的堆頭有人路過（對照點 ${sm.S2.pass_pct}%）。家戶垃圾堆頭比較接近「附近幾條街的人」順路或步行來丟，C 級的河濱、橋下營建廢棄物則另屬遠距傾倒。要注意，這個方法只看得到「順路」：專程開車載來丟的行程不在通勤模擬裡，無法排除。</li>
    <li><b>A 與反覆堆頭 ${T.list.filter(x => !x.tier2.startsWith("C")).length} 處中，有 ${T.list.filter(x => !x.tier2.startsWith("C") && !+x.up_n).length} 處沒有任何模擬路徑經過。</b>它們在巷弄、路徑末端，路過順手丟的機會小，最可能是周邊住戶，或知道這個地點而特意前來的人。點選這些堆頭可看說明。</li>
  </ul>
  <div id="gbUp" class="iso-note" aria-live="polite"></div>
  <p class="iso-note">限制：上游來源是「路徑可能經過的住戶」，代表機會，並非實際棄置者；通勤目的地為假設情境，未含學校接送、夜市等行程。經過時間依清運點表定時間沿路段內插，往返垃圾場或時間異常的 ${T.transfer_segments} 段不列入。要確認棄置者從哪裡來，需要監視器告發案件的發生時間與違規者住址里別（去識別化）。</p>`;
}
function hotA(){
  const H = S.hotspotA; if(!H) return "";
  const ok = H.rows.filter(r => r.status.startsWith("已核實")), wait = H.rows.filter(r => !r.status.startsWith("已核實"));
  const row = r => `<tr><td><b>${esc(r.name)}</b><br><span class="sm-sub">${esc(r.type || "")}${r.stop_dist_m !== "" ? `・距官方清運點 ${r.stop_dist_m} m` : ""}</span></td><td>${esc(r.cues)}${r.photo && r.photo !== "—" ? `<br><span class="sm-sub">堆置紀錄：${esc(r.photo)}</span>` : ""}</td><td>${esc(r.service)}</td><td>${esc(r.reading)}</td></tr>`;
  const t1 = ok.filter(r => r.type === "清運點旁提前置放型"), t2 = ok.filter(r => r.type === "邊緣角地型");
  return `<h3 class="sm-h">公所熱點逐點盤查（重新研究中）</h3>
  <p class="iso-note" style="margin-top:0">公所 115 年公告 13 處熱點。先前以門牌近似定位，三處偏差 21–104 m，判讀錯誤（見下方紅框）。現改以使用者現地指認、公所新聞照片與 Google 街景逐年比對核實：公所熱點已核實 ${H.n_verified} 處，另有使用者發現的名單外地點 ${H.n_extra || 0} 處。地圖上實心紅點為已核實，空心為位置待核實。2026 年街景沒拍到垃圾，不代表沒有堆置；歷年影像只要出現過，就記為堆置紀錄。</p>
  <h3 class="sm-h">類型一：官方清運點旁的提前置放（${t1.length} 處）</h3>
  <table class="iso-tbl sm-vt"><thead><tr><th>地點</th><th>現場線索與歷年紀錄</th><th>垃圾車</th><th>判讀</th></tr></thead><tbody>${t1.map(row).join("")}</tbody></table>
  <h3 class="sm-h">類型二：聚落邊緣的角地與橋頭（${t2.length} 處）</h3>
  <table class="iso-tbl sm-vt"><thead><tr><th>地點</th><th>現場線索與歷年紀錄</th><th>垃圾車</th><th>判讀</th></tr></thead><tbody>${t2.map(row).join("")}</tbody></table>
  <ul class="sm-find">
    <li><b>多數堆置點就在官方清運點旁。</b>已核實的 6 處中，4 處距官方清運點 40 m 以內；全市道路上隨機取點，只有 19% 落在清運點 40 m 內。堆置點很可能是「大家知道車會停的地方」，有人趕不上就提前放著，放久了就固定下來。樣本仍少，而且清運點座標本身是門牌推估，屬於有力線索，尚未定論。</li>
    <li><b>收運時間的說法要分開看。</b>邊緣角地型的兩處，垃圾車在 15:39、16:11 就經過；清運點旁的四處，最晚一班在 16:51–20:13 之間，其中中正路 311 號轉角到晚上八點仍有車經過，照樣出現堆置。「車太早」可能解釋部分地點，不能解釋全部。</li>
    <li><b>每一處都有電線桿，多數還有一個可倚放的固定物。</b>電表箱、電箱、凸面鏡、矮牆、花台、回收櫃、24 小時加水站、加油站圍牆轉角。東路橋與黃昏市場的照片中，告示牌就在堆置旁邊。</li>
    <li><b>住戶自力占據有跡可循。</b>中正路 311 號轉角從 2019 年開始擺盆栽、廢輪胎花台，2020 年立「此路不通」牌，2022 年後盆栽成牆並種樹，街景未再見垃圾；長安街 1 號轉角後來長草、停機車，也未再見垃圾。但兩處都只有街景快照，公所 115 年仍把前者列為熱點，效果需要清除紀錄驗證。</li>
  </ul>
  <p class="iso-note">待核實：${wait.map(r => esc(r.name)).join("、")}。</p>`;
}
function place(){
  const N = S.near_repeat, V = S.sv_audit, A = S.sv_a, O = S.morning_opt; if(!N || !V) return "";
  const kx = (sp, tm) => N.knox.all.find(r => r.space === sp && r.time === tm) || {};
  const s0 = kx("同址（同群集）", "0–14 天"), n2 = kx("0–200 m", "0–14 天"), n4 = kx("200–400 m", "0–14 天");
  const e4 = N.emergence.find(e => e.radius === 400 && e.window === 90), e2 = N.emergence.find(e => e.radius === 200 && e.window === 30);
  const v = Object.fromEntries(V.rows.map(r => [r.var, r]));
  const vr = (k, lab) => `<tr><td>${lab}</td><td>${v[k].hs_pct}%</td><td>${v[k].ctl_pct}%</td><td>${v[k].or_matched ?? ""}</td><td>${v[k].p_matched ?? ""}</td></tr>`;
  const P = Object.fromEntries(O.plans.map(r => [r.plan, r])), P5 = Object.fromEntries(O.sensitivity_500m.map(r => [r.plan, r]));
  return `<h3 class="sm-h">地點條件：破窗、窳陋空間與定點配置</h3>
  <p class="iso-note" style="margin-top:0;border-left:3px solid #C62828;padding-left:8px"><b>修正中（2026-12-01 12:47）：</b>經現地指認，嘉盛街 136 巷口、中正路 1170 巷、恭敬路 76 巷三處公所熱點的實際堆置點與本研究的門牌定位相差 21–104 m，街景判讀與「臨街活動消失」的推論不成立；街景稽核「堆頭多在臨街門窗密集處」也可能是門牌定位本身造成的偏誤。以下內容待重新定位後更新，請勿引用。</p>
  <p class="iso-note" style="margin-top:0">公所已加裝監視器、開罰，堆頭仍反覆出現，所以改看「地點本身」：棄置會不會擴散（近重複分析）、堆頭與一般路段的街景差在哪裡（街景稽核）、早晨定點在現有量能下怎麼放更有效（定點配置模型）。</p>
  <ul class="sm-find">
    <li><b>同一地點會反覆，擴散到鄰近街廓的證據很弱。</b>同一地點 14 天內再被通報的配對是隨機情況的 ${s0.ratio} 倍（p=${s0.p}）；200 m 內他處 14 天內接著出現為 ${n2.ratio} 倍（p=${n2.p}），200–400 m 為 ${n4.ratio} 倍（p=${n4.p}），都不顯著。新地點出現前 90 天、400 m 內已有其他堆頭的比例高於隨機（${e4.obs} 處，期望 ${e4.exp}，p=${e4.p}），30 天、200 m 則無差異（p=${e2.p}）。破窗在苗栗市比較像「同一個點被固定下來」，街廓尺度的傳染只有微弱跡象。同址重複也可能是同一位通報人持續通報，兩者分不開。</li>
    <li><b>街景稽核：堆頭在「有人住、有店面」的地方，而非荒僻無人處。</b>在 ${V.n.hs} 處堆頭與 ${V.n.ctl} 個配對點（流量級距、是否主要道路相同）的街景中，堆頭兩側多為門窗或店面的比例較高，騎樓較多，「兩側完全沒有臨街門窗」的比例遠低於對照點。空地雜草、老舊破損、實牆圍籬在兩組間沒有顯著差異。「通勤要道是無人看管的破口」這個假設在路段尺度不成立。</li>
  </ul>
  <table class="iso-tbl sm-vt"><thead><tr><th>街景特徵</th><th>堆頭</th><th>對照</th><th>配對勝算比</th><th>p</th></tr></thead><tbody>
   ${vr("litter_any","可見垃圾袋或雜物")}${vr("front_active","兩側門窗店面多")}${vr("front_none","兩側無臨街門窗")}${vr("arcade","騎樓")}${vr("corner","轉角或巷口")}${vr("vacant","空地或雜草")}${vr("dilap","老舊破損")}${vr("blank","實牆或圍籬")}${vr("cctv","可見監視器")}</tbody></table>
  <ul class="sm-find">
    <li><b>公所熱點逐點看，關鍵是「臨街活動消失的那一小段」。</b>多處熱點在密集住宅或商店街裡，但堆置點本身是：拆屋後的空地與貨櫃屋（嘉盛街 136 巷口，2019 年仍是老屋，2022 年拆成瓦礫地）、店面歇業拉下鐵捲門後的花台（中正路 1170 巷，2022 年仍是玻璃店門，2024 年改為鐵捲門，花台旁出現 4–5 袋垃圾）、活動中心旁有頂無人的車棚、巷底丁字口（恭敬路 76 巷，2022 年乾淨、2026 年成堆）、電箱與自行車站形成的遮蔽帶（大埔街農會前）。這些都是「周邊有人，但這一格沒有人看」。</li>
    <li><b>對策方向：恢復這一小段的使用，比加強監看更對症。</b>空地臨時綠化或社區認養、歇業店面前的花台與騎樓改由鄰戶或社區照顧、車棚夜間照明或改設回收暫存點、電箱群旁的固定物改為不可倚放的設計。這些措施的對象是個別地點，成本低，可以逐點試做、逐點評估。</li>
    <li><b>早晨定點：同樣 10 處、${O.total_minutes} 分鐘，換 3 個位置可以多服務約兩成住戶。</b>以「步行 250 m 內，或出門後 1 km 內順路經過」計算，現行 10 處服務抽樣住戶的 ${P["現行 10 處"].served_w_pct}%（集合住宅 ${P["現行 10 處"].apt_served_pct}%）；保留 7 處、移設 3 處後為 ${P["保留 7 處＋移設 3 處"].served_w_pct}%（集合住宅 ${P["保留 7 處＋移設 3 處"].apt_served_pct}%）。把順路範圍縮成 500 m 時，三案依序為 ${P5["現行 10 處"].served_w_pct}%、${P5["保留 7 處＋移設 3 處"].served_w_pct}%、${P5["全面重新配置 10 處"].served_w_pct}%，方向一致。兩種設定都顯示「為公路 148 號」與鄰近定點重疊最多，是最適合移出的一處；建議的新位置在府東路、中華路一帶（地圖上的綠框白點）。移設後涵蓋堆頭的比例不一定提高，定點與堆頭治理要分開評估。</li>
  </ul>
  <table class="iso-tbl sm-vt"><thead><tr><th>公所熱點</th><th>影像</th><th>街景線索</th><th>判讀</th></tr></thead><tbody>
   ${A.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.latest)}</td><td>${esc(r.cues)}${r.visible_waste && !/未見|—/.test(r.visible_waste) ? `<br><span class="sm-sub">可見堆置：${esc(r.visible_waste)}</span>` : ""}</td><td>${esc(r.reading)}</td></tr>`).join("")}</tbody></table>
  <p class="iso-note">方法：近重複分析以 ${N.n_events} 筆垃圾通報（${N.period}）做 Knox 檢定，日期隨機置換 999 次。街景稽核在 Chrome 逐點人工檢視 Google 街景（每點左右兩側，熱點另看四向與歷史影像），以代碼編碼後才與堆頭名單合併；單一編碼者，部分地點可從路名辨認，盲測不完全；只記錄編碼，不存影像。街景拍攝時間（2019–2026）與通報時間不一定一致。定點配置以 6,000 戶抽樣的通勤路徑、門牌集合住宅比例計算，貪婪法求解，未考慮排班與臨停可行性，建議點需清潔隊現勘。</p>`;
}
function morning(){
  const M = S.morning; if(!M) return "";
  const c = M.compare, sp = M.spearman, rb = M.spearman_robust;
  const row = (k, lab) => `<tr><td>${lab}</td><td>${c[k].hs}%</td><td>${c[k].hs_w}%</td><td>${c[k].ctl}%</td></tr>`;
  const vt = M.villages.slice(0, 10);
  const ZHV = {density:"人口密度", work_pct:"15–64 歲比例", elderly_pct:"65 歲以上比例", child_pct:"0–14 歲比例", apt_pct:"集合住宅比例", walk10_pct:"早晨定點步行 10 分鐘內建物比例", scooter5_pct:"早晨定點機車 5 分鐘內建物比例"};
  return `<h3 class="sm-h">早晨定點等時圈</h3>
  <p class="iso-note" style="margin-top:0">以 10 處早晨定點（06:40–08:20）為起點，沿道路網計算步行與騎機車的時間。早晨定點是為「晚上無法投丟的鄉親」設的替代管道，所以看堆頭是不是落在這個替代管道到不了的地方。</p>
  <table class="iso-tbl"><thead><tr><th>等時圈</th><th>堆頭</th><th>依通報加權</th><th>全市建物</th></tr></thead><tbody>
    ${row("walk5","步行 5 分鐘")}${row("walk10","步行 10 分鐘")}${row("scooter3","機車 3 分鐘")}${row("scooter5","機車 5 分鐘")}</tbody></table>
  <ul class="sm-find">
    <li><b>早晨定點並不遠。</b>幾乎所有堆頭（${c.scooter5.hs}%）騎機車 5 分鐘內就到得了早晨定點，步行時間中位數 ${c.t_walk_median.hs} 分鐘（全市建物 ${c.t_walk_median.ctl} 分鐘）。堆頭甚至比一般建物更靠近早晨定點，所以替代管道的距離不是主因。可能的原因在時間窗太短（每處 5–40 分鐘），或是丟垃圾的時間在前一晚。</li>
    <li><b>堆頭周邊集合住宅比較多。</b>堆頭 150 m 內的門牌單位中，屬於集合住宅（同一門牌號 4 戶以上）的比例中位數 <b>${c.apt_pct_150m.hs}%</b>，全市建物周邊為 ${c.apt_pct_150m.ctl}%（Mann–Whitney p=${c.apt_pct_150m.p}）。這是目前最明確的訊號：公寓、華廈住戶多半沒有自己的垃圾暫存空間，也較多上班族與租屋者，最容易錯過垃圾車。</li>
    <li><b>里層級的人口結構看不出關聯。</b>各里每千戶通報數與 ${Object.keys(ZHV).map(k => `${ZHV[k]}（ρ=${sp[k].rho}）`).join("、")} 的等級相關都很弱（p 皆 &gt; 0.15），排除通報最多的「${M.top_excluded}」後仍然一樣。里的範圍太大，把公寓與透天、上班族與長者平均掉了，住宅型態要看到門牌層級才會浮現。</li>
  </ul>
  <h3 class="sm-h">各里特徵（依每千戶通報排序）</h3>
  <table class="iso-tbl sm-vt"><thead><tr><th>里</th><th>每千戶</th><th>15–64</th><th>65+</th><th>集合住宅</th><th>步行10分</th></tr></thead><tbody>
  ${vt.map(v => `<tr><td>${v.village}</td><td>${v.rate}</td><td>${v.work_pct}%</td><td>${v.elderly_pct}%</td><td>${v.apt_pct}%</td><td>${v.walk10_pct}%</td></tr>`).join("")}</tbody></table>
  <p class="iso-note">每千戶通報＝（環保通報筆數＋A 熱點×3）÷ 戶數 × 1000。步行 10 分＝該里建物在早晨定點步行 10 分鐘內的比例。人口為 115 年 10 月村里資料。${M.method}。</p>`;
}
function render(){
  const st = S.stats, H = (tbls.garbage_hotspots || []);
  const B = H.filter(h => h.tier2 && h.tier2.startsWith("B")), totB = B.reduce((s, h) => s + (+h.n_reports || 0), 0);
  const top = [...B].sort((a, b) => b.n_reports - a.n_reports), top5 = top.slice(0, 5).reduce((s, h) => s + (+h.n_reports), 0);
  const km = S.routes.reduce((s, r) => s + r.km, 0).toFixed(1);
  const tt = Object.entries(S.hs_by_type).sort((a, b) => b[1] - a[1]);
  const vil = S.villages.filter(v => v.hs > 0).slice(0, 14);
  $q("#gbOut").innerHTML = `
  <p class="sm-lead">垃圾車路線 14 條、全長 ${km} km、清運點 ${fmt(S.n_stops)} 處（樂圾通 13 條、環境部查詢網 1 條）。收運時段約 15:20–21:15，週三、週日停收；另有 10 處早晨定點（06:40–08:20）。</p>
  <table class="iso-tbl sm-tbl"><thead><tr><th>堆頭證據分級</th><th>處數</th><th>說明</th></tr></thead><tbody>
    <tr><td><i class="lg-pt" style="background:#999;border:3px solid #111"></i>A 公所熱點</td><td>${S.timing.tier_counts["A 公所熱點"]||0}</td><td>115 年移動式監視器熱點；另 2 處公開資料查無位置</td></tr>
    <tr><td><i class="lg-pt" style="background:#999;border:2px solid #fff;box-shadow:0 0 0 1px #999"></i>B 反覆通報</td><td>${S.timing.tier_counts["B 反覆通報（≥2 筆）"]||0}</td><td>同一地點 60 m 內 2 筆以上環保通報（108–115 年）</td></tr>
    <tr><td><i class="lg-pt" style="background:#999;opacity:.55;width:7px;height:7px"></i>B 單次通報</td><td>${S.timing.tier_counts["B 單次通報"]||0}</td><td>只被通報過一次，可能是偶發，證據最弱</td></tr>
    <tr><td><i class="lg-pt" style="background:#999;border:2px solid #FFD21F"></i>C 新聞報導</td><td>${S.timing.tier_counts["C 新聞報導"]||0}</td><td>玉清宮旁、民族路、河濱高灘地、龜山橋下、舊台 13 線</td></tr>
  </tbody></table>
  <p class="iso-note">環保通報共 ${fmt(S.b_reports)} 筆。上方「堆頭證據分級」可只看某幾級；下方分析各級分開計算。</p>

  <h3 class="sm-h">主要發現</h3>
  <ul class="sm-find">
    <li><b>堆頭大多就在垃圾車經過的路上。</b>堆頭位於行經路線 30 m 內的比例 ${pct(st.hs_on_route_pct, st.ctl_on_route_pct)}；到最近清運點的路網距離中位數 <b>${st.hs_d_stop_median} m</b>（全市建物 ${st.ctl_d_stop_median} m）。兩組距離沒有顯著差異（Mann–Whitney p=${st.mw_p.toFixed(2)}），堆頭並沒有集中在服務空白處。</li>
    <li><b>少數地點長期反覆。</b>通報最多的 5 處占全部垃圾棄置通報的 ${Math.round(top5 / totB * 100)}%；${top[0] ? `「${top[0].name}」一帶 ${top[0].n_reports} 筆（${top[0].first}–${top[0].last}），它就在路線 ${top[0].near_route.replace("路線","")} 旁，表定 ${top[0].stop_time} 經過` : ""}。通報描述中提到「長期、每天、屢次」者 ${S.b_timewords["長期反覆"]} 筆，符合破窗效應：有人先丟，後來的人跟著丟。</li>
    <li><b>收運時間不是主因。</b>原先推測垃圾車太早經過、上班族趕不上。分級並配對對照點檢驗後，堆頭的收運時間並不比同類道路早，詳見「收運時間與跨區來源」。通報描述提到清晨或一早 ${S.b_timewords["清晨／一早"]} 筆、假日或停收日 ${S.b_timewords["假日／停收日"]} 筆、夜間 ${S.b_timewords["夜間"]} 筆，棄置時間點多在收運時段以外，與「錯過」無關的可能性高。</li>
    <li><b>早晨定點沒有消除周邊堆頭。</b>堆頭位於早晨定點 400 m 內的比例 ${pct(st.hs_fixed400_pct, st.ctl_fixed400_pct)}。定點集中在市中心，堆頭也集中在人多的市區，兩者重疊不代表定點無效，需要定點設立前後的通報資料才能判斷。</li>
    <li><b>外來傾倒另成一類。</b>河濱高灘地、龜山橋下、舊台 13 線大坪頂多為營建、裝潢廢棄物，與家戶清運時間無關，屬稽查與封路管理。</li>
  </ul>

  ${hotA()}
  ${place()}
  ${timing()}
  ${hyp()}
  ${morning()}

  <h3 class="sm-h">堆頭類型</h3>
  <table class="sm-vil sm-type"><tbody>${tt.map(([k, n]) => `<tr><th><i class="lg-pt" style="background:${TYPE[k]}"></i>${k}</th><td>${n} 處</td></tr><tr><td colspan="2" class="sm-sub">${TYPE_TXT[k]||""}</td></tr>`).join("")}</tbody></table>

  <h3 class="sm-h">各里（依堆頭與通報排序）</h3>
  <table class="iso-tbl"><thead><tr><th>里</th><th>堆頭</th><th>通報</th><th>A 熱點</th><th>距清運點 &gt;150 m 建物</th></tr></thead><tbody>
  ${vil.map(v => `<tr><td>${v.village}</td><td>${v.hs}</td><td>${v.hs_reports}</td><td>${v.hsA||""}</td><td>${v.far150}%</td></tr>`).join("")}
  </tbody></table>

  <h3 class="sm-h">堆頭清單（依分級與通報次數；時間＝垃圾車最晚經過）</h3>
  <ul class="sm-ev-list">${[...H].sort((a, b) => TIERS.indexOf(a.tier2) - TIERS.indexOf(b.tier2) || b.n_reports - a.n_reports).map(h =>
    `<li><button type="button" data-k="${h.key}" data-h="${h.key}"><i class="lg-pt" style="background:${TYPE[h.htype]||"#999"}"></i>${esc(h.name)}</button><span>${TIER_SHORT[h.tier2]||h.tier[0]}${+h.n_reports ? `・${h.n_reports} 筆` : ""}${h.t_last_pass ? `・${h.t_last_pass}` : ""}・${esc(h.htype)}</span></li>`).join("")}</ul>

  <h3 class="sm-h">方法與限制</h3>
  <p class="iso-note">清運點地址以苗栗縣門牌座標定位（高信度 ${S.stop_conf["高"]||0}、中 ${S.stop_conf["中"]||0}、低 ${S.stop_conf["低"]||0} 點），相鄰清運點之間沿 OSM 道路網取最短路徑重建行經路線；路線六的車輛在樂圾通沒有路線資料，改用環境部查詢網的地標名稱，位置較粗略（虛線）。距離皆為道路網距離。市民通報反映的是「有人在意並通報」的地點，市中心、人多處較容易被通報，郊區堆頭可能低估。公所熱點「中正路俊邦保全對面」「嘉新江屋伙房」在公開資料查無位置，未上圖。通報原文含個人與住戶資訊，地圖只顯示地點、次數、類型，原文請見市公所網站。</p>
  <p class="iso-note">資料：苗栗市公所清潔隊「樂圾通」網頁版（2026-12-01 擷取）、環境部全國垃圾車清運路線查詢網（115/11/19 更新）、市公所定點收運公告（113/05/16）、市公所環保通報（擷取至 115/11/30）、市公所監視器熱點新聞稿（115/04、115/07）、苗栗縣門牌座標（115 年上半年）、OpenStreetMap。</p>`;
  $q("#gbOut").querySelectorAll("button[data-k]").forEach(b => b.onclick = () => { show("garbage_hotspots", true); select("garbage_hotspots", b.dataset.k); upstream(b.dataset.h); });
}
async function open(){
  if(!S) S = await fetch("data/garbage_summary.json").then(r => r.json());
  focus(true); MEM.forEach(id => show(id, true)); render(); syncLv(); tierFilter();
  map.fitBounds([[120.795, 24.525], [120.845, 24.600]], {padding:{top:30, bottom:30, right:30, left: innerWidth > 760 ? 400 : 30}, duration: REDUCED ? 0 : 600});
}
function boot(){
  const btn = $q("#gbBtn"), panel = $q("#gbPanel");
  const close = () => { panel.hidden = true; btn.setAttribute("aria-expanded", "false"); upstream(null); focus(false); };
  btn.onclick = () => { if(!panel.hidden) return close();
    ["#isoPanel", "#smPanel"].forEach(s => { const p = $q(s); if(p && !p.hidden){ const c = p.querySelector(".iso-x"); c ? c.click() : (p.hidden = true); } });
    panel.hidden = false; btn.setAttribute("aria-expanded", "true"); open(); };
  $q("#gbClose").onclick = close;
  ["#isoBtn", "#smBtn"].forEach(s => $q(s) && $q(s).addEventListener("click", () => { if(!panel.hidden) close(); }));
  $q("#gbLv").onchange = e => { const t = e.target; if(t.dataset.l){ show(t.dataset.l, t.checked); if(t.dataset.l === "garbage_routes") xfer($q("#gbXfer").checked); } };
  $q("#gbTime").onchange = e => routeTime(e.target.checked);
  $q("#gbXfer").onchange = e => xfer(e.target.checked);
  $q("#gbTier").onchange = tierFilter;
  map.on("click", "garbage_hotspots", e => { const f = e.features && e.features[0]; if(f && !$q("#gbPanel").hidden) upstream(f.properties.hid || f.properties.key); });
  document.getElementById("layers").addEventListener("change", () => setTimeout(syncLv, 0));
}
function syncLv(){ document.querySelectorAll("#gbLv input[data-l]").forEach(i => i.checked = layerOn(i.dataset.l)); }
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

/* 圖例 */
LEGEND.add("garbage", {title:"垃圾清運與堆頭", order:20,
  when: () => ["garbage_hotspotA","morning_candidates","garbage_hotspots","garbage_routes","garbage_upstream-f","garbage_stops","garbage_fixed","garbage_fixed_iso-l","garbage_gap-f","commute_flow","minarea_age-f"].some(LEGEND.vis),
  html: () => {
    let h = "";
    if(LEGEND.vis("garbage_hotspots")){
      h += `<div class="lg-sub">垃圾堆頭（顏色＝類型）</div>` + Object.entries(TYPE).map(([k, c]) => LEGEND.sw(c, k, "pt")).join("");
      h += `<div class="lg-sub">證據分級（外框與大小）；圓越大通報越多</div>` + LEGEND.sw("#9E9E9E", "A 公所熱點", "pt", "border:3px solid #111") + LEGEND.sw("#9E9E9E", "B 反覆通報（≥2 筆）", "pt", "border:2px solid #fff;box-shadow:0 0 0 1px #999") + LEGEND.sw("#9E9E9E", "B 單次通報（小、半透明）", "pt", "opacity:.55;transform:scale(.7)") + LEGEND.sw("#9E9E9E", "C 新聞報導", "pt", "border:2.5px solid #FFD21F");
    }
    if(LEGEND.vis("garbage_routes")){
      const detail = typeof groupDetail !== "undefined" && groupDetail.garbage;
      if(window.GB_TIMECOLOR) h += `<div class="lg-sub">垃圾車經過時刻</div><div class="lg-ramp">${["#FDE725","#5DC863","#21908C","#3B528B","#440154"].map(c => `<i style="background:${c}"></i>`).join("")}</div><div class="lg-ramp-l"><span>15:30</span><span>17:00</span><span>18:00</span><span>19:00</span><span>20:30</span></div>`;
      else h += `<div class="lg-sub">垃圾車行經路線${detail ? "（依車次分色）" : ""}</div>` + LEGEND.sw("#2E8B57", "依清運點門牌重建（實線）", "line") + LEGEND.sw("#2E8B57", "地標名稱推估，較粗略（虛線）", "dash");
      if(LEGEND.vis("garbage_routes-xfer")) h += LEGEND.sw("#9AA1B2", "往返垃圾場或時間異常路段", "dash");
    }
    if(LEGEND.vis("garbage_hotspotA")) h += `<div class="lg-sub">公所熱點（115 年公告）</div>` + LEGEND.sw("#B71C1C", "已核實位置", "pt", "border:2px solid #B71C1C") + LEGEND.sw("#ffffff", "位置待核實", "pt", "border:2.5px solid #B71C1C");
    if(LEGEND.vis("morning_candidates")) h += LEGEND.sw("#ffffff", "早晨定點建議位置（保留 7 處＋移設 3 處情境）", "pt", "border:3px solid #00897B");
    if(LEGEND.vis("garbage_upstream-f")) h += LEGEND.sw("#5C6BC0", "所選堆頭的潛在上游來源範圍（可能路過的住戶）", "fill", "opacity:.4;border:1.5px dashed #3949AB");
    if(LEGEND.vis("garbage_stops")) h += LEGEND.sw("#2E8B57", "清運點（點選看表定時間）", "ring");
    if(LEGEND.vis("garbage_fixed")) h += LEGEND.sw("#F2A541", "早晨定點收運（06:40–08:20）", "pt", "border:2px solid #1E2F5B");
    if(LEGEND.vis("garbage_fixed_iso-l")){
      h += `<div class="lg-sub">早晨定點等時圈（沿道路網）</div>` + LEGEND.sw("#F2A541", "步行 5 分鐘", "fill", "opacity:.6") + LEGEND.sw("#F2A541", "步行 10 分鐘", "fill", "opacity:.3;border:1px solid #C77800")
        + LEGEND.sw("#8D5A00", "機車 3 分鐘", "dash") + LEGEND.sw("#8D5A00", "機車 5 分鐘", "line");
    }
    if(LEGEND.vis("commute_flow")) h += `<div class="lg-sub">通勤要道（模擬流量前 25%，越粗越多）</div>` + LEGEND.sw("#37474F", "上班、購物、出城路徑", "line", "opacity:.6");
    if(LEGEND.vis("minarea_age-f")){
      h += `<div class="lg-sub">最小統計區 65 歲以上比例（113 年 12 月）</div><div class="lg-ramp">${["#FBF3EC","#F2D7C1","#E3B38F","#C98557","#9C5A2E"].map(c => `<i style="background:${c}"></i>`).join("")}</div><div class="lg-ramp-l"><span>&lt;15</span><span>15</span><span>20</span><span>25</span><span>30%+</span></div>`;
    }
    if(LEGEND.vis("garbage_gap-f")){
      h += `<div class="lg-sub">建物至最近清運點的路網距離（中位數）</div><div class="lg-ramp">${["#EEEAF5","#D3CBE6","#A795CC","#7A62B0","#4B3683"].map(c => `<i style="background:${c}"></i>`).join("")}</div><div class="lg-ramp-l"><span>0</span><span>60</span><span>120</span><span>200</span><span>300 m+</span></div>`;
    }
    return h;
  }});
})();

/* 堆頭四參數圖例（scripts/32_garbage_types.py，2026-12-03 19:10） */
(() => { LEGEND.add("garbage_types", {title:"垃圾堆頭四參數", order:21, when: () => LEGEND.vis("garbage_types"),
  html: () => `<div class="lg-sub">顏色＝四個參數中分數最高者；越不透明分數越高</div>` + Object.entries(GT4).map(([k, c]) => LEGEND.sw(c, k, "pt")).join("") + LEGEND.sw("#ffffff", "黑框＝門牌、路口等精確定位", "pt", "border:1.6px solid #111") +
    `<div class="lg-note">分數是和全市道路點比較的百分位（0–1），每處堆頭同時有四個分數，點選可看全部</div>`}); })();
