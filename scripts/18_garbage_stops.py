#!/usr/bin/env python3
"""垃圾車停靠點定位（苗栗市 14 條路線、690 站）。
資料：環境部「全國垃圾車清運路線查詢網」（hwms.moenv.gov.tw，115/11/19 更新）；市公所定點收運時間表（113/05/16 公告）。
定位順序（逐站記錄 how 與 conf）：
  1 門牌：路＋（巷）＋號 → 苗栗縣門牌座標；路＋巷（＋弄）→ 該巷門牌中位點；里＋鄰 → 該鄰門牌中位點
  2 路口：「A路B街」「A與B路口」→ OSM 道路交點
  3 地名索引：OSM 具名地物、稅籍登記店名（以地址定位）、寺廟登記、生活圈設施；多個候選時取最接近前後已定位站者
  4 僅路名：取該路上最接近前後已定位站的點
  5 內插：依表定時間在前後已定位站之間內插（conf=低）
自檢：相鄰站推算車速 > 40 km/h、與前後站皆相距 > 1.2 km 者標記待查。
用法：python -I scripts/18_garbage_stops.py
"""
import re, json, shutil, warnings, csv
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point, LineString
from shapely.ops import unary_union, nearest_points
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/garb.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = gpd.read_file(work, layer="boundary").to_crs(3826).geometry.iloc[0]
import sys; sys.path.insert(0, str(Path(__file__).resolve().parent))
from garbage_geocode import *   # 門牌、路口、地名索引、聚落定位（共用模組）
# ---------- 主流程 ----------
# 樂圾通（市公所清潔隊 GPS 系統，網頁版 gup.com.tw）為主：13 條路線、以門牌地址標示清運點；路線六車輛無資料，改用環境部查詢網
ZH_N = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "十一": 11, "十二": 12, "十三": 13, "十四": 14}
G0 = pd.read_csv(root / "data/raw/gov/garbage/gup_miaoli_city_stops_20261201.csv", dtype=str)
G0["rno"] = G0.route.str.replace("路線", "").map(ZH_N); G0["src"] = "樂圾通（gup.com.tw）"; G0["garbage_days"] = G0.days
W0 = pd.read_csv(root / "data/raw/gov/garbage/hwms_miaoli_city_routes_20261201_all.csv", dtype=str)
W0["rno"] = W0.route.str.extract(r"(\d+)").astype(int); W0 = W0[~W0.rno.isin(G0.rno.unique())].copy(); W0["src"] = "環境部全國垃圾車清運路線查詢網"
H = pd.concat([G0[["rno", "car", "seq", "stop", "time", "garbage_days", "src"]], W0[["rno", "car", "seq", "stop", "time", "garbage_days", "src"]]], ignore_index=True)
H["stop"] = H.stop.str.replace(r"^(苗栗縣)?苗?栗市", "", regex=True).str.replace("新莊街", "新庄街"); H["seq"] = H.seq.astype(int)
H["route"] = "清運路線" + H.rno.astype(str)
H["tmin"] = H.time.map(lambda t: int(t[:2]) * 60 + int(t[3:5]) if isinstance(t, str) and re.match(r"\d\d:\d\d", t) else np.nan)
H = H.sort_values(["rno", "seq"]).reset_index(drop=True)
# 人工判讀（來源地址誤植或順序異常）：值為替代地址；None 表示改以前後站內插
MANUAL = {"站前4號統聯客運": "為公路1號", "國華路4-3號": None, "新庄街16號": None}
def geo_m(s):
    if s in MANUAL:
        return geo_one(MANUAL[s]) if MANUAL[s] else (None, "人工判讀：地址疑誤植，改內插", "", [])
    return geo_one(s)
res = [geo_m(s) for s in H.stop]
H["geometry"] = [r[0] for r in res]; H["how"] = [r[1] for r in res]; H["conf"] = [r[2] for r in res]; H["_c"] = [r[3] for r in res]
def anchor(i):
    g = H[(H.rno == H.loc[i, "rno"]) & H.geometry.notna() & ((H.seq - H.loc[i, "seq"]).abs() <= 4) & (H.index != i)]
    return Point(np.median([p.x for p in g.geometry]), np.median([p.y for p in g.geometry])) if len(g) else None
for it in range(3):
    for i in H.index[H.geometry.isna()]:
        a = anchor(i); c = H.at[i, "_c"]
        if H.at[i, "how"] == "候選" and c:
            if a is None:
                if it < 2: continue
                # 無錨點：取候選中最靠近該路線所有已定位站中位數者
                g = H[(H.rno == H.at[i, "rno"]) & H.geometry.notna()]
                a = Point(np.median([p.x for p in g.geometry]), np.median([p.y for p in g.geometry])) if len(g) else city.centroid
            best = min(c, key=lambda pc: pc[0].distance(a)); d = best[0].distance(a)
            if d < 2500: H.at[i, "geometry"] = best[0]; H.at[i, "how"] = best[1]; H.at[i, "conf"] = "中" if d < 800 else "低"
        elif H.at[i, "how"] == "僅路名" and c and a is not None:
            g = road_geom(c[0])
            if g is not None: H.at[i, "geometry"] = nearest_points(g, a)[0]; H.at[i, "how"] = f"僅路名（{c[0]}，取近前後站處）"; H.at[i, "conf"] = "低"
# 內插
for rno, g in H.groupby("rno"):
    idx = list(g.index)
    for k, i in enumerate(idx):
        if H.at[i, "geometry"] is not None: continue
        prv = next((j for j in reversed(idx[:k]) if H.at[j, "geometry"] is not None and H.at[j, "how"] != "內插"), None)
        nxt = next((j for j in idx[k + 1:] if H.at[j, "geometry"] is not None and H.at[j, "how"] != "內插"), None)
        if prv is None and nxt is None: continue
        if prv is None or nxt is None: p = H.at[prv if prv is not None else nxt, "geometry"]; f = 0
        else:
            t0, t1, t = H.at[prv, "tmin"], H.at[nxt, "tmin"], H.at[i, "tmin"]
            f = (t - t0) / (t1 - t0) if t1 and t1 > t0 and not np.isnan(t) else 0.5
            a, b = H.at[prv, "geometry"], H.at[nxt, "geometry"]; p = Point(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)
        H.at[i, "geometry"] = p; H.at[i, "how"] = "內插"; H.at[i, "conf"] = "低"
# 自檢
H["qc"] = ""
for rno, g in H.groupby("rno"):
    idx = list(g.index)
    for k, i in enumerate(idx):
        p = H.at[i, "geometry"]
        if p is None: H.at[i, "qc"] = "無法定位"; continue
        if not city.buffer(200).contains(p): H.at[i, "qc"] += "市界外；"
        nb = [j for j in idx[max(0, k - 1):k + 2] if j != i and H.at[j, "geometry"] is not None]
        ds = [p.distance(H.at[j, "geometry"]) for j in nb]
        if ds and min(ds) > 1200: H.at[i, "qc"] += f"與前後站皆距 {min(ds):.0f} m 以上；"
        for j in nb:
            dt = abs(H.at[i, "tmin"] - H.at[j, "tmin"]) if not np.isnan(H.at[i, "tmin"]) else np.nan
            d = p.distance(H.at[j, "geometry"])
            if not np.isnan(dt) and d > 300 and d / max(dt, 0.5) * 60 / 1000 > 50: H.at[i, "qc"] += f"相鄰站推算車速 {d/max(dt,.5)*.06:.0f} km/h；"; break
S = gpd.GeoDataFrame(H.drop(columns=["_c"]), geometry="geometry", crs=3826)
S["sid"] = [f"R{r:02d}-{s:02d}" for r, s in zip(S.rno, S.seq)]
S.to_file("/tmp/garbage_stops_stage1.gpkg", driver="GPKG")
# ---------- 行經路線：相鄰清運點之間在道路網上取最短路徑 ----------
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
R0 = gpd.read_file(work, layer="roads").to_crs(3826)
R0 = R0[~R0.highway.isin(["footway", "path", "steps", "cycleway", "pedestrian", "track", "bridleway", "corridor", "proposed", "construction"])]
key = {}; xy = []; u = []; v = []; w = []
def nid(c):
    k = (round(c[0], 1), round(c[1], 1))
    if k not in key: key[k] = len(xy); xy.append(k)
    return key[k]
for g in R0.geometry:
    for line in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        cs = list(line.coords)
        for a, b in zip(cs[:-1], cs[1:]):
            i, j = nid(a), nid(b); d = float(np.hypot(a[0] - b[0], a[1] - b[1]))
            u += [i, j]; v += [j, i]; w += [d, d]
XY = np.array(xy); N = len(XY)
M = coo_matrix((w, (u, v)), shape=(N, N)).tocsr()
from scipy.spatial import cKDTree
T = cKDTree(XY)
def snap(p): return int(T.query([p.x, p.y])[1])
lines = []
for rno, g in S.sort_values(["rno", "seq"]).groupby("rno"):
    g = g[g.geometry.notna()]
    pts = list(g.itertuples())
    for a, b in zip(pts[:-1], pts[1:]):
        ia, ib = snap(a.geometry), snap(b.geometry)
        if ia == ib: continue
        dist, pred = dijkstra(M, indices=ia, return_predecessors=True, limit=6000)
        if np.isinf(dist[ib]): continue
        path = [ib]
        while path[-1] != ia: path.append(pred[path[-1]])
        geom = LineString(XY[path[::-1]])
        conf = "高" if (a.conf == "高" and b.conf == "高") else ("低" if "低" in (a.conf, b.conf) else "中")
        straight = a.geometry.distance(b.geometry)
        lines.append(dict(rno=rno, route=f"清運路線{rno}", seg=f"R{rno:02d}-{a.seq:02d}-{b.seq:02d}", t0=a.time, t1=b.time, tmin0=a.tmin,
                          length_m=round(geom.length), detour=round(geom.length / max(straight, 1), 2), conf=conf, src=a.src, geometry=geom))
L = gpd.GeoDataFrame(lines, crs=3826)
L.to_file("/tmp/garbage_routes_stage1.gpkg", driver="GPKG")
print("路段", len(L), "總長 km", round(L.length_m.sum() / 1000, 1))
print(L.groupby("rno").agg(km=("length_m", lambda x: round(x.sum() / 1000, 1)), n=("seg", "size"), hi=("conf", lambda x: (x == "高").mean().round(2))).to_string())
print("繞行比 > 3 的路段", (L.detour > 3).sum())
print(S.how.str.replace(r"（.*", "", regex=True).value_counts().to_string())
print(S.conf.value_counts().to_string())
print("待查", (S.qc != "").sum())
print(S[S.qc != ""][["sid", "stop", "time", "how", "qc"]].to_string())
