/* 苗栗市地圖工作台　一般效果（第九版）
   §AI 這個檔只做計算，不碰介面：每個工具輸入 GeoJSON 圖徵與參數，輸出 {gj, name, style, summary, table, read}。
   介面（選單、參數視窗、子圖層）在 studio.js 的「§FX-MENU」「§FX-GEN」段。
   分組依使用者心中的問題：遠近、多寡、聚散、供需、路線、地形與水、變化；每類分「基本」與「進階」。
   基本＝必要參數 ≤2、不需特殊欄位、結果直接看懂、誤用代價低；其餘為進階（notes/分析單-效果分組與進階分層-2026-12-10.md）。
   路網效果（可達範圍、最近距離、服務分區、路網流量）仍由 studio-iso.js 計算，這裡只登錄分組資訊。
   使用套件：Turf.js 7.5.1（MIT，web/vendor/turf.min.js）。
   建立：2026-12-10 00:30（Asia/Taipei，UTC+8） */
"use strict";
window.STUDIO_FX = (() => {
  const T = window.turf;
  const GROUPS = [
    {id:"near",   label:"遠近",     q:"離多遠？走得到嗎？"},
    {id:"count",  label:"多寡",     q:"這裡有多少？哪裡多、哪裡少？"},
    {id:"spread", label:"聚散",     q:"是成群還是分散？"},
    {id:"supply", label:"供需",     q:"夠不夠用？"},
    {id:"route",  label:"路線",     q:"人會走哪些路？"},
    {id:"water",  label:"地形與水", q:"水往哪裡流？"},
    {id:"change", label:"變化",     q:"不同方案差在哪？"}
  ];

  /* ---------- 小工具 ---------- */
  const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
  const fmt = n => Number(n).toLocaleString("zh-TW");
  const nameOf = (p, k) => p.name ?? p.VILLNAME ?? p.key ?? p.stop ?? `第 ${k + 1} 筆`;
  const ptsOnly = feats => feats.filter(f => f.geometry && f.geometry.type === "Point");
  const fc = features => ({type:"FeatureCollection", features});
  const M_LAT = 110574, mLon = lat => 111320 * Math.cos(lat * Math.PI / 180);
  function dist(a, b){ const k = mLon((a[1] + b[1]) / 2); return Math.hypot((a[0] - b[0]) * k, (a[1] - b[1]) * M_LAT); }
  function bboxOf(f){ return f.bbox || (f.bbox = T.bbox(f)); }
  // 落在面內的門牌人口（先比外框再判斷）
  function popIn(poly, POP){
    const [x0, y0, x1, y1] = bboxOf(poly); let p = 0, kid = 0, old = 0;
    for(let i = 0; i < POP.lon.length; i++){ const x = POP.lon[i], y = POP.lat[i]; if(x < x0 || x > x1 || y < y0 || y > y1) continue;
      if(T.booleanPointInPolygon([x, y], poly)){ p += POP.pop[i]; kid += POP.kid[i]; old += POP.old[i]; } }
    return {pop:Math.round(p), kid:Math.round(kid), old:Math.round(old)};
  }
  const popTotal = POP => POP.pop.reduce((a, b) => a + b, 0);
  // 點分配到面：回傳每個面的點索引
  function assign(points, polys){
    const out = polys.map(() => []);
    polys.forEach(bboxOf);
    points.forEach((f, k) => { const c = f.geometry.coordinates;
      for(let j = 0; j < polys.length; j++){ const b = polys[j].bbox; if(c[0] < b[0] || c[0] > b[2] || c[1] < b[1] || c[1] > b[3]) continue; if(T.booleanPointInPolygon(c, polys[j])){ out[j].push(k); break; } } });
    return out;
  }
  function inCity(c, VIL){ return VIL.features.some(v => { const b = bboxOf(v); return c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3] && T.booleanPointInPolygon(c, v); }); }
  function hexes(cellM, VIL, keepAll){
    const bb = T.bbox(VIL), g = T.hexGrid(bb, cellM / 1000, {units:"kilometers"});
    return keepAll ? g.features : g.features.filter(h => inCity(T.centroid(h).geometry.coordinates, VIL));
  }
  // 共用邊界的相鄰關係（Queen：共用任一頂點）；座標取 6 位小數比對
  function neighbors(polys){
    const idx = new Map(), nb = polys.map(() => new Set());
    polys.forEach((f, i) => T.coordEach(f, c => { const k = c[0].toFixed(5) + "," + c[1].toFixed(5); if(!idx.has(k)) idx.set(k, new Set()); idx.get(k).add(i); }));
    idx.forEach(s => { const a = [...s]; for(const i of a) for(const j of a) if(i !== j) nb[i].add(j); });
    return nb.map(s => [...s]);
  }
  // Getis-Ord Gi*（二元權重，含自身）
  function giStar(x, nb){
    const n = x.length, mean = x.reduce((a, b) => a + b, 0) / n, s = Math.sqrt(x.reduce((a, b) => a + b * b, 0) / n - mean * mean) || 1e-9;
    return x.map((_, i) => { const w = [i, ...nb[i]], W = w.length, sx = w.reduce((a, j) => a + x[j], 0);
      const den = s * Math.sqrt((n * W - W * W) / (n - 1)); return den > 0 ? (sx - mean * W) / den : 0; });
  }
  function giClass(z){ return z >= 2.58 ? "熱點（99%）" : z >= 1.96 ? "熱點（95%）" : z >= 1.65 ? "熱點（90%）" : z <= -2.58 ? "冷點（99%）" : z <= -1.96 ? "冷點（95%）" : z <= -1.65 ? "冷點（90%）" : "不顯著"; }
  // 亂數（可重現）
  function rng(seed){ let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* ---------- 工具登錄表 §FX-REGISTRY ----------
     group：所屬大類；tier：basic／adv；engine：turf（本檔計算）、net（studio-iso）、ui（介面動作）
     in：可套用的圖層幾何；params：參數（k、label、type：number／select／area／field／catfield／text、def、unit） */
  const TOOLS = {
    // 遠近
    buffer:{ex:"公園周邊 300 公尺住了多少長者", pro:"緩衝區", group:"near", tier:"basic", engine:"turf", label:"周邊範圍", q:"周邊 N 公尺內有多少人？", in:["point","line","fill"], out:"fill",
      params:[{k:"dist", label:"距離", type:"number", def:300, min:10, max:3000, unit:"公尺"}, {k:"merge", label:"重疊的範圍", type:"select", def:"merge", opts:[["merge","合併成一塊"],["each","每一筆各自一塊"]]}],
      read:"以直線距離畫出的範圍，不考慮道路與河川阻隔；要看實際走得到的範圍，請用「走得到的範圍」。人口為門牌推估。"},
    rings:{ex:"距離公園 100、200、300 公尺各有多少人", pro:"多重環域", group:"near", tier:"adv", engine:"turf", label:"多重環帶", q:"距離越遠，人口怎麼變化？", in:["point","line","fill"], out:"fill",
      params:[{k:"dists", label:"環帶距離", type:"text", def:"100,200,300", unit:"公尺，以逗號分隔"}],
      read:"由內往外的同心環帶，各環只計算自己這一圈。適合看降溫、噪音、店家這類隨距離衰減的現象；環帶為直線距離。"},
    iso:{ex:"從公園走 10 分鐘到得了哪裡", pro:"等時圈", group:"near", tier:"basic", engine:"net", label:"走得到的範圍", q:"幾分鐘內走得到哪裡？", in:["point"], read:"沿路網計算，速度為固定假設值。"},
    nearest:{ex:"哪裡的人離最近的公園最遠", pro:"最近設施距離", group:"near", tier:"basic", engine:"net", label:"離最近的有多遠", q:"每個位置到最近一處要幾分鐘？", in:["point"], read:"沿路網計算到最近一處的時間。"},
    // 多寡
    aggregate:{ex:"各里有幾家早餐店、每千人幾家", pro:"空間彙整（點數統計）", group:"count", tier:"basic", engine:"turf", label:"範圍裡有多少", q:"每個範圍裡有幾處、幾個人？", in:["point","fill"], out:"fill",
      params:[{k:"area", label:"依哪個範圍", type:"area", def:"villages"}, {k:"field", label:"另外加總的數值欄位", type:"field", def:""}],
      read:"點圖層：點落在哪個範圍就算哪個範圍。面圖層：直接統計每一塊面裡的人口與高齡人口。每千人處數以範圍內的門牌推估人口計算；範圍太小或人口很少時，比例會很不穩定。換一種範圍單位，結果可能不同。"},
    hex:{ex:"用 150 公尺的格子看哪一帶店家最多", pro:"六角網格", group:"count", tier:"basic", engine:"turf", label:"分布格網", q:"用同樣大小的格子看，哪裡多？", in:["point"], out:"fill",
      params:[{k:"cell", label:"格子大小（邊長）", type:"select", def:"150", opts:[["100","100 公尺"],["150","150 公尺"],["250","250 公尺"],["400","400 公尺"]]}],
      read:"六角格大小相同，可以公平比較各處的多寡。格子越小越細，但每格點數少時容易受個別點影響。只顯示有點的格子。"},
    kde:{ex:"宮廟最密集的區域在哪", pro:"核密度估計", group:"count", tier:"adv", engine:"turf", label:"密度面", q:"連續來看，哪裡最密？", in:["point"], out:"fill",
      params:[{k:"bw", label:"搜尋半徑", type:"number", def:300, min:50, max:2000, unit:"公尺"}, {k:"field", label:"權重欄位（可不選）", type:"field", def:""}],
      read:"核密度估計：每個點向周邊擴散影響力，距離越遠越弱，疊加成連續的密度面。搜尋半徑決定平滑程度；分五級，以分位數切分。"},
    diversity:{ex:"各里的店家類型是否多元", pro:"Shannon 多樣性、位置商數", group:"count", tier:"adv", engine:"turf", label:"組成與多樣性", q:"每個範圍的類別組成是否多元？某一類是否特別集中？", in:["point"], out:"fill",
      params:[{k:"area", label:"依哪個範圍", type:"area", def:"villages"}, {k:"cfield", label:"類別欄位", type:"catfield", def:""}, {k:"target", label:"位置商數要看哪一類（可不填）", type:"text", def:""}],
      read:"多樣性為 Shannon 指數，類別越多且越平均越高。位置商數＝該範圍內這一類的比例 ÷ 全市這一類的比例，大於 1 表示比全市集中；點數少於 5 的範圍不計算位置商數。"},
    street:{ex:"哪幾條街早餐店最密，算不算一條早餐街", pro:"沿街密度（線性密度）", group:"count", tier:"basic", engine:"turf", label:"沿街密度", q:"沿著哪幾條街特別多？", in:["point"], out:"line",
      params:[{k:"dist", label:"離街道幾公尺內算這條街", type:"number", def:40, min:10, max:150, unit:"公尺"}, {k:"axis", label:"每公里幾處以上算「軸線」", type:"number", def:4, min:1, max:50, unit:"處"}],
      read:"同名道路合併成一條街（OSM 有名稱的主要道路到巷弄，市界內總長 0.3 公里以上，共 115 條）。點離街道中心線在設定距離內就算這條街；交叉路口的點會同時算進兩條街。每公里處數＝處數 ÷ 街道長度；至少 3 處且達到軸線門檻的街標為「軸線」。短街容易因一兩處就變高，請一起看處數。"},
    dbscan:{ex:"早餐店是否成群聚在幾條街", pro:"DBSCAN 分群", group:"spread", tier:"basic", engine:"turf", label:"找出成群的點", q:"哪些點聚成一群？", in:["point"], out:"fill",
      params:[{k:"dist", label:"相距幾公尺內算同一群", type:"number", def:120, min:10, max:1000, unit:"公尺"}, {k:"min", label:"至少幾處才算一群", type:"number", def:3, min:2, max:50, unit:"處"}],
      read:"DBSCAN 分群：一個點在距離內有足夠多的鄰居就成群，鄰居的鄰居也算同一群。外框是群內點的最小範圍（另外向外 20 公尺）。距離設定會明顯影響結果，建議試兩三種距離。"},
    hotspot:{ex:"垃圾堆頭的熱區是否顯著", pro:"Getis-Ord Gi* 熱點分析", group:"spread", tier:"adv", engine:"turf", label:"熱點與冷點", q:"多寡的差異是否顯著，而不是巧合？", in:["point","fill"], out:"fill",
      params:[{k:"cell", label:"點圖層的格子大小", type:"select", def:"250", opts:[["150","150 公尺"],["250","250 公尺"],["400","400 公尺"]]}, {k:"field", label:"面圖層的數值欄位", type:"field", def:""}],
      read:"Getis-Ord Gi*：比較每一格與鄰近格子合計，是否明顯高於（熱點）或低於（冷點）全區平均。點圖層先依六角格計數（含零），面圖層以相鄰（共用頂點）為鄰居。只顯示熱點與冷點；格子數少於 30 時判定不穩定。"},
    nni:{ex:"宮廟整體是聚集還是分散", pro:"最近鄰指數", group:"spread", tier:"adv", engine:"turf", label:"全區聚集程度", q:"整體來說，是聚集、隨機還是分散？", in:["point"], out:"point",
      params:[],
      read:"最近鄰指數：實際的平均最近距離 ÷ 隨機分布時的期望距離。小於 1 為聚集、接近 1 為隨機、大於 1 為分散；z 值絕對值大於 1.96 才算顯著。研究範圍為苗栗市 28 里的總面積。"},
    lisa:{ex:"高齡比例高的里是否相鄰", pro:"Local Moran's I", group:"spread", tier:"adv", engine:"turf", label:"局部聚集（高高、低低）", q:"高值是否和高值相鄰？", in:["fill"], out:"fill",
      params:[{k:"field", label:"數值欄位", type:"field", def:""}],
      read:"Local Moran's I：高值被高值包圍為「高高」，低值被低值包圍為「低低」；「高低」「低高」為異常值。以 199 次隨機排列檢定，p < 0.05 才標示。鄰居為共用頂點的面。"},
    // 供需
    zone:{ex:"每座公園要服務多少人", pro:"服務分區", group:"supply", tier:"basic", engine:"net", label:"每處服務多少人", q:"每一處負責哪些人、各要服務多少人？", in:["point"], read:"每戶歸給走得最快的一處。"},
    share:{ex:"每座公園的可用面積分給走得到的人，每個地方每人分到幾平方公尺", pro:"兩步移動搜尋法（E2SFCA，等時圈分段加權）", group:"supply", tier:"basic", engine:"net", label:"每人分到多少面積", q:"把每一處的可用面積，分給走得到的人，各地每人分到多少？", in:["point"],
      read:"第一步：每一處分別畫等時圈，圈內人口依時間分段加權（預設 5／10／15 分鐘權重 1、0.68、0.22，依 Luo 與 Qi 2009 的高斯衰減），可用面積 ÷ 加權人口＝這一處每人分到的面積。第二步：每個位置把走得到的各處份額依同樣權重加總。一個人可同時分到好幾處；大公園的面積會被周邊人口攤薄。可用面積＝面積欄位 × 可用比例，人口為門牌推估。"},
    addone:{ex:"再設一處早晨定點，放哪裡能多照顧最多人", pro:"選址建議（最大涵蓋，貪婪法）", group:"supply", tier:"basic", engine:"net", label:"再設一處放哪裡", q:"保留現有的點，再加一處要放哪裡，才能多照顧最多人？", in:["point"],
      read:"候選位置是步行路網上三岔以上的路口（60 公尺內只留一處，約兩三千處）。先算現有點位在設定分鐘內已涵蓋的人口，再找出新增涵蓋人口最多的路口；要多處時依序挑選，每挑一處就扣掉已涵蓋的人。人口為門牌推估。候選點只代表路網上的位置，沒有考慮土地權屬、路寬與鄰里意願，結果供認識與討論，不是設置建議。挑好後可再用「走得到的範圍」畫出範圍。"},
    // 路線
    flow:{ex:"走去公園最常經過哪些路段", pro:"路網流量", group:"route", tier:"basic", engine:"net", label:"路網流量", q:"人會走哪些路？", in:["point"], read:"每戶沿最短路徑走到最近一處，疊加各路段人次。"},
    // 地形與水
    trace:{ex:"這段水圳的上游從哪裡來", pro:"網路追溯", group:"water", tier:"basic", engine:"turf", label:"上下游追溯", q:"這段水從哪裡來、流到哪裡去？", in:["line"], out:"line", pick:true,
      params:[{k:"dir", label:"追溯方向", type:"select", def:"both", opts:[["both","上游與下游"],["up","只看上游"],["down","只看下游"]]}, {k:"tol", label:"接合容許距離", type:"number", def:6, min:1, max:30, unit:"公尺"}],
      read:"依線段的數化方向判斷流向（OSM 規範為順流方向）。一段的終點在另一段起點或線上「接合容許距離」內，就視為流進那一段。圳路常有分合與環路，數化方向錯誤的段落會使追溯中斷，請對照現地資料。"},
    strahler:{ex:"哪些是主流、哪些是支流", pro:"Strahler 河道分級", group:"water", tier:"adv", engine:"turf", label:"河道分級（Strahler）", q:"哪些是主流、哪些是支流？", in:["line"], out:"line",
      params:[{k:"tol", label:"接合容許距離", type:"number", def:6, min:1, max:30, unit:"公尺"}],
      read:"Strahler 分級：最上游的線段為 1 級，兩條同級的水路匯流後升一級。依數化方向判斷流向；環狀或方向矛盾的段落標為「無法判定」。"},
    // 變化
    compare:{ex:"現況和新增公園的方案差在哪", pro:"方案比對", group:"change", tier:"basic", engine:"ui", label:"方案比對", q:"兩個圖層左右對照", in:["point","line","fill"], read:"左右滑桿對照兩個圖層。"}
  };

  /* ---------- 計算 §FX-COMPUTE ---------- */
  const RUN = {};
  RUN.buffer = async ({feats, params, data}) => {
    const {POP} = await data(), d = Math.max(10, +params.dist || 300);
    let polys = feats.map((f, k) => { const b = T.buffer(f, d / 1000, {units:"kilometers", steps:16}); if(b) b.properties = {名稱:nameOf(f.properties, k)}; return b; }).filter(Boolean);
    if(params.merge !== "each" && polys.length > 1){ try{ const u = T.union(fc(polys)); polys = u ? T.flatten(u).features.map((p, k) => ({...p, properties:{名稱:`範圍 ${k + 1}`}})) : polys; }catch(e){} }
    const tot = popTotal(POP);
    polys.forEach(p => { const r = popIn(p, POP); Object.assign(p.properties, {"距離（m）":d, "面積（公頃）":r1(T.area(p) / 1e4), 人口:r.pop, "65 歲以上":r.old, "0–14 歲":r.kid}); });
    const sum = polys.reduce((a, p) => a + p.properties.人口, 0);
    return {gj:fc(polys), name:`周邊 ${d} 公尺`, style:{mode:"single", opacity:.35, strokeWidth:1.5}, summary:[["範圍數", polys.length], ["範圍內人口", `${fmt(sum)} 人（全市 ${r1(sum / tot * 100)}%）`]],
      table:{head:["範圍", "人口", "65 歲以上"], rows:polys.slice().sort((a, b) => b.properties.人口 - a.properties.人口).slice(0, 30).map(p => [p.properties.名稱, fmt(p.properties.人口), fmt(p.properties["65 歲以上"])])}};
  };
  RUN.rings = async ({feats, params, data}) => {
    const {POP} = await data();
    const ds = [...new Set(String(params.dists || "").split(/[,，、\s]+/).map(Number).filter(v => v > 0 && v <= 5000))].sort((a, b) => a - b).slice(0, 6);
    if(!ds.length) throw new Error("請輸入至少一個距離，例如 100,200,300。");
    const disk = d => { const ps = feats.map(f => T.buffer(f, d / 1000, {units:"kilometers", steps:16})).filter(Boolean); return ps.length > 1 ? T.union(fc(ps)) : ps[0]; };
    const disks = ds.map(disk), out = [];
    disks.forEach((D, k) => { let ring = k ? T.difference(fc([D, disks[k - 1]])) : D; if(!ring) return; const r = popIn(ring, POP);
      out.push({...ring, properties:{環帶:`${k ? ds[k - 1] : 0}–${ds[k]} m`, "外緣（m）":ds[k], "面積（公頃）":r1(T.area(ring) / 1e4), 人口:r.pop, "每公頃人口":r1(r.pop / (T.area(ring) / 1e4)), "65 歲以上":r.old}}); });
    return {gj:fc(out.reverse()), name:`環帶 ${ds.join("／")} 公尺`, style:{mode:"numeric", field:"每公頃人口", opacity:.55, strokeWidth:1, stroke:"#FFFFFF"},
      summary:[["環帶數", out.length]], table:{head:["環帶", "人口", "每公頃"], rows:out.slice().reverse().map(p => [p.properties.環帶, fmt(p.properties.人口), p.properties.每公頃人口])}};
  };
  RUN.aggregate = async ({feats, params, data, area, geom}) => {
    if(geom === "fill"){ const {POP} = await data(), tot = popTotal(POP);
      const polys = feats.filter(f => /Polygon/.test(f.geometry?.type)).map((f, k) => { const p = {type:"Feature", geometry:f.geometry, properties:{範圍:nameOf(f.properties, k)}}, r = popIn(p, POP), ha = T.area(p) / 1e4;
        Object.assign(p.properties, {人口:r.pop, "65 歲以上":r.old, "高齡比例（%）":r.pop ? r1(r.old / r.pop * 100) : null, "0–14 歲":r.kid, "面積（公頃）":r1(ha), 每公頃人口:ha ? r1(r.pop / ha) : null}); return p; });
      const sum = polys.reduce((a, p) => a + p.properties.人口, 0);
      return {gj:fc(polys), name:"範圍裡有多少人", style:{mode:"numeric", field:"人口", opacity:.55, strokeWidth:1, stroke:"#FFFFFF"}, summary:[["範圍數", polys.length], ["合計人口", `${fmt(sum)} 人（全市 ${r1(sum / tot * 100)}%）`]],
        table:{head:["範圍", "人口", "高齡比例"], rows:polys.slice().sort((a, b) => b.properties.人口 - a.properties.人口).slice(0, 40).map(p => [p.properties.範圍, fmt(p.properties.人口), (p.properties["高齡比例（%）"] ?? "—") + "%"])}};
    }
    const {POP} = await data(), pts = ptsOnly(feats), A = await area(params.area), fld = params.field;
    const polys = A.features.filter(f => /Polygon/.test(f.geometry?.type)).map((f, k) => ({type:"Feature", geometry:f.geometry, properties:{範圍:nameOf(f.properties, k)}}));
    if(!polys.length) throw new Error("選擇的範圍圖層沒有面。");
    const hit = assign(pts, polys);
    polys.forEach((p, j) => { const r = popIn(p, POP), n = hit[j].length;
      Object.assign(p.properties, {處數:n, 人口:r.pop, 每千人處數:r.pop ? r2(n / r.pop * 1000) : null, "面積（公頃）":r1(T.area(p) / 1e4)});
      if(fld){ const v = hit[j].map(k => +pts[k].properties[fld]).filter(isFinite); p.properties[`${fld} 加總`] = r1(v.reduce((a, b) => a + b, 0)); p.properties[`${fld} 平均`] = v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null; } });
    const inside = hit.reduce((a, h) => a + h.length, 0);
    return {gj:fc(polys), name:`範圍裡有多少（${A.label}）`, style:{mode:"numeric", field:"處數", opacity:.6, strokeWidth:1, stroke:"#FFFFFF"},
      summary:[["範圍單位", A.label], ["落在範圍內", `${fmt(inside)} / ${fmt(pts.length)} 處`]],
      table:{head:["範圍", "處數", "每千人"], rows:polys.slice().sort((a, b) => b.properties.處數 - a.properties.處數).slice(0, 40).map(p => [p.properties.範圍, p.properties.處數, p.properties.每千人處數 ?? "—"])}};
  };
  // 沿街密度：街道底圖由 scripts/38_streets_export.py 產生
  let streetsP = null;
  RUN.street = async ({feats, params}) => {
    if(!streetsP) streetsP = fetch("data/geo/_streets.geojson").then(r => { if(!r.ok) throw new Error("街道底圖讀取失敗"); return r.json(); });
    const S = (await streetsP).features, pts = ptsOnly(feats), D = Math.max(1, +params.dist || 40), AX = Math.max(1, +params.axis || 4);
    const out = S.map(f => { const g = f.geometry, parts = g.type === "LineString" ? [g.coordinates] : g.coordinates, [x0, y0, x1, y1] = T.bbox(f);
      const lat = (y0 + y1) / 2, ex = D / mLon(lat), ey = D / M_LAT;
      const n = pts.filter(p => { const [x, y] = p.geometry.coordinates; if(x < x0 - ex || x > x1 + ex || y < y0 - ey || y > y1 + ey) return false;
        return parts.some(c => c.length > 1 && T.pointToLineDistance(p.geometry.coordinates, T.lineString(c), {units:"kilometers"}) * 1000 <= D); }).length;
      const km = +f.properties.km, rate = km ? r1(n / km) : 0;
      return {type:"Feature", geometry:g, properties:{街道:f.properties.name, 處數:n, "長度（km）":r2(km), 每公里處數:rate, 分類:n >= 3 && rate >= AX ? "軸線" : n >= 1 ? "有分布" : "沒有"}}; });
    const ax = out.filter(f => f.properties.分類 === "軸線");
    return {gj:fc(out.filter(f => f.properties.處數 > 0)), name:`沿街密度（${D} 公尺內）`, style:{mode:"category", field:"分類", opacity:.95, width:4},
      summary:[["有分布的街", `${out.filter(f => f.properties.處數 > 0).length} / ${out.length} 條`], ["軸線", `${ax.length} 條，合計 ${r1(ax.reduce((a, f) => a + f.properties["長度（km）"], 0))} 公里`]],
      table:{head:["街道", "處數", "每公里"], rows:out.slice().sort((a, b) => b.properties.每公里處數 - a.properties.每公里處數).filter(f => f.properties.處數 > 0).slice(0, 40).map(f => [f.properties.街道, f.properties.處數, f.properties.每公里處數])}};
  };
  RUN.hex = async ({feats, params, data}) => {
    const {VIL} = await data(), pts = ptsOnly(feats), cell = +params.cell || 150;
    const H = hexes(cell, VIL, true), hit = assign(pts, H);
    const out = H.map((h, j) => ({...h, properties:{處數:hit[j].length}})).filter(h => h.properties.處數 > 0);
    const mx = out.reduce((a, h) => Math.max(a, h.properties.處數), 0);
    return {gj:fc(out), name:`分布格網（${cell} 公尺）`, style:{mode:"numeric", field:"處數", opacity:.7, strokeWidth:.5, stroke:"#FFFFFF"},
      summary:[["有點的格子", fmt(out.length)], ["單格最多", `${mx} 處`], ["格子邊長", `${cell} 公尺`]]};
  };
  RUN.kde = async ({feats, params, data}) => {
    const {VIL} = await data(), pts = ptsOnly(feats), h = Math.max(50, +params.bw || 300), fld = params.field;
    if(pts.length < 3) throw new Error("點太少，至少需要 3 處。");
    const cell = pts.length > 1500 ? 100 : 60, bb = T.bbox(VIL), lat0 = (bb[1] + bb[3]) / 2, k = mLon(lat0);
    const grid = T.pointGrid(bb, cell / 1000, {units:"kilometers"}), P = pts.map(f => [f.geometry.coordinates, fld ? (+f.properties[fld] || 0) : 1]);
    const c0 = 3 / (Math.PI * h * h) * 1e6; // 每平方公里
    grid.features.forEach(g => { const [x, y] = g.geometry.coordinates; let z = 0;
      for(const [c, w] of P){ const dx = (c[0] - x) * k, dy = (c[1] - y) * M_LAT; if(Math.abs(dx) > h || Math.abs(dy) > h) continue; const d2 = (dx * dx + dy * dy) / (h * h); if(d2 < 1) z += w * c0 * (1 - d2) * (1 - d2); }
      g.properties = {z}; });
    const nz = grid.features.map(g => g.properties.z).filter(z => z > 0).sort((a, b) => a - b);
    if(!nz.length) throw new Error("沒有算出密度，請加大搜尋半徑。");
    const q = j => nz[Math.min(nz.length - 1, Math.floor(nz.length * j))], brk = [...new Set([nz[0] * .5, q(.2), q(.4), q(.6), q(.8), nz[nz.length - 1] * 1.0001])].sort((a, b) => a - b);
    const bands = T.isobands(grid, brk, {zProperty:"z"});
    const out = bands.features.filter(f => f.geometry.coordinates.length).map((f, j) => ({...f, properties:{等級:j + 1, "密度（每平方公里）":`${r1(brk[j])}–${r1(brk[j + 1])}`}}));
    return {gj:fc(out), name:`密度面（半徑 ${h} 公尺）`, style:{mode:"numeric", field:"等級", opacity:.62, strokeWidth:0, stroke:"#FFFFFF"},
      summary:[["點數", fmt(pts.length)], ["搜尋半徑", `${h} 公尺`], ["最高密度", `每平方公里約 ${r1(nz[nz.length - 1])}${fld ? "（加權）" : " 處"}`]]};
  };
  RUN.diversity = async ({feats, params, data, area}) => {
    const {POP} = await data(), pts = ptsOnly(feats), cf = params.cfield, tgt = String(params.target || "").trim();
    if(!cf) throw new Error("請選擇類別欄位。");
    const A = await area(params.area), polys = A.features.filter(f => /Polygon/.test(f.geometry?.type)).map((f, k) => ({type:"Feature", geometry:f.geometry, properties:{範圍:nameOf(f.properties, k)}}));
    const hit = assign(pts, polys), all = pts.length, allT = tgt ? pts.filter(f => String(f.properties[cf]) === tgt).length : 0;
    polys.forEach((p, j) => { const cnt = {}; hit[j].forEach(k => { const v = String(pts[k].properties[cf] ?? "（空白）"); cnt[v] = (cnt[v] || 0) + 1; });
      const n = hit[j].length, H = n ? -Object.values(cnt).reduce((a, c) => a + c / n * Math.log(c / n), 0) : 0, top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
      Object.assign(p.properties, {處數:n, 類別數:Object.keys(cnt).length, 多樣性:r2(H), 最多的類別:top ? `${top[0]}（${top[1]}）` : "—"});
      if(tgt) p.properties[`位置商數：${tgt}`] = n >= 5 && allT ? r2(((cnt[tgt] || 0) / n) / (allT / all)) : null; });
    return {gj:fc(polys), name:`組成與多樣性（${A.label}）`, style:{mode:"numeric", field:tgt ? `位置商數：${tgt}` : "多樣性", opacity:.6, strokeWidth:1, stroke:"#FFFFFF"},
      summary:[["類別欄位", cf], ["全市類別數", new Set(pts.map(f => String(f.properties[cf]))).size], ...(tgt ? [["全市「" + tgt + "」比例", `${r1(allT / all * 100)}%`]] : [])],
      table:{head:["範圍", "處數", "多樣性", ...(tgt ? ["位置商數"] : [])], rows:polys.slice().sort((a, b) => b.properties.多樣性 - a.properties.多樣性).slice(0, 40).map(p => [p.properties.範圍, p.properties.處數, p.properties.多樣性, ...(tgt ? [p.properties[`位置商數：${tgt}`] ?? "—"] : [])])}};
  };
  RUN.dbscan = async ({feats, params}) => {
    const pts = ptsOnly(feats), d = Math.max(10, +params.dist || 120), mn = Math.max(2, +params.min || 3);
    const cl = T.clustersDbscan(fc(pts.map(f => T.point(f.geometry.coordinates, {...f.properties}))), d / 1000, {units:"kilometers", minPoints:mn});
    const groups = new Map(); let noise = 0;
    cl.features.forEach(f => { if(f.properties.dbscan === "noise" || f.properties.cluster == null){ noise++; return; } const c = f.properties.cluster; if(!groups.has(c)) groups.set(c, []); groups.get(c).push(f); });
    const out = [...groups.values()].sort((a, b) => b.length - a.length).map((g, k) => {
      const hull = g.length >= 3 ? T.convex(fc(g)) : null, base = hull || T.buffer(fc(g).features[0], .001, {units:"kilometers"});
      const poly = T.buffer(base, .02, {units:"kilometers", steps:8});
      return {...poly, properties:{群:`第 ${k + 1} 群`, 處數:g.length, 範例:g.slice(0, 3).map((f, j) => nameOf(f.properties, j)).join("、")}};
    });
    return {gj:fc(out), name:`成群的點（${d} 公尺、至少 ${mn} 處）`, style:{mode:"numeric", field:"處數", opacity:.45, strokeWidth:1.5, stroke:"#B93A2E"},
      summary:[["群數", out.length], ["成群的點", `${fmt(pts.length - noise)} 處`], ["未成群", `${fmt(noise)} 處`]],
      table:{head:["群", "處數", "範例"], rows:out.slice(0, 30).map(p => [p.properties.群, p.properties.處數, p.properties.範例])}};
  };
  RUN.hotspot = async ({feats, params, data, geom}) => {
    const {VIL} = await data(); let polys, x;
    if(geom === "point"){ const cell = +params.cell || 250, H = hexes(cell, VIL, false), hit = assign(ptsOnly(feats), H); polys = H.map((h, j) => ({...h, properties:{處數:hit[j].length}})); x = polys.map(p => p.properties.處數); }
    else { const fld = params.field; if(!fld) throw new Error("面圖層請選擇數值欄位。");
      polys = feats.filter(f => /Polygon/.test(f.geometry?.type)).map((f, k) => ({type:"Feature", geometry:f.geometry, properties:{範圍:nameOf(f.properties, k), [fld]:+f.properties[fld]}})).filter(p => isFinite(p.properties[fld])); x = polys.map(p => p.properties[fld]); }
    if(polys.length < 8) throw new Error("單位太少（少於 8 個），無法判定熱點。");
    const z = giStar(x, neighbors(polys));
    polys.forEach((p, i) => { p.properties["Gi* z 值"] = r2(z[i]); p.properties.熱冷點 = giClass(z[i]); });
    const show = polys.filter(p => p.properties.熱冷點 !== "不顯著"), hot = show.filter(p => p.properties.熱冷點.startsWith("熱")).length;
    return {gj:fc(show), name:`熱點與冷點${geom === "point" ? `（${params.cell || 250} 公尺格）` : ""}`, style:{mode:"category", field:"熱冷點", opacity:.65, strokeWidth:.5, stroke:"#FFFFFF"},
      summary:[["分析單位", `${fmt(polys.length)} 個`], ["熱點", `${hot} 個`], ["冷點", `${show.length - hot} 個`], ...(polys.length < 30 ? [["提醒", "單位少於 30 個，判定不穩定"]] : [])]};
  };
  RUN.nni = async ({feats, data}) => {
    const {VIL} = await data(), pts = ptsOnly(feats), n = pts.length;
    if(n < 5) throw new Error("點太少，至少需要 5 處。");
    const C = pts.map(f => f.geometry.coordinates), d = C.map((c, i) => { let m = Infinity; for(let j = 0; j < n; j++) if(j !== i){ const v = dist(c, C[j]); if(v < m) m = v; } return m; });
    const A = VIL.features.reduce((a, v) => a + T.area(v), 0), obs = d.reduce((a, b) => a + b, 0) / n, exp = .5 / Math.sqrt(n / A), se = .26136 / Math.sqrt(n * n / A);
    const R = obs / exp, z = (obs - exp) / se, word = Math.abs(z) < 1.96 ? "接近隨機（不顯著）" : R < 1 ? "顯著聚集" : "顯著分散";
    const out = pts.map((f, i) => ({type:"Feature", geometry:f.geometry, properties:{名稱:nameOf(f.properties, i), "最近鄰距離（m）":Math.round(d[i])}}));
    return {gj:fc(out), name:`全區聚集程度：${word}`, style:{mode:"single", color:"#4D8A68", size:10, strokeWidth:1, stroke:"#FFFFFF", opacity:1, icon:"none"},
      summary:[["最近鄰指數", r2(R)], ["z 值", r2(z)], ["判讀", word], ["平均最近距離", `${Math.round(obs)} 公尺（隨機時約 ${Math.round(exp)} 公尺）`]]};
  };
  RUN.lisa = async ({feats, params}) => {
    const fld = params.field; if(!fld) throw new Error("請選擇數值欄位。");
    const polys = feats.filter(f => /Polygon/.test(f.geometry?.type)).map((f, k) => ({type:"Feature", geometry:f.geometry, properties:{範圍:nameOf(f.properties, k), [fld]:+f.properties[fld]}})).filter(p => isFinite(p.properties[fld]));
    const n = polys.length; if(n < 8) throw new Error("單位太少（少於 8 個）。");
    const nb = neighbors(polys), x = polys.map(p => p.properties[fld]), mean = x.reduce((a, b) => a + b, 0) / n, zv = x.map(v => v - mean), m2 = zv.reduce((a, b) => a + b * b, 0) / n || 1e-9;
    const lag = (arr, i) => nb[i].length ? nb[i].reduce((a, j) => a + arr[j], 0) / nb[i].length : 0;
    const I = zv.map((v, i) => v / m2 * lag(zv, i)), R = rng(20261210), idx = [...Array(n).keys()];
    let S0 = 0, num = 0; zv.forEach((v, i) => { nb[i].forEach(j => { num += v * zv[j] / nb[i].length; S0 += 1 / nb[i].length; }); });
    const gI = n / S0 * num / (n * m2);
    polys.forEach((p, i) => {
      let ge = 0; const k = nb[i].length;
      for(let r = 0; r < 199; r++){ const pool = idx.filter(j => j !== i); for(let a = 0; a < k; a++){ const b = a + Math.floor(R() * (pool.length - a)); [pool[a], pool[b]] = [pool[b], pool[a]]; }
        const l = k ? pool.slice(0, k).reduce((s, j) => s + zv[j], 0) / k : 0; if(Math.abs(zv[i] / m2 * l) >= Math.abs(I[i])) ge++; }
      const pv = (ge + 1) / 200, hi = zv[i] > 0, lhi = lag(zv, i) > 0;
      p.properties["Local I"] = r2(I[i]); p.properties.p值 = r2(pv);
      p.properties.聚集型態 = pv >= .05 || !k ? "不顯著" : hi && lhi ? "高高" : !hi && !lhi ? "低低" : hi ? "高低（異常）" : "低高（異常）"; });
    const cnt = t => polys.filter(p => p.properties.聚集型態 === t).length;
    return {gj:fc(polys), name:`局部聚集：${fld}`, style:{mode:"category", field:"聚集型態", opacity:.65, strokeWidth:.8, stroke:"#FFFFFF"},
      summary:[["全區 Moran's I", r2(gI)], ["高高", cnt("高高")], ["低低", cnt("低低")], ["異常值", cnt("高低（異常）") + cnt("低高（異常）")]]};
  };
  // 水路網：依數化方向建立上下游關係（第十版：端點與 T 字接合都用容許距離，整併後的研究繪製水路也能接起來）
  function waterGraph(feats, tolM){
    const tol = Math.max(1, tolM || 6), segs = [];
    feats.forEach((f, i) => { const g = f.geometry; if(!g) return; const parts = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : null; if(!parts || !parts.length) return;
      const a = parts[0][0], b = parts[parts.length - 1][parts[parts.length - 1].length - 1]; segs.push({i, a, b, f, len:T.length(f, {units:"kilometers"}) * 1000, bb:T.bbox(f)}); });
    const lat0 = segs.length ? segs[0].a[1] : 24.56, dx = tol / mLon(lat0), dy = tol / M_LAT, cx = dx * 20, cy = dy * 20;
    const cell = (x, y) => `${Math.floor(x / cx)},${Math.floor(y / cy)}`, grid = new Map();
    segs.forEach((sg, k) => { const [x0, y0, x1, y1] = sg.bb; for(let X = Math.floor((x0 - dx) / cx); X <= Math.floor((x1 + dx) / cx); X++) for(let Y = Math.floor((y0 - dy) / cy); Y <= Math.floor((y1 + dy) / cy); Y++){ const kk = `${X},${Y}`; if(!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(k); } });
    const near = c => [...new Set(grid.get(cell(c[0], c[1])) || [])];
    const down = segs.map(() => new Set()), up = segs.map(() => new Set());
    const link = (from, to) => { if(from === to) return; down[from].add(to); up[to].add(from); };
    segs.forEach((sg, k) => {
      near(sg.b).forEach(j => { const o = segs[j]; if(j === k) return;
        if(dist(sg.b, o.a) <= tol) link(k, j);                                   // 端點接端點：流進下一段
        else if(dist(sg.b, o.b) > tol && T.pointToLineDistance(sg.b, o.f, {units:"kilometers"}) * 1000 <= tol) link(k, j); });   // 流進另一段的中間
      near(sg.a).forEach(j => { const o = segs[j]; if(j === k) return;
        if(dist(sg.a, o.a) > tol && dist(sg.a, o.b) > tol && T.pointToLineDistance(sg.a, o.f, {units:"kilometers"}) * 1000 <= tol) link(j, k); });   // 從另一段的中間分出來
    });
    return {segs, down, up};
  }
  RUN.trace = async ({feats, params, pick}) => {
    if(pick == null || !feats[pick]) throw new Error("請先在地圖上點選這個圖層的一段水路，再套用。");
    const W = waterGraph(feats, +params.tol), k0 = W.segs.findIndex(s => s.i === pick); if(k0 < 0) throw new Error("選取的線段沒有幾何。");
    const seen = new Map([[k0, {dir:"起點", d:0}]]), walk = dir => { const q = [[k0, 0]];
      while(q.length){ const [k, d] = q.shift(); (dir === "下游" ? W.down[k] : W.up[k]).forEach(n => { if(seen.has(n)) return; const nd = d + (dir === "下游" ? W.segs[k].len : W.segs[n].len); seen.set(n, {dir, d:nd}); q.push([n, nd]); }); } };
    if(params.dir !== "up") walk("下游"); if(params.dir !== "down") walk("上游");
    const out = [...seen.entries()].map(([k, v]) => { const i = W.segs[k].i; return {type:"Feature", geometry:feats[i].geometry, properties:{名稱:nameOf(feats[i].properties, i), 方向:v.dir, "距起點（m）":Math.round(v.d)}}; });
    const L = t => Math.round(out.filter(f => f.properties.方向 === t).reduce((a, f) => a + T.length(f, {units:"kilometers"}) * 1000, 0));
    return {gj:fc(out), name:`上下游追溯：${nameOf(feats[pick].properties, pick)}`, style:{mode:"category", field:"方向", opacity:.95, width:4},
      summary:[["上游", `${out.filter(f => f.properties.方向 === "上游").length} 段，${fmt(L("上游"))} 公尺`], ["下游", `${out.filter(f => f.properties.方向 === "下游").length} 段，${fmt(L("下游"))} 公尺`], ["接合容許距離", `${Math.max(1, +params.tol || 6)} 公尺`]]};
  };
  RUN.strahler = async ({feats, params}) => {
    const W = waterGraph(feats, +(params || {}).tol), n = W.segs.length, order = new Array(n).fill(0), indeg = W.up.map(u => u.size), q = [];
    indeg.forEach((d, k) => { if(d === 0){ order[k] = 1; q.push(k); } });
    const calc = j => { const ups = [...W.up[j]].filter(u => order[u]).map(u => order[u]); if(!ups.length) return 1; const mx = Math.max(...ups), c = ups.filter(v => v === mx).length; return c >= 2 ? mx + 1 : mx; };
    const drain = () => { while(q.length){ const k = q.shift(); W.down[k].forEach(j => { if(order[j]) return; indeg[j]--; if(indeg[j] === 0){ order[j] = calc(j); q.push(j); } }); } };
    drain(); let loop = 0;
    // 環狀接合（分水再合流、圳路與溪流互通）：取剩餘上游最少的一段，用已知上游定級後繼續往下推
    while(order.some(v => !v)){ let best = -1; order.forEach((v, k) => { if(!v && (best < 0 || indeg[k] < indeg[best])) best = k; }); order[best] = calc(best); loop++; q.push(best); drain(); }
    const out = W.segs.map((sg, k) => ({type:"Feature", geometry:feats[sg.i].geometry, properties:{名稱:nameOf(feats[sg.i].properties, sg.i), 級數:order[k]}}));
    const mx = Math.max(0, ...order);
    return {gj:fc(out), name:"河道分級（Strahler）", style:{mode:"category", field:"級數", opacity:.95, width:3},
      summary:[["最高級數", mx], ["已分級", `${out.length} 段`], ["環狀接合處", `${loop} 處（分水再合流，級數依已知上游推定）`]]};
  };

  async function run(key, ctx){
    const t0 = performance.now(), r = await RUN[key](ctx);
    if(!r.gj.features.length) throw new Error("沒有算出結果，請調整參數。");
    r.ms = Math.round(performance.now() - t0); r.read = TOOLS[key].read; return r;
  }
  return {GROUPS, TOOLS, run, version:"10.10"};
})();
