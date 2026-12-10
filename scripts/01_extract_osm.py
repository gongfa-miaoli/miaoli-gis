#!/usr/bin/env python3
"""Geofabrik 臺灣 OSM extract → 苗栗市 TWD97 GeoPackage（v2：沿市界裁切、公園與運動分離、興趣點分級）。
用法：python -I scripts/01_extract_osm.py data/raw/osm/taiwan-261129.osm.pbf
資料來源：OpenStreetMap contributors, ODbL 1.0
"""
import sys, re, shutil, warnings
from pathlib import Path
import pyogrio, geopandas as gpd, pandas as pd
warnings.filterwarnings("ignore")

pbf = Path(sys.argv[1])
FINAL = Path(__file__).resolve().parent.parent / "data/clean/miaoli_city.gpkg"
out = Path("/tmp/miaoli_city.gpkg")
FINAL.parent.mkdir(parents=True, exist_ok=True)
out.unlink(missing_ok=True)

def rd(layer, where=None, bbox=None):
    return pyogrio.read_dataframe(pbf, layer=layer, where=where, bbox=bbox, use_arrow=False)

KEYS = ["waterway", "admin_level", "surface", "lanes", "oneway", "sidewalk", "maxspeed", "bicycle", "foot",
        "bridge", "tunnel", "layer", "ref", "operator", "landuse", "leisure", "natural", "water",
        "tourism", "healthcare", "public_transport", "highway", "railway", "amenity", "shop",
        "office", "building:levels", "addr:housenumber", "addr:street", "capacity", "fee", "parking"]
PAT = re.compile(r'"([^"]+)"=>"((?:[^"\\]|\\.)*)"')

def tags(df):
    rows = [dict(PAT.findall(s)) if isinstance(s, str) else {} for s in df["other_tags"]]
    t = pd.DataFrame(rows, index=df.index)
    for k in KEYS:
        if k in t.columns:
            df[k] = df[k].fillna(t[k]) if k in df.columns else t[k]
        elif k not in df.columns:
            df[k] = None
    return df

b = rd("multipolygons", where="name='苗栗市'").to_crs(3826)
b = b[b["boundary"].eq("administrative") | b["type"].eq("boundary")]
assert len(b) == 1, f"邊界筆數異常：{len(b)}"
b[["osm_id", "name", "geometry"]].to_file(out, layer="boundary", driver="GPKG")
poly = b.geometry.iloc[0]
print("boundary area km2:", round(poly.area / 1e6, 2))
bbox = tuple(gpd.GeoSeries([poly.buffer(300)], crs=3826).to_crs(4326).total_bounds)

def save(df, name, keep, clip=False):
    df = df.to_crs(3826)
    df = df[df.geometry.notna() & ~df.geometry.is_empty]
    df = df[df.intersects(poly)].copy()
    if clip:
        df["geometry"] = df.geometry.intersection(poly)
        df = df[~df.geometry.is_empty]
        if name in ("roads", "waterways", "rail"):
            df = df.explode(index_parts=False)
            df = df[df.geom_type == "LineString"]
        else:
            df = df.explode(index_parts=False)
            df = df[df.geom_type.isin(["Polygon"])]
    cols = [c for c in keep if c in df.columns] + ["geometry"]
    df[cols].to_file(out, layer=name, driver="GPKG")
    print(f"{name:10s} {len(df):7d}")
    return df

L = tags(rd("lines", bbox=bbox))
save(L[L["highway"].notna()], "roads", ["osm_id", "name", "highway", "surface", "lanes", "oneway",
     "sidewalk", "maxspeed", "bicycle", "foot", "bridge", "tunnel", "layer", "ref"], clip=True)
wl = L[L["waterway"].isin(["river", "stream", "canal", "ditch", "drain"])].copy()
rank = {"river": "河川", "stream": "溪流", "canal": "圳路", "ditch": "溝渠", "drain": "排水"}
wl["class"] = wl["waterway"].map(rank)
save(wl, "waterways", ["osm_id", "name", "waterway", "class", "tunnel", "layer"], clip=True)
save(L[L["railway"].notna()], "rail", ["osm_id", "name", "railway"], clip=True)

M = tags(rd("multipolygons", bbox=bbox))
M["osm_id"] = M["osm_id"].fillna(M["osm_way_id"])
save(M[(M["natural"] == "water") | (M["waterway"] == "riverbank") | (M["landuse"] == "reservoir")],
     "water", ["osm_id", "name", "natural", "waterway", "water"], clip=True)

# 公園綠地：僅公園／兒童遊樂場／花園／寵物公園／遊憩綠地；運動設施另成一層
pk = M[M["leisure"].isin(["park", "garden", "playground", "dog_park"]) | M["landuse"].isin(["recreation_ground", "village_green"])].copy()
pk["class"] = pk["leisure"].map({"park": "公園", "garden": "花園", "playground": "兒童遊樂場", "dog_park": "寵物公園"}).fillna("遊憩綠地")
save(pk, "parks", ["osm_id", "name", "class", "leisure", "landuse"], clip=True)
sp = M[M["leisure"].isin(["pitch", "track", "sports_centre", "stadium", "fitness_station"])].copy()
sp["class"] = sp["leisure"].map({"pitch": "球場", "track": "跑道", "sports_centre": "運動中心", "stadium": "體育場", "fitness_station": "健身設施"})
save(sp, "sports", ["osm_id", "name", "class", "leisure"], clip=True)
save(M[M["building"].notna()], "buildings", ["osm_id", "name", "building", "building:levels",
     "amenity", "shop", "tourism", "addr:housenumber", "addr:street"], clip=True)
save(M[M["landuse"].notna() | M["natural"].isin(["wood", "scrub", "grassland"])],
     "landuse", ["osm_id", "name", "landuse", "natural"], clip=True)

# 興趣點分級
P = tags(rd("points", bbox=bbox))
tagc = ["amenity", "shop", "tourism", "office", "leisure", "healthcare", "public_transport"]
P = P[P[tagc].notna().any(axis=1) | P["highway"].eq("bus_stop")]
Q = M[M[["amenity", "tourism", "office", "healthcare"]].notna().any(axis=1)].copy().to_crs(3826)
Q["geometry"] = Q.geometry.representative_point()
Q = Q.to_crs(4326)
A = gpd.GeoDataFrame(pd.concat([P, Q], ignore_index=True), geometry="geometry", crs=4326)

DROP_AMENITY = {"parking_space", "motorcycle_parking", "parking_entrance", "vending_machine", "parcel_locker",
                "weighbridge", "recycling", "bench", "waste_basket", "bicycle_parking", "atm"}
def classify(r):
    a, s, t, o, h, pt, hw = (None if pd.isna(r.get(k)) else r.get(k) for k in ["amenity", "shop", "tourism", "office", "healthcare", "public_transport", "highway"])
    if a in DROP_AMENITY: return None
    if pt in ("platform", "stop_position") and hw != "bus_stop": return None
    if hw == "bus_stop": return ("公共", "交通", "公車站")
    if pt == "station": return ("公共", "交通", "車站")
    if a == "bicycle_rental": return ("公共", "交通", "公共自行車")
    if a in ("bus_station", "taxi", "charging_station"): return ("公共", "交通", a)
    if a == "parking": return ("公共", "停車", "停車場")
    if o == "government" or a in ("police", "fire_station", "townhall", "courthouse", "post_office", "public_building"):
        return ("公共", "行政治安", a or "機關")
    if a in ("community_centre", "social_facility", "childcare"): return ("公共", "社區福利", a)
    if a in ("school", "kindergarten", "college", "university", "language_school", "music_school"): return ("公共", "教育", a)
    if a in ("hospital", "clinic", "pharmacy", "doctors", "dentist") or h: return ("公共", "醫療", a or h)
    if a in ("library", "museum", "theatre", "arts_centre", "cinema", "events_venue") or t in ("museum", "attraction", "artwork", "information", "gallery"):
        return ("公共", "文化藝文", a or t)
    if a in ("toilets", "drinking_water", "shelter"): return ("公共", "便民設施", a)
    if a == "place_of_worship": return ("民間", "宗教", a)
    if a in ("restaurant", "cafe", "fast_food", "bar", "food_court", "pub"): return ("民間", "餐飲", a)
    if s or a in ("bank", "fuel", "marketplace") or t in ("hotel", "motel", "hostel", "guest_house") or o: return ("民間", "商業服務", s or a or t or o)
    return ("民間", "其他", a or t or o or "")

res = A.apply(classify, axis=1)
A = A[res.notna()].copy()
A[["tier", "cat", "sub"]] = pd.DataFrame(res.dropna().tolist(), index=A.index)
A["named"] = A["name"].notna().astype(int)
A = A.drop_duplicates(subset=["osm_id"])
save(A, "pois", ["osm_id", "name", "tier", "cat", "sub", "named", "operator", "capacity", "fee"])
print(A.groupby(["tier", "cat"]).size())
shutil.copyfile(out, FINAL)
print("done ->", FINAL)
