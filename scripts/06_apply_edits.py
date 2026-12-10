#!/usr/bin/env python3
"""把 data/edits/*.csv（網頁匯出）合併成 edits.csv，並套用到 GeoPackage（同鍵同欄位取最後一筆）。
用法：python -I scripts/06_apply_edits.py ；之後執行 make attrs tiles。"""
import glob, shutil, warnings
from pathlib import Path
import pandas as pd, geopandas as gpd
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
files = sorted(glob.glob(str(root / "data/edits/*.csv")))
E = pd.concat([pd.read_csv(f, dtype=str, encoding="utf-8-sig").fillna("") for f in files], ignore_index=True) if files else pd.DataFrame()
if E.empty: raise SystemExit("沒有編輯檔")
E = E.drop_duplicates(["layer", "key", "field"], keep="last")
KEY = {"villages": "VILLCODE", "waterway_gaps": "gap_id"}
final = root / "data/clean/miaoli_city.gpkg"; tmp = Path("/tmp/edit.gpkg"); shutil.copyfile(final, tmp)
for lyr, d in E.groupby("layer"):
    g = gpd.read_file(tmp, layer=lyr); k = KEY.get(lyr, "osm_id")
    ks = g[k].astype(str).str.replace(r"\.0$", "", regex=True)
    for _, r in d.iterrows():
        if r.field not in g.columns: g[r.field] = ""
        g.loc[ks == r.key, r.field] = r.value
    g.to_file(tmp, layer=lyr, driver="GPKG"); print(lyr, len(d), "筆編輯已套用")
shutil.copyfile(tmp, final)
E.to_csv(root / "data/edits/_merged_edits.csv.out", index=False, encoding="utf-8-sig")
shutil.copyfile(root / "data/edits/_merged_edits.csv.out", root / "web/data/edits.csv")
