#!/usr/bin/env python3
"""村里界（國土測繪中心／地政司 114 年版）＋ 戶籍人口（內政部 115 年 10 月，村里單一年齡）→ villages 圖層。
用法：python -I scripts/03_villages_population.py
"""
import shutil, warnings, glob
from pathlib import Path
import geopandas as gpd, pandas as pd, pyogrio
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
shp = glob.glob(str(root / "data/raw/gov/villages_114/x/*/VILLAGE_NLSC_*.shp"))[0]
csv = root / "data/raw/gov/opendata11510M030.csv"
V = pyogrio.read_dataframe(shp, use_arrow=False)
V = V[V["TOWNNAME"].eq("苗栗市")].to_crs(3826)
print("苗栗市村里數", len(V))
P = pd.read_csv(csv, encoding="utf-8-sig", dtype=str)
P = P[P["區域別"].str.contains("苗栗市", na=False)].copy()
num = [c for c in P.columns if c not in ("統計年月", "區域別代碼", "區域別", "村里")]
P[num] = P[num].apply(pd.to_numeric)
def band(lo, hi):
    cols = [f"{a}歲-{s}" for a in range(lo, hi + 1) for s in ("男", "女")]
    return P[[c for c in cols if c in P.columns]].sum(axis=1)
P["age_0_14"] = band(0, 14); P["age_15_64"] = band(15, 64)
P["age_65p"] = P["人口數"] - P["age_0_14"] - P["age_15_64"]
P = P.rename(columns={"戶數": "households", "人口數": "pop", "人口數-男": "pop_m", "人口數-女": "pop_f", "村里": "VILLNAME"})
P["VILLNAME"] = P["VILLNAME"].str.strip()
P = P[["統計年月", "VILLNAME", "households", "pop", "pop_m", "pop_f", "age_0_14", "age_15_64", "age_65p"]]
M = V.merge(P, on="VILLNAME", how="left")
miss = M[M["pop"].isna()]["VILLNAME"].tolist()
print("無人口對應村里：", miss, " 人口表有而圖無：", sorted(set(P.VILLNAME) - set(V.VILLNAME)))
M["area_km2"] = (M.area / 1e6).round(3)
M["density"] = (M["pop"] / M["area_km2"]).round(0)
M["elderly_pct"] = (M["age_65p"] / M["pop"] * 100).round(1)
M["child_pct"] = (M["age_0_14"] / M["pop"] * 100).round(1)
M = M.rename(columns={"統計年月": "stat_ym"})
M = M[["VILLCODE", "VILLNAME", "stat_ym", "households", "pop", "pop_m", "pop_f", "age_0_14", "age_15_64", "age_65p",
       "area_km2", "density", "elderly_pct", "child_pct", "geometry"]]
final = root / "data/clean/miaoli_city.gpkg"; tmp = Path("/tmp/vil.gpkg"); shutil.copyfile(final, tmp)
M.to_file(tmp, layer="villages", driver="GPKG")
shutil.copyfile(tmp, final)
print(M[["VILLNAME", "households", "pop", "elderly_pct", "density"]].sort_values("pop", ascending=False).to_string(index=False))
print("合計人口", int(M["pop"].sum()), "戶數", int(M["households"].sum()), "統計年月", M.stat_ym.iloc[0])
