/* 苗圖紙（苗栗市地圖工作台）　studio（第十版之二：左側資料｜圖層、左上專案區、選址建議；第十版：左右兩面板、工具箱、右側工作區；第九版：效果七大類、串接、Turf.js）
   §AI 協作：先讀 repo 根目錄 AGENTS.md。執行中的狀態用 window.STUDIO.state()（見檔尾 §AI-API），不必截圖判讀。
   段落索引（以 grep "§名稱" 跳轉）：
     §TOKENS 設計 tokens｜§CATALOG 站上圖資目錄｜§STATE 狀態｜§STYLE 樣式→MapLibre｜§LAYERS 新增與移除
     §CARDS 圖層卡片｜§SIDE 右側細部資訊｜§FX-NET 路網效果（拖到點位）｜§FX-MENU 效果選單（七大類×基本／進階）
     §FX-GEN 一般效果參數與計算（studio-fx.js）｜§MEASURE 量測｜§TABLE 資料列｜§PROJECT 專案檔｜§AI-API 給 AI 的狀態介面
   以下為第三版以來的原始說明：
   左側每個圖層一張卡片：樣式（類別可自訂顏色、圖示、單類開關）、效果（子圖層）、項目清單。
   右側只在點選物件或設定效果時出現。設計系統：藍衫製圖。
   更新：2026-12-09 19:30（Asia/Taipei，UTC+8） */
"use strict";
(() => {
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = n => Number(n).toLocaleString("zh-TW");

/* ---------- 設計 tokens（藍衫製圖） §TOKENS ---------- */
const T = {
  ink:"#2A2825", ink2:"#5A564F", ink3:"#77726A", surface:"#FFFFFF", rule:"#C9CFD2", ruleStrong:"#2A2825",
  indigo:"#33684B", vermilion:"#F08A24", seal:"#B93A2E", land:"#FBFAF7",
  water:"#CFE0E6", road:"#FFFFFF", roadEdge:"#E7E3DC", boundary:"#2A2825", village:"#B8B2A8",
  cat:["#33684B","#F08A24","#7FAE93","#8C5A8A","#C9C3BA"],
  seq:["#E6F0EA","#B9D4C3","#7FAE93","#4D8A68","#33684B"]
};
const PALETTE = ["#33684B","#F08A24","#7FAE93","#8C5A8A","#C9C3BA","#4D8A68","#F5B66B","#B9D4C3","#B48DB2","#77726A","#9C6B4E","#B93A2E","#2A2825","#FFFFFF"];
const LINE_W = [1.5, 3, 5.5, 9];
const BOUNDS = [[120.775, 24.50], [120.848, 24.606]];
const DATA_VER = "2026-11-29";             // 站上圖資版本（OSM 2026-11-29、戶籍人口 115 年 10 月）
const ICONS = window.STUDIO_ICONS;

/* ---------- 站上圖資目錄（M2：補齊第一代分析圖層，附來源與方法） §CATALOG ---------- */
const NLMA_SRC = "內政部國土管理署「市區道路人行安全地理資訊系統」（2026-12-10 查詢；同資料以政府資料開放授權條款第 1 版於 data.gov.tw 資料集 58791 開放）";
const OSM = "OpenStreetMap（2026-11-29 版）", POPSRC = "最小統計區三段年齡人口（113 年 12 月）按門牌平均分配", WALK = "步行每小時 4.5 公里，OSM 路網最短路徑";
const CATALOG = [
  // 公園與綠地
  {id:"park_sites", grade:"研究繪製", name:"公園", group:"公園與綠地", geom:"point", asPoints:true, desc:"11 處公園，含遊具、樹蔭與服務人口", cat:["ptype","category","play","shade"], num:["area_m2","tree_pct","sv_pop","w10_pop"], style:{mode:"category", field:"ptype"}, icon:"tree", title:"name", entries:true,
    src:"公園清查（scripts/14、33）；遊具取自 OSM；樹冠比例由國土測繪中心正射影像推估，≥30% 視為有樹蔭", method:`服務人口與 10 分鐘內人口：${WALK}；${POPSRC}`},
  {id:"parks_audit", grade:"研究繪製", name:"公園範圍（詳查分類）", group:"公園與綠地", geom:"fill", desc:"14 處公園與綠地的範圍與分類", cat:["category","official"], num:["area_m2","tree_pct","green_pct"], style:{mode:"category", field:"category", opacity:.55}, title:"name", src:`${OSM}，逐處人工清查分類（scripts/14）`},
  {id:"park_playgrounds", grade:"既有圖資", name:"遊樂設施", group:"公園與綠地", geom:"point", asPoints:true, desc:"OSM 標記的遊戲場與遊具", cat:[], num:[], style:{mode:"single", color:"#F08A24", size:14, icon:"friends"}, icon:"friends", title:"key", src:`${OSM}，leisure=playground 與 playground=*`},
  {id:"sports", grade:"既有圖資", name:"運動設施", group:"公園與綠地", geom:"fill", desc:"球場、跑道、體育場與運動中心", cat:["class"], num:["area_m2"], style:{mode:"category", field:"class", opacity:.5}, title:"name", src:OSM},
  {id:"open_space_other", grade:"研究繪製", name:"其他開放空間（非公園）", group:"公園與綠地", geom:"fill", desc:"學校運動場、高架橋下、宮廟綠地等", cat:["category"], num:["area_m2"], style:{mode:"category", field:"category", opacity:.5}, title:"name", src:`${OSM}，人工清查（scripts/14）`},
  // 飲食與生活圈
  {id:"drink_shops", grade:"研究繪製", name:"手搖飲店", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"70 家連鎖與獨立手搖飲店", cat:["stype","site","chain","brand"], num:["pop_10min","market_pop","est_year"], style:{mode:"category", field:"stype"}, icon:"cup", title:"name",
    src:"Google 地圖關鍵字查詢後人工整理（2026-12-03），比對 OSM 與稅籍（scripts/29）", method:`商圈人口：每戶歸給步行最近的店；${POPSRC}`},
  {id:"bfast_shops", grade:"研究繪製", name:"早餐店", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"136 家連鎖、美而美系、中式早點與獨立早餐店", cat:["stype","site","chain"], num:["pop_5min","market_pop"], style:{mode:"category", field:"stype"}, icon:"bread", title:"name",
    src:"Google 地圖關鍵字查詢後人工整理（2026-12-03）（scripts/29）", method:`商圈人口：每戶歸給步行最近的店；${POPSRC}`},
  {id:"life_cook", retired:true, grade:"研究繪製", name:"自煮採買", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"傳統市場、超市、生鮮店", cat:["ltype","brand"], num:[], style:{mode:"category", field:"ltype"}, icon:"basket", title:"name", src:`${OSM}、市場名錄與店家官網（scripts/16）`},
  {id:"life_eatout", grade:"研究繪製", name:"外食", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"餐廳、咖啡館、速食、夜市", cat:["ltype","brand"], num:[], style:{mode:"category", field:"ltype"}, icon:"tools-kitchen-2", title:"name", src:`${OSM}與店家資料（scripts/16）`},
  {id:"life_convenience", retired:true, grade:"研究繪製", name:"便利商店", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"四大超商", cat:["brand"], num:[], style:{mode:"category", field:"brand"}, icon:"building-store", title:"name", src:`${OSM}（scripts/16）`},
  {id:"life_faith", retired:true, grade:"研究繪製", name:"信仰祭祀", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"大廟、公廟、土地公、教會與自然崇拜", cat:["ltype"], num:[], style:{mode:"category", field:"ltype"}, icon:"pray", title:"name", src:"內政部寺廟登記、OSM 與田野補充（scripts/16）"},
  {id:"sanmiao_anchor", grade:"研究繪製", name:"市場、全聯與麥當勞", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"傳統市場與連鎖生活錨點", cat:["atype","sm_zone"], num:["named_300m"], style:{mode:"category", field:"atype"}, icon:"basket", title:"name", src:"市場名錄與連鎖店官網（scripts/17）"},
  {id:"pois", retired:true, grade:"既有圖資", name:"公共設施與興趣點", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"學校、醫療、社福、文化、交通等", cat:["cat","tier"], num:[], style:{mode:"category", field:"cat"}, icon:"map-pin", title:"name", src:`${OSM}，依用途分類`},
  // 垃圾清運
  {id:"garbage_stops", grade:"研究繪製", name:"垃圾車清運點", group:"垃圾清運", geom:"point", asPoints:true, desc:"表定停靠點與時間", cat:["route","conf","garbage_days"], num:[], style:{mode:"single", color:"#FFFFFF", size:10, icon:"none"}, icon:"trash", title:"stop", groupBy:"route", src:"樂圾通（gup.com.tw）清運點與表定時刻；比對環境部垃圾車動態與苗栗市公所清運表（2026-12-01）（scripts/18）"},
  {id:"garbage_routes", grade:"推估", name:"垃圾車行經路線", group:"垃圾清運", geom:"line", desc:"依停靠點時刻推估的行經路段", cat:["conf","kind","route"], num:["pass_min","length_m"], style:{mode:"category", field:"conf"}, title:"seg", groupBy:"route", src:"依樂圾通清運點順序與時刻，在 OSM 路網上重建（scripts/18）", note:"路段為推估，非車機軌跡"},
  {id:"garbage_fixed", grade:"既有圖資", name:"早晨定點收運", group:"垃圾清運", geom:"point", asPoints:true, desc:"06:40–08:20 的 10 處定點", cat:["zone","time"], num:[], style:{mode:"single", color:"#F08A24", icon:"recycle"}, icon:"recycle", title:"name", src:"苗栗市公所公告（scripts/20）"},
  {id:"garbage_hotspots", grade:"研究繪製", name:"垃圾堆頭（證據分級）", group:"垃圾清運", geom:"point", asPoints:true, desc:"96 處，依公所熱點、市民通報、新聞分級", cat:["tier2","htype","wtype","zone","repeat"], num:["n_reports","d_stop_m","d_route_m"], style:{mode:"category", field:"tier2"}, icon:"alert-triangle", title:"name", src:"公所熱點、1999 與縣府陳情通報、新聞報導（2026-12-01）（scripts/19）", note:"通報位置為地址或地標推估"},
  {id:"garbage_hotspotA", grade:"研究繪製", name:"公所熱點（逐點核實）", group:"垃圾清運", geom:"point", asPoints:true, desc:"8 處公所認定熱點的現地核實", cat:["status","type"], num:["stop_dist_m"], style:{mode:"single", color:"#B93A2E", icon:"alert-triangle"}, icon:"alert-triangle", title:"name", src:"公所熱點名單，以街景與照片逐點核實（scripts/27）"},
  {id:"garbage_types", retired:true, name:"堆頭四參數", group:"垃圾清運", geom:"point", asPoints:true, desc:"堆置類型與主要參數", cat:["gtype","top","tier2"], num:["s1","s2","s3","s4"], style:{mode:"category", field:"gtype"}, icon:"alert-triangle", title:"name", src:"堆頭周邊路網、建物、水系與清運點量測（scripts/32）"},
  {id:"morning_candidates", retired:true, name:"早晨定點建議位置", group:"垃圾清運", geom:"point", asPoints:true, desc:"兩種配置情境的模型建議點", cat:["plan","road"], num:["rank","gain_w"], style:{mode:"category", field:"plan"}, icon:"flag", title:"road", src:"最大涵蓋模型（scripts/26）", note:"模型情境，非公所規劃"},
  // 三苗分區
  {id:"sanmiao_zone", grade:"推估", name:"三苗分區", group:"三苗分區", geom:"fill", desc:"北苗、中苗、南苗的歸屬機率分區", cat:["term","level"], num:["pop","area_km2"], style:{mode:"category", field:"level", opacity:.45}, title:"key", src:"店名、站牌、機構名稱中的「北苗／中苗／南苗」分布（scripts/17、28）", method:"核密度與歸屬機率，P≥0.7 為核心、0.5–0.7 為傾向"},
  {id:"sanmiao_evidence", grade:"研究繪製", name:"冠名店家與地標", group:"三苗分區", geom:"point", asPoints:true, desc:"名稱帶北苗、中苗、南苗的店家與地標", cat:["term","etype"], num:["est_year"], style:{mode:"category", field:"term"}, icon:"building-store", title:"name", src:"稅籍、商工登記、公車站牌與 OSM（scripts/17、28）"},
  // 交通與活動
  {id:"commute_flow", retired:true, name:"通勤要道（模擬流量）", group:"交通與活動", geom:"line", desc:"住家到工作地的最短路徑疊加", cat:[], num:["flow"], style:{mode:"numeric", field:"flow"}, title:"key", note:"依最短路徑推估，非實際計數", noList:true, src:"門牌人口與事業單位分布，在 OSM 路網上疊加最短路徑（scripts/21）"},
  {id:"bfast_corridor", retired:true, name:"早餐店軸線（街道）", group:"交通與活動", geom:"line", desc:"街道上的早餐店、堆頭與商家密度", cat:["corridor"], num:["bf_km","hs_km","biz_km","flow"], style:{mode:"category", field:"corridor"}, title:"name", src:"早餐店、堆頭與稅籍商家依街道彙整（scripts/31）"},
  {id:"dayactivity_grid", retired:true, name:"日間活動型態（網格）", group:"交通與活動", geom:"fill", desc:"居住、工作、住商混合的空間分布", cat:["day_type"], num:["emp_res","biz","drink_all"], style:{mode:"category", field:"day_type", opacity:.5}, title:"key", noList:true, src:"門牌人口、事業單位與手搖飲店的區位商數（scripts/30）"},
  {id:"dayactivity_villages", retired:true, name:"日間活動型態（村里）", group:"交通與活動", geom:"fill", desc:"各里的日間活動型態", cat:["day_type"], num:["biz_per100","drink_per10k"], style:{mode:"category", field:"day_type", opacity:.5}, title:"VILLNAME", src:"同上，依里彙整（scripts/30）"},
  // 行政與人口
  {id:"villages", grade:"既有圖資", name:"村里界與人口", group:"行政與人口", geom:"fill", desc:"28 里，115 年 10 月人口", cat:[], num:["pop","density","elderly_pct","child_pct"], style:{mode:"none"}, title:"VILLNAME", src:"村里界：國土測繪中心；人口：內政部戶政司 115 年 10 月"},
  {id:"minarea_age", grade:"既有圖資", name:"最小統計區高齡比例", group:"行政與人口", geom:"fill", desc:"65 歲以上人口比例", cat:[], num:["old_pct","pop"], style:{mode:"numeric", field:"old_pct"}, title:"key", noList:true, src:"內政部最小統計區三段年齡人口（113 年 12 月）"},
  // 生活設施與公共服務（第十版之七，2026-12-10；使用者取捨後拆成細類，scripts/41）
  {id:"fac_medical", grade:"研究繪製", name:"醫療院所與藥局", group:"公共服務", geom:"point", asPoints:true, desc:"醫院、診所與藥局，19 處", cat:["類型","來源"], num:[], style:{mode:"category", field:"類型"}, icon:"first-aid-kit", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_toilet", grade:"研究繪製", name:"公共廁所", group:"公共服務", geom:"point", asPoints:true, desc:"公共廁所，含 OSM 未具名但經使用者確認者，22 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#4D8A68", size:16, icon:"map-pin"}, icon:"map-pin", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_school", grade:"研究繪製", name:"學校與圖書館", group:"公共服務", geom:"point", asPoints:true, desc:"國中小、高中職、大專與圖書館，27 處", cat:["類型","來源"], num:[], style:{mode:"category", field:"類型"}, icon:"school", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_gov", grade:"研究繪製", name:"政府機關與公用服務", group:"公共服務", geom:"point", asPoints:true, desc:"機關、警察消防、郵局、水電營業處，59 處", cat:["類型","來源"], num:[], style:{mode:"category", field:"類型"}, icon:"building-bank", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_community", grade:"研究繪製", name:"社區活動中心", group:"公共服務", geom:"point", asPoints:true, desc:"各里社區活動中心，19 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#8C5A8A", size:16, icon:"friends"}, icon:"friends", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_culture", grade:"研究繪製", name:"文化場館", group:"公共服務", geom:"point", asPoints:true, desc:"博物館、展覽與表演場地、景點，14 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#F08A24", size:16, icon:"building-monument"}, icon:"building-monument", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_bus", grade:"研究繪製", name:"公車站", group:"人行與交通", geom:"point", asPoints:true, desc:"公車與客運站牌，143 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#4D8A68", size:16, icon:"bus"}, icon:"bus", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_station", grade:"研究繪製", name:"車站與交流道", group:"人行與交通", geom:"point", asPoints:true, desc:"火車站、客運站與交流道，7 處", cat:["類型","來源"], num:[], style:{mode:"category", field:"類型"}, icon:"train", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_parking", grade:"研究繪製", name:"停車場", group:"人行與交通", geom:"point", asPoints:true, desc:"有名稱的停車場，37 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#77726A", size:16, icon:"parking"}, icon:"parking", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_temple", grade:"研究繪製", name:"宮廟與寺院", group:"信仰", geom:"point", asPoints:true, desc:"大廟、公廟、佛寺道場、神壇與自然崇拜，72 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#9C6B4E", size:16, icon:"pray"}, icon:"pray", title:"name", src:"既有「信仰祭祀」（內政部寺廟登記、OSM 與田野補充）＋取捨結果補入", method:"以信仰祭祀為基底；取捨結果中 40 公尺內名稱相近者視為同一處，其餘補入（scripts/41）"},
  {id:"fac_tudigong", grade:"研究繪製", name:"土地公", group:"信仰", geom:"point", asPoints:true, desc:"土地公廟、福德祠與伯公，60 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#C9A227", size:16, icon:"pray"}, icon:"pray", title:"name", src:"同上", method:"名稱含福德、土地公、伯公，或信仰祭祀分類為土地公廟（scripts/41）"},
  {id:"fac_church", grade:"研究繪製", name:"教會", group:"信仰", geom:"point", asPoints:true, desc:"基督宗教教會與天主堂，5 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#1F6FB2", size:16, icon:"pray"}, icon:"pray", title:"name", src:"同上", method:"名稱含教會、天主堂、基督、福音，或信仰祭祀分類為教會（scripts/41）"},
  {id:"fac_market", grade:"研究繪製", name:"市場與超市", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"公有與民有市場、黃昏市場、夜市、超市、農會，26 處", cat:["類型","來源"], num:[], style:{mode:"category", field:"類型"}, icon:"basket", title:"name", src:"既有「自煮採買」（經濟部零售市場資料、門市資料、OSM）＋取捨結果補入", method:"以自煮採買為基底，補上取捨結果的農會與市場、超市（scripts/41）"},
  {id:"fac_conv", grade:"研究繪製", name:"便利商店", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"四大超商，46 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#33684B", size:16, icon:"building-store"}, icon:"building-store", title:"name", src:"既有「便利商店」（OSM）＋取捨結果補入", method:"同名 40 公尺內去重（scripts/41）"},
  {id:"fac_bank", grade:"研究繪製", name:"金融機構", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"銀行與信用合作社，12 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#2A2825", size:16, icon:"building-bank"}, icon:"building-bank", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_fuel", grade:"研究繪製", name:"加油站", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"加油站，16 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#77726A", size:16, icon:"car"}, icon:"car", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  {id:"fac_lodging", grade:"研究繪製", name:"旅宿", group:"飲食與生活圈", geom:"point", asPoints:true, desc:"旅館、飯店與民宿，18 處", cat:["類型","來源"], num:[], style:{mode:"single", color:"#8C5A8A", size:16, icon:"building-store"}, icon:"building-store", title:"name", src:"使用者在公共設施取捨頁逐筆勾選（2026-12-10），來源為 OSM 與國土署地標比對結果"},
  // 人行與交通（第十版之三，2026-12-10）
  {id:"sidewalks", grade:"既有圖資", name:"人行道（淨寬）", group:"人行與交通", geom:"fill", desc:"各縣市填報的人行道範圍、寬度、淨寬與路緣斜坡", cat:["淨寬分級","路寬分級","方向","騎樓"], num:["淨寬（m）","人行道寬（m）","設施帶寬（m）","道路寬（m）","長度（m）","路緣斜坡（處）"],
    style:{mode:"category", field:"淨寬分級", opacity:.9, strokeWidth:2, strokeMatch:true}   /* 人行道面很窄，外框跟著分級上色 */, title:"name", src:NLMA_SRC,
    method:"苗栗縣填報的人行道普查資料，裁切在苗栗市界內（scripts/39）。淨寬＝人行道寬扣掉設施帶；分級依國土署圖台的五級",
    note:"只涵蓋有填報的路段（121 段）；沒有畫的路段不代表沒有人行道。苗栗市沒有樹穴、固定設施、人手孔的逐點資料"},
  {id:"nlma_landmarks", retired:true, grade:"既有圖資", name:"公共設施（國土署）", group:"人行與交通", geom:"point", asPoints:true, desc:"政府機關、學校、車站、醫療、郵局、加油站、旅宿等 120 處（已去除電信門市）", cat:["設施類別"], num:[], style:{mode:"category", field:"設施類別"}, icon:"building-bank", title:"name",
    src:NLMA_SRC + "；地標取自 TGOS 地標資料", method:"生活設施依名稱細分；電信門市 12 處移除（scripts/40）", note:"部分地標可能已過時，使用前請比對現況"},
  {id:"pois_check", retired:true, grade:"工作資料", name:"公共設施校正（OSM × 國土署）", group:"校正中（工作資料）", geom:"point", asPoints:true, desc:"第一代 OSM 公共設施點與國土署地標的比對結果，供決定純化規則", cat:["校正結果","OSM類別","OSM細類","來源"], num:["名稱相似度"], style:{mode:"category", field:"校正結果"}, icon:"map-pin", title:"name",
    src:`第一代 pois（${OSM}）與國土署地標`, method:"80 公尺內名稱相近（相似度 ≥ 0.5，或同為加油站、郵局、醫院、學校等同類設施）視為同一處；公車站不參與配對（scripts/40）", note:"工作資料：純化規則決定後移除"},
  {id:"youbike_stations", grade:"既有圖資", name:"YouBike 站點", group:"人行與交通", geom:"point", asPoints:true, desc:"YouBike 2.0 租賃站與車柱數", cat:["系統"], num:["車柱數"], style:{mode:"single", color:"#F5A300", size:18, icon:"bike"}, icon:"bike", title:"name",
    src:"交通部 TDX 運輸資料流通服務，公共自行車站點（苗栗縣，2026-12-10 11:48 查詢）", note:"站點會增減；即時車輛數未納入"},
  // 水圳與水路（2026-12-10 純化：多個來源壓成「研究繪製水路」，原圖層退出目錄，SPEC ADR-38）
  {id:"research_waterways", grade:"研究繪製", name:"研究繪製水路", group:"水圳與水路", geom:"line", desc:"整併龜山大陂圳、補繪、電子地圖與 OSM 水路；推估與疑似斷點為「待查證」虛線", cat:["查證","來源","class","系統"], num:["length_m"],
    style:{mode:"category", field:"查證", width:2.5, dashBy:{field:"查證", value:"待查證"}}, title:"name",
    src:"已確認來源：龜山大陂圳系統（公告起迄點＋使用者確認）、使用者補繪、臺灣通用電子地圖水系、OpenStreetMap（2026-11-29 版）。待查證：龜山大陂圳推測連結、水圳整合網推估段、渠道推估路線、水路疑似斷點",
    method:"依優先序（使用者確認＞補繪＞電子地圖＞OSM＞推估）處理，每層扣掉較高優先來源 5 公尺緩衝內的部分；短於 10 公尺的碎段捨棄；無名稱段落取 5 公尺內重疊最長的 OSM 水路名稱（scripts/37_research_waterways.py）",
    note:"流向依線段數化方向；虛線段落沒有既有圖資佐證，需要現地或史料查證"},
  {id:"water", grade:"既有圖資", name:"水域", group:"水圳與水路", geom:"fill", desc:"河道、埤塘等水面", cat:["water"], num:["area_m2"], style:{mode:"single", color:"#B9D3E6", opacity:.8, strokeWidth:0}, title:"name", src:OSM},
  {id:"waterways", retired:true, name:"河川溝渠", group:"水圳與水路", geom:"line", desc:"OSM 的河川、溪流、溝渠、排水、圳路", cat:["class"], num:["length_m"], style:{mode:"category", field:"class"}, title:"name", src:OSM},
  {id:"canal_network", retired:true, name:"水圳整合網", group:"水圳與水路", geom:"line", desc:"OSM、電子地圖與推估路段整合", cat:["src","basis"], num:["length_m"], style:{mode:"category", field:"src"}, title:"name", src:"OSM、通用電子地圖水系、1979 灌溉圖紅線（scripts/12）", note:"推估段落未經現地確認"},
  {id:"guishan_system", retired:true, name:"龜山大陂圳系統", group:"水圳與水路", geom:"line", desc:"三汴圳的幹線、分線與支線", cat:["role","conf"], num:["length_m"], style:{mode:"category", field:"role"}, title:"name", src:"水利署渠道、文獻與使用者現地確認（scripts/13）"},
  {id:"canal_routes", retired:true, name:"渠道推估路線", group:"水圳與水路", geom:"line", desc:"水利署渠道起迄點間的推估路線", cat:["kind","conf"], num:["length_m","detour"], style:{mode:"category", field:"conf", dash:true}, title:"name", src:"水利署渠道起迄點，依地形與路形推估（scripts/10）", note:"推估路線"},
  {id:"ia_endpoints", retired:true, name:"水利署渠道端點", group:"水圳與水路", geom:"point", asPoints:true, desc:"灌溉與排水渠道的起迄點", cat:["kind","end"], num:["d_osm_m"], style:{mode:"category", field:"kind", size:12}, icon:"droplet", title:"name", src:"農業部農田水利署渠道資料（scripts/08）"},
  {id:"waterway_gaps", retired:true, name:"水路疑似斷點", group:"水圳與水路", geom:"line", desc:"OSM 水路端點附近的疑似缺漏", cat:["wclass","end"], num:["dist_m"], style:{mode:"single", color:"#B93A2E", width:4}, title:"name", src:`${OSM}拓撲檢查（scripts/04）`},
  // 第一代分析成果（對照用）
  {id:"park_iso", retired:true, name:"公園步行等時圈", group:"第一代分析成果（對照用）", geom:"fill", desc:"四種公園組合的 5／10／15 分鐘", cat:["pset","band"], num:["area_km2"], style:{mode:"category", field:"band", opacity:.35}, title:"key", src:"scripts/33", method:`公園邊界每 25 m 一個入口，${WALK}`},
  {id:"park_service", retired:true, name:"公園服務範圍", group:"第一代分析成果（對照用）", geom:"fill", desc:"每處公園的步行最近範圍與服務人口", cat:["ptype","name"], num:["sv_pop","m2_per_res"], style:{mode:"category", field:"ptype", opacity:.4}, title:"name", src:"scripts/33", method:`${WALK}；${POPSRC}`},
  {id:"park_villages", retired:true, name:"村里公園步行涵蓋率", group:"第一代分析成果（對照用）", geom:"fill", desc:"各里 5／10 分鐘內到得了公園的人口比例", cat:[], num:["cov10","cov5","t_median"], style:{mode:"numeric", field:"cov10"}, title:"VILLNAME", src:"scripts/33", method:POPSRC},
  {id:"drink_iso", retired:true, name:"手搖飲步行等時圈", group:"第一代分析成果（對照用）", geom:"fill", desc:"全部店家與連鎖店的 5／10／15 分鐘", cat:["shopset","band"], num:[], style:{mode:"category", field:"band", opacity:.35}, title:"key", src:"scripts/30"},
  {id:"drink_market", retired:true, name:"手搖飲步行商圈", group:"第一代分析成果（對照用）", geom:"fill", desc:"每家店的步行最近範圍與商圈人口", cat:["stype"], num:["market_pop"], style:{mode:"numeric", field:"market_pop"}, title:"name", src:"scripts/30", method:POPSRC},
  {id:"drink_villages", retired:true, name:"村里手搖飲步行涵蓋率", group:"第一代分析成果（對照用）", geom:"fill", desc:"各里 10 分鐘內到得了手搖飲的人口比例", cat:[], num:["cov_10","cov_5","shops"], style:{mode:"numeric", field:"cov_10"}, title:"VILLNAME", src:"scripts/30"},
  {id:"bfast_iso", retired:true, name:"早餐店步行等時圈", group:"第一代分析成果（對照用）", geom:"fill", desc:"全部店家與連鎖店的 3／5／10 分鐘", cat:["shopset","band"], num:[], style:{mode:"category", field:"band", opacity:.35}, title:"key", src:"scripts/30"},
  {id:"bfast_market", retired:true, name:"早餐店步行商圈", group:"第一代分析成果（對照用）", geom:"fill", desc:"每家店的步行最近範圍與商圈人口", cat:["stype"], num:["market_pop"], style:{mode:"numeric", field:"market_pop"}, title:"name", src:"scripts/30", method:POPSRC},
  {id:"bfast_villages", retired:true, name:"村里早餐外食人口涵蓋率", group:"第一代分析成果（對照用）", geom:"fill", desc:"各里 5 分鐘內到得了早餐店的外食人口比例", cat:[], num:["cov_5","cov_3","shops"], style:{mode:"numeric", field:"cov_5"}, title:"VILLNAME", src:"scripts/30"},
  {id:"garbage_gap", retired:true, name:"至清運點距離（100 m 網格）", group:"第一代分析成果（對照用）", geom:"fill", desc:"每格建物到最近清運點的距離中位數", cat:[], num:["d_med","far_pct","bldg"], style:{mode:"numeric", field:"d_med"}, title:"key", noList:true, src:"scripts/19"},
  {id:"garbage_upstream", retired:true, name:"堆頭的潛在上游來源範圍", group:"第一代分析成果（對照用）", geom:"fill", desc:"可能路過堆頭的住戶範圍", cat:["tier2"], num:["up_n"], style:{mode:"single", color:"#8C5A8A", opacity:.3}, title:"name", src:"scripts/21"},
  {id:"garbage_fixed_iso", retired:true, name:"早晨定點等時圈", group:"第一代分析成果（對照用）", geom:"fill", desc:"步行 5／10 分鐘、機車 3／5 分鐘", cat:["label","mode"], num:[], style:{mode:"category", field:"label", opacity:.3}, title:"label", src:"scripts/20"}
];
const CATI = Object.fromEntries(CATALOG.map(c => [c.id, c]));
/* 參考圖與歷史圖：加入後是一般圖層（第八版） */
const SINICA = (id, ext) => `https://gis.sinica.edu.tw/tileserver/file-exists.php?img=${id}-${ext}-{z}-{x}-{y}`;
const SINICA_ATTR = "中央研究院人社中心 臺灣百年歷史地圖";
[["ref_irr1979", "1979 土地灌溉利用圖", "1979_Landuse_25K_Miaoli", "png", "判讀水圳、埤塘與農地；水圳研究常用"],
 ["ref_pao1904", "1904 臺灣堡圖（明治版）", "JM20K_1904", "jpg", "日治初期的聚落、道路與水路"],
 ["ref_pao1921", "1921 臺灣堡圖（大正版）", "JM20K_1921", "jpg", "大正年間的街庄與水圳"],
 ["ref_jm1921", "1921 地形圖（二萬五千分之一）", "JM25K_1921", "png", "地形、道路與聚落"],
 ["ref_am1944", "1944 美軍地形圖（二萬五千分之一）", "AM25K_1944A", "png", "美軍繪製，可辨識糖鐵與支線"],
 ["ref_am1944air", "1944 美軍航照圖（二萬五千分之一）", "AM25K_1944B", "png", "航照，可比對水圳與軌道路基"],
 ["ref_tm1950", "1950 臺灣地形圖（二萬五千分之一）", "TM25K_1950", "png", "戰後初期的軌道與市街"],
 ["ref_tm1955", "1955 二萬五千分一臺灣省圖", "TM25K_1955", "png", "1955 年仍有糖鐵"],
 ["ref_sugar1953", "1953 臺糖鐵道網圖（十五萬分之一）", "TM150K_1953", "png", "臺糖鐵道的全網示意"]].forEach(([id, name, img, ext, desc]) =>
  CATALOG.push({id, name, group:"參考圖與歷史圖", geom:"raster", desc, cat:[], num:[], style:{opacity:.75}, url:SINICA(img, ext), max:/^(AM25K|TM25K_1955|TM150K)/.test(img) ? 15 : 17, attr:SINICA_ATTR, src:SINICA_ATTR, note:"舊圖與現況有套疊誤差，判讀時請對照多個地標"}));
CATALOG.push({id:"ref_photo", name:"正射影像（疊圖）", group:"參考圖與歷史圖", geom:"raster", desc:"可疊在資料下方調透明度；要當底圖請用圖層清單最下方的「底圖」", cat:[], num:[], style:{opacity:.6}, url:"https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}", max:20, attr:"正射影像：內政部國土測繪中心", src:"內政部國土測繪中心"});
CATALOG.forEach(c => CATI[c.id] = c);
// 類別的預設顏色與圖示：依意義對應，資料筆數變動時顏色不會跟著換
const SEM = {
  ptype:{"遊具＋樹蔭":["#33684B","tree"], "只有遊具":["#F08A24","friends"], "只有樹蔭":["#7FAE93","trees"], "一般公園與廣場":["#C9C3BA","seeding"]},
  stype:{"連鎖手搖":["#33684B","cup"], "獨立手搖":["#F08A24","cup"], "連鎖早餐":["#33684B","bread"], "美而美系":["#F08A24","bread"], "中式早點":["#8C5A8A","egg-fried"], "獨立早餐":["#7FAE93","bread"], "速食早餐":["#C9C3BA","burger"]},
  atype:{"傳統市場":["#F08A24","basket"], "全聯":["#33684B","shopping-cart"], "麥當勞":["#8C5A8A","burger"]},
  conf:{"高":["#33684B"], "中":["#7FAE93"], "低":["#C9C3BA"]},
  cat:{"教育":["#33684B","school"], "醫療":["#B93A2E","first-aid-kit"], "交通":["#4D8A68","bus"], "社區福利":["#8C5A8A","friends"], "文化藝文":["#F08A24","book"], "行政治安":["#2A2825","building-bank"], "宗教":["#9C6B4E","pray"], "停車":["#77726A","parking"], "便民設施":["#7FAE93","map-pin"], "餐飲":["#F5B66B","tools-kitchen-2"], "商業服務":["#B48DB2","building-store"]},
  play:{"有":["#F08A24","friends"], "無":["#C9C3BA","seeding"]}, shade:{"有":["#7FAE93","trees"], "無":["#C9C3BA","seeding"]}, chain:{"是":["#33684B"], "否":["#F08A24"]},
  tier2:{"A 公所熱點":["#B93A2E","alert-triangle"], "B 反覆通報（≥2 筆）":["#F08A24","alert-triangle"], "B 單次通報":["#F5B66B","alert-triangle"], "C 新聞報導":["#8C5A8A","alert-triangle"]},
  term:{"北苗":["#33684B"], "中苗":["#F08A24"], "南苗":["#8C5A8A"], "交界":["#C9C3BA"]},
  level:{"核心（P≥0.7）":["#33684B"], "傾向（0.5≤P<0.7）":["#7FAE93"], "主要範圍（含 80% 密度）":["#B9D4C3"], "交界帶（三者皆未過半）":["#C9C3BA"]},
  band:{"3 分鐘內":["#33684B"], "5 分鐘內":["#4D8A68"], "10 分鐘內":["#7FAE93"], "15 分鐘內":["#B9D4C3"]},
  plan:{"保留 7 處＋移設 3 處":["#F08A24","flag"], "全面重新配置":["#33684B","flag"]},
  corridor:{"早餐軸線":["#F08A24"], "有早餐店":["#7FAE93"], "無早餐店":["#DCDBD7"]},
  src:{"OSM":["#33684B"], "電子地圖":["#4D8A68"], "推估":["#F08A24"]},
  kind:{"灌溉":["#33684B","droplet"], "排水":["#7FAE93","droplet"]},
  // 第九版效果輸出
  淨寬分級:{"不足 0.9 m":["#B93A2E"], "0.9–1.5 m":["#F08A24"], "1.5–2.5 m":["#E8C547"], "2.5–4 m":["#7FAE93"], "4 m 以上":["#33684B"], "未填":["#C9C3BA"]},
  路寬分級:{"不足 15 m":["#B9D4C3"], "15–20 m":["#7FAE93"], "20–25 m":["#4D8A68"], "25 m 以上":["#1F4A33"], "未填":["#C9C3BA"]},
  設施類別:{"政府機關":["#2A2825","building-bank"], "學校與圖書館":["#33684B","school"], "火車站":["#4D8A68","train"], "客運站":["#4D8A68","bus"], "停車場":["#77726A","parking"], "交流道":["#77726A","car"], "生活設施":["#F08A24","building-store"], "醫療":["#B93A2E","first-aid-kit"], "郵局":["#4D8A68","building-store"], "加油站":["#77726A","car"], "公用事業":["#2A2825","building-bank"], "農會與市場":["#F08A24","basket"], "公園":["#7FAE93","trees"], "百貨商場":["#8C5A8A","shopping-cart"], "其他生活設施":["#C9C3BA","building-store"], "古蹟與宗教":["#9C6B4E","building-monument"], "旅宿":["#8C5A8A","building-store"]},
  類型:{"醫療院所":["#B93A2E","first-aid-kit"], "藥局":["#E8857A","first-aid-kit"], "學校":["#33684B","school"], "圖書館":["#7FAE93","book"], "政府機關":["#2A2825","building-bank"], "警察消防":["#1F6FB2","building-bank"], "郵局":["#4D8A68","building-store"], "公用事業":["#77726A","building-bank"], "火車站":["#2A2825","train"], "客運站":["#4D8A68","bus"], "交通設施":["#77726A","car"], "傳統市場":["#F08A24","basket"], "超市":["#33684B","shopping-cart"], "農會":["#7FAE93","basket"], "夜市":["#8C5A8A","basket"], "其他零售":["#C9C3BA","building-store"]},
  校正結果:{"兩邊都有":["#33684B"], "只有國土署":["#1F6FB2"], "只有 OSM：有名稱":["#F08A24"], "只有 OSM：無名稱":["#C9C3BA"], "只有 OSM：小型設施":["#B93A2E"]},
  查證:{"已確認來源":["#1F6FB2"], "待查證":["#6C93BF"]},
  熱冷點:{"熱點（99%）":["#B93A2E"], "熱點（95%）":["#F08A24"], "熱點（90%）":["#F5B66B"], "冷點（90%）":["#B9D4C3"], "冷點（95%）":["#7FAE93"], "冷點（99%）":["#33684B"], "不顯著":["#DCDBD7"]},
  聚集型態:{"高高":["#B93A2E"], "低低":["#33684B"], "高低（異常）":["#F5B66B"], "低高（異常）":["#7FAE93"], "不顯著":["#E8E6E1"]},
  方向:{"起點":["#B93A2E"], "上游":["#33684B"], "下游":["#F08A24"]},
  分類:{"軸線":["#B93A2E"], "有分布":["#E8B48A"], "沒有":["#D8D2C8"]},
  結果:{"建議增設":["#B93A2E"], "其他候選":["#E8B48A"]},
  級數:{"1":["#B9D4C3"], "2":["#7FAE93"], "3":["#4D8A68"], "4":["#33684B"], "5":["#1F4A33"], "無法判定":["#C9C3BA"]}
};
const ZH = {name:"名稱", ptype:"公園類型", category:"公園分類", play:"有遊具", n_play:"遊具數", shade:"有樹蔭", tree_pct:"樹冠比例（%）", green_pct:"綠覆比例（%）", area_m2:"面積（m²）",
  official:"公告公園", sv_pop:"服務人口", sv_kid:"服務兒童", sv_old:"服務長者", m2_per_res:"每人公園面積（m²）", w10_pop:"10 分鐘內人口", w10_kid:"10 分鐘內兒童", w10_old:"10 分鐘內長者",
  brand:"品牌", stype:"店型", chain:"連鎖", site:"區位", village:"所在里", est_year:"開業年", addr:"地址", d_main_m:"距主要道路（m）", d_school_m:"距學校（m）",
  market_pop:"商圈人口", market_w:"商圈加權人口", pop_10min:"10 分鐘內人口", pop_5min:"5 分鐘內人口", src:"資料來源", verify:"查核來源", atype:"類型", sub:"細類", sm_zone:"三苗分區",
  near_named:"最近冠名店家", near_named_m:"距冠名店家（m）", named_300m:"300 m 內冠名店家", cat:"分類", tier:"公共／民間", operator:"營運者",
  route:"清運路線", seq:"站序", stop:"停靠點", time:"表定時間", garbage_days:"收運日", how:"定位方式", conf:"可信度", rno:"路線編號", seg:"路段", t0:"通過時間起", t1:"通過時間迄",
  length_m:"長度（m）", kind:"類型", pass_min:"通過時刻（分）", flow:"推估流量", VILLNAME:"里名", pop:"人口", households:"戶數", density:"人口密度（人/km²）",
  elderly_pct:"65 歲以上（%）", child_pct:"0–14 歲（%）", age_65p:"65 歲以上", age_0_14:"0–14 歲", old_pct:"65 歲以上（%）", old_n:"65 歲以上人數", detour:"繞行係數", tier2:"證據分級", wtype:"垃圾類型", htype:"堆頭型態", zone:"分區", n_reports:"通報次數", d_stop_m:"距清運點（m）", d_route_m:"距路線（m）",
  repeat:"反覆或單次", gtype:"堆置類型", top:"主要參數", plan:"情境", rank:"排序", road:"道路", gain_w:"改善權重", up_n:"上游戶數", term:"冠名", level:"層級", etype:"證據類型",
  ltype:"類型", band:"時間分段", pset:"公園組合", shopset:"店家組合", corridor:"軸線", day_type:"日間活動型態", emp_res:"就業居民", biz:"事業單位", class:"類別", waterway:"OSM 類型",
  role:"角色", wclass:"水路類別", basis:"依據", end:"端點", d_med:"距清運點中位數（m）", far_pct:"遠距比例（%）", bldg:"建物數", cov10:"10 分鐘涵蓋率（%）", cov5:"5 分鐘涵蓋率（%）",
  cov_10:"10 分鐘涵蓋率（%）", cov_5:"5 分鐘涵蓋率（%）", cov_3:"3 分鐘涵蓋率（%）", t_median:"步行時間中位數（分）", shops:"店數", label:"說明", minutes:"分鐘", mode:"方式",
  type:"型態", stop_dist_m:"距清運點（m）", bf_km:"每公里早餐店", hs_km:"每公里堆頭", biz_km:"每公里商家", biz_per100:"每百人事業單位", drink_per10k:"每萬人手搖飲",
  dist_m:"距離（m）", d_osm_m:"距 OSM（m）", s1:"社區道路型", s2:"幹道前路口", s3:"鄉間低覆蓋", s4:"窳陋空間", category:"分類", ltype2:"類型", est_year:"開業或設立年",
  garbage_days:"收運日", zk:"層級代碼"};
const HIDE = new Set(["lon","lat","bbox","status","note","key","tax_name","qc","stat_ym","CODE1","events","apt_pct","pop_m","pop_f","age_15_64","area_km2","_fid","_color","min","tmin0"]);
const GEOM_ZH = {point:"點", line:"線", fill:"面"};
const KIND_TAG = {upload:"上傳", draw:"手繪"};

/* ---------- 狀態 §STATE ---------- */
const NARROW = matchMedia("(max-width: 720px)");   // 第十版之十二：窄螢幕（手機）改用底部抽屜版面
let layers = [];               // 上方在前；子圖層緊接在父圖層之後
let uidSeq = 1, sel = null, sideMode = null, sideFolded = false, dirty = false, loading = false, projName = "未命名專案", fxEdit = false, fxMode = "walk", basemap = "street", tableSort = null;
const attrCache = {};

/* ---------- 地圖 ---------- */
const protocol = new pmtiles.Protocol(); maplibregl.addProtocol("pmtiles", protocol.tile);
const ATTR = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>；村里界：內政部國土測繪中心；人口：內政部戶政司；垃圾清運：樂圾通（gup.com.tw）、苗栗市公所清潔隊、環境部';
const TILE_BASE = new URL("tiles/", location.href).href;   // 2026-12-10：改相對路徑，支援 GitHub 專案頁網址前綴
const tile = id => ({type:"vector", url:`pmtiles://${TILE_BASE}${id}.pmtiles`, attribution:ATTR});
const wz = (a, b) => ["interpolate", ["linear"], ["zoom"], 11, a, 17, b];
const style = {version:8, sources:{landuse:tile("landuse"), water:tile("water"), roads:tile("roads"), rail:tile("rail"), buildings:tile("buildings"), boundary:tile("boundary"),
    sel:{type:"geojson", data:{type:"FeatureCollection", features:[]}}, sketch:{type:"geojson", data:{type:"FeatureCollection", features:[]}}},
  layers:[
    {id:"bg", type:"background", paint:{"background-color":"#EFEDE8"}},
    {id:"landuse", type:"fill", source:"landuse", "source-layer":"landuse", paint:{"fill-color":["match", ["get","landuse"], ["farmland","orchard","meadow","grass"], "#F0F2EA", ["residential"], T.land, "#F6F5F1"]}},
    {id:"water", type:"fill", source:"water", "source-layer":"water", paint:{"fill-color":T.water}},
    {id:"rail", type:"line", source:"rail", "source-layer":"rail", paint:{"line-color":"#A8A39B", "line-width":1.2, "line-dasharray":[4,3]}},
    {id:"roads-case", type:"line", source:"roads", "source-layer":"roads", layout:{"line-cap":"round","line-join":"round"}, paint:{"line-color":T.roadEdge, "line-width":wz(1.2, 9)}},
    {id:"roads", type:"line", source:"roads", "source-layer":"roads", layout:{"line-cap":"round","line-join":"round"}, paint:{"line-color":T.road, "line-width":wz(.6, 7)}},
    {id:"buildings", type:"fill", source:"buildings", "source-layer":"buildings", minzoom:14.5, paint:{"fill-color":"#ECE9E3", "fill-outline-color":"#DDD8D0"}},
    {id:"anchor", type:"background", paint:{"background-opacity":0}},
    {id:"boundary", type:"line", source:"boundary", "source-layer":"boundary", paint:{"line-color":T.boundary, "line-width":2}},
    {id:"sel-line", type:"line", source:"sel", filter:["!=", ["geometry-type"], "Point"], paint:{"line-color":T.vermilion, "line-width":3}},
    {id:"sel-pt", type:"circle", source:"sel", filter:["==", ["geometry-type"], "Point"], paint:{"circle-radius":15, "circle-color":"rgba(0,0,0,0)", "circle-stroke-color":T.vermilion, "circle-stroke-width":2.5}},
    {id:"sketch-l", type:"line", source:"sketch", paint:{"line-color":T.vermilion, "line-width":2, "line-dasharray":[2,1.5]}},
    {id:"sketch-p", type:"circle", source:"sketch", filter:["==", ["geometry-type"], "Point"], paint:{"circle-radius":4, "circle-color":T.surface, "circle-stroke-color":T.vermilion, "circle-stroke-width":2}}
  ]};
const map = new maplibregl.Map({container:"map", style, bounds:BOUNDS, fitBoundsOptions:{padding:48}, attributionControl:{compact:true},
  canvasContextAttributes:{preserveDrawingBuffer:true}, dragRotate:false, pitchWithRotate:false});
map.touchZoomRotate.disableRotation();
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* 圖示：把 Tabler 路徑畫成白色線條圖，給地圖符號用 */
function loadIcons(m = map){
  const S = 48;
  Object.entries(ICONS).forEach(([k, v]) => {
    const cv = document.createElement("canvas"); cv.width = cv.height = S; const cx = cv.getContext("2d");
    cx.scale(S / 24, S / 24); cx.strokeStyle = "#FFFFFF"; cx.lineWidth = 2.2; cx.lineCap = cx.lineJoin = "round";
    v.d.forEach(d => cx.stroke(new Path2D(d)));
    m.addImage(`ic-${k}`, cx.getImageData(0, 0, S, S), {pixelRatio:2});
  });
  m.addImage("ic-none", {width:1, height:1, data:new Uint8Array(4)});
}
const iconSVG = (k, size = 16, color = "currentColor") => k && ICONS[k] ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k].d.map(d => `<path d="${d}"/>`).join("")}</svg>` : "";
function dotSVG(color, icon, size = 18){
  const light = ["#FFFFFF", "#C9C3BA", "#F5B66B", "#E6F0EA", "#B9D4C3", "#7FAE93"].includes(String(color).toUpperCase());
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${color}" stroke="${String(color).toUpperCase() === "#FFFFFF" ? "#77726A" : "#FFFFFF"}" stroke-width="1.5"/>${icon && icon !== "none" && ICONS[icon] ? `<g transform="translate(5.4 5.4) scale(.55)" fill="none" stroke="${light ? "#2A2825" : "#FFFFFF"}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon].d.map(d => `<path d="${d}"/>`).join("")}</g>` : ""}</svg>`;
}

/* ---------- 小工具 ---------- */
function toast(msg){ document.querySelectorAll(".toast").forEach(t => t.remove()); const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg; $("#mapwrap").appendChild(t); setTimeout(() => t.remove(), 4200); }
const nowTpe = () => new Date().toLocaleString("sv-SE", {timeZone:"Asia/Taipei"}).slice(0, 16) + "（UTC+8）";
const numish = v => v !== "" && v != null && v !== "None" && !isNaN(+v);
async function attrs(id){
  if(attrCache[id]) return attrCache[id];
  const r = await fetch(`data/attrs/${id}.json`); if(!r.ok) throw new Error(`${id} 屬性表讀取失敗`);
  let d = await r.json(); if(!Array.isArray(d)) d = d.rows || Object.values(d);
  return attrCache[id] = d;
}
const KEEP_STR = new Set(["key","rno","seq","stop","time","addr","route","seg","t0","t1","VILLNAME","name"]);
function rowsToPoints(rows){
  return {type:"FeatureCollection", features:rows.filter(r => numish(r.lon) && numish(r.lat)).map((r, i) => {
    const p = {_fid:i}; Object.entries(r).forEach(([k, v]) => { if(k === "bbox"){ if(v) p.bbox = typeof v === "string" ? v : JSON.stringify(v); } else p[k] = numish(v) && !KEEP_STR.has(k) ? +v : v; });
    return {type:"Feature", properties:p, geometry:{type:"Point", coordinates:[+r.lon, +r.lat]}};
  })};
}
function quantiles(vals, k){
  const v = vals.filter(x => isFinite(x)).sort((a, b) => a - b); if(!v.length) return [];
  const out = []; for(let i = 1; i < k; i++){ const q = v[Math.min(v.length - 1, Math.floor(v.length * i / k))]; if(!out.length || q > out[out.length - 1]) out.push(q); }
  return out;
}
const nice = x => Math.abs(x) >= 100 ? Math.round(x) : Math.abs(x) >= 10 ? +x.toFixed(1) : +x.toFixed(2);
const fieldName = f => ZH[f] || f;

/* ---------- 圖層資料與欄位 ---------- */
function rowsOf(L){ return L.data ? L.data.features.map(f => f.properties) : (attrCache[L.src] || []); }
function fieldsOf(L){
  if(L.cat) return {cat:L.cat.cat, num:L.cat.num};
  const rows = rowsOf(L), keys = new Set(); rows.slice(0, 200).forEach(r => Object.keys(r).forEach(k => keys.add(k)));
  const cat = [], num = [];
  keys.forEach(k => { if(HIDE.has(k)) return; const vs = rows.map(r => r[k]).filter(v => v !== "" && v != null);
    if(!vs.length) return; if(vs.every(numish)) num.push(k); else if(new Set(vs.map(String)).size <= 20) cat.push(k); });
  return {cat, num};
}
const titleOf = (L, p) => p[L.cat?.title] ?? p.name ?? p.VILLNAME ?? p.stop ?? p.key ?? "";
// 類別清單：依筆數排序，最多 12 類，其餘併為「其他」
function classList(L){
  const f = L.style.field, cnt = new Map();
  rowsOf(L).forEach(r => { const v = String(r[f] ?? ""); if(v && v !== "None") cnt.set(v, (cnt.get(v) || 0) + 1); });
  const all = [...cnt.entries()].sort((a, b) => b[1] - a[1]), top = all.length > 12 ? all.slice(0, 11) : all;
  const other = all.length > 12 ? all.slice(11).reduce((s, e) => s + e[1], 0) : 0;
  const cls = L.style.classes || (L.style.classes = {});
  const icon0 = L.style.icon && L.style.icon !== "none" ? L.style.icon : (L.cat?.icon || "none");
  top.forEach(([v], i) => { if(!cls[v]){ const s = SEM[f]?.[v]; cls[v] = {color:s ? s[0] : PALETTE[i % PALETTE.length], icon:L.geom === "point" ? (s?.[1] || icon0) : "none", on:true}; } });
  if(other && !cls["~其他"]) cls["~其他"] = {color:"#C9C3BA", icon:L.geom === "point" ? icon0 : "none", on:true};
  return {top, other, all};
}
function breaks(L, field, k){ return quantiles(rowsOf(L).map(r => +r[field]), k); }

/* ---------- 樣式 → MapLibre §STYLE ---------- */
function colorExpr(L){
  const s = L.style;
  if(s.mode === "category" && s.field){
    const {top} = classList(L); if(!top.length) return s.color;
    const e = ["match", ["to-string", ["get", s.field]]]; top.forEach(([v]) => e.push(v, s.classes[v].color)); e.push(s.classes["~其他"]?.color || "#C9C3BA"); return e;
  }
  if(s.mode === "numeric" && s.field && L.geom !== "line"){ const b = breaks(L, s.field, 5); if(b.length){ const e = ["step", ["to-number", ["get", s.field], 0], T.seq[0]]; b.forEach((x, i) => e.push(x, T.seq[i + 1])); return e; } }
  if(s.mode === "bands"){ const ts = L.analysis.result.times, cols = bandColors(ts.length); const e = ["match", ["get", "min"]]; ts.forEach((t, i) => e.push(t, cols[i])); e.push(T.seq[0]); return e; }
  return s.color;
}
function iconExpr(L){
  const s = L.style;
  if(s.mode === "category" && s.field){ const {top} = classList(L); if(top.length){ const e = ["match", ["to-string", ["get", s.field]]]; top.forEach(([v]) => e.push(v, `ic-${s.classes[v].icon || "none"}`)); e.push(`ic-${s.classes["~其他"]?.icon || "none"}`); return e; } }
  return `ic-${s.icon || "none"}`;
}
function classFilter(L){
  const s = L.style; if(s.mode !== "category" || !s.field) return null;
  const {top} = classList(L), on = top.filter(([v]) => s.classes[v].on).map(e => e[0]), off = top.filter(([v]) => !s.classes[v].on).map(e => e[0]);
  const otherOn = s.classes["~其他"] ? s.classes["~其他"].on : true;
  if(!off.length && otherOn) return null;
  const e = ["match", ["to-string", ["get", s.field]]]; if(on.length) e.push(on, true); if(off.length) e.push(off, false); e.push(otherOn); return e;
}
function bandColors(n){ return n === 1 ? [T.seq[3]] : n === 2 ? [T.seq[4], T.seq[1]] : n === 3 ? [T.seq[4], T.seq[2], T.seq[0]] : T.seq.slice().reverse().slice(0, n); }
function widthExpr(L){
  const s = L.style;
  if(L.geom === "line" && s.mode === "numeric" && s.field){ const b = breaks(L, s.field, 4); if(b.length){ const e = ["step", ["to-number", ["get", s.field], 0], LINE_W[0]]; b.forEach((x, i) => e.push(x, LINE_W[Math.min(i + 1, 3)])); return e; } }
  return s.width;
}
const ids = L => L.geom === "raster" ? [`u${L.uid}`] : L.geom === "fill" ? [`u${L.uid}`, `u${L.uid}-o`] : L.geom === "point" ? [`u${L.uid}-h`, `u${L.uid}`, `u${L.uid}-i`] : [`u${L.uid}`, `u${L.uid}-d`];
function paint(L){
  const s = L.style, vis = L.visible ? "visible" : "none", src = {source:`s${L.uid}`, ...(L.srcLayer ? {"source-layer":L.srcLayer} : {})};
  if(L.geom === "raster") return [{id:`u${L.uid}`, type:"raster", ...src, layout:{visibility:vis}, paint:{"raster-opacity":s.opacity ?? .75, "raster-fade-duration":150}}];
  const f = classFilter(L), fl = f ? {filter:f} : {};
  if(L.geom === "point"){
    const col = ["coalesce", ["get", "_color"], colorExpr(L)];
    return [
      {id:`u${L.uid}-h`, type:"circle", ...src, ...fl, layout:{visibility:vis}, paint:{"circle-radius":s.size / 2 + s.strokeWidth + 1.5, "circle-color":"#FFFFFF", "circle-opacity":.9 * s.opacity}},
      {id:`u${L.uid}`, type:"circle", ...src, ...fl, layout:{visibility:vis}, paint:{"circle-radius":s.size / 2, "circle-color":col, "circle-stroke-color":s.stroke, "circle-stroke-width":s.strokeWidth, "circle-opacity":s.opacity, "circle-stroke-opacity":s.opacity}},
      {id:`u${L.uid}-i`, type:"symbol", ...src, ...fl, layout:{visibility:vis, "icon-image":iconExpr(L), "icon-size":s.size * .62 / 24, "icon-allow-overlap":true, "icon-ignore-placement":true}, paint:{"icon-opacity":s.opacity}}
    ];
  }
  if(L.geom === "line"){
    const ln = {type:"line", ...src, layout:{visibility:vis, "line-cap":"round", "line-join":"round"},
      paint:{"line-color":s.mode === "numeric" ? s.color : ["coalesce", ["get", "_color"], colorExpr(L)], "line-width":widthExpr(L), "line-opacity":s.opacity, ...(s.dash ? {"line-dasharray":[2, 1.5]} : {})}};
    if(!s.dashBy) return [{id:`u${L.uid}`, ...ln, ...fl}];
    // 第十版：依欄位分實線與虛線（例如研究繪製水路的「待查證」）
    const c = ["==", ["to-string", ["get", s.dashBy.field]], s.dashBy.value], both = x => f ? ["all", f, x] : x;
    return [{id:`u${L.uid}`, ...ln, filter:both(["!", c])}, {id:`u${L.uid}-d`, ...ln, layout:{...ln.layout, "line-cap":"butt"}, paint:{...ln.paint, "line-dasharray":[2, 1.6]}, filter:both(c)}];
  }
  const none = s.mode === "none";
  return [
    {id:`u${L.uid}`, type:"fill", ...src, ...fl, layout:{visibility:vis}, paint:{"fill-color":none ? "#FFFFFF" : colorExpr(L), "fill-opacity":none ? 0 : s.opacity}},
    {id:`u${L.uid}-o`, type:"line", ...src, ...fl, layout:{visibility:vis}, paint:{"line-color":s.strokeMatch ? ["coalesce", ["get", "_color"], colorExpr(L)] : s.stroke, "line-width":s.strokeMatch ? ["interpolate", ["linear"], ["zoom"], 12, 1.5, 16, 3, 18, 5] : s.strokeWidth, ...(s.dash ? {"line-dasharray":[4, 4]} : {})}}
  ];
}
const srcDef = L => L.data ? {type:"geojson", data:L.data} : L.geom === "raster" ? {type:"raster", tiles:[L.cat.url], tileSize:256, maxzoom:L.cat.max, attribution:L.cat.attr} : tile(L.src);
function mount(L){
  if(!map.getSource(`s${L.uid}`)) map.addSource(`s${L.uid}`, srcDef(L));
  ids(L).forEach(id => map.getLayer(id) && map.removeLayer(id));
  paint(L).forEach(def => map.addLayer(def, "anchor"));
  restack();
}
function unmount(L){ ids(L).forEach(id => map.getLayer(id) && map.removeLayer(id)); if(map.getSource(`s${L.uid}`)) map.removeSource(`s${L.uid}`); dropLabels(L); }
function restack(){ [...layers].reverse().forEach(L => ids(L).forEach(id => map.getLayer(id) && map.moveLayer(id, "anchor"))); }
function refresh(L){ mount(L); labels(L); renderCards(); renderLegend(); save(); }
/* 第十版之十五：主題群組整組隱藏／顯示。隱藏時記住每層原本的開關，顯示時還原 */
function groupMembers(gid){ const tops = layers.filter(L => !L.parent && (L.theme || "_own") === gid); return tops.flatMap(L => [L, ...kidsOf(L)]); }
function setGroupVisible(gid){
  const M = groupMembers(gid); if(!M.length) return;
  const show = !M.some(L => L.visible);
  M.forEach(L => {
    if(show){ L.visible = L._gv ?? !L.parent; delete L._gv; }
    else { L._gv = L.visible; L.visible = false; }
    ids(L).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", L.visible ? "visible" : "none")); labels(L);
  });
  if(show && !M.some(L => L.visible)){ M.filter(L => !L.parent).forEach(L => { L.visible = true; ids(L).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", "visible")); labels(L); }); }
  renderCards(); renderLegend(); save();
}
function setVisible(L, on){ L.visible = on; ids(L).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none")); labels(L); renderCards(); renderLegend(); save(); }

/* ---------- 新增與移除 §LAYERS ---------- */
function defaultStyle(geom, over){
  const base = geom === "point" ? {mode:"single", color:T.cat[0], size:18, stroke:"#FFFFFF", strokeWidth:1.5, opacity:1, icon:"none", label:false}
    : geom === "line" ? {mode:"single", color:T.indigo, width:2.5, opacity:.9, dash:false}
    : {mode:"single", color:T.cat[0], opacity:.6, stroke:T.ink3, strokeWidth:1, dash:false};
  return {...base, ...over};
}
const kidsOf = L => layers.filter(x => x.parent === L.uid);
const parentOf = L => layers.find(x => x.uid === L.parent);
const byUid = uid => layers.find(x => x.uid === +uid);
async function addSite(id, opts = {}){
  const c = CATI[id]; if(!c || layers.some(L => L.src === id)) return;
  const L = {uid:uidSeq++, kind:"site", src:id, cat:c, name:c.name, geom:c.geom, visible:true, open:opts.open ?? false, sec:{style:true, fx:false, items:false},
    style:defaultStyle(c.geom, {...c.style, icon:c.style.icon ?? (c.geom === "point" ? c.icon : undefined)})};
  if(c.geom === "fill" && c.style.mode === "none") Object.assign(L.style, {stroke:T.village, strokeWidth:1, dash:true});
  if(opts.style) L.style = opts.style;
  if(c.geom === "raster") L.style = {opacity:c.style.opacity ?? .75, ...(opts.style || {})};
  else try{ const rows = await attrs(id); if(c.asPoints) L.data = rowsToPoints(rows); else L.srcLayer = id; }
  catch(e){ toast(e.message); return; }
  if(opts.visible === false) L.visible = false;
  layers.forEach(x => { if(!opts.keepOpen) x.open = x.open && false; });
  layers.unshift(L); mount(L); labels(L); renderCards(); renderLegend(); renderCatalog(); save();
  return L;
}
function addData(name, geojson, kind, extra = {}){
  const types = new Set(geojson.features.map(f => f.geometry && f.geometry.type));
  const geom = extra.geom || [...types].some(t => /Polygon/.test(t)) ? (extra.geom || "fill") : [...types].some(t => /LineString/.test(t)) ? "line" : "point";
  geojson.features.forEach((f, i) => { f.properties = {...(f.properties || {}), _fid:i}; });
  const {style:st, ...rest} = extra;
  const L = {uid:uidSeq++, kind, name, geom, data:geojson, visible:true, open:true, sec:{style:true, fx:false, items:true}, ...rest, style:defaultStyle(geom, st || {})};
  if(!extra.parent) layers.forEach(x => x.open = false);
  layers.unshift(L); mount(L); labels(L); renderCards(); renderLegend(); save();
  return L;
}
function removeLayer(uid){
  const L = byUid(uid); if(!L) return;
  const gone = [L, ...kidsOf(L)];
  if(cmp && gone.some(x => x.uid === cmp.a || x.uid === cmp.b)) endCompare(true);
  gone.forEach(unmount); layers = layers.filter(x => !gone.includes(x));
  if(sel && gone.some(x => x.uid === sel.uid)) clearSel();
  if(gone.some(x => x.uid === activeUid)) setActive(layers.find(x => !x.parent) || null, true);
  if(gone.length > 1) toast(`已移除「${L.name}」與 ${gone.length - 1} 個分析步驟。`);
  renderCards(); renderLegend(); renderCatalog(); save();
}
function reorder(L, dir){
  const tops = layers.filter(x => !x.parent), i = tops.indexOf(L), j = i + dir; if(j < 0 || j >= tops.length) return;
  if(tops[j].theme !== L.theme){ L.theme = tops[j].theme; layers = tops.flatMap(t => [t, ...kidsOf(t)]); restack(); renderCards(); renderLegend(); save(); return; }   // 先移進相鄰群組
  [tops[i], tops[j]] = [tops[j], tops[i]]; layers = tops.flatMap(t => [t, ...kidsOf(t)]); restack(); renderCards(); renderLegend(); save();
}
/* 第十版之六：拖曳排序。卡片可拖到任何位置（拖進別的群組就歸那一組），群組標題可拖動整組 */
let dragLay = null;
function dropMark(el, after){ document.querySelectorAll("#cards .drop-before,#cards .drop-after").forEach(x => x.classList.remove("drop-before", "drop-after")); if(el) el.classList.add(after ? "drop-after" : "drop-before"); }
function dropTarget(e){
  if(!dragLay) return null;
  if(dragLay.kind === "card"){ const c = e.target.closest("#cards .lgroup:not(.basegroup) .card[data-uid]"); if(c && +c.dataset.uid !== dragLay.uid){ const r = c.getBoundingClientRect(); return {el:c, uid:+c.dataset.uid, after:e.clientY > r.top + r.height / 2}; }
    const g = e.target.closest("#cards .lgroup[data-group]:not(.basegroup)"); if(g) return {el:g, group:g.dataset.group, after:true}; return null; }
  const g = e.target.closest("#cards .lgroup[data-group]:not(.basegroup)"); if(!g || g.dataset.group === dragLay.group) return null;
  const r = g.getBoundingClientRect(); return {el:g, group:g.dataset.group, after:e.clientY > r.top + r.height / 2};
}
$("#cards").addEventListener("dragstart", e => {
  const h = e.target.closest(".lg-head[data-gdrag]"), c = e.target.closest(".card[data-uid]");
  if(h) dragLay = {kind:"group", group:h.dataset.gdrag}; else if(c) dragLay = {kind:"card", uid:+c.dataset.uid}; else return;
  e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "layer"); (h ? h.closest(".lgroup") : c).classList.add("dragging");
});
$("#cards").addEventListener("dragover", e => { const t = dropTarget(e); if(!t) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; dropMark(t.el, t.after); });
$("#cards").addEventListener("dragend", () => { dragLay = null; dropMark(null); document.querySelectorAll("#cards .dragging").forEach(x => x.classList.remove("dragging")); });
$("#cards").addEventListener("drop", e => {
  const t = dropTarget(e); if(!t) return; e.preventDefault(); const d = dragLay; dragLay = null; dropMark(null);
  let tops = layers.filter(x => !x.parent); const gid = L => L.theme || "_own";
  if(d.kind === "card"){
    const L = byUid(d.uid); if(!L) return; tops = tops.filter(x => x !== L);
    if(t.uid != null){ const T0 = byUid(t.uid); L.theme = T0.theme; tops.splice(tops.indexOf(T0) + (t.after ? 1 : 0), 0, L); }
    else { L.theme = t.group === "_own" ? undefined : t.group; const last = tops.map(gid).lastIndexOf(t.group); tops.splice(last < 0 ? tops.length : last + 1, 0, L); }
    justUid = L.uid;
  } else {
    const mv = tops.filter(x => gid(x) === d.group), rest = tops.filter(x => gid(x) !== d.group), idx = rest.map(gid);
    const at = t.after ? idx.lastIndexOf(t.group) + 1 : idx.indexOf(t.group); rest.splice(at < 0 ? rest.length : at, 0, ...mv); tops = rest;
  }
  layers = tops.flatMap(x => [x, ...kidsOf(x)]); restack(); renderCards(); renderLegend(); save();
});

/* ---------- 站上圖資欄 ---------- */
function renderCatalog(){
  const q = $("#catSearch").value.trim(), list = CATALOG.filter(c => !c.retired).filter(c => !q || (c.name + c.desc + c.group + (c.src || "")).includes(q));
  const groups = [...new Set(list.map(c => c.group))], th = themeHTML(q);
  $("#catList").innerHTML = th + (groups.length ? groups.map(g => `<h3>${g}</h3>${list.filter(c => c.group === g).map(c => {
    const on = layers.some(L => L.src === c.id);
    const sym = c.geom === "raster" ? `<i class="sq rastersym" style="width:16px;height:14px"></i>` : c.geom === "point" ? dotSVG(T.cat[0], c.icon, 20) : c.geom === "line" ? `<i class="lnw" style="width:18px;border-top:3px solid ${T.indigo}"></i>` : `<i class="sq" style="width:16px;background:${T.seq[2]}"></i>`;
    return `<div class="cat-item" title="${esc(GEOM_ZH[c.geom] + "｜" + c.desc + (c.grade ? "\n資料等級：" + c.grade : ""))}"><span>${sym}</span><div><b>${esc(c.name)}</b><span class="meta">${GEOM_ZH[c.geom]}｜${esc(c.desc)}${c.grade ? `｜${esc(c.grade)}` : ""}</span></div><button class="info" type="button" data-info aria-expanded="false" aria-label="說明">i</button>${on ? `<span class="added">已加入</span>` : `<button class="btn secondary add" type="button" data-add="${c.id}" aria-label="加入${esc(c.name)}">＋</button>`}</div>`;
  }).join("")}`).join("") : th ? "" : `<p class="hint" style="margin-top:12px">找不到「${esc(q)}」。可以試試公園、早餐、垃圾、人口。</p>`);
}
$("#catSearch").oninput = renderCatalog;
var justUid = null;
$("#catList").addEventListener("click", async e => { const inf = e.target.closest("[data-info]"); if(inf){ const row = inf.closest(".cat-item,.st-row"), on = !row.classList.contains("info-on"); row.classList.toggle("info-on", on); inf.setAttribute("aria-expanded", String(on)); return; } const st = e.target.closest("[data-station]"); if(st){ const mod = stations.find(x => x.id === st.dataset.station)?.module; if(mod){ window.STUDIO_MODULES?.[mod]?.toggle(); return; } if(st.getAttribute("aria-disabled") !== "true") useTheme(st.dataset.station); return; } const b = e.target.closest("[data-add]"); if(!b) return; b.disabled = true; const L = await addSite(b.dataset.add); if(L){ justUid = L.uid; setActive(L); toast(`已加入「${L.name}」，在「圖層」分頁的「自己加入的」群組。`); } });
document.querySelectorAll("[data-col]").forEach(b => b.onclick = () => { const c = $("#" + b.dataset.col); fold(b.dataset.col, !c.classList.contains("folded")); saveUI(); });

/* ---------- 圖層卡片 §CARDS ---------- */
const EYE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0112 5c6 0 10 7 10 7a17 17 0 01-3.2 3.9M6.1 6.6C3.6 8.3 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.3-1"/></svg>`;
const CHEV = `<svg width="12" height="12" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
function symHTML(L, size = 18){
  const s = L.style;
  if(L.geom === "raster") return `<i class="sq rastersym"></i>`;
  if(s.mode === "bands"){ const cols = bandColors(L.analysis.result.times.length); return `<span style="display:flex;width:18px;height:10px">${cols.map(c => `<i style="flex:1;background:${c}"></i>`).join("")}</span>`; }
  if(s.mode === "numeric" && L.geom !== "line") return `<span style="display:flex;width:18px;height:10px">${[T.seq[0], T.seq[2], T.seq[4]].map(c => `<i style="flex:1;background:${c}"></i>`).join("")}</span>`;
  if(L.geom === "point"){ if(s.mode === "category"){ const {top} = classList(L); const v = top[0]?.[0]; return dotSVG(v ? s.classes[v].color : s.color, v ? s.classes[v].icon : s.icon, size); } return dotSVG(s.color, s.icon, size); }
  if(L.geom === "line") return `<i class="lnw" style="border-top:${s.mode === "numeric" ? 4 : 3}px ${s.dash ? "dashed" : "solid"} ${s.mode === "category" ? (s.classes?.[classList(L).top[0]?.[0]]?.color || s.color) : s.color}"></i>`;
  if(s.mode === "none") return `<i class="lnw" style="border-top:1px dashed ${s.stroke}"></i>`;
  return `<i class="sq" style="background:${s.mode === "category" ? (s.classes?.[classList(L).top[0]?.[0]]?.color || s.color) : s.color};opacity:${Math.max(.35, s.opacity)}"></i>`;
}
function countOf(L){ return L.data ? L.data.features.length : (attrCache[L.src] || []).length; }
function metaOf(L){
  if(L.parent){ const a = L.analysis, r = a.result;
    if(a.tool === "iso" && r.as !== "grid"){ const st = r.stats, mid = st[Math.min(1, st.length - 1)]; return `${mid.min} 分鐘內 ${mid.pct.toFixed(1)}% 人口`; }
    if(a.tool === "load" || a.tool === "zone") return `每處平均服務 ${fmt(r.avg)} 人`;
    if(a.tool === "zonal") return `${a.params.maxMin} 分鐘內 ${r.pct.toFixed(1)}% 人口`;
    if(a.tool === "flow") return `${fmt(r.segs)} 段有人經過`;
    if(a.tool === "share") return `平均每人 ${r.meanA} m²，${r.belowPct.toFixed(0)}% 人口未達 ${r.std} m²`;
    return r.as === "grid" ? `${fmt(L.data.features.length)} 格` : `${fmt(L.data.features.length)} 處服務範圍`; }
  if(L.geom === "raster") return `參考圖　不透明度 ${Math.round((L.style.opacity ?? .75) * 100)}%`;
  const how = L.style.mode === "category" ? `依${fieldName(L.style.field)}` : L.style.mode === "numeric" ? `依${fieldName(L.style.field)}${L.geom === "line" ? "變化粗細" : "分級"}` : "";
  return [`${GEOM_ZH[L.geom]}　${fmt(countOf(L))} ${L.geom === "point" ? "處" : "筆"}`, how].filter(Boolean).join("　");
}
function renderCards(){
  const tops = layers.filter(L => !L.parent);
  const fixed = `<section class="card"><div class="card-head"><span class="caret"></span><span class="eye" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 018 0v3"/></svg></span><span class="sym"><i class="lnw" style="border-top:2px solid ${T.boundary}"></i></span><span class="txt"><span class="ln">苗栗市市界</span><span class="lm">工作範圍，固定在最上層</span></span></div></section>`;
  // 第十版之五：每個圖層都在一個群組裡（主題圖資一組、自己加入的一組），群組可收合
  const groups = []; tops.forEach((L, i) => { const g = L.theme || "_own"; let G = groups[groups.length - 1]; if(!G || G.id !== g){ G = {id:g, items:[]}; groups.push(G); } G.items.push([L, i]); });
  const gTitle = id => id === "_own" ? "自己加入的" : (stations.find(s => s.id === id)?.title || id);
  const gHTML = G => { const fold = groupFold.has(G.id), on = groupMembers(G.id).some(L => L.visible);
    return `<section class="lgroup${fold ? " fold" : ""}${on ? "" : " hid"}" data-group="${esc(G.id)}" data-ai="layer-group"><div class="lg-head" draggable="true" data-gdrag="${esc(G.id)}" title="拖曳標題可移動整組"><span class="grip" aria-hidden="true">⋮⋮</span><button class="caret" type="button" data-gfold="${esc(G.id)}" aria-expanded="${!fold}" aria-label="${fold ? "展開" : "收合"}群組">${CHEV}</button><button class="eye geye" type="button" data-gvis="${esc(G.id)}" aria-pressed="${on}" aria-label="${on ? "隱藏" : "顯示"}整組：${esc(gTitle(G.id))}" title="${on ? "隱藏" : "顯示"}整組">${on ? EYE : EYE_OFF}</button><b>${esc(gTitle(G.id))}</b><span class="n">${G.items.length}</span>${G.id !== "_own" ? `<button class="lg-rm" type="button" data-theme-rm="${esc(G.id)}" title="把這組圖層從地圖移除">移除整組</button>` : ""}</div><div class="lg-body">${G.items.map(([L, i]) => cardHTML(L, i, tops.length)).join("")}</div></section>`; };
  const modOn = stations.filter(x => x.module && window.STUDIO_MODULES?.[x.module]?.isOn());
  const modHTML = modOn.map(x => `<section class="lgroup" data-group="${esc(x.id)}"><div class="lg-head"><b>${esc(x.title)}</b><span class="n">${esc(window.STUDIO_MODULES[x.module].count?.() || "")}</span><button class="lg-rm" type="button" data-module-rm="${esc(x.module)}" title="把這組從地圖移除">移除整組</button></div><div class="lg-body"><p class="hint" style="margin:6px 10px 10px">${esc(window.STUDIO_MODULES[x.module].hint?.() || "")}</p></div></section>`).join("");
  $("#layCount").textContent = (tops.length || modOn.length) ? `地圖上的圖層（${tops.length + modOn.length}）` : "地圖上的圖層";
  $("#cards").innerHTML = modHTML + (tops.length ? groups.map(gHTML).join("") : (modOn.length ? "" : `<div class="empty"><p>地圖上還沒有圖層。先開一組主題圖資看看。</p><button class="btn secondary" type="button" data-help-go="cat">到「資料」挑主題</button></div>`)) + `<section class="lgroup basegroup"><div class="lg-head"><b>範圍與底圖</b></div><div class="lg-body">${fixed}${refVilCard()}${basemapCard()}</div></section>`;
  if(justUid != null){ const el = $(`#cards [data-uid="${justUid}"]`); if(el){ el.classList.add("just"); el.scrollIntoView({block:"nearest"}); } justUid = null; }
  placeMenus();
}
/* 第十版之九：卡片內的「⋯」選單以固定定位顯示，避免被群組框或捲動區裁切；下方空間不足時往上開 */
document.addEventListener("scroll", e => { if(e.target instanceof Element && e.target.closest("#layPane")) placeMenus(); }, true);
addEventListener("resize", () => placeMenus());
function placeMenus(){
  document.querySelectorAll("#cards .more > .menu").forEach(m => {
    const b = m.parentElement.querySelector(":scope > button"); if(!b) return;
    const r = b.getBoundingClientRect(); m.classList.add("floatmenu");
    const w = m.offsetWidth, h = m.offsetHeight;
    const top = r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - 4 - h) : r.bottom + 4;
    m.style.top = `${top}px`; m.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
  });
}
function cardHTML(L, i, n){
  const isSel = sel && sel.uid === L.uid;
  return `<section class="card${L.visible ? "" : " off"}${activeUid === L.uid ? " active" : ""}" draggable="true" title="拖曳可調整上下順序" data-uid="${L.uid}" data-ai="layer-card" data-ai-geom="${L.geom}" data-ai-kind="${L.kind}">
    <div class="card-head">
      <button class="caret" type="button" data-act="open" aria-expanded="${!!L.open}" aria-label="${L.open ? "收合" : "展開"}${esc(L.name)}">${CHEV}</button>
      <button class="eye" type="button" data-act="vis" aria-pressed="${L.visible}" aria-label="${L.visible ? "隱藏" : "顯示"}${esc(L.name)}">${L.visible ? EYE : EYE_OFF}</button>
      <button class="sym symq" type="button" data-act="fine" title="在右側調整樣式" aria-label="調整${esc(L.name)}的樣式">${symHTML(L)}</button>
      <button class="txt" type="button" data-act="open" title="${esc(metaOf(L))}"><span class="ln">${esc(L.name)}</span><span class="lm">${esc(metaOf(L))}</span></button>
      ${L.stale ? `<span class="tag warn" title="專案檔建立後，站上圖資已更新">圖資已更新</span>` : editable(L) ? `<button class="pill editpill" type="button" data-act="edit" aria-pressed="${editing?.uid === L.uid}" title="在地圖上新增或調整">${editing?.uid === L.uid ? "編輯中" : "編輯"}</button>` : ""}
      ${L.geom !== "raster" || true ? `<button class="qbtn" type="button" data-act="fine" aria-pressed="${sideMode === "style" && sel?.uid === L.uid && !sideFolded}" title="樣式：分類、顏色、大小、透明度" aria-label="${esc(L.name)}的樣式">${PAL_SVG}</button>` : ""}
      <div class="more"><button type="button" data-act="menu" aria-haspopup="true" aria-label="${esc(L.name)}的更多操作">⋯</button>${L.menu ? `<div class="menu" role="menu">
        <button type="button" role="menuitem" data-act="table">在資料列顯示</button>
        <button type="button" role="menuitem" data-act="zoom">縮放到圖層</button>
        <button type="button" role="menuitem" data-act="about">圖資說明</button>
        ${L.geom === "point" && L.data ? `<button type="button" role="menuitem" data-act="dup">複製為可編輯圖層（做方案）</button>` : ""}
        <button type="button" role="menuitem" data-act="cmp">與其他圖層比對</button>
        <button type="button" role="menuitem" data-act="rename">重新命名</button>
        <hr><button type="button" role="menuitem" data-act="up" ${i === 0 ? "disabled" : ""}>上移一層</button><button type="button" role="menuitem" data-act="down" ${i === n - 1 ? "disabled" : ""}>下移一層</button>
        <hr><button type="button" role="menuitem" class="danger" data-act="remove">移除圖層</button></div>` : ""}</div>
    </div>
    ${L.open ? `<div class="card-body">${fxSec(L)}</div>` : ""}
  </section>`;
}
function subHead(L, key, title, right = ""){ return `<div class="sub-head"><button class="st" type="button" data-act="sec" data-sec="${key}" aria-expanded="${!!L.sec[key]}">${CHEV}${title}</button>${L.sec[key] ? right : ""}</div>`; }

/* 樣式段：依哪個欄位、類別開關；顏色與圖示集中在「符號」編輯器，尺寸類設定在右側「微調」 */
const PAL_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a9 9 0 010-18c4.97 0 9 3.58 9 8 0 2.5-2 4-4.5 4H15a2 2 0 00-1.5 3.3A1.6 1.6 0 0112 21z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16.5" cy="10.5" r="1"/></svg>`;
const SLD_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>`;
const canSym = L => { const m = L.style.mode; return m === "category" || m === "single" || (m === "numeric" && L.geom === "line"); };
function styleSec(L, inSide){
  const s = L.style;
  if(L.geom === "raster") return `<div class="sub"><label class="lbl">不透明度<output class="num">${Math.round((s.opacity ?? .75) * 100)}%</output></label><input type="range" data-act="range" data-key="opacity" min=".1" max="1" step=".05" value="${s.opacity ?? .75}" aria-label="不透明度"><p class="hint">${esc(L.cat.attr)}。${esc(L.cat.note || "")}</p></div>`;
  const F = fieldsOf(L);
  const opts = [["single", "單一樣式"], ...(L.geom === "fill" ? [["none", "只畫界線"]] : []), ...F.cat.map(f => [`category:${f}`, `依${fieldName(f)}分類`]), ...F.num.map(f => [`numeric:${f}`, `依${fieldName(f)}${L.geom === "line" ? "變粗細" : "分級"}`])];
  const cur = s.mode === "category" || s.mode === "numeric" ? `${s.mode}:${s.field}` : s.mode;
  const pick = `<select data-act="mode" aria-label="${esc(L.name)}的樣式方式">${opts.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  const fineOn = sideMode === "style" && sel?.uid === L.uid && !sideFolded;
  const tools = s.mode === "bands" ? "" : `<span class="tools">${canSym(L) ? `<button class="pill" type="button" data-act="sym" aria-label="編輯${esc(L.name)}的顏色與圖示">${PAL_SVG}符號</button>` : ""}<button class="pill" type="button" data-act="fine" aria-pressed="${fineOn}" aria-label="在右側微調${esc(L.name)}的大小、外框與透明度">${SLD_SVG}微調</button></span>`;
  let body = "";
  if(L.sec.style || inSide){
    body = s.mode === "bands" ? "" : `<div class="mode-row">${pick}</div>`;
    const sym = c => L.geom === "point" ? dotSVG(c.color, c.icon, 22) : L.geom === "line" ? `<i class="lnw" style="border-top:3px solid ${c.color}"></i>` : `<i class="sq" style="width:16px;height:12px;background:${c.color}"></i>`;
    if(s.mode === "category"){
      const {top, other} = classList(L);
      const row = (v, label, n) => { const c = s.classes[v]; return `<div class="cls-row${c.on ? "" : " off"}">
        <input type="checkbox" data-act="cls-on" data-val="${esc(v)}" ${c.on ? "checked" : ""} aria-label="在地圖顯示${esc(label)}">
        <button class="symbtn" type="button" data-act="cls-color" data-val="${esc(v)}" aria-label="編輯${esc(label)}的符號">${sym(c)}</button>
        <span class="lab">${esc(label)}</span><span class="n">${fmt(n)}</span></div>`; };
      body += `<div class="cls">${top.map(([v, n]) => row(v, v, n)).join("")}${other ? row("~其他", "其他", other) : ""}</div>`;
    } else if(s.mode === "single" || (s.mode === "numeric" && L.geom === "line")){
      body += `<div class="cls"><div class="cls-row"><span></span><button class="symbtn" type="button" data-act="cls-color" data-val="~single" aria-label="編輯符號">${sym(s)}</button><span class="lab">${s.mode === "numeric" ? "線色（粗細依數值）" : "全部"}</span><span class="n">${fmt(countOf(L))}</span></div></div>`;
      if(s.mode === "numeric"){ const b = breaks(L, s.field, 4); body += `<p class="hint num">粗細分四級，門檻 ${b.map(nice).join("、")}</p>`; }
    } else if(s.mode === "numeric"){
      const b = breaks(L, s.field, 5);
      body += `<div class="lg-ramp" style="margin-top:6px">${T.seq.slice(0, b.length + 1).map(c => `<i style="background:${c}"></i>`).join("")}</div><p class="hint num">依筆數等分 ${b.length + 1} 級，門檻 ${b.map(nice).join("、")}</p>`;
    } else if(s.mode === "bands"){
      const ts = L.analysis.result.times, cols = bandColors(ts.length);
      body += `<div class="cls">${ts.map((t, i) => `<div class="cls-row"><span></span><span class="symbtn"><i class="sq" style="width:16px;height:12px;background:${cols[i]}"></i></span><span class="lab">${t} 分鐘內</span><span></span></div>`).join("")}</div>`;
    } else if(s.mode === "none"){
      body += `<p class="hint">只畫界線，不填色。</p>`;
    }
  }
  if(inSide) return body;
  return `<div class="sub">${subHead(L, "style", "樣式", tools)}${body}</div>`;
}
/* 右側「微調」的內容：整個圖層的大小、外框、透明度 */
function fineHTML(L){
  const s = L.style;
  const rng = (key, label, min, max, step, unit) => `<label class="lbl" for="fine-${key}">${label}<output class="num">${key === "opacity" ? Math.round(s[key] * 100) + "%" : s[key] + unit}</output></label><input id="fine-${key}" type="range" data-side="range" data-key="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${s[key]}">`;
  const chk = (key, label) => `<label class="lbl chk">${label}<input type="checkbox" data-side="${key}" ${s[key] ? "checked" : ""}></label>`;
  const lf = [...new Set(rowsOf(L).slice(0, 200).flatMap(r => Object.keys(r)))].filter(k => !HIDE.has(k));
  const lsel = `<label class="lbl">名稱取自<select data-side="labelField" aria-label="名稱取自哪個欄位"><option value="">預設名稱</option>${lf.map(k => `<option value="${esc(k)}" ${s.labelField === k ? "selected" : ""}>${esc(fieldName(k))}</option>`).join("")}</select></label>`;
  if(L.geom === "point") return `<fieldset><legend>符號大小與外框</legend>${rng("size", "符號大小", 8, 32, 1, " px")}${rng("strokeWidth", "外框粗細", 0, 3, .5, " px")}</fieldset><fieldset><legend>透明度與名稱</legend>${rng("opacity", "不透明度", .1, 1, .05, "")}${chk("label", "在地圖上顯示名稱（放大到街區時）")}${lsel}</fieldset>`;
  if(L.geom === "line") return `<fieldset><legend>線條</legend>${s.mode === "numeric" ? `<p class="hint">線寬依數值分級，這裡只調透明度與虛線。</p>` : rng("width", "線寬", .5, 12, .5, " px")}${rng("opacity", "不透明度", .1, 1, .05, "")}${chk("dash", "虛線")}</fieldset>`;
  return `<fieldset><legend>填色與外框</legend>${s.mode === "none" ? "" : rng("opacity", "填色不透明度", .1, 1, .05, "")}${rng("strokeWidth", "外框粗細", 0, 4, .5, " px")}${chk("dash", "虛線外框")}</fieldset>`;
}
function resetStyle(L){ const c = L.cat; L.style = defaultStyle(L.geom, c ? {...c.style, icon:c.style.icon ?? (L.geom === "point" ? c.icon : undefined)} : L.kind === "analysis" ? {mode:"bands", opacity:.72, strokeWidth:0} : {}); if(c?.style.mode === "none") Object.assign(L.style, {stroke:T.village, strokeWidth:1, dash:true}); refresh(L); }
function openStyle(L){ sel = {uid:L.uid}; setSelGeom(null); sideMode = "style"; sideFolded = false; fxEdit = false; if(activeUid !== L.uid) setActive(L, true); renderSide(); renderCards(); }

/* 效果段：子圖層列表＋加入效果 */
const FXR = window.STUDIO_FX.TOOLS, FXG = window.STUDIO_FX.GROUPS;
const FX = {
  ...Object.fromEntries(Object.entries(FXR).map(([k, t]) => [k, {label:t.label, desc:t.q, needs:t.in[0], ready:true, group:t.group, tier:t.tier, engine:t.engine}])),
  load:{label:"服務負荷", desc:"舊版效果，已併入服務分區", needs:"point", ready:true, hidden:true, engine:"net"},
  zonal:{label:"依里彙整", desc:"依里統計點數與涵蓋人口", needs:"point", ready:true, hidden:true, engine:"net"}
};
const NET_BAR = ["iso", "nearest", "zone", "flow"];
const BAR_LABEL = {iso:"可達範圍", nearest:"最近距離", zone:"服務分區", flow:"路網流量"};   // 工具列空間有限，用短名稱；選單用問題式名稱   // 上方工具列：以起點計算、可拖到點位的路網效果
const NEED_ZH = {point:"點圖層", fill:"面圖層"};
function fxSec(L){
  if(L.geom === "raster") return "";
  const kids = kidsOf(L);
  let body = "";
  if(L.sec.fx){
    body = kids.map(k => { const ch = k.analysis?.inputUid && k.analysis.inputUid !== L.uid;
      return `<div class="fxrow${k.visible ? "" : " off"}${sideMode === "effect" && sel?.uid === k.uid ? " sel" : ""}${ch ? " chained" : ""}" data-uid="${k.uid}">
      <button class="eye" type="button" data-act="kvis" data-kid="${k.uid}" aria-pressed="${k.visible}" aria-label="${k.visible ? "隱藏" : "顯示"}${esc(k.name)}">${k.visible ? EYE : EYE_OFF}</button>
      <span class="sym">${symHTML(k)}</span>
      <button class="nm" type="button" data-act="kopen" data-kid="${k.uid}" title="${esc(k.name)}"><b>${ch ? "↳ " : ""}${esc(k.name)}</b></button>
      <div class="more"><button type="button" data-act="kmenu" data-kid="${k.uid}" aria-haspopup="true" aria-expanded="${!!k.menu}" aria-label="${esc(k.name)}的更多操作">⋯</button>${k.menu ? `<div class="menu" role="menu">
        <button type="button" role="menuitem" data-act="kopen" data-kid="${k.uid}">看結果</button><button type="button" role="menuitem" data-act="kedit" data-kid="${k.uid}">改條件</button>
        <button type="button" role="menuitem" data-act="kfx" data-kid="${k.uid}">再加一步</button><hr><button type="button" role="menuitem" class="danger" data-act="kdel" data-kid="${k.uid}">移除</button></div>` : ""}</div></div>`; }).join("");
    if(!kids.length) body = `<p class="hint">還沒有分析步驟。</p>`;
  }
  body += `<button class="btn secondary block fxadd" type="button" data-act="fxmenu" data-ai="apply-effect" aria-haspopup="dialog">＋ 加一步分析</button>`;
  return `<div class="sub">${subHead(L, "fx", `分析步驟${kids.length ? `（${kids.length}）` : ""}`)}${body}</div>`;
}

/* 項目段：可搜尋、依類別分組的清單 */
function itemRows(L){
  const rows = L.data ? L.data.features.map(f => f.properties) : (attrCache[L.src] || []);
  return rows.map((p, i) => ({p, i, t:String(titleOf(L, p) || `第 ${i + 1} 筆`)}));
}
function itemsSec(L){
  const n = countOf(L);
  if(L.cat?.noList) return `<div class="sub">${subHead(L, "items", `項目（${fmt(n)}）`)}${L.sec.items ? `<p class="hint">這個圖層筆數多、名稱不具意義，請用「⋯ → 開啟資料表」查看。</p>` : ""}</div>`;
  let body = "";
  if(L.sec.items){
    const q = (L.q || "").trim(), all = itemRows(L).filter(r => !q || r.t.includes(q) || Object.values(r.p).some(v => String(v).includes(q)));
    const gf = L.style.mode === "category" ? L.style.field : (L.cat?.groupBy || null);
    const big = all.length > 40;
    const item = r => `<button class="item${sel && sel.uid === L.uid && sel.i === r.i ? " sel" : ""}" type="button" data-act="item" data-i="${r.i}">${L.geom === "point" ? dotSVG(featColor(L, r.p), featIcon(L, r.p), 14) : ""}<span>${esc(r.t)}</span></button>`;
    if(gf){
      const groups = new Map(); all.forEach(r => { const k = String(r.p[gf] ?? "（空白）"); if(!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
      const gopen = L.gopen || (L.gopen = {});
      body = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).map(([k, rs]) => {
        const open = q ? true : (gopen[k] ?? !big);
        return `<div class="grp"><button type="button" data-act="grp" data-g="${esc(k)}" aria-expanded="${open}">${CHEV}<b>${esc(k)}</b>　${rs.length}</button>${open ? rs.slice(0, 200).map(item).join("") + (rs.length > 200 ? `<p class="hint">還有 ${rs.length - 200} 筆，請用搜尋縮小範圍。</p>` : "") : ""}</div>`;
      }).join("");
    } else body = all.slice(0, 200).map(item).join("") + (all.length > 200 ? `<p class="hint">還有 ${all.length - 200} 筆，請用搜尋縮小範圍。</p>` : "");
    body = `<div class="items"><label class="search"><input type="search" data-act="q" value="${esc(L.q || "")}" placeholder="搜尋名稱或欄位" aria-label="搜尋${esc(L.name)}的項目"></label>${body || `<p class="hint">沒有符合的項目。</p>`}</div>`;
  }
  return `<div class="sub">${subHead(L, "items", `項目（${fmt(n)}）`)}${body}</div>`;
}
function featColor(L, p){ const s = L.style; if(p._color) return p._color; if(s.mode === "category"){ classList(L); const c = s.classes[String(p[s.field])] || s.classes["~其他"]; return c ? c.color : s.color; } return s.color; }
function featIcon(L, p){ const s = L.style; if(s.mode === "category"){ const c = s.classes[String(p[s.field])] || s.classes["~其他"]; return c ? c.icon : s.icon; } return s.icon; }

/* 卡片事件（第十版之八：右側樣式區共用） */
const cardClick = e => {
  const card = e.target.closest(".card[data-uid]"); if(!card) return;
  const L = byUid(card.dataset.uid), t = e.target.closest("[data-act]"); if(!t) return;
  const act = t.dataset.act;
  if(act !== "menu" && L.menu){ L.menu = false; }
  switch(act){
    case "open": { const o = !L.open; layers.forEach(x => { if(!x.parent) x.open = false; }); L.open = o; setActive(L); break; }   // 一次只展開一張
    case "vis": setVisible(L, !L.visible); break;
    case "edit": if(editing?.uid === L.uid) stopEdit(); else { setActive(L); startEdit(L, "add"); renderCards(); } break;
    case "menu": layers.forEach(x => { if(x !== L) x.menu = false; }); L.menu = !L.menu; renderCards(); break;
    case "table": setActive(L); $("#rowsBox").classList.remove("folded"); $("#rowsToggle").setAttribute("aria-expanded", "true"); layout(); break;
    case "zoom": zoomTo(L); renderCards(); break;
    case "dup": { const fc = {type:"FeatureCollection", features:L.data.features.map(f => ({type:"Feature", properties:{...f.properties}, geometry:JSON.parse(JSON.stringify(f.geometry))}))};
      const st = JSON.parse(JSON.stringify(L.style)); const N = addData(`${L.name}（方案）`, fc, "draw", {style:st}); if(L.cat) N.cat = {...L.cat, entries:L.cat.entries}; N.src = L.src; setActive(N);
      toast("已複製成可編輯圖層。點選點位可刪除；選取這個圖層後按「畫點位」可加入新點。"); break; }
    case "cmp": openCompare(L.uid); break;
    case "about": sel = {uid:L.uid}; setSelGeom(null); sideMode = "about"; sideFolded = false; renderSide(); renderCards(); break;
    case "rename": { const v = prompt("新的圖層名稱", L.name); if(v && v.trim()){ L.name = v.trim(); renderLegend(); save(); } renderCards(); break; }
    case "up": reorder(L, -1); break;
    case "down": reorder(L, 1); break;
    case "remove": removeLayer(L.uid); break;
    case "sec": L.sec[t.dataset.sec] = !L.sec[t.dataset.sec]; renderCards(); break;
    case "cls-color": openSym(t, L, t.dataset.val); break;
    case "sym": openSym(t, L); break;
    case "fine": if(e.currentTarget === $("#side")) break; if(sideMode === "style" && sel?.uid === L.uid && !sideFolded){ sideFolded = true; renderSide(); renderCards(); } else openStyle(L); break;
    case "reset": resetStyle(L); break;
    case "kvis": { const K = byUid(t.dataset.kid); setVisible(K, !K.visible); break; }
    case "kmenu": { const K = byUid(t.dataset.kid); layers.forEach(x => { if(x !== K) x.menu = false; }); K.menu = !K.menu; renderCards(); break; }
    case "kdel": { const K = byUid(t.dataset.kid); K.menu = false; if(sel?.uid === K.uid) closeSide(); removeLayer(K.uid); break; }
    case "kopen": { const K = byUid(t.dataset.kid); K.menu = false; openEffect(K); break; }
    case "kedit": { const K = byUid(t.dataset.kid); K.menu = false; renderCards(); editEffect(K); break; }
    case "fxmenu": openToolbox(L); break;
    case "kfx": { const K = byUid(t.dataset.kid); K.menu = false; renderCards(); openToolbox(K); break; }
    case "grp": { L.gopen = L.gopen || {}; const g = t.dataset.g; L.gopen[g] = t.getAttribute("aria-expanded") !== "true"; renderCards(); break; }
    case "item": selectItem(L, +t.dataset.i, true); break;
  }
  if(sideMode === "style" && e.currentTarget === $("#side") && t?.tagName === "BUTTON" && !["cls-color", "sym"].includes(act)) renderSide();
};
$("#cards").addEventListener("click", cardClick); $("#side").addEventListener("click", cardClick);
const cardChange = e => {
  const card = e.target.closest(".card[data-uid]"); if(!card) return;
  const L = byUid(card.dataset.uid), act = e.target.dataset.act, s = L.style;
  if(act === "mode"){ const [m, f] = e.target.value.split(":"); s.mode = m; if(f) s.field = f; refresh(L); }
  if(act === "cls-on"){ s.classes[e.target.dataset.val].on = e.target.checked; refresh(L); }
  if(act === "label"){ s.label = e.target.checked; refresh(L); }
  if(act === "dash"){ s.dash = e.target.checked; refresh(L); }
  if(act === "range"){ save(); renderLegend(); }
  if(sideMode === "style") renderSide();
};
$("#cards").addEventListener("change", cardChange); $("#side").addEventListener("change", cardChange);
$("#cards").addEventListener("input", e => {
  const card = e.target.closest(".card[data-uid]"); if(!card) return;
  const L = byUid(card.dataset.uid), act = e.target.dataset.act;
  if(act === "range"){ const k = e.target.dataset.key; L.style[k] = +e.target.value; const o = e.target.previousElementSibling?.querySelector("output"); if(o) o.textContent = k === "opacity" ? Math.round(e.target.value * 100) + "%" : e.target.value + " px"; quickPaint(L, k); }
  if(act === "q"){ L.q = e.target.value; const pos = e.target.selectionStart; renderCards(); const inp = document.querySelector(`.card[data-uid="${L.uid}"] [data-act=q]`); if(inp){ inp.focus(); inp.setSelectionRange(pos, pos); } }
});
$("#cards").addEventListener("toggle", e => { const card = e.target.closest(".card[data-uid]"); if(card && e.target.dataset.act === "more") byUid(card.dataset.uid).moreOpen = e.target.open; }, true);
document.addEventListener("click", e => { if(!e.target.closest(".more") && layers.some(L => L.menu)){ layers.forEach(L => L.menu = false); renderCards(); } });
function quickPaint(L, k){
  const id = `u${L.uid}`, s = L.style;
  if(L.geom === "point"){ map.setPaintProperty(id + "-h", "circle-radius", s.size / 2 + s.strokeWidth + 1.5); map.setPaintProperty(id, "circle-radius", s.size / 2); map.setPaintProperty(id, "circle-stroke-width", s.strokeWidth); map.setLayoutProperty(id + "-i", "icon-size", s.size * .62 / 24);
    ["circle-opacity", "circle-stroke-opacity"].forEach(p => map.setPaintProperty(id, p, s.opacity)); map.setPaintProperty(id + "-h", "circle-opacity", .9 * s.opacity); map.setPaintProperty(id + "-i", "icon-opacity", s.opacity); }
  if(L.geom === "line"){ if(k === "width") map.setPaintProperty(id, "line-width", s.width); if(k === "opacity") map.setPaintProperty(id, "line-opacity", s.opacity); }
  if(L.geom === "raster" && k === "opacity") map.setPaintProperty(id, "raster-opacity", s.opacity);
  if(L.geom === "fill"){ if(k === "opacity" && s.mode !== "none") map.setPaintProperty(id, "fill-opacity", s.opacity); if(k === "strokeWidth") map.setPaintProperty(id + "-o", "line-width", s.strokeWidth); }
}

/* ---------- 符號編輯器：同一個視窗編輯所有類別的顏色與圖示 ---------- */
let popTarget = null;
function symItems(L){ const s = L.style; if(s.mode === "category"){ const {top, other} = classList(L); return [...top.map(([v, n]) => [v, v, n]), ...(other ? [["~其他", "其他", other]] : [])]; } return [["~single", s.mode === "numeric" ? "線色" : "全部", countOf(L)]]; }
function symOf(L, k){ const s = L.style; return k === "~single" ? {color:s.color, icon:s.icon} : s.classes[k]; }
function openSym(anchor, L, key){
  const items = symItems(L); popTarget = {uid:L.uid, key:key && items.some(x => x[0] === key) ? key : items[0][0]};
  renderSym(); const pop = $("#pop"); pop.hidden = false;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  let x = r.right + 14; if(x + w > innerWidth - 12) x = Math.max(12, r.left - w - 14);
  pop.style.left = x + "px"; pop.style.top = Math.max(72, Math.min(r.top - 40, innerHeight - h - 12)) + "px";
  pop.querySelector(".sym-list [aria-pressed=true]")?.focus();
}
function renderSym(){
  const L = byUid(popTarget.uid); if(!L){ closePop(); return; }
  const k = popTarget.key, c = symOf(L, k), pt = L.geom === "point", items = symItems(L);
  const mk = o => pt ? dotSVG(o.color, o.icon, 20) : L.geom === "line" ? `<i class="lnw" style="border-top:3px solid ${o.color}"></i>` : `<i class="sq" style="background:${o.color}"></i>`;
  const pop = $("#pop"); pop.className = "pop sym";
  pop.innerHTML = `<div class="sym-head"><h3>${esc(L.name)}：符號</h3><button class="icon-btn" type="button" data-pop="close" aria-label="關閉符號編輯">${X}</button></div>
    <div class="sym-body"><div class="sym-list" role="group" aria-label="類別">${items.map(([v, label, n]) => `<button type="button" data-k="${esc(v)}" aria-pressed="${v === k}">${mk(symOf(L, v))}<span>${esc(label)}</span><small class="num">${fmt(n)}</small></button>`).join("")}</div>
    <div class="sym-edit"><h4>顏色</h4><div class="grid">${PALETTE.map(col => `<button type="button" data-col="${col}" aria-label="顏色 ${col}" aria-pressed="${String(c.color).toUpperCase() === col}" style="background:${col}"></button>`).join("")}</div>
      <label class="row">自訂顏色<input type="color" data-col-input value="${c.color}" aria-label="自訂顏色"></label>
      ${pt ? `<h4>圖示</h4><div class="grid ic"><button type="button" data-ic="none" aria-pressed="${c.icon === "none"}" aria-label="不使用圖示" title="不使用圖示">○</button>${Object.entries(ICONS).map(([ik, v]) => `<button type="button" data-ic="${ik}" aria-pressed="${c.icon === ik}" title="${v.zh}" aria-label="${v.zh}">${iconSVG(ik, 18)}</button>`).join("")}</div>` : ""}</div></div>
    <div class="sym-foot"><span class="hint">點左邊的類別切換，改動立即套用到地圖</span><button class="btn primary" type="button" data-pop="close">完成</button></div>`;
}
function applyPop(field, val){
  const L = byUid(popTarget.uid); if(!L) return; const s = L.style;
  if(popTarget.key === "~single") s[field] = val; else s.classes[popTarget.key][field] = val;
  refresh(L); renderTable(); renderSym();
  $("#pop").querySelector(`[data-${field === "color" ? "col" : "ic"}="${CSS.escape(val)}"]`)?.focus();
}
$("#pop").addEventListener("click", e => {
  const k = e.target.closest("[data-k]"), col = e.target.closest("[data-col]"), ic = e.target.closest("[data-ic]");
  if(k){ popTarget.key = k.dataset.k; renderSym(); $("#pop").querySelector(`[data-k="${CSS.escape(k.dataset.k)}"]`)?.focus(); return; }
  if(col) applyPop("color", col.dataset.col);
  if(ic) applyPop("icon", ic.dataset.ic);
  if(e.target.closest("[data-pop=close]")) closePop();
});
$("#pop").addEventListener("change", e => { if(e.target.matches("[data-col-input]")) applyPop("color", e.target.value); });
function closePop(){ $("#pop").hidden = true; popTarget = null; }
document.addEventListener("mousedown", e => { if(!$("#pop").hidden && !e.target.closest("#pop") && !e.target.closest("[data-act=cls-color],[data-act=sym],[data-side=sym]")) closePop(); });
document.addEventListener("keydown", e => { if(e.key === "Escape"){ if(!$("#pop").hidden) closePop(); } });

/* ---------- 名稱注記（點圖層，HTML 標記） ---------- */
const labelMarks = {};
function dropLabels(L){ (labelMarks[L.uid] || []).forEach(m => m.remove()); delete labelMarks[L.uid]; }
function labels(L){
  dropLabels(L);
  if(L.geom !== "point" || !L.style.label || !L.visible || !L.data) return;
  const f = L.style.mode === "category" ? L.style : null;
  const feats = L.data.features.filter(ft => !f || (f.classes[String(ft.properties[f.field])] || f.classes["~其他"] || {on:true}).on).slice(0, 400);
  labelMarks[L.uid] = feats.map(ft => { const el = document.createElement("div"); el.className = "ptlabel"; const lv = L.style.labelField ? ft.properties[L.style.labelField] : titleOf(L, ft.properties); el.textContent = lv == null || lv === "None" ? "" : String(lv); return new maplibregl.Marker({element:el, anchor:"bottom"}).setLngLat(ft.geometry.coordinates).addTo(map); });
  zoomLabels();
}
function zoomLabels(){ const on = map.getZoom() >= 14; Object.values(labelMarks).flat().forEach(m => m.getElement().style.display = on ? "" : "none"); vmarks.forEach(m => m.getElement().style.display = refVil && map.getZoom() >= 13.4 ? "" : "none"); }

/* ---------- 選取與右側資料卡 ---------- */
function setSelGeom(g){ map.getSource("sel").setData({type:"FeatureCollection", features:g ? [{type:"Feature", properties:{}, geometry:g}] : []}); }
function clearSel(){ sel = null; setSelGeom(null); if(sideMode === "feature") closeSide(); }
function deselect(){ const had = sel || sideMode; sel = null; setSelGeom(null); if(sideMode) closeSide(); else if(had) renderCards(); highlightTable(); }
window.addEventListener("keydown", e => {
  if(e.key !== "Escape") return;
  const busy = !$("#pop").hidden || armed || fxCtx || drawing || (document.activeElement && document.activeElement.matches("input,select,textarea"));
  if(!busy && (sel || sideMode)) deselect();
}, true);
function geomOfRow(L, i){
  if(L.data) return L.data.features[i]?.geometry;
  const r = attrCache[L.src]?.[i]; if(!r) return null;
  return numish(r.lon) ? {type:"Point", coordinates:[+r.lon, +r.lat]} : null;
}
function selectItem(L, i, fly){
  const p = L.data ? L.data.features[i]?.properties : attrCache[L.src]?.[i]; if(!p) return;
  sel = {uid:L.uid, i, props:p}; const g = geomOfRow(L, i);
  if(L.data && g) setSelGeom(g); else if(g) setSelGeom(g);
  if(fly){
    const bb = !L.data && p.bbox ? (typeof p.bbox === "string" ? JSON.parse(p.bbox) : p.bbox) : null;
    if(bb && bb.length === 4 && (bb[2] - bb[0] > .0005 || bb[3] - bb[1] > .0005)) map.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], {padding:120, maxZoom:17, duration:REDUCED ? 0 : 600});
    else if(g && g.type === "Point") map.easeTo({center:g.coordinates, zoom:Math.max(map.getZoom(), 15.5), duration:REDUCED ? 0 : 600});
    else if(g) fitGeom(g);
  }
  sideMode = "feature"; if(activeUid !== L.uid) setActive(L, true); renderSide(); renderCards(); highlightTable();
}
function fitGeom(g){ fitTo({type:"FeatureCollection", features:[{type:"Feature", geometry:g}]}); }
map.on("click", e => {
  if(drawing || armed || measuring) return;
  const all = layers.filter(L => L.visible).flatMap(ids).filter(id => map.getLayer(id));
  const hits = all.length ? map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], {layers:all}) : [];
  if(!hits.length){ deselect(); return; }
  const f = hits[0], L = byUid(f.layer.id.replace(/^u(\d+).*/, "$1"));
  if(L.parent){ openEffect(L); return; }
  let i = f.properties._fid;
  if(i == null){ const rows = attrCache[L.src] || []; const key = f.properties.key ?? f.properties[L.cat?.title]; i = rows.findIndex(r => String(r.key) === String(f.properties.key) || (key != null && String(r[L.cat?.title]) === String(key))); }
  if(i == null || i < 0){ sel = {uid:L.uid, i:-1, props:f.properties}; setSelGeom(f.geometry); sideMode = "feature"; renderSide(); return; }
  L.open = true; L.sec.items = true;
  selectItem(L, +i, false); setSelGeom(f.geometry);
});
map.on("mousemove", e => {
  $("#coord").textContent = `${e.lngLat.lat.toFixed(4)}°N　${e.lngLat.lng.toFixed(4)}°E`;
  if(drawing) return;
  const all = layers.filter(L => L.visible).flatMap(ids).filter(id => map.getLayer(id));
  const hit = all.length && map.queryRenderedFeatures([[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]], {layers:all}).length;
  map.getCanvas().style.cursor = hit ? "pointer" : "";
});

/* ---------- 右側：資料卡、效果設定、輸出 §SIDE ---------- */
const X = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>`;
function closeSide(){ if(cmp) endCompare(true); sideMode = null; sideFolded = false; fxEdit = false; renderSide(); renderCards(); }
function sideShell(kicker, title, body, foot = ""){ return `<div class="insp-head"><div><p>${kicker}</p><h2>${title}</h2></div><button class="icon-btn" type="button" data-side="close" aria-label="${sideMode === "output" ? "關閉" : "收起細部資訊"}" title="${sideMode === "output" ? "關閉" : "收起，選取仍保留"}">${sideMode === "output" ? X : CHEV_R}</button></div><div class="insp-body">${body}</div>${foot}`; }
const CHEV_R = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M7 7l5 5-5 5M13 7l5 5-5 5"/></svg>`;
const CHEV_L = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M11 7l-5 5 5 5M18 7l-5 5 5 5"/></svg>`;
/* 直排文字：一到兩位數直中橫，更長的數字逐字直立 */
const vtext = str => String(str).split(/(\d+)/).map((p, i) => i % 2 ? `<span class="${p.length <= 2 ? "tcu" : "vup"}">${p}</span>` : esc(p)).join("");
function sideName(){
  if(sideMode === "project") return "專案說明";
  if(sideMode === "output") return "輸出";
  if(sideMode === "compare") return "方案比對";
  const L = sel && byUid(sel.uid); if(!L) return "細部資訊";
  return sideMode === "feature" ? String(titleOf(L, sel.props || {}) || L.name) : sideMode === "about" ? "圖資說明：" + L.name : L.name;
}
function renderSide(){
  if(!sideMode && layers.length) sideMode = "project";        // 第十版：右側工作區預設顯示專案說明
  if(sideMode === "project" && !layers.length) sideMode = null;
  const wrap = $("#sideBox"), box = $("#side");
  if(!sideMode){ wrap.hidden = true; box.innerHTML = ""; layout(); return; }
  wrap.hidden = false; wrap.classList.toggle("folded", sideFolded);
  if(sideFolded) box.innerHTML = `<button class="insp-strip" type="button" data-side="unfold" aria-label="展開細部資訊：${esc(sideName())}" title="展開細部資訊">${CHEV_L}<span>${vtext(sideName())}</span></button>`;
  else renderSideBody(box);
  layout();
}
function renderSideBody(box){
  if(sideMode === "project"){ box.innerHTML = sideShell("專案說明", esc(projName), projectBody()); return; }
  if(sideMode === "compare" && sel){ box.innerHTML = sideShell("方案比對", cmp ? "左右對照中" : "選兩個圖層", compareBody()); return; }
  if(sideMode === "about" && sel){
    const L = byUid(sel.uid); if(!L){ closeSide(); return; } const c = L.cat;
    const rows = [["種類", L.kind === "site" ? "站上圖資" : L.kind === "analysis" ? "分析結果" : KIND_TAG[L.kind] || ""], ["幾何", GEOM_ZH[L.geom]], ["筆數", fmt(countOf(L))],
      ["資料等級", c?.grade || (L.kind === "site" && L.geom === "raster" ? "既有圖資" : null)], ["說明", c?.desc], ["來源", c?.src], ["方法", c?.method], ["限制", c?.note], ["資料版本", L.kind === "site" ? (L.ver || DATA_VER) + (L.stale ? "（專案檔建立後已更新）" : "") : null],
      ["分類欄位", c ? c.cat.map(fieldName).join("、") : null], ["數值欄位", c ? c.num.map(fieldName).join("、") : null]].filter(r => r[1]);
    box.innerHTML = sideShell("圖資說明", esc(L.name), `<dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>${L.kind === "site" ? `<p class="hint">資料來源與授權總表見 repo 的 catalog/sources.md。</p>` : ""}`);
    return;
  }
  if(sideMode === "style" && sel){
    const L = byUid(sel.uid); if(!L){ closeSide(); return; }
    const symBtn = canSym(L) ? `<fieldset><legend>符號</legend><button class="btn secondary block" type="button" data-side="sym">${PAL_SVG}編輯各類別的顏色與圖示</button></fieldset>` : "";
    const main = L.geom === "raster" ? styleSec(L) : `<fieldset><legend>${L.style.mode === "category" ? "分類與顯示" : "樣式"}</legend>${styleSec(L, true)}</fieldset>`;
    box.innerHTML = sideShell("圖層樣式", esc(L.name), `<div class="card side-style" data-uid="${L.uid}">${main}</div>${symBtn}${L.geom === "raster" ? "" : fineHTML(L)}<p class="hint">分類的勾選決定地圖上顯示哪些類別；按類別前的符號可改顏色與圖示。</p>`, `<div class="insp-foot"><button class="btn text" type="button" data-side="reset">恢復預設樣式</button></div>`);
    return;
  }
  if(sideMode === "output"){
    const ck = (n, label) => `<label class="lbl chk">${label}<input type="checkbox" name="${n}" checked></label>`;
    box.innerHTML = sideShell("輸出", "地圖圖片", `<form id="shotForm" onsubmit="return false">
      <fieldset><legend>圖片內容</legend>${ck("useTitle", "標題")}<input class="txt" name="title" value="${esc(projName === "未命名專案" ? "苗栗市地圖" : projName)}" aria-label="標題文字">${ck("legend", "圖例")}${ck("scale", "比例尺")}${ck("north", "指北針")}${ck("source", "資料來源與輸出時間")}</fieldset>
      <fieldset><legend>解析度</legend><div class="seg radio" role="radiogroup" aria-label="解析度">${[1, 2, 3].map(r => `<label><input type="radio" name="ratio" value="${r}" ${r === 2 ? "checked" : ""}>${r} 倍${r === 3 ? "（印刷）" : ""}</label>`).join("")}</div></fieldset>
      <p class="hint">範圍是整個地圖畫面，浮動面板不會出現在圖片裡。</p>
      <button class="btn primary lg block" type="button" data-side="png">下載地圖圖片（PNG）</button>
      <fieldset><legend>列印或存成 PDF</legend><div class="seg radio" role="radiogroup" aria-label="紙張">${["A4", "A3"].map(z => `<label><input type="radio" name="paper" value="${z}" ${z === "A4" ? "checked" : ""}>${z} 橫式</label>`).join("")}</div>
      <button class="btn secondary block" type="button" data-side="print">列印排版（可另存 PDF）</button><p class="hint">開啟瀏覽器的列印視窗，目的地選「另存為 PDF」即可存檔。</p></fieldset>
      <fieldset><legend>單一圖層資料（GeoJSON）</legend>${layers.filter(L => L.data && L.kind !== "site").map(L => `<button class="btn text" type="button" data-side="gj" data-uid="${L.uid}" style="align-self:flex-start">${esc(L.parent ? parentOf(L).name + "：" + L.name : L.name)}</button>`).join("") || `<p class="hint">上傳、手繪的資料與子圖層可以在這裡單獨下載。</p>`}</fieldset></form>`);
    return;
  }
  if(sideMode === "feature" && sel){
    const L = byUid(sel.uid); if(!L){ closeSide(); return; }
    const p = sel.props, title = titleOf(L, p) || L.name;
    const chip = L.style.mode === "category" ? `<span class="feat-chip">${L.geom === "point" ? dotSVG(featColor(L, p), featIcon(L, p), 16) : ""}${esc(fieldName(L.style.field))}：${esc(p[L.style.field])}</span>` : "";
    const rows = Object.entries(p).filter(([k, v]) => !HIDE.has(k) && v !== "" && v != null && v !== "None" && !(editable(L) && (k === "name" || k === "說明")));
    const own = editable(L) && sel.i >= 0;
    const ownUI = own ? `<fieldset><legend>名稱與說明</legend><input class="txt" data-side="fname" value="${esc(p.name ?? "")}" aria-label="名稱"><textarea class="txta" data-side="fnote" rows="3" placeholder="說明（會跟著專案檔保存）" aria-label="說明">${esc(p["說明"] ?? "")}</textarea></fieldset><fieldset><legend>這一筆的顏色</legend><div class="swatches" role="group" aria-label="這一筆的顏色">${PALETTE.slice(0, 12).map(c => `<button type="button" data-side="fcol" data-col="${c}" aria-label="顏色 ${c}" aria-pressed="${p._color === c}" style="background:${c}"></button>`).join("")}</div>
      <button class="btn text" type="button" data-side="fcol" data-col="" style="align-self:flex-start">改回圖層樣式</button><button class="btn text" type="button" data-side="fdel" style="align-self:flex-start;color:var(--seal)">刪除這一筆</button></fieldset>` : "";
    box.innerHTML = sideShell(esc(L.name), esc(title) + `<br>${chip}`, `<dl class="kv">${rows.map(([k, v]) => `<dt>${esc(fieldName(k))}</dt><dd>${esc(v)}</dd>`).join("") || "<dd>沒有其他欄位。</dd>"}</dl>${ownUI}`);
    return;
  }
  if(sideMode === "effect" && sel){
    const K = byUid(sel.uid); if(!K){ closeSide(); return; }
    if(FXR[K.analysis.tool]?.engine === "turf"){ genSide(box, K); return; }
    const P = parentOf(K), a = K.analysis, p = a.params, r = a.result, M = STUDIO_ISO.MODES[p.mode];
    const cond = `<dl class="kv"><dt>來源圖層</dt><dd>${esc(P ? P.name : p.originName)}</dd><dt>${a.tool === "iso" ? "起點" : "設施"}</dt><dd>${esc(p.originLabel || "全部")}</dd><dt>移動方式</dt><dd>${M.label}，${M.note}</dd>${a.tool === "iso" || a.tool === "share" ? `<dt>時間分段</dt><dd class="num">${r.times.join("、")} 分鐘</dd>` : `<dt>${a.tool === "zonal" ? "幾分鐘內" : "計算上限"}</dt><dd class="num">${p.maxMin} 分鐘</dd>`}<dt>人口資料</dt><dd>${esc(r.popNote || "村里人口按面積分配（舊版結果）")}</dd></dl>`;
    const body = `${fxSummary(K)}
      ${r.missed ? `<p class="warnline">有 ${r.missed} 個起點離可通行路網超過 300 公尺，未納入計算。</p>` : ""}
      <div class="acts2"><button class="btn secondary" type="button" data-side="editfx" ${P ? "" : "disabled"}>改條件</button><button class="btn secondary" type="button" data-side="chain">再加一步</button>${["iso", "zone", "load", "nearest"].includes(a.tool) && P ? `<button class="btn secondary" type="button" data-side="zonalFrom" title="以同樣的設施與分鐘數，統計各里的涵蓋比例">依里彙整</button>` : ""}</div>
      <details class="fold"><summary>計算條件與產製紀錄</summary>${cond}
      <div class="record"><b>產製紀錄</b><span>用到的圖資：${esc(P ? P.name : p.originName)}、OSM 路網${a.tool === "iso" && !r.popNote ? "、村里人口" : "、門牌推估人口"}${a.tool === "zonal" ? "、村里界" : ""}</span><span>建立時間：${esc(a.at)}</span><span>運算時間：${r.ms} 毫秒</span></div></details>
      <details class="fold"><summary>樣式</summary><fieldset><label class="lbl">不透明度<output class="num">${Math.round(K.style.opacity * 100)}%</output></label><input type="range" data-side="kop" min=".1" max="1" step=".05" value="${K.style.opacity}" aria-label="不透明度">${K.geom === "fill" ? `<label class="lbl">外框粗細<output class="num">${K.style.strokeWidth} px</output></label><input type="range" data-side="kstroke" min="0" max="3" step=".5" value="${K.style.strokeWidth}" aria-label="外框粗細">` : ""}</fieldset></details>`;
    box.innerHTML = sideShell(`${esc(projName)} › ${esc(K.name)}`, esc(K.name), body, `<div class="insp-foot"><button class="btn text" type="button" data-side="kremove">移除這一步</button></div>`);
  }
}
function openEffect(K){ sel = {uid:K.uid}; sideMode = "effect"; fxEdit = false; sideFolded = false; setSelGeom(null); const P = parentOf(K); if(P){ P.open = true; P.sec.fx = true; } renderSide(); renderCards(); }
function openNewEffect(P, fx){ sel = {uid:P.uid, newFx:fx}; sideMode = "effect"; setSelGeom(null); renderSide(); renderCards(); }
$("#side").addEventListener("click", e => {
  const t = e.target.closest("[data-side]"), m = e.target.closest("#fxIso [data-m]");
  if(m){ const form = m.closest("form"), M = STUDIO_ISO.MODES[m.dataset.m]; form.querySelectorAll("[data-m]").forEach(b => b.setAttribute("aria-pressed", String(b === m))); M.times.forEach((v, i) => form[`t${i}`].value = v); form.querySelector("[data-assume]").textContent = assumeText(M); return; }
  if(!t) return;
  const act = t.dataset.side;
  if(act === "close"){ if(sideMode === "output"){ closeSide(); return; } sideFolded = true; renderSide(); renderCards(); return; }
  if(act === "unfold"){ sideFolded = false; renderSide(); renderCards(); return; }
  if(act === "cancelfx"){ if(fxEdit){ fxEdit = false; renderSide(); return; } closeSide(); if(sel?.newFx) sel = null; return; }
  if(act === "sym"){ openSym(t, byUid(sel.uid)); return; }
  if(act === "cmpGo"){ startCompare(); return; }
  if(act === "zonalFrom"){ zonalFrom(byUid(sel.uid), t); return; }
  if(act === "fname" || act === "fnote") return;
  if(act === "cmpEnd"){ endCompare(); return; }
  if(act === "reset"){ resetStyle(byUid(sel.uid)); renderSide(); return; }
  if(act === "png") exportPNG(t);
  if(act === "print") printSheet();
  if(act === "cmpCard") compareCard(t);
  if(act === "gj"){ const L = byUid(t.dataset.uid); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(L.data)], {type:"application/geo+json"})); a.download = `${L.name}.geojson`; a.click(); }
  if(act === "editfx"){ editEffect(byUid(sel.uid)); }
  if(act === "chain"){ openToolbox(byUid(sel.uid)); return; }
  if(act === "openfx"){ openEffect(byUid(t.dataset.uid)); return; }
  if(act === "kremove"){ const K = byUid(sel.uid); closeSide(); removeLayer(K.uid); }
  if(act === "fcol"){ const L = byUid(sel.uid), f = L.data.features[sel.i]; if(t.dataset.col) f.properties._color = t.dataset.col; else delete f.properties._color; map.getSource(`s${L.uid}`).setData(L.data); sel.props = f.properties; renderSide(); renderCards(); save(); }
  if(act === "fdel"){ const L = byUid(sel.uid); L.data.features.splice(sel.i, 1); L.data.features.forEach((f, i) => f.properties._fid = i); map.getSource(`s${L.uid}`).setData(L.data); clearSel(); renderCards(); renderLegend(); save(); }
});
$("#side").addEventListener("input", e => {
  const act = e.target.dataset.side;
  if(act === "range"){ const L = byUid(sel.uid), k = e.target.dataset.key; L.style[k] = +e.target.value; const o = e.target.previousElementSibling?.querySelector("output"); if(o) o.textContent = k === "opacity" ? Math.round(e.target.value * 100) + "%" : e.target.value + e.target.dataset.unit; quickPaint(L, k); return; }
  if(!["kop", "kstroke"].includes(act)) return;
  const K = byUid(sel.uid); if(act === "kop") K.style.opacity = +e.target.value; else K.style.strokeWidth = +e.target.value;
  const o = e.target.previousElementSibling?.querySelector("output"); if(o) o.textContent = act === "kop" ? Math.round(e.target.value * 100) + "%" : e.target.value + " px";
  quickPaint(K, act === "kop" ? "opacity" : "strokeWidth");
});
$("#side").addEventListener("change", e => {
  const act = e.target.dataset.side;
  if(act === "fname" || act === "fnote"){ const L = byUid(sel.uid), f = L.data.features[sel.i]; if(!f) return; f.properties[act === "fname" ? "name" : "說明"] = e.target.value.trim(); sel.props = f.properties; map.getSource(`s${L.uid}`).setData(L.data); labels(L); renderCards(); renderTable(); save(); return; }
  if(act === "cmpA" || act === "cmpB"){ sel[act] = e.target.value ? +e.target.value : null; if(cmp) endCompare(true); renderSide(); return; }
  if(["kop", "kstroke", "range"].includes(act)){ save(); renderLegend(); }
  if(act === "label" || act === "dash"){ const L = byUid(sel.uid); L.style[act] = e.target.checked; refresh(L); }
  if(act === "labelField"){ const L = byUid(sel.uid); L.style.labelField = e.target.value || undefined; if(e.target.value) L.style.label = true; refresh(L); renderSide(); }
});
function openOutput(){ sideMode = "output"; sideFolded = false; sel = null; setSelGeom(null); renderSide(); renderCards(); }

/* ---------- 效果工具列：拖曳到點位，或點選工具後再點地圖 §FX-NET ---------- */
const TOOL_SVG = {zone:'<path d="M3 12h7M14 12h7M12 3v7M12 14v7"/><circle cx="6.5" cy="6.5" r="1.6"/><circle cx="17.5" cy="6.5" r="1.6"/><circle cx="6.5" cy="17.5" r="1.6"/><circle cx="17.5" cy="17.5" r="1.6"/>', iso:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  nearest:'<circle cx="6" cy="17" r="2"/><circle cx="18" cy="7" r="2"/><path d="M8 15.5l8-7" stroke-dasharray="2 2.5"/>',
  load:'<circle cx="12" cy="7" r="3"/><path d="M6 20v-1a6 6 0 0112 0v1"/><path d="M3 11h2M19 11h2"/>',
  flow:'<path d="M3 18c5 0 6-12 18-12"/><path d="M3 12c6 0 8-6 18-6" opacity=".55"/><path d="M17 3l4 3-4 3"/>',
  zonal:'<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>',
  measure:'<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  toolbox:'<path d="M3 9h18v10H3z"/><path d="M8 9V6a1 1 0 011-1h6a1 1 0 011 1v3M3 13h18"/>', legend:'<path d="M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10"/>', output:'<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  buffer:'<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="8" stroke-dasharray="3 2.5"/>', rings:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="9"/>',
  aggregate:'<path d="M3 4h7v7H3zM14 4h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/><circle cx="6.5" cy="7.5" r="1"/><circle cx="17.5" cy="17.5" r="1"/>',
  hex:'<path d="M8 3l4 2.3v4.6L8 12.2 4 9.9V5.3zM16 7.5l4 2.3v4.6l-4 2.3-4-2.3V9.8zM8 12l4 2.3v4.6L8 21.2 4 18.9v-4.6z"/>',
  kde:'<path d="M3 20c3-1 4-8 9-8s6 7 9 8"/><path d="M6 20c2-1 3-5 6-5s4 4 6 5" opacity=".6"/>',
  diversity:'<circle cx="12" cy="12" r="9"/><path d="M12 3v9l7 5M12 12l-7 5"/>',
  dbscan:'<circle cx="7" cy="8" r="1.5"/><circle cx="10" cy="6" r="1.5"/><circle cx="9" cy="10" r="1.5"/><circle cx="17" cy="16" r="1.5"/><circle cx="15" cy="18" r="1.5"/><circle cx="18.5" cy="19" r="1.5"/><path d="M4 8a5 5 0 0110-1" stroke-dasharray="2 2"/>',
  hotspot:'<path d="M12 3c2 4 6 5 6 10a6 6 0 01-12 0c0-3 2-4 3-6 1 2 2 2 3 1-1-2 0-4 0-5z"/>',
  nni:'<circle cx="5" cy="6" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="7" r="1.5"/><circle cx="7" cy="19" r="1.5"/><path d="M6 7l5 4M13 11l5-3" stroke-dasharray="2 2"/>',
  lisa:'<path d="M3 3h6v6H3zM9 3h6v6H9zM3 9h6v6H3z"/><path d="M15 15h6v6h-6z"/>',
  trace:'<path d="M4 3c0 6 6 6 6 12v6M20 3c0 6-6 6-6 10"/><circle cx="10" cy="15" r="2"/>',
  strahler:'<path d="M4 3l5 7M14 3l-5 7M9 10v4M20 6l-5 8M9 14l3 7M15 14l-3 7"/>',
  street:'<path d="M4 20L10 4M20 20L14 4"/><path d="M12 6v2M12 11v2M12 16v2"/><circle cx="7" cy="13" r="1.2"/><circle cx="17" cy="10" r="1.2"/>',
  addone:'<path d="M12 21s-6-5.5-6-10a6 6 0 0112 0c0 4.5-6 10-6 10z"/><path d="M12 8v5M9.5 10.5h5"/>',
  compare:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16"/>'};
const toolSVG = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOOL_SVG[k]}</svg>`;
const HINT0 = "拖到地圖上的點位，或點選工具後再點地圖";
let armed = null, dragFx = null, fxCtx = null;
let legendOn = true;
document.addEventListener("click", e => {
  if(e.target.closest("[data-lg=close]")){ legendOn = false; renderLegend(); saveUI(); return; }
  if(e.target.closest("#legendPill")){ legendOn = true; renderLegend(); saveUI(); }
});
function renderTools(){
  $("#fxTools").innerHTML = `<button class="fxtool" type="button" id="toolboxBtn" data-ai="toolbox" aria-haspopup="dialog" aria-expanded="${!!fxMenuFor}" title="分析工具：遠近、多寡、聚散、供需、路線、地形與水、變化">${toolSVG("toolbox", 16)}工具箱</button>`
    + `<span class="fxsep" aria-hidden="true"></span><button class="fxtool" type="button" id="measureBtn" data-ai="measure" aria-pressed="${!!measuring}" title="量測距離、方位與面積：點地圖加點，雙擊或 Enter 結束，Esc 清除">${toolSVG("measure", 16)}量測</button>`
    + `<button class="fxtool" type="button" id="outBtn" data-ai="output" title="地圖圖片、列印、單一圖層資料">${toolSVG("output", 16)}輸出</button>`;
}
const eligibleLayers = () => layers.filter(L => !L.parent && L.visible && L.geom === "point" && L.data);
function showEligible(on){
  if(map.getLayer("elig")) map.removeLayer("elig"); if(map.getSource("elig")) map.removeSource("elig");
  if(!on) return;
  const feats = eligibleLayers().flatMap(L => L.data.features.filter(f => visibleFeat(L, f.properties)));
  map.addSource("elig", {type:"geojson", data:{type:"FeatureCollection", features:feats}});
  const bottom = layers.length ? ids(layers[layers.length - 1])[0] : "anchor";
  map.addLayer({id:"elig", type:"circle", source:"elig", paint:{"circle-radius":18, "circle-color":"#FDF1E4", "circle-opacity":.9, "circle-stroke-color":"#F08A24", "circle-stroke-width":1.5}}, map.getLayer(bottom) ? bottom : "anchor");
}
function visibleFeat(L, p){ const s = L.style; if(s.mode !== "category") return true; classList(L); const c = s.classes[String(p[s.field])] || s.classes["~其他"]; return !c || c.on; }
function pickTarget(pt){
  const lids = eligibleLayers().flatMap(L => [`u${L.uid}`, `u${L.uid}-h`]).filter(id => map.getLayer(id));
  if(!lids.length) return null;
  const hits = map.queryRenderedFeatures([[pt.x - 15, pt.y - 15], [pt.x + 15, pt.y + 15]], {layers:lids});
  if(!hits.length) return null;
  hits.sort((a, b) => { const pa = map.project(a.geometry.coordinates), pb = map.project(b.geometry.coordinates); return Math.hypot(pa.x - pt.x, pa.y - pt.y) - Math.hypot(pb.x - pt.x, pb.y - pt.y); });
  const f = hits[0], L = byUid(f.layer.id.replace(/^u(\d+).*/, "$1"));
  return {L, i:+f.properties._fid, coords:f.geometry.coordinates, title:titleOf(L, f.properties)};
}
function fold(id, on){ const c = $("#" + id); c.classList.toggle("folded", on); c.querySelector(".col-head [data-col]").setAttribute("aria-expanded", String(!on)); layout(); }
function startTargeting(key, byDrag){
  closeFxPop(); showEligible(true); $("#mapwrap").classList.add(byDrag ? "dragging" : "armed"); $("#stage").classList.add("targeting");
  if(!eligibleLayers().length) toast("地圖上沒有點圖層。先從左側「資料」加入公園、茶飲店等，也可以放到空白處，從那個位置計算。");
}
function endTargeting(){
  showEligible(false); $("#mapwrap").classList.remove("dragging", "armed"); $("#stage").classList.remove("targeting"); $("#dragTip").hidden = true;
}
function disarm(){ armed = null; renderTools(); $("#fxHint").hidden = true; endTargeting(); }
$("#fxTools").addEventListener("click", e => {
  if(e.target.closest("#measureBtn")){ measuring ? endMeasure(true) : startMeasure(); return; }
  if(e.target.closest("#toolboxBtn")){ fxMenuFor ? closeFxMenu() : openToolbox(); return; }
  if(e.target.closest("#legendBtn")){ legendOn = !legendOn; renderTools(); renderLegend(); saveUI(); return; }
  if(e.target.closest("#outBtn")){ closeFxMenu(); openOutput(); return; }
  if(!e.target.closest(".fxtool")?.dataset.fx) return;
  const b = e.target.closest(".fxtool"); if(!b || b.getAttribute("aria-disabled") === "true") return;
  if(measuring) endMeasure(true);
  if(armed === b.dataset.fx){ disarm(); return; }
  armed = b.dataset.fx; renderTools(); $("#fxHint").textContent = `已選取${FX[armed].label}：點地圖上的點位或空白處套用，Esc 取消`; $("#fxHint").hidden = false; startTargeting(armed, false);
});
$("#fxTools").addEventListener("dragstart", e => {
  const b = e.target.closest(".fxtool"); if(!b || !b.dataset.fx || b.getAttribute("aria-disabled") === "true"){ e.preventDefault(); return; }
  dragFx = b.dataset.fx; e.dataTransfer.setData("text/plain", dragFx); e.dataTransfer.effectAllowed = "copy";
  setTimeout(() => startTargeting(dragFx, true), 0);
});
$("#fxTools").addEventListener("dragend", () => { dragFx = null; endTargeting(); setSelGeom(sel && sel.i >= 0 ? geomOfRow(byUid(sel.uid) || {}, sel.i) : null); });
const mapPt = e => { const r = map.getCanvas().getBoundingClientRect(); return {x:e.clientX - r.left, y:e.clientY - r.top}; };
function tipAt(pt, hit){
  const tip = $("#dragTip"); tip.hidden = false;
  tip.textContent = hit ? `放開以從「${hit.title || hit.L.name}」計算` : "放開以從這個位置計算（存進「我的點位」）";
  tip.style.left = (pt.x + 18) + "px"; tip.style.top = (pt.y + 18) + "px";
  setSelGeom(hit ? {type:"Point", coordinates:hit.coords} : null);
}
$("#mapwrap").addEventListener("dragover", e => { if(!dragFx) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; const pt = mapPt(e); tipAt(pt, pickTarget(pt)); });
$("#mapwrap").addEventListener("dragleave", e => { if(e.target === $("#mapwrap")) $("#dragTip").hidden = true; });
$("#mapwrap").addEventListener("drop", e => { if(!dragFx) return; e.preventDefault(); const key = dragFx, pt = mapPt(e); dragFx = null; endTargeting(); applyAt(key, pt); });
map.on("mousemove", e => { if(armed) tipAt(e.point, pickTarget(e.point)); });
map.on("click", e => { if(!armed) return; const key = armed; disarm(); applyAt(key, e.point); });
document.addEventListener("keydown", e => {
  if(measuring && !e.target.closest("input,textarea")){ if(e.key === "Enter"){ finishMeasure(); return; } if(e.key === "Backspace"){ e.preventDefault(); measuring.pts.pop(); drawMeasure(); return; } }
  if(e.key === "Escape"){ if(armed) disarm(); if(fxCtx) closeFxPop(); if(fxMenuFor) closeFxMenu(); if(measuring) endMeasure(true); } });

function applyAt(key, pt){
  let hit = pickTarget(pt);
  if(!hit){
    const ll = map.unproject([pt.x, pt.y]), c = [+ll.lng.toFixed(6), +ll.lat.toFixed(6)];
    let L = layers.find(x => x.kind === "draw" && x.name === "我的點位");
    const n = L ? L.data.features.length : 0, f = {type:"Feature", properties:{name:`位置 ${n + 1}`, 建立時間:nowTpe()}, geometry:{type:"Point", coordinates:c}};
    if(L){ L.data.features.push(f); L.data.features.forEach((x, i) => x.properties._fid = i); map.getSource(`s${L.uid}`).setData(L.data); renderCards(); renderLegend(); save(); }
    else L = addData("我的點位", {type:"FeatureCollection", features:[f]}, "draw", {style:{color:T.seal, icon:"map-pin"}});
    hit = {L, i:L.data.features.length - 1, coords:c, title:`位置 ${n + 1}`};
  }
  openFxPop({key, P:hit.L, i:hit.i, coords:hit.coords, title:hit.title});
}

/* 就地參數視窗（第八版：可達範圍、服務分區、路網流量；舊的最近距離、服務負荷、區域彙整仍可編輯） */
const FX_DEF = {
  iso:{maxMin:null, defScope:"one", out:true},
  zone:{maxMin:15, defScope:"all"},
  nearest:{maxMin:15, defScope:"all", as:true},
  load:{maxMin:15, defScope:"all"},
  zonal:{maxMin:10, defScope:"all"},
  flow:{maxMin:30, defScope:"all", top:true},
  addone:{maxMin:10, defScope:"all", k:true},
  share:{maxMin:null, defScope:"all", share:true}
};
const FX_HELP = {
  iso:"從起點出發，幾分鐘內到得了哪裡、涵蓋多少人。可畫成分段範圍，或連續色階（每個位置走到最近一處要幾分鐘）。",
  zone:"每戶歸給走得最快的一處：畫出每一處的服務範圍，並統計各處要服務多少人。",
  nearest:"每個位置走到最近一處要幾分鐘。可輸出 100 公尺網格，或每一處的服務範圍（離哪一處最近）。",
  load:"每戶歸給最近的一處，統計每一處要服務多少人。",
  zonal:"以里為單位，統計點數，以及幾分鐘內到得了的人口比例。",
  flow:"每戶沿最短路徑走到最近的一處，疊加推估各路段的使用人次。",
  addone:"保留現有的點，在路口候選中找出新增涵蓋人口最多的位置。結果供認識與討論。",
  share:"把每一處的可用面積，依等時圈分給走得到的人：近的權重高、遠的權重低。結果是每格每人分到多少平方公尺，可和每人標準比較。"
};
function openFxPop(ctx){
  const key = ctx.key || "iso"; ctx.key = key; fxCtx = ctx;
  const {P, i, edit} = ctx, D = FX_DEF[key], p = edit ? edit.analysis.params : {scope:D.defScope, mode:fxMode, maxMin:D.maxMin, as:key === "iso" ? "bands" : "grid", top:25};
  const M = STUDIO_ISO.MODES[p.mode] || STUDIO_ISO.MODES.walk, times = edit && edit.analysis.result.times ? edit.analysis.result.times : M.times;
  const sh = {sfield:"area_m2", ratio:100, std:5, w:"1, 0.68, 0.22", ...(p.sh || {})};
  const numF = [...new Set([...(P.cat?.num || []), ...Object.keys(P.data.features[0]?.properties || {}).filter(k => typeof P.data.features[0].properties[k] === "number" && !/^(lon|lat)$/.test(k))])];
  const f = P.data.features[i], props = f ? f.properties : {}, s = P.style;
  const cls = s.mode === "category" && f ? {field:s.field, val:String(props[s.field])} : null;
  const ncls = cls ? P.data.features.filter(x => String(x.properties[cls.field]) === cls.val).length : 0;
  const one = ctx.title || titleOf(P, props) || "這一處";
  const radio = (v, label) => `<label class="r"><input type="radio" name="scope" value="${v}" ${p.scope === v ? "checked" : ""}>${label}</label>`;
  const timeField = key === "iso" || key === "share"
    ? `<div class="times" style="font-size:12px;color:var(--ink-2)">時間（分鐘）${[0, 1, 2].map(j => `<input type="number" name="t${j}" min="1" max="60" value="${times[j] ?? ""}" aria-label="第 ${j + 1} 段分鐘">`).join("")}</div>`
    : `<div class="times" style="font-size:12px;color:var(--ink-2)">${key === "zonal" || key === "addone" ? "幾分鐘內算走得到" : "計算上限（分鐘）"}<input type="number" name="maxMin" min="1" max="60" value="${p.maxMin ?? D.maxMin}" aria-label="分鐘"></div>`;
  const extra = D.out ? `<div class="field">畫成<div class="seg radio" role="radiogroup" aria-label="畫成"><label><input type="radio" name="as" value="bands" ${p.as !== "grid" ? "checked" : ""}>分段範圍</label><label><input type="radio" name="as" value="grid" ${p.as === "grid" ? "checked" : ""}>連續色階</label></div></div>`
    : D.as ? `<div class="field">輸出<div class="seg radio" role="radiogroup" aria-label="輸出方式"><label><input type="radio" name="as" value="grid" ${p.as !== "catchment" ? "checked" : ""}>100 m 網格</label><label><input type="radio" name="as" value="catchment" ${p.as === "catchment" ? "checked" : ""}>每處服務範圍</label></div></div>`
    : D.top ? `<div class="times" style="font-size:12px;color:var(--ink-2)">只顯示流量前<input type="number" name="top" min="1" max="100" value="${p.top ?? 25}" aria-label="百分比">%</div>`
    : D.share ? `<div class="field">面積欄位<select name="sfield" aria-label="面積欄位">${numF.map(k => `<option value="${esc(k)}" ${k === sh.sfield ? "selected" : ""}>${esc(fieldName(k))}</option>`).join("")}</select></div>
      <div class="times" style="font-size:12px;color:var(--ink-2)">可用比例<input type="number" name="ratio" min="1" max="100" value="${sh.ratio}" aria-label="可用比例">%</div>
      <div class="times" style="font-size:12px;color:var(--ink-2)">每人標準<input type="number" name="std" min="0.5" max="100" step="0.5" value="${sh.std}" aria-label="每人標準">m²</div>
      <div class="times" style="font-size:12px;color:var(--ink-2)">各段權重<input type="text" name="w" value="${esc(sh.w)}" style="width:120px" aria-label="各段權重"></div>`
    : D.k ? `<div class="times" style="font-size:12px;color:var(--ink-2)">要增設幾處<input type="number" name="k" min="1" max="5" value="${p.k ?? 1}" aria-label="處數">處</div>` : "";
  dockPop();
  $("#fxPop").innerHTML = `<form id="fxForm">
    ${crumb(key, edit)}
    <div class="ph"><b>${toolSVG(key)}${edit ? "改條件：" : ""}${FX[key].label}</b><button class="icon-btn" type="button" data-fx-act="close" aria-label="關閉">${X}</button></div>
    <p class="hint">${FX_HELP[key]}</p>
    <fieldset><legend>${key === "iso" ? "從哪裡出發" : "設施"}</legend>${radio("one", `這一處：${esc(one)}`)}${cls ? radio("class", `同一類別：${esc(cls.val)}（${ncls} 處）`) : ""}${radio("all", `整個圖層：${esc(P.name)}（${P.data.features.length} 處）`)}${edit ? "" : `<button class="btn text" type="button" data-fx-act="pickmap" style="align-self:flex-start">改成在地圖上點一個起點</button>`}</fieldset>
    <div class="field">移動方式<div class="seg" role="group" aria-label="移動方式">${Object.entries(STUDIO_ISO.MODES).map(([k, m]) => `<button type="button" data-m="${k}" aria-pressed="${k === p.mode}">${m.label}</button>`).join("")}</div></div>
    ${timeField}${extra}
    <p class="hint" data-assume>${assumeText(M)}</p>
    <p class="errline" data-err hidden></p>
    <div class="acts"><button class="btn primary lg" type="submit" style="flex:1">${edit ? "重新計算" : "套用"}</button>${backBtn(edit)}</div></form>`;
  ctx.cls = cls;
  const pop = $("#fxPop"); pop.hidden = false; placePop();
  setSelGeom({type:"Point", coordinates:ctx.coords});
  pop.querySelector("input[name=scope]:checked")?.focus();
}
function placePop(){
  if(!fxCtx || $("#fxPop").classList.contains("docked")) return; const pop = $("#fxPop"), W = $("#mapwrap").clientWidth, H = $("#mapwrap").clientHeight, pt = map.project(fxCtx.coords), P = map.getPadding();
  let x = pt.x + 24, y = pt.y - 120; if(x + 290 > W - P.right - 16) x = pt.x - 24 - 288; x = Math.max(P.left + 4, Math.min(x, W - P.right - 300)); y = Math.max(60, Math.min(y, H - P.bottom - pop.offsetHeight - 4));
  pop.style.left = x + "px"; pop.style.top = y + "px";
}
map.on("move", placePop);
function closeFxPop(){ fxCtx = null; $("#fxPop").hidden = true; $("#fxPop").innerHTML = ""; }
$("#fxPop").addEventListener("click", e => {
  const m = e.target.closest("[data-m]");
  if(m){ const form = m.closest("form"), M = STUDIO_ISO.MODES[m.dataset.m]; form.querySelectorAll("[data-m]").forEach(b => b.setAttribute("aria-pressed", String(b === m))); if(form.t0) M.times.forEach((v, i) => form[`t${i}`].value = v); form.querySelector("[data-assume]").textContent = assumeText(M); return; }
  if(e.target.closest("[data-fx-act=close]")) closeFxPop();
  if(e.target.closest("[data-fx-act=back]")){ const L = fxCtx?.P || fxCtx?.L; closeFxPop(); openToolbox(L); }
  if(e.target.closest("[data-fx-act=pickmap]")){ const key = fxCtx.key; closeFxPop(); armed = key; $("#fxHint").textContent = `點地圖上的點位或空白處，當作「${FX[key].label}」的起點；Esc 取消`; $("#fxHint").hidden = false; startTargeting(key, false); }
});
/* 第十版：參數視窗固定在右側工作區的位置 */
function dockPop(){ const p = $("#fxPop"); if(p.parentElement !== $("#stage")) $("#stage").appendChild(p); p.classList.add("docked"); if(!sideMode) sideMode = "project"; sideFolded = false; renderSide(); }
const crumb = (key, edit) => `<nav class="crumb" aria-label="目前位置">${esc(projName)} › ${edit ? `${esc(edit.name)} › 改條件` : `加一步分析 › ${esc(FX[key]?.label || "")}`}</nav>`;
const backBtn = edit => edit ? `<button class="btn secondary lg" type="button" data-fx-act="close">取消</button>` : `<button class="btn secondary lg" type="button" data-fx-act="back">返回工具箱</button>`;
$("#fxPop").addEventListener("submit", e => { e.preventDefault(); fxCtx?.gen ? runGen(e.target) : runFx(e.target); });
const assumeText = M => `速度假設：${M.note}，未計紅綠燈與壅塞。人口為門牌推估。`;
/* 有範圍的設施（例如公園）以邊界每 25 m 一個入口為起點，與第一代公園分析相同（scripts/35）；其餘用點位本身 */
const entryCache = {};
async function entriesFor(L){
  if(!L.cat?.entries) return null;
  if(!entryCache[L.src]) entryCache[L.src] = fetch(`data/entries/${L.src}.json`).then(r => r.ok ? r.json() : null).catch(() => null);
  return entryCache[L.src];
}
async function entriesOf(L, feats){
  const E = await entriesFor(L), coords = [], groups = [];
  feats.forEach((f, g) => { const e = E && E[String(f.properties.key)]; (e && e.length ? e : [f.geometry.coordinates]).forEach(c => { coords.push(c); groups.push(g); }); });
  return {coords, groups};
}
/* 各效果子圖層的預設樣式 */
function fxStyle(key, r){
  if(FXR[key]?.engine === "turf") return defaultStyle(geomOf(r.gj), key === "street" ? {...(r.style || {}), dash:true} : r.style || {});
  if(key === "iso") return r.as === "grid" ? {mode:"numeric", field:"步行分鐘", opacity:.62, strokeWidth:0, stroke:"#FFFFFF"} : {mode:"bands", opacity:.72, strokeWidth:0, stroke:T.indigo};
  if(key === "zone") return {mode:"numeric", field:"服務人口", opacity:.55, strokeWidth:1, stroke:"#FFFFFF"};
  if(key === "share") return {mode:"numeric", field:"每人分到（m²）", opacity:.62, strokeWidth:0, stroke:"#FFFFFF"};
  if(key === "nearest") return r.as === "catchment" ? {mode:"category", field:"name", opacity:.45, strokeWidth:1, stroke:"#FFFFFF"} : {mode:"numeric", field:"步行分鐘", opacity:.62, strokeWidth:0, stroke:"#FFFFFF"};
  if(key === "load") return {mode:"numeric", field:"服務人口", opacity:.55, strokeWidth:1, stroke:"#FFFFFF"};
  if(key === "zonal") return {mode:"numeric", field:"涵蓋比例（%）", opacity:.6, strokeWidth:1, stroke:"#FFFFFF"};
  if(key === "addone") return defaultStyle("point", {mode:"category", field:"結果"});
  return {mode:"numeric", field:"推估人次", color:T.vermilion, opacity:.9};
}
/* 計算效果（參數視窗與站上專案共用） */
async function computeFx(key, P, feats, o){
  const M = STUDIO_ISO.MODES[o.mode], names = feats.map((f, k) => String(titleOf(P, f.properties) || `第 ${k + 1} 處`));
  const {coords, groups} = await entriesOf(P, feats), pts = feats.map(f => f.geometry.coordinates);
  let r, name;
  if(key === "iso"){
    const times = [...new Set((o.times || M.times).filter(v => v > 0))].sort((a, b) => a - b);
    if(o.as === "grid"){ const mx = times[times.length - 1] || 15; o.maxMin = mx; r = await STUDIO_ISO.nearest({mode:o.mode, origins:coords, groups, names, maxMin:mx, as:"grid"}); r.times = times; name = `可達範圍（${M.label}，連續色階 ${mx} 分鐘）`; }
    else { r = await STUDIO_ISO.run({mode:o.mode, origins:coords, times}); name = `${M.label} ${r.times.join("／")} 分鐘`; }
  } else if(key === "zone" || key === "load"){ r = await STUDIO_ISO.load_({mode:o.mode, origins:coords, groups, names, maxMin:o.maxMin}); name = `服務分區（${M.label} ${o.maxMin} 分鐘）`; }
  else if(key === "nearest"){ r = await STUDIO_ISO.nearest({mode:o.mode, origins:coords, groups, names, maxMin:o.maxMin, as:o.as}); name = `最近距離（${M.label}${o.as === "catchment" ? "，服務範圍" : "，網格"}）`; }
  else if(key === "zonal"){ r = await STUDIO_ISO.zonal({mode:o.mode, origins:coords, points:pts, maxMin:o.maxMin}); name = `依里彙整（${M.label} ${o.maxMin} 分鐘）`; }
  else if(key === "addone"){ r = await STUDIO_ISO.addOne({mode:o.mode, origins:coords, maxMin:o.maxMin, k:o.k || 1}); name = "再設一處放哪裡"; }
  else if(key === "share"){
    const sh = {sfield:"area_m2", ratio:100, std:5, w:"1, 0.68, 0.22", ...(o.sh || {})}, w = String(sh.w).split(/[,，、\s]+/).map(Number).filter(v => isFinite(v) && v > 0);
    const supply = feats.map(f => (+f.properties[sh.sfield] || 0) * sh.ratio / 100);
    if(!supply.some(v => v > 0)) throw new Error(`「${fieldName(sh.sfield)}」沒有可用的數值。`);
    o.sh = sh; o.times = o.times || M.times;
    r = await STUDIO_ISO.share({mode:o.mode, origins:coords, groups, names, supply, times:o.times, weights:w, std:sh.std}); name = "每人分到多少面積"; }
  else { r = await STUDIO_ISO.flow({mode:o.mode, origins:coords, maxMin:o.maxMin, topPct:o.top}); name = `路網流量（前 ${o.top}%）`; }
  name = FX[key]?.label || name;
  if(!r.features.length) throw new Error("沒有算出結果。請放寬分鐘數，或改用其他移動方式。");
  const gj = {type:"FeatureCollection", features:key === "iso" && o.as !== "grid" ? r.features.sort((a, b) => b.properties.min - a.properties.min) : r.features};
  const analysis = {tool:key, params:{...o.params, mode:o.mode, maxMin:o.maxMin, as:o.as, top:o.top, k:o.k, sh:o.sh}, result:{...r, features:undefined}, at:nowTpe(), note:`依${M.note}推估，未計紅綠燈與壅塞；${r.popNote}`};
  return {r, name, gj, analysis};
}
function featsOf(P, scope, i, cls){ return (scope === "one" ? [P.data.features[i]] : scope === "class" && cls ? P.data.features.filter(x => String(x.properties[cls.field]) === cls.val) : P.data.features).filter(Boolean); }
function putChild(P, key, res, edit){
  while(P.parent && parentOf(P)) P = parentOf(P);   // 效果串接：子圖層一律掛在最上層圖層下，輸入記在 analysis.inputUid
  let K = edit;
  if(!K){ let n = res.name, j = 2; while(kidsOf(P).some(x => x.name === n)) n = `${res.name}（${j++}）`; res.name = n; }
  if(K){ K.data = res.gj; K.analysis = res.analysis; K.style = {...fxStyle(key, res.r), classes:undefined}; const g = geomOf(res.gj); if(K.geom !== g){ unmount(K); K.geom = g; } map.getSource(`s${K.uid}`)?.setData(res.gj); mount(K); }
  else { K = addData(res.name, res.gj, "analysis", {parent:P.uid, analysis:res.analysis, style:fxStyle(key, res.r)}); layers = layers.filter(x => x !== K); layers.splice(layers.indexOf(P) + 1 + kidsOf(P).filter(x => x !== K).length, 0, K); restack(); }
  return K;
}
async function runFx(form){
  const ctx = fxCtx, {P, i, edit, cls} = ctx, key = ctx.key;
  const err = form.querySelector("[data-err]"), btn = form.querySelector("[type=submit]"), label = btn.textContent; err.hidden = true;
  const scope = form.scope.value, mode = form.querySelector("[data-m][aria-pressed=true]").dataset.m;
  const feats = featsOf(P, scope, i, cls);
  const originLabel = scope === "one" ? (ctx.title || String(titleOf(P, feats[0]?.properties || {}) || "這一處")) : scope === "class" ? `${cls.val}（${feats.length} 處）` : `全部${P.name}（${feats.length} 處）`;
  const maxMin = form.maxMin ? Math.max(1, Math.min(60, +form.maxMin.value || FX_DEF[key].maxMin)) : null;
  const as = form.as ? form.as.value : undefined, top = form.top ? Math.max(1, Math.min(100, +form.top.value || 25)) : undefined;
  const times = form.t0 ? [0, 1, 2].map(j => +form[`t${j}`].value).filter(v => v > 0) : undefined;
  const k = form.k ? Math.max(1, Math.min(5, +form.k.value || 1)) : undefined;
  const sh = form.sfield ? {sfield:form.sfield.value, ratio:Math.max(1, Math.min(100, +form.ratio.value || 100)), std:Math.max(.5, +form.std.value || 5), w:form.w.value} : undefined;
  btn.disabled = true; btn.textContent = "計算中";
  try{
    const res = await computeFx(key, P, feats, {mode, maxMin, as, top, times, k, sh, params:{originName:P.name, originLabel, scope, i, coords:ctx.coords, title:ctx.title, cls}});
    const K = putChild(P, key, res, edit); if(K.parent !== P.uid) K.analysis.inputUid = P.uid;
    const H = parentOf(K) || P; H.open = true; H.sec.fx = true; fxMode = mode;
    closeFxPop(); renderLegend(); save(); openEffect(K); fitTo(res.gj);
    toast(`完成：${FX[key].label}，起點 ${originLabel}，${res.r.ms} 毫秒。`);
  }catch(ex){ err.textContent = ex.message; err.hidden = false; btn.textContent = label; btn.disabled = false; }
}
/* 依里彙整：從「可達範圍」或「服務分區」子圖層產生，設施與移動方式沿用 */
async function zonalFrom(K, btn){
  const P = parentOf(K); if(!P){ toast("來源圖層已移除。"); return; }
  const p = K.analysis.params, r = K.analysis.result, maxMin = K.analysis.tool === "iso" ? Math.max(...(r.times || [p.maxMin || 10])) : (p.maxMin || 15);
  const feats = featsOf(P, p.scope, p.i, p.cls);
  if(btn){ btn.disabled = true; btn.textContent = "計算中"; }
  try{
    const res = await computeFx("zonal", P, feats, {mode:p.mode, maxMin, params:{...p}});
    const Z = putChild(P, "zonal", res); renderLegend(); save(); openEffect(Z);
    toast(`完成：依里彙整，${maxMin} 分鐘內 ${res.r.pct.toFixed(1)}% 人口。`);
  }catch(ex){ toast(ex.message); if(btn){ btn.disabled = false; btn.textContent = "依里彙整"; } }
}
const geomOf = gj => { const t = gj.features[0]?.geometry.type || ""; return /Polygon/.test(t) ? "fill" : /LineString/.test(t) ? "line" : "point"; };
function editEffect(K){
  if(FXR[K.analysis.tool]?.engine === "turf"){ const I = byUid(K.analysis.inputUid) || parentOf(K); if(!I){ toast("輸入圖層已移除，無法重新計算。"); return; } openGenPop(K.analysis.tool, I, K); return; }
  const P = byUid(K.analysis.inputUid) || parentOf(K); if(!P){ toast("來源圖層已移除，無法重新計算。"); return; }
  const p = K.analysis.params, i = p.i ?? 0, f = P.data.features[i];
  openFxPop({key:K.analysis.tool, P, i, coords:p.coords || f?.geometry.coordinates || map.getCenter().toArray(), title:p.title, edit:K});
}
/* 右側：子圖層的摘要（依效果不同） */
function fxSummary(K){
  const a = K.analysis, r = a.result, p = a.params, n = v => fmt(v ?? 0);
  if(a.tool === "iso" && r.as !== "grid") return `<table class="sum"><thead><tr><th>分段</th><th>面積</th><th>涵蓋人口</th><th>占全市</th></tr></thead><tbody>${r.stats.map(s => `<tr><td>${s.min} 分</td><td>${s.km2.toFixed(2)} km²</td><td>${n(s.pop)} 人</td><td>${s.pct.toFixed(1)}%</td></tr>`).join("")}</tbody></table>
    ${r.stats[0]?.kid != null ? `<p class="hint num">${r.stats.map(s => `${s.min} 分鐘：0–14 歲 ${n(s.kid)} 人、65 歲以上 ${n(s.old)} 人`).join("；")}</p>` : ""}`;
  if((a.tool === "nearest" || a.tool === "iso") && r.as === "grid"){ const h = r.hist || [], tot = h.reduce((x, y) => x + y, 0) || 1, lab = ["5 分鐘內", "5–10 分鐘", `10–${p.maxMin} 分鐘`, `超過 ${p.maxMin} 分鐘`];
    return `<table class="sum"><thead><tr><th>步行到最近一處</th><th>人口</th><th>比例</th></tr></thead><tbody>${h.map((v, k) => `<tr><td>${lab[k]}</td><td>${n(v)} 人</td><td>${(v / tot * 100).toFixed(1)}%</td></tr>`).join("")}</tbody></table>`; }
  if(a.tool === "nearest" || a.tool === "load" || a.tool === "zone"){ const rows = K.data.features.map(f => f.properties).sort((x, y) => y["服務人口"] - x["服務人口"]);
    return `${a.tool !== "nearest" ? `<dl class="kv"><dt>服務到的人口</dt><dd class="num">${n(r.served)} 人</dd><dt>每處平均</dt><dd class="num">${n(r.avg)} 人</dd><dt>${p.maxMin} 分鐘內沒有</dt><dd class="num">${n(r.unreached)} 人</dd></dl>` : `<p class="hint num">${p.maxMin} 分鐘內到不了任何一處：${n(r.unreached)} 人</p>`}
      <table class="sum"><thead><tr><th>設施</th><th>服務人口</th><th>65 歲以上</th></tr></thead><tbody>${rows.slice(0, 30).map(x => `<tr><td>${esc(x.name)}</td><td>${n(x["服務人口"])}</td><td>${n(x["65 歲以上"])}</td></tr>`).join("")}</tbody></table>`; }
  if(a.tool === "zonal"){ const rows = K.data.features.map(f => f.properties).sort((x, y) => y["涵蓋比例（%）"] - x["涵蓋比例（%）"]);
    return `<dl class="kv"><dt>全市涵蓋</dt><dd class="num">${n(r.covered)} 人（${r.pct.toFixed(1)}%）</dd></dl><table class="sum"><thead><tr><th>里</th><th>點數</th><th>涵蓋比例</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x.VILLNAME)}</td><td>${x["點數"]}</td><td>${x["涵蓋比例（%）"]}%</td></tr>`).join("")}</tbody></table>`; }
  if(a.tool === "share"){ const rows = [...r.per].sort((x, y) => x.R - y.R);
    return `<dl class="kv"><dt>全市平均</dt><dd class="num">每人 ${r.meanA} m²</dd><dt>未達每人 ${r.std} m²</dt><dd class="num">${r.belowPct.toFixed(1)}% 人口</dd><dt>${r.times[r.times.length - 1]} 分鐘內走不到任何一處</dt><dd class="num">${n(r.nonePop)} 人</dd><dt>時間分段與權重</dt><dd class="num">${r.times.map((t, j) => `${t} 分 ×${r.weights[j]}`).join("、")}</dd><dt>可用面積</dt><dd>${esc(fieldName(p.sh?.sfield || "area_m2"))} × ${p.sh?.ratio ?? 100}%</dd></dl>
      <table class="sum"><thead><tr><th>設施</th><th>可用面積</th><th>加權人口</th><th>每人分到</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x.name)}</td><td>${n(x.supply)} m²</td><td>${n(x.demand)}</td><td>${x.R} m²</td></tr>`).join("")}</tbody></table>`; }
  if(a.tool === "addone"){ const rows = K.data.features.map(f => f.properties);
    return `<dl class="kv"><dt>${p.maxMin} 分鐘內走得到</dt><dd class="num">${n(r.before)} 人（${r.pctBefore.toFixed(1)}%）→ ${n(r.after)} 人（${r.pctAfter.toFixed(1)}%）</dd><dt>候選路口</dt><dd class="num">${n(r.cands)} 處</dd></dl><table class="sum"><thead><tr><th>結果</th><th>新增涵蓋</th><th>65 歲以上</th><th>離現有點</th></tr></thead><tbody>${rows.map(x => `<tr><td>${x.順序 ? `建議第 ${x.順序} 處` : "其他候選"}</td><td>${n(x.新增涵蓋人口)} 人</td><td>${n(x["其中 65 歲以上"])}</td><td>${x["離最近現有點（m）"] == null ? "—" : n(x["離最近現有點（m）"]) + " m"}</td></tr>`).join("")}</tbody></table>`; }
  return `<dl class="kv"><dt>有人經過的路段</dt><dd class="num">${n(r.segs)} 段，顯示前 ${p.top}%</dd><dt>納入計算</dt><dd class="num">${n(r.routed)} 人</dd><dt>${p.maxMin} 分鐘內到不了</dt><dd class="num">${n(r.lost)} 人</dd></dl>`;
}

/* ---------- 工具箱：七大類 × 基本／進階 §FX-MENU ----------
   第十版：上方「工具箱」、圖層卡片「＋ 加一步分析」、子圖層「再加一步」共用。
   每個工具顯示白話名稱、能回答什麼、例子與專業名稱；這個圖層不能用的工具灰掉並寫原因。
   選了工具後，條件在右側工作區填寫（dockPop）。「顯示進階工具」存在瀏覽器（miaoli-studio-adv）。 */
const ADV_KEY = "miaoli-studio-adv";
let advOn = false; try{ advOn = localStorage.getItem(ADV_KEY) === "1"; }catch(e){}
let fxMenuFor = null;
const advOpen = new Set();
function canRun(t, L){ if(!L || L.geom === "raster") return false; if(t.engine === "net") return L.geom === "point" && !!L.data; return t.in.includes(L.geom); }
function whyNot(t, L){
  if(!L) return "先在左側加入圖層";
  if(L.geom === "raster") return "參考圖不能分析";
  if(t.engine === "net") return "需要點圖層";
  return `需要${t.in.map(g => GEOM_ZH[g]).join("或")}圖層`;
}
function targetLayer(){ const A = byUid(activeUid); return A && A.geom !== "raster" ? A : (layers.find(x => !x.parent && x.geom !== "raster") || null); }
function openFxMenu(anchor, L){ openToolbox(L); }
function openToolbox(L){
  closeFxPop(); if(armed) disarm(); if(measuring) endMeasure(true);
  fxMenuFor = {L:L || targetLayer()};
  let m = $("#fxMenu");
  if(!m){ m = document.createElement("div"); m.id = "fxMenu"; m.className = "fxmenu toolbox"; m.setAttribute("role", "dialog"); m.setAttribute("aria-label", "工具箱"); m.dataset.ai = "effect-menu"; document.body.appendChild(m); m.addEventListener("click", onFxMenu); m.addEventListener("change", onFxMenu); }
  renderFxMenu(); m.hidden = false; placeFxMenu(); renderTools();
  (m.querySelector("button[data-tool]:not([aria-disabled])") || m.querySelector("select"))?.focus();
}
function renderFxMenu(){
  const L = fxMenuFor.L, m = $("#fxMenu");
  const opts = layers.filter(x => x.geom !== "raster").map(x => `<option value="${x.uid}" ${L && x.uid === L.uid ? "selected" : ""}>${esc(x.parent ? `${parentOf(x)?.name}：${x.name}` : x.name)}（${GEOM_ZH[x.geom]}）</option>`).join("");
  const item = (k, t) => { const ok = canRun(t, L);
    return `<button type="button" role="menuitem" data-tool="${k}" data-ai="effect:${k}" data-ai-tier="${t.tier}" ${ok ? "" : 'aria-disabled="true"'}><span class="ic">${toolSVG(k, 16)}</span><span class="tx"><b>${esc(t.label)}${t.tier === "adv" ? `<i class="advtag">進階</i>` : ""}</b><span class="q">${esc(t.q)}</span><small>${ok ? (t.ex ? `例：${esc(t.ex)}` : "") : esc(whyNot(t, L))}　｜　專業名稱：${esc(t.pro || t.label)}</small></span></button>`; };
  const grp = g => { const all = Object.entries(FXR).filter(([, t]) => t.group === g.id), basic = all.filter(([, t]) => t.tier === "basic"), adv = all.filter(([, t]) => t.tier === "adv"), show = advOn || advOpen.has(g.id);
    return `<section class="fxg" data-group="${g.id}"><h3>${g.label}<span>${esc(g.q)}</span></h3>${basic.map(([k, t]) => item(k, t)).join("")}${adv.length ? (show ? adv.map(([k, t]) => item(k, t)).join("") : `<button type="button" class="advmore" data-adv="${g.id}">進階（${adv.length}）…</button>`) : ""}</section>`; };
  m.innerHTML = `<div class="fxm-head"><div><b>工具箱</b><label class="tgt">要分析的圖層<select data-target aria-label="要分析的圖層">${opts || `<option value="">（還沒有圖層，請先從左側加入）</option>`}</select></label></div>
    <label class="chk"><input type="checkbox" data-advall ${advOn ? "checked" : ""}>顯示進階工具</label><button class="icon-btn" type="button" data-close aria-label="關閉工具箱">${X}</button></div>
    <div class="fxm-body"><div class="fxm-col">${FXG.slice(0, 2).map(grp).join("")}</div><div class="fxm-col">${FXG.slice(2).map(grp).join("")}</div></div>`;
}
function placeFxMenu(){
  const m = $("#fxMenu"), st = $("#stage").getBoundingClientRect(), cs = getComputedStyle($("#stage"));
  const padL = parseFloat(cs.getPropertyValue("--pad-l")) || 0, padR = parseFloat(cs.getPropertyValue("--pad-r")) || 0, room = st.width - padL - padR - 24;
  const w = Math.max(360, Math.min(720, room)); m.style.width = w + "px";
  m.style.left = Math.max(8, st.left + padL + 12 + Math.max(0, (room - w) / 2)) + "px";
  m.style.top = (st.top + 64) + "px"; m.style.maxHeight = Math.max(240, innerHeight - st.top - 84) + "px";
}
function closeFxMenu(){ const was = !!fxMenuFor; fxMenuFor = null; const m = $("#fxMenu"); if(m){ m.hidden = true; m.innerHTML = ""; } if(was) renderTools(); }
function onFxMenu(e){
  if(e.type === "change" && e.target.matches("[data-target]")){ fxMenuFor.L = byUid(e.target.value) || null; renderFxMenu(); return; }
  if(e.type === "change" && e.target.matches("[data-advall]")){ advOn = e.target.checked; try{ localStorage.setItem(ADV_KEY, advOn ? "1" : "0"); }catch(x){} renderFxMenu(); return; }
  if(e.type !== "click") return;
  if(e.target.closest("[data-close]")){ closeFxMenu(); return; }
  const a = e.target.closest("[data-adv]"); if(a){ advOpen.add(a.dataset.adv); renderFxMenu(); return; }
  const b = e.target.closest("[data-tool]"); if(!b || b.getAttribute("aria-disabled") === "true") return;
  const L = fxMenuFor.L, k = b.dataset.tool; closeFxMenu(); applyTool(k, L);
}
document.addEventListener("click", e => { if(fxMenuFor && !e.target.closest("#fxMenu, [data-act=fxmenu], [data-act=kfx], [data-side=chain], #toolboxBtn, #addStepBtn, [data-fx-act=back]")) closeFxMenu(); });
addEventListener("resize", () => { if(fxMenuFor) placeFxMenu(); });
$("#addStepBtn").addEventListener("click", () => openToolbox());
function applyTool(k, L){
  const t = FXR[k]; if(!L){ toast("先在左側加入一個圖層。"); return; }
  if(t.engine === "ui"){ if(k === "compare") openCompare(L.uid); return; }
  if(t.engine === "net"){ const i = sel && sel.uid === L.uid && sel.i >= 0 ? sel.i : 0, f = L.data.features[i]; openFxPop({key:k, P:L, i, coords:f.geometry.coordinates, title:titleOf(L, f.properties)}); return; }
  openGenPop(k, L);
}

/* ---------- 專案說明：用到的圖資、方法與限制（第十版，右側工作區預設內容） ---------- */
function methodOf(K){
  const a = K.analysis || {}, t = FXR[a.tool];
  if(t?.engine === "turf"){ const ss = t.read.split("。").filter(x => x.trim()); return [ss[0] + "。", ss.length > 1 ? ss.slice(1).join("。") + "。" : "—"]; }
  const p = a.params || {}, M = STUDIO_ISO.MODES[p.mode] || STUDIO_ISO.MODES.walk, P = byUid(a.inputUid) || parentOf(K);
  const what = {iso:"從起點沿路網走得到的範圍與涵蓋人口", nearest:"每個位置走到最近一處的時間", zone:"每戶歸給最快到達的一處，加總各處服務人口", load:"每戶歸給最近一處，加總服務人口", zonal:"依里統計點數與涵蓋人口比例", flow:"每戶沿最短路徑走到最近一處，疊加各路段人次", share:"各處可用面積依等時圈分段權重分給走得到的人，再加總每個位置分到的面積（E2SFCA）"}[a.tool] || "";
  const ent = P?.cat?.entries ? "有範圍的設施以邊界每 25 公尺一個入口為起點；" : "";
  return [`${what}。沿 OSM 路網最短路徑，${M.label}${M.note}；${ent}起點：${p.originLabel || "全部"}。`, "未計紅綠燈、坡度與壅塞；人口為門牌推估。"];
}
function projectBody(){
  const tops = layers.filter(L => !L.parent), kids = layers.filter(L => L.parent && L.analysis);
  const rows = tops.map(L => [L.name, L.kind === "site" ? (L.geom === "raster" ? (L.cat?.attr || "參考圖") : [L.cat?.desc, L.cat?.src].filter(Boolean).join("。")) : `${KIND_TAG[L.kind] || "使用者"}的資料，${fmt(countOf(L))} 筆`]);
  if(kids.length) rows.push(["人口", "門牌推估：最小統計區人口（113 年 12 月）按門牌平均分配"]);
  if(kids.some(K => FX[K.analysis.tool]?.engine === "net")) rows.push(["路網", "OpenStreetMap（2026-11-29 版）"]);
  const steps = kids.map(K => { const [m, l] = methodOf(K), I = byUid(K.analysis.inputUid) || parentOf(K);
    return `<button type="button" class="pstep" data-side="openfx" data-uid="${K.uid}" data-ai="project-step"><span class="ic">${toolSVG(TOOL_SVG[K.analysis.tool] ? K.analysis.tool : "iso", 15)}</span><span class="tx"><b>${esc(K.name)}</b><small>輸入：${esc(I ? (I.parent ? `${parentOf(I)?.name}：${I.name}` : I.name) : "")}</small><span><i>方法</i>${esc(m)}</span><span><i>限制</i>${esc(l)}</span></span></button>`; }).join("");
  return `<h3 class="sh">用到的圖資</h3><dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v || "—")}</dd>`).join("")}</dl>
    <h3 class="sh">方法與限制（依分析步驟）</h3>${steps || `<p class="hint">還沒有分析步驟。選一個圖層，按「＋ 加一步分析」或上方「工具箱」。</p>`}`;
}

/* ---------- 一般效果：參數視窗、計算、右側摘要 §FX-GEN ----------
   計算在 studio-fx.js；站上線、面圖層的幾何讀 web/data/geo/<id>.geojson（scripts/36_geo_export.py 產生）。 */
const geoCache = {};
async function featsFor(L){
  if(L.data) return L.data.features;
  if(!L.src || L.geom === "raster") throw new Error("這個圖層沒有可分析的幾何。");
  if(!geoCache[L.src]) geoCache[L.src] = fetch(`data/geo/${L.src}.geojson`).then(r => { if(!r.ok) throw new Error("圖層幾何讀取失敗"); return r.json(); });
  return (await geoCache[L.src]).features;
}
async function areaFor(v){
  if(!v || v === "villages"){ const {VIL} = await STUDIO_ISO.data(); return {label:"村里", features:VIL.features}; }
  if(v === "minarea"){ if(!geoCache.minarea_age) geoCache.minarea_age = fetch("data/geo/minarea_age.geojson").then(r => r.json()); return {label:"最小統計區", features:(await geoCache.minarea_age).features}; }
  const A = byUid(String(v).replace("uid:", "")); if(!A) throw new Error("選擇的範圍圖層已移除。");
  return {label:A.name, features:await featsFor(A)};
}
const centerOf = L => { try{ if(L.data && L.data.features.length){ const b = turf.bbox(L.data); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; } }catch(e){} return map.getCenter().toArray(); };
const areaOpts = L => [["villages", "村里（28 里）"], ["minarea", "最小統計區"], ...layers.filter(x => x.geom === "fill" && x.uid !== L.uid).map(x => ["uid:" + x.uid, (x.parent ? parentOf(x).name + "：" : "") + x.name])];
function paramField(pr, L, val){
  const v = val ?? pr.def;
  if(pr.type === "number") return `<label class="gfield">${esc(pr.label)}<span><input type="number" name="${pr.k}" min="${pr.min ?? ""}" max="${pr.max ?? ""}" value="${esc(v)}">${esc(pr.unit || "")}</span></label>`;
  if(pr.type === "text") return `<label class="gfield">${esc(pr.label)}<span><input type="text" name="${pr.k}" value="${esc(v)}"></span>${pr.unit ? `<small>${esc(pr.unit)}</small>` : ""}</label>`;
  if(pr.type === "select") return `<div class="field">${esc(pr.label)}<div class="seg radio" role="radiogroup" aria-label="${esc(pr.label)}">${pr.opts.map(([o, l]) => `<label><input type="radio" name="${pr.k}" value="${o}" ${String(v) === o ? "checked" : ""}>${esc(l)}</label>`).join("")}</div></div>`;
  const drop = opts => `<label class="gfield">${esc(pr.label)}<select name="${pr.k}">${opts.map(([o, l]) => `<option value="${esc(o)}" ${String(v) === String(o) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
  if(pr.type === "area") return drop(areaOpts(L));
  if(pr.type === "field") return drop([["", "（不選）"], ...fieldsOf(L).num.map(f => [f, fieldName(f)])]);
  if(pr.type === "catfield"){ const c = fieldsOf(L).cat; return drop(c.length ? c.map(f => [f, fieldName(f)]) : [["", "（這個圖層沒有類別欄位）"]]); }
  return "";
}
function paramText(pr, v, L){
  if(pr.type === "select") return (pr.opts.find(o => o[0] === String(v)) || [, v])[1];
  if(pr.type === "area") return (areaOpts(L || {}).find(o => o[0] === String(v)) || [, v === "villages" ? "村里" : v])[1];
  if(pr.type === "field" || pr.type === "catfield") return v ? fieldName(v) : "（不選）";
  return `${v}${pr.unit && pr.type === "number" ? " " + pr.unit : ""}`;
}
const genParams = (key, L) => FXR[key].params.filter(pr => !(key === "hotspot" && ((pr.k === "cell" && L.geom !== "point") || (pr.k === "field" && L.geom === "point"))) && !(key === "aggregate" && L.geom === "fill"));
function openGenPop(key, L, edit){
  closeFxPop(); const t = FXR[key], pv = edit ? edit.analysis.params : {};
  const pick = edit ? pv.pick : (sel && sel.uid === L.uid && sel.i >= 0 ? sel.i : null);
  const pickRow = pick != null ? rowsOf(L)[pick] || {} : null;
  const pickLine = t.pick ? `<p class="${pick == null ? "warnline" : "hint"}">${pick == null ? "請先關閉這個視窗，在地圖上點選這個圖層的一段，再按「套用」。" : `起點：${esc(titleOf(L, pickRow) || `第 ${pick + 1} 段`)}`}</p>` : "";
  fxCtx = {gen:true, key, L, edit, pick, coords:pick != null && L.data ? centerOf({data:{type:"FeatureCollection", features:[L.data.features[pick]]}}) : centerOf(L)};
  dockPop();
  $("#fxPop").innerHTML = `<form id="genForm" data-ai="effect-form:${key}">
    ${crumb(key, edit)}
    <div class="ph"><b>${toolSVG(key)}${edit ? "改條件：" : ""}${esc(t.label)}</b><button class="icon-btn" type="button" data-fx-act="close" aria-label="關閉">${X}</button></div>
    <p class="hint"><b>${esc(t.q)}</b><br>輸入：${esc(L.parent ? `${parentOf(L)?.name}：${L.name}` : L.name)}</p>${pickLine}
    ${genParams(key, L).map(pr => paramField(pr, L, pv[pr.k])).join("")}
    <details class="read"><summary>怎麼讀這個結果</summary><p>${esc(t.read)}</p></details>
    <p class="errline" data-err hidden></p>
    <div class="acts"><button class="btn primary lg" type="submit" style="flex:1" ${t.pick && pick == null ? "disabled" : ""}>${edit ? "重新計算" : "套用"}</button>${backBtn(edit)}</div></form>`;
  const pop = $("#fxPop"); pop.hidden = false; placePop(); pop.querySelector("input,select,button[type=submit]:not([disabled])")?.focus();
}
async function genCompute(key, L, params, pick, edit){
  const feats = await featsFor(L);
  // 站上圖層的選取序號是屬性表（attrs）的順序，幾何檔順序可能不同：以 key（OSM 編號）或名稱對回幾何
  let fi = pick;
  if(pick != null && !L.data){ const rows = rowsOf(L), row = rows[pick] || {}, kv = row.key;
    if(rows.length !== feats.length){   // 筆數相同時順序一致（同一個 gpkg 圖層匯出）；不同時以 key 或名稱比對
      fi = feats.findIndex(f => kv != null ? String(f.properties.key ?? f.properties.osm_id) === String(kv) : (row.name != null && f.properties.name === row.name)); if(fi < 0) fi = null; } }
  const res = await STUDIO_FX.run(key, {feats, params, pick:fi, geom:L.geom, data:STUDIO_ISO.data, area:areaFor});
  res.analysis = {tool:key, inputUid:L.uid, params:{...params, pick:pick ?? undefined, inputName:L.parent ? `${parentOf(L).name}：${L.name}` : L.name},
    result:{summary:res.summary, table:res.table, ms:res.ms, n:res.gj.features.length}, at:nowTpe(), note:(res.read.split("。")[0] + "。").replace(/^點圖層：/, "")};
  res.r = res; res.name = FXR[key].label;
  const K = putChild(L, key, res, edit); K.analysis.inputUid = L.uid;
  const H = parentOf(K); if(H){ H.open = true; H.sec.fx = true; }
  renderLegend(); renderCards(); save();
  return K;
}
async function runGen(form){
  const {key, L, edit, pick} = fxCtx, t = FXR[key], err = form.querySelector("[data-err]"), btn = form.querySelector("[type=submit]"), label = btn.textContent; err.hidden = true;
  const params = {}; genParams(key, L).forEach(pr => { const el = form.elements[pr.k]; if(!el) return; params[pr.k] = pr.type === "number" ? +el.value : el.value; });
  btn.disabled = true; btn.textContent = "計算中";
  try{
    const K = await genCompute(key, L, params, pick, edit);
    closeFxPop(); openEffect(K); fitTo(K.data);
    toast(`完成：${t.label}，${K.analysis.result.ms} 毫秒。`);
  }catch(ex){ console.warn(ex); err.textContent = ex.message; err.hidden = false; btn.textContent = label; btn.disabled = false; }
}
function genSide(box, K){
  const a = K.analysis, t = FXR[a.tool], I = byUid(a.inputUid), r = a.result || {}, g = FXG.find(x => x.id === t.group);
  const pv = t.params.filter(pr => a.params[pr.k] !== undefined && a.params[pr.k] !== "").map(pr => `<dt>${esc(pr.label)}</dt><dd>${esc(paramText(pr, a.params[pr.k], I || K))}</dd>`).join("");
  const sum = (r.summary || []).map(([k, v]) => `<dt>${esc(k)}</dt><dd class="num">${esc(v)}</dd>`).join("");
  const tbl = r.table ? `<table class="sum"><thead><tr>${r.table.head.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${r.table.rows.map(row => `<tr>${row.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "";
  box.innerHTML = sideShell(`${esc(projName)} › ${esc(K.name)}`, esc(K.name), `<dl class="kv">${sum}</dl>
    <div class="acts2"><button class="btn secondary" type="button" data-side="editfx" ${I ? "" : "disabled"}>改條件</button><button class="btn secondary" type="button" data-side="chain" title="以這一步的結果為輸入，再加一步分析">再加一步</button></div>
    ${tbl}<details class="fold" data-ai="how-to-read"><summary>怎麼讀</summary><p class="hint">${esc(t.read)}</p></details>
    <details class="fold"><summary>計算條件與產製紀錄</summary><dl class="kv"><dt>輸入圖層</dt><dd>${esc(a.params.inputName || "")}${I ? "" : "（已移除）"}</dd>${pv}</dl>
    <div class="record"><b>產製紀錄</b><span>工具：${esc(t.label)}（studio-fx ${STUDIO_FX.version}，Turf.js 7.5.1）</span><span>建立時間：${esc(a.at)}</span><span>運算時間：${r.ms ?? "—"} 毫秒，${fmt(r.n ?? countOf(K))} 筆</span></div></details>
    <details class="fold"><summary>樣式</summary><fieldset><label class="lbl">不透明度<output class="num">${Math.round(K.style.opacity * 100)}%</output></label><input type="range" data-side="kop" min=".1" max="1" step=".05" value="${K.style.opacity}" aria-label="不透明度">${K.geom === "fill" ? `<label class="lbl">外框粗細<output class="num">${K.style.strokeWidth} px</output></label><input type="range" data-side="kstroke" min="0" max="3" step=".5" value="${K.style.strokeWidth}" aria-label="外框粗細">` : ""}</fieldset></details>`,
    `<div class="insp-foot"><button class="btn text" type="button" data-side="kremove">移除這一步</button></div>`);
}

/* ---------- 量測：距離、方位、面積 §MEASURE ---------- */
let measuring = null, measureKept = false;
const fc0 = () => ({type:"FeatureCollection", features:[]});
function startMeasure(){ if(armed) disarm(); closeFxPop(); closeFxMenu(); measureKept = false; measuring = {pts:[]}; map.doubleClickZoom.disable(); $("#mapwrap").classList.add("measuring"); renderTools(); drawMeasure(); }
function endMeasure(clear){
  if(measuring){ measuring = null; setTimeout(() => map.doubleClickZoom.enable(), 300); $("#mapwrap").classList.remove("measuring"); }
  if(clear){ map.getSource("measure")?.setData(fc0()); $("#fxHint").hidden = true; measureKept = false; }
  renderTools();
}
function finishMeasure(){
  if(!measuring) return;
  const P = measuring.pts; for(let i = P.length - 1; i > 0; i--) if(turf.distance(P[i], P[i - 1], {units:"kilometers"}) < .0005) P.splice(i, 1);
  drawMeasure(); const msg = $("#fxHint").textContent; endMeasure(false); measureKept = true;
  $("#fxHint").textContent = msg + "　（已完成，Esc 清除）"; $("#fxHint").hidden = false;
}
function drawMeasure(){
  const P = measuring ? measuring.pts : [];
  if(!map.getSource("measure")){
    map.addSource("measure", {type:"geojson", data:fc0()});
    map.addLayer({id:"measure-l", type:"line", source:"measure", filter:["==", ["geometry-type"], "LineString"], paint:{"line-color":T.seal, "line-width":2.5, "line-dasharray":[2, 1.5]}});
    map.addLayer({id:"measure-p", type:"circle", source:"measure", filter:["==", ["geometry-type"], "Point"], paint:{"circle-radius":4, "circle-color":"#FFFFFF", "circle-stroke-color":T.seal, "circle-stroke-width":2}});
  }
  const feats = P.map(c => ({type:"Feature", properties:{}, geometry:{type:"Point", coordinates:c}}));
  if(P.length > 1) feats.push({type:"Feature", properties:{}, geometry:{type:"LineString", coordinates:P}});
  map.getSource("measure").setData({type:"FeatureCollection", features:feats});
  let msg = "量測：點地圖加點，雙擊或 Enter 結束，Backspace 退一點，Esc 清除";
  if(P.length > 1){
    const len = turf.length(turf.lineString(P), {units:"kilometers"}) * 1000, a = P[P.length - 2], b = P[P.length - 1];
    msg = `總長 ${len >= 1000 ? (len / 1000).toFixed(2) + " 公里" : Math.round(len) + " 公尺"}｜最後一段 ${Math.round(turf.distance(a, b, {units:"kilometers"}) * 1000)} 公尺、方位 ${Math.round((turf.bearing(a, b) + 360) % 360)}°（正北為 0°）`;
    if(P.length > 2){ const ar = turf.area(turf.polygon([[...P, P[0]]])); msg += `｜圍成面約 ${ar >= 1e4 ? (ar / 1e4).toFixed(2) + " 公頃" : Math.round(ar) + " 平方公尺"}`; }
  }
  $("#fxHint").textContent = msg; $("#fxHint").hidden = false;
}
map.on("click", e => { if(!measuring) return; measuring.pts.push([+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)]); drawMeasure(); });
map.on("dblclick", e => { if(!measuring) return; e.preventDefault(); finishMeasure(); });

/* ---------- 下方資料列：只顯示左側選取的圖層 §TABLE ---------- */
let activeUid = null;
function setActive(L, quiet){ activeUid = L ? L.uid : null; tableSort = null; $("#tableSearch").value = ""; renderTable(); if(!quiet) renderCards(); }
function renderTable(){
  const L = byUid(activeUid);
  if(!L){ $("#tableTitle").textContent = "資料列"; $("#tableNote").textContent = "在左側點一個圖層，這裡列出它的每一筆資料"; $("#tableScroll").innerHTML = ""; return; }
  const rows = rowsOf(L).map((p, i) => ({p, i})), q = $("#tableSearch").value.trim();
  const keys = [...new Set(rows.slice(0, 200).flatMap(r => Object.keys(r.p)))].filter(k => !HIDE.has(k));
  const tk = L.cat?.title && keys.includes(L.cat.title) ? L.cat.title : keys.includes("name") ? "name" : null;
  if(tk){ keys.splice(keys.indexOf(tk), 1); keys.unshift(tk); }
  let list = q ? rows.filter(r => Object.values(r.p).some(v => String(v).includes(q))) : rows;
  if(tableSort){ const {k, dir} = tableSort; list = [...list].sort((a, b) => { const x = a.p[k], y = b.p[k]; const c = numish(x) && numish(y) ? x - y : String(x ?? "").localeCompare(String(y ?? ""), "zh-Hant"); return c * dir; }); }
  $("#tableTitle").textContent = `資料列：${L.parent ? parentOf(L).name + "：" : ""}${L.name}`;
  $("#tableNote").textContent = `${fmt(list.length)} 筆${list.length > 1000 ? "，顯示前 1,000 筆" : ""}，跟著左側選取的圖層切換`;
  $("#tableScroll").innerHTML = `<table><thead><tr>${keys.map(k => `<th scope="col" data-k="${esc(k)}" ${tableSort?.k === k ? `aria-sort="${tableSort.dir > 0 ? "ascending" : "descending"}"` : ""}>${esc(fieldName(k))}${tableSort?.k === k ? (tableSort.dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>${list.slice(0, 1000).map(r => `<tr data-i="${r.i}" class="${sel && sel.uid === L.uid && sel.i === r.i ? "sel" : ""}">${keys.map((k, j) => `<td>${j === 0 && L.geom === "point" ? dotSVG(featColor(L, r.p), featIcon(L, r.p), 14) : ""}${esc(r.p[k] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function highlightTable(){ document.querySelectorAll("#tableScroll tr.sel").forEach(r => r.classList.remove("sel")); if(sel && sel.uid === activeUid){ const tr = document.querySelector(`#tableScroll tr[data-i="${sel.i}"]`); if(tr){ tr.classList.add("sel"); tr.scrollIntoView({block:"nearest"}); } } }
$("#tableSearch").oninput = renderTable;
$("#rowsToggle").onclick = () => { const b = $("#rowsBox"), f = !b.classList.contains("folded"); b.classList.toggle("folded", f); $("#rowsToggle").setAttribute("aria-expanded", String(!f)); layout(); saveUI(); };
$("#tableScroll").addEventListener("click", e => {
  const th = e.target.closest("th[data-k]"); if(th){ const k = th.dataset.k; tableSort = tableSort?.k === k ? {k, dir:-tableSort.dir} : {k, dir:1}; renderTable(); return; }
  const tr = e.target.closest("tr[data-i]"); if(tr) selectItem(byUid(activeUid), +tr.dataset.i, true);
});
function zoomTo(L){
  if(L.data){ fitTo(L.data); return; }
  const bbs = (attrCache[L.src] || []).map(r => r.bbox).filter(Boolean).map(b => typeof b === "string" ? JSON.parse(b) : b);
  if(bbs.length) map.fitBounds([[Math.min(...bbs.map(b => b[0])), Math.min(...bbs.map(b => b[1]))], [Math.max(...bbs.map(b => b[2])), Math.max(...bbs.map(b => b[3]))]], {padding:60, duration:REDUCED ? 0 : 500});
}

/* ---------- 圖例 ---------- */
function legendGroup(L){
  const s = L.style; let body = "";
  if(L.geom === "raster") return `<div class="lg-grp"><div class="lg-it"><i class="sq rastersym"></i>${esc(L.name)}</div><p class="src">${esc(L.cat.attr)}</p></div>`;
  if(s.mode === "bands"){
    const ts = L.analysis.result.times, cols = bandColors(ts.length);
    body = `<div class="lg-ramp">${cols.map(c => `<i style="background:${c}"></i>`).join("")}</div><div class="lg-ticks num">${ts.map(t => `<span>${t} 分</span>`).join("")}</div>`;
  } else if(s.mode === "category"){
    const {top, other} = classList(L), mk = (c, v) => L.geom === "point" ? dotSVG(c.color, c.icon, 16) : L.geom === "line" ? `<i class="lnw" style="border-top:3px ${s.dashBy && v === s.dashBy.value ? "dashed" : "solid"} ${c.color}"></i>` : `<i class="sq" style="background:${c.color}"></i>`;
    body = top.filter(([v]) => s.classes[v].on).map(([v]) => `<div class="lg-it">${mk(s.classes[v], v)}${esc(v)}</div>`).join("") + (other && s.classes["~其他"].on ? `<div class="lg-it">${mk(s.classes["~其他"])}其他</div>` : "");
  } else if(s.mode === "numeric"){
    if(L.geom === "line"){
      const b = breaks(L, s.field, 4), lab = [`${nice(b[0] ?? 0)} 以下`, ...b.slice(0, -1).map((x, i) => `${nice(x)}–${nice(b[i + 1])}`), `${nice(b[b.length - 1] ?? 0)} 以上`];
      body = lab.map((t, i) => `<div class="lg-it"><i class="lnw" style="border-top:${Math.min(LINE_W[i], 12)}px solid ${s.color}"></i><span class="num">${t}</span></div>`).join("");
    } else {
      const b = breaks(L, s.field, 5);
      body = `<div class="lg-ramp">${T.seq.slice(0, b.length + 1).map(c => `<i style="background:${c}"></i>`).join("")}</div><div class="lg-ticks num"><span>${nice(Math.min(...rowsOf(L).map(r => +r[s.field]).filter(isFinite)))}</span><span>${nice(Math.max(...rowsOf(L).map(r => +r[s.field]).filter(isFinite)))}</span></div>`;
    }
  } else if(s.mode === "none"){
    body = `<div class="lg-it"><i class="lnw" style="border-top:1px ${s.dash ? "dashed" : "solid"} ${s.stroke}"></i>界線</div>`;
  } else body = `<div class="lg-it">${symHTML(L, 16)}全部</div>`;
  const P = L.parent ? parentOf(L) : null;
  const title = P ? `${P.name}：${L.name}` : (s.mode === "category" || s.mode === "numeric") && !L.name.includes(fieldName(s.field)) ? `${L.name}（${fieldName(s.field)}）` : L.name;
  const note = L.parent ? (L.analysis?.note ? `<p class="warnline">${esc(L.analysis.note)}</p>` : "") : L.cat?.note ? `<p class="warnline">${esc(L.cat.note)}</p>` : "";
  const est = !!L.parent || L.cat?.grade === "推估", tip = (L.analysis?.note || L.cat?.note || "依模型推估，非實測").replace(/"/g, "");
  const hs = L.analysis?.tool === "hotspot" && L.analysis.params?.field ? `<p class="src">熱點＝${esc(fieldName(L.analysis.params.field))}明顯偏高；冷點＝明顯偏低</p>` : "";
  return `<div class="lg-grp"><p>${esc(title)}${est ? `<span class="lg-est" title="${esc(tip)}">推估</span>` : ""}</p>${body}${hs}${est ? "" : note}</div>`;
}
function renderLegend(){
  const any = layers.length > 0;
  $("#legend").hidden = !legendOn || !any; $("#legendPill").hidden = legendOn || !any;
  if(sideMode === "project" && !sideFolded && $("#side")) renderSideBody($("#side"));
  $("#legend").innerHTML = `<h3>圖例<button type="button" class="lg-x" data-lg="close" aria-label="收起圖例" title="收起圖例">×</button></h3>${layers.filter(L => L.visible).map(legendGroup).join("")}<div class="lg-grp"><div class="lg-it"><i class="lnw" style="border-top:2px solid ${T.boundary}"></i>苗栗市市界</div></div><p class="src">底圖：OpenStreetMap；村里與人口：內政部</p>`;
}

/* ---------- 新增圖層：空白圖層、匯入檔案（CSV、GeoJSON、KML）（第八版） ---------- */
const GEOM_NEW = {point:"點", line:"線", fill:"面"};
function newBlankLayer(geom){
  const n = layers.filter(L => L.kind === "draw").length + 1;
  const style = geom === "point" ? {color:T.seal, icon:"map-pin"} : geom === "line" ? {color:T.seal, width:3} : {color:T.seal, opacity:.35, stroke:T.seal, strokeWidth:1.5};
  const L = addData(`我的${GEOM_NEW[geom]}圖層 ${n}`, {type:"FeatureCollection", features:[]}, "draw", {geom, style});
  setActive(L); startEdit(L, "add"); return L;
}
function toggleNewMenu(on){ const m = $("#newLayMenu"); m.hidden = !on; $("#newLayBtn").setAttribute("aria-expanded", String(on)); if(on) m.querySelector("button")?.focus(); }
$("#newLayBtn").onclick = () => toggleNewMenu($("#newLayMenu").hidden);
document.addEventListener("click", e => { if(!$("#newLayMenu").hidden && !e.target.closest(".newlay")) toggleNewMenu(false); });
$("#newLayMenu").addEventListener("click", e => {
  const b = e.target.closest("[data-new]"); if(!b) return; toggleNewMenu(false);
  const k = b.dataset.new;
  if(k === "file") $("#fileIn").click();
  else if(k === "cat"){ showTab("cat"); if($("#colCat").classList.contains("folded")) fold("colCat", false); $("#catSearch").focus(); }
  else newBlankLayer(k);
});
const TWD97 = "+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs";
const LON_KEYS = ["lon", "lng", "long", "longitude", "經度", "x", "橫座標", "twd97x", "x座標", "e"], LAT_KEYS = ["lat", "latitude", "緯度", "y", "縱座標", "twd97y", "y座標", "n"];
function csvToGeoJSON(text){
  const res = Papa.parse(text.replace(/^﻿/, ""), {header:true, skipEmptyLines:true, dynamicTyping:false});
  if(!res.data.length) throw new Error("CSV 沒有資料列。");
  const cols = res.meta.fields || [], low = c => c.trim().toLowerCase().replace(/\s/g, "");
  const xc = cols.find(c => LON_KEYS.includes(low(c))), yc = cols.find(c => LAT_KEYS.includes(low(c)));
  if(!xc || !yc) throw new Error(`找不到座標欄位。CSV 要有經度、緯度兩欄（例如 lon、lat 或 經度、緯度）；目前的欄位：${cols.slice(0, 8).join("、")}。只有地址的資料請先轉成座標。`);
  const rows = res.data.filter(r => isFinite(parseFloat(r[xc])) && isFinite(parseFloat(r[yc])));
  if(!rows.length) throw new Error("座標欄位沒有數字。");
  const x0 = parseFloat(rows[0][xc]), y0 = parseFloat(rows[0][yc]), isTW = x0 > 100000 && x0 < 400000 && y0 > 2400000 && y0 < 2800000;
  if(!isTW && (Math.abs(x0) > 180 || Math.abs(y0) > 90)) throw new Error("座標看起來不是經緯度，也不是 TWD97（二度分帶）。請確認座標系統。");
  const features = rows.map(r => {
    let c = [parseFloat(r[xc]), parseFloat(r[yc])]; if(isTW) c = proj4(TWD97, "EPSG:4326", c);
    const props = {}; cols.forEach(k => { if(k !== xc && k !== yc && r[k] !== "") props[k] = r[k]; });
    return {type:"Feature", properties:props, geometry:{type:"Point", coordinates:[+c[0].toFixed(6), +c[1].toFixed(6)]}};
  });
  return {gj:{type:"FeatureCollection", features}, note:isTW ? "座標由 TWD97 轉換為經緯度" : ""};
}
$("#fileIn").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if(!f) return;
  try{
    const text = await f.text(); let gj, note = "";
    if(/\.kml$/i.test(f.name)) gj = kmlToGeoJSON(text);
    else if(/\.(csv|txt)$/i.test(f.name)) ({gj, note} = csvToGeoJSON(text));
    else { gj = JSON.parse(text); if(gj.type === "Feature") gj = {type:"FeatureCollection", features:[gj]}; }
    if(!gj || gj.type !== "FeatureCollection") throw new Error("檔案不是 GeoJSON 的 FeatureCollection。");
    gj.features = gj.features.filter(x => x && x.geometry);
    if(!gj.features.length) throw new Error("這個檔案沒有座標資訊，請確認有點、線或面。");
    const c = firstCoord(gj.features[0].geometry);
    if(!c || Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90) throw new Error("座標不是經緯度。請先轉成 WGS84（EPSG:4326）再匯入。");
    const L = addData(f.name.replace(/\.(geo)?json$|\.kml$|\.csv$|\.txt$/i, ""), gj, "upload", {style:{icon:"map-pin"}});
    setActive(L); fitTo(gj); toast(`已加入「${L.name}」，共 ${gj.features.length} 筆${note ? "，" + note : ""}。可以直接編輯、畫上新的點。`);
  }catch(err){ toast(err.message.startsWith("Unexpected") ? "檔案格式無法讀取，請確認是 CSV、GeoJSON 或 KML。" : err.message); }
};
function firstCoord(g){ let c = g.coordinates; while(Array.isArray(c) && Array.isArray(c[0])) c = c[0]; return c; }
function kmlToGeoJSON(text){
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if(doc.querySelector("parsererror")) throw new Error("KML 檔案格式有誤。");
  const pts = s => s.trim().split(/\s+/).map(t => t.split(",").slice(0, 2).map(Number)).filter(p => p.length === 2 && p.every(isFinite));
  const features = [];
  doc.querySelectorAll("Placemark").forEach(pm => {
    const props = {name:pm.querySelector("name")?.textContent?.trim() || "", 說明:pm.querySelector("description")?.textContent?.trim() || ""};
    pm.querySelectorAll("ExtendedData Data").forEach(d => props[d.getAttribute("name")] = d.querySelector("value")?.textContent ?? "");
    pm.querySelectorAll("ExtendedData SimpleData").forEach(d => props[d.getAttribute("name")] = d.textContent);
    const geoms = [];
    pm.querySelectorAll("Point coordinates").forEach(c => { const p = pts(c.textContent)[0]; if(p) geoms.push({type:"Point", coordinates:p}); });
    pm.querySelectorAll("LineString coordinates").forEach(c => geoms.push({type:"LineString", coordinates:pts(c.textContent)}));
    pm.querySelectorAll("Polygon").forEach(pg => { const rings = [...pg.querySelectorAll("outerBoundaryIs coordinates, innerBoundaryIs coordinates")].map(c => pts(c.textContent)); if(rings.length) geoms.push({type:"Polygon", coordinates:rings}); });
    geoms.forEach(g => features.push({type:"Feature", properties:props, geometry:g}));
  });
  return {type:"FeatureCollection", features};
}
function fitTo(gj){
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const walk = c => { if(typeof c[0] === "number"){ x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); } else c.forEach(walk); };
  gj.features.forEach(f => f.geometry && walk(f.geometry.coordinates));
  if(x0 <= x1) map.fitBounds([[x0, y0], [x1, y1]], {padding:80, maxZoom:16, duration:REDUCED ? 0 : 500});
}

/* ---------- 編輯圖層：用 terra-draw（MIT）畫點、線、面，調整位置與形狀 ---------- */
const editable = L => L && !L.parent && (L.kind === "draw" || L.kind === "upload") && L.data;
const TD_MODE = {point:"point", line:"linestring", fill:"polygon"};
let td = null, editing = null, drawing = null;   // editing: {uid, mode:"add"|"shape"}
function tdInit(){
  if(td) return td;
  const sty = {pointColor:T.vermilion, pointWidth:7, pointOutlineColor:"#FFFFFF", pointOutlineWidth:2, lineStringColor:T.vermilion, lineStringWidth:3, fillColor:T.vermilion, fillOpacity:.2, outlineColor:T.vermilion, outlineWidth:2, closingPointColor:"#FFFFFF", closingPointOutlineColor:T.vermilion};
  const flags = {feature:{draggable:true, coordinates:{midpoints:true, draggable:true, deletable:true}}};
  td = new terraDraw.TerraDraw({adapter:new terraDrawMaplibreGlAdapter.TerraDrawMapLibreGLAdapter({map, lib:maplibregl}), modes:[
    new terraDraw.TerraDrawPointMode({styles:{pointColor:sty.pointColor, pointWidth:sty.pointWidth, pointOutlineColor:sty.pointOutlineColor, pointOutlineWidth:sty.pointOutlineWidth}}),
    new terraDraw.TerraDrawLineStringMode({styles:{lineStringColor:sty.lineStringColor, lineStringWidth:sty.lineStringWidth, closingPointColor:sty.closingPointColor, closingPointOutlineColor:sty.closingPointOutlineColor}, keyEvents:{cancel:"Escape", finish:"Enter"}}),
    new terraDraw.TerraDrawPolygonMode({styles:{fillColor:sty.fillColor, fillOpacity:sty.fillOpacity, outlineColor:sty.outlineColor, outlineWidth:sty.outlineWidth, closingPointColor:sty.closingPointColor, closingPointOutlineColor:sty.closingPointOutlineColor}, keyEvents:{cancel:"Escape", finish:"Enter"}}),
    new terraDraw.TerraDrawSelectMode({flags:{point:{feature:{draggable:true}}, linestring:flags, polygon:flags}, styles:{selectedPointColor:T.vermilion, selectedLineStringColor:T.vermilion, selectedPolygonColor:T.vermilion, selectedPolygonOutlineColor:T.vermilion, selectionPointColor:"#FFFFFF", selectionPointOutlineColor:T.vermilion, midPointColor:"#FFFFFF", midPointOutlineColor:T.vermilion}})
  ]});
  td.on("finish", (id, ctx) => {
    if(!editing || editing.mode !== "add" || ctx.action !== "draw") return;
    const L = byUid(editing.uid), f = td.getSnapshot().find(x => x.id === id); if(!L || !f) return;
    const round = c => typeof c[0] === "number" ? [+c[0].toFixed(6), +c[1].toFixed(6)] : c.map(round);
    const n = L.data.features.length + 1, word = {point:"點位", line:"路線", fill:"範圍"}[L.geom];
    L.data.features.push({type:"Feature", properties:{name:`${word} ${n}`, 說明:"", 建立時間:nowTpe()}, geometry:{type:f.geometry.type, coordinates:round(f.geometry.coordinates)}});
    L.data.features.forEach((x, i) => x.properties._fid = i);
    td.removeFeatures([id]); map.getSource(`s${L.uid}`).setData(L.data); renderCards(); renderLegend(); renderTable(); save();
  });
  return td;
}
function editTools(L){
  const add = {point:"新增點位", line:"新增路線", fill:"新增範圍"}[L.geom];
  return `<button type="button" data-edit="add" aria-pressed="${editing?.mode === "add"}">${add}</button><button type="button" data-edit="shape" aria-pressed="${editing?.mode === "shape"}">調整位置與形狀</button>`;
}
function startEdit(L, mode){
  if(!editable(L)) return;
  if(editing) stopEdit(true);
  if(armed) disarm();
  const t = tdInit(); editing = {uid:L.uid, mode}; drawing = mode;
  if(!t.enabled) t.start();
  t.clear();
  if(mode === "add"){ t.setMode(TD_MODE[L.geom]); }
  else {
    const feats = L.data.features.filter(f => f.geometry && ({point:"Point", line:"LineString", fill:"Polygon"})[L.geom] === f.geometry.type).map((f, i) => ({id:crypto.randomUUID(), type:"Feature", geometry:JSON.parse(JSON.stringify(f.geometry)), properties:{mode:TD_MODE[L.geom], fid:f.properties._fid}}));
    const res = t.addFeatures(feats); editing.map = feats.map((f, i) => ({id:f.id, fid:f.properties.fid, ok:res?.[i]?.valid !== false}));
    ids(L).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", "none")); dropLabels(L);
    t.setMode("select");
  }
  $("#mapwrap").classList.add("drawing"); $("#drawbar").hidden = false;
  $("#drawMsg").textContent = mode === "add" ? (L.geom === "point" ? `在地圖上點一下，把點位加進「${L.name}」，可連續放置` : `依序點出轉折點，在最後一點再點一下或按 Enter 結束；加進「${L.name}」`) : `點選「${L.name}」的點位或線段，拖曳移動；拖曳頂點可改形狀`;
  $("#editTools").innerHTML = editTools(L);
}
function stopEdit(quiet){
  if(!editing) return;
  const L = byUid(editing.uid);
  if(L && editing.mode === "shape" && td){
    const snap = td.getSnapshot(), byId = new Map(snap.map(f => [f.id, f]));
    (editing.map || []).forEach(m => { const f = byId.get(m.id), tgt = L.data.features.find(x => x.properties._fid === m.fid); if(f && tgt) tgt.geometry = {type:f.geometry.type, coordinates:f.geometry.coordinates}; });
    map.getSource(`s${L.uid}`)?.setData(L.data);
    ids(L).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", L.visible ? "visible" : "none")); labels(L); save();
  }
  if(td){ try{ td.clear(); td.stop(); }catch(e){} }
  editing = null; drawing = null; $("#mapwrap").classList.remove("drawing"); $("#drawbar").hidden = true;
  if(!quiet){ renderCards(); renderLegend(); renderTable(); }
}
$("#editTools").addEventListener("click", e => { const b = e.target.closest("[data-edit]"); if(!b || !editing) return; const L = byUid(editing.uid); startEdit(L, b.dataset.edit); });
$("#drawDone").onclick = () => stopEdit();
document.addEventListener("keydown", e => { if(e.key === "Escape" && editing && editing.mode === "shape") stopEdit(); });

/* ---------- 輸出與分享 ---------- */
const NORTH_SVG = `<svg width="16" height="22" viewBox="0 0 16 22" aria-hidden="true"><path d="M8 0L15 20L8 15L1 20z" fill="#2A2825"/><path d="M8 0L8 15L1 20z" fill="#FFFFFF" stroke="#2A2825"/></svg>`;
async function exportPNG(b){
  const f = $("#shotForm"), o = {title:f.useTitle.checked && f.title.value.trim(), legend:f.legend.checked, scale:f.scale.checked, north:f.north.checked, source:f.source.checked, ratio:+f.ratio.value || 2};
  const mw = $("#mapwrap"), extra = [];
  const add = (cls, html) => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; mw.appendChild(d); extra.push(d); };
  b.disabled = true; b.textContent = "產生中";
  if(o.title) add("shot-title", esc(o.title));
  if(o.north) add("shot-north", NORTH_SVG + "<span>北</span>");
  if(o.source) add("shot-src", `底圖：© OpenStreetMap；村里與人口：內政部　輸出時間 ${esc(nowTpe())}`);
  mw.classList.add("exporting"); mw.classList.toggle("no-legend", !o.legend); mw.classList.toggle("no-scale", !o.scale);
  try{
    const opt = {pixelRatio:o.ratio, backgroundColor:T.land, filter:n => !(n.classList && ["zoom", "drawbar", "toast", "maplibregl-ctrl-attrib-button", "coord", "fxpop", "dragtip", "fxbar", "fxhint"].some(c => n.classList.contains(c)))};
    let url; try{ url = await htmlToImage.toPng(mw, opt); }catch(e1){ url = await htmlToImage.toPng(mw, {...opt, skipFonts:true}); }
    const a = document.createElement("a"); a.href = url; a.download = `${(o.title || projName).replace(/[\\/:*?"<>|]/g, "_")}_${new Date().toLocaleDateString("sv-SE", {timeZone:"Asia/Taipei"})}.png`; a.click();
  }catch(e){ toast("圖片產生失敗：" + e.message); }
  finally{ extra.forEach(d => d.remove()); mw.classList.remove("exporting", "no-legend", "no-scale"); b.disabled = false; b.textContent = "下載地圖圖片（PNG）"; }
}
/* ---------- 列印排版（PDF）：瀏覽器列印，A4／A3 橫式（M5） ---------- */
function legendHTML(){ return $("#legend").innerHTML; }
function printSheet(){
  const f = $("#shotForm"), paper = f.paper.value, title = (f.useTitle.checked && f.title.value.trim()) || projName;
  const img = map.getCanvas().toDataURL("image/png");
  const sheet = document.createElement("div"); sheet.id = "printSheet"; sheet.className = `paper-${paper}`;
  sheet.innerHTML = `<header><h1>${esc(title)}</h1><p>苗栗市　輸出時間 ${esc(nowTpe())}</p></header>
    <div class="ps-body"><div class="ps-map"><img src="${img}" alt="地圖"><div class="ps-north">${NORTH_SVG}<span>北</span></div></div><aside class="ps-legend">${legendHTML()}</aside></div>
    <footer>底圖：© OpenStreetMap contributors；村里界：內政部國土測繪中心；人口：內政部（門牌推估）。速度與人口為推估值，未計紅綠燈與壅塞。</footer>`;
  const st = document.createElement("style"); st.id = "printPage"; st.textContent = `@page{size:${paper} landscape;margin:10mm}`;
  document.head.appendChild(st); document.body.appendChild(sheet); document.body.classList.add("printing");
  const done = () => { sheet.remove(); st.remove(); document.body.classList.remove("printing"); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  sheet.querySelector("img").decode().catch(() => {}).finally(() => { window.print(); setTimeout(() => { if(document.body.classList.contains("printing") && !matchMedia("print").matches) done(); }, 1500); });
}
/* ---------- 比對圖卡：左右兩張地圖與並列統計（M5） ---------- */
async function compareCard(b){
  if(!cmp) return; const A = byUid(cmp.a), B = byUid(cmp.b); if(!A || !B) return;
  b.disabled = true; const lab = b.textContent; b.textContent = "產生中";
  const a = cmpStats(A), bb = cmpStats(B), keys = [...new Set([...a, ...bb].map(x => x[0]))].filter(k => k !== "圖層"), get = (arr, k) => (arr.find(x => x[0] === k) || [])[1] ?? "—";
  const card = document.createElement("div"); card.className = "cmp-card";
  card.innerHTML = `<header><h1>${esc(projName === "未命名專案" ? "方案比對" : projName)}</h1><p>輸出時間 ${esc(nowTpe())}</p></header>
    <div class="cc-maps"><figure><img src="${map.getCanvas().toDataURL("image/png")}" alt=""><figcaption>左：${esc(cmpName(A))}</figcaption></figure><figure><img src="${cmp.map2.getCanvas().toDataURL("image/png")}" alt=""><figcaption>右：${esc(cmpName(B))}</figcaption></figure></div>
    <table><thead><tr><th>項目</th><th>左</th><th>右</th></tr></thead><tbody>${keys.map(k => `<tr><td>${esc(k)}</td><td>${esc(get(a, k))}</td><td>${esc(get(bb, k))}</td></tr>`).join("")}</tbody></table>
    <footer>底圖：© OpenStreetMap contributors；人口：內政部（門牌推估）。地圖為同一視角，左圖不含右側圖層、右圖不含左側圖層。</footer>`;
  document.body.appendChild(card);
  try{
    await Promise.all([...card.querySelectorAll("img")].map(i => i.decode().catch(() => {})));
    const o2 = {pixelRatio:2, backgroundColor:"#FFFFFF", style:{position:"static", left:"0", top:"0"}};
    let url; try{ url = await htmlToImage.toPng(card, o2); }catch(e1){ url = await htmlToImage.toPng(card, {...o2, skipFonts:true}); }
    const d = new Date().toLocaleDateString("sv-SE", {timeZone:"Asia/Taipei"}), a2 = document.createElement("a"); a2.href = url; a2.download = `比對圖卡_${d}.png`; a2.click();
  }catch(e){ toast("圖卡產生失敗：" + e.message); }
  finally{ card.remove(); b.disabled = false; b.textContent = lab; }
}
async function shareLink(){
  const c = map.getCenter(), site = layers.filter(L => L.kind === "site").map(L => L.src).reverse().join(",");
  if(stationId && !dirty){ const u = `${location.origin}${location.pathname}#p=${stationId}`; try{ await navigator.clipboard.writeText(u); toast("已複製連結：打開就是這組主題圖資。"); }catch(e){ toast(u); } return; }
  const url = `${location.origin}${location.pathname}#${map.getZoom().toFixed(2)}/${c.lat.toFixed(5)}/${c.lng.toFixed(5)}/${site}`;
  try{ await navigator.clipboard.writeText(url); toast("已複製連結：只帶站上圖資與視角。完整成果（含上傳、分析結果、樣式）請儲存專案檔。"); }catch(e){ toast(url); }
}

/* ---------- 底圖：圖層清單最下方的一張卡片（第八版） ---------- */
const NLSC_BASE = id => `https://wmts.nlsc.gov.tw/wmts/${id}/default/GoogleMapsCompatible/{z}/{y}/{x}`;
const BASEMAPS = [
  {id:"street", label:"淡色街道", note:"OpenStreetMap 道路、建物與土地利用"},
  {id:"plain", label:"只留界線", note:"只有水域與市界，適合突顯資料"},
  {id:"photo", label:"正射影像", note:"內政部國土測繪中心", url:NLSC_BASE("PHOTO2"), max:20, attr:"正射影像：內政部國土測繪中心"},
  {id:"emap", label:"通用電子地圖", note:"內政部國土測繪中心", url:NLSC_BASE("EMAP5"), max:19, attr:"通用電子地圖：內政部國土測繪中心"}
];
function setBasemap(id){
  const B = BASEMAPS.find(b => b.id === id) || BASEMAPS[0]; basemap = B.id;
  ["landuse", "roads-case", "roads", "rail", "buildings"].forEach(l => map.getLayer(l) && map.setLayoutProperty(l, "visibility", basemap === "street" ? "visible" : "none"));
  map.getLayer("water") && map.setLayoutProperty("water", "visibility", B.url ? "none" : "visible");
  if(map.getLayer("basemap-r")) map.removeLayer("basemap-r"); if(map.getSource("basemap-r")) map.removeSource("basemap-r");
  if(B.url){ map.addSource("basemap-r", {type:"raster", tiles:[B.url], tileSize:256, maxzoom:B.max, attribution:B.attr}); map.addLayer({id:"basemap-r", type:"raster", source:"basemap-r", paint:{"raster-fade-duration":150}}, "landuse"); }
  saveUI();
}
/* 第十版之六：村里界與里名是參考界線，不算圖層；主題圖資不再帶村里界 */
let refVil = true;
function refVilCard(){ return `<section class="card refcard"><div class="card-head"><span class="caret"></span><button class="eye" type="button" data-refvil aria-pressed="${refVil}" aria-label="${refVil ? "隱藏" : "顯示"}村里界與里名">${refVil ? EYE : EYE_OFF}</button><span class="sym"><i class="lnw" style="border-top:1.5px dashed ${T.village}"></i></span><span class="txt" title="參考用的界線與里名；要看人口等數值，從資料加入「村里界與人口」"><span class="ln">村里界與里名</span></span></div></section>`; }
function applyRefVil(){ if(map.getLayer("vilref")) map.setLayoutProperty("vilref", "visibility", refVil ? "visible" : "none"); zoomLabels(); }
function basemapCard(){
  const B = BASEMAPS.find(b => b.id === basemap) || BASEMAPS[0];
  return `<section class="card basecard"><div class="card-head"><span class="caret"></span><span class="eye" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 7l9-4 9 4-9 4z"/><path d="M3 12l9 4 9-4M3 17l9 4 9-4"/></svg></span>
    <span class="txt"><span class="ln">底圖</span><span class="lm">${esc(B.note)}</span></span></div>
    <div class="basegrid" role="radiogroup" aria-label="底圖">${BASEMAPS.map(b => `<button type="button" role="radio" data-bm="${b.id}" aria-checked="${b.id === basemap}" class="bm-${b.id}"><i></i>${b.label}</button>`).join("")}</div></section>`;
}
$("#cards").addEventListener("click", e => { if(e.target.closest("[data-refvil]")){ refVil = !refVil; applyRefVil(); renderCards(); saveUI(); return; } const b = e.target.closest("[data-bm]"); if(!b) return; setBasemap(b.dataset.bm); save(); renderCards(); });

/* ---------- 地圖控制、比例尺、村里注記、底圖 ---------- */
$("#zin").onclick = () => map.zoomIn(); $("#zout").onclick = () => map.zoomOut(); $("#zhome").onclick = () => map.fitBounds(BOUNDS, {padding:24, duration:REDUCED ? 0 : 500});
function scalebar(){
  const lat = map.getCenter().lat, mpp = 40075016.686 * Math.cos(lat * Math.PI / 180) / (512 * Math.pow(2, map.getZoom()));
  const len = [50, 100, 200, 250, 500, 1000, 2000, 5000].reverse().find(m => m / mpp <= 140) || 50, px = len / mpp;
  document.querySelectorAll("#scalebar .bar i").forEach(i => i.style.width = (px / 2) + "px");
  $("#scalebar .ticks").style.width = (px + 16) + "px";
  const u = m => m >= 1000 ? `${m / 1000} km` : `${m} m`;
  $("#sbMid").textContent = u(len / 2).replace(/ (k?m)$/, ""); $("#sbMax").textContent = u(len);
}
map.on("move", scalebar);
let vmarks = [];
function villageLabels(){
  fetch("data/villages.geojson").then(r => r.json()).then(v => {
    if(!map.getSource("vilref")){ map.addSource("vilref", {type:"geojson", data:v}); map.addLayer({id:"vilref", type:"line", source:"vilref", layout:{visibility:refVil ? "visible" : "none"}, paint:{"line-color":T.village, "line-width":1, "line-dasharray":[3, 2]}}, "boundary"); }
    vmarks = v.features.map(f => {
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      const ring = polys.map(p => p[0]).sort((a, b) => b.length - a.length)[0];
      let x = 0, y = 0; ring.forEach(([a, b]) => { x += a; y += b; });
      const el = document.createElement("div"); el.className = "vlabel"; el.textContent = f.properties.VILLNAME;
      return new maplibregl.Marker({element:el}).setLngLat([x / ring.length, y / ring.length]).addTo(map);
    });
    zoomLabels();
  }).catch(() => {});
}
map.on("zoomend", zoomLabels);


/* ---------- 專案檔：使用者自己匯出保存（SPEC ADR-09） §PROJECT ---------- */
function save(){ if(loading) return; setDirty(true); }
function setDirty(v){ const ch = dirty !== v; dirty = v; $("#projDirty").hidden = !v; document.title = `${v ? "● " : ""}${projName}｜苗圖紙`; if(ch && typeof renderProjects === "function" && stations.length) renderProjects(); }
addEventListener("beforeunload", e => { if(dirty && layers.length){ e.preventDefault(); e.returnValue = ""; } });
const nowISO = () => new Date().toLocaleString("sv-SE", {timeZone:"Asia/Taipei"}).replace(" ", "T") + "+08:00";
function projectJSON(){
  const c = map.getCenter();
  return {format:"miaoli-studio-project", version:1, name:projName, savedAt:nowISO(), dataVersion:DATA_VER,
    view:{center:[+c.lng.toFixed(6), +c.lat.toFixed(6)], zoom:+map.getZoom().toFixed(2), basemap}, station:stationId || undefined,
    ui:{active:layers.findIndex(x => x.uid === activeUid)},
    layers:layers.map(L => ({kind:L.kind, theme:L.theme, src:L.src, ver:L.kind === "site" ? (L.ver || DATA_VER) : undefined, name:L.name, geom:L.geom, visible:L.visible, open:L.open, sec:L.sec, style:L.style,
      data:L.kind === "site" ? undefined : L.data, analysis:L.analysis, parentIndex:L.parent ? layers.findIndex(x => x.uid === L.parent) : undefined,
      inputIndex:L.analysis?.inputUid ? layers.findIndex(x => x.uid === L.analysis.inputUid) : undefined}))};
}
function download(name, text, type){ const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
function saveProjectFile(){
  const p = projectJSON(), d = new Date().toLocaleDateString("sv-SE", {timeZone:"Asia/Taipei"});
  download(`${projName.replace(/[\\/:*?"<>|]/g, "_")}_${d}.json`, JSON.stringify(p), "application/json");
  setDirty(false); toast("已下載專案檔。之後用「開啟專案檔」就能回到現在的畫面。");
}
function clearProject(){
  if(editing) stopEdit(true);
  if(cmp) endCompare(true); if(armed) disarm(); closeFxPop(); closePop();
  [...layers].forEach(unmount); layers = []; sel = null; activeUid = null; setSelGeom(null);
  sideMode = null; sideFolded = false;
}
function setProjName(n){ projName = n || "未命名專案"; $("#projName").textContent = projName; setDirty(dirty); }
function renderAll(){ renderSide(); renderCards(); renderLegend(); renderCatalog(); renderTable(); }
function newProject(){
  if(dirty && layers.length && !confirm("目前的專案有未儲存的改動。確定要開新專案嗎？")) return;
  clearProject(); stationId = null; setProjName("未命名專案"); renderAll(); setDirty(false); renderProjects();
  map.fitBounds(BOUNDS, {padding:24, duration:REDUCED ? 0 : 400});
}
function P_ACT(made, p){ const A = made[p.ui?.active]; if(A && !A.pending){ activeUid = A.uid; A.open = true; } }
async function loadProject(p, opt = {}){
  if(!p || p.format !== "miaoli-studio-project") throw new Error("這不是地圖工作台的專案檔。");
  if(!(p.version <= 1)) throw new Error("這個專案檔來自較新的版本，請更新頁面後再開啟。");
  loading = true;
  try{
    clearProject(); setProjName(p.name);
    const made = [];
    for(let i = p.layers.length - 1; i >= 0; i--){
      const s = p.layers[i]; let L = null;
      if(s.kind === "site"){ L = await addSite(s.src, {style:s.style, visible:s.visible, keepOpen:true}); if(L){ L.ver = s.ver; if(s.ver && s.ver !== DATA_VER) L.stale = true; } }
      else if(s.data){ L = addData(s.name, s.data, s.kind, {style:s.style, analysis:s.analysis}); if(s.visible === false) setVisible(L, false); }
      else if(s.kind === "analysis" && s.analysis?.pending) L = {pending:s};
      if(L && !L.pending && s.theme) L.theme = s.theme;
      if(L && !L.pending){ L.name = s.name || L.name; L.open = !!s.open; if(s.sec) L.sec = s.sec; if(s.styleOver){ L.style = {...L.style, ...s.styleOver}; mount(L); } if(s.visible === false && L.visible) setVisible(L, false); made[i] = L; }
      else if(L) made[i] = L;
    }
    p.layers.forEach((s, i) => { if(made[i] && !made[i].pending && s.parentIndex != null && made[s.parentIndex]) made[i].parent = made[s.parentIndex].uid; });
    p.layers.forEach((s, i) => { const m = made[i]; if(m && !m.pending && m.analysis) m.analysis.inputUid = s.inputIndex != null && made[s.inputIndex] && !made[s.inputIndex].pending ? made[s.inputIndex].uid : undefined; });
    // 站上專案：效果只存參數，開啟時才計算
    for(let i = 0; i < p.layers.length; i++){
      const m = made[i]; if(!m || !m.pending) continue;
      const s = m.pending, P = made[s.inputIndex ?? s.parentIndex]; if(!P || P.pending || !(P.data || P.kind === "site")) continue;
      const a = s.analysis, q = a.params || {};
      if(FXR[a.tool]?.engine === "turf"){
        try{
          const H = made[s.parentIndex], wasOpen = H?.open;
          const prm = Object.fromEntries(genParams(a.tool, P).map(pr => [pr.k, q[pr.k] ?? pr.def]));
          const K = await genCompute(a.tool, P, prm, null);
          if(s.name) K.name = s.name; if(s.visible === false) setVisible(K, false);
          if(H){ H.open = !!wasOpen; }
          made[i] = K;
        }catch(e){ console.warn("站上專案效果計算失敗", e); }
        continue;
      }
      try{
        const res = await computeFx(a.tool, P, featsOf(P, q.scope || "all", q.i || 0, q.cls), {mode:q.mode || "walk", maxMin:q.maxMin, as:q.as, top:q.top, times:q.times, sh:q.sh, params:{originName:P.name, originLabel:q.originLabel || `全部${P.name}（${P.data.features.length} 處）`, scope:q.scope || "all", i:q.i || 0, cls:q.cls}});
        const K = putChild(P, a.tool, res); if(s.name) K.name = s.name; if(s.visible === false) setVisible(K, false); if(s.styleOver){ K.style = {...K.style, ...s.styleOver}; mount(K); }
        made[i] = K;
      }catch(e){ console.warn("站上專案效果計算失敗", e); }
    }
    layers.filter(L => L.kind === "analysis" && !L.parent).forEach(unmount);
    layers = layers.filter(L => L.kind !== "analysis" || L.parent);
    layers.forEach(L => { mount(L); labels(L); }); restack();
    if(p.view?.center) map.jumpTo({center:p.view.center, zoom:p.view.zoom});
    setBasemap(p.view?.basemap || "street");
    activeUid = made[p.ui?.active]?.uid ?? null; if(opt.station) P_ACT(made, p);
    if(p.view?.ref && CATI["ref_" + p.view.ref] && !layers.some(L => L.src === "ref_" + p.view.ref)){ const RL = await addSite("ref_" + p.view.ref, {keepOpen:true}); if(RL){ RL.style.opacity = p.view.refOp ?? .75; mount(RL); layers = [...layers.filter(x => x !== RL), RL]; restack(); } }
  }finally{ loading = false; }
  stationId = opt.station || null;
  sideMode = layers.length ? "project" : null; sideFolded = !!layers.length; sel = null;   // 第十版之十一：開啟主題時右側先收合，地圖優先
  layers.forEach(L => { if(!L.parent && kidsOf(L).length){ L.sec = {...(L.sec || {}), fx:true}; } });
  renderAll(); setDirty(false); renderProjects(); showTab("lay");
  if(NARROW.matches) fold("colCat", true);   // 窄螢幕：開啟主題後收起抽屜，先看地圖
  const stale = layers.filter(L => L.stale).length;
  if(!opt.quiet) toast(`已開啟「${projName}」，共 ${layers.length} 個圖層${stale ? `；${stale} 個站上圖資已更新，分析步驟可按「改條件」重新計算` : ""}。`);
}
$("#projFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if(!f) return;
  try{
    const p = JSON.parse(await f.text());
    if(dirty && layers.length && !confirm("目前的專案有未儲存的改動。確定要開啟其他專案嗎？")) return;
    await loadProject(p);
  }catch(err){ toast(err instanceof SyntaxError ? "檔案無法讀取，請確認是工作台匯出的 .json 專案檔。" : err.message); }
};
function toggleProjMenu(on){ const m = $("#projMenu"); m.hidden = !on; $("#projBtn").setAttribute("aria-expanded", String(on)); if(on) m.querySelector("button")?.focus(); }
$("#projBtn").onclick = () => toggleProjMenu($("#projMenu").hidden);
document.addEventListener("click", e => { if(!$("#projMenu").hidden && !e.target.closest(".proj")) toggleProjMenu(false); });
document.addEventListener("keydown", e => { if(e.key === "Escape" && !$("#projMenu").hidden){ toggleProjMenu(false); $("#projBtn").focus(); } });
$("#projMenu").addEventListener("click", e => {
  const b = e.target.closest("[data-proj]"); if(!b) return; toggleProjMenu(false);
  ({new:newProject, open:() => $("#projFile").click(), save:saveProjectFile, png:openOutput, share:shareLink, cmp:() => openCompare(),
    rename:() => { const v = prompt("專案名稱", projName); if(v && v.trim()){ setProjName(v.trim()); setDirty(true); } }})[b.dataset.proj]?.();
});
/* 分享連結：只帶站上圖資與視角 */
async function restore(){
  const pm = location.hash.match(/^#p=([\w-]+)/); if(pm){ await openStation(pm[1], true); return; }
  const h = location.hash.slice(1).split("/");
  if(h.length >= 3 && isFinite(+h[0])) map.jumpTo({zoom:+h[0], center:[+h[2], +h[1]]});
  if(h[3]){ loading = true; try{ for(const id of h[3].split(",").filter(x => CATI[x])) await addSite(id, {keepOpen:true}); }finally{ loading = false; } }
  setDirty(false);
}

/* ---------- 專案分頁：站上專案（我們做好的）與我的專案（第八版） ---------- */
let stations = [], stationId = null;
const PROJ_VER = "20261211-0010";   // 主題圖資檔更新時改這裡，避免瀏覽器快取舊檔
function showTab(t){
  ["lay", "cat"].forEach(k => { const on = k === t; $(`#tab${k[0].toUpperCase() + k.slice(1)}`).setAttribute("aria-selected", String(on)); $(`#${k}Pane`).hidden = !on; });
}
document.querySelectorAll(".tabs [data-tab]").forEach(b => b.onclick = () => { showTab(b.dataset.tab); if(NARROW.matches && $("#colCat").classList.contains("folded")){ fold("colCat", false); saveUI(); } });
NARROW.addEventListener("change", () => { if(NARROW.matches) fold("colCat", true); else layout(); });
async function loadStations(){
  try{ stations = (await fetch("projects/index.json?v=" + PROJ_VER).then(r => r.json())).projects || []; }catch(e){ stations = []; }
  renderProjects();
}
function renderProjects(){ renderCatalog(); }
function renderProjectsOld(){
  const cur = `<div class="proj-cur"><p>目前的專案</p><b>${esc(projName)}${dirty ? `<i class="dot" title="有未儲存的改動"></i>` : ""}</b><span>${layers.filter(L => !L.parent).length} 個圖層${stationId ? "・來自站上專案" : ""}</span></div>`;
  const mine = `<h3>我的專案</h3><div class="proj-acts"><button class="btn secondary" type="button" data-pa="new">新專案</button><button class="btn secondary" type="button" data-pa="open">開啟專案檔</button><button class="btn secondary" type="button" data-pa="save">儲存專案檔</button></div><p class="hint">專案只存在你下載的 .json 檔裡，下次用「開啟專案檔」接著做。</p>`;
  const st = stations.length ? `<h3>站上專案</h3><p class="hint" style="margin:0 4px 8px">我們整理好的分析，打開就能看；改過可以另存成自己的專案檔。</p>${stations.map(s => `<button class="station${stationId === s.id ? " on" : ""}" type="button" data-station="${esc(s.id)}"><span class="st-thumb" style="--c1:${s.colors?.[0] || T.cat[0]};--c2:${s.colors?.[1] || T.cat[1]};--c3:${s.colors?.[2] || T.seq[1]}">${s.icon && ICONS[s.icon] ? iconSVG(s.icon, 22, "#FFFFFF") : ""}</span><span class="st-txt"><b>${esc(s.title)}</b><span>${esc(s.desc)}</span></span></button>`).join("")}` : "";
  $("#projList").innerHTML = cur + st + mine;
}
/* 主題圖資（原站上專案，第十版之二）：地圖上沒有圖層時直接開啟；已有圖層時整組加入，放在同一個群組標題下 */
function themeHTML(q){
  const list = stations.filter(s => !q || (s.title + s.desc).includes(q)); if(!list.length) return "";
  const empty = !layers.some(L => !L.parent);
  return `<h3>主題圖資</h3>${list.map(s => { const on = s.module ? !!(window.STUDIO_MODULES?.[s.module]?.isOn()) : layers.some(L => L.theme === s.id);
    return `<div class="st-row"><button class="station${on ? " on" : ""}" type="button" data-station="${esc(s.id)}" ${on && !s.module ? `aria-disabled="true"` : ""} title="${esc(s.desc)}"><span class="st-thumb" style="--c1:${s.colors?.[0] || T.cat[0]};--c2:${s.colors?.[1] || T.cat[1]};--c3:${s.colors?.[2] || T.seq[1]}">${s.icon && ICONS[s.icon] ? iconSVG(s.icon, 18, "#FFFFFF") : ""}</span><span class="st-txt"><b>${esc(s.title)}${on ? `<small class="added">已加入</small>` : ""}</b><span class="meta">${esc(s.desc)}</span></span></button><button class="info" type="button" data-info aria-expanded="false" aria-label="說明">i</button></div>`; }).join("")}<h3 class="sub">單一圖資</h3>`;
}
async function useTheme(id){
  { const m = stations.find(x => x.id === id)?.module; if(m){ window.STUDIO_MODULES?.[m]?.set(true); return; } }
  if(layers.some(L => L.theme === id)){ showTab("lay"); return; }
  if(!layers.some(L => !L.parent)) return openStation(id, true);
  const meta = stations.find(x => x.id === id); if(!meta) return;
  try{
    const p = await fetch(`projects/${meta.file}?v=${PROJ_VER}`).then(r => { if(!r.ok) throw new Error("主題圖資讀取失敗"); return r.json(); });
    const cur = projectJSON(), have = new Map(cur.layers.map((s, i) => [s.kind === "site" ? s.src : null, i]).filter(x => x[0])), add = [], at = [];
    p.layers.forEach((s, i) => { if(s.kind === "site" && have.has(s.src)){ at[i] = {cur:have.get(s.src)}; return; } at[i] = {add:add.length}; add.push({...s, theme:s.parentIndex == null ? id : undefined}); });
    const off = add.length, fix = j => j == null ? undefined : at[j].add != null ? at[j].add : at[j].cur + off;
    p.layers.forEach((s, i) => { if(at[i].add == null) return; const t = add[at[i].add]; t.parentIndex = fix(s.parentIndex); t.inputIndex = fix(s.inputIndex); });
    const keep = cur.layers.map(s => ({...s, parentIndex:s.parentIndex == null || s.parentIndex < 0 ? undefined : s.parentIndex + off, inputIndex:s.inputIndex == null || s.inputIndex < 0 ? undefined : s.inputIndex + off}));
    const name = projName, sid = stationId;
    await loadProject({...cur, layers:[...add, ...keep], ui:{active:0}}, {quiet:true});
    stationId = sid; setProjName(name); setDirty(true); renderCatalog(); showTab("lay");
    toast(`已加入主題圖資「${meta.title}」，共 ${add.filter(s => s.parentIndex == null).length} 個圖層。`);
  }catch(err){ toast(err.message); }
}
function removeTheme(id){
  const tops = layers.filter(L => !L.parent && L.theme === id); if(!tops.length) return;
  tops.forEach(L => removeLayer(L.uid)); renderCatalog(); toast(`已移除主題圖資「${stations.find(s => s.id === id)?.title || id}」。`);
}
async function openStation(id, quietAsk){
  const meta = stations.find(x => x.id === id); if(!meta) return;
  if(meta.module){ window.STUDIO_MODULES?.[meta.module]?.set(true); return; }
  if(!quietAsk && dirty && layers.length && !confirm("目前的專案有未儲存的改動。確定要開啟這組主題圖資嗎？")) return;
  try{
    const p = await fetch(`projects/${meta.file}?v=${PROJ_VER}`).then(r => { if(!r.ok) throw new Error("主題圖資讀取失敗"); return r.json(); });
    p.layers.forEach(s => { if(s.parentIndex == null) s.theme = id; });
    await loadProject(p, {station:id});
  }catch(err){ toast(err.message); }
}

var groupFold = groupFold || new Set();
$("#cards").addEventListener("click", e => { const gv = e.target.closest("[data-gvis]"); if(gv){ e.stopPropagation(); setGroupVisible(gv.dataset.gvis); return; } const f = e.target.closest("[data-gfold]"); if(f){ e.stopPropagation(); const id = f.dataset.gfold; groupFold.has(id) ? groupFold.delete(id) : groupFold.add(id); renderCards(); return; } const mr = e.target.closest("[data-module-rm]"); if(mr){ e.stopPropagation(); window.STUDIO_MODULES?.[mr.dataset.moduleRm]?.set(false); return; } const b = e.target.closest("[data-theme-rm]"); if(b){ e.stopPropagation(); removeTheme(b.dataset.themeRm); } }, true);
/* 版權聲明（第十版之二）：程式 MIT、資料依來源授權 */
$("#aboutBtn").onclick = () => $("#aboutDlg").showModal();
/* 許願池（第十版之十二）：網址與預填欄位設定在 status.json（wish、wishPrefill），未設定時顯示說明 */
$("#wishBtn").onclick = async () => {
  const s = await (window.SITE || Promise.resolve({})).catch(() => ({})) || {};
  const c = map.getCenter(), ver = (document.querySelector('script[src^="studio.js"]')?.getAttribute("src").split("v=")[1]) || "";
  const val = {page:"苗圖紙", theme:projName, view:`${map.getZoom().toFixed(1)}/${c.lat.toFixed(4)}/${c.lng.toFixed(4)}`, version:ver};
  // 第十版之十四：許願池用 Google 表單（status.json 的 wish），站內小視窗嵌入；「說說看」欄預先帶入主題、位置、版本
  if(!s.wish){ $("#wishFrame").hidden = true; $("#wishNone").hidden = false; $("#wishDlg").showModal(); return; }
  const u = new URL(s.wish), P = s.wishPrefill || {};
  if(P.context){ u.searchParams.set("usp", "pp_url"); u.searchParams.set(P.context, `${window.STUDIO_WISH_NOTE ? window.STUDIO_WISH_NOTE + "\n\n" : ""}（網站自動帶入，可刪改）主題：${val.theme}｜地圖位置：${val.view}｜版本：${val.version}\n\n`); }
  $("#wishTitle").textContent = window.STUDIO_WISH_NOTE ? "投稿老照片" : "許願池"; window.STUDIO_WISH_NOTE = null;   // 第十版之十七：文史軌跡的投稿共用這份表單
  const open = new URL(u.href); u.searchParams.set("embedded", "true");
  $("#wishOpen").href = open.href; $("#wishNone").hidden = true;
  const f = $("#wishFrame"); f.hidden = false; f.src = u.href;
  $("#wishDlg").showModal();
};
$("#wishDlg").addEventListener("click", e => { if(e.target.closest("[data-close]") || e.target === $("#wishDlg")) $("#wishDlg").close(); });
$("#aboutDlg").addEventListener("click", e => { if(e.target.closest("[data-close]") || e.target === $("#aboutDlg")) $("#aboutDlg").close(); });

/* ---------- 方案比對：兩個圖層左右滑桿對照、並列統計（M4，使用 @maplibre/maplibre-gl-compare，ISC） ---------- */
let cmp = null;  // {a, b, map2, ctl}
function cmpName(L){ const P = L.parent ? parentOf(L) : null; return P ? `${P.name}：${L.name}` : L.name; }
function cmpStats(L){
  const out = [["圖層", cmpName(L)]]; if(!L.parent) out.push([L.geom === "point" ? "點數" : "筆數", fmt(countOf(L))]);
  if(L.parent){
    const a = L.analysis, r = a.result, p = a.params;
    out.push(["分析", FX[a.tool].label], ["設施", p.originLabel], ["移動方式", STUDIO_ISO.MODES[p.mode]?.label || ""]);
    if(a.tool === "iso" && r.stats) r.stats.forEach(s => out.push([`${s.min} 分鐘內人口`, `${fmt(s.pop)} 人（${s.pct.toFixed(1)}%）`]));
    if(a.tool === "load" || a.tool === "zone"){ out.push(["服務到的人口", `${fmt(r.served)} 人`], ["每處平均", `${fmt(r.avg)} 人`], [`${p.maxMin} 分鐘內沒有`, `${fmt(r.unreached)} 人`]); }
    if(a.tool === "zonal") out.push([`${p.maxMin} 分鐘內人口`, `${fmt(r.covered)} 人（${r.pct.toFixed(1)}%）`]);
    if((a.tool === "nearest" || a.tool === "iso") && r.hist){ const t = r.hist.reduce((x, y) => x + y, 0) || 1; out.push(["5 分鐘內到最近一處", `${(r.hist[0] / t * 100).toFixed(1)}%`], ["10 分鐘內到最近一處", `${((r.hist[0] + r.hist[1]) / t * 100).toFixed(1)}%`]); }
    if(a.tool === "nearest" && r.unreached != null) out.push([`${p.maxMin} 分鐘內到不了`, `${fmt(r.unreached)} 人`]);
    if(a.tool === "flow") out.push(["有人經過的路段", `${fmt(r.segs)} 段`], ["納入計算", `${fmt(r.routed)} 人`]);
  }
  return out;
}
function openCompare(uid){
  if(cmp) endCompare();
  sel = {uid:uid ?? activeUid, cmpA:uid ?? activeUid, cmpB:null}; sideMode = "compare"; sideFolded = false; setSelGeom(null); renderSide(); renderCards();
}
function cmpOptions(cur, skip){ return `<option value="">請選擇</option>` + layers.filter(L => L.uid !== skip).map(L => `<option value="${L.uid}" ${L.uid === cur ? "selected" : ""}>${esc(cmpName(L))}</option>`).join(""); }
function compareBody(){
  const A = byUid(sel.cmpA), B = byUid(sel.cmpB);
  const pick = `<fieldset><legend>要比對的兩個圖層</legend><label class="lbl">左（現況）<select data-side="cmpA" aria-label="左側圖層">${cmpOptions(sel.cmpA, sel.cmpB)}</select></label><label class="lbl">右（方案）<select data-side="cmpB" aria-label="右側圖層">${cmpOptions(sel.cmpB, sel.cmpA)}</select></label></fieldset>`;
  const act = cmp ? `<button class="btn primary block" type="button" data-side="cmpCard">下載比對圖卡（PNG）</button><button class="btn secondary block" type="button" data-side="cmpEnd">結束比對</button>` : `<button class="btn primary lg block" type="button" data-side="cmpGo" ${A && B ? "" : "disabled"}>開始左右對照</button>`;
  let tbl = "";
  if(A && B){ const a = cmpStats(A), b = cmpStats(B), keys = [...new Set([...a, ...b].map(x => x[0]))], get = (arr, k) => (arr.find(x => x[0] === k) || [])[1] ?? "—";
    tbl = `<table class="sum cmp"><thead><tr><th>項目</th><th>左</th><th>右</th></tr></thead><tbody>${keys.map(k => `<tr><td>${esc(k)}</td><td>${esc(get(a, k))}</td><td>${esc(get(b, k))}</td></tr>`).join("")}</tbody></table>`; }
  const tip = `<p class="hint">做方案的方式：在圖層「⋯」選「複製為可編輯圖層」，刪除或新增點位後，對兩個圖層加上同一個分析步驟，再把兩個結果放進來比對。其他圖層在左右兩邊都會顯示。</p>`;
  return pick + act + tbl + tip;
}
function startCompare(){
  const A = byUid(sel.cmpA), B = byUid(sel.cmpB); if(!A || !B) return;
  if(cmp) endCompare(true);
  const el = $("#map2"); el.hidden = false;
  const map2 = new maplibregl.Map({container:"map2", style, center:map.getCenter(), zoom:map.getZoom(), attributionControl:false, canvasContextAttributes:{preserveDrawingBuffer:true}, dragRotate:false, pitchWithRotate:false});
  map2.setPadding(map.getPadding());
  cmp = {a:A.uid, b:B.uid, map2, bVis:B.visible, aVis:A.visible};
  // 左邊（主地圖）不顯示 B；右邊顯示除了 A 以外的所有圖層，B 一定顯示
  ids(B).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", "none"));
  ids(A).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", "visible"));
  map2.on("load", () => {
    loadIcons(map2);
    ["landuse", "roads-case", "roads", "rail", "buildings"].forEach(id => map2.getLayer(id) && map2.setLayoutProperty(id, "visibility", basemap === "street" ? "visible" : "none"));
    [...layers].reverse().forEach(L => {
      if(L.uid === A.uid || (!L.visible && L.uid !== B.uid)) return;
      map2.addSource(`s${L.uid}`, srcDef(L));
      paint(L).forEach(def => { def.layout = {...def.layout, visibility:"visible"}; map2.addLayer(def, "anchor"); });
    });
    const B = BASEMAPS.find(b => b.id === basemap); if(B && B.url){ map2.addSource("basemap-r", {type:"raster", tiles:[B.url], tileSize:256, maxzoom:B.max}); map2.addLayer({id:"basemap-r", type:"raster", source:"basemap-r"}, "landuse"); map2.setLayoutProperty("water", "visibility", "none"); }
  });
  cmp.ctl = new maplibregl.Compare(map, map2, "#mapwrap", {orientation:"vertical"});
  { const P = map.getPadding(), W = $("#mapwrap").clientWidth; try{ cmp.ctl.setSlider(Math.round(P.left + (W - P.left - P.right) / 2)); }catch(e){} }
  $("#cmpA").textContent = "左：" + cmpName(A); $("#cmpB").textContent = "右：" + cmpName(B); $("#cmpTags").hidden = false;
  $("#mapwrap").classList.add("comparing");
  renderSide(); renderCards();
}
function endCompare(quiet){
  if(!cmp) return;
  try{ cmp.ctl.remove(); }catch(e){}
  cmp.map2.remove(); const el = $("#map2"); el.hidden = true; el.innerHTML = ""; el.removeAttribute("style"); el.className = "";
  const A = byUid(cmp.a), B = byUid(cmp.b);
  if(B) ids(B).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", B.visible ? "visible" : "none"));
  if(A) ids(A).forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", A.visible ? "visible" : "none"));
  $("#map").style.clip = ""; $("#map").style.clipPath = "";
  cmp = null; $("#cmpTags").hidden = true; $("#mapwrap").classList.remove("comparing");
  if(!quiet){ renderSide(); renderCards(); }
}

/* ---------- 浮動面板：尺寸、收折、地圖可視範圍 ---------- */
const UI_KEY = "miaoli-studio-ui-v10";
const SZ_DEF = {cat:312, lay:296, insp:360, rows:220};
const SZ_LIM = {cat:[260, 460], lay:[240, 440], insp:[300, 480], rows:[120, 0]};
let sz = {...SZ_DEF}, ui0 = {}; try{ ui0 = JSON.parse(localStorage.getItem(UI_KEY)) || {}; Object.keys(SZ_DEF).forEach(k => { const v = (ui0.sz || ui0)[k]; if(isFinite(v)) sz[k] = +v; }); }catch(e){}
/* 瀏覽器只記介面偏好：面板尺寸、收折、底圖（SPEC ADR-09） */
function saveUI(){ try{ localStorage.setItem(UI_KEY, JSON.stringify({sz, fold:{cat:$("#colCat").classList.contains("folded"), rows:$("#rowsBox").classList.contains("folded")}, basemap, lg2:legendOn, refVil})); }catch(e){} }
function clampSz(k, v){ const [a, b] = SZ_LIM[k], max = k === "rows" ? Math.max(a, Math.round($("#stage").clientHeight * .6)) : b; return Math.max(a, Math.min(max, Math.round(v))); }
function layout(){
  const st = $("#stage"), g = 12, folded = id => $("#" + id).classList.contains("folded");
  if(NARROW.matches){   // 窄螢幕：左側面板成為底部抽屜（收合時只露出分頁），右側細部資訊開啟時蓋在抽屜上
    const catH = folded("colCat") ? 60 : Math.round(innerHeight * .55);
    const inspH = sideMode && !sideFolded ? Math.round(Math.min(innerHeight * .62, 560)) : 0;
    const padB = Math.max(catH, inspH) + 8;
    Object.entries({"--sheet-h":catH, "--insp-h":inspH, "--pad-l":0, "--pad-r":0, "--pad-b":padB}).forEach(([k, x]) => st.style.setProperty(k, x + "px"));
    st.classList.toggle("sheet-open", padB > 120);   // 抽屜拉開時，圖例、工具列、比例尺讓位給地圖
    setMapPad({top:64, left:0, right:0, bottom:padB}); placePop(); return;
  }
  const cat = folded("colCat") ? 44 : clampSz("cat", sz.cat), lay = -g;   // 第十版：圖層併入左側面板
  const rows = folded("rowsBox") ? 48 : clampSz("rows", sz.rows);
  const insp = !sideMode ? 0 : sideFolded ? 44 : clampSz("insp", sz.insp);
  const padL = g * 3 + cat + lay, padR = insp ? insp + g * 2 : 0, padB = rows + g * 2;
  Object.entries({"--w-cat-e":cat, "--w-lay-e":lay, "--w-insp-e":insp, "--h-rows-e":rows, "--pad-l":padL, "--pad-r":padR, "--pad-b":padB}).forEach(([k, x]) => st.style.setProperty(k, x + "px"));
  document.querySelectorAll(".rsz").forEach(h => h.setAttribute("aria-valuenow", String(clampSz(h.dataset.rsz, sz[h.dataset.rsz]))));
  setMapPad({top:64, left:padL, right:padR, bottom:padB});
  placePop();
}
/* 面板蓋住的部分從地圖的可視範圍扣掉；畫面上的地圖維持不動 */
function setMapPad(p){
  const cur = map.getPadding(); if(["top", "left", "right", "bottom"].every(k => cur[k] === p[k])) return;
  const c = map.getContainer(), W = c.clientWidth, H = c.clientHeight;
  if(!W || !H){ map.setPadding(p); return; }
  const ll = map.unproject([p.left + (W - p.left - p.right) / 2, p.top + (H - p.top - p.bottom) / 2]);
  map.jumpTo({padding:p, center:ll});
  if(cmp) cmp.map2.setPadding(p);
}
document.querySelectorAll(".rsz").forEach(h => {
  const k = h.dataset.rsz, sign = k === "insp" || k === "rows" ? -1 : 1;
  h.addEventListener("pointerdown", e => {
    if(e.button !== 0) return; e.preventDefault(); h.setPointerCapture(e.pointerId); h.classList.add("on"); document.body.classList.add("resizing");
    document.body.style.cursor = k === "rows" ? "row-resize" : "col-resize";
    const x0 = e.clientX, y0 = e.clientY, v0 = clampSz(k, sz[k]);
    const mv = ev => { sz[k] = clampSz(k, v0 + sign * (k === "rows" ? ev.clientY - y0 : ev.clientX - x0)); layout(); };
    const up = () => { h.removeEventListener("pointermove", mv); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); h.classList.remove("on"); document.body.classList.remove("resizing"); document.body.style.cursor = ""; saveUI(); };
    h.addEventListener("pointermove", mv); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
  });
  h.addEventListener("dblclick", () => { sz[k] = SZ_DEF[k]; layout(); saveUI(); });
  h.addEventListener("keydown", e => {
    const d = k === "rows" ? {ArrowUp:1, ArrowDown:-1}[e.key] : {ArrowRight:1, ArrowLeft:-1}[e.key] * sign;
    if(!d) return; e.preventDefault(); sz[k] = clampSz(k, clampSz(k, sz[k]) + d * 16); layout(); saveUI();
  });
});
addEventListener("resize", () => layout());

/* ---------- 給 AI 與自動化測試的狀態介面 §AI-API ----------
   在瀏覽器主控台或自動化工具（例如 Claude in Chrome 的 javascript_tool）呼叫，回傳純資料。
   state()、manifest()、layer()、effectsFor() 只讀；addSite()、apply()、select()、open() 等同使用者操作，會改變畫面與專案。
   用法與欄位說明見 repo 根目錄 AGENTS.md。 */
window.STUDIO = Object.freeze({
  version:"10.0.0",
  manifest(){
    return {app:"miaoli-studio", version:"10.0.0", dataVersion:DATA_VER, docs:["AGENTS.md", "SPEC.md", "HANDOFF.md", "notes/"],
      groups:FXG, tools:Object.fromEntries(Object.entries(FXR).map(([k, t]) => [k, {group:t.group, tier:t.tier, engine:t.engine, label:t.label, question:t.q, input:t.in, output:t.out || null, params:t.params || [], needsSelection:!!t.pick, read:t.read}])),
      catalog:CATALOG.filter(c => !c.retired).map(c => ({id:c.id, name:c.name, group:c.group, geom:c.geom, grade:c.grade || null})),
      regions:{"#cards":"圖層卡片（data-ai=layer-card）", "#side":"右側細部資訊", "#fxTools":"上方工具列：工具箱、量測、圖例、輸出", "#fxMenu":"工具箱（data-ai=effect-menu）", "#fxPop":"條件表單（固定在右側工作區）", "#layPane":"圖層分頁", "#catList":"資料：主題圖資與單一圖資", "#brandBox":"左上：網站名稱、版權聲明、專案", "#tableScroll":"資料列", "#legend":"圖例"}};
  },
  state(){
    const c = map.getCenter();
    return {project:projName, dirty, station:stationId || null, view:{center:[+c.lng.toFixed(5), +c.lat.toFixed(5)], zoom:+map.getZoom().toFixed(2), basemap},
      side:sideMode, selected:sel ? {uid:sel.uid, i:sel.i ?? null} : null, active:activeUid, armed, measuring:!!measuring, effectMenu:fxMenuFor ? (fxMenuFor.L?.uid ?? 0) : null, legend:legendOn, tab:["cat", "lay"].find(k => !$(`#${k}Pane`).hidden) || null, advanced:advOn,
      layers:layers.map(L => ({uid:L.uid, name:L.name, kind:L.kind, geom:L.geom, src:L.src || null, count:countOf(L), visible:L.visible, parent:L.parent || null,
        tool:L.analysis?.tool || null, input:L.analysis?.inputUid || null, style:{mode:L.style.mode, field:L.style.field || null}}))};
  },
  layer(uid){
    const L = byUid(uid); if(!L) return null;
    return {uid:L.uid, name:L.name, kind:L.kind, geom:L.geom, count:countOf(L), fields:L.geom === "raster" ? null : fieldsOf(L),
      analysis:L.analysis ? {tool:L.analysis.tool, params:L.analysis.params, summary:L.analysis.result?.summary || null, at:L.analysis.at} : null, sample:L.geom === "raster" ? [] : rowsOf(L).slice(0, 3)};
  },
  effectsFor(uid){ const L = byUid(uid); return L ? Object.entries(FXR).filter(([, t]) => canRun(t, L)).map(([k, t]) => ({key:k, group:t.group, tier:t.tier, label:t.label})) : []; },
  async addSite(id){ const L = await addSite(id); return L ? L.uid : null; },
  async apply(key, uid, params = {}, opt = {}){
    const L = byUid(uid), t = FXR[key]; if(!L || !t) throw new Error("找不到圖層或分析工具");
    if(!canRun(t, L)) throw new Error(`「${t.label}」不適用於這個圖層`);
    if(t.engine === "turf"){ const p = Object.fromEntries(genParams(key, L).map(pr => [pr.k, params[pr.k] ?? pr.def])); const K = await genCompute(key, L, p, opt.pick ?? null); return {uid:K.uid, name:K.name, summary:K.analysis.result.summary}; }
    if(t.engine === "net"){
      const feats = featsOf(L, "all", 0), mode = params.mode || "walk";
      const res = await computeFx(key, L, feats, {mode, maxMin:params.maxMin ?? FX_DEF[key].maxMin, as:params.as ?? (key === "iso" ? "bands" : "grid"), top:params.top ?? 25, times:params.times, k:params.k, params:{originName:L.name, originLabel:`全部${L.name}（${feats.length} 處）`, scope:"all", i:0}});
      const K = putChild(L, key, res); if(L.parent) K.analysis.inputUid = L.uid; renderCards(); renderLegend(); save(); return {uid:K.uid, name:K.name};
    }
    throw new Error("這個分析需要在介面操作");
  },
  project(){ return projectJSON(); },
  async openProject(p){ await loadProject(p); return this.state(); },
  select(uid, i){ const L = byUid(uid); if(!L) return false; selectItem(L, +i, true); return true; },
  open(uid){ const L = byUid(uid); if(!L) return false; if(L.analysis) openEffect(L); else { L.open = true; setActive(L); } return true; },
  // 第十版之十六：新手引導（studio-help.js）用的介面動作
  ui:Object.freeze({
    showTab:t => showTab(t), unfold:() => { if($("#colCat").classList.contains("folded")) fold("colCat", false); }, fold:() => fold("colCat", true), narrow:() => NARROW.matches, map:() => map,
    themes:() => Object.fromEntries(stations.map(s => [s.id, {title:s.title, desc:s.desc}])), hasTheme:id => { const m = stations.find(x => x.id === id)?.module; return m ? !!window.STUDIO_MODULES?.[m]?.isOn() : layers.some(L => L.theme === id); },
    openTheme:id => openStation(id, true), openKid:n => { const K = layers.filter(L => L.parent && L.visible !== false)[n] || layers.filter(L => L.parent)[n]; if(K) openEffect(K); return !!K; },
    openToolbox:() => { if(!fxMenuFor) $("#toolboxBtn")?.click(); }, closeMenus:() => closeFxMenu()
  })
});

map.on("load", async () => {
  document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
  loadIcons(); renderTools(); renderSide(); scalebar(); villageLabels(); renderCards(); renderLegend(); renderCatalog(); renderTable();
  if(ui0.fold){ fold("colCat", !!ui0.fold.cat); $("#rowsBox").classList.toggle("folded", !!ui0.fold.rows); $("#rowsToggle").setAttribute("aria-expanded", String(!ui0.fold.rows)); }
  else { if(innerWidth < 1000) fold("colCat", true); $("#rowsBox").classList.add("folded"); $("#rowsToggle").setAttribute("aria-expanded", "false"); }   // 資料列預設收起
  if(NARROW.matches) fold("colCat", true);
  legendOn = ui0.lg2 !== false;   // 第十版之十一：改用新鍵，舊版預設關閉的紀錄不沿用
  if(ui0.refVil === false) refVil = false; renderTools(); renderLegend();   // 第十版之十六：修正上一行註解吃掉這段程式
  setBasemap(ui0.basemap || "street");
  await loadStations(); showTab("cat");
  await restore(); if(layers.length) showTab("lay");
  layout();
  document.dispatchEvent(new Event("studio-ready"));   // 第十版之十六：通知新手引導
  if(!location.hash) map.fitBounds(BOUNDS, {padding:24, duration:0});
});
/* 外掛主題（例如文史軌跡）開關時重畫「資料」與「圖層」分頁 */
document.addEventListener("studio-module-change", () => { try{ renderCatalog(); renderCards(); }catch(e){} });
})();
