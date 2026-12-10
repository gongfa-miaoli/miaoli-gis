#!/usr/bin/env python3
"""龜山大陂圳系統（貓裏三汴圳）連通重建：西山圳、社寮岡圳、田寮圳及其上游、分線。
依據（優先序）：使用者已確認水路與補繪線 ＞ 通用電子地圖水系 ＞ OSM 水路 ＞ 1979 灌溉圖紅線 ＞ 路形 ＞ 地形。
拓撲：農田水利署苗栗管理處公告起迄點相接關係，加上文獻：
  龜山大陂圳在龜山頭分出田寮圳、維祥圳、西山圳（三汴）；西社幹線往北分出鐵路東側的田寮幹線圳、鐵路西側的社寮岡圳與西山圳。
  路形依據：西社幹線公告起點距中正路 12 m、迄點距中山路 13 m，中正路距文昌祠 29 m → 西社幹線沿中正路、中山路，經文昌祠前。
  田寮幹線（東線）：使用者補繪 DMX3DQTI6，起於田寮灌排圳公告起點，沿 OSM「嘉盛排水」至 OSM「田寮幹線」；東柵埤圳、牛角溝圳、劉屋埤圳、屯下埤圳公告起點皆在此線 17 m 內，視為其分線。
  田寮圳南苗段：OSM「田寮圳」（使用者已確認）南端距西社幹線起點 6 m，沿東側台地緣北行後跨鐵路接田寮灌排圳。
做法：由上游往下游推估，每條下游渠道的起點接到上游已推估的路線（最小成本連結），確保整個系統連通。
範圍：僅苗栗市市界內（市外段裁掉）。所有推估皆為「推測」。
用法：python -I scripts/13_guishan_system.py
"""
import json, shutil, warnings, glob
from pathlib import Path
import numpy as np, geopandas as gpd, pandas as pd
from rasterio import features
from rasterio.transform import from_origin
from skimage.graph import MCP_Geometric
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union, linemerge
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/gs.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
rd = lambda l: gpd.read_file(work, layer=l).to_crs(3826)
C = np.load("/tmp/cost.npz") if Path("/tmp/cost.npz").exists() else None
R = np.load(root / "data/clean/grid5m_red.npz"); x0 = float(R["x0"]); y1 = float(R["y1"]); res = 5.0
H, W = R["d"].shape; T = from_origin(x0, y1, res, res)
cost = C["cost"].copy(); dem = C["dem"]
def burn(geoms, buf):
    g = [x.buffer(buf) for x in geoms if x is not None and not x.is_empty]
    return features.rasterize(((x, 1) for x in g), out_shape=(H, W), transform=T, all_touched=True).astype(bool) if g else np.zeros((H, W), bool)
# ---- 使用者判讀 ----
ed = pd.concat([pd.read_csv(f) for f in sorted(glob.glob(str(root / "data/edits/*.csv")))]).drop_duplicates(["layer", "key", "field"], keep="last")
ed = ed[ed.field == "status"]
ww = rd("waterways"); ww["osm_id"] = ww["osm_id"].astype(str).str.replace(r"\.0$", "", regex=True)
ok_w = set(ed[(ed.layer == "waterways") & (ed.value == "已確認")].key.astype(str))
bad_w = set(ed[(ed.layer == "waterways") & ed.value.isin(["有誤", "排除"])].key.astype(str))
net = rd("canal_network")
ok_n = set(ed[(ed.layer == "canal_network") & (ed.value == "已確認")].key.astype(str))
bad_n = set(ed[(ed.layer == "canal_network") & ed.value.isin(["有誤", "排除"])].key.astype(str))
drawn = []
for f in glob.glob(str(root / "data/edits/*.geojson")):
    for ft in json.load(open(f, encoding="utf-8"))["features"]:
        drawn.append(gpd.GeoSeries([shape(ft["geometry"])], crs=4326).to_crs(3826).iloc[0])
user_ok = list(ww[ww.osm_id.isin(ok_w)].geometry) + list(net[net.nid.isin(ok_n)].geometry) + drawn
user_bad = list(ww[ww.osm_id.isin(bad_w)].geometry) + list(net[net.nid.isin(bad_n)].geometry)
ok_mask = burn(user_ok, 4); bad_mask = burn(user_bad, 3)
cost = np.where(bad_mask & ~ok_mask, np.maximum(cost, 3.0), cost)
cost = np.where(ok_mask, 0.02, cost)
print(f"使用者已確認水路 {len(ok_w)} 段、整合網 {len(ok_n)} 段、補繪 {len(drawn)} 條；標為有誤／排除 {len(user_bad)} 段")
# ---- 系統拓撲（上游 → 下游；parent=None 表示從公告起點開始） ----
P = {}
SYS = [  # (代號, 名稱, 公告序號, 起點, 迄點, 上游, 角色)
 ("intake", "龜山大陂圳導水路", "06IR00039", (230903, 2714228), (231178, 2714420), None, "導水路"),
 ("guishan", "龜山大陂圳", "06IR00034", (231178, 2714420), (231399, 2715645), "intake", "幹線"),
 ("xishe", "西社幹線（中正路、中山路段，經文昌祠前）", "06DA00126", (231399, 2715645), (231648, 2716652), "guishan", "三汴分線"),
 ("tianliao_up", "田寮圳（南苗段，龜山頭分出）", "", (231399, 2715645), (232398, 2717471), "guishan", "三汴分線"),
 ("weixiang", "維祥圳", "06DA00127", (231613, 2715487), (232788, 2716879), "guishan", "三汴分線"),
 ("toufen", "頭份圳", "06DA00125", (231613, 2715488), (231579, 2715835), "weixiang", "分線"),
 ("sishijia", "四十甲圳", "06DA00124", (232788, 2716879), (233069, 2717707), "weixiang", "分線"),
 ("xishan", "西山幹線（西山圳）", "06DA00128", (231648, 2716652), (230983, 2718352), "xishe", "三汴分線"),
 ("xishan_b", "西山支線", "06DA00222", (231590, 2716790), (231568, 2716893), "xishan", "支線"),
 ("sheliao", "社寮岡圳", "06DA00129", (231282, 2717139), (231529, 2719162), "xishan", "分線"),
 ("sheliao_b", "社寮岡支圳小排 1", "06DA00238", (231644, 2718020), (231575, 2718042), "sheliao", "支線"),
 ("tianliao", "田寮灌排圳（田寮圳北段）", "06IR00104", (232398, 2717471), (232208, 2719851), "tianliao_up", "分線"),
 ("tianliao_main", "田寮幹線（東線，使用者補繪 DMX3DQTI6）", "", (232397, 2717472), (234137, 2719632), "tianliao_up", "幹線"),
 ("dongzha", "東柵埤圳", "06IR00017", (233162, 2718503), (232874, 2719857), "tianliao_main", "分線"),
 ("niujiao", "牛角溝圳", "06IR00107", (233572, 2718832), (233701, 2719593), "tianliao_main", "分線"),
 ("liuwu", "劉屋埤圳", "06IR00108", (233500, 2718949), (233756, 2719066), "tianliao_main", "分線"),
 ("tunxia", "屯下埤圳", "06IR00109", (233864, 2719315), (233214, 2720031), "tianliao_main", "分線"),
 ("tianliao_d", "田寮灌排圳（下游排水段）", "06DA00002", (232208, 2719851), (231887, 2720183), "tianliao", "分線"),
 ("tianliao_e", "田寮東圳", "06DA00224", (232209, 2719014), (232525, 2720096), "tianliao", "分線"),
 ("tianliao_s", "田寮灌排圳支線", "06DA00223", (232315, 2718514), (232573, 2718918), "tianliao", "支線"),
 ("xishan_up9", "西山上圳小給 9", "06DA00027", (231284, 2719854), (231396, 2719886), "sheliao", "小給"),
]
rc = lambda x, y: (int((y1 - y) // res), int((x - x0) // res))
xy = lambda r, c: (x0 + (c + .5) * res, y1 - (r + .5) * res)
city = unary_union(rd("boundary").geometry)
roads = rd("roads")
corr_mask = burn(list(roads[roads["name"].isin(["中正路", "中山路"])].geometry), 14)
CORR = {"xishe": corr_mask}
def route(a, b, corr=None):
    c = cost if corr is None else np.where(corr, np.minimum(cost, 0.05), cost * 60)
    m = MCP_Geometric(c, fully_connected=True); m.find_costs([a], [b])
    return np.array(m.traceback(b))
def connect(start_rc, parent_cells):
    """由下游起點往上游路線找最小成本連結；回傳路徑（起於上游接點）。"""
    m = MCP_Geometric(cost, fully_connected=True)
    cum, _ = m.find_costs([start_rc])
    pc = np.array(parent_cells); k = np.argmin(cum[pc[:, 0], pc[:, 1]])
    end = tuple(pc[k]); path = np.array(m.traceback(end))[::-1]
    return path, float(cum[end])
rows, conns = [], []
for sid, name, code, s, e, parent, role in SYS:
    a, b = rc(*s), rc(*e)
    path = route(a, b, CORR.get(sid))
    link = None
    if parent and parent in P:
        pc = P[parent]["cells"]
        d = min(np.hypot(pc[:, 0] - a[0], pc[:, 1] - a[1])) * res
        if d > 8:                                  # 起點不在上游路線上：補一段推測連結
            lp, lc = connect(a, pc)
            link = lp
            conns.append(dict(sid=sid, name=f"{name}－上游接合段", code=code, role="推測連結", parent=parent,
                              length_m=round(len(lp) * res, 1), geometry=LineString([xy(*p) for p in lp]).simplify(2)))
    cells = path if link is None else np.vstack([link, path])
    P[sid] = {"cells": path}
    pr, pcc = path[:, 0], path[:, 1]
    z = dem[pr, pcc]
    g = LineString([xy(*p) for p in path]).simplify(2)
    rows.append(dict(sid=sid, name=name, code=code, role=role, parent=parent or "",
                     on_user=round(float(ok_mask[pr, pcc].mean()), 2), z_start=round(float(z[0]), 1), z_end=round(float(z[-1]), 1),
                     length_m=round(g.length, 1), geometry=g))
G = gpd.GeoDataFrame(rows + conns, crs=3826)
NM = {r[0]: r[1] for r in SYS}; G["parent"] = G["parent"].map(lambda k: NM.get(k, k))
G["geometry"] = G.geometry.intersection(city)
G = G[~G.is_empty].copy()
G["geometry"] = G.geometry.apply(lambda g: linemerge(g) if g.geom_type == "MultiLineString" else g)
G["length_m"] = G.length.round(1)
G["basis"] = np.where(G.role == "推測連結", "推測連結：依公告起點與上游路線以最小成本相接", "公告起迄點＋使用者確認＋電子地圖／OSM＋1979紅線＋路形地形")
G["conf"] = np.where(G.role == "推測連結", "推測", np.where(G.get("on_user", 0).fillna(0) >= .5, "高（多數段落經使用者確認）", "中"))
G["status"] = ""; G["gid"] = [f"S{i:03d}" for i in range(len(G))]
G.to_file(work, layer="guishan_system", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
# 連通檢查
U = unary_union(list(G.geometry.buffer(6)))
print(f"龜山大陂圳系統 {len(G)} 段（含推測連結 {len(conns)} 段），市界內總長 {G.length.sum()/1000:.2f} km；連通塊數 {len(U.geoms) if hasattr(U,'geoms') else 1}")
print(G.drop(columns="geometry")[["sid", "name", "role", "parent", "length_m", "on_user", "z_start", "z_end", "conf"]].to_string(index=False))
