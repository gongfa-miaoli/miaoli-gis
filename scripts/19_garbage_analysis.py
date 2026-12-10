#!/usr/bin/env python3
"""垃圾堆頭與垃圾車路線的關聯分析（苗栗市）。
輸入：18_garbage_stops.py 產出之清運點與行經路線（/tmp/garbage_*_stage1.gpkg）
證據分級：
  A 公所認定：市公所 115 年移動式監視器熱點（4 月公告 10 處、7 月公告 13 處）
  B 市民通報：市公所網站「環保通報」（108/09–115/11，546 筆）中屬垃圾棄置者，以地址定位，60 m 內合併
  C 新聞報導：玉清宮旁、民族路、模型飛機場高灘地、龜山橋下、舊台 13 線大坪頂（營建／大型廢棄物）
分析：
  1 服務可及性：道路網上各門牌至最近清運點的距離（多源最短路徑）；清運時段 15:20–21:15，週三、日停收
  2 堆頭對照：堆頭 vs 全市門牌（對照組）的最近清運點距離、是否位於行經路線上
  3 類型判讀：外來傾倒型、集中產生型、服務缺口型、沿線型
用法：python -I scripts/19_garbage_analysis.py
"""
import re, json, shutil, warnings, sys
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point, box
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy.stats import mannwhitneyu
warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parent))
from garbage_geocode import *
S = gpd.read_file("/tmp/garbage_stops_stage1.gpkg"); L = gpd.read_file("/tmp/garbage_routes_stage1.gpkg")
vil = gpd.read_file(work, layer="villages").to_crs(3826)
# ---------- 道路網（含步行可達的巷道） ----------
R0 = gpd.read_file(work, layer="roads").to_crs(3826)
R0 = R0[~R0.highway.isin(["proposed", "construction", "steps"])]
key = {}; xy = []; u = []; v = []; w = []
def nid(c):
    k = (round(c[0], 1), round(c[1], 1))
    if k not in key: key[k] = len(xy); xy.append(k)
    return key[k]
for g in R0.geometry:
    for line in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        cs = list(line.coords)
        for a, b in zip(cs[:-1], cs[1:]):
            i, j = nid(a), nid(b); d = float(np.hypot(a[0] - b[0], a[1] - b[1])); u += [i, j]; v += [j, i]; w += [d, d]
XY = np.array(xy); M = coo_matrix((w, (u, v)), shape=(len(XY), len(XY))).tocsr(); T = cKDTree(XY)
def snapd(pts):
    d, i = T.query(np.c_[[p.x for p in pts], [p.y for p in pts]]); return d, i
# 多源最短路徑：各節點至最近清運點
sd, si = snapd(list(S.geometry))
dist, pred, srcn = dijkstra(M, indices=np.unique(si), min_only=True, return_predecessors=True, limit=5000)
node2stop = {n: k for k, n in zip(S.index, si)}
def net_to_stop(pts):
    d0, n = snapd(pts); d = dist[n] + d0; s = [node2stop.get(srcn[k], None) if np.isfinite(dist[k]) else None for k in n]
    return d, s
# ---------- 早晨定點收運（市公所 113/05/16 公告） ----------
FIX = [("東區", "廣東同鄉會旁（復興路三段與玉維路口）", "06:40–06:45", ("inter", "復興路三段", "玉維路")),
       ("西區", "英才路文觀局前", "07:00–07:25", ("gz", "文化觀光局", "英才路")),
       ("西區", "縣府路青創指揮部前", "07:30–07:50", ("gz", "青創", "縣府路")),
       ("西區", "民族路巨蛋前", "07:55–08:20", ("gz", "巨蛋", "民族路")),
       ("南區", "新東街與復興路口", "06:50–07:00", ("inter", "新東街", "復興路一段")),
       ("南區", "苗栗地方法院前", "07:10–07:50", ("gz", "苗栗地方法院", "中正路")),
       ("北區", "玉清路縣府國宅前", "06:40–06:45", ("gz", "縣府國宅", "玉清路")),
       ("北區", "為公路與國華路口", "06:50–07:00", ("inter", "為公路", "國華路")),
       ("北區", "中華路北苗市場前", "07:10–07:50", ("addr", "中華路45號", None)),
       ("北區", "為公路148號（三媽臭臭鍋前）", "07:55–08:05", ("addr", "為公路148號", None))]
def gz_point(name, near_road=None):
    c = GZ[GZ.name.str.contains(name)]
    if near_road and road_geom(near_road) is not None and len(c):
        rg = road_geom(near_road); c = c.assign(d=c.geometry.map(lambda p: p.distance(rg))).sort_values("d")
    return (c.geometry.iloc[0], f"地名索引：{c.name.iloc[0]}") if len(c) else (None, "")
fx = []
for zone, name, t, spec in FIX:
    if spec[0] == "inter": p = inter(spec[1], spec[2]); how = "道路交點"
    elif spec[0] == "gz": p, how = gz_point(spec[1], spec[2])
    else: p, how, _, _ = geo_one(spec[1])
    if p is None and spec[0] == "gz": p = road_geom(spec[2]).centroid; how = "僅路名（待查）"
    fx.append(dict(xid=f"F{len(fx)+1:02d}", zone=zone, name=name, time=t, how=how, src="苗栗市公所清潔隊公告（113/05/16）", geometry=p))
FX = gpd.GeoDataFrame(fx, crs=3826)
# ---------- 堆頭證據 ----------
def lane_mouth(road, lane):
    c = dp[(dp.road == road) & (dp.lane == lane)]; rg = road_geom(road)
    if not len(c) or rg is None: return None
    pts = [Point(x, y) for x, y in zip(c.x, c.y)]; return min(pts, key=lambda p: p.distance(rg))
def door_near(road, ref):
    c = dp[dp.road == road]; pts = [Point(x, y) for x, y in zip(c.x, c.y)]; return min(pts, key=lambda p: p.distance(ref))
farm = geo_one("中正路611號")[0]
A = [("中正路黃昏市場", geo_one("中正路360號")[0], "門牌（中苗黃昏市場）"),
     ("中正路俊邦保全對面", None, "公開資料查無俊邦保全地址，未定位"),
     ("嘉新嘉盛活動中心", gz_point("嘉盛及嘉新社區活動中心")[0], "OSM：嘉盛及嘉新社區活動中心"),
     ("嘉新江屋伙房", None, "公開資料查無江屋伙房位置，未定位"),
     ("嘉盛東路橋頭", gz_point("東路橋")[0], "OSM：東路橋（嘉盛里）"),
     ("嘉盛街136巷口", lane_mouth("嘉盛街", "136"), "巷口門牌"),
     ("高苗三山社區88號路口", geo_one("三山88號")[0], "聚落門牌（三山 88 號）"),
     ("恭敬里活動中心", gz_point("恭敬社區活動中心")[0], "OSM：恭敬社區活動中心"),
     ("恭敬路76巷巷口", lane_mouth("恭敬路", "76"), "巷口門牌"),
     ("中正路949巷巷口", lane_mouth("中正路", "949"), "巷口門牌"),
     ("大埔街農會前", door_near("大埔街", farm) if farm is not None else None, "大埔街最接近市農會之門牌"),
     ("大坪頂舊道（南、北向）", gz_point("大坪頂")[0], "OSM：大坪頂（舊台 13 線一帶，位置概略）"),
     ("中正路1170巷內", door("中正路", "1170")[0], "巷中位點（115/04 首批名單，7 月名單改列 949 巷）")]
hs = []
for n, p, how in A:
    hs.append(dict(name=n, tier="A 公所認定", src="苗栗市公所移動式監視器熱點（115/04、115/07 公告）", n_reports=0, first="115", last="115",
                   wtype="家戶垃圾包", timewords="", how=how, geometry=p))
# B 市民通報
E = pd.read_csv(root / "data/raw/gov/garbage/mlcg_env_reports_20261201.csv", dtype=str).fillna("")
t = E.description
isg = (t.str.contains("垃圾|廢棄物|家具|床墊|沙發|雜物") & t.str.contains("棄置|亂丟|丟棄|傾倒|堆|放置|置放|丟|倒")) & ~t.str.contains("燃燒|露天燒|水溝|淤泥")
B = E[isg & ~E.location.str.contains("公館|西湖|頭屋|銅鑼|後龍|造橋|三義")].copy()
def kind(s):
    if re.search("廢土|磚|水泥|營建|裝潢|木板", s): return "營建／裝潢廢棄物"
    if re.search("家具|床墊|沙發|大型|櫃", s): return "大型廢棄物"
    return "家戶垃圾包"
TW = {"清晨／一早": "早上|清晨|一早|早晨|凌晨|上班前|一大早", "夜間": "晚上|半夜|深夜|夜間|夜裡", "假日／停收日": "假日|週日|星期日|禮拜天|週三|星期三|停收|颱風|連假", "長期反覆": "每天|長期|天天|經常|持續|多次|屢|一再|又"}
def tw(s): return "、".join(k for k, p in TW.items() if re.search(p, s))
def loc_clean(s):
    s = re.sub(r"^(360)?(苗栗縣)?苗栗市", "", s.translate(FW)); s = re.sub(r"[（(].*?[）)]", "", s); s = re.sub(r"\*", "0", s)
    return s.split("、")[0].split("及")[0].strip()
rows = []
for r in B.itertuples():
    s = loc_clean(r.location)
    s2 = re.sub(r"^\d+鄰", "", re.sub(r"^[^\d路街巷]{1,2}里", "", s))   # 先去掉里、鄰再比對門牌；失敗再用含里鄰的原字串
    p, how, conf, c = geo_one(s2)
    if p is None:
        p0, how0, conf0, c0 = geo_one(s)
        if p0 is not None or not c: p, how, conf, c = p0, how0, conf0, c0
    m = re.search(r"(\D{1,2}里)", s)
    if p is None and c and how == "候選":
        if m:
            vg = vil[vil.VILLNAME == m.group(1)]
            c2 = [x for x in c if len(vg) and vg.geometry.iloc[0].buffer(50).contains(x[0])]; c = c2 or c
        p, how = c[0]
    if p is None and how.startswith("僅路名") and c:
        rg = road_geom(c[0])
        if rg is not None:
            if m and len(vil[vil.VILLNAME == m.group(1)]):
                rg2 = rg.intersection(vil[vil.VILLNAME == m.group(1)].geometry.iloc[0]); rg = rg2 if not rg2.is_empty else rg
            p = rg.interpolate(0.5, normalized=True); how = f"僅路名（{c[0]}，取中點，概略）"
    rows.append(dict(loc=r.location, created=r.created, status=r.status, wtype=kind(r.description), timewords=tw(r.description), how=how, geometry=p))
BR = gpd.GeoDataFrame(rows, crs=3826)
print("B 市民通報（垃圾棄置類）", len(BR), "已定位", BR.geometry.notna().sum())
BR = BR[BR.geometry.notna() & BR.within(city.buffer(100))].reset_index(drop=True)
# 60 m 內合併為同一堆頭
lab = -np.ones(len(BR), int); k = 0
for i in range(len(BR)):
    if lab[i] >= 0: continue
    q = [i]; lab[i] = k
    while q:
        j = q.pop(); nb = BR.index[(BR.distance(BR.geometry[j]) < 60) & (lab < 0)]
        for n in nb: lab[n] = k; q.append(n)
    k += 1
BR["cl"] = lab
for cl, g in BR.groupby("cl"):
    yrs = sorted(g.created.str[:3])
    nm_ = g["loc"][~g["loc"].str.contains(r"\*")]; nm_ = nm_ if len(nm_) else g["loc"]
    hs.append(dict(name=nm_.value_counts().index[0][:40].replace("苗栗縣", "").replace("苗栗市", ""), tier="B 市民通報", src="苗栗市公所網站「環保通報」",
                   n_reports=len(g), first=g.created.min(), last=g.created.max(), wtype=g.wtype.value_counts().index[0],
                   timewords="、".join(sorted({x for s in g.timewords for x in s.split("、") if x})), how=g.how.iloc[0],
                   geometry=Point(g.geometry.x.mean(), g.geometry.y.mean())))
# C 新聞
C = [("玉清宮旁（為民街車庫旁）", gz_point("玉清宮")[0], "大型廢棄物", "中央社、自由時報、聯合報（2024-05）", "113"),
     ("民族路段（垃圾包堆頭）", geo_one("民族路159巷3號")[0], "家戶垃圾包", "自由時報（2025-12）；環保通報同址", "114"),
     ("模型飛機場旁高灘地", gz_point("苗栗模型飛機場")[0], "營建／裝潢廢棄物", "公視（苗栗分局查獲）", ""),
     ("龜山橋下", gz_point("龜山橋")[0], "營建／裝潢廢棄物", "公視（苗栗分局查獲）", ""),
     ("舊台13線大坪頂路段", gz_point("大坪頂")[0], "營建／裝潢廢棄物", "匯流新聞網（2025-11）", "114")]
for n, p, wt, src, y in C:
    hs.append(dict(name=n, tier="C 新聞報導", src=src, n_reports=0, first=y, last=y, wtype=wt, timewords="", how="地名索引", geometry=p))
HS = gpd.GeoDataFrame(hs, crs=3826)
unloc = HS[HS.geometry.isna()][["name", "tier", "how"]]
HS = HS[HS.geometry.notna()].reset_index(drop=True)
# ---------- 指標 ----------
dnet, sidx = net_to_stop(list(HS.geometry))
HS["d_stop_m"] = np.round(dnet).astype(float)
HS["near_stop"] = [S.loc[k, "stop"] if k is not None else "" for k in sidx]
HS["near_route"] = [f"路線{S.loc[k,'rno']}" if k is not None else "" for k in sidx]
HS["stop_time"] = [S.loc[k, "time"] if k is not None else "" for k in sidx]
HS["d_route_m"] = [round(L.distance(p).min()) for p in HS.geometry]
HS["routes_50m"] = [len(set(L[L.distance(p) < 50].rno)) for p in HS.geometry]
HS["d_fixed_m"] = [round(FX.distance(p).min()) for p in HS.geometry]
mk = gpd.read_file(work, layer="life_cook").to_crs(3826); mk = mk[mk.ltype.str.contains("市場")]
HS["d_market_m"] = [round(mk.distance(p).min()) for p in HS.geometry]
dpp = gpd.GeoSeries([Point(x, y) for x, y in zip(dp.x, dp.y)], crs=3826)
TD = cKDTree(np.c_[dp.x, dp.y])
HS["units_100m"] = [len(TD.query_ball_point([p.x, p.y], 100)) for p in HS.geometry]
def cls(r):
    if r.wtype == "營建／裝潢廢棄物" or (r.units_100m < 15 and r.d_route_m > 80): return "外來傾倒型"
    if r.d_market_m < 120: return "集中產生型（市場）"
    if r.d_route_m > 50 or r.d_stop_m > 200: return "服務缺口型"
    return "沿線型"
HS["htype"] = HS.apply(cls, axis=1)
HS["hid"] = [f"H{i:03d}" for i in range(len(HS))]
HS["status"] = ""; HS["note"] = ""
# ---------- 對照組：全市門牌 ----------
du = dp.drop_duplicates(subset=["road", "lane", "alley", "num", "area"]).copy()   # 以建物（門牌號）為單位，排除同號不同樓層
dctl, sctl = net_to_stop([Point(x, y) for x, y in zip(du.x, du.y)])
du["d_stop"] = dctl
du["t_stop"] = [S.loc[k, "tmin"] if k is not None else np.nan for k in sctl]
TF = cKDTree(np.c_[FX.geometry.x, FX.geometry.y]); du["d_fixed"] = TF.query(np.c_[du.x, du.y])[0]
HS["t_stop"] = [S.loc[k, "tmin"] if k is not None else np.nan for k in sidx]
LU = L.union_all()
du["d_route"] = [LU.distance(Point(x, y)) for x, y in zip(du.x, du.y)]
hb = HS[HS.tier != "C 新聞報導"]
mw = mannwhitneyu(hb.d_stop_m, du.d_stop[np.isfinite(du.d_stop)], alternative="two-sided")
stat = dict(
    n_doorplate_bldg=int(len(du)),
    ctl_d_stop_median=round(float(np.nanmedian(du.d_stop))), ctl_on_route_pct=round(float((du.d_route < 30).mean() * 100), 1),
    ctl_far150_pct=round(float((du.d_stop > 150).mean() * 100), 1), ctl_far300_pct=round(float((du.d_stop > 300).mean() * 100), 1),
    hs_d_stop_median=round(float(hb.d_stop_m.median())), hs_on_route_pct=round(float((hb.d_route_m < 30).mean() * 100), 1),
    hs_far150_pct=round(float((hb.d_stop_m > 150).mean() * 100), 1), mw_p=float(mw.pvalue), n_hs=int(len(hb)),
    ctl_early_pct=round(float((du.t_stop < 17.5 * 60).mean() * 100), 1), hs_early_pct=round(float((hb.t_stop < 17.5 * 60).mean() * 100), 1),
    ctl_fixed400_pct=round(float((du.d_fixed < 400).mean() * 100), 1), hs_fixed400_pct=round(float((hb.d_fixed_m < 400).mean() * 100), 1),
    hs_b_weighted_early_pct=round(float(np.average(hb.t_stop < 17.5 * 60, weights=np.maximum(hb.n_reports, 1)) * 100), 1),
    hs_b_weighted_onroute_pct=round(float(np.average(hb.d_route_m < 30, weights=np.maximum(hb.n_reports, 1)) * 100), 1))
# ---------- 服務缺口網格（100 m） ----------
x0, y0, x1, y1 = city.bounds; cells = []
du["cx"] = ((du.x - x0) // 100).astype(int); du["cy"] = ((du.y - y0) // 100).astype(int)
for (cx, cy), g in du.groupby(["cx", "cy"]):
    if len(g) < 3: continue
    dd = g.d_stop[np.isfinite(g.d_stop)]
    cells.append(dict(bldg=len(g), d_med=round(float(dd.median())) if len(dd) else 9999, far_pct=round(float((g.d_stop > 150).mean() * 100)),
                      geometry=box(x0 + cx * 100, y0 + cy * 100, x0 + cx * 100 + 100, y0 + cy * 100 + 100)))
GG = gpd.GeoDataFrame(cells, crs=3826); GG = GG[GG.intersects(city)].reset_index(drop=True); GG["gid"] = [f"G{i:04d}" for i in range(len(GG))]
# 各里
vs = []
for v_ in vil.itertuples():
    g = du[du.geometry.within(v_.geometry)] if "geometry" in du else None
for v_ in vil.itertuples():
    m = np.array([v_.geometry.contains(Point(x, y)) for x, y in zip(du.x, du.y)])
    g = du[m]
    if not len(g): continue
    h = HS[HS.within(v_.geometry)]
    vs.append(dict(village=v_.VILLNAME, bldg=int(len(g)), d_med=round(float(np.nanmedian(g.d_stop))), far150=round(float((g.d_stop > 150).mean() * 100), 1),
                   hs=int(len(h)), hs_reports=int(h.n_reports.sum()), hsA=int((h.tier == "A 公所認定").sum())))
# ---------- 輸出 ----------
S2 = S.copy(); S2["status"] = ""; S2["note"] = ""
S2 = S2[["sid", "route", "rno", "seq", "stop", "time", "garbage_days", "how", "conf", "qc", "src", "status", "note", "geometry"]]
L2 = L.copy(); L2["lid"] = L2.seg; L2["status"] = ""; L2["note"] = ""
FX["status"] = ""; FX["note"] = ""; GG["status"] = ""; GG["note"] = ""
for name, g in [("garbage_stops", S2), ("garbage_routes", L2), ("garbage_fixed", FX), ("garbage_hotspots", HS), ("garbage_gap", GG)]:
    g.to_file(work, layer=name, driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
HS.drop(columns="geometry").to_csv(root / "data/clean/garbage_hotspots_20261201.csv", index=False, encoding="utf-8-sig")
BR["x"] = BR.geometry.x.round(1); BR["y"] = BR.geometry.y.round(1)
BR.drop(columns="geometry").to_csv(root / "data/clean/garbage_reports_geocoded_20261201.csv", index=False, encoding="utf-8-sig")
summ = dict(generated="2026-12-01（Asia/Taipei, UTC+8）", stats=stat,
            routes=L.groupby("rno").agg(km=("length_m", lambda x: round(x.sum() / 1000, 1)), t0=("t0", "min"), t1=("t1", "max"), src=("src", "first")).reset_index().to_dict("records"),
            n_stops=int(len(S)), stop_conf=S.conf.value_counts().to_dict(),
            hs_by_tier=HS.tier.value_counts().to_dict(), hs_by_type=HS.htype.value_counts().to_dict(),
            hs_by_wtype=HS.wtype.value_counts().to_dict(), unlocated=unloc.to_dict("records"),
            b_reports=int(len(BR)), b_clusters=int(BR.cl.nunique()), b_timewords={k: int(BR.timewords.str.contains(k).sum()) for k in TW},
            b_by_year=BR.created.str[:3].value_counts().sort_index().to_dict(),
            top_hotspots=HS.sort_values("n_reports", ascending=False).head(12)[["hid", "name", "n_reports", "first", "last", "htype", "d_stop_m", "near_route", "stop_time"]].to_dict("records"),
            villages=sorted(vs, key=lambda d: -d["hs_reports"] - 3 * d["hsA"]))
tmp = Path("/tmp/garbage_summary.json"); tmp.write_text(json.dumps(summ, ensure_ascii=False, indent=1, default=str)); shutil.copyfile(tmp, root / "web/data/garbage_summary.json")
print(json.dumps({k: summ[k] for k in ["stats", "hs_by_tier", "hs_by_type", "hs_by_wtype", "b_reports", "b_clusters", "b_timewords", "b_by_year", "unlocated"]}, ensure_ascii=False, indent=1, default=str))
print(HS[["hid", "tier", "name", "n_reports", "wtype", "htype", "d_stop_m", "d_route_m", "near_route", "stop_time", "d_market_m", "units_100m", "how"]].to_string())
