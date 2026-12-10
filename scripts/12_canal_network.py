#!/usr/bin/env python3
"""苗栗市市界內水圳整合網：OSM 水路 ＋ 通用電子地圖水系（OSM 缺漏者）＋ 公告渠道推估段（兩者皆無者）。
每段標示來源與渠道名稱（取重疊的公告渠道推估路線），狀態：OSM 既有／電子地圖待確認／推估推測。
輸出 GPKG 圖層 canal_network。用法：python -I scripts/12_canal_network.py
"""
import shutil, warnings
from pathlib import Path
import geopandas as gpd, pandas as pd
from shapely.ops import unary_union
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/net.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
rd = lambda l: gpd.read_file(work, layer=l).to_crs(3826)
city = unary_union(rd("boundary").geometry)
def parts(g):
    g = g.explode(index_parts=False)
    return g[g.geom_type == "LineString"]
ww = rd("waterways"); ww = ww[ww["class"] != "河川"]
osm = parts(gpd.GeoDataFrame(ww[["osm_id", "name", "class"]], geometry=ww.geometry.intersection(city), crs=3826))
osm = osm[~osm.is_empty]
em = rd("emap_waterlines"); em["geometry"] = em.geometry.intersection(city).difference(unary_union(osm.geometry).buffer(6))
em = parts(em[~em.is_empty]); em = em[em.length >= 20]
rt = rd("canal_routes"); cover = unary_union(list(osm.geometry) + list(em.geometry)).buffer(6)
rt2 = rt.copy(); rt2["geometry"] = rt.geometry.intersection(city).difference(cover)
rt2 = parts(rt2[~rt2.is_empty]); rt2 = rt2[rt2.length >= 20]
def route_name(geom):
    best, bl = "", 0
    for r in rt.itertuples():
        if r.geometry.distance(geom) > 8: continue
        l = geom.intersection(r.geometry.buffer(8)).length
        if l > bl: best, bl = r.name, l
    return best if bl >= 0.6 * geom.length else ""
rows = []
for r in osm.itertuples():
    rows.append(dict(src="OSM", name=r.name or route_name(r.geometry), osm_name=r.name or "", wclass=r._3, rid="", basis="既有圖資", status="", geometry=r.geometry))
for r in em.itertuples():
    rows.append(dict(src="電子地圖", name=route_name(r.geometry), osm_name="", wclass="", rid="", basis="電子地圖水系，OSM缺漏", status="", geometry=r.geometry))
for r in rt2.itertuples():
    rows.append(dict(src="推估", name=r.name, osm_name="", wclass="", rid=r.rid, basis="推測（無圖資，依紅線、路形與地形）", status="", geometry=r.geometry))
g = gpd.GeoDataFrame(rows, crs=3826)
g["ia_name"] = [route_name(x) for x in g.geometry]
g["length_m"] = g.length.round(1)
g["nid"] = [f"N{i:04d}" for i in range(len(g))]
g.to_file(work, layer="canal_network", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
s = g.groupby("src").length_m.agg(["count", "sum"]); s["sum"] = (s["sum"] / 1000).round(1)
print("苗栗市市界內水圳整合網（不含河川主流）"); print(s.rename(columns={"count": "段數", "sum": "km"}).to_string())
print(f"有公告渠道名稱的段落 {(g.ia_name!='').sum()} 段，{g[g.ia_name!=''].length_m.sum()/1000:.1f} km")
