#!/usr/bin/env python3
"""垃圾堆頭的兩個追加假設（使用者提出，2026-12-01）
H1 通勤要道：堆頭（尤其反覆發生者）位於上班、購物的通勤要道周邊。
H2 高齡地區：堆頭位於老齡人口較多處（晚上等不到垃圾車、不耐久候）。
資料：
  最小統計區人口（內政部統計處，113 年 12 月，0–14／15–64／65+）與最小統計區圖（苗栗市 604 區）
  OSM 道路網；早晨定點、清運點、堆頭（18–20 號腳本產出）
方法：
  H1a 道路等級：與主要道路（省道、縣道、市區幹道：primary／secondary／tertiary 與匝道）的距離
  H1b 通勤流量：從全市門牌單位（以戶為權重抽樣 4,000 戶）沿機車路網走最短路徑，至三類目的地：
        出城（主要道路與市界交點，往頭份、竹南、公館、後龍）、購物（全聯、量販、傳統市場）、苗栗車站；
        累計每個路網節點被經過的次數＝通勤流量指標。堆頭取 40 m 內最大流量。
  H2  高齡：點所在最小統計區的 65 歲以上比例；300 m 環域內（依面積加權）65 歲以上比例。
  比較組：全市建物（門牌去重）；堆頭分「反覆」（通報 ≥ 2 筆或公所熱點）與「單次」。
  多變量：最小統計區層級，負二項迴歸：棄置事件數 ~ 65 歲以上比例 + 通勤流量 + 主要道路距離 + 集合住宅比例 + 至晚間清運點距離，
         以人口取對數為 offset（每人發生率）。n=最小統計區數。
用法：python -I scripts/21_garbage_hypotheses.py
"""
import json, shutil, warnings, sys
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy.stats import mannwhitneyu, spearmanr
import statsmodels.api as sm
warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parent))
from garbage_geocode import root, work, city, dp
rng = np.random.default_rng(20261201)
HS = gpd.read_file(work, layer="garbage_hotspots"); ST = gpd.read_file(work, layer="garbage_stops")
R0 = gpd.read_file(work, layer="roads").to_crs(3826)
# ---------- 最小統計區 ----------
MA = gpd.read_file(root / "data/raw/gov/census/minarea_shp/G97_10005_U0200_2015.shp").to_crs(3826)
MA = MA[MA.TOWN == "苗栗市"].copy()
AG = pd.read_csv(root / "data/raw/gov/census/miaoli_county_age3_minarea_113Y12M.csv")
MA = MA.merge(AG[["CODEBASE", "A0A14_CNT", "A15A64_CNT", "A65UP_CNT"]], on="CODEBASE", how="left").fillna({"A0A14_CNT": 0, "A15A64_CNT": 0, "A65UP_CNT": 0})
MA["pop"] = MA.A0A14_CNT + MA.A15A64_CNT + MA.A65UP_CNT
MA["old_pct"] = np.where(MA["pop"] > 0, MA.A65UP_CNT / MA["pop"] * 100, np.nan)
MA = MA.reset_index(drop=True); MA["ma_i"] = MA.index
print("最小統計區", len(MA), "人口", int(MA["pop"].sum()))
def ma_of(xs, ys):
    pts = gpd.GeoDataFrame(geometry=[Point(x, y) for x, y in zip(xs, ys)], crs=3826)
    j = gpd.sjoin(pts, MA[["ma_i", "geometry"]], how="left", predicate="within")
    return j[~j.index.duplicated()].ma_i.values
# 300 m 環域內高齡比例（面積加權）
MAc = MA.copy(); MAc["a"] = MAc.area
def old_ring(p, r=300):
    b = p.buffer(r); c = MAc[MAc.intersects(b)]
    if not len(c): return np.nan
    f = c.geometry.intersection(b).area / c.a
    pop = (c["pop"] * f).sum(); return float((c.A65UP_CNT * f).sum() / pop * 100) if pop > 0 else np.nan
# ---------- 道路網（機車） ----------
SCOOT = {"primary": 40, "primary_link": 30, "secondary": 38, "secondary_link": 28, "tertiary": 32, "tertiary_link": 25, "unclassified": 28,
         "residential": 22, "living_street": 12, "service": 15, "track": 12, "trunk": 40, "trunk_link": 30}
ART = {"primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "trunk", "trunk_link"}
key = {}; xy = []; u = []; v = []; w = []
def nid(c):
    k = (round(c[0], 1), round(c[1], 1))
    if k not in key: key[k] = len(xy); xy.append(k)
    return key[k]
for hw, g in zip(R0.highway, R0.geometry):
    sp = SCOOT.get(hw)
    if not sp: continue
    for line in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        cs = list(line.coords)
        for a, b in zip(cs[:-1], cs[1:]):
            i, j = nid(a), nid(b); t = float(np.hypot(a[0] - b[0], a[1] - b[1])) / (sp / 3.6); u += [i, j]; v += [j, i]; w += [t, t]
XY = np.array(xy); M = coo_matrix((w, (u, v)), shape=(len(XY), len(XY))).tocsr(); T = cKDTree(XY)
art = R0[R0.highway.isin(ART)]; ARTU = art.union_all()
# 目的地
bd = city.boundary
exits = []
for g in art.geometry:
    for line in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        for c in (line.coords[0], line.coords[-1]):
            p = Point(c)
            if p.distance(bd) < 40 and all(p.distance(e) > 300 for e in exits): exits.append(p)
ck = gpd.read_file(work, layer="life_cook").to_crs(3826)
shop = [p for p, t in zip(ck.geometry, ck.ltype) if any(k in t for k in ("市場", "連鎖超市", "量販"))]
osm = gpd.read_file(root / "data/clean/osm_named_20261201.gpkg")
stn = osm[osm.name.isin(["苗栗車站", "苗栗火車站", "苗栗"]) & osm.other_tags.fillna("").str.contains("railway|station")]
station = [stn.geometry.iloc[0]] if len(stn) else [Point(231780, 2718520)]
DEST = {"出城": exits, "購物": shop, "車站": station}
print("目的地", {k: len(v) for k, v in DEST.items()})
trees = {}
for k, pts in DEST.items():
    _, n = T.query(np.c_[[p.x for p in pts], [p.y for p in pts]])
    d, pred, src = dijkstra(M, indices=np.unique(n), min_only=True, return_predecessors=True)
    trees[k] = (d, pred)
# 起點：門牌單位抽樣（每戶一點）
oi = rng.choice(len(dp), size=4000, replace=False)
_, on = T.query(np.c_[dp.x.values[oi], dp.y.values[oi]])
flow = np.zeros(len(XY))
for k, (d, pred) in trees.items():
    for n in on:
        if not np.isfinite(d[n]): continue
        x = n; c = 0
        while x >= 0 and c < 5000: flow[x] += 1; x = pred[x]; c += 1
flow = flow / 3  # 三類目的地平均：每 4,000 戶出發的經過次數
TF = cKDTree(XY)
def fmax(x, y, r=40):
    idx = TF.query_ball_point([x, y], r); return float(flow[idx].max()) if idx else 0.0
# ---------- 指標 ----------
def feats(xs, ys):
    f = pd.DataFrame({"x": xs, "y": ys})
    f["flow40"] = [fmax(x, y) for x, y in zip(xs, ys)]
    f["d_art"] = [ARTU.distance(Point(x, y)) for x, y in zip(xs, ys)]
    mi = ma_of(xs, ys); f["ma_i"] = mi
    f["old_ma"] = [MA.old_pct[i] if i == i and i is not None else np.nan for i in mi]
    return f
hb = HS[HS.tier != "C 新聞報導"].copy()
FH = feats(hb.geometry.x.values, hb.geometry.y.values)
FH["old300"] = [old_ring(p) for p in hb.geometry]
hb = pd.concat([hb.reset_index(drop=True), FH.drop(columns=["x", "y"])], axis=1)
hb["repeat"] = (hb.n_reports >= 2) | (hb.tier == "A 公所認定")
du = dp.copy(); du["bkey"] = du.road + "|" + du.lane + "|" + du.alley + "|" + du.num.fillna("") + "|" + du.area
bl = du.drop_duplicates("bkey").reset_index(drop=True)
bs = bl.sample(4000, random_state=1).reset_index(drop=True)
FB = feats(bs.x.values, bs.y.values)
FB["old300"] = [old_ring(Point(x, y)) for x, y in zip(bs.x.values[:1500], bs.y.values[:1500])] + [np.nan] * (len(bs) - 1500)
top_flow = np.quantile(flow[flow > 0], 0.9)
def summ(df, name):
    return dict(group=name, n=int(len(df)), flow40_med=round(float(df.flow40.median()), 1), on_top10_pct=round(float((df.flow40 >= top_flow).mean() * 100), 1),
                d_art_med=round(float(df.d_art.median())), art50_pct=round(float((df.d_art <= 50).mean() * 100), 1),
                old_ma_med=round(float(np.nanmedian(df.old_ma)), 1), old300_med=round(float(np.nanmedian(df.old300)), 1))
G = [summ(hb[hb.repeat], "反覆堆頭"), summ(hb[~hb.repeat], "單次堆頭"), summ(hb, "全部堆頭"), summ(FB, "全市建物（抽樣）")]
def mw(a, b): return round(float(mannwhitneyu(pd.Series(a).dropna(), pd.Series(b).dropna()).pvalue), 3)
tests = dict(flow_repeat_vs_bldg=mw(hb[hb.repeat].flow40, FB.flow40), flow_all_vs_bldg=mw(hb.flow40, FB.flow40),
             dart_repeat_vs_bldg=mw(hb[hb.repeat].d_art, FB.d_art), dart_all_vs_bldg=mw(hb.d_art, FB.d_art),
             old_repeat_vs_bldg=mw(hb[hb.repeat].old_ma, FB.old_ma), old_all_vs_bldg=mw(hb.old_ma, FB.old_ma),
             old300_all_vs_bldg=mw(hb.old300, FB.old300), old300_repeat_vs_bldg=mw(hb[hb.repeat].old300, FB.old300))
# 通報次數與指標的等級相關（堆頭內部）
rho = {k: dict(zip(("rho", "p"), [round(float(x), 3) for x in spearmanr(hb.n_reports + 3 * (hb.tier == "A 公所認定"), hb[k], nan_policy="omit")])) for k in ("flow40", "d_art", "old_ma", "old300")}
# ---------- 最小統計區層級：負二項迴歸 ----------
y = np.zeros(len(MA))
for _, r in hb.iterrows():
    if r.ma_i == r.ma_i and r.ma_i is not None: y[int(r.ma_i)] += max(int(r.n_reports), 0) + (3 if r.tier == "A 公所認定" else 0)
MA["events"] = y
cen = MA.geometry.representative_point()
MA["flow"] = [fmax(p.x, p.y, 120) for p in cen]
MA["d_art"] = [ARTU.distance(p) for p in cen]
du["apt"] = du.bkey.map(du.groupby("bkey").size()) >= 4
mi_du = ma_of(du.x.values, du.y.values); du["ma_i"] = mi_du
apt = du.groupby("ma_i").apt.mean() * 100; MA["apt_pct"] = MA.ma_i.map(apt).fillna(0)
sx, sy = ST.geometry.x.values, ST.geometry.y.values; TS = cKDTree(np.c_[sx, sy])
MA["d_stop"] = TS.query(np.c_[cen.x, cen.y])[0]
D = MA[MA["pop"] >= 20].copy()
X = pd.DataFrame({"old_pct_10": D.old_pct / 10, "flow_100": D.flow / 100, "d_art_100m": D.d_art / 100, "apt_pct_10": D.apt_pct / 10, "d_stop_100m": D.d_stop / 100})
X = sm.add_constant(X)
nb = sm.GLM(D.events, X, family=sm.families.NegativeBinomial(alpha=1.0), offset=np.log(D["pop"])).fit()
reg = [dict(var=k, irr=round(float(np.exp(b)), 3), lo=round(float(np.exp(nb.conf_int().loc[k, 0])), 3), hi=round(float(np.exp(nb.conf_int().loc[k, 1])), 3), p=round(float(nb.pvalues[k]), 3)) for k, b in nb.params.items() if k != "const"]
# 只有 A 熱點＋反覆地點的版本（去除單次通報的雜訊）
y2 = np.zeros(len(MA))
for _, r in hb[hb.repeat].iterrows():
    if r.ma_i == r.ma_i and r.ma_i is not None: y2[int(r.ma_i)] += 1
D["rep"] = y2[D.index]
nb2 = sm.GLM(D.rep, X, family=sm.families.NegativeBinomial(alpha=1.0), offset=np.log(D["pop"])).fit()
reg2 = [dict(var=k, irr=round(float(np.exp(b)), 3), lo=round(float(np.exp(nb2.conf_int().loc[k, 0])), 3), hi=round(float(np.exp(nb2.conf_int().loc[k, 1])), 3), p=round(float(nb2.pvalues[k]), 3)) for k, b in nb2.params.items() if k != "const"]
# ---------- 輸出 ----------
H2 = HS.merge(hb[["hid", "flow40", "d_art", "old_ma", "old300", "repeat"]], on="hid", how="left")
H2["flow40"] = H2.flow40.round(0); H2["d_art"] = H2.d_art.round(0); H2["old_ma"] = H2.old_ma.round(1); H2["old300"] = H2.old300.round(1)
H2["repeat"] = H2.repeat.map({True: "反覆", False: "單次"}).fillna("")
H2.to_file(work, layer="garbage_hotspots", driver="GPKG", engine="pyogrio")
MO = MA[["CODEBASE", "CODE1", "pop", "A65UP_CNT", "old_pct", "events", "apt_pct", "flow", "geometry"]].copy()
MO["old_pct"] = MO.old_pct.round(1); MO["apt_pct"] = MO.apt_pct.round(1); MO["status"] = ""; MO["note"] = ""
MO.rename(columns={"CODEBASE": "mid", "A65UP_CNT": "old_n"}).to_file(work, layer="minarea_age", driver="GPKG", engine="pyogrio")
# 通勤流量路段（前 10% 節點連成的路段）
seg = []
for hw, g in zip(R0.highway, R0.geometry):
    if not SCOOT.get(hw): continue
    for line in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        cs = list(line.coords); fv = [flow[key[(round(c[0], 1), round(c[1], 1))]] for c in cs]
        seg.append(dict(flow=round(float(np.median(fv))), geometry=line))
SG = gpd.GeoDataFrame(seg, crs=3826); SG = SG[SG.flow >= np.quantile(flow[flow > 0], 0.75)].reset_index(drop=True)
SG["cid"] = [f"C{i:04d}" for i in range(len(SG))]; SG["status"] = ""; SG["note"] = ""
SG.to_file(work, layer="commute_flow", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
S = json.loads((root / "web/data/garbage_summary.json").read_text())
S["hyp"] = dict(groups=G, tests=tests, rho_in_hotspots=rho, nb_events=reg, nb_repeat=reg2, top_flow=round(float(top_flow), 1),
                n_ma=int(len(D)), dest={k: len(v) for k, v in DEST.items()},
                repeat_list=hb[hb.repeat].sort_values("n_reports", ascending=False)[["hid", "name", "n_reports", "tier", "flow40", "d_art", "old_ma", "old300"]].round(1).to_dict("records"),
                city_old_pct=round(float(MA.A65UP_CNT.sum() / MA["pop"].sum() * 100), 1),
                method="最小統計區 113 年 12 月；通勤流量為 4,000 戶至出城、購物、車站三類目的地的最短路徑經過次數；負二項迴歸 alpha=1、以人口為 offset")
tmp = Path("/tmp/gs2.json"); tmp.write_text(json.dumps(S, ensure_ascii=False, indent=1, default=str)); shutil.copyfile(tmp, root / "web/data/garbage_summary.json")
print(pd.DataFrame(G).to_string()); print("tests", tests); print("rho", rho); print("top flow", top_flow)
print("NB events"); print(pd.DataFrame(reg).to_string()); print("NB repeat"); print(pd.DataFrame(reg2).to_string())
print(hb[hb.repeat].sort_values("n_reports", ascending=False)[["name", "n_reports", "tier", "flow40", "d_art", "old_ma", "old300"]].round(1).to_string())
