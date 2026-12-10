#!/usr/bin/env python3
"""等時圈資料：OSM 道路 → 路網（節點、邊、道路等級、單行）＋ 設施接入點 ＋ 村里人口面。
路網節點以共用頂點（OSM 交叉口節點）相接，座標四捨五入至 0.5 m。
設施接入點：面狀設施取範圍內與外推 15 m 的可通行節點；點狀設施取 200 m 內最近的可通行節點（依交通方式分別計算）。
交通方式可通行規則與速度寫在前端 web/iso.js（MODES），此處只依道路等級判斷各方式可否通行以計算接入點。
輸出：web/data/iso_graph.json、web/data/iso_sources.json、web/data/villages.geojson
用法：python -I scripts/15_isochrone_data.py
"""
import json, shutil, warnings
from pathlib import Path
import numpy as np, geopandas as gpd, pandas as pd
from scipy.spatial import cKDTree
from shapely.geometry import Point
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
src = Path("/tmp/iso.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", src)
rd = lambda l: gpd.read_file(src, layer=l).to_crs(3826)
CLS = ["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
       "unclassified", "residential", "living_street", "service", "track", "pedestrian", "footway", "path", "cycleway", "steps"]
# 各方式可通行的道路等級（速度另在前端設定）
ACCESS = {
  "walk":    set(CLS) - {"trunk", "trunk_link"},
  "bike":    set(CLS) - {"trunk", "trunk_link", "steps"},
  "scooter": {"primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service", "track"},
  "car":     {"trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service", "track"},
}
r = rd("roads"); r = r[r.highway.isin(CLS)].explode(index_parts=False)
r = r[r.geom_type == "LineString"]
key = lambda x, y: (round(x * 2), round(y * 2))
nid, XY, E = {}, [], []
def node(x, y):
    k = key(x, y)
    if k not in nid: nid[k] = len(XY); XY.append((x, y))
    return nid[k]
for row in r.itertuples():
    cs = list(row.geometry.coords); c = CLS.index(row.highway)
    ow = 1 if row.oneway == "yes" else (-1 if row.oneway == "-1" else 0)
    ms = int(row.maxspeed) if isinstance(row.maxspeed, str) and row.maxspeed.isdigit() else 0
    for (x1, y1), (x2, y2) in zip(cs[:-1], cs[1:]):
        u, v = node(x1, y1), node(x2, y2)
        if u == v: continue
        E.append((u, v, int(round(np.hypot(x2 - x1, y2 - y1) * 10)), c, ow, ms))
XY = np.array(XY)
ll = gpd.GeoSeries(gpd.points_from_xy(XY[:, 0], XY[:, 1]), crs=3826).to_crs(4326)
E = np.array(E, dtype=np.int64)
graph = {"cls": CLS, "nodes": np.round(np.c_[ll.x, ll.y], 6).ravel().tolist(),
         "u": E[:, 0].tolist(), "v": E[:, 1].tolist(), "len_dm": E[:, 2].tolist(), "c": E[:, 3].tolist(), "ow": E[:, 4].tolist(), "ms": E[:, 5].tolist()}
out = root / "web/data"; (out / "iso_graph.json").write_text(json.dumps(graph, separators=(",", ":")), encoding="utf-8")
# 各方式可通行節點
mode_nodes = {}
for m, acc in ACCESS.items():
    ok = np.isin(E[:, 3], [CLS.index(k) for k in acc])
    ns = np.unique(np.r_[E[ok, 0], E[ok, 1]]); mode_nodes[m] = (ns, cKDTree(XY[ns]))
def access(geom):
    res = {}
    for m, (ns, tree) in mode_nodes.items():
        if geom.geom_type in ("Polygon", "MultiPolygon"):
            area = geom.buffer(15); pts = XY[ns]
            minx, miny, maxx, maxy = area.bounds
            cand = ns[(pts[:, 0] >= minx) & (pts[:, 0] <= maxx) & (pts[:, 1] >= miny) & (pts[:, 1] <= maxy)]
            inside = [int(n) for n in cand if area.contains(Point(XY[n]))]
            if not inside:
                d, i = tree.query(geom.representative_point().coords[0]); inside = [int(ns[i])] if d < 300 else []
            res[m] = inside[:40]
        else:
            d, i = tree.query(geom.coords[0]); res[m] = [int(ns[i])] if d < 200 else []
    return res
S = []
def add(layer, df, kind_fn, name_fn):
    for row in df.itertuples():
        a = access(row.geometry)
        if not any(a.values()): continue
        c = row.geometry.representative_point(); lo, la = gpd.GeoSeries([c], crs=3826).to_crs(4326).iloc[0].coords[0]
        S.append({"layer": layer, "key": str(row.osm_id).replace(".0", ""), "name": name_fn(row), "kind": kind_fn(row), "lon": round(lo, 6), "lat": round(la, 6), "a": a})
pa = rd("parks_audit")
add("parks_audit", pa, lambda r: "綠地型公園" if r.green_type == "綠地型" else ("廣場" if r.category == "廣場" else "公園"), lambda r: r.name or r.category)
sp = rd("sports")
add("sports", sp, lambda r: "運動設施", lambda r: r.name or r._asdict().get("class") or "運動設施")
po = rd("pois")
def school(r):
    n = r.name or ""
    if r.sub == "kindergarten" or "幼兒園" in n: return "幼兒園"
    if r.sub == "university": return "大專院校"
    if "國小" in n or "國民小學" in n: return "國小"
    if "國中" in n or "國民中學" in n: return "國中"
    if "高中" in n or "高級" in n or "高工" in n or "高商" in n or "農工" in n: return "高中職"
    return "其他學校"
add("pois", po[po.cat == "教育"], school, lambda r: r.name or "學校")
for cat in ["醫療", "社區福利", "文化藝文", "行政治安", "交通"]:
    sub = po[po.cat == cat]
    if cat == "交通": sub = sub[sub["sub"].isin(["公車站", "bus_stop", "火車站", "station"])]
    add("pois", sub, lambda r, c=cat: c if c != "交通" else ("火車站" if r.sub in ("火車站", "station") else "公車站"), lambda r: r.name or r.sub or "")
LIFE = {"土地公廟（角頭／庄）": "土地公廟", "街市大廟（區域信仰中心）": "地方公廟與大廟", "地方公廟（登記寺廟）": "地方公廟與大廟",
        "傳統市場（公有）": "傳統市場", "傳統市場（民有）": "傳統市場", "傳統市場（攤販集中場）": "傳統市場", "黃昏市場": "黃昏市場",
        "連鎖超市": "連鎖超市（全聯）", "量販店與大型超市": "量販與社區超市", "社區型小超市": "量販與社區超市",
        "國際連鎖速食": "國際連鎖速食", "本土連鎖速食與早餐": "本土連鎖速食與早餐", "餐廳": "餐廳", "便利商店": "便利商店"}
for lay in ["life_faith", "life_cook", "life_eatout", "life_convenience"]:
    d = rd(lay); d = d[d["ltype"].isin(LIFE)].copy(); d["osm_id"] = d["lid"]
    add(lay, d, lambda r: LIFE[r.ltype], lambda r: r.name or r.ltype)
(out / "iso_sources.json").write_text(json.dumps(S, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
v = rd("villages")[["VILLNAME", "pop", "households", "geometry"]].copy()
v["geometry"] = v.simplify(3); v.to_crs(4326).to_file("/tmp/villages.geojson", driver="GeoJSON"); shutil.copyfile("/tmp/villages.geojson", out / "villages.geojson")   # 掛載資料夾不能刪檔，先寫到 /tmp
print(f"路網：節點 {len(XY):,}、邊 {len(E):,}；各方式可通行節點：" + "、".join(f"{m} {len(n[0]):,}" for m, n in mode_nodes.items()))
print("設施來源：", pd.Series([s["kind"] for s in S]).value_counts().to_dict())
for f in ["iso_graph.json", "iso_sources.json", "villages.geojson"]: print(f, round((out / f).stat().st_size / 1024), "KB")
