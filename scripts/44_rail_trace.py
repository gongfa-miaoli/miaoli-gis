#!/usr/bin/env python3
"""舊鐵道路網：整合現行縱貫鐵道（OSM 臺中線）、1921 堡圖西南段舊線、1944 美軍圖描出的糖鐵與官署點位，裁到苗栗市市界，輸出網站圖層。
建立：2026-12-10 23:59 Asia/Taipei（UTC+08:00）。改版：2026-12-11 00:55 Asia/Taipei（v10.17.5，依使用者核對改寫）。用法：python3 scripts/44_rail_trace.py（不要加 -I）
輸入：data/clean/miaoli_city.gpkg 的 rail 圖層、data/curation/rail/trace_1944.json、trace_1921.json（只取「西南段」，其餘 2026-12-11 經使用者核對為畫錯，不再使用）。
輸出：web/data/rail.geojson。全部為研究初稿。
"""
import json, shutil, warnings
from pathlib import Path
import geopandas as gpd
from shapely.geometry import LineString, Point, mapping
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/rail.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
B = gpd.read_file(work, layer="boundary").to_crs(3826).geometry.union_all()
tr = lambda g: gpd.GeoSeries([g], crs=4326).to_crs(3826).iloc[0]
back = lambda g: gpd.GeoSeries([g], crs=3826).to_crs(4326).iloc[0]
feats, rep = [], {"lines_m": {}, "points_in_city": {}}
def add_line(g4326, props):
    g = tr(g4326); full = g.length; g = g.intersection(B)
    parts = list(g.geoms) if g.geom_type.startswith("Multi") else [g]
    parts = [p for p in parts if p.geom_type == "LineString" and p.length > 5]
    rep["lines_m"][props["name"]] = rep["lines_m"].get(props["name"], 0) + round(sum(p.length for p in parts))
    for p in parts: feats.append({"type": "Feature", "geometry": mapping(back(p)), "properties": {**props, "len_m": round(p.length)}})
# 1. 現行縱貫鐵道：OSM 臺中線與隧道（使用者核對市區段自日治以來未改線）
R = gpd.read_file(work, layer="rail").to_crs(4326)
for _, r in R[(R.railway == "rail") & R.name.isin(["臺中線", "苗栗隧道", "銅鑼隧道"])].iterrows():
    add_line(r.geometry, {"name": "縱貫鐵道（山線，現行線形）", "kind": "縱貫鐵道", "solid": 1, "certainty": "高",
        "basis": "OpenStreetMap 現行臺中線線形。市區段自日治時期未改線，只有南邊山區因開鑿隧道改過線。", "src": "OpenStreetMap 現行線形，並與 1921 臺灣堡圖、1944 美軍圖比對", "note": ""})
# 台肥廠線（OSM 標為停用／廢線）
for _, r in R[R.railway.isin(["disused", "abandoned"]) & R.name.astype(str).str.contains("台肥")].iterrows():
    add_line(r.geometry, {"name": "台肥苗栗廠側線（" + ("停用" if r.railway == "disused" else "廢線") + "）", "kind": "台肥廠線", "solid": 0, "certainty": "中",
        "basis": "OpenStreetMap 標為" + ("停用" if r.railway == "disused" else "廢線") + "的廠區側線。", "src": "OpenStreetMap", "note": "戰後台肥廠線，不是日治糖鐵。"})
# 2. 1921 堡圖西南段（隧道改線前的舊線）：使用者核對這一段是對的
T21 = json.loads((root / "data/curation/rail/trace_1921.json").read_text(encoding="utf-8"))
for L in T21["lines"]:
    if "西南段" in L["name"]:
        add_line(LineString(L["coords"]), {"name": "縱貫鐵道 舊線（隧道改線前，1921 堡圖）", "kind": "舊線", "solid": 0, "certainty": "中", "basis": L["basis"],
            "src": "1921 臺灣堡圖目視描繪，與現行線形比對，南邊山區段位置正確", "note": "市區段另以現行線形呈現。"})
# 3. 1944 美軍圖描出的糖鐵、支線與官署點位
T = json.loads((root / "data/curation/rail/trace_1944.json").read_text(encoding="utf-8"))
for L in T["lines"]:
    add_line(LineString(L["coords"]), {"name": L["name"], "kind": L["kind"], "solid": 1 if L["solid"] else 0, "certainty": L["certainty"], "basis": L["basis"], "src": L["src"], "note": ""})
for P in T["points"]:
    inside = tr(Point(P["coord"])).within(B); rep["points_in_city"][P["name"]] = bool(inside)
    if inside: feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": P["coord"]},
        "properties": {"name": P["name"], "kind": P["kind"], "certainty": P["certainty"], "basis": P["basis"], "note": P["note"], "src": P["src"]}})
# 4. 論文圖 3-5（1925）人力板車／輕便軌道
T25 = json.loads((root / "data/curation/rail/trace_litmap.json").read_text(encoding="utf-8"))
for L in T25["lines"]:
    add_line(LineString(L["coords"]), {"name": L["name"], "kind": L["kind"], "solid": 1, "certainty": L["certainty"], "basis": L["basis"], "src": L["src"], "note": ""})
(root / "web/data/rail.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False), encoding="utf-8")
print(json.dumps(rep, ensure_ascii=False, indent=1)); print("features", len(feats))
