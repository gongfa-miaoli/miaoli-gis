#!/usr/bin/env python3
"""公園詳查：OSM 公園候選 × 官方公園清單 × 正射影像綠覆 × 人工判讀 → parks_audit 圖層。
綠覆：國土測繪中心正射影像 PHOTO2 z18，像素超綠指數 2G−R−B>18 且 G≥R 視為植被（在瀏覽器端計算後存成 data/clean/parks_green_20261130.csv）。
綠地型公園判定：判讀為公園（is_park=是）、綠覆 ≥ 50%（苗栗縣公園管理自治條例第 7 條綠化面積下限）、面積 ≥ 1,000 ㎡。
官方清單：衛福部國健署「全國禁菸場所－公園綠地」苗栗縣檔（data.gov.tw/dataset/31163）。
用法：python -I scripts/14_parks_audit.py
"""
import shutil
from pathlib import Path
import geopandas as gpd, pandas as pd
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/pa.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
p = gpd.read_file(work, layer="parks").to_crs(3826); p["osm_id"] = p["osm_id"].astype(str)
s = gpd.read_file(work, layer="sports").to_crs(3826)
from shapely.ops import unary_union
S = unary_union(s.geometry)
rv = pd.read_csv(root / "data/clean/parks_review_20261130.csv", dtype=str)
gr = pd.read_csv(root / "data/clean/parks_green_20261130.csv", dtype={"osm_id": str})
off = pd.read_csv(root / "data/raw/gov/parks/nosmoke_parks_miaoli_utf8.csv"); off = off[off["公園地址"].str.contains("苗栗市")]
names = set(off["公園綠地名稱"])
p = p.merge(rv, on="osm_id", how="left").merge(gr, on="osm_id", how="left")
p["area_m2"] = p.area.round(0); p["pitch_pct"] = (p.geometry.intersection(S).area / p.area * 100).round(0)
p["official"] = p["name"].fillna("").map(lambda n: "是" if (n in names or any(k in n for k in names if len(k) >= 4)) else "")
p["green_type"] = ((p.is_park == "是") & (p.green_pct >= 50) & (p.area_m2 >= 1000)).map({True: "綠地型", False: ""})
p["status"] = ""; p = p.rename(columns={"class": "osm_class"})
# ---- 套用使用者整理（data/edits/parks_edits_*.csv）----
import glob
ed = pd.concat([pd.read_csv(f, dtype=str) for f in sorted(glob.glob(str(root / "data/edits/parks_edits_*.csv")))])
ed = ed[ed.layer == "parks_audit"].drop_duplicates(["key", "field"], keep="last")
for r in ed.itertuples():
    m = p.osm_id == r.key
    if r.field in ("status", "note"): p.loc[m, r.field] = r.value
# 使用者註記帶出的改分類
RECLASS = {"544376339": ("廣場", "是"), "655314171": ("廣場", "是"),
           "586288603": ("宮廟附屬綠地（私有）", "否"), "991281522": ("宮廟附屬綠地（私有）", "否"),
           "545555677": ("高架鐵道下空間（非公園）", "否"), "545556189": ("高架鐵道下空間（非公園）", "否"),
           "362337794": ("學校運動場（非公園）", "否")}
for k, (cat, ip) in RECLASS.items():
    p.loc[p.osm_id == k, ["category", "is_park"]] = [cat, ip]
# 合併：545686723 併入同心公園 545686724
a, b = p.osm_id == "545686724", p.osm_id == "545686723"
if a.any() and b.any():
    from shapely.ops import unary_union as _uu
    p.loc[a, "geometry"] = gpd.GeoSeries([_uu(list(p.loc[a | b].geometry))], index=p.index[a], crs=p.crs)
    p.loc[a, "note"] = str(p.loc[a, "note"].iloc[0] or "") + "；已併入鐵道旁小涼亭與樹叢（原 OSM 545686723）"
    p = p[~b].copy()
# 排除：使用者標「排除」者，與分析明確非公園且使用者未保留者（道路分隔島）
p.loc[p.osm_id == "960612477", "note"] = "三角形道路分隔島植栽，分析判定排除"
excl = (p.status == "排除") | (p.osm_id == "960612477")
ex = p[excl].copy(); ex["excluded_by"] = ex.status.map(lambda s: "使用者標記排除" if s == "排除" else "分析判定排除")
ex.drop(columns="geometry").to_csv(root / "data/clean/parks_excluded_20261130.csv", index=False, encoding="utf-8-sig")
p = p[~excl].copy()
p.loc[(p.status == "已確認") & (p.is_park == "待查"), "is_park"] = "是"     # 使用者確認之待查項
p["area_m2"] = p.area.round(0)
# 非公園但使用者保留註記者 → 另列「其他開放空間」
oth = p[p.is_park == "否"].copy()
p["green_type"] = ((p.is_park == "是") & (p.green_pct >= 50) & (p.area_m2 >= 1000)).map({True: "綠地型", False: ""})
print(f"排除 {len(ex)} 筆（使用者 {(ex.excluded_by=='使用者標記排除').sum()}、分析 {(ex.excluded_by=='分析判定排除').sum()}）：", "、".join(ex.name.fillna("無名").astype(str) + "(" + ex.osm_id + ")"))
oth.to_file(work, layer="open_space_other", driver="GPKG", engine="pyogrio")
p = p[p.is_park != "否"].copy()
p.to_file(work, layer="parks_audit", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
park = p[p.is_park == "是"]
print(f"其他開放空間（非公園）{len(oth)} 筆：", "、".join(oth.category + "：" + oth.name.fillna("無名").astype(str)))
print(f"公園名單 {len(p)} 筆：是 {len(park)}、否 {(p.is_park=='否').sum()}、待查 {(p.is_park=='待查').sum()}")
print(p.groupby(["is_park", "category"]).area_m2.agg(["count", "sum"]).to_string())
g = park[park.green_type == "綠地型"]
print(f"綠地型公園 {len(g)} 處，合計 {g.area_m2.sum()/10000:.2f} 公頃：", "、".join(g.name.fillna("無名")))
hit = {k for k in names for n in p.name.fillna("") if k == n or (len(k) >= 4 and k in n)}
print("官方清單（苗栗市 8 處）未在 OSM：", sorted(names - hit))
