#!/usr/bin/env python3
"""輸出網頁屬性表用 JSON（每圖層一檔）。key 欄為編輯覆蓋檔的對應鍵。"""
import json, shutil, warnings
from pathlib import Path
import geopandas as gpd, pandas as pd
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
src = Path("/tmp/attrs.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", src)
out = root / "web/data/attrs"; out.mkdir(parents=True, exist_ok=True)
KEY = {"villages": "VILLCODE", "waterway_gaps": "gap_id", "ia_endpoints": "pid", "canal_routes": "rid", "canal_network": "nid", "guishan_system": "gid", "life_faith": "lid", "life_cook": "lid", "life_eatout": "lid", "life_convenience": "lid", "sanmiao_evidence": "eid", "sanmiao_zone": "zid", "garbage_routes": "lid", "garbage_stops": "sid", "garbage_fixed": "xid", "garbage_hotspots": "hid", "garbage_gap": "gid", "garbage_fixed_iso": "iid", "commute_flow": "cid", "minarea_age": "mid", "garbage_upstream": "uid", "morning_candidates": "cid", "garbage_hotspotA": "aid", "sanmiao_anchor": "aid", "drink_shops": "did", "bfast_shops": "fbid", "drink_villages": "vid", "bfast_villages": "vid", "drink_iso": "iid", "bfast_iso": "iid", "drink_market": "mid", "bfast_market": "mid", "bfast_corridor": "sid", "garbage_types": "gid4", "park_sites": "pid", "park_playgrounds": "gid", "park_iso": "iid", "park_service": "sid", "park_villages": "vid"}
SKIP = {"boundary", "contours", "irr1979_red", "emap_waterlines", "sanmiao_biz", "food_villages", "dayactivity_villages", "dayactivity_grid", "bfast_grid"}  # sanmiao_biz、food_villages：2026-12-03 停用的中間圖層
EDITABLE = {"pois": ["name", "tier", "cat", "status", "note"], "parks": ["name", "class", "status", "note"],
            "sports": ["name", "class", "status", "note"], "waterways": ["name", "class", "status", "note"],
            "waterway_gaps": ["status", "note"], "ia_endpoints": ["status", "note"], "canal_routes": ["status", "conf", "note"], "canal_network": ["name", "status", "note"], "guishan_system": ["name", "status", "note"], "parks_audit": ["name", "category", "is_park", "note", "status"], "open_space_other": ["name", "category", "note", "status"], "life_faith": ["name", "ltype", "note", "status"], "life_cook": ["name", "ltype", "note", "status"], "life_eatout": ["name", "ltype", "note", "status"], "life_convenience": ["name", "ltype", "note", "status"], "sanmiao_evidence": ["term", "etype", "used", "note", "status"], "sanmiao_zone": ["note", "status"], "garbage_hotspots": ["name", "htype", "note", "status"], "garbage_stops": ["note", "status"], "garbage_routes": ["note", "status"], "garbage_fixed": ["note", "status"], "garbage_gap": ["note", "status"], "villages": ["status", "note"], "roads": ["name", "status", "note"],
            "buildings": ["name", "status", "note"], "water": ["name", "status", "note"], "landuse": ["status", "note"], "rail": ["status", "note"]}
import pyogrio
meta = {}
for lyr in [l[0] for l in pyogrio.list_layers(src)]:
    if lyr in SKIP: continue
    g = gpd.read_file(src, layer=lyr)
    k = KEY.get(lyr, "osm_id")
    g[k] = g[k].astype(str).str.replace(r"\.0$", "", regex=True)
    if lyr in ("roads", "waterways", "rail"):
        g["length_m"] = g.length.round(1)
        agg = {c: "first" for c in g.columns if c not in ("geometry", "length_m")}
        agg["length_m"] = "sum"; agg["geometry"] = "first"
        g = gpd.GeoDataFrame(g.groupby(k, as_index=False, sort=False).agg(agg), crs=3826)
    elif g.geom_type.iloc[0] in ("Polygon", "MultiPolygon"):
        g["area_m2"] = g.area.round(0)
    c = g.geometry.representative_point().to_crs(4326)
    g["lon"] = c.x.round(6); g["lat"] = c.y.round(6)
    bb = g.geometry.to_crs(4326).bounds.round(6)
    g["bbox"] = bb.apply(lambda r: [r.minx, r.miny, r.maxx, r.maxy], axis=1)
    for f in EDITABLE.get(lyr, []):
        if f not in g.columns: g[f] = ""
    df = pd.DataFrame(g.drop(columns="geometry")).where(lambda d: d.notna(), None)
    df = df.rename(columns={k: "key"}) if k != "key" else df
    rows = json.loads(df.to_json(orient="records", force_ascii=False))
    (out / f"{lyr}.json").write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    meta[lyr] = {"n": len(rows), "editable": EDITABLE.get(lyr, []), "key": k}
    print(f"{lyr:14s}{len(rows):6d}")
(out / "_meta.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
