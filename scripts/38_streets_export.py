"""38 街道底圖匯出，給工作台「沿街密度」工具用（2026-12-10 10:45，Asia/Taipei, UTC+8）
同名道路合併成一條街（沿用 scripts/31 的街道定義）：OSM roads 有名稱，等級 primary／secondary／tertiary／residential／unclassified／living_street，
裁切在苗栗市界內，總長 ≥ 0.3 km。輸出 web/data/geo/_streets.geojson（WGS84，欄位 name、km）。
"""
import shutil, json
from pathlib import Path
import geopandas as gpd
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/st.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
rd = lambda l: gpd.read_file(work, layer=l).to_crs(3826)
city = rd("boundary").union_all(); R = rd("roads")
RN = R[R.name.notna() & R.highway.isin(["primary", "secondary", "tertiary", "residential", "unclassified", "living_street"])]
ST = RN.dissolve(by="name").reset_index()[["name", "geometry"]]
ST["geometry"] = ST.intersection(city); ST = ST[~ST.is_empty].copy()
ST["km"] = (ST.length / 1000).round(3); ST = ST[ST.km >= 0.3].copy()
ST["geometry"] = ST.simplify(1.5)
out = root / "web/data/geo/_streets.geojson"
ST.to_crs(4326).to_file(out, driver="GeoJSON", COORDINATE_PRECISION=6)
print(len(ST), "條街", round(ST.km.sum(), 1), "km", out.stat().st_size // 1024, "KB")
