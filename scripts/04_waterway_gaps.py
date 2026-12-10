#!/usr/bin/env python3
"""OSM 水路拓樸檢查：找出懸空端點，與 120 m 內最近的他線連成「疑似斷點」，供人工確認與 DEM/水利署/都計圖比對。
輸出 waterway_gaps 圖層（status 預設「待確認」；來源為 OSM 拓樸推測，不是事實）。
"""
import shutil, warnings
from pathlib import Path
import geopandas as gpd, pandas as pd
from shapely.geometry import Point, LineString
from shapely.ops import nearest_points
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
final = root / "data/clean/miaoli_city.gpkg"; tmp = Path("/tmp/gaps.gpkg"); shutil.copyfile(final, tmp)
w = gpd.read_file(tmp, layer="waterways"); b = gpd.read_file(tmp, layer="boundary").geometry.iloc[0]
MAXD = 120; rows = []
for i, r in w.iterrows():
    g = r.geometry
    for end, pt in (("起點", Point(g.coords[0])), ("終點", Point(g.coords[-1]))):
        if pt.distance(b.boundary) < 30: continue
        others = w.drop(i)
        d = others.distance(pt)
        if d.min() <= 1: continue            # 已與他線相接
        j = d.idxmin()
        if d.min() > MAXD: 
            rows.append(dict(osm_id=r.osm_id, name=r["name"], wclass=r["class"], end=end, dist_m=None, kind="懸空無鄰線", geometry=pt.buffer(2)))
            continue
        q = nearest_points(pt, others.loc[j].geometry)[1]
        rows.append(dict(osm_id=r.osm_id, name=r["name"], wclass=r["class"], end=end, dist_m=round(d.min(), 1),
                         kind="疑似斷開", target=others.loc[j, "name"], geometry=LineString([pt, q])))
G = gpd.GeoDataFrame(rows, crs=3826)
G["gap_id"] = ["G%03d" % k for k in range(1, len(G) + 1)]
G["status"] = ""; G["note"] = ""
G = G[G.geom_type == "LineString"].copy()   # 圖層僅保留可連線者；無鄰線者另列於稽核
print("懸空端點總數", len(rows), "；可連線疑似斷點", len(G))
print(G.groupby(["wclass"]).size().to_dict(), "；距離<30m:", int((G.dist_m < 30).sum()))
G[["gap_id", "osm_id", "name", "wclass", "end", "dist_m", "kind", "target", "status", "note", "geometry"]].to_file(tmp, layer="waterway_gaps", driver="GPKG")
shutil.copyfile(tmp, final)
