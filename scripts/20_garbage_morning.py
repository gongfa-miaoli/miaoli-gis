#!/usr/bin/env python3
"""早晨定點收運的等時圈，與垃圾堆頭、鄰里人口特徵的比對。
問題：早晨定點（06:40–08:20，10 處）是為「晚上無法投丟的鄉親」而設。堆頭是否落在早晨定點到不了的地方？
      堆頭多的里，人口與住宅型態有什麼特徵？
方法：
  1 等時圈：以 10 處早晨定點為起點，在 OSM 道路網上做多源最短路徑。
      步行 4.5 km/h（含人行道、巷道；不含快速道路）；機車依道路等級 22–40 km/h（不走人行道、步道、階梯），未計單行道與號誌。
      門檻：步行 5、10 分鐘；機車 3、5 分鐘（出門上班順路丟垃圾的合理繞行）。
  2 堆頭與全市建物（門牌去重）比較：落在各等時圈內的比例；同時看晚間路線距離。
  3 人口特徵：村里人口（115 年 10 月：戶數、人口密度、0–14、15–64、65 歲以上比例）；
      門牌推估住宅型態：同一門牌號下有 4 個以上門牌單位（多樓層、多戶）的建物，視為集合住宅；計算各點 150 m 內的門牌單位數與集合住宅單位比例。
  4 里別：每千戶通報數、A 熱點數，與里特徵做 Spearman 等級相關（n=28，僅供方向參考）。
用法：python -I scripts/20_garbage_morning.py（需先執行 18、19）
"""
import re, json, shutil, warnings, sys
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point, shape
from shapely.ops import unary_union
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy.stats import spearmanr
import rasterio.features as rf
from rasterio.transform import from_origin
warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parent))
from garbage_geocode import root, work, city, dp, FW
HS = gpd.read_file(work, layer="garbage_hotspots"); FX = gpd.read_file(work, layer="garbage_fixed")
vil = gpd.read_file(work, layer="villages").to_crs(3826)
R0 = gpd.read_file(work, layer="roads").to_crs(3826)
WALK_KMH = 4.5
SCOOT = {"primary": 40, "primary_link": 30, "secondary": 38, "tertiary": 32, "tertiary_link": 25, "unclassified": 28, "residential": 22,
         "living_street": 12, "service": 15, "track": 12, "trunk": 40, "trunk_link": 30}
def graph(mode):
    key = {}; xy = []; u = []; v = []; w = []
    def nid(c):
        k = (round(c[0], 1), round(c[1], 1))
        if k not in key: key[k] = len(xy); xy.append(k)
        return key[k]
    for hw, g in zip(R0.highway, R0.geometry):
        if mode == "walk":
            if hw in ("trunk", "proposed", "construction"): continue
            sp = WALK_KMH if hw != "steps" else 2.5
        else:
            sp = SCOOT.get(hw)
            if not sp: continue
        for line in (g.geoms if g.geom_type.startswith("Multi") else [g]):
            cs = list(line.coords)
            for a, b in zip(cs[:-1], cs[1:]):
                i, j = nid(a), nid(b); d = float(np.hypot(a[0] - b[0], a[1] - b[1])); t = d / (sp / 3.6) / 60
                u += [i, j]; v += [j, i]; w += [t, t]
    XY = np.array(xy); return XY, coo_matrix((w, (u, v)), shape=(len(XY), len(XY))).tocsr(), cKDTree(XY)
NET = {}
for mode in ("walk", "scooter"):
    XY, M, T = graph(mode)
    _, src = T.query(np.c_[FX.geometry.x, FX.geometry.y])
    tmin, _, srcn = dijkstra(M, indices=np.unique(src), min_only=True, return_predecessors=True, limit=30)
    NET[mode] = (XY, T, tmin, srcn, {n: k for k, n in zip(FX.index, src)})
def t_to_fixed(mode, xs, ys, cap=60):
    XY, T, tmin, srcn, n2f = NET[mode]
    d, n = T.query(np.c_[xs, ys]); t = tmin[n] + d / (WALK_KMH / 3.6) / 60   # 離路網的一小段以步行計
    t[d > 150] = np.inf
    f = [FX.loc[n2f[srcn[k]], "name"] if np.isfinite(tmin[k]) and srcn[k] in n2f else "" for k in n]
    return np.minimum(t, cap), f
# ---------- 等時圈面 ----------
R = 20; x0, y0, x1, y1 = city.bounds; W = int((x1 - x0) / R) + 1; H = int((y1 - y0) / R) + 1
tr = from_origin(x0, y1, R, R)
gx = x0 + (np.arange(W) + .5) * R; gy = y1 - (np.arange(H) + .5) * R; GX, GY = np.meshgrid(gx, gy)
inside = rf.rasterize([(city, 1)], out_shape=(H, W), transform=tr).astype(bool)
iso = []
for mode, ths, lab in (("walk", (5, 10), "步行"), ("scooter", (3, 5), "機車")):
    t, _ = t_to_fixed(mode, GX.ravel(), GY.ravel()); t = t.reshape(H, W)
    if mode == "scooter":
        XYw, Tw = NET["walk"][0], NET["walk"][1]
    for th in ths:
        m = (t <= th) & inside
        polys = [shape(g) for g, val in rf.shapes(m.astype("uint8"), mask=m, transform=tr) if val == 1]
        if not polys: continue
        g = unary_union(polys).buffer(20).buffer(-20).simplify(10).intersection(city)
        iso.append(dict(iid=f"{mode}-{th}", mode=lab, minutes=th, label=f"{lab} {th} 分鐘", area_km2=round(g.area / 1e6, 2), geometry=g))
ISO = gpd.GeoDataFrame(iso, crs=3826)
# ---------- 門牌：建物與住宅型態 ----------
dp2 = dp.copy(); dp2["bkey"] = dp2.road + "|" + dp2.lane + "|" + dp2.alley + "|" + dp2.num.fillna("") + "|" + dp2.area
units = dp2.groupby("bkey").size(); dp2["units"] = dp2.bkey.map(units); dp2["apt"] = dp2.units >= 4
bl = dp2.drop_duplicates("bkey").copy()
TU = cKDTree(np.c_[dp2.x, dp2.y])
def around(x, y, r=150):
    idx = TU.query_ball_point([x, y], r); g = dp2.iloc[idx]
    return len(g), (g.apt.mean() * 100 if len(g) else np.nan)
for mode in ("walk", "scooter"):
    HS[f"t_{mode}_fx"], HS[f"fx_{mode}"] = t_to_fixed(mode, HS.geometry.x.values, HS.geometry.y.values)
    bl[f"t_{mode}_fx"], _ = t_to_fixed(mode, bl.x.values, bl.y.values)
HS["t_walk_fx"] = HS.t_walk_fx.round(1); HS["t_scooter_fx"] = HS.t_scooter_fx.round(1)
a = [around(p.x, p.y) for p in HS.geometry]; HS["units_150m"] = [x[0] for x in a]; HS["apt_pct_150m"] = [round(x[1], 1) for x in a]
# 村里特徵
vj = gpd.sjoin(HS[["hid", "geometry"]], vil[["VILLNAME", "geometry"]], how="left", predicate="within").drop_duplicates("hid").set_index("hid")
HS["village"] = HS.hid.map(vj.VILLNAME).fillna("")
VA = vil.set_index("VILLNAME")
for c, n in (("work_pct", None), ("elderly_pct", "elderly_pct"), ("child_pct", "child_pct"), ("density", "density")):
    if n: HS[c] = HS.village.map(VA[n]).round(1)
VA["work_pct"] = (VA.age_15_64 / VA["pop"] * 100).round(1); HS["work_pct"] = HS.village.map(VA.work_pct)
# ---------- 比較：堆頭 vs 全市建物 ----------
hb = HS[HS.tier != "C 新聞報導"].copy(); w = np.maximum(hb.n_reports.astype(float), 1)
def share(s, th): return round(float((s <= th).mean() * 100), 1)
def wshare(s, th): return round(float(np.average(s <= th, weights=w) * 100), 1)
cmp_ = {}
for mode, ths in (("walk", (5, 10)), ("scooter", (3, 5))):
    for th in ths:
        cmp_[f"{mode}{th}"] = dict(hs=share(hb[f"t_{mode}_fx"], th), hs_w=wshare(hb[f"t_{mode}_fx"], th), ctl=share(bl[f"t_{mode}_fx"], th))
bl_apt = []
for x, y in zip(bl.x.values[::5], bl.y.values[::5]): bl_apt.append(around(x, y)[1])
from scipy.stats import mannwhitneyu
cmp_["apt_pct_150m"] = dict(hs=round(float(np.nanmedian(hb.apt_pct_150m)), 1), ctl=round(float(np.nanmedian(bl_apt)), 1),
                            p=round(float(mannwhitneyu(hb.apt_pct_150m.dropna(), pd.Series(bl_apt).dropna()).pvalue), 3))
for mode in ("walk", "scooter"):
    cmp_[f"t_{mode}_median"] = dict(hs=round(float(hb[f"t_{mode}_fx"].median()), 1), ctl=round(float(bl[f"t_{mode}_fx"].median()), 1),
                                    p=round(float(mannwhitneyu(hb[f"t_{mode}_fx"], bl[f"t_{mode}_fx"]).pvalue), 3))
cmp_["units_150m"] = dict(hs=int(np.median(hb.units_150m)), ctl=int(np.median([around(x, y)[0] for x, y in zip(bl.x.values[::5], bl.y.values[::5])])))
# 交叉：沿線型 × 是否在機車 5 分鐘內
xt = pd.crosstab(hb.htype, hb.t_scooter_fx <= 5).rename(columns={True: "機車5分內", False: "機車5分外"})
# ---------- 里別 ----------
rows = []
for v in vil.itertuples():
    g = hb[hb.village == v.VILLNAME]; b = bl[[v.geometry.contains(Point(x, y)) for x, y in zip(bl.x, bl.y)]]
    du = dp2[[v.geometry.contains(Point(x, y)) for x, y in zip(dp2.x, dp2.y)]]
    rows.append(dict(village=v.VILLNAME, households=int(v.households), pop=int(v.pop), density=round(float(v.density)), work_pct=float(VA.loc[v.VILLNAME, "work_pct"]),
                     elderly_pct=round(float(v.elderly_pct), 1), child_pct=round(float(v.child_pct), 1),
                     apt_pct=round(float(du.apt.mean() * 100), 1) if len(du) else 0.0,
                     walk10_pct=share(b.t_walk_fx, 10) if len(b) else 0.0, scooter5_pct=share(b.t_scooter_fx, 5) if len(b) else 0.0,
                     hs=int(len(g)), reports=int(g.n_reports.sum()), hsA=int((g.tier == "A 公所認定").sum()),
                     rate=round(float((g.n_reports.sum() + 3 * (g.tier == "A 公所認定").sum()) / v.households * 1000), 2)))
VT = pd.DataFrame(rows).sort_values("rate", ascending=False)
cor = {}
for c in ("density", "work_pct", "elderly_pct", "child_pct", "apt_pct", "walk10_pct", "scooter5_pct"):
    r, p = spearmanr(VT[c], VT.rate); cor[c] = dict(rho=round(float(r), 2), p=round(float(p), 3))
# 排除單一高頻點（復興路四段 136 號一帶）後的穩健性
top = hb.sort_values("n_reports", ascending=False).iloc[0]
VT2 = VT.copy(); VT2.loc[VT2.village == top.village, "rate"] = VT2.loc[VT2.village == top.village].apply(lambda r: (r.reports - top.n_reports + 3 * r.hsA) / r.households * 1000, axis=1)
cor_robust = {c: dict(rho=round(float(spearmanr(VT2[c], VT2.rate)[0]), 2), p=round(float(spearmanr(VT2[c], VT2.rate)[1]), 3)) for c in cor}
# ---------- 輸出 ----------
ISO["status"] = ""; ISO["note"] = ""
ISO.to_file(work, layer="garbage_fixed_iso", driver="GPKG", engine="pyogrio")
HS.to_file(work, layer="garbage_hotspots", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
VT.to_csv(root / "data/clean/garbage_villages_20261201.csv", index=False, encoding="utf-8-sig")
S = json.loads((root / "web/data/garbage_summary.json").read_text())
S["morning"] = dict(iso=ISO.drop(columns="geometry")[["iid", "label", "area_km2"]].to_dict("records"), compare=cmp_, crosstab=xt.reset_index().to_dict("records"),
                    villages=VT.to_dict("records"), spearman=cor, spearman_robust=cor_robust, top_excluded=str(top["name"]),
                    method="步行 4.5 km/h；機車依道路等級 22–40 km/h，未計單行道與號誌；集合住宅＝同一門牌號 4 個以上門牌單位；人口為 115 年 10 月村里資料",
                    generated="2026-12-01（Asia/Taipei, UTC+8）")
tmp = Path("/tmp/gs.json"); tmp.write_text(json.dumps(S, ensure_ascii=False, indent=1, default=str)); shutil.copyfile(tmp, root / "web/data/garbage_summary.json")
print(ISO.drop(columns="geometry").to_string()); print(json.dumps(cmp_, ensure_ascii=False)); print(xt.to_string())
print(VT.to_string()); print("spearman", json.dumps(cor, ensure_ascii=False)); print("robust", json.dumps(cor_robust, ensure_ascii=False))
print(hb.sort_values("n_reports", ascending=False).head(12)[["name", "n_reports", "htype", "t_walk_fx", "t_scooter_fx", "fx_scooter", "units_150m", "apt_pct_150m", "village", "work_pct", "elderly_pct"]].to_string())
