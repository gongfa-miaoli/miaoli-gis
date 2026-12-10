"""24 街景稽核樣本準備（2026-12-01，Asia/Taipei, UTC+8）
把 22 號產出的樣本打亂、以代碼 SVnn 命名（編碼者看不到是堆頭或對照），計算經緯度與道路方位，
產生兩個檔：sv_audit_points（代碼、座標、左右兩側視角）與 sv_audit_key（代碼對應堆頭／對照，編碼完成後才合併）。
"""
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd, shutil
from shapely.geometry import Point
root = Path(__file__).resolve().parents[1]
work = Path("/tmp/sv.gpkg"); shutil.copy(root / "data/clean/miaoli_city.gpkg", work)
A = pd.read_csv(root / "data/clean/sv_audit_sample_raw_20261201.csv").sample(frac=1, random_state=2412).reset_index(drop=True)
A["code"] = [f"SV{i+1:02d}" for i in range(len(A))]
R = gpd.read_file(work, layer="roads").to_crs(3826); R = R[R.highway.notna()]
G = gpd.GeoSeries([Point(x, y) for x, y in zip(A.x, A.y)], crs=3826)
idx = R.sindex
def bearing(p):
    i = list(idx.nearest(p, return_all=False)[1])[0]; ln = R.geometry.iloc[i]
    if ln.geom_type.startswith("Multi"): ln = min(ln.geoms, key=lambda g: g.distance(p))
    d = ln.project(p); a = ln.interpolate(max(d - 10, 0)); b = ln.interpolate(min(d + 10, ln.length))
    return (np.degrees(np.arctan2(b.x - a.x, b.y - a.y)) + 360) % 360, R.name.iloc[i] if "name" in R else ""
B = [bearing(p) for p in G]
W = G.to_crs(4326)
A["lat"] = W.y.round(6); A["lon"] = W.x.round(6); A["road_bearing"] = [round(b[0]) for b in B]; A["road"] = [b[1] for b in B]
A["h_left"] = ((A.road_bearing - 90) % 360).round(); A["h_right"] = ((A.road_bearing + 90) % 360).round()
A[["code", "lat", "lon", "road", "road_bearing", "h_left", "h_right"]].to_csv(root / "data/clean/sv_audit_points_20261201.csv", index=False, encoding="utf-8-sig")
A[["code", "kind", "hid", "tier2", "x", "y"]].to_csv(root / "data/clean/sv_audit_key_20261201.csv", index=False, encoding="utf-8-sig")
print(len(A))
