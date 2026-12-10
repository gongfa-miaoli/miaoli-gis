"""32 垃圾堆頭四類型的檢驗（2026-12-03 18:35，Asia/Taipei, UTC+8）
使用者推論（2026-12-03 18:26）：
  T1 中小型社區約定俗成的堆置點（看道路等級與密度判斷）
  T2 上午通勤族在接上一級幹道前的次級道路路口棄置
  T3 鄉間小路型，類似 T1，但垃圾車覆蓋更低
  T4 窳陋空間：高架橋下、河濱等
  並主張：鄰里人口數無法解釋 T1、T3，尤其 T4。
2026-12-03 19:05 改版：使用者指出依序歸類會讓前面的類型吃掉重疊的點、T1 只是剩餘類。
改為四個獨立參數（S1–S4），每處堆頭同時具備四個分數，不再互斥：
  S1 社區道路型：100 m 內道路中社區型道路（residential、service、living_street、unclassified）的長度占比 × 300 m 內道路密度
  S2 幹道前路口：exp(−距次級道路接幹道路口/80 m) × log(1＋100 m 內通勤流量)
  S3 鄉間低覆蓋：(1−道路密度百分位) 與 距垃圾車路線百分位 的平均
  S4 窳陋空間：exp(−距河川、40 m 以上橋梁或高架的距離/75 m)
  各參數以 3,000 個道路點的分布換算成百分位（0–1），堆頭與道路點同一把尺；
  富集比＝堆頭中分數 ≥0.8 的比例 ÷ 20%（道路點依定義有 20% ≥0.8）；
  另以邏輯式迴歸（堆頭 vs 道路點）同時放入四參數，可加入門牌密度檢驗「人口能否取代這些參數」。
以下為第一版（依序歸類）的規則，保留供對照：
  T4：距河川（waterway=river）或水域面 ≤50 m，或距 40 m 以上的橋梁、高架道路 ≤50 m（第一版含所有溝渠，市區處處都是，已修正）
  T2：距「次級道路接一級幹道（primary、secondary、trunk）」的路口 ≤60 m，且距幹道 ≤80 m
  T3：300 m 內道路長度低於全市道路點第 25 百分位，或 150 m 內門牌 <30
  T1：其餘
對照組：沿可步行道路均勻抽樣 3,000 點（堆頭幾乎都在路邊，以道路點作為「可能被丟的位置」）
外部驗證：通報文字中的時間線索（清晨／一早、夜間）與廢棄物類型，不參與分類
"""
import json, shutil, warnings
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.ops import unary_union
from shapely.geometry import Point
from scipy.spatial import cKDTree
from scipy.stats import mannwhitneyu, fisher_exact
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/gt.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
rd = lambda l: gpd.read_file(work, layer=l).to_crs(3826)
city = rd("boundary").union_all()
H = rd("garbage_hotspots"); R = rd("roads"); W = rd("waterways"); WA = rd("water"); RT = rd("garbage_routes"); STP = rd("garbage_stops"); CF = rd("commute_flow")
H["precise"] = H.how.str.match(r"^(門牌|巷口門牌|路口|OSM)") & ~H.how.str.contains("概略")
ART = R[R.highway.isin(["trunk", "primary", "secondary"])]; MINOR = R[R.highway.isin(["tertiary", "residential", "unclassified", "service", "living_street"])]
art_u = unary_union(ART.geometry.values)
# 次級道路接幹道的路口：次級道路端點落在幹道 5 m 內
ends = []
for g in MINOR.geometry:
    for ln in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        ends += [ln.coords[0], ln.coords[-1]]
E = np.array(ends); ep = gpd.GeoSeries(gpd.points_from_xy(E[:, 0], E[:, 1]), crs=3826)
JX = E[(ep.distance(art_u) <= 5).values]; JT = cKDTree(np.unique(np.round(JX), axis=0))
W = W[W.waterway.isin(["river"])]   # 河濱只計河川（後龍溪、南勢溪等）；溝渠、排水遍布市區，納入會失去辨識力（第一版 RR=1.07）
water_u = unary_union(list(W.geometry.values) + list(WA.geometry.values))
BR = R[(R.bridge.isin(["yes", "viaduct"]) & (R.length >= 40)) | (R.layer.fillna("0").astype(str) == "2") | (R.bridge == "viaduct")]   # 排除 40 m 以下的小橋涵
br_u = unary_union(BR.geometry.values)
route_u = unary_union(RT.geometry.values); STT = cKDTree(np.c_[STP.geometry.x, STP.geometry.y])
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")
dp = dp[dp["鄉鎮市區代碼"] == "1000501"]; DPT = cKDTree(np.c_[dp["橫座標"].astype(float), dp["縱座標"].astype(float)])
# 道路密度：道路線離散成 10 m 點
WALK = R[~R.highway.isin(["proposed", "construction", "trunk"])]
pts = []
for g in WALK.geometry:
    for ln in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        n = max(int(ln.length // 10), 1); pts += [ln.interpolate(i / n, normalized=True).coords[0] for i in range(n + 1)]
RP = np.array(pts); RPT = cKDTree(RP)
flow_pts = []
for f, g in zip(CF.flow, CF.geometry):
    for ln in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        n = max(int(ln.length // 20), 1); flow_pts += [(*ln.interpolate(i / n, normalized=True).coords[0], f) for i in range(n + 1)]
FP = np.array(flow_pts); FPT = cKDTree(FP[:, :2])
def feats(P):
    G = gpd.GeoSeries(gpd.points_from_xy(P[:, 0], P[:, 1]), crs=3826)
    o = pd.DataFrame(index=range(len(P)))
    o["dp150"] = [len(l) for l in DPT.query_ball_point(P, 150)]
    o["road300_km"] = np.array([len(l) for l in RPT.query_ball_point(P, 300)]) * 10 / 1000
    o["d_art"] = G.distance(art_u).values.round(0); o["d_jx"] = JT.query(P)[0].round(0)
    o["d_water"] = G.distance(water_u).values.round(0); o["d_bridge"] = G.distance(br_u).values.round(0)
    o["d_route"] = G.distance(route_u).values.round(0); o["d_stop"] = STT.query(P)[0].round(0)
    fl = FPT.query_ball_point(P, 40); o["flow40"] = [FP[l, 2].max() if l else 0 for l in fl]
    return o
HP = np.c_[H.geometry.x, H.geometry.y]; HF = feats(HP)
rng = np.random.default_rng(20261203); cidx = rng.choice(len(RP), 3000, replace=False); CP = RP[cidx]
inside = gpd.GeoSeries(gpd.points_from_xy(CP[:, 0], CP[:, 1]), crs=3826).within(city).values; CP = CP[inside]; CFt = feats(CP)
q25 = float(np.percentile(CFt.road300_km, 25))
# ---------- 四參數（2026-12-03 19:05） ----------
import statsmodels.api as sm
from scipy.stats import binomtest, spearmanr
RCLS = []
for hw, g in zip(WALK.highway, WALK.geometry):
    for ln in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        n = max(int(ln.length // 10), 1); RCLS += [hw in ("residential", "service", "living_street", "unclassified")] * (n + 1)
RCLS = np.array(RCLS, dtype=float)
def raw(P, F):
    L = RPT.query_ball_point(P, 100); comm = np.array([RCLS[l].mean() if l else 0 for l in L])
    fl = FPT.query_ball_point(P, 100); f100 = np.array([FP[l, 2].max() if l else 0 for l in fl])
    return pd.DataFrame(dict(r1=comm * F.road300_km.values, r2=np.exp(-F.d_jx.values / 80) * np.log1p(f100),
                             dens=F.road300_km.values, route=F.d_route.values, r4=np.exp(-np.minimum(F.d_water.values, F.d_bridge.values) / 75)))
RH, RC = raw(HP, HF), raw(CP, CFt)
ecdf = lambda ref, x: np.searchsorted(np.sort(ref), x, side="right") / len(ref)
for X, Rr in ((HF, RH), (CFt, RC)):
    X["s1"] = ecdf(RC.r1, Rr.r1); X["s2"] = ecdf(RC.r2, Rr.r2); X["s4"] = ecdf(RC.r4, Rr.r4)
    X["s3"] = ((1 - ecdf(RC.dens, Rr.dens)) + ecdf(RC.route, Rr.route)) / 2
X3 = np.sort(CFt.s3); HF["s3"] = ecdf(CFt.s3, HF.s3); CFt["s3"] = ecdf(CFt.s3, CFt.s3)   # s3 再換一次百分位，使四者同尺度
PN = {"s1": "S1 社區道路型", "s2": "S2 幹道前路口", "s3": "S3 鄉間低覆蓋", "s4": "S4 窳陋空間"}
par = {}
for k, lab in PN.items():
    for sub, M in (("all", HF), ("precise", HF[H.precise.values])):
        hi = int((M[k] >= .8).sum()); n = len(M)
        par.setdefault(k, dict(label=lab))[sub] = dict(n=n, high=hi, pct=round(hi / n * 100, 1), enrich=round(hi / n / .2, 2),
                                                       p=round(float(binomtest(hi, n, .2).pvalue), 4), median=round(float(M[k].median()), 2))
HF["n_high"] = (HF[list(PN)] >= .8).sum(axis=1); HF["top"] = HF[list(PN)].idxmax(axis=1).map(PN)
cor = HF[list(PN)].corr(method="spearman").round(2).to_dict()
y = np.r_[np.ones(len(HF)), np.zeros(len(CFt))]
def logit(cols, M=HF):
    X = pd.concat([M[cols], CFt[cols]]).values; X = (X - X.mean(0)) / X.std(0); yy = np.r_[np.ones(len(M)), np.zeros(len(CFt))]
    m = sm.Logit(yy, sm.add_constant(X)).fit(disp=0); ci = m.conf_int()
    return {c: dict(or_=round(float(np.exp(m.params[i + 1])), 2), lo=round(float(np.exp(ci[i + 1][0])), 2), hi=round(float(np.exp(ci[i + 1][1])), 2), p=round(float(m.pvalues[i + 1]), 4)) for i, c in enumerate(cols)} | dict(pseudo_r2=round(m.prsquared, 3), llf=round(m.llf, 1))
HF["ldp"] = np.log1p(HF.dp150); CFt["ldp"] = np.log1p(CFt.dp150)
M4 = logit(list(PN)); M5 = logit(list(PN) + ["ldp"]); MP = logit(["ldp"]); M4p = logit(list(PN), HF[H.precise.values])
# 各參數的獨立貢獻：從含人口的完整模型逐一拿掉，看對數概似下降多少
drop = {}
for k in list(PN) + ["ldp"]:
    rest = [c for c in list(PN) + ["ldp"] if c != k]; drop[k] = round(M5["llf"] - logit(rest)["llf"], 1)
multi = HF.n_high.value_counts().sort_index().to_dict()

def classify(r):
    if r.d_water <= 50 or r.d_bridge <= 50: return "T4 窳陋空間（河濱、橋下）"
    if r.d_jx <= 60 and r.d_art <= 80: return "T2 幹道前路口"
    if r.road300_km < q25 or r.dp150 < 30: return "T3 鄉間小路"
    return "T1 社區約定堆置點"
HF["gtype"] = HF.apply(classify, axis=1); CFt["gtype"] = CFt.apply(classify, axis=1)
HF["morning"] = H.timewords.fillna("").str.contains("清晨|一早").values; HF["night"] = H.timewords.fillna("").str.contains("夜間").values
HF["bulky"] = H.wtype.isin(["大型廢棄物", "營建／裝潢廢棄物"]).values; HF["precise"] = H.precise.values; HF["tier2"] = H.tier2.values
TYPES = ["T1 社區約定堆置點", "T2 幹道前路口", "T3 鄉間小路", "T4 窳陋空間（河濱、橋下）"]
res = {}
for t in TYPES:
    h = HF[HF.gtype == t]; c = CFt[CFt.gtype == t]
    r = dict(n=int(len(h)), n_precise=int(h.precise.sum()), share_hot=round(len(h) / len(HF) * 100, 1), share_road=round(len(c) / len(CFt) * 100, 1))
    r["rr"] = round((len(h) / len(HF)) / max(len(c) / len(CFt), 1e-9), 2)   # 堆頭落在此類位置的比例 ÷ 道路點落在此類位置的比例
    for k, lab in (("dp150", "dp"), ("d_route", "route"), ("d_stop", "stop"), ("flow40", "flow")):
        if len(h) >= 3 and len(c) >= 3:
            p = mannwhitneyu(h[k], c[k]).pvalue
            r[lab] = dict(hot=float(h[k].median()), road=float(c[k].median()), p=round(float(p), 4))
    m_in = int(h.morning.sum()); m_out = int(HF.morning.sum()) - m_in
    r["morning"] = m_in; r["night"] = int(h.night.sum()); r["bulky"] = int(h.bulky.sum())
    r["morning_fisher_p"] = round(float(fisher_exact([[m_in, len(h) - m_in], [m_out, len(HF) - len(h) - m_out]], alternative="greater")[1]), 4) if len(h) else None
    res[t] = r
# 人口能否解釋：全部道路點中，門牌密度分 5 級，各級的堆頭率（每百個道路點對應的堆頭數）
CFt["dpq"] = pd.qcut(CFt.dp150, 5, labels=False, duplicates="drop"); edges = np.quantile(CFt.dp150, [0, .2, .4, .6, .8, 1])
HF["dpq"] = np.clip(np.searchsorted(edges, HF.dp150, side="right") - 1, 0, 4)
grad = []
for q in range(5):
    row = dict(q=q + 1, lo=int(edges[q]), hi=int(edges[q + 1]), road=int((CFt.dpq == q).sum()))
    for t in TYPES: row[t] = int(((HF.dpq == q) & (HF.gtype == t)).sum())
    row["all"] = int((HF.dpq == q).sum()); grad.append(row)
out = dict(params=par, corr=cor, logit4=M4, logit4_pop=M5, logit_pop_only=MP, logit4_precise=M4p, llf_drop=drop, multi_high=multi, top_counts=HF.top.value_counts().to_dict(),
           q25_road300_km=round(q25, 2), types=res, gradient=grad, n_hot=int(len(HF)), n_road=int(len(CFt)),
           tier_by_type=pd.crosstab(HF.gtype, HF.tier2).to_dict("index"))
# 敏感度：T2 放寬到路口 100 m、幹道 120 m
sens = HF.apply(lambda r: (r.d_jx <= 100 and r.d_art <= 120), axis=1).sum(); sensc = CFt.apply(lambda r: (r.d_jx <= 100 and r.d_art <= 120), axis=1).mean()
out["t2_sensitivity"] = dict(hot=int(sens), hot_pct=round(sens / len(HF) * 100, 1), road_pct=round(sensc * 100, 1), morning=int(HF[HF.apply(lambda r: (r.d_jx <= 100 and r.d_art <= 120), axis=1)].morning.sum()), morning_all=int(HF.morning.sum()))
print(json.dumps({k: out[k] for k in ["params", "corr", "logit4", "logit4_pop", "logit_pop_only", "logit4_precise", "llf_drop", "multi_high", "top_counts"]}, ensure_ascii=False, indent=0, default=str))
# 輸出圖層
G = H[["hid", "name", "tier2", "how", "timewords", "wtype", "geometry"]].copy()
for c in ["s1", "s2", "s3", "s4", "n_high", "top", "gtype", "dp150", "road300_km", "d_art", "d_jx", "d_water", "d_bridge", "d_route", "d_stop", "flow40"]: G[c] = HF[c].values
G["precise"] = np.where(HF.precise, "是", "否"); G[["s1", "s2", "s3", "s4"]] = G[["s1", "s2", "s3", "s4"]].round(2); G["road300_km"] = G.road300_km.round(2); G["gid4"] = G.hid; G["status"] = ""; G["note"] = ""
G.drop(columns="hid").to_file(work, layer="garbage_types", driver="GPKG")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
(root / "web/data/garbage_types.json").write_text(json.dumps(dict(out, generated="2026-12-03（Asia/Taipei, UTC+8）"), ensure_ascii=False, indent=1, default=str))
