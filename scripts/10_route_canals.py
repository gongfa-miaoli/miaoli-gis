#!/usr/bin/env python3
"""以最小成本路徑推估公告渠道的路線（scikit-image MCP_Geometric）。
起迄點：農田水利署苗栗管理處公告（08 產出的 ia_endpoints）。
成本面（5 m 網格，乘數越小越容易經過）：
  通用電子地圖水系細線 ≤3 m 0.08（主要依據，源自 1/5000 基本圖）；
  OSM 圳路/溝渠/排水 0.12、溪流 0.45；1979 灌溉圖紅線 ≤25 m 0.55、≤60 m 0.8（容許手繪偏移）；
  道路 ≤8 m 0.65（圳路常沿路形）；建物 12、主河道與水域面 40；坡度 ×(1+12·坡度)（圳路沿等高線、避免橫切陡坡）。
範圍：僅苗栗市市界內；市外端點截至市界。結果一律為「推測」，信心等級依沿既有水路比例、紅線貼合比例與高程是否順降判定。
用法：python -I scripts/10_route_canals.py
"""
import shutil, warnings
from pathlib import Path
import numpy as np, geopandas as gpd, pandas as pd
from rasterio import features
from rasterio.transform import from_origin
from scipy import ndimage as ndi
from skimage.graph import MCP_Geometric
from shapely.geometry import LineString
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/route.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
R = np.load(root / "data/clean/grid5m_red.npz"); dred = R["d"]; x0 = float(R["x0"]); y1 = float(R["y1"]); res = 5.0
H, W = dred.shape; T = from_origin(x0, y1, res, res)
rd = lambda l: gpd.read_file(work, layer=l).to_crs(3826)
def burn(geoms, buf=0):
    g = [x.buffer(buf) if buf else x for x in geoms if x is not None and not x.is_empty]
    return features.rasterize(((x, 1) for x in g), out_shape=(H, W), transform=T, all_touched=True).astype(bool) if g else np.zeros((H, W), bool)
ww = rd("waterways"); roads = rd("roads"); bld = rd("buildings"); water = rd("water")
canal = burn(ww[ww["class"].isin(["圳路", "溝渠", "排水"])].geometry, 4)
emap = burn(rd("emap_waterlines").geometry, 3)
stream = burn(ww[ww["class"] == "溪流"].geometry, 4)
river = burn(water.geometry) | burn(ww[ww["class"] == "河川"].geometry, 10)
road = burn(roads.geometry, 8)
bmask = burn(bld.geometry)
# 坡度：由 DTM 等高線的來源網格重建 → 用 07 的 DTM 點最簡單：重新讀取 20 m 網格並內插到 5 m
import zipfile, io
pts = []
with zipfile.ZipFile(root / "data/raw/gov/dtm/miaoli_20mdem_2025.zip") as z:
    for n in z.namelist():
        if not n.endswith(".grd"): continue
        a = np.loadtxt(io.BytesIO(z.read(n)), usecols=(0, 1, 2)); a = a[None, :] if a.ndim == 1 else a
        m = (a[:, 0] >= x0 - 40) & (a[:, 0] <= x0 + W * res + 40) & (a[:, 1] >= y1 - H * res - 40) & (a[:, 1] <= y1 + 40)
        if m.any(): pts.append(a[m])
P = np.vstack(pts); gx0 = P[:, 0].min(); gy1 = P[:, 1].max()
D = np.full((int(round((gy1 - P[:, 1].min()) / 20)) + 1, int(round((P[:, 0].max() - gx0) / 20)) + 1), np.nan)
D[np.round((gy1 - P[:, 1]) / 20).astype(int), np.round((P[:, 0] - gx0) / 20).astype(int)] = P[:, 2]
cx = (x0 + (np.arange(W) + .5) * res - gx0) / 20; cy = (gy1 - (y1 - (np.arange(H) + .5) * res)) / 20
CY, CX = np.meshgrid(cy, cx, indexing="ij")
dem = ndi.map_coordinates(np.nan_to_num(D, nan=np.nanmean(D)), [CY, CX], order=1).astype(np.float32)
gy, gx = np.gradient(dem, res); slope = np.hypot(gx, gy)
cost = np.ones((H, W), np.float32) * (1 + 12 * np.clip(slope, 0, 1.5))
cost = np.where(dred <= 60, cost * 0.8, cost); cost = np.where(dred <= 25, cost * (0.55 / 0.8), cost)
cost = np.where(road, cost * 0.65, cost)
cost = np.where(bmask, cost * 12, cost)
cost = np.where(river, cost * 40, cost)        # 主河道：圳路極少橫越
cost = np.where(stream, np.minimum(cost, 0.45), cost)
cost = np.where(canal, np.minimum(cost, 0.12), cost)
cost = np.where(emap, np.minimum(cost, 0.08), cost)
np.savez_compressed("/tmp/cost.npz", cost=cost, dem=dem)
ep = rd("ia_endpoints")
from shapely.geometry import box as _box
from shapely.ops import unary_union as _uu
from shapely.ops import nearest_points
city = _uu(rd("boundary").geometry); city_in = city.buffer(-3)
lim = city.buffer(550).intersection(_box(x0 + 10, y1 - H * res + 10, x0 + W * res - 10, y1 - 10))
rc = lambda x, y: (int((y1 - y) // res), int((x - x0) // res))
rows = []
mcp = MCP_Geometric(cost, fully_connected=True)
for code, grp in ep.groupby("code"):
    s = grp[grp.end == "起點"].geometry.iloc[0]; e = grp[grp.end == "迄點"].geometry.iloc[0]
    part = "" if (city.contains(s) and city.contains(e)) else "部分在市外，僅保留市界內段"
    inside = lambda p: lim.contains(p)
    if not inside(s) and not inside(e): continue
    if not inside(s): s = nearest_points(lim.exterior, s)[0]
    if not inside(e): e = nearest_points(lim.exterior, e)[0]
    a, b = rc(s.x, s.y), rc(e.x, e.y)
    mcp = MCP_Geometric(cost, fully_connected=True)
    mcp.find_costs([a], [b]); path = np.array(mcp.traceback(b))
    xy = np.c_[x0 + (path[:, 1] + .5) * res, y1 - (path[:, 0] + .5) * res]
    xy[0] = (s.x, s.y); xy[-1] = (e.x, e.y)
    pr, pc = path[:, 0], path[:, 1]
    z = dem[pr, pc]; zs = ndi.uniform_filter1d(z, 9)
    up = float(np.max(np.maximum.accumulate(zs[::-1])[::-1] - zs)) if len(zs) > 2 else 0.0   # 沿線最大逆坡
    f_emap = float(emap[pr, pc].mean()); f_wat = float((emap | canal | stream)[pr, pc].mean())
    f_osm = float((canal | stream)[pr, pc].mean()); f_red = float((dred[pr, pc] <= 25).mean())
    f_road = float(road[pr, pc].mean()); f_bld = float(bmask[pr, pc].mean())
    kind = grp.kind.iloc[0]
    conf = "高" if f_wat >= .85 else ("中" if (f_wat >= .6 or (f_wat >= .4 and f_red >= .4)) and f_bld < .1 else "低")
    if kind == "灌溉" and z[0] - z[-1] < -3: conf = "低"
    line = LineString(xy).simplify(3)
    line = line.intersection(city)
    if line.is_empty or line.length < 30: continue
    if line.geom_type != "LineString": line = max(line.geoms, key=lambda q: q.length)
    detour = line.length / max(s.distance(e), 1)
    flags = []
    if detour > 2.5: conf = "低"; flags.append(f"繞行比 {detour:.1f}")
    if kind == "灌溉" and up > 3: conf = "低"; flags.append(f"沿線逆坡 {up:.1f} m（重力灌溉不合理）")
    if f_wat < .3: flags.append("大部分路段無既有水系圖資，依紅線、路形與地形推估")
    if f_bld > .05: flags.append("穿越建物，可能為暗渠或推估有誤")
    rows.append(dict(rid=code, name=grp.name.iloc[0], kind=kind, length_m=round(line.length, 1), detour=round(detour, 2),
                     z_start=round(float(z[0]), 1), z_end=round(float(z[-1]), 1), max_up_m=round(up, 1),
                     on_emap=round(f_emap, 2), on_water=round(f_wat, 2), on_osm=round(f_osm, 2), on_red=round(f_red, 2), on_road=round(f_road, 2), on_bld=round(f_bld, 2),
                     conf=conf, basis="推測", status="", part=part, flag="；".join(flags), geometry=line))
g = gpd.GeoDataFrame(rows, crs=3826)
g["method"] = "最小成本路徑：通用電子地圖水系＋OSM水路＋1979灌溉圖紅線＋道路＋坡度"
g.to_file(work, layer="canal_routes", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
print(f"推估 {len(g)} 條，總長 {g.length_m.sum()/1000:.1f} km；信心 {g.conf.value_counts().to_dict()}")
print(g.drop(columns=["geometry", "method", "status"]).sort_values(["conf", "kind"]).to_string(index=False))
