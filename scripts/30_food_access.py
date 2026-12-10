"""30 飲料店、早餐店步行可及性：等時圈、步行商圈、村里涵蓋率（2026-12-03 18:10，Asia/Taipei, UTC+8）
兩個研究各自獨立，計算方式相同：
  路網：OSM 道路（同 scripts/20），步行 4.5 km/h、階梯 2.5 km/h，未計紅綠燈與穿越馬路等候
  人口：最小統計區三段年齡人口（113 年 12 月）按門牌數平均分配到區內各門牌點
  早餐外食人口＝成人（15 歲以上）×59.9％＋學童（0–14 歲人數×8/15）×69.5％（國健署 102–104 年國民營養健康狀況變遷調查）
  等時圈：所有店家為起點的多起點最短路徑；飲料 5／10／15 分鐘，早餐 3／5／10 分鐘；另算連鎖店單獨的等時圈
  步行商圈：每個位置歸給步行最快到達的那家店（15 分鐘內），用來比較每家店背後的居民數
輸入：drink_shops、bfast_shops（scripts/29）
輸出圖層：drink_iso、drink_market、bfast_iso、bfast_market、drink_villages、bfast_villages；web/data/food_summary.json
"""
import json, shutil, warnings
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import shape
from shapely.ops import unary_union
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
import rasterio.features as rf
from rasterio.transform import from_origin
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/food30.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = gpd.read_file(work, layer="boundary").to_crs(3826).union_all()
WALK = 4.5; BF_ADULT, BF_CHILD = 0.599, 0.695 * 8 / 15
# ---------- 人口分配到門牌 ----------
MA = gpd.read_file(root / "data/raw/gov/census/minarea_shp/G97_10005_U0200_2015.shp").to_crs(3826)
AG = pd.read_csv(root / "data/raw/gov/census/miaoli_county_age3_minarea_113Y12M.csv")
MA = MA.merge(AG[["CODEBASE", "A0A14_CNT", "A15A64_CNT", "A65UP_CNT"]], on="CODEBASE", how="inner")
FW = str.maketrans("０１２３４５６７８９", "0123456789")
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")
dp = dp[dp["鄉鎮市區代碼"] == "1000501"]
DP = gpd.GeoDataFrame(geometry=gpd.points_from_xy(dp["橫座標"].astype(float), dp["縱座標"].astype(float)), crs=3826)
DP = gpd.sjoin(DP, MA[["CODEBASE", "geometry"]], predicate="within").drop(columns="index_right")
n = DP.groupby("CODEBASE").size(); M2 = MA.set_index("CODEBASE")
for c, s in (("A0A14_CNT", "c014"), ("A15A64_CNT", "c1564"), ("A65UP_CNT", "c65")):
    DP[s] = DP.CODEBASE.map(M2[c] / n)
miss = MA[~MA.CODEBASE.isin(n.index) & (MA.A15A64_CNT + MA.A0A14_CNT + MA.A65UP_CNT > 0)]
if len(miss):
    rp = gpd.GeoDataFrame(dict(CODEBASE=miss.CODEBASE.values, c014=miss.A0A14_CNT.values, c1564=miss.A15A64_CNT.values, c65=miss.A65UP_CNT.values), geometry=miss.representative_point().values, crs=3826)
    DP = pd.concat([DP, rp], ignore_index=True)
DP = DP[DP.within(city)].copy()
DP["pop"] = DP.c014 + DP.c1564 + DP.c65; DP["eat"] = (DP.c1564 + DP.c65) * BF_ADULT + DP.c014 * BF_CHILD
V = gpd.read_file(work, layer="villages").to_crs(3826)
DP = gpd.sjoin(DP, V[["VILLNAME", "geometry"]], predicate="within", how="left").drop(columns="index_right")
print(f"人口點 {len(DP):,}，人口合計 {DP['pop'].sum():,.0f}（村里統計 {V['pop'].sum():,}）")
# ---------- 步行路網 ----------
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
        for a, b in zip(cs[:-1], cs[1:]):
            i, j = nid(a), nid(b); t = float(np.hypot(a[0] - b[0], a[1] - b[1])) / (sp / 3.6) / 60
            u += [i, j]; v += [j, i]; w += [t, t]
XY = np.array(xy); MAT = coo_matrix((w, (u, v)), shape=(len(XY), len(XY))).tocsr(); TN = cKDTree(XY)
def access(shops, limit=30):
    """回傳函式：任意點 → (步行分鐘, 最近店家索引)"""
    _, sn = TN.query(np.c_[shops.geometry.x, shops.geometry.y])
    us = np.unique(sn); tmin, _, srcn = dijkstra(MAT, indices=us, min_only=True, return_predecessors=True, limit=limit)
    n2s = {nd: k for k, nd in zip(range(len(shops)), sn)}
    def f(xs, ys):
        d, nn = TN.query(np.c_[xs, ys]); t = tmin[nn] + d / (WALK / 3.6) / 60; t[d > 150] = np.inf
        s = np.array([n2s.get(srcn[k], -1) if np.isfinite(tmin[k]) else -1 for k in nn])
        return np.minimum(t, 60), s
    return f
# 網格（等時圈與商圈）
RS = 20; x0, y0, x1, y1 = city.bounds; W = int((x1 - x0) / RS) + 1; H = int((y1 - y0) / RS) + 1
tr = from_origin(x0, y1, RS, RS); gx = x0 + (np.arange(W) + .5) * RS; gy = y1 - (np.arange(H) + .5) * RS
GX, GY = np.meshgrid(gx, gy); inside = rf.rasterize([(city, 1)], out_shape=(H, W), transform=tr).astype(bool)
def polys(mask):
    ps = [shape(g) for g, val in rf.shapes(mask.astype("uint8"), mask=mask, transform=tr) if val == 1]
    return unary_union(ps).buffer(20).buffer(-20).simplify(8).intersection(city) if ps else None
def study(tag, shops, bands, wcol, wlab, chain_col="chain"):
    shops = shops.reset_index(drop=True)
    out_iso = []; summ = {}
    for setname, sub in (("全部店家", shops), ("連鎖店", shops[shops[chain_col] == "是"].reset_index(drop=True))):
        f = access(sub); t, _ = f(GX.ravel(), GY.ravel()); t = t.reshape(H, W)
        prev = None
        for b in bands:
            g = polys((t <= b) & inside)
            if g is None: continue
            ring = g if prev is None else g.difference(prev)
            out_iso.append(dict(iid=f"{tag}-{'all' if setname == '全部店家' else 'chain'}-{b}", shopset=setname, minutes=b, band=f"{b} 分鐘內",
                                area_km2=round(g.area / 1e6, 2), geometry=ring))
            prev = g
        tp, _ = f(DP.geometry.x.values, DP.geometry.y.values)
        summ[setname] = {str(b): dict(pop=int(DP["pop"][tp <= b].sum()), pop_pct=round(float(DP["pop"][tp <= b].sum() / DP["pop"].sum() * 100), 1),
                                      w=int(DP[wcol][tp <= b].sum()), w_pct=round(float(DP[wcol][tp <= b].sum() / DP[wcol].sum() * 100), 1)) for b in bands}
        if setname == "全部店家": T_all = tp
        else: T_chain = tp
    ISO = gpd.GeoDataFrame(out_iso, crs=3826); ISO["status"] = ""; ISO["note"] = ""
    # 步行商圈：最快到達的店（15 分鐘內）
    f = access(shops); t, s = f(GX.ravel(), GY.ravel()); t = t.reshape(H, W); s = s.reshape(H, W)
    s = np.where((t <= 15) & inside, s, -1)
    mk = []
    for gm, val in rf.shapes(s.astype("int32"), mask=s >= 0, transform=tr):
        mk.append(dict(idx=int(val), geometry=shape(gm)))
    MK = gpd.GeoDataFrame(mk, crs=3826).dissolve(by="idx").reset_index()
    MK["geometry"] = MK.geometry.buffer(0).simplify(8)
    tp, sp = f(DP.geometry.x.values, DP.geometry.y.values); ok = (tp <= 15) & (sp >= 0)
    agg = pd.DataFrame(dict(s=sp[ok], pop=DP["pop"].values[ok], w=DP[wcol].values[ok])).groupby("s").sum()
    shops["market_pop"] = shops.index.map(agg["pop"]).fillna(0).round(0).astype(int)
    shops["market_w"] = shops.index.map(agg["w"]).fillna(0).round(0).astype(int)
    MK = MK.merge(shops[[shops.columns[0], "name", "brand", "stype", "chain", "market_pop", "market_w"]], left_on="idx", right_index=True)
    MK = MK.rename(columns={shops.columns[0]: "shop_id"}); MK["mid"] = [f"{tag}M{i:03d}" for i in range(len(MK))]
    MK["status"] = ""; MK["note"] = ""; MK = MK.drop(columns="idx")
    # 每家店 5 分鐘步行範圍內的居民（不扣競爭）
    _, sn = TN.query(np.c_[shops.geometry.x, shops.geometry.y])
    dn, pn = TN.query(np.c_[DP.geometry.x, DP.geometry.y])
    tt = dijkstra(MAT, indices=sn, limit=bands[1] + 1)
    P5 = []
    for k in range(len(shops)):
        tk = tt[k][pn] + dn / (WALK / 3.6) / 60
        P5.append(int(DP["pop"].values[tk <= bands[1]].sum()))
    shops[f"pop_{bands[1]}min"] = P5
    # 村里
    DP["t_all"] = T_all; DP["t_chain"] = T_chain
    VV = V[["VILLNAME", "VILLCODE", "pop", "geometry"]].copy()
    for b in bands[:2]:
        r = DP.assign(ok=DP.t_all <= b).groupby("VILLNAME").apply(lambda g: np.average(g.ok, weights=g[wcol]) * 100 if g[wcol].sum() > 0 else np.nan)
        VV[f"cov_{b}"] = VV.VILLNAME.map(r).round(1)
    rc = DP.assign(ok=DP.t_chain <= bands[1]).groupby("VILLNAME").apply(lambda g: np.average(g.ok, weights=g[wcol]) * 100 if g[wcol].sum() > 0 else np.nan)
    VV[f"cov_chain_{bands[1]}"] = VV.VILLNAME.map(rc).round(1)
    med = DP[np.isfinite(DP.t_all)].groupby("VILLNAME").apply(lambda g: float(np.median(np.repeat(g.t_all.values, np.maximum(1, np.round(g[wcol].values * 2).astype(int))))))
    VV["t_median"] = VV.VILLNAME.map(med).round(1).where(lambda x: x < 60)   # 60 分鐘內到不了任何店者記為空值
    VV["w"] = VV.VILLNAME.map(DP.groupby("VILLNAME")[wcol].sum()).round(0).astype("Int64")
    jn = gpd.sjoin(shops[["geometry"]], VV[["VILLNAME", "geometry"]], predicate="within")
    VV["shops"] = VV.VILLNAME.map(jn.groupby("VILLNAME").size()).fillna(0).astype(int)
    jc = gpd.sjoin(shops[shops[chain_col] == "是"][["geometry"]], VV[["VILLNAME", "geometry"]], predicate="within")
    VV["shops_chain"] = VV.VILLNAME.map(jc.groupby("VILLNAME").size()).fillna(0).astype(int)
    VV = VV.rename(columns={"w": wlab, "VILLCODE": "vid"}); VV["status"] = ""; VV["note"] = ""
    return shops, ISO, MK, VV, summ
D = gpd.read_file(work, layer="drink_shops").to_crs(3826); F = gpd.read_file(work, layer="bfast_shops").to_crs(3826)
D = D[D.stype.isin(["連鎖手搖", "獨立手搖"])]   # 本研究只看手搖飲；咖啡館不納入
D2, DI, DM, DV, DS = study("D", D, [5, 10, 15], "pop", "res")
F2, FI, FM, FV, FS = study("F", F, [3, 5, 10], "eat", "eaters")
for X, lyr in ((D2, "drink_shops"), (F2, "bfast_shops")): X.to_file(work, layer=lyr, driver="GPKG")
DI.to_file(work, layer="drink_iso", driver="GPKG"); FI.to_file(work, layer="bfast_iso", driver="GPKG")
DM.to_file(work, layer="drink_market", driver="GPKG"); FM.to_file(work, layer="bfast_market", driver="GPKG")
DV.to_file(work, layer="drink_villages", driver="GPKG"); FV.to_file(work, layer="bfast_villages", driver="GPKG")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
D2.drop(columns="geometry").to_csv(root / "data/clean/drink_shops_20261203.csv", index=False); F2.drop(columns="geometry").to_csv(root / "data/clean/bfast_shops_20261203.csv", index=False)
DV.drop(columns="geometry").to_csv(root / "data/clean/drink_villages_20261203.csv", index=False); FV.drop(columns="geometry").to_csv(root / "data/clean/bfast_villages_20261203.csv", index=False)
def yrs(X):
    y = X.est_year.dropna().astype(int)
    bins = [(0, 1999, "1999 以前"), (2000, 2009, "2000–2009"), (2010, 2019, "2010–2019"), (2020, 2022, "2020–2022"), (2023, 2026, "2023–2026")]
    return dict(n=int(len(y)), bins={lab: int(((y >= a) & (y <= b)).sum()) for a, b, lab in bins})
def brands(X):
    g = X[X.chain == "是"].groupby("brand").agg(n=("name", "size"), pop=("market_pop", "sum")).sort_values(["n", "pop"], ascending=False)
    return [dict(brand=k, n=int(r.n), market_pop=int(r["pop"])) for k, r in g.iterrows()]
def shoplist(X, wcol, idc):
    return X.sort_values("market_pop", ascending=False)[[idc, "name", "brand", "stype", "chain", "village", "est_year", "market_pop", wcol, X.columns[X.columns.str.startswith("pop_")][0]]].rename(columns={idc: "key", wcol: "market_w"}).assign(est_year=lambda d: d.est_year.astype("Int64").astype(object).where(d.est_year.notna(), None)).to_dict("records")
S = dict(generated="2026-12-03 18:10（Asia/Taipei, UTC+8）",
         people=dict(pop=int(round(DP["pop"].sum())), eaters=int(round(DP.eat.sum())), bf_adult=BF_ADULT, bf_child=round(BF_CHILD, 3)),
         drink=dict(n=int(len(D2)), kinds=D2.stype.value_counts().to_dict(), chain=int((D2.chain == "是").sum()), brands=brands(D2), years=yrs(D2), cover=DS,
                    sites=D2.site.value_counts().to_dict(), villages=DV.drop(columns="geometry").replace({np.nan: None}).to_dict("records"),
                    shops=shoplist(D2, "market_w", "did"), bands=[5, 10, 15]),
         bfast=dict(n=int(len(F2)), kinds=F2.stype.value_counts().to_dict(), chain=int((F2.chain == "是").sum()), brands=brands(F2), years=yrs(F2), cover=FS,
                    sites=F2.site.value_counts().to_dict(), villages=FV.drop(columns="geometry").replace({np.nan: None}).to_dict("records"),
                    shops=shoplist(F2, "market_w", "fbid"), bands=[3, 5, 10]))
(root / "web/data/food_summary.json").write_text(json.dumps(S, ensure_ascii=False, indent=1, default=str))
print(json.dumps(dict(d=S["drink"]["cover"], f=S["bfast"]["cover"]), ensure_ascii=False))
print(DV[["VILLNAME", "res", "shops", "cov_5", "cov_10", "t_median"]].sort_values("cov_10").to_string())
print(FV[["VILLNAME", "eaters", "shops", "cov_3", "cov_5", "t_median"]].sort_values("cov_5").to_string())
