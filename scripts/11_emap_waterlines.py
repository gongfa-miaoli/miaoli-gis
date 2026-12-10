#!/usr/bin/env python3
"""內政部國土測繪中心「臺灣通用電子地圖」（EMAP5 WMTS，z17 拼接影像）→ 水系線擷取。
通用電子地圖水系源自 1/5000 基本圖，位置精度遠高於 1979 手繪紅線，作為渠道路線的主要依據。
步驟：水系藍色門檻 → 閉合（補文字遮斷）→ 分離寬水面（河川、埤塘）與細線（溝渠）→ 骨架化（skan）→ TWD97 線段。
輸出 GPKG 圖層 emap_waterlines。用法：python -I scripts/11_emap_waterlines.py
"""
import re, math, shutil, gc
from pathlib import Path
import numpy as np, geopandas as gpd
from PIL import Image
from skimage.morphology import binary_closing, binary_opening, binary_dilation, skeletonize, remove_small_objects, disk
import skan
from pyproj import Transformer
from shapely.geometry import LineString
from shapely.ops import unary_union, linemerge
Image.MAX_IMAGE_PIXELS = None
root = Path(__file__).resolve().parent.parent
to97 = Transformer.from_crs(4326, 3826, always_xy=True)
lines, widths = [], []
for f in sorted((root / "data/raw/ref").glob("emap5_z17_*.png")):
    Z = 17; X0, Y0 = map(int, re.findall(r"\d+", f.stem)[2:4])
    im = np.asarray(Image.open(f).convert("RGB")).astype(np.int16)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    m = (np.abs(r - 164) <= 22) & (np.abs(g - 220) <= 14) & (b >= 226)
    del im, r, g, b; gc.collect()
    m = binary_closing(m, disk(3))
    wide = binary_dilation(binary_opening(m, disk(6)), disk(3))
    thin = m & ~wide
    thin = remove_small_objects(thin, 60)
    sk = skeletonize(thin)
    S = skan.Skeleton(sk); N = 256 * 2 ** Z
    for i in range(S.n_paths):
        c = S.path_coordinates(i)
        if len(c) < 10: continue
        lon = (X0 * 256 + c[:, 1] + .5) / N * 360 - 180
        lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (Y0 * 256 + c[:, 0] + .5) / N))))
        x, y = to97.transform(lon, lat)
        lines.append(LineString(np.c_[x, y]).simplify(1.0))
    print(f.name, "細線像素", int(thin.sum()), "段數累計", len(lines))
    del m, wide, thin, sk, S; gc.collect()
work = Path("/tmp/emap.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
area = unary_union(gpd.read_file(work, layer="boundary").to_crs(3826).geometry).buffer(600)
merged = linemerge(unary_union(lines))
geoms = list(merged.geoms) if hasattr(merged, "geoms") else [merged]
g = gpd.GeoDataFrame({"src": ["通用電子地圖水系（擷取）"] * len(geoms)}, geometry=geoms, crs=3826)
g = g[g.intersects(area) & (g.length >= 15)].reset_index(drop=True)
g["length_m"] = g.length.round(1); g["eid"] = [f"E{i:04d}" for i in range(len(g))]
g.to_file(work, layer="emap_waterlines", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
print(f"emap_waterlines {len(g)} 段，總長 {g.length.sum()/1000:.1f} km")
