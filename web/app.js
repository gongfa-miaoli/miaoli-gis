"use strict";
/* ============ 常數 ============ */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const STATUS = ["待確認","已確認","有誤","需補繪","暗渠","排除"];
const SC = {待確認:"#D99A00",已確認:"#2E8B57",有誤:"#C62F3B",需補繪:"#7B4BC4",暗渠:"#4F7C8C",排除:"#9AA1B2"};
const CATS = {"行政治安":"#c0392b","社區福利":"#e67e22","教育":"#8e44ad","醫療":"#e74c3c","文化藝文":"#16a085","交通":"#2c6fbb","停車":"#7f8c8d","便民設施":"#27ae60","宗教":"#b7950b","餐飲":"#d35400","商業服務":"#95a5a6","其他":"#bdc3c7"};
const POI_ON = new Set(["行政治安","社區福利","教育","醫療","文化藝文","交通","便民設施"]);
const LD = [
 {id:"park_sites",label:"公園（遊具、樹蔭分類）",gt:"poly",key:"pid",sw:"linear-gradient(90deg,#1B5E20,#F9A825,#66BB6A,#B0BEC5)",vis:["park_sites-f","park_sites-l"]},
 {id:"park_playgrounds",label:"遊樂設施（OSM）",gt:"point",key:"gid",sw:"#F9A825",vis:["park_playgrounds"],pt:1},
 {id:"park_iso",label:"公園步行等時圈",gt:"poly",key:"iid",sw:"linear-gradient(90deg,#1B5E20,#43A047,#A5D6A7)",vis:["park_iso-f"]},
 {id:"park_service",label:"公園步行服務範圍（最近公園）",gt:"poly",key:"sid",sw:"#2E7D32",vis:["park_service-f","park_service-l"],off:1},
 {id:"park_villages",label:"村里公園步行涵蓋率",gt:"poly",key:"vid",sw:"linear-gradient(90deg,#B2182B,#EF8A62,#FDDBC7,#D1E5F0)",vis:["park_villages-f","park_villages-l"],off:1},
 {id:"drink_shops",label:"手搖飲店（連鎖／獨立）",gt:"point",key:"did",sw:"#E65100",vis:["drink_shops"],pt:1},
 {id:"drink_iso",label:"手搖飲步行等時圈",gt:"poly",key:"iid",sw:"linear-gradient(90deg,#E65100,#FB8C00,#FFCC80)",vis:["drink_iso-f"]},
 {id:"drink_market",label:"手搖飲步行商圈（最近店家）",gt:"poly",key:"mid",sw:"#BF360C",vis:["drink_market-f","drink_market-l"],off:1},
 {id:"drink_villages",label:"村里手搖飲步行涵蓋率",gt:"poly",key:"vid",sw:"linear-gradient(90deg,#B2182B,#EF8A62,#FDDBC7,#D1E5F0)",vis:["drink_villages-f","drink_villages-l"],off:1},
 {id:"bfast_shops",label:"早餐店（連鎖、美而美系、獨立）",gt:"point",key:"fbid",sw:"#1565C0",vis:["bfast_shops"],pt:1},
 {id:"bfast_iso",label:"早餐店步行等時圈",gt:"poly",key:"iid",sw:"linear-gradient(90deg,#0D47A1,#1E88E5,#90CAF9)",vis:["bfast_iso-f"]},
 {id:"bfast_market",label:"早餐店步行商圈（最近店家）",gt:"poly",key:"mid",sw:"#0D47A1",vis:["bfast_market-f","bfast_market-l"],off:1},
 {id:"bfast_corridor",label:"早餐店軸線與垃圾堆頭（街道）",gt:"line",key:"sid",sw:"#6A1B9A",vis:["bfast_corridor"],off:1},
 {id:"bfast_villages",label:"村里早餐外食人口步行涵蓋率",gt:"poly",key:"vid",sw:"linear-gradient(90deg,#B2182B,#EF8A62,#FDDBC7,#D1E5F0)",vis:["bfast_villages-f","bfast_villages-l"],off:1},
 {id:"life_faith",label:"信仰祭祀",gt:"point",key:"lid",sw:"#8D3B2B",vis:["life_faith"],pt:1},
 {id:"life_cook",label:"自煮採買",gt:"point",key:"lid",sw:"#00897B",vis:["life_cook"],pt:1},
 {id:"life_eatout",label:"外食",gt:"point",key:"lid",sw:"#EF6C00",vis:["life_eatout"],pt:1},
 {id:"life_convenience",label:"便利即食",gt:"point",key:"lid",sw:"#7E57C2",vis:["life_convenience"],pt:1,off:1},
 {id:"sanmiao_zone",label:"三苗分區（歸屬機率）",gt:"poly",key:"zid",sw:"linear-gradient(90deg,#2F6DB5 33%,#C98A00 33% 66%,#B23A48 66%)",vis:["sanmiao_zone-f","sanmiao_zone-l","sanmiao_zone-hdr"]},
 {id:"garbage_hotspots",label:"垃圾堆頭（證據分級）",gt:"point",key:"hid",sw:"#C2185B",vis:["garbage_hotspots"],pt:1},
 {id:"garbage_routes",label:"垃圾車行經路線",gt:"line",key:"lid",sw:"#2E8B57",vis:["garbage_routes","garbage_routes-low","garbage_routes-xfer"]},
 {id:"garbage_types",label:"堆頭四參數（主要參數）",gt:"point",key:"gid4",sw:"linear-gradient(90deg,#8E24AA,#F4511E,#6D8B3A,#1E88E5)",vis:["garbage_types"],pt:1,off:1},
 {id:"garbage_hotspotA",label:"公所熱點（逐點核實）",gt:"point",key:"aid",sw:"#B71C1C",vis:["garbage_hotspotA"]},
 {id:"morning_candidates",label:"早晨定點建議位置（模型情境）",gt:"point",key:"cid",sw:"#00897B",vis:["morning_candidates"],off:1},
 {id:"garbage_upstream",label:"堆頭的潛在上游來源範圍",gt:"poly",key:"uid",sw:"#5C6BC0",vis:["garbage_upstream-f","garbage_upstream-l"],off:1},
 {id:"garbage_stops",label:"清運點（表定時間）",gt:"point",key:"sid",sw:"#2E8B57",vis:["garbage_stops"],pt:1},
 {id:"garbage_fixed",label:"早晨定點收運",gt:"point",key:"xid",sw:"#F2A541",vis:["garbage_fixed"],pt:1},
 {id:"garbage_fixed_iso",label:"早晨定點等時圈",gt:"poly",key:"iid",sw:"#F2A541",vis:["garbage_fixed_iso-f","garbage_fixed_iso-l"]},
 {id:"commute_flow",label:"通勤要道（模擬流量前 25%）",gt:"line",key:"cid",sw:"#37474F",vis:["commute_flow"]},
 {id:"minarea_age",label:"最小統計區 65 歲以上比例",gt:"poly",key:"mid",sw:"#B0724A",vis:["minarea_age-f","minarea_age-l"]},
 {id:"garbage_gap",label:"至清運點距離（100 m 網格）",gt:"poly",key:"gid",sw:"#9C8BC7",vis:["garbage_gap-f"]},
 {id:"sanmiao_evidence",label:"冠名店家與地標",gt:"point",key:"eid",sw:"#B23A48",vis:["sanmiao_evidence"],pt:1},
 {id:"sanmiao_anchor",label:"生活錨點：傳統市場、全聯、麥當勞",gt:"point",key:"aid",sw:"#00695C",vis:["sanmiao_anchor","sanmiao_anchor-halo"],pt:1},
 {id:"pois",label:"公共設施與興趣點",gt:"point",key:"osm_id",sw:"#2c6fbb",vis:["pois"],pt:1},
 {id:"waterways",label:"河川溝渠",gt:"line",key:"osm_id",sw:"#1F6FB2",vis:["waterways"]},
 {id:"waterway_gaps",label:"水路疑似斷點",gt:"line",key:"gap_id",sw:"#E0457B",vis:["waterway_gaps"]},
 {id:"guishan_system",label:"龜山大陂圳系統（三汴圳）",gt:"line",key:"gid",sw:"#1F6FB2",vis:["guishan_system-case","guishan_system","guishan_system-link"]},
 {id:"canal_network",label:"水圳整合網（市界內）",gt:"line",key:"nid",sw:"#F28C28",vis:["canal_network-emap","canal_network-guess"]},
 {id:"canal_routes",label:"渠道推估路線",gt:"line",key:"rid",sw:"#0B6E99",vis:["canal_routes-case","canal_routes","canal_routes-guess"],off:1},
 {id:"ia_endpoints",label:"水利署渠道",gt:"point",key:"pid",sw:"#1F8A5B",vis:["ia_endpoints"]},
 {id:"drawn",label:"補繪線段",gt:"line",key:"key",sw:"#1F6FB2",vis:["drawn-line"],virtual:1},
 {id:"water",label:"水域",gt:"poly",key:"osm_id",sw:"#B9D3E6",vis:["water"]},
 {id:"parks_audit",label:"公園（詳查分類）",gt:"poly",key:"osm_id",sw:"#5DA764",vis:["parks_audit-f","parks_audit-l"]},
 {id:"open_space_other",label:"其他開放空間（非公園）",gt:"poly",key:"osm_id",sw:"#B0B6C3",vis:["open_space_other-f","open_space_other-l"],off:1},
 {id:"parks",label:"公園綠地（OSM 原始）",gt:"poly",key:"osm_id",sw:"#C3DBBD",vis:["parks"],off:1},
 {id:"sports",label:"運動設施",gt:"poly",key:"osm_id",sw:"#D8E4D2",vis:["sports"]},
 {id:"roads",label:"道路",gt:"line",key:"osm_id",sw:"#ffffff",vis:["roads-case","roads"]},
 {id:"rail",label:"鐵路",gt:"line",key:"osm_id",sw:"#8A90A0",vis:["rail"]},
 {id:"buildings",label:"建物",gt:"poly",key:"osm_id",sw:"#D9DCE3",vis:["buildings"]},
 {id:"landuse",label:"土地利用",gt:"poly",key:"osm_id",sw:"#E2E8DA",vis:["landuse"]},
 {id:"villages",label:"村里界",gt:"poly",key:"VILLCODE",sw:"#5B73BF",vis:["villages","villages-line"],off:1},
 {id:"emap_waterlines",label:"電子地圖水系（擷取）",gt:"line",key:"eid",sw:"#2AA7C9",vis:["emap_waterlines"],notable:1,off:1},
 {id:"irr1979_red",label:"1979 灌溉圖紅線（擷取）",gt:"line",key:"fid",sw:"#E0706A",vis:["irr1979_red"],notable:1,off:1},
 {id:"contours",label:"等高線（2 m）",gt:"line",key:"elev",sw:"#A0714A",vis:["contours","contours-major"],notable:1,off:1},
 {id:"boundary",label:"市界",gt:"line",key:"osm_id",sw:"#1E2F5B",vis:["boundary"],notable:1}
];
const LDI = Object.fromEntries(LD.map(d => [d.id, d]));
const ZH = {key:"ID",name:"名稱",tier:"公共／民間",cat:"分類",sub:"子類",class:"類型",status:"狀態",note:"備註",length_m:"長度(m)",area_m2:"面積(m²)",
 VILLNAME:"村里",VILLCODE:"代碼",stat_ym:"統計年月",households:"戶數",pop:"人口",pop_m:"男",pop_f:"女",age_0_14:"0–14歲",age_15_64:"15–64歲",age_65p:"65歲以上",
 area_km2:"面積(km²)",density:"密度(人/km²)",elderly_pct:"65歲以上%",child_pct:"0–14歲%",wclass:"水路類型",end:"端點",dist_m:"間距(m)",kind:"判斷",target:"相鄰水路",
 osm_id:"OSM ID",surface:"鋪面",lanes:"車道",oneway:"單向",sidewalk:"人行道",maxspeed:"速限",bicycle:"自行車",foot:"步行",bridge:"橋",tunnel:"隧道",layer:"層",ref:"路線編號",
 highway:"道路類別",railway:"鐵路類別",waterway:"水路標籤",water:"水體類型",natural:"自然地物",landuse:"土地利用",building:"建物類型","building:levels":"樓層",
 amenity:"amenity",shop:"shop",tourism:"tourism",leisure:"leisure","addr:housenumber":"門牌","addr:street":"街道",operator:"經營者",capacity:"容量",fee:"收費",
 named:"有名稱",kind:"渠道類別",conf:"信心",flag:"疑點",ltype:"類型",dim:"向度",deity:"主祀神祇",addr:"地址",src:"資料來源",geo:"定位方式",osm_match:"對應OSM",mrfei:"食物環境(mRFEI)",brand:"品牌",category:"判讀分類",is_park:"是否為公園",green_type:"綠地型",official:"官方清單",green_pct:"綠覆(%)",tree_pct:"樹冠(%)",pitch_pct:"球場占比(%)",osm_class:"OSM類別",role:"角色",parent:"上游",on_user:"經使用者確認比例",basis:"依據",rid:"公告序號",src:"來源",ia_name:"公告渠道名稱",osm_name:"OSM名稱",wclass:"OSM類別",detour:"繞行比",on_water:"沿既有水系比例",on_emap:"沿電子地圖水系比例",on_osm:"沿OSM水路比例",on_red:"貼合1979紅線比例",on_road:"沿道路比例",on_bld:"穿越建物比例",max_up_m:"最大逆坡(m)",z_start:"起點高程(m)",z_end:"迄點高程(m)",part:"範圍",method:"推估方法",end:"端點",code:"公告序號",d_osm_m:"距OSM水路(m)",osm:"OSM比對",editor:"編輯者",drawn_at:"補繪時間",source:"來源",term:"三苗名稱",etype:"證據類型",used:"納入分析",industry:"行業／類別",est_year:"設立年",level:"分級",zk:"分級代碼",qc:"定位自檢",htype:"堆頭類型",tier:"證據等級",n_reports:"通報次數",first:"首次",last:"最近",wtype:"廢棄物類型",timewords:"描述中的時間線索",d_stop_m:"至最近清運點(m，路網)",near_stop:"最近清運點",near_route:"最近路線",stop_time:"該點清運時間",d_route_m:"距行經路線(m)",routes_50m:"50 m 內路線數",d_fixed_m:"距早晨定點(m)",d_market_m:"距市場(m)",units_100m:"100 m 內門牌數",how:"定位方式",stop:"清運點",time:"表定時間",garbage_days:"收運日",rno:"路線",t0:"起",t1:"迄",bldg:"門牌建物數",d_med:"至清運點中位距離(m)",far_pct:"超過150 m 比例(%)",t_walk_fx:"步行至早晨定點(分)",flow40:"40 m 內通勤流量",d_art:"距主要道路(m)",old_ma:"所在統計區65歲以上(%)",old300:"300 m 內65歲以上(%)",repeat:"反覆／單次",aid:"熱點代碼",basis:"定位依據",photo:"照片中的堆置時間",cues:"街景線索",service:"垃圾車經過",reading:"判讀",plan:"配置方案",gain_w:"新增服務量（加權戶）",nearest_hot_m:"最近 A／反覆堆頭(m)",cid:"建議點代碼",tier2:"證據分級",t_first_pass:"垃圾車最早經過",t_last_pass:"垃圾車最晚經過",n_pass:"50 m 內收運經過次數",up_n:"潛在上游來源戶（抽樣）",up_dist_med:"上游來源距離中位數(m)",up_other_vil_pct:"上游來源跨里比例(%)",up_other_zone_pct:"上游來源跨三苗分區比例(%)",up_early_pct:"上游來源住家18:00前收運比例(%)",kind:"路段性質",pass_min:"經過時刻(分)",old_pct:"65歲以上(%)",old_n:"65歲以上人數",events:"棄置事件",flow:"通勤流量",mid:"統計區代碼",t_scooter_fx:"機車至早晨定點(分)",fx_scooter:"最近早晨定點",fx_walk:"最近早晨定點（步行）",units_150m:"150 m 內門牌單位",apt_pct_150m:"150 m 內集合住宅比例(%)",village:"所在里",work_pct:"里15–64歲(%)",minutes:"分鐘",mode:"方式",zone:"區",seg:"路段",xid:"ID",stype:"店型",chain:"連鎖",site:"區位",tax_name:"對應稅籍名稱",verify:"來源核對",d_main_m:"距主要道路(m)",d_school_m:"距學校(m)",emp_res:"居住就業者推估",biz:"營業登記數",drink_chain:"連鎖飲料店",drink_all:"飲料店（含獨立）",job_lq:"工作地集中度",drink_lq:"連鎖飲料集中度",day_type:"日間活動類型",eaters:"早餐外食人口推估",bfast:"早餐店數",bf_lq:"早餐店集中度",bf_type:"早餐外食供需",biz_per100:"每百人營業登記",drink_per10k:"每萬就業者連鎖飲料店",bfast_all:"早餐店",bfast_chain:"連鎖早餐（含美而美系）",bfast_mei:"美而美系",eaters_per_shop:"每家早餐店對應外食人口",shopset:"店家範圍",ptype:"公園類型",play:"遊具",n_play:"遊具數",shade:"樹蔭（樹冠≥30%）",sv_pop:"服務範圍居民",sv_kid:"服務範圍 0–14 歲",sv_old:"服務範圍 65 歲以上",m2_per_res:"服務範圍每人公園面積(m²)",w10_pop:"10 分鐘步行範圍居民",w10_kid:"10 分鐘步行範圍 0–14 歲",w10_old:"10 分鐘步行範圍 65 歲以上",pset:"公園範圍",parks:"公園數",cov10_kid:"0–14 歲 10 分鐘內(%)",cov10_old:"65 歲以上 10 分鐘內(%)",best10:"遊具＋樹蔭公園 10 分鐘內(%)",best10_kid:"0–14 歲到遊具＋樹蔭公園 10 分鐘內(%)",gtype:"第一版依序歸類",top:"最高的參數",s1:"S1 社區道路型",s2:"S2 幹道前路口",s3:"S3 鄉間低覆蓋",s4:"S4 窳陋空間",n_high:"≥0.8 的參數數",precise:"精確定位",dp150:"150 m 內門牌數",road300_km:"300 m 內道路長(km)",d_jx:"距次級道路接幹道路口(m)",d_water:"距河川(m)",d_bridge:"距橋梁高架(m)",d_stop:"距清運點(m)",corridor:"街道類型",km:"長度(km)",bf:"早餐店（40 m 內）",bf_km:"每公里早餐店",hs:"垃圾堆頭（80 m 內）",hs_km:"每公里堆頭",biz_km:"每公里營業登記",band:"步行時間",market_pop:"商圈居民",market_w:"商圈早餐外食人口",pop_10min:"10 分鐘步行範圍居民",pop_5min:"5 分鐘步行範圍居民",shop_id:"店家 ID",res:"居民",cov_5:"5 分鐘內比例(%)",cov_10:"10 分鐘內比例(%)",cov_3:"3 分鐘內比例(%)",cov_chain_10:"10 分鐘內有連鎖店比例(%)",cov_chain_5:"5 分鐘內有連鎖店比例(%)",t_median:"步行到最近店家中位數(分)",shops:"店家數",shops_chain:"連鎖店數",did:"ID",fbid:"ID",vid:"ID",atype:"錨點類型",sm_zone:"所在三苗分區",sector:"業別",era:"設立年代",org:"組織型態",near_named:"最近的冠名店家",near_named_m:"至最近冠名店家(m)",named_300m:"300 m 內冠名店家數",lon:"經度",lat:"緯度"};
const NUM = new Set(["n_play","sv_pop","sv_kid","sv_old","m2_per_res","w10_pop","w10_kid","w10_old","parks","cov10_kid","cov10_old","best10","best10_kid","s1","s2","s3","s4","n_high","dp150","road300_km","d_jx","d_water","d_bridge","d_stop","km","bf_km","hs","hs_km","biz_km","market_pop","market_w","pop_10min","pop_5min","res","cov_5","cov_10","cov_3","cov_chain_10","cov_chain_5","t_median","shops","shops_chain","minutes","emp_res","biz","drink_chain","drink_all","job_lq","drink_lq","eaters","bfast","bf_lq","biz_per100","drink_per10k","bfast_all","bfast_chain","bfast_mei","eaters_per_shop","d_main_m","d_school_m","near_named_m","named_300m","gain_w","nearest_hot_m","n_pass","up_n","up_dist_med","up_other_vil_pct","up_other_zone_pct","up_early_pct","pass_min","flow40","d_art","old_ma","old300","old_pct","old_n","events","flow","t_walk_fx","t_scooter_fx","units_150m","apt_pct_150m","work_pct","minutes","n_reports","d_stop_m","d_route_m","routes_50m","d_fixed_m","d_market_m","units_100m","rno","seq","bldg","d_med","far_pct","pop","households","pop_m","pop_f","age_0_14","age_15_64","age_65p","area_km2","density","elderly_pct","child_pct","length_m","area_m2","dist_m","named","d_osm_m","on_osm","on_red","on_road","on_bld","max_up_m","z_start","z_end","detour","on_water","on_emap","green_pct","tree_pct","pitch_pct"]);
const PRESET = {
 pois:["name","tier","cat","sub","status","note","operator","key"], waterways:["name","class","length_m","status","note","key"],
 waterway_gaps:["key","wclass","end","dist_m","target","status","note"], ia_endpoints:["name","kind","end","d_osm_m","osm","code","status","note"], life_faith:["name","ltype","deity","addr","src","geo","osm_match","status","note","key"], life_cook:["name","ltype","brand","mrfei","addr","src","geo","status","note","key"], life_eatout:["name","ltype","brand","mrfei","src","status","note","key"], life_convenience:["name","ltype","brand","mrfei","src","status","note","key"], open_space_other:["name","category","area_m2","green_pct","note","status","key"], parks_audit:["name","category","is_park","green_type","official","area_m2","green_pct","tree_pct","pitch_pct","osm_class","note","status","key"], guishan_system:["name","role","parent","length_m","conf","on_user","z_start","z_end","basis","status","note","code","key"], canal_network:["name","src","basis","ia_name","osm_name","wclass","length_m","status","note","rid","key"], canal_routes:["name","kind","conf","length_m","detour","on_water","on_emap","on_red","on_road","max_up_m","z_start","z_end","part","flag","basis","status","note","key"], drawn:["name","class","length_m","status","note","editor","key"],
 garbage_hotspots:["name","tier2","htype","n_reports","t_first_pass","t_last_pass","n_pass","up_n","up_dist_med","up_other_vil_pct","up_other_zone_pct","up_early_pct","first","last","wtype","timewords","d_stop_m","near_route","stop_time","d_route_m","repeat","flow40","d_art","old_ma","old300","t_walk_fx","t_scooter_fx","fx_scooter","apt_pct_150m","units_150m","village","work_pct","elderly_pct","how","src","status","note","key"], garbage_fixed_iso:["label","area_km2","status","note","key"], commute_flow:["flow","status","note","key"], minarea_age:["key","pop","old_n","old_pct","apt_pct","events","flow","status","note"], garbage_stops:["route","seq","stop","time","garbage_days","how","conf","qc","src","status","note","key"], garbage_routes:["route","t0","t1","kind","length_m","detour","conf","src","status","note","key"], garbage_upstream:["name","tier2","up_n","status","note","key"], garbage_hotspotA:["aid","name","status","basis","photo","cues","service","reading","note","key"], morning_candidates:["cid","plan","road","gain_w","nearest_hot_m","status","note","key"], garbage_fixed:["zone","name","time","how","src","status","note","key"], garbage_gap:["bldg","d_med","far_pct","status","note","key"],
 sanmiao_evidence:["term","name","etype","used","industry","addr","est_year","geo","qc","src","note","status","key"], sanmiao_zone:["term","level","area_km2","pop","note","status","key"],
 garbage_types:["name","top","s1","s2","s3","s4","n_high","gtype","tier2","precise","dp150","road300_km","d_art","d_jx","d_water","d_bridge","d_route","d_stop","flow40","timewords","wtype","how","note","status","key"],
 park_sites:["name","ptype","category","play","n_play","shade","tree_pct","green_pct","area_m2","sv_pop","sv_kid","sv_old","m2_per_res","w10_pop","w10_kid","w10_old","official","note","status","key"],
 park_playgrounds:["note","status","key"], park_iso:["pset","band","area_km2","note","status","key"],
 park_service:["name","ptype","area_m2","sv_pop","sv_kid","sv_old","m2_per_res","note","status","key"],
 park_villages:["VILLNAME","pop","age_0_14","age_65p","parks","cov5","cov10","cov10_kid","cov10_old","best10","best10_kid","t_median","note","status","key"],
 drink_shops:["name","brand","stype","chain","site","village","est_year","tax_name","market_pop","pop_10min","verify","addr","d_main_m","d_school_m","note","status","key"],
 bfast_shops:["name","brand","stype","chain","site","village","est_year","tax_name","market_pop","market_w","pop_5min","verify","d_main_m","d_school_m","note","status","key"],
 drink_iso:["shopset","band","area_km2","note","status","key"], bfast_iso:["shopset","band","area_km2","note","status","key"],
 drink_market:["name","brand","stype","market_pop","shop_id","note","status","key"], bfast_market:["name","brand","stype","market_pop","market_w","shop_id","note","status","key"],
 drink_villages:["VILLNAME","res","shops","shops_chain","cov_5","cov_10","cov_chain_10","t_median","note","status","key"],
 bfast_corridor:["name","corridor","km","bf","bf_km","hs","hs_km","biz","biz_km","flow","note","status","key"],
 bfast_villages:["VILLNAME","eaters","shops","shops_chain","cov_3","cov_5","cov_chain_5","t_median","note","status","key"],
 sanmiao_anchor:["name","atype","sub","addr","sm_zone","near_named","near_named_m","named_300m","src","note","status","key"],
 water:["name","water","area_m2","status","note","key"], parks:["name","class","area_m2","status","note","key"], sports:["name","class","area_m2","status","note","key"],
 roads:["name","highway","length_m","surface","lanes","sidewalk","status","note","key"], buildings:["name","building","building:levels","area_m2","status","note","key"],
 landuse:["landuse","natural","area_m2","status","note","key"], rail:["name","railway","length_m","status","note","key"],
 villages:["VILLNAME","pop","households","density","elderly_pct","child_pct","status","note"]};
const WID = {name:200,note:240,status:112,cat:104,tier:96,sub:130,operator:150,key:110,VILLNAME:100,target:130};
const HIDE = new Set(["lon","lat","bbox","_ed","_s","osm_way_id"]);
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LS_E = "miaoli-gis-edits-v2", LS_D = "miaoli-gis-drawn-v2", LS_W = "miaoli-gis-editor";
const ls = { get(k,d){ try{ return JSON.parse(localStorage.getItem(k)) ?? d; }catch(e){ return d; } }, set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} } };

/* ============ 狀態 ============ */
const state = { mode:"browse", sel:null, cur:null };
let meta = {}, tbls = {}, idx = {}, pub = [], local = ls.get(LS_E,[]), undoStack = [], batchId = 0;
let table = null, drawGeo = ls.get(LS_D,{}), draw = null, vmarkers = [], choroOn = "";
const poiOn = new Set(POI_ON);

/* ============ 地圖樣式 ============ */
const protocol = new pmtiles.Protocol(); maplibregl.addProtocol("pmtiles", protocol.tile);
const ATTR = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL)；村里界：內政部國土測繪中心；人口：內政部戶政司；等高線：內政部 20 m DTM；渠道起迄：農業部農田水利署苗栗管理處公告；水系擷取：國土測繪中心通用電子地圖、中研院1979土地灌溉利用圖；三苗分區：財政部全國營業（稅籍）登記資料；垃圾清運：苗栗市公所清潔隊（樂圾通）、環境部全國垃圾車清運路線查詢網、市公所環保通報';
const SRC = {}; LD.filter(d => !d.virtual).forEach(d => SRC[d.id] = {type:"vector", url:`pmtiles://${new URL("tiles/", location.href).href}${d.id}.pmtiles`, attribution:ATTR});
SRC.drawn = {type:"geojson", data:{type:"FeatureCollection",features:[]}};
const wz = (a,b) => ["interpolate",["linear"],["zoom"],11,a,17,b];
const catColor = ["match",["get","cat"]]; Object.entries(CATS).forEach(([k,v]) => catColor.push(k,v)); catColor.push("#999");
const NONE = ["==",["to-string",["get","__none"]],"\u0001"];
const L = [];
const add = x => L.push(x);
add({id:"bg",type:"background",paint:{"background-color":"#EBEEF2"}});
add({id:"landuse",type:"fill",source:"landuse","source-layer":"landuse",paint:{"fill-color":["match",["get","landuse"],["farmland","orchard","meadow","grass"],"#E1E8D8",["residential"],"#E7EAEE",["industrial","commercial","retail"],"#E4E2EB","#E9ECEF"]}});
add({id:"villages",type:"fill",source:"villages","source-layer":"villages",layout:{visibility:"none"},paint:{"fill-color":"#ccc","fill-opacity":0}});
add({id:"water",type:"fill",source:"water","source-layer":"water",paint:{"fill-color":"#B9D3E6"}});
add({id:"parks",type:"fill",source:"parks","source-layer":"parks",paint:{"fill-color":["match",["get","class"],"兒童遊樂場","#E6DDB0","寵物公園","#D9CCE6","#C3DBBD"],"fill-outline-color":"#8FB587"}});
add({id:"parks_audit-f",type:"fill",source:"parks_audit","source-layer":"parks_audit",paint:{
  "fill-color":["case",["==",["get","green_type"],"綠地型"],"#2E7D32",["==",["get","is_park"],"是"],"#8BC34A",["==",["get","is_park"],"待查"],"#F2C14E","#B0B6C3"],
  "fill-opacity":["case",["==",["get","is_park"],"否"],0.25,0.6]}});
add({id:"parks_audit-l",type:"line",source:"parks_audit","source-layer":"parks_audit",paint:{
  "line-color":["case",["==",["get","green_type"],"綠地型"],"#1B5E20",["==",["get","is_park"],"是"],"#558B2F",["==",["get","is_park"],"待查"],"#B7860B","#8A90A0"],
  "line-width":["case",["==",["get","is_park"],"否"],1,1.6],"line-dasharray":["literal",[1,0]]}});
add({id:"open_space_other-f",type:"fill",source:"open_space_other","source-layer":"open_space_other",paint:{"fill-color":"#B0B6C3","fill-opacity":0.35}});
add({id:"open_space_other-l",type:"line",source:"open_space_other","source-layer":"open_space_other",paint:{"line-color":"#6B7280","line-width":1.2,"line-dasharray":[2,1.5]}});
add({id:"sports",type:"fill",source:"sports","source-layer":"sports",minzoom:12,paint:{"fill-color":"#D8E4D2","fill-outline-color":"#A9C39F"}});
const GB_TYPE = ["match",["get","htype"],"沿線型","#C2185B","服務缺口型","#6A1B9A","集中產生型（市場）","#EF6C00","外來傾倒型","#5D4037","#9E9E9E"];
const GB_ROUTE = ["match",["get","rno"],1,"#1B9E77",2,"#D95F02",3,"#7570B3",4,"#E7298A",5,"#66A61E",6,"#E6AB02",7,"#A6761D",8,"#1F78B4",9,"#B2DF8A",10,"#FB9A99",11,"#6A3D9A",12,"#B15928",13,"#17BECF",14,"#555555","#2E8B57"];
const FD_DK = {連鎖手搖:"#E65100",獨立手搖:"#FFB74D"};
const FD_BK = {連鎖早餐:"#1565C0",美而美系:"#C62828",速食早餐:"#7B1FA2",中式早點:"#2E7D32",獨立早餐:"#90A4AE"};
const FD_ISO = {drink:{5:"#E65100",10:"#FB8C00",15:"#FFCC80"}, bfast:{3:"#0D47A1",5:"#1E88E5",10:"#90CAF9"}};
const FD_COV = [[0,"#B2182B"],[25,"#EF8A62"],[50,"#FDDBC7"],[75,"#D1E5F0"]];
const GT4 = {"S1 社區道路型":"#8E24AA","S2 幹道前路口":"#F4511E","S3 鄉間低覆蓋":"#6D8B3A","S4 窳陋空間":"#1E88E5"};
const PK_T = {"遊具＋樹蔭":"#1B5E20","只有遊具":"#F9A825","只有樹蔭":"#66BB6A","一般公園與廣場":"#B0BEC5"};
const PK_ISO = {5:"#1B5E20",10:"#43A047",15:"#A5D6A7"};
const FD_COR = {早餐軸線:"#6A1B9A",有早餐店:"#BA68C8",無早餐店:"#D7CCE0"};
const mexp = (f, M, d) => ["match",["get",f],...Object.entries(M).flat(),d];
const covexp = f => ["step",["to-number",["get",f],-1],"#E0E0E0",0,FD_COV[0][1],25,FD_COV[1][1],50,FD_COV[2][1],75,FD_COV[3][1]];
for(const [t, cov] of [["drink","cov_10"],["bfast","cov_5"]]){
  add({id:`${t}_villages-f`,type:"fill",source:`${t}_villages`,"source-layer":`${t}_villages`,layout:{visibility:"none"},paint:{"fill-color":covexp(cov),"fill-opacity":.55}});
  add({id:`${t}_villages-l`,type:"line",source:`${t}_villages`,"source-layer":`${t}_villages`,layout:{visibility:"none"},paint:{"line-color":"#5D4037","line-width":.8,"line-opacity":.6}});
  add({id:`${t}_iso-f`,type:"fill",source:`${t}_iso`,"source-layer":`${t}_iso`,filter:["==",["get","shopset"],"全部店家"],layout:{visibility:"none"},paint:{
    "fill-color":["match",["to-string",["get","minutes"]],...Object.entries(FD_ISO[t]).flat(),"#ccc"],"fill-opacity":["match",["to-string",["get","minutes"]],Object.keys(FD_ISO[t])[0],.42,Object.keys(FD_ISO[t])[1],.3,.2]}});
  const st = t === "drink" ? [1000,2500,5000] : [300,700,1500], c = t === "drink" ? ["#FBE9E7","#FFAB91","#FF7043","#BF360C"] : ["#E3F2FD","#90CAF9","#42A5F5","#0D47A1"];
  add({id:`${t}_market-f`,type:"fill",source:`${t}_market`,"source-layer":`${t}_market`,layout:{visibility:"none"},paint:{"fill-color":["step",["to-number",["get",t === "drink" ? "market_pop" : "market_w"]],c[0],st[0],c[1],st[1],c[2],st[2],c[3]],"fill-opacity":.4}});
  add({id:`${t}_market-l`,type:"line",source:`${t}_market`,"source-layer":`${t}_market`,layout:{visibility:"none"},paint:{"line-color":"#ffffff","line-width":1.2}});
}
add({id:"minarea_age-f",type:"fill",source:"minarea_age","source-layer":"minarea_age",filter:[">",["get","pop"],0],layout:{visibility:"none"},paint:{
  "fill-color":["step",["to-number",["get","old_pct"]],"#FBF3EC",15,"#F2D7C1",20,"#E3B38F",25,"#C98557",30,"#9C5A2E"],"fill-opacity":.55}});
add({id:"minarea_age-l",type:"line",source:"minarea_age","source-layer":"minarea_age",minzoom:13,layout:{visibility:"none"},paint:{"line-color":"#9C5A2E","line-width":.5,"line-opacity":.5}});
add({id:"garbage_fixed_iso-f",type:"fill",source:"garbage_fixed_iso","source-layer":"garbage_fixed_iso",filter:["==",["get","mode"],"步行"],layout:{visibility:"none"},paint:{
  "fill-color":"#F2A541","fill-opacity":["match",["get","minutes"],5,0.32,0.14]}});
add({id:"garbage_fixed_iso-l",type:"line",source:"garbage_fixed_iso","source-layer":"garbage_fixed_iso",layout:{visibility:"none"},paint:{
  "line-color":["match",["get","mode"],"步行","#C77800","#8D5A00"],"line-width":["match",["get","mode"],"步行",1.2,1.6],
  "line-dasharray":["match",["get","minutes"],3,["literal",[3,2]],5,["literal",[1,0]],10,["literal",[1,0]],["literal",[1,0]]]}});
add({id:"garbage_gap-f",type:"fill",source:"garbage_gap","source-layer":"garbage_gap",layout:{visibility:"none"},paint:{
  "fill-color":["step",["get","d_med"],"#EEEAF5",60,"#D3CBE6",120,"#A795CC",200,"#7A62B0",300,"#4B3683"],"fill-opacity":.5}});
const SM_COL = ["match",["get","term"],"北苗","#2F6DB5","中苗","#C98A00","南苗","#B23A48","#7A7F8C"];
add({id:"sanmiao_zone-f",type:"fill",source:"sanmiao_zone","source-layer":"sanmiao_zone",filter:["!=",["get","zk"],"hdr80"],layout:{visibility:"none"},paint:{
  "fill-color":SM_COL,"fill-opacity":["match",["get","zk"],"core",0.36,"lean",0.17,"mix",0.24,0.2]}});
add({id:"sanmiao_zone-l",type:"line",source:"sanmiao_zone","source-layer":"sanmiao_zone",filter:["in",["get","zk"],["literal",["core","mix"]]],layout:{visibility:"none"},paint:{"line-color":SM_COL,"line-width":1,"line-opacity":.7}});
add({id:"rail",type:"line",source:"rail","source-layer":"rail",paint:{"line-color":"#8A90A0","line-width":1.4,"line-dasharray":[3,2]}});
add({id:"roads-case",type:"line",source:"roads","source-layer":"roads",paint:{"line-color":"#C9CED8","line-width":wz(1,7.5)}});
add({id:"roads",type:"line",source:"roads","source-layer":"roads",paint:{"line-color":["match",["get","highway"],["motorway","trunk","primary"],"#F4C38E",["secondary","tertiary"],"#FBE1B0","#ffffff"],"line-width":wz(.6,5.2)}});
add({id:"buildings",type:"fill",source:"buildings","source-layer":"buildings",minzoom:14,paint:{"fill-color":"#D9DCE3","fill-outline-color":"#BFC4D0"}});
add({id:"contours",type:"line",source:"contours","source-layer":"contours",filter:["==",["get","major"],0],paint:{"line-color":"#A0714A","line-width":["interpolate",["linear"],["zoom"],12,.4,17,1],"line-opacity":.55}});
add({id:"contours-major",type:"line",source:"contours","source-layer":"contours",filter:["==",["get","major"],1],paint:{"line-color":"#8A5A33","line-width":["interpolate",["linear"],["zoom"],12,.9,17,1.8],"line-opacity":.8}});
add({id:"waterways",type:"line",source:"waterways","source-layer":"waterways",layout:{"line-cap":"round"},paint:{
  "line-color":["match",["get","class"],"河川","#3E86BC","溪流","#4C95CB","圳路","#2D7FA8","#6AAAD6"],
  "line-width":["interpolate",["linear"],["zoom"],11,["match",["get","class"],"河川",2.4,"溪流",1.5,"圳路",1.4,1],17,["match",["get","class"],"河川",9,"溪流",5,"圳路",4.5,3]]}});
add({id:"waterway_gaps",type:"line",source:"waterway_gaps","source-layer":"waterway_gaps",paint:{"line-color":"#E0457B","line-width":2.5,"line-dasharray":[1.4,1.4]}});
add({id:"villages-line",type:"line",source:"villages","source-layer":"villages",layout:{visibility:"none"},paint:{"line-color":"#3A4C8F","line-width":["interpolate",["linear"],["zoom"],11,1,16,2.2],"line-dasharray":[4,2],"line-opacity":.9}});
add({id:"boundary",type:"line",source:"boundary","source-layer":"boundary",paint:{"line-color":"#1E2F5B","line-width":1.6,"line-dasharray":[5,3]}});
add({id:"pois",type:"circle",source:"pois","source-layer":"pois",minzoom:14,paint:{"circle-radius":["interpolate",["linear"],["zoom"],14,3.5,17,6.5],"circle-color":catColor,"circle-stroke-color":"#fff","circle-stroke-width":1.2}});
add({id:"emap_waterlines",type:"line",source:"emap_waterlines","source-layer":"emap_waterlines",paint:{"line-color":"#2AA7C9","line-width":["interpolate",["linear"],["zoom"],11,.8,17,2.4],"line-opacity":.9}});
add({id:"irr1979_red",type:"line",source:"irr1979_red","source-layer":"irr1979_red",layout:{visibility:"none"},paint:{"line-color":"#E0706A","line-width":2,"line-opacity":.8,"line-dasharray":[1,1.5]}});
add({id:"guishan_system-case",type:"line",source:"guishan_system","source-layer":"guishan_system",filter:["!=",["get","role"],"推測連結"],layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#ffffff","line-width":["interpolate",["linear"],["zoom"],11,4,17,12]}});
add({id:"guishan_system",type:"line",source:"guishan_system","source-layer":"guishan_system",filter:["!=",["get","role"],"推測連結"],layout:{"line-cap":"round","line-join":"round"},paint:{
  "line-color":["match",["get","sid"],"xishe","#3949AB","tianliao_up","#C2185B","xishan","#1565C0","xishan_b","#1565C0","sheliao","#00897B","sheliao_b","#00897B","xishan_up9","#00897B","tianliao","#C2185B","tianliao_d","#C2185B","tianliao_e","#C2185B","tianliao_s","#C2185B","tianliao_main","#AD1457","dongzha","#D81B60","niujiao","#D81B60","liuwu","#D81B60","tunxia","#D81B60","weixiang","#6D4C41","toufen","#6D4C41","sishijia","#6D4C41","#1E2F5B"],
  "line-width":["interpolate",["linear"],["zoom"],11,["match",["get","role"],"幹線",3,"導水路",3,"三汴分線",2.6,1.6],17,["match",["get","role"],"幹線",8,"導水路",8,"三汴分線",7,4.5]]}});
add({id:"guishan_system-link",type:"line",source:"guishan_system","source-layer":"guishan_system",filter:["==",["get","role"],"推測連結"],layout:{"line-cap":"round"},paint:{"line-color":"#7B1FA2","line-width":["interpolate",["linear"],["zoom"],11,2,17,5],"line-dasharray":[1,1.2]}});
add({id:"canal_network-emap",type:"line",source:"canal_network","source-layer":"canal_network",filter:["==",["get","src"],"電子地圖"],layout:{"line-cap":"round"},paint:{"line-color":"#00B4E6","line-width":["interpolate",["linear"],["zoom"],11,1.6,17,5]}});
add({id:"canal_network-guess",type:"line",source:"canal_network","source-layer":"canal_network",filter:["==",["get","src"],"推估"],layout:{"line-cap":"round"},paint:{"line-color":"#F28C28","line-width":["interpolate",["linear"],["zoom"],11,1.6,17,5],"line-dasharray":[1.6,1]}});
add({id:"canal_routes-case",type:"line",source:"canal_routes","source-layer":"canal_routes",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#ffffff","line-width":["interpolate",["linear"],["zoom"],11,3,17,9],"line-opacity":.85}});
add({id:"canal_routes",type:"line",source:"canal_routes","source-layer":"canal_routes",filter:["==",["get","conf"],"高"],layout:{"line-cap":"round","line-join":"round"},paint:{
  "line-color":"#0B6E99","line-width":["interpolate",["linear"],["zoom"],11,1.4,17,4.5]}});
add({id:"canal_routes-guess",type:"line",source:"canal_routes","source-layer":"canal_routes",filter:["!=",["get","conf"],"高"],paint:{
  "line-color":["match",["get","conf"],"中","#7A3FB5","#D2412F"],"line-width":["interpolate",["linear"],["zoom"],11,1.4,17,4.5],"line-dasharray":[2.2,1.2]}});
const LIFE_COL = {
  life_faith:["match",["get","ltype"],"街市大廟（區域信仰中心）","#6D1A11","地方公廟（登記寺廟）","#D35400","土地公廟（角頭／庄）","#C0392B","宮廟（未登記）","#F0A868","未具名小廟或神壇","#E8C4A0","自然崇拜與厲祀（石爺、樹爺、有應公）","#8D6E63","佛教寺院、道場","#8E7CC3","基督宗教教會","#5C6BC0","#9E9E9E"],
  life_cook:["match",["get","ltype"],"傳統市場（公有）","#00695C","傳統市場（民有）","#00695C","傳統市場（攤販集中場）","#00695C","黃昏市場","#26A69A","連鎖超市","#1E88E5","量販店與大型超市","#3949AB","社區型小超市","#64B5F6","#81C784"],
  life_eatout:["match",["get","ltype"],"國際連鎖速食","#D32F2F","本土連鎖速食與早餐","#F57C00","餐廳","#FFB74D","咖啡館","#8D6E63","飲料店","#BA68C8","烘焙點心","#F06292","夜市","#6A1B9A","#BDBDBD"],
  life_convenience:"#7E57C2"};
const LIFE_R = {
  life_faith:["match",["get","ltype"],"街市大廟（區域信仰中心）",8,"地方公廟（登記寺廟）",6,"土地公廟（角頭／庄）",5,3.5],
  life_cook:["match",["get","ltype"],"傳統市場（公有）",8,"傳統市場（民有）",8,"傳統市場（攤販集中場）",8,"黃昏市場",7,"連鎖超市",6.5,"量販店與大型超市",6.5,4.5],
  life_eatout:["match",["get","ltype"],"國際連鎖速食",6,"本土連鎖速食與早餐",5,"夜市",7,3.5],
  life_convenience:4};
["life_faith","life_cook","life_eatout","life_convenience"].forEach(id => add({id, type:"circle", source:id, "source-layer":id, paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],11,["*",LIFE_R[id],.55],16,["*",LIFE_R[id],1.25]],
  "circle-color":LIFE_COL[id], "circle-stroke-color":"#fff", "circle-stroke-width":1.1, "circle-opacity":.95}}));
add({id:"commute_flow",type:"line",source:"commute_flow","source-layer":"commute_flow",layout:{visibility:"none","line-cap":"round"},paint:{"line-color":"#37474F","line-opacity":.55,
  "line-width":["interpolate",["linear"],["to-number",["get","flow"]],20,1.5,80,4,200,8]}});
add({id:"garbage_routes-xfer",type:"line",source:"garbage_routes","source-layer":"garbage_routes",filter:["!=",["get","kind"],"收運"],layout:{visibility:"none"},paint:{"line-color":"#9AA1B2","line-width":1.2,"line-dasharray":[0.6,1.6],"line-opacity":.7}});
add({id:"garbage_routes",type:"line",source:"garbage_routes","source-layer":"garbage_routes",filter:["all",["!=",["get","conf"],"低"],["==",["get","kind"],"收運"]],layout:{visibility:"none","line-cap":"round","line-join":"round"},paint:{"line-color":GB_ROUTE,"line-width":["interpolate",["linear"],["zoom"],11,1.6,16,4.2],"line-opacity":.85}});
add({id:"garbage_routes-low",type:"line",source:"garbage_routes","source-layer":"garbage_routes",filter:["all",["==",["get","conf"],"低"],["==",["get","kind"],"收運"]],layout:{visibility:"none","line-cap":"round"},paint:{"line-color":GB_ROUTE,"line-width":["interpolate",["linear"],["zoom"],11,1.4,16,3.6],"line-opacity":.8,"line-dasharray":[1.4,1.2]}});
add({id:"garbage_stops",type:"circle",source:"garbage_stops","source-layer":"garbage_stops",minzoom:13,layout:{visibility:"none"},paint:{"circle-radius":["interpolate",["linear"],["zoom"],13,2,17,5],"circle-color":"#ffffff","circle-stroke-color":"#2E8B57","circle-stroke-width":1.4}});
add({id:"garbage_fixed",type:"circle",source:"garbage_fixed","source-layer":"garbage_fixed",layout:{visibility:"none"},paint:{"circle-radius":["interpolate",["linear"],["zoom"],11,5,16,10],"circle-color":"#F2A541","circle-stroke-color":"#1E2F5B","circle-stroke-width":2}});
add({id:"garbage_hotspotA",type:"circle",source:"garbage_hotspotA","source-layer":"garbage_hotspotA",layout:{visibility:"none"},paint:{"circle-radius":["interpolate",["linear"],["zoom"],11,6,17,12],"circle-color":["case",["==",["slice",["get","status"],0,3],"已核實"],"#B71C1C","#ffffff"],"circle-stroke-color":"#B71C1C","circle-stroke-width":["case",["==",["slice",["get","status"],0,3],"已核實"],2,2.5],"circle-stroke-opacity":1}});
add({id:"morning_candidates",type:"circle",source:"morning_candidates","source-layer":"morning_candidates",filter:["==",["get","plan"],"保留 7 處＋移設 3 處"],layout:{visibility:"none"},paint:{"circle-radius":["interpolate",["linear"],["zoom"],11,6,16,11],"circle-color":"#ffffff","circle-stroke-color":"#00897B","circle-stroke-width":3}});
add({id:"garbage_upstream-f",type:"fill",source:"garbage_upstream","source-layer":"garbage_upstream",filter:["==",["get","hid"],"__none"],layout:{visibility:"none"},paint:{"fill-color":"#5C6BC0","fill-opacity":.15}});
add({id:"garbage_upstream-l",type:"line",source:"garbage_upstream","source-layer":"garbage_upstream",filter:["==",["get","hid"],"__none"],layout:{visibility:"none"},paint:{"line-color":"#3949AB","line-width":2,"line-dasharray":[2,1.2]}});
add({id:"garbage_hotspots",type:"circle",source:"garbage_hotspots","source-layer":"garbage_hotspots",layout:{visibility:"none","circle-sort-key":["match",["get","tier2"],"A 公所熱點",4,"B 反覆通報（≥2 筆）",3,"C 新聞報導",2,1]},paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],11,["match",["get","tier2"],"B 單次通報",3,"A 公所熱點",6,["+",4.5,["*",1.1,["sqrt",["to-number",["get","n_reports"]]]]]],16,["match",["get","tier2"],"B 單次通報",6,"A 公所熱點",12,["+",9,["*",2.2,["sqrt",["to-number",["get","n_reports"]]]]]]],
  "circle-color":GB_TYPE,"circle-opacity":["match",["get","tier2"],"B 單次通報",0.55,0.95],
  "circle-stroke-color":["match",["get","tier2"],"A 公所熱點","#111111","C 新聞報導","#FFD21F","#ffffff"],
  "circle-stroke-width":["match",["get","tier2"],"A 公所熱點",3,"C 新聞報導",2.6,"B 反覆通報（≥2 筆）",2,0.8]}});
add({id:"sanmiao_zone-hdr",type:"line",source:"sanmiao_zone","source-layer":"sanmiao_zone",filter:["==",["get","zk"],"hdr80"],layout:{visibility:"none","line-join":"round"},paint:{"line-color":SM_COL,"line-width":["interpolate",["linear"],["zoom"],11,1.6,16,3],"line-dasharray":[2.4,1.4]}});
const SM_ERA = {"1979 以前":"#440154","1980–1999":"#3B528B","2000–2009":"#21918C","2010–2019":"#5EC962","2020 以後":"#E3C000"};
const SM_YR = ["to-number",["get","est_year"],0];
const SM_ERA_EXPR = ["case",["<",SM_YR,1980],"#440154",["<",SM_YR,2000],"#3B528B",["<",SM_YR,2010],"#21918C",["<",SM_YR,2020],"#5EC962","#E3C000"];
const SM_ANC = {傳統市場:"#00695C",全聯:"#1565C0",麥當勞:"#C62828"};
add({id:"sanmiao_evidence",type:"circle",source:"sanmiao_evidence","source-layer":"sanmiao_evidence",layout:{visibility:"none"},paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],11,["case",["==",["get","used"],"是"],3.6,2.4],16,["case",["==",["get","used"],"是"],8,5]],
  "circle-color":["case",["!=",["get","used"],"是"],"#ffffff",["match",["get","etype"],"店家自稱","#E8590C","連鎖分店命名","#F2A541","地標與機構","#5C6BC0","地名站牌","#1E2F5B","市場","#00897B","#9E9E9E"]],
  "circle-stroke-color":["case",["!=",["get","used"],"是"],"#8A90A0","#ffffff"],"circle-stroke-width":["case",["!=",["get","used"],"是"],1.4,1.4]}});
add({id:"sanmiao_evidence-yr",type:"circle",source:"sanmiao_evidence","source-layer":"sanmiao_evidence",layout:{visibility:"none"},
  filter:["all",["==",["get","used"],"是"],[">",SM_YR,0]],paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],11,4.5,16,10],"circle-color":SM_ERA_EXPR,
  "circle-stroke-color":SM_COL,"circle-stroke-width":["interpolate",["linear"],["zoom"],11,1.6,16,3]}});
add({id:"sanmiao_anchor-halo",type:"circle",source:"sanmiao_anchor","source-layer":"sanmiao_anchor",layout:{visibility:"none"},paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],11,9,16,16],"circle-color":"#ffffff","circle-opacity":.85,"circle-stroke-color":["match",["get","atype"],...Object.entries(SM_ANC).flat(),"#333"],"circle-stroke-width":2}});
add({id:"park_villages-f",type:"fill",source:"park_villages","source-layer":"park_villages",layout:{visibility:"none"},paint:{"fill-color":["step",["to-number",["get","cov10"],-1],"#E0E0E0",0,"#B2182B",25,"#EF8A62",50,"#FDDBC7",75,"#D1E5F0"],"fill-opacity":.55}});
add({id:"park_villages-l",type:"line",source:"park_villages","source-layer":"park_villages",layout:{visibility:"none"},paint:{"line-color":"#5D4037","line-width":.8,"line-opacity":.6}});
add({id:"park_iso-f",type:"fill",source:"park_iso","source-layer":"park_iso",filter:["==",["get","pset"],"全部公園"],layout:{visibility:"none"},paint:{"fill-color":["match",["to-string",["get","minutes"]],...Object.entries(PK_ISO).flat(),"#ccc"],"fill-opacity":["match",["to-string",["get","minutes"]],"5",.42,"10",.3,.2]}});
add({id:"park_service-f",type:"fill",source:"park_service","source-layer":"park_service",layout:{visibility:"none"},paint:{"fill-color":["step",["to-number",["get","m2_per_res"],0],"#FFF3E0",0.5,"#C5E1A5",2,"#7CB342",10,"#33691E"],"fill-opacity":.45}});
add({id:"park_service-l",type:"line",source:"park_service","source-layer":"park_service",layout:{visibility:"none"},paint:{"line-color":"#ffffff","line-width":1.4}});
add({id:"park_sites-f",type:"fill",source:"park_sites","source-layer":"park_sites",layout:{visibility:"none"},paint:{"fill-color":["match",["get","ptype"],...Object.entries(PK_T).flat(),"#ccc"],"fill-opacity":.85}});
add({id:"park_sites-l",type:"line",source:"park_sites","source-layer":"park_sites",layout:{visibility:"none"},paint:{"line-color":"#0B3D0B","line-width":1.4}});
add({id:"park_playgrounds",type:"circle",source:"park_playgrounds","source-layer":"park_playgrounds",layout:{visibility:"none"},paint:{"circle-radius":["interpolate",["linear"],["zoom"],12,3,17,7],"circle-color":"#F9A825","circle-stroke-color":"#5D4037","circle-stroke-width":1.4}});
add({id:"garbage_types",type:"circle",source:"garbage_types","source-layer":"garbage_types",layout:{visibility:"none"},paint:{"circle-radius":["interpolate",["linear"],["zoom"],11,4,17,10],"circle-color":["match",["get","top"],...Object.entries(GT4).flat(),"#999"],"circle-opacity":["interpolate",["linear"],["max",["to-number",["get","s1"]],["to-number",["get","s2"]],["to-number",["get","s3"]],["to-number",["get","s4"]]],0.5,0.35,0.9,1],"circle-stroke-color":["case",["==",["get","precise"],"是"],"#111111","#ffffff"],"circle-stroke-width":1.6}});
add({id:"bfast_corridor",type:"line",source:"bfast_corridor","source-layer":"bfast_corridor",layout:{visibility:"none","line-cap":"round","line-join":"round"},paint:{"line-color":mexp("corridor",FD_COR,"#ccc"),"line-width":["interpolate",["linear"],["zoom"],12,["match",["get","corridor"],"早餐軸線",3.5,"有早餐店",2,1],17,["match",["get","corridor"],"早餐軸線",9,"有早餐店",5,2.5]],"line-opacity":.85}});
add({id:"bfast_shops",type:"circle",source:"bfast_shops","source-layer":"bfast_shops",layout:{visibility:"none"},paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],12,["case",["==",["get","chain"],"是"],3.6,2.6],17,["case",["==",["get","chain"],"是"],9,6]],
  "circle-color":mexp("stype",FD_BK,"#90A4AE"),"circle-stroke-color":"#ffffff","circle-stroke-width":1.4}});
add({id:"drink_shops",type:"circle",source:"drink_shops","source-layer":"drink_shops",layout:{visibility:"none"},paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],12,["case",["==",["get","chain"],"是"],3.6,2.6],17,["case",["==",["get","chain"],"是"],9,6]],
  "circle-color":mexp("stype",FD_DK,"#FFB74D"),"circle-stroke-color":"#3E2723","circle-stroke-width":1.2}});
add({id:"sanmiao_anchor",type:"circle",source:"sanmiao_anchor","source-layer":"sanmiao_anchor",layout:{visibility:"none"},paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],11,5,16,9],"circle-color":["match",["get","atype"],...Object.entries(SM_ANC).flat(),"#333"]}});
add({id:"ia_endpoints",type:"circle",source:"ia_endpoints","source-layer":"ia_endpoints",paint:{
  "circle-radius":["interpolate",["linear"],["zoom"],11,3.5,17,8],
  "circle-color":["match",["get","kind"],"灌溉","#1F8A5B","#C9731E"],
  "circle-stroke-color":["case",[">",["to-number",["get","d_osm_m"]],80],"#C62F3B","#ffffff"],
  "circle-stroke-width":["case",[">",["to-number",["get","d_osm_m"]],80],2.6,1.4]}});
add({id:"drawn-line",type:"line",source:"drawn",layout:{"line-cap":"round"},paint:{"line-color":["match",["get","status"],"已確認","#2E8B57","有誤","#C62F3B","暗渠","#4F7C8C","排除","#9AA1B2","#7B4BC4"],"line-width":3.5,"line-dasharray":[2,1.2]}});
const MARKABLE = LD.filter(d => !d.virtual && !d.notable);
MARKABLE.forEach(d => {                                    // 標記描邊
  const f = {id:"mk-"+d.id,source:d.id,"source-layer":d.id,filter:NONE};
  if(d.gt==="point") add({...f,type:"circle",paint:{"circle-radius":10,"circle-color":"#0000","circle-stroke-width":3.2,"circle-stroke-color":"#0000"}});
  else add({...f,type:"line",layout:{"line-cap":"round"},paint:{"line-color":"#0000","line-width":d.gt==="line"?["interpolate",["linear"],["zoom"],11,5,17,13]:3.5,"line-opacity":d.gt==="line"?.55:.95,"line-blur":d.gt==="line"?1.4:0}});
});
add({id:"mk-drawn",type:"line",source:"drawn",filter:NONE,paint:{"line-color":"#0000","line-width":1}});
const SELF = {};                                           // 選取高亮
MARKABLE.forEach(d => {
  const base = {source:d.id,"source-layer":d.id,filter:NONE};
  const ids = [];
  if(d.gt==="point"){
    add({...base,id:`sel-${d.id}-h`,type:"circle",paint:{"circle-radius":15,"circle-color":"#FFD21F","circle-opacity":.95}});
    add({...base,id:`sel-${d.id}-c`,type:"circle",paint:{"circle-radius":5.5,"circle-color":"#1E2F5B","circle-stroke-color":"#fff","circle-stroke-width":2}});
  } else if(d.gt==="line"){
    add({...base,id:`sel-${d.id}-h`,type:"line",layout:{"line-cap":"round"},paint:{"line-color":"#FFD21F","line-width":["interpolate",["linear"],["zoom"],11,11,17,20],"line-opacity":.95}});
    add({...base,id:`sel-${d.id}-c`,type:"line",layout:{"line-cap":"round"},paint:{"line-color":"#1E2F5B","line-width":["interpolate",["linear"],["zoom"],11,2,17,4]}});
  } else {
    add({...base,id:`sel-${d.id}-f`,type:"fill",paint:{"fill-color":"#FFD21F","fill-opacity":.38}});
    add({...base,id:`sel-${d.id}-h`,type:"line",paint:{"line-color":"#FFD21F","line-width":7}});
    add({...base,id:`sel-${d.id}-c`,type:"line",paint:{"line-color":"#1E2F5B","line-width":2.2}});
  }
});
add({id:"sel-drawn-h",type:"line",source:"drawn",filter:NONE,layout:{"line-cap":"round"},paint:{"line-color":"#FFD21F","line-width":14,"line-opacity":.95}});
add({id:"sel-drawn-c",type:"line",source:"drawn",filter:NONE,layout:{"line-cap":"round"},paint:{"line-color":"#1E2F5B","line-width":3}});

const map = new maplibregl.Map({container:"map",style:{version:8,sources:SRC,layers:L},bounds:[[120.775,24.50],[120.848,24.606]],fitBoundsOptions:{padding:30},attributionControl:{compact:true},canvasContextAttributes:{preserveDrawingBuffer:true}});
map.addControl(new maplibregl.NavigationControl({visualizePitch:false}),"top-right");
map.addControl(new maplibregl.ScaleControl({unit:"metric"}),"bottom-left");

/* ============ 工具 ============ */
function toast(msg){ document.querySelectorAll(".toast").forEach(t => t.remove()); const t = document.createElement("div"); t.className="toast"; t.textContent=msg; $("#mapwrap").appendChild(t); setTimeout(()=>t.remove(),4200); }
const nowTpe = () => new Date().toLocaleString("sv-SE",{timeZone:"Asia/Taipei"}).replace(" ","T")+"+08:00";
const editorName = () => ($("#editor").value.trim() || "匿名");
const chip = s => s ? `<span class="chip" style="--c:${SC[s]||"#999"}"><i></i>${esc(s)}</span>` : "";
const csvEsc = v => /[",\n]/.test(v) ? '"'+String(v).replace(/"/g,'""')+'"' : v;
function csvParse(t){ const rows=[]; let r=[],c="",q=false; for(let i=0;i<t.length;i++){ const ch=t[i];
  if(q){ if(ch=='"'){ if(t[i+1]=='"'){c+='"';i++;} else q=false; } else c+=ch; }
  else if(ch=='"') q=true; else if(ch==","){ r.push(c); c=""; } else if(ch=="\n"){ r.push(c); rows.push(r); r=[]; c=""; } else if(ch!="\r") c+=ch; }
  if(c||r.length){ r.push(c); rows.push(r); } return rows; }
function download(name,text,type){ const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob(["﻿"+text],{type})); a.download=name; a.click(); }
const stamp = () => nowTpe().slice(0,16).replace(/[-:T]/g,"");
function titleOf(layer,r){
  if(layer==="ia_endpoints") return `${r.name}（${r.end}）`;
  if(r.name) return r.name;
  if(layer==="canal_network") return r.name || r.ia_name || `未命名水路（${r.src}）`;
  const fb = {pois:"未命名設施",waterways:`未命名${r.class||"水路"}`,waterway_gaps:`疑似斷點 ${r.key}`,ia_endpoints:r.key,drawn:`補繪線段 ${r.key}`,roads:`未命名道路${r.highway?"（"+r.highway+"）":""}`,
    parks:`未命名${r.class||"公園"}`,sports:`未命名${r.class||"運動設施"}`,buildings:"建物",water:"水域",landuse:r.landuse||"土地利用",rail:"鐵路",villages:r.VILLNAME};
  return fb[layer] || r.key;
}

/* ============ 載入資料 ============ */
async function load(){
  meta = await (await fetch("data/attrs/_meta.json")).json();
  try{ const t = await (await fetch("data/edits.csv?"+Date.now())).text();
    pub = csvParse(t).slice(1).filter(r => r.length>=4).map(r => ({layer:r[0],key:r[1],field:r[2],value:r[3],editor:r[4]||"",edited_at:r[5]||""})); }catch(e){}
  for(const d of LD){
    if(d.notable||d.virtual) continue;
    tbls[d.id] = await (await fetch(`data/attrs/${d.id}.json`)).json();
    meta[d.id] = meta[d.id] || {editable:["status","note"]};
  }
  tbls.drawn = Object.entries(drawGeo).map(([k,g]) => ({key:k, ...g.props, lon:g.lon, lat:g.lat, bbox:g.bbox}));
  meta.drawn = {editable:["name","class","status","note"]};
  for(const id of Object.keys(tbls)){
    idx[id] = new Map(tbls[id].map(r => [r.key,r]));
    for(const e of pub.concat(local)){ if(e.layer===id){ const r = idx[id].get(e.key); if(r){ r[e.field]=e.value; (r._ed=r._ed||{})[e.field]=1; } } }
  }
  buildRail(); buildTabs(); refreshAllMarks(); syncDrawn(); updateExportCount(); if(map.loaded()) applyRailDefaults(); else map.once("idle", applyRailDefaults);
  openTab("waterways");
}

/* ============ 左側圖層面板 ============ */
/* ============ 分類開關（水圳與水路、公園與開放空間） ============ */
const GROUPS = [
  {id:"water", label:"水圳與水路", sw:"#1F6FB2",
   members:["guishan_system","waterways","drawn","water","canal_network","canal_routes","ia_endpoints","waterway_gaps","emap_waterlines","irr1979_red"],
   on:["guishan_system","waterways","drawn","water"],
   detailLabel:"詳查：依渠道分色、顯示標記", detailSw:"linear-gradient(90deg,#1565C0,#00897B,#C2185B,#6D4C41)",
   paint:[["guishan_system","line-color","#1F6FB2"],["guishan_system-link","line-color","#1F6FB2"],["waterways","line-color","#1F6FB2"],["drawn-line","line-color","#1F6FB2"]]},
  {id:"life", label:"在地生活圈", sw:"linear-gradient(90deg,#8D3B2B 25%,#00897B 25% 50%,#EF6C00 50% 75%,#7E57C2 75%)",
   members:["life_faith","life_cook","life_eatout","life_convenience"],
   on:["life_faith","life_cook","life_eatout"],
   detailLabel:"詳查：依細類分色（祭祀層級、通路類型）", detailSw:"linear-gradient(90deg,#6D1A11,#C0392B,#1E88E5,#D32F2F,#FFB74D)",
   paint:[["life_faith","circle-color","#8D3B2B"],["life_cook","circle-color","#00897B"],["life_eatout","circle-color","#EF6C00"],["life_convenience","circle-color","#7E57C2"]]},
  {id:"garbage", label:"垃圾清運與堆頭", sw:"linear-gradient(90deg,#2E8B57 50%,#C2185B 50%)",
   members:["garbage_types","garbage_hotspotA","garbage_hotspots","garbage_routes","garbage_upstream","morning_candidates","garbage_stops","garbage_fixed","garbage_fixed_iso","commute_flow","minarea_age","garbage_gap"],
   on:[],
   detailLabel:"詳查：路線依車次分色", detailSw:"linear-gradient(90deg,#1B9E77,#D95F02,#7570B3,#E7298A,#66A61E)",
   paint:[["garbage_routes","line-color","#2E8B57"],["garbage_routes-low","line-color","#2E8B57"]]},
  {id:"sanmiao", label:"三苗生活感分區", sw:"linear-gradient(90deg,#2F6DB5 33%,#C98A00 33% 66%,#B23A48 66%)",
   members:["sanmiao_zone","sanmiao_anchor","sanmiao_evidence"],
   on:[],
   detailLabel:"詳查：證據依命名類型分色", detailSw:"linear-gradient(90deg,#E8590C,#F2A541,#5C6BC0,#1E2F5B,#00897B)",
   paint:[["sanmiao_evidence","circle-color",["case",["!=",["get","used"],"是"],"#ffffff",SM_COL]]]},
  {id:"park", label:"公園近用專區", sw:"#1B5E20",
   members:["park_sites","park_playgrounds","park_iso","park_service","park_villages"], on:[],
   detailLabel:"詳查：顯示遊具點", detailSw:"#F9A825",
   paint:[]},
  {id:"drink", label:"手搖飲店研究", sw:"#E65100",
   members:["drink_shops","drink_iso","drink_market","drink_villages"], on:[],
   detailLabel:"詳查：連鎖、獨立分色", detailSw:"linear-gradient(90deg,#E65100 50%,#FFB74D 50%)",
   paint:[["drink_shops","circle-color","#E65100"]]},
  {id:"bfast", label:"早餐店研究", sw:"#1565C0",
   members:["bfast_shops","bfast_iso","bfast_market","bfast_corridor","bfast_villages"], on:[],
   detailLabel:"詳查：依店型分色", detailSw:"linear-gradient(90deg,#1565C0,#C62828,#7B1FA2,#2E7D32,#90A4AE)",
   paint:[["bfast_shops","circle-color","#1565C0"]]},
  {id:"green", label:"公園與開放空間", sw:"#4E9A55",
   members:["parks_audit","open_space_other","sports","parks"],
   on:["parks_audit"],
   detailLabel:"詳查：依公園類型分色、顯示標記", detailSw:"linear-gradient(90deg,#2E7D32,#8BC34A,#F2C14E,#B0B6C3)",
   paint:[["parks_audit-f","fill-color","#5DA764"],["parks_audit-f","fill-opacity",0.55],["parks_audit-l","line-color","#2E7D32"]]}
];
const GROUP_OF = {}; GROUPS.forEach(g => g.members.forEach(id => GROUP_OF[id] = g));
const groupOn = {}, groupDetail = {}, detailPaint = {};
function setGroupDetail(g, on){
  groupDetail[g.id] = on;
  g.paint.forEach(([l, prop, val]) => {
    if(!map.getLayer(l)) return;
    const k = l + "|" + prop; if(!(k in detailPaint)) detailPaint[k] = map.getPaintProperty(l, prop);
    map.setPaintProperty(l, prop, on ? detailPaint[k] : val);
  });
  g.members.forEach(id => map.getLayer("mk-"+id) && map.setLayoutProperty("mk-"+id, "visibility", on ? "visible" : "none"));
}
function railRow(d, checked){
  const n = d.id==="boundary" ? "" : (tbls[d.id]||[]).length;
  const lab = document.createElement("label"); lab.className="lyr";
  lab.innerHTML = `<input type="checkbox" autocomplete="off" ${checked?"checked":""} data-l="${d.id}"><span class="sw ${d.pt?"pt":""}" style="background:${d.sw}"></span><span class="nm">${d.label}</span><span class="ct" data-ct="${d.id}">${n}</span>`;
  return lab;
}
function buildRail(){
  const box = $("#layers"); box.innerHTML = "";
  const done = new Set();
  LD.forEach(d => {
    const g = GROUP_OF[d.id];
    if(g){
      if(done.has(g.id)) return; done.add(g.id); groupOn[g.id] = true;
      const head = document.createElement("div"); head.className = "grp";
      head.innerHTML = `<label class="lyr grp-h"><input type="checkbox" autocomplete="off" checked data-g="${g.id}"><span class="sw" style="background:${g.sw}"></span><span class="nm">${g.label}</span></label><button type="button" class="grp-t" aria-expanded="true" aria-label="展開或收合${g.label}">▾</button>`;
      const sub = document.createElement("div"); sub.className = "sub"; sub.id = "sub-"+g.id;
      const det = document.createElement("label"); det.className = "lyr detail-sw";
      det.innerHTML = `<input type="checkbox" autocomplete="off" data-detail="${g.id}"><span class="sw" style="background:${g.detailSw}"></span><span class="nm">${g.detailLabel}</span>`;
      sub.appendChild(det);
      g.members.forEach(id => LDI[id] && sub.appendChild(railRow(LDI[id], g.on.includes(id))));
      box.appendChild(head); box.appendChild(sub);
      head.querySelector(".grp-t").onclick = e => { const closed = sub.classList.toggle("closed"); e.currentTarget.setAttribute("aria-expanded", String(!closed)); e.currentTarget.textContent = closed ? "▸" : "▾"; };
      return;
    }
    box.appendChild(railRow(d, !d.off));
    if(d.id==="pois"){
      const sub = document.createElement("div"); sub.className="sub";
      Object.entries(CATS).forEach(([k,c]) => { const l=document.createElement("label"); l.className="lyr";
        l.innerHTML = `<input type="checkbox" data-c="${k}" ${poiOn.has(k)?"checked":""}><span class="sw pt" style="background:${c}"></span><span class="nm">${k}</span>`; sub.appendChild(l); });
      box.appendChild(sub);
    }
  });
  box.onchange = e => {
    const t = e.target;
    if(t.dataset.c){ t.checked ? poiOn.add(t.dataset.c) : poiOn.delete(t.dataset.c); poiFilter(); return; }
    if(t.dataset.detail){ setGroupDetail(GROUPS.find(g => g.id===t.dataset.detail), t.checked); return; }
    if(t.dataset.g){ const g = GROUPS.find(x => x.id===t.dataset.g); groupOn[g.id] = t.checked; const sub = $("#sub-"+g.id); sub.classList.toggle("dim", !t.checked);
      sub.querySelectorAll("input[data-l]").forEach(i => setVis(i.dataset.l, t.checked && i.checked)); return; }
    if(t.dataset.l){ const g = GROUP_OF[t.dataset.l]; setVis(t.dataset.l, t.checked && (!g || groupOn[g.id])); }
  };
  $("#statusLegend").innerHTML = STATUS.map(s => `<div><span class="ln" style="background:${SC[s]}"></span>${s}<span class="n" data-sn="${s}">0</span></div>`).join("");
}
function applyRailDefaults(){
  GROUPS.forEach(g => { setGroupDetail(g, false); groupOn[g.id] = true;
    const sub = $("#sub-"+g.id); if(sub){ sub.classList.remove("dim"); sub.querySelector("[data-detail]").checked = false; }
    const gh = document.querySelector(`[data-g="${g.id}"]`); if(gh) gh.checked = true;
    g.members.forEach(id => { if(!LDI[id]) return; const on = g.on.includes(id); setVis(id, on); const cb = document.querySelector(`[data-l="${id}"]`); if(cb) cb.checked = on; }); });
  LD.filter(d => !GROUP_OF[d.id] && d.id!=="villages").forEach(d => { const cb = document.querySelector(`[data-l="${d.id}"]`); if(cb) cb.checked = !d.off; });
  LD.filter(d => d.off && !GROUP_OF[d.id] && d.id!=="villages").forEach(d => setVis(d.id,false));
}
function setVis(id,on){
  const d = LDI[id]; d.vis.forEach(v => map.getLayer(v) && map.setLayoutProperty(v,"visibility",on?"visible":"none"));
  if(id==="villages"){ if(on && !vmarkers.length) vLabels(); vmarkers.forEach(m => m.getElement().style.display = on ? "" : "none"); }
}
function poiFilter(){ if(map.getLayer("pois")) map.setFilter("pois",["in",["get","cat"],["literal",[...poiOn]]]); }

/* ============ 村里面量圖 ============ */
const RAMP = ["#EEF1FA","#C9D2EE","#93A5DB","#5B73BF","#2B3F86"];
function vLabels(){
  vmarkers.forEach(m => m.remove()); vmarkers = [];
  const f = choroOn, fmt = v => f==="pop" ? (+v).toLocaleString() : (+v).toLocaleString(undefined,{maximumFractionDigits:1});
  (tbls.villages||[]).forEach(r => { const el=document.createElement("div"); el.className="vlabel"+(f?"":" plain");
    el.innerHTML = f ? `${esc(r.VILLNAME)} <b>${fmt(r[f])}</b>` : esc(r.VILLNAME);
    el.onclick = ev => { ev.stopPropagation(); select("villages", r.key); };
    vmarkers.push(new maplibregl.Marker({element:el}).setLngLat([r.lon,r.lat]).addTo(map)); });
}
$("#choro").onchange = e => {
  choroOn = e.target.value;
  const cb = document.querySelector('[data-l="villages"]');
  if(!choroOn){ $("#choroLegend").innerHTML=""; map.setPaintProperty("villages","fill-opacity",0); vLabels(); return; }
  const rows = tbls.villages, f = choroOn;
  const vals = rows.map(r => +r[f]).sort((a,b)=>a-b);
  const q = i => vals[Math.min(vals.length-1,Math.floor(vals.length*i/5))];
  const br = [q(1),q(2),q(3),q(4)];
  map.setPaintProperty("villages","fill-color",["step",["to-number",["get",f]],RAMP[0],br[0],RAMP[1],br[1],RAMP[2],br[2],RAMP[3],br[3],RAMP[4]]);
  map.setPaintProperty("villages","fill-opacity",0.6);
  cb.checked = true; setVis("villages",true); vLabels();
  const fmt = v => f==="pop" ? v.toLocaleString() : (+v).toLocaleString(undefined,{maximumFractionDigits:1});
  $("#choroLegend").innerHTML = `<div class="ramp">${RAMP.map(c=>`<i style="background:${c}"></i>`).join("")}</div><div class="ramp-l"><span>${fmt(vals[0])}</span><span>${fmt(vals[vals.length-1])}</span></div>`;
};

/* ============ 參考底圖（判讀水圳用） ============ */
const SINICA = (id,ext) => `https://gis.sinica.edu.tw/tileserver/file-exists.php?img=${id}-${ext}-{z}-{x}-{y}`;
const NLSC = id => `https://wmts.nlsc.gov.tw/wmts/${id}/default/GoogleMapsCompatible/{z}/{y}/{x}`;
const REF = [
  {id:"",label:"不疊參考圖"},
  {id:"photo",label:"正射影像（國土測繪中心）",url:NLSC("PHOTO2"),max:20,attr:"正射影像：內政部國土測繪中心"},
  {id:"emap",label:"通用電子地圖＋等高線",url:NLSC("EMAP5"),max:19,attr:"通用電子地圖：內政部國土測繪中心"},
  {id:"irr1979",label:"1979 苗栗縣土地灌溉利用圖",url:SINICA("1979_Landuse_25K_Miaoli","png"),max:17,attr:"中央研究院人社中心 臺灣百年歷史地圖"},
  {id:"pao1904",label:"1904 臺灣堡圖（明治版）",url:SINICA("JM20K_1904","jpg"),max:17,attr:"中央研究院人社中心 臺灣百年歷史地圖"},
  {id:"pao1921",label:"1921 臺灣堡圖（大正版）",url:SINICA("JM20K_1921","jpg"),max:17,attr:"中央研究院人社中心 臺灣百年歷史地圖"},
  {id:"jm1921",label:"1921 日治二萬五千分之一地形圖",url:SINICA("JM25K_1921","png"),max:17,attr:"中央研究院人社中心 臺灣百年歷史地圖"},
  {id:"am1944",label:"1944 美軍航照",url:SINICA("AM25K_1944B","png"),max:17,attr:"中央研究院人社中心 臺灣百年歷史地圖"},
  {id:"tm1989",label:"1989 經建版一版地形圖",url:SINICA("TM25K_1989","jpg"),max:17,attr:"中央研究院人社中心 臺灣百年歷史地圖"},
  {id:"irr1931",label:"1931 埤圳灌溉排水區域圖",url:SINICA("JM1M_1931","png"),max:14,attr:"中央研究院人社中心 臺灣百年歷史地圖"},
];
let refOn = "";
function setRef(id){
  if(map.getLayer("ref")) map.removeLayer("ref");
  if(map.getSource("ref")) map.removeSource("ref");
  refOn = id; document.body.classList.toggle("has-ref", !!id); $("#ref").value = id;
  const r = REF.find(x => x.id===id); if(!r || !r.url) return;
  map.addSource("ref",{type:"raster",tiles:[r.url],tileSize:256,maxzoom:r.max,attribution:r.attr});
  map.addLayer({id:"ref",type:"raster",source:"ref",paint:{"raster-opacity":+$("#refOp").value/100,"raster-fade-duration":150}},"waterways");
}
function buildRef(){
  $("#ref").innerHTML = REF.map(r => `<option value="${r.id}">${r.label}</option>`).join("");
  $("#ref").onchange = e => setRef(e.target.value);
  $("#refOp").oninput = e => { $("#refOpV").textContent = e.target.value+"%"; map.getLayer("ref") && map.setPaintProperty("ref","raster-opacity",+e.target.value/100); };
  $("#gmap").onclick = () => { const c = map.getCenter(), z = Math.round(map.getZoom()+1);
    window.open(`https://www.google.com/maps/@${c.lat.toFixed(6)},${c.lng.toFixed(6)},${Math.min(z,21)}z/data=!3m1!1e3`,"_blank","noopener"); };
}
buildRef();

/* ============ 標記與選取圖層 ============ */
function refreshMarks(layer){
  const d = LDI[layer]; if(!d) return;
  const rows = tbls[layer]||[]; const m = {}; rows.forEach(r => { if(r.status) m[r.key]=r.status; });
  const ks = Object.keys(m);
  if(layer==="drawn"){ syncDrawn(); }
  else {
    const id = "mk-"+layer; if(!map.getLayer(id)) return;
    const col = ks.length ? ["match",["to-string",["get",d.key]],...ks.flatMap(k=>[k,SC[m[k]]||"#999"]),"#0000"] : "#0000";
    map.setFilter(id, ks.length ? ["in",["to-string",["get",d.key]],["literal",ks]] : NONE);
    map.setPaintProperty(id, d.gt==="point" ? "circle-stroke-color" : "line-color", col);
  }
  updateStatusCounts();
}
function refreshAllMarks(){ const go = () => { LD.forEach(d => { if(tbls[d.id]) refreshMarks(d.id); }); poiFilter(); };
  map.loaded() || map.isStyleLoaded() ? go() : map.once("load",go); }
function updateStatusCounts(){
  const c = Object.fromEntries(STATUS.map(s=>[s,0]));
  for(const id in tbls) tbls[id].forEach(r => { if(r.status && c[r.status]!==undefined) c[r.status]++; });
  document.querySelectorAll("[data-sn]").forEach(el => el.textContent = c[el.dataset.sn]);
}
function setSel(layer,key){
  MARKABLE.forEach(d => { const f = d.id===layer ? ["==",["to-string",["get",d.key]],String(key)] : NONE;
    map.getStyle().layers.filter(l => l.id.startsWith(`sel-${d.id}-`)).forEach(l => map.setFilter(l.id,f)); });
  const fd = layer==="drawn" ? ["==",["get","key"],key] : NONE;
  ["sel-drawn-h","sel-drawn-c"].forEach(i => map.setFilter(i,fd));
}
function clearSel(){ setSel("", ""); state.sel=null; $("#stage").classList.add("no-insp"); $("#stage").classList.remove("mob-insp"); renderInspector(); markActive(); map.resize(); }

/* ============ 補繪線段 ============ */
function syncDrawn(){
  const s = map.getSource("drawn"); if(!s) return;
  s.setData({type:"FeatureCollection",features:Object.entries(drawGeo).map(([k,g]) => {
    const r = idx.drawn && idx.drawn.get(k); return {type:"Feature",properties:{key:k,status:r?r.status:""},geometry:{type:"LineString",coordinates:g.coords}}; })});
}
function persistDrawn(){
  const o = {}; (tbls.drawn||[]).forEach(r => { const g = drawGeo[r.key]; if(!g) return;
    const {key,lon,lat,bbox,_ed,_s,...props} = r; o[r.key] = {coords:g.coords,lon:g.lon,lat:g.lat,bbox:g.bbox,props}; });
  drawGeo = o; ls.set(LS_D,o);
}
function lenM(c){ let s=0; for(let i=1;i<c.length;i++){ const [x1,y1]=c[i-1],[x2,y2]=c[i]; const dx=(x2-x1)*111320*Math.cos(y1*Math.PI/180), dy=(y2-y1)*110540; s+=Math.hypot(dx,dy); } return Math.round(s); }
function addDrawn(coords){
  const key = "D"+Date.now().toString(36).toUpperCase();
  const xs = coords.map(c=>c[0]), ys = coords.map(c=>c[1]);
  const mid = coords[Math.floor(coords.length/2)];
  const row = {key,name:"",class:"圳路",status:"需補繪",note:"",length_m:lenM(coords),editor:editorName(),drawn_at:nowTpe(),lon:+mid[0].toFixed(6),lat:+mid[1].toFixed(6),bbox:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};
  drawGeo[key] = {coords,lon:row.lon,lat:row.lat,bbox:row.bbox,props:{}};
  tbls.drawn.push(row); idx.drawn.set(key,row); persistDrawn(); syncDrawn(); updateTabCount("drawn"); updateExportCount(); updateStatusCounts();
  select("drawn",key,{noFly:true}); toast("已新增補繪線段，請在右側填寫類型與備註");
}
function removeDrawn(key){
  if(!confirm("刪除這條補繪線段？這個動作無法復原。")) return;
  delete drawGeo[key]; tbls.drawn = tbls.drawn.filter(r => r.key!==key); idx.drawn.delete(key); persistDrawn(); syncDrawn();
  updateTabCount("drawn"); updateExportCount(); updateStatusCounts(); clearSel(); if(state.cur==="drawn") openTab("drawn");
}
function initDraw(){
  if(draw) return;
  draw = new terraDraw.TerraDraw({adapter:new terraDrawMaplibreGlAdapter.TerraDrawMapLibreGLAdapter({map,lib:maplibregl}),
    modes:[new terraDraw.TerraDrawLineStringMode({styles:{lineStringColor:"#7B4BC4",lineStringWidth:4},keyEvents:{cancel:"Escape",finish:"Enter"}})]});
  draw.on("finish",(id,ctx) => { if(ctx.action!=="draw") return;
    const f = draw.getSnapshot().find(x => x.id===id); if(!f) return;
    const coords = f.geometry.coordinates.map(c => [+c[0].toFixed(6),+c[1].toFixed(6)]);
    draw.removeFeatures([id]); if(coords.length>=2) addDrawn(coords); });
}
function setMode(m){
  state.mode = m;
  document.querySelectorAll(".modes button").forEach(b => { const on = b.dataset.mode===m; b.classList.toggle("on",on); b.setAttribute("aria-pressed",on); });
  $("#drawhint").classList.toggle("on", m==="draw");
  if(m==="draw"){ initDraw(); draw.start(); draw.setMode("linestring"); map.getCanvas().style.cursor="crosshair"; }
  else { if(draw) draw.stop(); map.getCanvas().style.cursor=""; }
}
document.querySelectorAll(".modes button").forEach(b => b.onclick = () => setMode(b.dataset.mode));

/* ============ 編輯 ============ */
function setField(layer,key,field,value,opt={}){
  const r = idx[layer] && idx[layer].get(key); if(!r) return;
  const prev = r[field] ?? ""; if(prev===value && !opt.force) return;
  r[field] = value; delete r._s; (r._ed = r._ed||{})[field] = 1;
  let rec = null;
  if(layer==="drawn"){ persistDrawn(); }
  else { rec = {layer,key,field,value,editor:editorName(),edited_at:nowTpe()}; local.push(rec); ls.set(LS_E,local); }
  if(!opt.undo) undoStack.push({layer,key,field,prev,rec,batch:opt.batch||++batchId});
  if(table && state.cur===layer){ const tr = table.getRow(key); if(tr && tr.getData()[field]!==value) tr.update({[field]:value}); }
  if(field==="status") refreshMarks(layer);
  if(state.sel && state.sel.layer===layer && state.sel.key===key && !opt.fromInspector) renderInspector();
  updateExportCount(); $("#undo").disabled = !undoStack.length; applyFilter();
}
function undo(){
  const last = undoStack[undoStack.length-1]; if(!last) return;
  while(undoStack.length && undoStack[undoStack.length-1].batch===last.batch){
    const u = undoStack.pop();
    if(u.rec){ const i = local.lastIndexOf(u.rec); if(i>=0) local.splice(i,1); ls.set(LS_E,local); }
    setField(u.layer,u.key,u.field,u.prev,{undo:true,force:true});
    const r = idx[u.layer].get(u.key); if(r && r._ed) delete r._ed[u.field];
  }
  $("#undo").disabled = !undoStack.length; updateExportCount(); toast("已復原上一個動作");
}
$("#undo").onclick = undo;
function updateExportCount(){ $("#nEdits").textContent = local.length + Object.keys(drawGeo).length; }
$("#editor").value = ls.get(LS_W,""); $("#editor").onchange = e => ls.set(LS_W,e.target.value.trim());
$("#exCsv").onclick = () => { if(!local.length) return toast("目前沒有屬性編輯可匯出");
  download(`edits_${stamp()}.csv`,"layer,key,field,value,editor,edited_at\n"+local.map(e=>[e.layer,e.key,e.field,e.value,e.editor,e.edited_at].map(csvEsc).join(",")).join("\n")+"\n","text/csv"); };
$("#exGeo").onclick = () => { const ks = Object.keys(drawGeo); if(!ks.length) return toast("目前沒有補繪線段可匯出");
  const fc = {type:"FeatureCollection",features:(tbls.drawn||[]).map(r => ({type:"Feature",properties:{key:r.key,name:r.name,class:r.class,status:r.status,note:r.note,length_m:r.length_m,editor:r.editor,drawn_at:r.drawn_at},geometry:{type:"LineString",coordinates:drawGeo[r.key].coords}}))};
  download(`drawn_${stamp()}.geojson`,JSON.stringify(fc),"application/geo+json"); };

/* ============ 選取 ============ */
function select(layer,key,opt={}){
  const r = idx[layer] && idx[layer].get(key); if(!r) return;
  state.sel = {layer,key};
  if(state.cur!==layer) openTab(layer);
  setSel(layer,key);
  $("#stage").classList.remove("no-insp"); $("#stage").classList.add("mob-insp");
  renderInspector(); map.resize();
  if(!opt.noFly) flyTo(r);
  if(table){ markActive(); if(!opt.fromTable){ const tr = table.getRow(key); if(tr) table.scrollToRow(tr,"center",false).catch(()=>{}); } }
}
function flyTo(r){
  if(!r.bbox) return;
  const [a,b,c,d] = r.bbox; const pt = a===c && b===d;
  map.fitBounds([[a,b],[c,d]],{padding:{top:80,bottom:80,left:80,right:80},maxZoom:pt?17.5:18,duration:REDUCED?0:650});
}
function neighbor(step,unmarked){
  if(!table||!state.sel) return;
  const rows = table.getRows("active"); let i = rows.findIndex(r => r.getData().key===state.sel.key); if(i<0) i=-1;
  for(let n=1;n<=rows.length;n++){ const j = (i + step*n + rows.length*2) % rows.length; const d = rows[j].getData();
    if(!unmarked || !d.status){ select(state.sel.layer,d.key,{}); return; } }
  toast("這張表已經沒有未標記的項目");
}

/* ============ 右側檢視面板 ============ */
function renderInspector(){
  const el = $("#inspector");
  if(!state.sel){ el.innerHTML = `<div class="insp-empty"><strong>尚未選取物件</strong>點選地圖上的物件，或點表格的一列，就能在這裡檢視、標記與備註。</div>`; return; }
  const {layer,key} = state.sel; const r = idx[layer].get(key); const d = LDI[layer]; const ed = meta[layer].editable;
  const editable = ed.filter(f => f!=="status" && f!=="note");
  const input = f => {
    if(f==="cat") return `<select class="fld" data-f="cat">${Object.keys(CATS).map(c=>`<option ${r.cat===c?"selected":""}>${c}</option>`).join("")}</select>`;
    if(f==="tier") return `<select class="fld" data-f="tier">${["公共","民間"].map(c=>`<option ${r.tier===c?"selected":""}>${c}</option>`).join("")}</select>`;
    if(f==="class" && layer==="drawn") return `<select class="fld" data-f="class">${["圳路","溝渠","排水","溪流"].map(c=>`<option ${r.class===c?"selected":""}>${c}</option>`).join("")}</select>`;
    return `<input class="fld" data-f="${f}" value="${esc(r[f])}">`; };
  const facts = Object.keys(r).filter(k => !HIDE.has(k) && !ed.includes(k) && k!=="key" && r[k]!=null && r[k]!=="" ).slice(0,16);
  el.innerHTML = `
   <div class="insp-head"><div class="kind"><span>${d.label}</span><span>ID ${esc(key)}</span></div>
     <h3>${esc(titleOf(layer,r))}</h3>
     <div class="nav"><button class="btn" data-act="prev" title="上一筆（↑）">上一筆</button><button class="btn" data-act="next" title="下一筆（↓）">下一筆</button><button class="btn" data-act="nextu" title="快速鍵 N">下一個未標記</button><button class="btn" data-act="fit">置中</button><button class="btn" data-act="close" aria-label="關閉面板">關閉</button></div></div>
   <div class="insp-body">
     <div><label class="l">狀態</label><div class="seg" role="group" aria-label="標記狀態">${STATUS.map(s=>`<button style="--c:${SC[s]}" data-st="${s}" aria-pressed="${r.status===s}"><i></i>${s}</button>`).join("")}</div>
       <div class="hint" style="margin-top:6px">${r.status?`<a href="#" data-st="">清除標記</a>`:"尚未標記"}</div></div>
     <div><label class="l" for="i-note">備註</label><textarea class="fld" id="i-note" data-f="note" placeholder="例如：現場看到的狀況、資料來源、待查事項">${esc(r.note)}</textarea></div>
     ${editable.length?`<div style="display:grid;gap:10px">${editable.map(f=>`<div><label class="l">${ZH[f]||f}</label>${input(f)}</div>`).join("")}</div>`:""}
     ${facts.length?`<div><label class="l">資料屬性</label><dl class="facts">${facts.map(k=>`<dt>${ZH[k]||k}</dt><dd>${esc(r[k])}</dd>`).join("")}</dl></div>`:""}
     ${layer==="waterway_gaps"?`<p class="hint">這條粉紅虛線連接一個懸空端點與最近的水路。確認是斷開，請標「已確認」；若其實是源頭、終點或暗渠，請標「排除」或「暗渠」。</p>`:""}
     ${layer==="drawn"?`<p><button class="btn danger" data-act="del">刪除這條補繪線段</button></p>`:""}
   </div>`;
}
$("#inspector").addEventListener("click", e => {
  const b = e.target.closest("[data-st],[data-act]"); if(!b || !state.sel) return; e.preventDefault();
  const {layer,key} = state.sel;
  if(b.dataset.st !== undefined){ const cur = idx[layer].get(key).status; setField(layer,key,"status", cur===b.dataset.st ? "" : b.dataset.st, {fromInspector:false}); return; }
  ({prev:()=>neighbor(-1),next:()=>neighbor(1),nextu:()=>neighbor(1,true),fit:()=>flyTo(idx[layer].get(key)),close:clearSel,del:()=>removeDrawn(key)})[b.dataset.act]();
});
$("#inspector").addEventListener("change", e => { const f = e.target.dataset.f; if(!f||!state.sel) return;
  setField(state.sel.layer,state.sel.key,f,e.target.value,{fromInspector:true}); if(f==="name"||f==="class"||f==="cat"||f==="tier"){ renderInspector(); } });

/* ============ 屬性表 ============ */
function buildTabs(){
  const box = $("#tabs"); box.innerHTML = "";
  LD.filter(d => !d.notable).forEach(d => { const b = document.createElement("button"); b.id="tab-"+d.id; b.setAttribute("role","tab");
    b.innerHTML = `${d.label}<span class="c" id="tc-${d.id}">${(tbls[d.id]||[]).length}</span>`; b.onclick = () => openTab(d.id); box.appendChild(b); });
  $("#stf").innerHTML = `<option value="">全部狀態</option><option value="__none">未標記</option><option value="__marked">已標記</option>` + STATUS.map(s=>`<option>${s}</option>`).join("");
  $("#bulkSt").innerHTML = `<option value="">（清除狀態）</option>` + STATUS.map(s=>`<option>${s}</option>`).join("");
}
function updateTabCount(id){ const el = $("#tc-"+id); if(el) el.textContent = (tbls[id]||[]).length; const c = document.querySelector(`[data-ct="${id}"]`); if(c) c.textContent = (tbls[id]||[]).length; }
function openTab(id){
  state.cur = id; document.querySelectorAll("#tabs button").forEach(b => { const on = b.id==="tab-"+id; b.classList.toggle("on",on); b.setAttribute("aria-selected",on); });
  const rows = tbls[id] || [], edSet = new Set(meta[id].editable), all = $("#allcols").checked;
  const have = rows.length ? Object.keys(rows[0]).filter(k => !HIDE.has(k)) : PRESET[id];
  const keys = all ? [...have.filter(k=>k!=="key"),"key"] : PRESET[id].filter(k => have.includes(k) || k==="key" || edSet.has(k));
  const cols = keys.map((f,i) => {
    const c = {title:ZH[f]||f,field:f,minWidth:70,width:WID[f],sorter:NUM.has(f)?"number":"string",hozAlign:NUM.has(f)?"right":"left",headerTooltip:true};
    if(f==="status"){ c.formatter = cell => chip(cell.getValue()); }
    else c.formatter = cell => { const v = cell.getValue(); return esc(v); };
    const base = c.formatter;
    c.formatter = (cell,p,onR) => { const d = cell.getRow().getData(); cell.getElement().classList.toggle("ed",!!(d._ed&&d._ed[f])); return base(cell,p,onR); };
    if(edSet.has(f)){ c.cssClass="can-edit";
      if(f==="status"){ c.editor="list"; c.editorParams={values:STATUS,clearable:true,autocomplete:false}; }
      else if(f==="cat"){ c.editor="list"; c.editorParams={values:Object.keys(CATS),autocomplete:false}; }
      else if(f==="tier"){ c.editor="list"; c.editorParams={values:["公共","民間"],autocomplete:false}; }
      else c.editor="input";
    }
    return c; });
  bulk.clear(); updateBulk();
  cols.unshift({title:"",field:"__ck",width:40,resizable:false,headerSort:false,hozAlign:"center",cssClass:"selcol",
    titleFormatter:() => `<input type="checkbox" aria-label="全選目前列表" data-all>`,
    headerClick:(e) => { if(!e.target.matches("[data-all]")) return; const rs = table.getRows("active"); e.target.checked ? rs.forEach(r => bulk.add(r.getData().key)) : bulk.clear(); table.getRows().forEach(r => r.reformat()); updateBulk(); },
    formatter:cell => `<input type="checkbox" aria-label="勾選這一列" ${bulk.has(cell.getRow().getData().key)?"checked":""}>`,
    cellClick:(e,cell) => { e.stopPropagation(); const k = cell.getRow().getData().key; bulk.has(k) ? bulk.delete(k) : bulk.add(k); cell.getRow().reformat(); updateBulk(); }});
  if(table) table.destroy();
  table = new Tabulator("#tbl",{data:rows,columns:cols,index:"key",height:"100%",layout:"fitDataStretch",selectableRows:false,editTriggerEvent:"dblclick",movableColumns:true,reactiveData:false,
    placeholder:"沒有符合條件的資料。調整搜尋，或取消「只看地圖範圍」。",
    rowFormatter:row => row.getElement().classList.toggle("is-active", !!(state.sel && state.sel.layer===state.cur && state.sel.key===row.getData().key))});
  table.on("rowClick",(e,row) => { if(e.target.closest(".selcol")) return; select(id,row.getData().key,{fromTable:true}); });
  table.on("cellEdited",cell => { const f = cell.getField(), key = cell.getRow().getData().key; const v = cell.getValue() ?? "";
    const r = idx[id].get(key); if(r && (r[f]??"")!==v) setField(id,key,f,v); });
  table.on("tableBuilt",applyFilter); table.on("dataFiltered",updateCount);
  applyFilter();
}
const bulk = new Set();
function updateBulk(){ $("#bulk").classList.toggle("on",bulk.size>=1); $("#bulkN").textContent = bulk.size; }
function markActive(){ if(!table) return; table.getRows("active").forEach(r => { const el = r.getElement(); if(el) el.classList.toggle("is-active", !!(state.sel && state.sel.layer===state.cur && state.sel.key===r.getData().key)); }); }
function updateCount(){ if(!table) return; try{ $("#cnt").textContent = `${table.getDataCount("active")} / ${(tbls[state.cur]||[]).length} 筆`; }catch(e){} }
function applyFilter(){
  if(!table || !table.initialized) return;
  const q = $("#q").value.trim().toLowerCase(), st = $("#stf").value, vw = $("#inview").checked, b = map.getBounds();
  table.setFilter(r => {
    if(st==="__none" && r.status) return false; if(st==="__marked" && !r.status) return false;
    if(st && !st.startsWith("__") && r.status!==st) return false;
    if(vw && !(r.lon>=b.getWest() && r.lon<=b.getEast() && r.lat>=b.getSouth() && r.lat<=b.getNorth())) return false;
    if(q){ r._s = r._s || Object.values(r).filter(v => typeof v!=="object").join(" ").toLowerCase(); if(!r._s.includes(q)) return false; }
    return true; });
  updateCount();
}
let ft; const lazyFilter = () => { clearTimeout(ft); ft = setTimeout(applyFilter,180); };
$("#q").oninput = lazyFilter; $("#stf").onchange = applyFilter; $("#inview").onchange = applyFilter;
$("#allcols").onchange = () => openTab(state.cur);
map.on("moveend",() => { if($("#inview").checked) lazyFilter(); });
$("#bulkGo").onclick = () => { const v = $("#bulkSt").value, b = ++batchId, ks = [...bulk]; ks.forEach(k => setField(state.cur,k,"status",v,{batch:b})); toast(`已套用到 ${ks.length} 筆，可按「復原」還原`); bulk.clear(); updateBulk(); table.getRows().forEach(r => r.reformat()); };
$("#bulkClr").onclick = () => { bulk.clear(); updateBulk(); table.getRows().forEach(r => r.reformat()); };
$("#csv").onclick = () => table && table.download("csv",`${state.cur}_${stamp()}.csv`,{bom:true});
$("#dockBtn").onclick = () => { const s = $("#shell"); s.classList.toggle("dock-closed"); $("#dockBtn").textContent = s.classList.contains("dock-closed") ? "展開" : "收合"; setTimeout(()=>map.resize(),30); };
(() => { const g = $("#grip"); let y0, h0;
  g.onpointerdown = e => { y0 = e.clientY; h0 = $("#dock").getBoundingClientRect().height; g.setPointerCapture(e.pointerId); };
  g.onpointermove = e => { if(y0==null) return; const h = Math.max(120,Math.min(innerHeight*.72,h0+(y0-e.clientY))); document.documentElement.style.setProperty("--dock-h",h+"px"); map.resize(); };
  g.onpointerup = () => { y0 = null; table && table.redraw(); map.resize(); }; })();

/* ============ 地圖互動 ============ */
const HIT = ["park_playgrounds","park_sites-f","garbage_types","drink_shops","bfast_shops","bfast_corridor","garbage_hotspots","garbage_fixed","garbage_stops","sanmiao_anchor","sanmiao_evidence-yr","sanmiao_evidence","life_cook","life_faith","life_eatout","life_convenience","ia_endpoints","pois","parks_audit-f","open_space_other-f","guishan_system","guishan_system-link","canal_network-emap","canal_network-guess","canal_routes","canal_routes-guess","waterway_gaps","drawn-line","waterways","rail","roads","sports","parks","water","buildings","garbage_routes","garbage_routes-low","garbage_routes-xfer","sanmiao_zone-f","garbage_gap-f","park_service-f","park_villages-f","park_iso-f","drink_market-f","bfast_market-f","drink_villages-f","bfast_villages-f","drink_iso-f","bfast_iso-f","villages"];
function hit(pt){
  const ls = HIT.filter(i => map.getLayer(i) && map.getLayoutProperty(i,"visibility")!=="none");
  const fs = map.queryRenderedFeatures([[pt.x-7,pt.y-7],[pt.x+7,pt.y+7]],{layers:ls});
  for(const id of HIT){ const f = fs.find(x => x.layer.id===id); if(f) return f; }
  return null;
}
map.on("click", e => {
  if(state.mode==="draw") return;
  const f = hit(e.point); if(!f){ return; }
  const id = f.layer.id==="drawn-line" ? "drawn" : f.layer.id==="roads-case" ? "roads" : f.layer.id==="sanmiao_evidence-yr" ? "sanmiao_evidence" : /^(drink|bfast|park)_(villages|market|iso|service|sites)-f$/.test(f.layer.id) ? f.layer.id.slice(0,-2) : f.layer.id==="canal_routes-guess" ? "canal_routes" : f.layer.id.startsWith("canal_network") ? "canal_network" : f.layer.id.startsWith("guishan_system") ? "guishan_system" : f.layer.id.startsWith("parks_audit") ? "parks_audit" : f.layer.id.startsWith("open_space_other") ? "open_space_other" : f.layer.id.startsWith("sanmiao_zone") ? "sanmiao_zone" : f.layer.id.startsWith("garbage_routes") ? "garbage_routes" : f.layer.id.startsWith("garbage_gap") ? "garbage_gap" : f.layer.id;
  const key = String(id==="drawn" ? f.properties.key : f.properties[LDI[id].key]).replace(/\.0$/,"");
  select(id,key,{noFly:true});
});
let raf; map.on("mousemove", e => { if(state.mode==="draw"||raf) return; raf = requestAnimationFrame(() => { raf = 0; map.getCanvas().style.cursor = hit(e.point) ? "pointer" : ""; }); });
try{ new ResizeObserver(() => map.resize()).observe(document.getElementById("map")); }catch(e){}
map.on("load", () => { poiFilter(); syncDrawn(); applyRailDefaults(); });
/* 等高線高程提示 */
const ctip = document.createElement("div"); ctip.className = "ctip"; document.getElementById("map").appendChild(ctip);
map.on("mousemove", e => {
  const vis = map.getLayer("contours") && map.getLayoutProperty("contours","visibility") !== "none";
  const f = vis ? map.queryRenderedFeatures([[e.point.x-4,e.point.y-4],[e.point.x+4,e.point.y+4]],{layers:["contours","contours-major"]})[0] : null;
  if(!f){ ctip.style.display = "none"; return; }
  ctip.textContent = `等高線 ${(+f.properties.elev).toFixed(0)} m`; ctip.style.display = "block";
  ctip.style.left = (e.point.x+14)+"px"; ctip.style.top = (e.point.y+12)+"px";
});

/* ============ 鍵盤與行動版 ============ */
document.addEventListener("keydown", e => {
  if(e.target.closest("input,textarea,select,.tabulator-editing")) return;
  if(e.key==="ArrowDown"){ e.preventDefault(); neighbor(1); } else if(e.key==="ArrowUp"){ e.preventDefault(); neighbor(-1); }
  else if(e.key==="n"||e.key==="N"){ neighbor(1,true); }
  else if(e.key==="Escape" && state.mode==="browse" && state.sel){ clearSel(); }
  else if(state.sel && /^[1-6]$/.test(e.key)){ const s = STATUS[+e.key-1]; const r = idx[state.sel.layer].get(state.sel.key); setField(state.sel.layer,state.sel.key,"status",r.status===s?"":s); }
});
$("#railBtn").onclick = () => $("#rail").classList.toggle("open");
renderInspector();
load();
