"""39 人行道、公共設施地標、YouBike 站點（2026-12-10 12:10，Asia/Taipei，UTC+8）

來源（原始檔放在 data/raw/，由使用者授權的 Chrome 在公開服務查詢後存下）：
- 內政部國土管理署「市區道路人行安全地理資訊系統」ArcGIS REST 服務
  https://sidewalk.nlma.gov.tw/arcgis/rest/services/DynamicLayer/MapServer/13（人行道）、/0（地標）
  2026-12-10 11:47 查詢，範圍 120.74–120.87E、24.50–24.62N。同機關於 data.gov.tw 資料集 58791「各縣市人行道資訊」
  以政府資料開放授權條款第 1 版開放（最新 SIDEWALK_202606）。
- 交通部 TDX 運輸資料流通服務：/api/basic/v2/Bike/Station/City/MiaoliCounty（2026-12-10 11:48 查詢）

輸出：data/clean/miaoli_city.gpkg 圖層 sidewalks、nlma_landmarks、youbike_stations；web/data/attrs/<同名>.json；
      data/analysis/sidewalk_youbike_report.json。只保留苗栗市市界內。
"""
import json, shutil
from pathlib import Path
import pandas as pd, geopandas as gpd
from shapely.geometry import Point

root = Path(__file__).resolve().parent.parent
work = Path("/tmp/sw.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = gpd.read_file(work, layer="boundary").to_crs(3826).union_all()
RAW = json.load(open(root / "data/raw/nlma_sidewalk/sidewalk_nlma_20261210.json", encoding="utf-8"))
YB = json.load(open(root / "data/raw/tdx/youbike_miaoli_20261210.json", encoding="utf-8"))
inside = lambda g: g[g.intersects(city)].copy()

# ---------- 人行道 ----------
S = inside(gpd.GeoDataFrame.from_features(RAW["sidewalk"]["features"], crs=4326).to_crs(3826))
S = S.sort_values(["NAME", "PSTART"]).reset_index(drop=True)
num = lambda c: pd.to_numeric(S.get(c), errors="coerce")
def band(v, cuts, labels):
    if pd.isna(v) or v <= 0: return "未填"
    for c, l in zip(cuts, labels):
        if v < c: return l
    return labels[-1]
W = num("SWW_WTH"); RW = num("WIDTH_U")
out = gpd.GeoDataFrame({
    "swid": [f"SW{i:03d}" for i in range(len(S))],
    "name": S["NAME"], "起點": S.get("PSTART"), "迄點": S.get("PEND"),
    "方向": S.get("SW_DIRECT").map({"1": "東／南側", "2": "西／北側", "3": "雙側或徒步區"}).fillna("未填"),
    "人行道寬（m）": num("SW_WTH"), "淨寬（m）": W, "設施帶寬（m）": num("SWD_WTH"), "道路寬（m）": RW,
    "長度（m）": num("SW_LENG"), "路緣斜坡（處）": num("SW_RAMP"),
    "騎樓": S.get("ARCADE").fillna("未填"),
    "淨寬分級": [band(v, [0.9, 1.5, 2.5, 4], ["不足 0.9 m", "0.9–1.5 m", "1.5–2.5 m", "2.5–4 m", "4 m 以上"]) for v in W],
    "路寬分級": [band(v, [15, 20, 25], ["不足 15 m", "15–20 m", "20–25 m", "25 m 以上"]) for v in RW],
    "資料更新": pd.to_datetime(S.get("MOD_DATE"), unit="ms", errors="coerce").dt.tz_localize("UTC").dt.tz_convert("Asia/Taipei").dt.strftime("%Y-%m").fillna(""),
    "改善工程年": S.get("Egn_Year").fillna(""),
}, geometry=S.geometry.intersection(city), crs=3826)
out = out[~out.is_empty]

# ---------- 公共設施地標 ----------
L = inside(gpd.GeoDataFrame.from_features(RAW["landmark"]["features"], crs=4326).to_crs(3826))
CLS = {"1": "政府機關", "2": "學校與圖書館", "301": "火車站", "302": "客運站", "303": "停車場", "308": "交流道", "4": "生活設施", "5": "古蹟與宗教", "6": "旅宿"}
lm = gpd.GeoDataFrame({"lmid": L["LANDMARKID"], "name": L["LANDMARKNA"].str.strip(), "設施類別": L["Class"].astype(str).map(CLS).fillna("其他"),
    "地址": L["ADDRESS"].str.strip(), "電話": L["TEL"].str.strip().replace("", None)}, geometry=L.geometry, crs=3826).sort_values(["設施類別", "name"]).reset_index(drop=True)

# ---------- YouBike ----------
ys = [s for s in YB["stations"] if city.contains(gpd.GeoSeries([Point(s["lon"], s["lat"])], crs=4326).to_crs(3826).iloc[0])]
yb = gpd.GeoDataFrame({"ybid": [s["id"] for s in ys], "name": [s["name"].replace("YouBike2.0_", "") for s in ys], "地址": [s["addr"] for s in ys],
    "車柱數": [s["cap"] for s in ys], "系統": ["YouBike 2.0" if s["type"] == 2 else "YouBike 1.0" for s in ys]},
    geometry=gpd.points_from_xy([s["lon"] for s in ys], [s["lat"] for s in ys], crs=4326).to_crs(3826), crs=3826)

for name, g in [("sidewalks", out), ("nlma_landmarks", lm), ("youbike_stations", yb)]:
    g.to_file(work, layer=name, driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")

def attrs(g, key, name):
    A = g.copy(); c = A.geometry.representative_point().to_crs(4326); A["lon"] = c.x.round(6); A["lat"] = c.y.round(6)
    if not (A.geom_type == "Point").all():
        bb = A.geometry.to_crs(4326).bounds.round(6); A["bbox"] = bb.apply(lambda r: [r.minx, r.miny, r.maxx, r.maxy], axis=1)
    df = pd.DataFrame(A.drop(columns="geometry")).rename(columns={key: "key"}).where(lambda d: d.notna(), None)
    (root / f"web/data/attrs/{name}.json").write_text(df.to_json(orient="records", force_ascii=False), encoding="utf-8")
attrs(out, "swid", "sidewalks"); attrs(lm, "lmid", "nlma_landmarks"); attrs(yb, "ybid", "youbike_stations")

rep = {"時間": pd.Timestamp.now(tz="Asia/Taipei").strftime("%Y-%m-%d %H:%M（Asia/Taipei，UTC+08:00）"),
       "人行道": {"段數": len(out), "總長km（填報長度）": round(float(out["長度（m）"].sum()) / 1000, 2), "淨寬分級": out["淨寬分級"].value_counts().to_dict(),
                 "淨寬中位數m": float(out["淨寬（m）"].median()), "路緣斜坡": int(out["路緣斜坡（處）"].fillna(0).sum()), "資料更新年": out["資料更新"].str[:4].value_counts().sort_index().to_dict(),
                 "樹穴": "服務的樹穴、固定設施、人手孔圖層在苗栗市沒有資料；人行道屬性的樹穴數皆為 0 或未填"},
       "地標": {"筆數": len(lm), "類別": lm["設施類別"].value_counts().to_dict()},
       "YouBike": {"站數": len(yb), "車柱": int(yb["車柱數"].sum()), "苗栗縣全部站數（TDX）": YB["meta"]["total"]}}
(root / "data/analysis/sidewalk_youbike_report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(rep, ensure_ascii=False, indent=1))
