"""33 公園近用專區：遊樂設施、樹蔭、步行等時圈、服務範圍與村里涵蓋率（2026-12-03 19:30，Asia/Taipei, UTC+8）
公園：parks_audit（scripts/14 人工清查 14 處，寵物公園 2 處不列入一般近用）
遊樂設施：OSM leisure=playground（面）與 playground=*（點，如溜滑梯），落在公園 30 m 內即視為該公園有遊具
樹蔭：parks_audit.tree_pct（國土測繪中心正射影像推估的樹冠比例），≥30% 視為有樹蔭；另以 25%、35% 做敏感度
公園類型：遊具＋樹蔭／只有遊具／只有樹蔭／一般公園與廣場
等時圈：公園邊界每 25 m 取一點為入口近似，步行 4.5 km/h，5／10／15 分鐘
服務範圍：每個位置歸給步行最快到達的公園（15 分鐘內），計居民、0–14 歲、65 歲以上，與每人可分得的公園面積
人口：最小統計區三段年齡人口（113 年 12 月）按門牌平均分配
"""
import json, shutil, warnings
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd, pyogrio
from shapely.geometry import shape, Point
from shapely.ops import unary_union
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
import rasterio.features as rf
from rasterio.transform import from_origin
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/parks33.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = gpd.read_file(work, layer="boundary").to_crs(3826).union_all(); WALK = 4.5; SHADE = 30
# ---------- 公園、遊具、樹蔭 ----------
P = gpd.read_file(work, layer="parks_audit").to_crs(3826)
P = P[P.category != "寵物公園"].copy()
b = gpd.GeoSeries([city], crs=3826).to_crs(4326).total_bounds
pg = []
for lyr, wh in (("multipolygons", "leisure='playground'"), ("points", "other_tags LIKE '%playground%'")):
    g = pyogrio.read_dataframe(root / "data/raw/osm/taiwan-261129.osm.pbf", layer=lyr, bbox=tuple(b), where=wh)
    g = g.set_crs(4326, allow_override=True).to_crs(3826); g["geometry"] = g.geometry.representative_point() if lyr == "multipolygons" else g.geometry
    pg.append(g[["geometry"]])
PG = pd.concat(pg, ignore_index=True); PG = PG[PG.within(city)]
print("遊具點", len(PG))
# 「兒童遊戲場（公園內設施）」本身是遊具：併入 50 m 內的公園，否則獨立成一處
kid = P[P.category.str.startswith("兒童遊戲場")]; P = P[~P.category.str.startswith("兒童遊戲場")].copy()
PG = pd.concat([PG, gpd.GeoDataFrame(geometry=kid.geometry.representative_point(), crs=3826)], ignore_index=True)
for i, r in kid.iterrows():
    d = P.distance(r.geometry)
    if d.min() > 50: P = pd.concat([P, gpd.GeoDataFrame([r], crs=3826)])
P = P.reset_index(drop=True)
P["n_play"] = [int((PG.distance(g) <= 30).sum()) for g in P.geometry]
P["play"] = np.where(P.n_play > 0, "有", "無"); P["shade"] = np.where(P.tree_pct >= SHADE, "有", "無")
P["ptype"] = np.select([(P.play == "有") & (P.shade == "有"), P.play == "有", P.shade == "有"], ["遊具＋樹蔭", "只有遊具", "只有樹蔭"], "一般公園與廣場")
P["name"] = P.name.fillna("（未命名）" + P.category)
P["pid"] = [f"PK{i:02d}" for i in range(len(P))]
print(P[["name", "category", "area_m2", "tree_pct", "n_play", "ptype"]].to_string())
# ---------- 人口（同 scripts/30） ----------
MA = gpd.read_file(root / "data/raw/gov/census/minarea_shp/G97_10005_U0200_2015.shp").to_crs(3826)
AG = pd.read_csv(root / "data/raw/gov/census/miaoli_county_age3_minarea_113Y12M.csv")
MA = MA.merge(AG[["CODEBASE", "A0A14_CNT", "A15A64_CNT", "A65UP_CNT"]], on="CODEBASE", how="inner")
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")
dp = dp[dp["鄉鎮市區代碼"] == "1000501"]
DP = gpd.GeoDataFrame(geometry=gpd.points_from_xy(dp["橫座標"].astype(float), dp["縱座標"].astype(float)), crs=3826)
DP = gpd.sjoin(DP, MA[["CODEBASE", "geometry"]], predicate="within").drop(columns="index_right")
n = DP.groupby("CODEBASE").size(); M2 = MA.set_index("CODEBASE")
for c, s in (("A0A14_CNT", "kid"), ("A15A64_CNT", "mid"), ("A65UP_CNT", "old")): DP[s] = DP.CODEBASE.map(M2[c] / n)
miss = MA[~MA.CODEBASE.isin(n.index) & (MA.A15A64_CNT + MA.A0A14_CNT + MA.A65UP_CNT > 0)]
if len(miss): DP = pd.concat([DP, gpd.GeoDataFrame(dict(kid=miss.A0A14_CNT.values, mid=miss.A15A64_CNT.values, old=miss.A65UP_CNT.values), geometry=miss.representative_point().values, crs=3826)], ignore_index=True)
DP = DP[DP.within(city)].copy(); DP["pop"] = DP.kid + DP.mid + DP.old
V = gpd.read_file(work, layer="villages").to_crs(3826)
DP = gpd.sjoin(DP, V[["VILLNAME", "geometry"]], predicate="within", how="left").drop(columns="index_right")
GRP = {"pop": "全體居民", "kid": "0–14 歲", "old": "65 歲以上"}
# ---------- 路網 ----------
R0 = gpd.read_file(work, layer="roads").to_crs(3826)
key = {}; xy = []; u = []; v = []; w = []
def nid(c):
    k = (round(c[0], 1), round(c[1], 1))
    if k not in key: key[k] = len(xy); xy.append(k)
    return key[k]
for hw, g in zip(R0.highway, R0.geometry):
    if hw in ("trunk", "proposed", "construction"): continue
    sp = WALK if hw != "steps" else 2.5
    for line in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        cs = list(line.coords)
        for a, bb in zip(cs[:-1], cs[1:]):
            i, j = nid(a), nid(bb); t = float(np.hypot(a[0] - bb[0], a[1] - bb[1])) / (WALK / 3.6) / 60
            u += [i, j]; v += [j, i]; w += [t, t]
XY = np.array(xy); MAT = coo_matrix((w, (u, v)), shape=(len(XY), len(XY))).tocsr(); TN = cKDTree(XY)
def entries(parks):
    pts, own = [], []
    for k, g in zip(parks.index, parks.geometry):
        ring = g.boundary; n_ = max(int(ring.length // 25), 4)
        for i in range(n_): pts.append(ring.interpolate(i / n_, normalized=True).coords[0]); own.append(k)
    return np.array(pts), np.array(own)
def access(parks, limit=30):
    E, own = entries(parks); d0, sn = TN.query(E); ok = d0 <= 80; E, own, sn = E[ok], own[ok], sn[ok]
    us, first = np.unique(sn, return_index=True)
    tmin, _, srcn = dijkstra(MAT, indices=us, min_only=True, return_predecessors=True, limit=limit)
    n2p = {nd: own[f] for nd, f in zip(us, first)}
    def f(xs, ys, inside_poly=None):
        d, nn = TN.query(np.c_[xs, ys]); t = tmin[nn] + d / (WALK / 3.6) / 60; t[d > 150] = np.inf
        s = np.array([n2p.get(srcn[k], -1) if np.isfinite(tmin[k]) else -1 for k in nn])
        return np.minimum(t, 60), s
    return f
RS = 20; x0, y0, x1, y1 = city.bounds; W = int((x1 - x0) / RS) + 1; H = int((y1 - y0) / RS) + 1
tr = from_origin(x0, y1, RS, RS); gx = x0 + (np.arange(W) + .5) * RS; gy = y1 - (np.arange(H) + .5) * RS
GX, GY = np.meshgrid(gx, gy); inside = rf.rasterize([(city, 1)], out_shape=(H, W), transform=tr).astype(bool)
def polys(mask):
    ps = [shape(g) for g, val in rf.shapes(mask.astype("uint8"), mask=mask, transform=tr) if val == 1]
    return unary_union(ps).buffer(20).buffer(-20).simplify(8).intersection(city) if ps else None
BANDS = [5, 10, 15]
SETS = {"全部公園": P, "遊具＋樹蔭": P[P.ptype == "遊具＋樹蔭"], "有遊具": P[P.play == "有"], "有樹蔭": P[P.shade == "有"]}
iso, cover, Tset = [], {}, {}
for sname, sub in SETS.items():
    if not len(sub): continue
    f = access(sub); t, _ = f(GX.ravel(), GY.ravel()); t = t.reshape(H, W); prev = None
    for bd in BANDS:
        g = polys((t <= bd) & inside)
        if g is None: continue
        iso.append(dict(iid=f"P-{list(SETS).index(sname)}-{bd}", pset=sname, minutes=bd, band=f"{bd} 分鐘內", area_km2=round(g.area / 1e6, 2), geometry=g if prev is None else g.difference(prev))); prev = g
    tp, _ = f(DP.geometry.x.values, DP.geometry.y.values); Tset[sname] = tp
    cover[sname] = {str(bd): {k: dict(n=int(DP[k][tp <= bd].sum()), pct=round(float(DP[k][tp <= bd].sum() / DP[k].sum() * 100), 1)) for k in GRP} for bd in BANDS}
ISO = gpd.GeoDataFrame(iso, crs=3826); ISO["status"] = ""; ISO["note"] = ""
# 服務範圍（全部公園）
f = access(P); t, s = f(GX.ravel(), GY.ravel()); t = t.reshape(H, W); s = s.reshape(H, W); s = np.where((t <= 15) & inside, s, -1)
SV = gpd.GeoDataFrame([dict(idx=int(val), geometry=shape(gm)) for gm, val in rf.shapes(s.astype("int32"), mask=s >= 0, transform=tr)], crs=3826).dissolve(by="idx").reset_index()
SV["geometry"] = SV.geometry.buffer(0).simplify(8)
tp, sp = f(DP.geometry.x.values, DP.geometry.y.values); ok = (tp <= 15) & (sp >= 0)
agg = pd.DataFrame(dict(s=sp[ok], pop=DP["pop"].values[ok], kid=DP.kid.values[ok], old=DP.old.values[ok])).groupby("s").sum()
for k in GRP: P[f"sv_{k}"] = P.index.map(agg[k]).fillna(0).round(0).astype(int)
P["m2_per_res"] = np.where(P.sv_pop > 0, (P.area_m2 / P.sv_pop).round(2), np.nan)
# 每處公園 10 分鐘步行範圍內的人（不扣競爭）
for k in GRP: P[f"w10_{k}"] = 0
for i in P.index:
    fi = access(P.loc[[i]], limit=11); ti, _ = fi(DP.geometry.x.values, DP.geometry.y.values)
    for k in GRP: P.loc[i, f"w10_{k}"] = int(round(DP[k][ti <= 10].sum()))
SV = SV.merge(P[["pid", "name", "ptype", "area_m2", "sv_pop", "sv_kid", "sv_old", "m2_per_res"]], left_on="idx", right_index=True).drop(columns="idx")
SV["sid"] = ["SV" + p for p in SV.pid]; SV["status"] = ""; SV["note"] = ""
# 村里
DP["t_all"] = Tset["全部公園"]; DP["t_best"] = Tset.get("遊具＋樹蔭", np.full(len(DP), np.inf))
VV = V[["VILLNAME", "VILLCODE", "pop", "age_0_14", "age_65p", "geometry"]].copy()
def share(col, th, w):
    r = DP.assign(ok=DP[col] <= th).groupby("VILLNAME").apply(lambda g: np.average(g.ok, weights=g[w]) * 100 if g[w].sum() > 0 else np.nan)
    return VV.VILLNAME.map(r).round(1)
VV["cov5"] = share("t_all", 5, "pop"); VV["cov10"] = share("t_all", 10, "pop"); VV["cov10_kid"] = share("t_all", 10, "kid"); VV["cov10_old"] = share("t_all", 10, "old")
VV["best10"] = share("t_best", 10, "pop"); VV["best10_kid"] = share("t_best", 10, "kid")
med = DP[np.isfinite(DP.t_all)].groupby("VILLNAME").apply(lambda g: float(np.median(np.repeat(g.t_all.values, np.maximum(1, np.round(g["pop"].values * 2).astype(int))))))
VV["t_median"] = VV.VILLNAME.map(med).round(1).where(lambda x: x < 60)
jn = gpd.sjoin(P[["geometry"]].assign(geometry=P.representative_point()), VV[["VILLNAME", "geometry"]], predicate="within")
VV["parks"] = VV.VILLNAME.map(jn.groupby("VILLNAME").size()).fillna(0).astype(int)
VV = VV.rename(columns={"VILLCODE": "vid"}); VV["status"] = ""; VV["note"] = ""
# 樹蔭門檻敏感度
sens = {str(th): dict(n_shade=int((P.tree_pct >= th).sum()), n_best=int(((P.tree_pct >= th) & (P.play == "有")).sum())) for th in (25, 30, 35)}
# ---------- 輸出 ----------
PO = P[["pid", "name", "category", "ptype", "play", "n_play", "shade", "tree_pct", "green_pct", "area_m2", "official", "sv_pop", "sv_kid", "sv_old", "m2_per_res", "w10_pop", "w10_kid", "w10_old", "status", "note", "geometry"]].copy()
PO["note"] = ""; PO["status"] = ""
PO.to_file(work, layer="park_sites", driver="GPKG"); ISO.to_file(work, layer="park_iso", driver="GPKG"); SV.to_file(work, layer="park_service", driver="GPKG"); VV.to_file(work, layer="park_villages", driver="GPKG")
PG.assign(gid=[f"PG{i:02d}" for i in range(len(PG))], status="", note="").to_file(work, layer="park_playgrounds", driver="GPKG")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
PO.drop(columns="geometry").to_csv(root / "data/clean/park_sites_20261203.csv", index=False); VV.drop(columns="geometry").to_csv(root / "data/clean/park_villages_20261203.csv", index=False)
tot = {k: int(round(DP[k].sum())) for k in GRP}
S = dict(generated="2026-12-03 19:30（Asia/Taipei, UTC+8）", shade_threshold=SHADE, shade_sens=sens, totals=tot, groups=GRP, bands=BANDS, cover=cover,
         n_play_points=int(len(PG)), types=P.ptype.value_counts().to_dict(),
         parks=PO.drop(columns="geometry").replace({np.nan: None}).sort_values("sv_pop", ascending=False).to_dict("records"),
         villages=VV.drop(columns="geometry").replace({np.nan: None}).to_dict("records"))
(root / "web/data/park_summary.json").write_text(json.dumps(S, ensure_ascii=False, indent=1, default=str))
print(json.dumps(cover, ensure_ascii=False)); print(sens)
print(PO[["name", "ptype", "area_m2", "sv_pop", "sv_kid", "m2_per_res", "w10_pop"]].to_string())
print(VV[["VILLNAME", "pop", "parks", "cov5", "cov10", "cov10_kid", "best10", "t_median"]].sort_values("cov10").to_string())
