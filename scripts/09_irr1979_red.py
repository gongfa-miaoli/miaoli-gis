#!/usr/bin/env python3
"""1979 苗栗縣土地灌溉利用圖（中研院臺灣百年歷史地圖 WMTS 拼接影像）→ 手繪紅線擷取。
紅線為手繪，位置有偏移，只作為路線推估的線索（成本面中容許數十公尺偏差），不直接當成水路。
輸出：GPKG 圖層 irr1979_red（擷取骨架線）、data/clean/grid5m_red.npz（5 m 網格上距紅線距離）。
用法：python -I scripts/09_irr1979_red.py
"""
import re, shutil, math
from pathlib import Path
import numpy as np, geopandas as gpd
from PIL import Image
from scipy import ndimage as ndi
from skimage.morphology import skeletonize, remove_small_objects, binary_closing, disk
import skan
from pyproj import Transformer
from shapely.geometry import LineString
from shapely.ops import unary_union

Image.MAX_IMAGE_PIXELS = None
root = Path(__file__).resolve().parent.parent
src = next((root / "data/raw/ref").glob("irr1979_z16_*.png"))
Z, X0, Y0, _, _ = map(int, re.findall(r"\d+", src.stem)[1:6])
im = np.asarray(Image.open(src).convert("RGB")).astype(np.int16)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
red = (r > 165) & (r - g > 45) & (r - b > 35)
red = binary_closing(red, disk(2))
lab, n = ndi.label(red)
sl = ndi.find_objects(lab)
keep = np.zeros(n + 1, bool)
for i, s in enumerate(sl, 1):                      # 去掉文字、數字等小塊：外接框對角線 < 45 px（約 100 m）
    h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
    keep[i] = math.hypot(h, w) >= 45
red = keep[lab]
print(f"紅線像素 {red.mean():.2%}，保留連通塊 {keep.sum()}／{n}")
# 像素 → 經緯度 → TWD97
N = 256 * 2 ** Z
def px2ll(px, py):
    lon = (X0 * 256 + px) / N * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (Y0 * 256 + py) / N))))
    return lon, lat
to97 = Transformer.from_crs(4326, 3826, always_xy=True)
to84 = Transformer.from_crs(3826, 4326, always_xy=True)
# 骨架向量化
sk = skeletonize(red)
S = skan.Skeleton(sk)
lines = []
for i in range(S.n_paths):
    c = S.path_coordinates(i)
    if len(c) < 8: continue
    lon, lat = px2ll(c[:, 1] + .5, c[:, 0] + .5)
    x, y = to97.transform(lon, lat)
    lines.append(LineString(np.c_[x, y]).simplify(2))
work = Path("/tmp/red.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = unary_union(gpd.read_file(work, layer="boundary").to_crs(3826).geometry)
area = city.buffer(600)
gl = gpd.GeoDataFrame({"src": ["1979土地灌溉利用圖手繪紅線（擷取，位置僅供參考）"] * len(lines)}, geometry=lines, crs=3826)
gl = gl[gl.intersects(area)].copy(); gl["length_m"] = gl.length.round(1)
gl.to_file(work, layer="irr1979_red", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
print(f"irr1979_red {len(gl)} 段，總長 {gl.length.sum()/1000:.1f} km")
# 5 m 網格上的距紅線距離（公尺）
x0, y0, x1, y1 = [math.floor(v / 5) * 5 for v in area.bounds]
xs = np.arange(x0, x1 + 5, 5) + 2.5; ys = np.arange(y1, y0 - 5, -5) - 2.5
XX, YY = np.meshgrid(xs, ys)
lon, lat = to84.transform(XX.ravel(), YY.ravel())
px = (np.asarray(lon) + 180) / 360 * N - X0 * 256
py = (1 - np.log(np.tan(np.radians(lat)) + 1 / np.cos(np.radians(lat))) / np.pi) / 2 * N - Y0 * 256
mpp = 156543.03392 * math.cos(math.radians(24.55)) / 2 ** Z
edt = ndi.distance_transform_edt(~red).astype(np.float32) * mpp
pi = np.clip(py.astype(int), 0, red.shape[0] - 1); pj = np.clip(px.astype(int), 0, red.shape[1] - 1)
inside = (py >= 0) & (py < red.shape[0]) & (px >= 0) & (px < red.shape[1])
d = np.where(inside, edt[pi, pj], 999).reshape(XX.shape).astype(np.float32)
np.savez_compressed(root / "data/clean/grid5m_red.npz", d=d, x0=x0, y1=y1, res=5)
print(f"網格 {d.shape}，每格 5 m；距紅線 ≤30 m 的格子 {(d<=30).mean():.1%}")
