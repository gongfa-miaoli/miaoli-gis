"""31 早餐店軸線與垃圾堆頭的空間關聯（2026-12-03 18:20，Asia/Taipei, UTC+8）
假設（使用者 2026-12-03 18:15）：早餐店標示出通勤要道，這些軸線周邊垃圾堆頭較多。
三種檢驗，皆以手搖飲店、便利商店做對照（若對照組也一樣強，代表是一般商業密度，而非早餐店特有）：
  1 街道層級：同名道路合併，算每公里早餐店數、堆頭數；Spearman 相關與偏相關（控制每公里營業登記數）
  2 網格迴歸：200 m 網格，負二項迴歸 堆頭數 ~ 早餐店 + 居民 + 營業登記 + 通勤流量
  3 病例對照：堆頭 vs 門牌隨機抽樣（住家暴露），比較 150 m 內早餐店數，條件邏輯式迴歸以村里分層
堆頭位置誤差：多數為門牌或巷中位點定位，曾查出 21–104 m 偏差，故半徑取 80–150 m；另以「門牌、路口等精確定位」子集做敏感度分析
"""
import json, shutil, warnings, re
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import box
from scipy.spatial import cKDTree
from scipy.stats import spearmanr, rankdata
import statsmodels.api as sm
from statsmodels.discrete.conditional_models import ConditionalLogit
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/bg.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
rd = lambda l: gpd.read_file(work, layer=l).to_crs(3826)
city = rd("boundary").union_all()
H = rd("garbage_hotspots"); F = rd("bfast_shops"); D = rd("drink_shops"); C = rd("life_convenience"); B = rd("sanmiao_biz")
R = rd("roads"); V = rd("villages"); CF = rd("commute_flow")
H["precise"] = H.how.str.match(r"^(門牌|巷口門牌|路口|OSM)") & ~H.how.str.contains("概略")
print("堆頭", len(H), "精確定位", int(H.precise.sum()))
XY = lambda g: np.c_[g.geometry.x, g.geometry.y]
# 居民：門牌（同 scripts/30 的分配太重，這裡以門牌數代表住家密度）
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")
dp = dp[dp["鄉鎮市區代碼"] == "1000501"]; DPX = np.c_[dp["橫座標"].astype(float), dp["縱座標"].astype(float)]
T = {k: cKDTree(v) for k, v in dict(bf=XY(F), dr=XY(D), cv=XY(C), biz=XY(B), dp=DPX).items()}
OUT = {}
def pcor(x, y, z):
    """Spearman 偏相關：秩轉換後以 z 的秩做線性迴歸取殘差"""
    rx, ry = rankdata(x), rankdata(y); Z = sm.add_constant(np.c_[[rankdata(c) for c in z]].T)
    ex = rx - Z @ np.linalg.lstsq(Z, rx, rcond=None)[0]; ey = ry - Z @ np.linalg.lstsq(Z, ry, rcond=None)[0]
    return spearmanr(ex, ey)
# ---------- 1. 街道層級 ----------
RN = R[R.name.notna() & R.highway.isin(["primary", "secondary", "tertiary", "residential", "unclassified", "living_street"])]
ST = RN.dissolve(by="name").reset_index()[["name", "geometry"]]; ST = ST[ST.intersects(city)].copy()
ST["km"] = ST.length / 1000; ST = ST[ST.km >= 0.3].copy()
def cnt(g, buf):
    b = gpd.GeoDataFrame(geometry=ST.buffer(buf), crs=3826); j = gpd.sjoin(g[["geometry"]], b, predicate="within")
    return ST.index.map(j.groupby("index_right").size()).fillna(0).values   # 一點可同時落入兩條路的緩衝（交叉路口）
ST["bf"] = cnt(F, 40); ST["dr"] = cnt(D, 40); ST["cv"] = cnt(C, 40); ST["biz"] = cnt(B, 40)
ST["hs"] = cnt(H, 80); ST["hs_p"] = cnt(H[H.precise], 80)
for c in ["bf", "dr", "cv", "biz", "hs", "hs_p"]: ST[c + "_km"] = ST[c] / ST.km
fl = gpd.sjoin(CF[["flow", "geometry"]], gpd.GeoDataFrame(geometry=ST.buffer(20), crs=3826), predicate="intersects").groupby("index_right").flow.max()
ST["flow"] = ST.index.map(fl).fillna(0)
s1 = {}
for k in ["bf", "dr", "cv"]:
    r = spearmanr(ST[k + "_km"], ST.hs_km); pr = pcor(ST[k + "_km"], ST.hs_km, [ST.biz_km])
    rp = spearmanr(ST[k + "_km"], ST.hs_p_km)
    s1[k] = dict(rho=round(r.statistic, 3), p=round(r.pvalue, 4), partial_biz=round(pr.statistic, 3), p_partial=round(pr.pvalue, 4), rho_precise=round(rp.statistic, 3), p_precise=round(rp.pvalue, 4))
s1["flow"] = dict(rho=round(spearmanr(ST.flow, ST.hs_km).statistic, 3), p=round(spearmanr(ST.flow, ST.hs_km).pvalue, 4))
s1["bf_vs_flow"] = dict(rho=round(spearmanr(ST.bf_km, ST.flow).statistic, 3), p=round(spearmanr(ST.bf_km, ST.flow).pvalue, 4))
OUT["street"] = dict(n=int(len(ST)), **s1)
# 早餐軸線：每公里 ≥4 家且至少 3 家
ST["corridor"] = np.where((ST.bf >= 3) & (ST.bf_km >= 4), "早餐軸線", np.where(ST.bf >= 1, "有早餐店", "無早餐店"))
g = ST.groupby("corridor").agg(n=("name", "size"), km=("km", "sum"), hs=("hs", "sum"), biz=("biz", "sum"))
g["hs_per_km"] = (g.hs / g.km).round(2); g["biz_per_km"] = (g.biz / g.km).round(1); g["hs_per_100biz"] = (g.hs / g.biz * 100).round(2)
OUT["corridor"] = g.reset_index().to_dict("records")
print(ST.sort_values("bf_km", ascending=False)[["name", "km", "bf", "hs", "biz", "flow"]].head(15).to_string())
print(g.to_string()); print(json.dumps(OUT["street"], ensure_ascii=False))
# ---------- 2. 網格迴歸 ----------
S = 200; x0, y0, x1, y1 = city.bounds
GR = gpd.GeoDataFrame(geometry=[box(x, y, x + S, y + S) for x in np.arange(x0, x1, S) for y in np.arange(y0, y1, S)], crs=3826)
GR = GR[GR.intersects(city)].reset_index(drop=True); cc = np.c_[GR.centroid.x, GR.centroid.y]
cnt_cell = lambda pts: np.bincount(gpd.sjoin(gpd.GeoDataFrame(geometry=gpd.points_from_xy(pts[:, 0], pts[:, 1]), crs=3826), GR, predicate="within").index_right, minlength=len(GR))
GR["hs"] = cnt_cell(XY(H)); GR["bf"] = cnt_cell(XY(F)); GR["dr"] = cnt_cell(XY(D)); GR["cv"] = cnt_cell(XY(C)); GR["biz"] = cnt_cell(XY(B)); GR["dp"] = cnt_cell(DPX)
fl = gpd.sjoin(CF[["flow", "geometry"]], GR, predicate="intersects").groupby("index_right").flow.max(); GR["flow"] = GR.index.map(fl).fillna(0)
GR = GR[(GR.dp + GR.biz) > 0].copy()
def nb(cols):
    X = sm.add_constant(np.c_[[np.log1p(GR[c]) for c in cols]].T); m = sm.NegativeBinomial(GR.hs.values, X).fit(disp=0, maxiter=200)
    ci = m.conf_int()
    return {c: dict(irr=round(float(np.exp(m.params[i + 1])), 2), lo=round(float(np.exp(ci[i + 1][0])), 2), hi=round(float(np.exp(ci[i + 1][1])), 2), p=round(float(m.pvalues[i + 1]), 4)) for i, c in enumerate(cols)} | dict(aic=round(m.aic, 1))
OUT["grid"] = dict(n=int(len(GR)), rho_bf=round(spearmanr(GR.bf, GR.hs).statistic, 3), p_bf=round(spearmanr(GR.bf, GR.hs).pvalue, 4),
                   base=nb(["dp", "biz", "flow"]), bf=nb(["bf", "dp", "biz", "flow"]), dr=nb(["dr", "dp", "biz", "flow"]), cv=nb(["cv", "dp", "biz", "flow"]))
print(json.dumps(OUT["grid"], ensure_ascii=False))
# ---------- 3. 病例對照 ----------
rng = np.random.default_rng(20261203); ctrl = DPX[rng.choice(len(DPX), 3000, replace=False)]
def cc_run(cases):
    P = np.r_[cases, ctrl]; y = np.r_[np.ones(len(cases)), np.zeros(len(ctrl))]
    G = gpd.GeoDataFrame(geometry=gpd.points_from_xy(P[:, 0], P[:, 1]), crs=3826)
    vil = gpd.sjoin(G, V[["VILLNAME", "geometry"]], how="left", predicate="within").VILLNAME.fillna("外").values
    f = {k: np.array([len(l) for l in T[k].query_ball_point(P, 150)]) for k in ["bf", "dr", "cv", "biz", "dp"]}
    res = {}
    for k in ["bf", "dr", "cv"]:
        X = np.c_[np.log1p(f[k]), np.log1p(f["biz"]), np.log1p(f["dp"])]
        try:
            m = ConditionalLogit(y, X, groups=vil).fit(disp=0); ci = m.conf_int()
            res[k] = dict(or_=round(float(np.exp(m.params[0])), 2), lo=round(float(np.exp(ci[0][0])), 2), hi=round(float(np.exp(ci[0][1])), 2), p=round(float(m.pvalues[0]), 4))
        except Exception as e: res[k] = dict(err=str(e))
        res[k]["case_any"] = round(float((f[k][y == 1] > 0).mean() * 100), 1); res[k]["ctrl_any"] = round(float((f[k][y == 0] > 0).mean() * 100), 1)
    return res
OUT["casecontrol"] = dict(all=cc_run(XY(H)), precise=cc_run(XY(H[H.precise])), n_all=int(len(H)), n_precise=int(H.precise.sum()), radius=150, controls=3000)
print(json.dumps(OUT["casecontrol"], ensure_ascii=False))
# ---------- 輸出 ----------
ST["sid"] = [f"S{i:03d}" for i in range(len(ST))]; ST["status"] = ""; ST["note"] = ""
for c in ["km", "bf_km", "hs_km", "biz_km"]: ST[c] = ST[c].round(2)
ST[["sid", "name", "km", "bf", "bf_km", "hs", "hs_km", "biz", "biz_km", "flow", "corridor", "status", "note", "geometry"]].to_file(work, layer="bfast_corridor", driver="GPKG")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
def clean(o):   # NaN（如便利商店模型未收斂的信賴區間）轉成 null，避免 JSON 無效
    if isinstance(o, dict): return {k: clean(v) for k, v in o.items()}
    if isinstance(o, list): return [clean(v) for v in o]
    if isinstance(o, float) and not np.isfinite(o): return None
    return o
OUT = clean(OUT)
sp = root / "web/data/food_summary.json"; SJ = json.loads(sp.read_text()); SJ["bfast"]["garbage"] = OUT | dict(generated="2026-12-03（Asia/Taipei, UTC+8）")
sp.write_text(json.dumps(SJ, ensure_ascii=False, indent=1, default=str))
