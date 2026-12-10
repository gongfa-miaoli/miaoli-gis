#!/usr/bin/env python3
"""GPKG → 每圖層一個 PMTiles（GDAL MVT writer + python pmtiles）。
用法：python -I scripts/02_build_tiles.py [只重建的圖層 ...]
"""
import shutil, inspect, warnings
from pathlib import Path
import pyogrio, geopandas as gpd
import pmtiles.convert as pc
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
gpkg = Path("/tmp/read_miaoli_city.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", gpkg)
pub = root / "data/publish/tiles"; pub.mkdir(parents=True, exist_ok=True)
tmp = Path("/tmp/mvt"); shutil.rmtree(tmp, ignore_errors=True); tmp.mkdir()
ZOOM = {"boundary": (8, 16), "roads": (11, 16), "waterways": (10, 16), "rail": (10, 16),
        "water": (10, 16), "parks": (10, 16), "sports": (12, 16), "villages": (8, 16), "waterway_gaps": (11, 16), "buildings": (14, 16), "landuse": (10, 16), "pois": (13, 16), "contours": (12, 16), "ia_endpoints": (11, 16), "canal_routes": (10, 16), "irr1979_red": (11, 16), "emap_waterlines": (11, 16), "canal_network": (10, 16), "guishan_system": (10, 16), "research_waterways": (10, 16), "parks_audit": (10, 16), "open_space_other": (10, 16), "life_faith": (11, 16), "life_cook": (11, 16), "life_eatout": (11, 16), "life_convenience": (11, 16), "sanmiao_zone": (10, 16), "sanmiao_evidence": (10, 16), "garbage_routes": (10, 16), "garbage_stops": (12, 16), "garbage_fixed": (10, 16), "garbage_hotspots": (10, 16), "garbage_gap": (11, 16), "garbage_fixed_iso": (10, 16), "commute_flow": (10, 16), "minarea_age": (11, 16), "garbage_upstream": (10, 16), "morning_candidates": (11, 16), "garbage_hotspotA": (10, 18), "sanmiao_anchor": (10, 18), "drink_shops": (11, 18), "bfast_shops": (11, 18), "drink_villages": (10, 16), "bfast_villages": (10, 16), "drink_iso": (10, 17), "bfast_iso": (10, 17), "drink_market": (11, 17), "bfast_market": (11, 17), "bfast_corridor": (10, 17), "garbage_types": (10, 18), "park_sites": (10, 18), "park_playgrounds": (12, 18), "park_iso": (10, 17), "park_service": (11, 17), "park_villages": (10, 16), "sidewalks": (11, 18), "nlma_landmarks": (11, 18), "youbike_stations": (10, 18), "pois_check": (11, 18), "fac_medical": (10, 18), "fac_toilet": (10, 18), "fac_school": (10, 18), "fac_gov": (10, 18), "fac_community": (10, 18), "fac_culture": (10, 18), "fac_bus": (10, 18), "fac_station": (10, 18), "fac_parking": (10, 18), "fac_temple": (10, 18), "fac_tudigong": (10, 18), "fac_church": (10, 18), "fac_market": (10, 18), "fac_conv": (10, 18), "fac_bank": (10, 18), "fac_fuel": (10, 18), "fac_lodging": (10, 18)}
import sys
ONLY = set(sys.argv[1:])
for layer, (zmin, zmax) in ZOOM.items():
    if ONLY and layer not in ONLY: continue
    g = gpd.read_file(gpkg, layer=layer).to_crs(4326)
    for c in g.columns:                      # MVT 屬性僅保留簡單型別
        if c != "geometry" and g[c].dtype == object:
            g[c] = g[c].astype("string")
    d = tmp / layer
    pyogrio.write_dataframe(g, d, driver="MVT", layer=layer,
        dataset_options={"NAME": layer, "MINZOOM": str(zmin), "MAXZOOM": str(zmax),
                         "COMPRESS": "YES", "SIMPLIFICATION": "4"})
    out = pub / f"{layer}.pmtiles"
    pc.disk_to_pmtiles(str(d), str(tmp / f"{layer}.pmtiles"), zmax)
    shutil.copyfile(tmp / f"{layer}.pmtiles", out)
    print(f"{layer:10s} {len(g):6d} features  {out.stat().st_size/1024:8.0f} KB")
