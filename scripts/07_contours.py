#!/usr/bin/env python3
"""內政部 20 m DTM（苗栗縣分幅 XYZ）→ 苗栗市範圍等高線，寫入 GPKG 的 contours 圖層。
等高線生成使用 contourpy（matplotlib 的等值線核心）。
來源：data.gov.tw/dataset/176927「2025年版全臺灣20公尺網格數值地形模型DTM資料」，政府資料開放授權第1版。
用法：python -I scripts/07_contours.py [間距m=2]
"""
import sys, shutil, zipfile, io
from pathlib import Path
import numpy as np, geopandas as gpd, contourpy
from shapely.geometry import LineString, box
from shapely.ops import unary_union

root = Path(__file__).resolve().parent.parent
STEP = float(sys.argv[1]) if len(sys.argv) > 1 else 2.0
work = Path("/tmp/contour_miaoli.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
bnd = gpd.read_file(work, layer="boundary").to_crs(3826)
area = unary_union(bnd.geometry).buffer(600)
x0, y0, x1, y1 = area.bounds
pts = []
with zipfile.ZipFile(root / "data/raw/gov/dtm/miaoli_20mdem_2025.zip") as z:
    for n in z.namelist():
        if not n.endswith(".grd"): continue
        a = np.loadtxt(io.BytesIO(z.read(n)), usecols=(0, 1, 2))
        if a.ndim == 1: a = a[None, :]
        m = (a[:, 0] >= x0) & (a[:, 0] <= x1) & (a[:, 1] >= y0) & (a[:, 1] <= y1)
        if m.any(): pts.append(a[m])
P = np.vstack(pts)
gx0, gy0 = np.floor(P[:, 0].min() / 20) * 20, np.floor(P[:, 1].min() / 20) * 20
ix = np.round((P[:, 0] - gx0) / 20).astype(int); iy = np.round((P[:, 1] - gy0) / 20).astype(int)
Z = np.full((iy.max() + 1, ix.max() + 1), np.nan); Z[iy, ix] = P[:, 2]
X = gx0 + np.arange(Z.shape[1]) * 20; Y = gy0 + np.arange(Z.shape[0]) * 20
cov = np.isfinite(Z).mean()
print(f"DTM 點數 {len(P):,}；網格 {Z.shape}；覆蓋率 {cov:.1%}；高程 {np.nanmin(Z):.1f}–{np.nanmax(Z):.1f} m")
gen = contourpy.contour_generator(X, Y, np.ma.masked_invalid(Z), line_type="Separate")
rows = []
for lv in np.arange(np.ceil(np.nanmin(Z) / STEP) * STEP, np.nanmax(Z), STEP):
    for seg in gen.lines(lv):
        if len(seg) >= 2:
            rows.append({"elev": float(lv), "major": int(lv % 10 == 0), "geometry": LineString(seg)})
g = gpd.GeoDataFrame(rows, crs=3826)
g["geometry"] = g.geometry.simplify(2).intersection(area)
g = g[~g.geometry.is_empty].explode(index_parts=False).reset_index(drop=True)
g["src"] = "內政部20m DTM 2025年版"
g.to_file(work, layer="contours", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
print(f"contours {len(g):,} 條，間距 {STEP:g} m（每 10 m 為計曲線）")
