#!/usr/bin/env python3
"""垃圾堆頭的收運時間、分級與跨區來源驗證（2026-12-01，Asia/Taipei, UTC+8）
問題：
  Q1 時間：垃圾車經過堆頭的時刻是否偏早（上班族尚未下班）？
  Q2 分級：公所熱點、反覆通報、單次通報、新聞報導分開檢視，結論是否一致？
  Q3 跨區：避免「丟垃圾的人住在附近」的預設。堆頭的潛在來源可能是路過的人（住南苗、在北苗丟）。
方法：
  1 經過時刻：在相鄰清運點之間依路段位置內插表定時間；兩站間隔 > 20 分鐘或時間倒序的路段視為往返垃圾場／資料異常，不計為收運。
      每個點取 50 m 內所有收運路段的經過時刻（最早、最晚、次數）；無路段者以最近清運點時刻代之並記錄距離。
  2 對照組：
      (a) 全市建物抽樣；
      (b) 配對路網點：與每個堆頭位於同一通勤流量分位、同樣是否臨主要道路的路網節點，每個堆頭配 20 點。
          這樣可分辨「主要道路本來就比較早收」與「堆頭處特別早收」。
  3 上游來源：抽樣 6,000 戶，模擬前往出城口、購物點、車站的機車最短路徑；路徑通過堆頭 40 m 內的戶即為該點的「潛在上游來源」。
      排除堆頭 150 m 內的住戶後，計算上游來源的住家距離、跨里比例、跨三苗分區比例，以及其住家的垃圾車經過時刻。
      同一指標也對配對路網點計算，作為比較基準。
限制：上游來源是「有機會路過」的人，不是「丟的人」；只能檢驗型態是否相容，無法指認來源。
"""
import json, shutil, warnings, sys, re
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point, MultiPoint
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy.stats import mannwhitneyu
warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parent))
from garbage_geocode import root, work, city, dp
rng = np.random.default_rng(1201)
HS = gpd.read_file(work, layer="garbage_hotspots"); L = gpd.read_file(work, layer="garbage_routes")
HS = HS.drop(columns=[c for c in HS.columns if c in ("tier2", "t_first_pass", "t_last_pass", "n_pass", "zone") or c.startswith("up_")])   # 重跑時移除本腳本上次寫入的欄位
L = L.drop(columns=[c for c in ("kind", "pass_min") if c in L.columns]); S = gpd.read_file(work, layer="garbage_stops")
vil = gpd.read_file(work, layer="villages").to_crs(3826); R0 = gpd.read_file(work, layer="roads").to_crs(3826)
Z = gpd.read_file(work, layer="sanmiao_zone"); Z = Z[Z.zk.isin(["core", "lean"])].dissolve("term").reset_index()[["term", "geometry"]]
def tm(t):
    m = re.match(r"(\d\d):(\d\d)", str(t)); return int(m.group(1)) * 60 + int(m.group(2)) if m else np.nan
def hhmm(x): return "" if not np.isfinite(x) else f"{int(x // 60):02d}:{int(x % 60):02d}"
# ---------- 1 收運路段與經過時刻 ----------
L["a"] = L.t0.map(tm); L["b"] = L.t1.map(tm); L["dt"] = L.b - L.a
L["kind"] = np.where((L.dt >= 0) & (L.dt <= 20), "收運", "往返垃圾場或時間異常")
C = L[L.kind == "收運"].reset_index(drop=True)
CS = C.sindex
def passes(p, r=50):
    idx = list(CS.query(p.buffer(r)))
    out = []
    for i in idx:
        g = C.geometry[i]
        if g.distance(p) > r: continue
        f = g.project(p) / max(g.length, 1); out.append(C.a[i] + C.dt[i] * f)
    return out
TS = cKDTree(np.c_[S.geometry.x, S.geometry.y]); S["tm"] = S.time.map(tm)
def timefeat(p):
    ts = passes(p)
    if ts: return min(ts), max(ts), len(ts), 0.0
    d, i = TS.query([p.x, p.y]); t = S.tm.iloc[i]; return t, t, 0, float(d)
# ---------- 道路網（機車）、通勤路徑 ----------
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
ARTU = R0[R0.highway.isin(ART)].union_all()
bd = city.boundary; exits = []
for g in R0[R0.highway.isin(ART)].geometry:
    for line in (g.geoms if g.geom_type.startswith("Multi") else [g]):
        for c in (line.coords[0], line.coords[-1]):
            p = Point(c)
            if p.distance(bd) < 40 and all(p.distance(e) > 300 for e in exits): exits.append(p)
ck = gpd.read_file(work, layer="life_cook").to_crs(3826)
shop = [p for p, t in zip(ck.geometry, ck.ltype) if any(k in t for k in ("市場", "連鎖超市", "量販"))]
osm = gpd.read_file(root / "data/clean/osm_named_20261201.gpkg")
stn = osm[osm.name.isin(["苗栗車站", "苗栗火車站", "苗栗"]) & osm.other_tags.fillna("").str.contains("railway|station")]
DEST = {"出城": exits, "購物": shop, "車站": [stn.geometry.iloc[0]] if len(stn) else [Point(231780, 2718520)]}
cy = city.centroid.y
north = [e for e in exits if e.y > cy + 2500]          # 往頭份、竹南、後龍方向的北側出城口
gov = osm[osm.name.str.contains("苗栗縣政府") & ~osm.name.str.contains("第二|局|處")]
GOV = [gov.geometry.iloc[0]] if len(gov) else [Point(231400, 2716900)]
def tree(pts):
    _, n = T.query(np.c_[[p.x for p in pts], [p.y for p in pts]])
    d, pred, _ = dijkstra(M, indices=np.unique(n), min_only=True, return_predecessors=True); return (d, pred)
trees = {k: tree(v) for k, v in DEST.items()}
# 情境：S1 各類取最近目的地（與 21 號一致）；S2 全部往北通勤（跨區最多的情境）；S3 全部往縣府（市中心就業）
SCEN = {"S1 最近目的地": list(trees.values()), "S2 北向通勤": [tree(north)], "S3 往縣府": [tree(GOV)]}
print("北側出城口", len(north), "縣府", GOV[0])
NO = 6000
oi = rng.choice(len(dp), size=NO, replace=False)
OX, OY = dp.x.values[oi], dp.y.values[oi]
_, on = T.query(np.c_[OX, OY])
NODE = {k: {} for k in SCEN}   # 情境 → 路網節點 → 通過的起點集合
flow = np.zeros(len(XY))
for sk, tl in SCEN.items():
    for (d, pred) in tl:
        for o, n in enumerate(on):
            if not np.isfinite(d[n]): continue
            x = n; c = 0
            while x >= 0 and c < 5000:
                if sk == "S1 最近目的地": flow[x] += 1
                NODE[sk].setdefault(x, set()).add(o); x = pred[x]; c += 1
node_orig = NODE["S1 最近目的地"]
flow = flow / 3 * (4000 / NO)   # 與 21 號腳本同一尺度（每 4,000 戶）
# 起點屬性：住家里別、三苗分區、住家垃圾車經過時刻
opts = gpd.GeoDataFrame(geometry=[Point(x, y) for x, y in zip(OX, OY)], crs=3826)
ov = gpd.sjoin(opts, vil[["VILLNAME", "geometry"]], how="left", predicate="within"); ov = ov[~ov.index.duplicated()]
oz = gpd.sjoin(opts, Z, how="left", predicate="within"); oz = oz[~oz.index.duplicated()]
O = pd.DataFrame({"x": OX, "y": OY, "vil": ov.VILLNAME.values, "zone": oz.term.fillna("三苗以外").values})
tf = [timefeat(p) for p in opts.geometry]; O["t_first"] = [a for a, b, c, d in tf]; O["t_last"] = [b for a, b, c, d in tf]
base_early = float((O.t_last < 18 * 60).mean() * 100); base_early17 = float((O.t_last < 17.5 * 60).mean() * 100)
def upstream(p, vname, zname, r=40, excl=150, scen="S1 最近目的地"):
    nodes = T.query_ball_point([p.x, p.y], r); ids = set()
    for n in nodes: ids |= NODE[scen].get(n, set())
    if not ids: return dict(up_n=0)
    g = O.iloc[sorted(ids)]; dd = np.hypot(g.x - p.x, g.y - p.y); g = g[dd > excl]; dd = dd[dd > excl]
    if not len(g): return dict(up_n=0)
    return dict(up_n=int(len(g)), up_dist_med=float(np.median(dd)), up_far1k_pct=float((dd > 1000).mean() * 100),
                up_other_vil_pct=float((g.vil != vname).mean() * 100), up_other_zone_pct=float((g.zone != zname).mean() * 100) if zname else np.nan,
                up_early_pct=float((g.t_last < 18 * 60).mean() * 100), up_tlast_med=float(np.median(g.t_last)))
def zone_of(p):
    z = Z[Z.contains(p)]; return z.term.iloc[0] if len(z) else "三苗以外"
def vil_of(p):
    v_ = vil[vil.contains(p)]; return v_.VILLNAME.iloc[0] if len(v_) else ""
def allfeat(p):
    tf_ = timefeat(p); vn, zn = vil_of(p), zone_of(p)
    d = dict(t_first=tf_[0], t_last=tf_[1], n_pass=tf_[2], d_nostop=tf_[3], flow40=float(flow[T.query_ball_point([p.x, p.y], 40)].max()) if T.query_ball_point([p.x, p.y], 40) else 0.0,
             art50=ARTU.distance(p) <= 50, village=vn, zone=zn, px=p.x, py=p.y)
    d.update(upstream(p, vn, zn))
    for sk, tag in (("S2 北向通勤", "n"), ("S3 往縣府", "g")):
        u_ = upstream(p, vn, zn, scen=sk)
        d[f"{tag}_up_n"] = u_.get("up_n", 0); d[f"{tag}_dist"] = u_.get("up_dist_med", np.nan); d[f"{tag}_far1k"] = u_.get("up_far1k_pct", np.nan)
        d[f"{tag}_ozone"] = u_.get("up_other_zone_pct", np.nan); d[f"{tag}_early"] = u_.get("up_early_pct", np.nan)
    return d
# ---------- 堆頭分級 ----------
def tier2(r):
    if r.tier.startswith("A"): return "A 公所熱點"
    if r.tier.startswith("C"): return "C 新聞報導"
    return "B 反覆通報（≥2 筆）" if r.n_reports >= 2 else "B 單次通報"
HS["tier2"] = HS.apply(tier2, axis=1)
F = pd.DataFrame([allfeat(p) for p in HS.geometry]); H = pd.concat([HS.reset_index(drop=True), F.drop(columns=["flow40", "village"], errors="ignore")], axis=1)
H["flow40"] = F.flow40.values
# ---------- 配對路網點 ----------
nodes_in = np.array([i for i, (x, y) in enumerate(XY) if city.contains(Point(x, y))])
nf = flow[nodes_in]; qs = np.quantile(nf, np.linspace(0, 1, 11))
nart = np.array([ARTU.distance(Point(*XY[i])) <= 50 for i in nodes_in])
def fbin(f): return int(np.clip(np.searchsorted(qs, f, side="right") - 1, 0, 9))
nbin = np.array([fbin(f) for f in nf])
ctrl = []
for _, r in H[H.tier2 != "C 新聞報導"].iterrows():
    pool = nodes_in[(nbin == fbin(r.flow40)) & (nart == r.art50)]
    if len(pool) < 5: pool = nodes_in[nbin == fbin(r.flow40)]
    for n in rng.choice(pool, size=min(20, len(pool)), replace=False):
        p = Point(*XY[n]); d = allfeat(p); d["tier2"] = r.tier2; d["hid"] = r.hid; ctrl.append(d)
CT = pd.DataFrame(ctrl)
# 全市建物抽樣
bs = dp.drop_duplicates(subset=["road", "lane", "alley", "num", "area"]).sample(3000, random_state=3)
BT = pd.DataFrame([timefeat(Point(x, y)) for x, y in zip(bs.x, bs.y)], columns=["t_first", "t_last", "n_pass", "d_nostop"])
# ---------- 統計 ----------
def stat(df, name, w=None):
    e = lambda s, th: round(float(np.average(s < th, weights=w) * 100), 1) if w is not None else round(float((s < th).mean() * 100), 1)
    out = dict(group=name, n=int(len(df)), t_last_med=hhmm(float(np.median(df.t_last))), early18=e(df.t_last, 18 * 60), early1730=e(df.t_last, 17.5 * 60),
               multi_pass=round(float((df.n_pass >= 2).mean() * 100), 1) if "n_pass" in df else None)
    if "up_n" in df:
        g = df[df.up_n > 0]
        out.update(up_n_med=int(g.up_n.median()) if len(g) else 0, up_dist_med=int(g.up_dist_med.median()) if len(g) else 0,
                   up_far1k=round(float(g.up_far1k_pct.median()), 1) if len(g) else None, up_other_vil=round(float(g.up_other_vil_pct.median()), 1) if len(g) else None,
                   up_other_zone=round(float(g.up_other_zone_pct.median()), 1) if len(g) else None, up_early=round(float(g.up_early_pct.median()), 1) if len(g) else None)
    return out
TI = ["A 公所熱點", "B 反覆通報（≥2 筆）", "B 單次通報"]
rows = []
for t in TI + ["C 新聞報導"]:
    rows.append(stat(H[H.tier2 == t], t))
    if t in TI: rows.append(stat(CT[CT.tier2 == t], f"└ 配對路網點（{t[:1]}{'反覆' if '反覆' in t else ('單次' if '單次' in t else '')}）"))
hb = H[H.tier2.isin(TI)]
rows.append(stat(hb, "A＋B 全部")); rows.append(stat(CT, "└ 配對路網點（全部）")); rows.append(stat(BT, "全市建物"))
def mw(a, b): a, b = pd.Series(a).dropna(), pd.Series(b).dropna(); return round(float(mannwhitneyu(a, b).pvalue), 3) if len(a) > 2 and len(b) > 2 else None
tests = {}
for t in TI + ["A＋B 全部"]:
    h = hb if t == "A＋B 全部" else H[H.tier2 == t]; c = CT if t == "A＋B 全部" else CT[CT.tier2 == t]
    tests[t] = dict(t_last_vs_matched=mw(h.t_last, c.t_last), t_last_vs_bldg=mw(h.t_last, BT.t_last),
                    up_early_vs_matched=mw(h.up_early_pct, c.up_early_pct), up_dist_vs_matched=mw(h.up_dist_med, c.up_dist_med),
                    up_n_vs_matched=mw(h.up_n, c.up_n))
def scen_stat(df, name):
    o = dict(group=name, n=int(len(df)))
    for tag, lab in (("", "S1"), ("n_", "S2"), ("g_", "S3")):
        cn = "up_n" if tag == "" else f"{tag}up_n"; g = df[df[cn] > 0]
        dist = "up_dist_med" if tag == "" else f"{tag}dist"; far = "up_far1k_pct" if tag == "" else f"{tag}far1k"
        oz = "up_other_zone_pct" if tag == "" else f"{tag}ozone"; ea = "up_early_pct" if tag == "" else f"{tag}early"
        o[lab] = dict(pass_pct=round(float((df[cn] > 0).mean() * 100), 1), n_med=int(g[cn].median()) if len(g) else 0,
                      dist_med=int(g[dist].median()) if len(g) else 0, far1k=round(float(g[far].mean()), 1) if len(g) else None,
                      other_zone=round(float(g[oz].mean()), 1) if len(g) else None, early=round(float(g[ea].mean()), 1) if len(g) else None)
    return o
SC = [scen_stat(H[H.tier2 == t], t) for t in TI] + [scen_stat(hb, "A＋B 全部"), scen_stat(CT, "配對路網點")]
for tag in ("n_", "g_"):
    tests["A＋B 全部"][f"{tag}dist_vs_matched"] = mw(hb[f"{tag}dist"], CT[f"{tag}dist"]); tests["A＋B 全部"][f"{tag}ozone_vs_matched"] = mw(hb[f"{tag}ozone"], CT[f"{tag}ozone"])
    tests["A＋B 全部"][f"{tag}early_vs_matched"] = mw(hb[f"{tag}early"], CT[f"{tag}early"])
tests["A＋B 全部"]["ozone_vs_matched"] = mw(hb.up_other_zone_pct, CT.up_other_zone_pct); tests["A＋B 全部"]["ovil_vs_matched"] = mw(hb.up_other_vil_pct, CT.up_other_vil_pct)
tests["A＋B 全部"]["multi_pass_vs_matched"] = mw(hb.n_pass, CT.n_pass)
# ---------- 穩健性：分區邊界效應 ----------
# 靠近三苗分區邊界的點，上游來源本來就容易跨區；比較同樣距邊界遠近的堆頭與配對點
ZB = Z.boundary.union_all() if hasattr(Z.boundary, "union_all") else Z.boundary.unary_union
for df_ in (H, CT): df_["d_edge"] = [ZB.distance(Point(*xy)) for xy in df_[["px", "py"]].values]
hb = H[H.tier2.isin(TI)]
def band(d): return "≤150 m" if d <= 150 else ("150–400 m" if d <= 400 else ">400 m")
EDGE = []
for bnd in ("≤150 m", "150–400 m", ">400 m"):
    h_ = hb[(hb.d_edge.apply(band) == bnd) & (hb.up_n > 0)]; c_ = CT[(CT.d_edge.apply(band) == bnd) & (CT.up_n > 0)]
    EDGE.append(dict(band=bnd, hs_n=int(len(h_)), hs_ozone=round(float(h_.up_other_zone_pct.mean()), 1) if len(h_) else None,
                     ct_n=int(len(c_)), ct_ozone=round(float(c_.up_other_zone_pct.mean()), 1) if len(c_) else None,
                     p=mw(h_.up_other_zone_pct, c_.up_other_zone_pct) if len(h_) >= 3 else None))
edge_share = dict(hs=round(float((hb.d_edge <= 400).mean() * 100), 1), ct=round(float((CT.d_edge <= 400).mean() * 100), 1))
print("邊界效應", EDGE, edge_share)
# 依通報次數加權（B）
bw = H[H.tier2.str.startswith("B")]; wrow = stat(bw, "B 依通報次數加權", w=bw.n_reports.astype(float))
# ---------- 輸出 ----------
H["t_first_pass"] = H.t_first.map(hhmm); H["t_last_pass"] = H.t_last.map(hhmm)
for c in ("up_dist_med", "up_far1k_pct", "up_other_vil_pct", "up_other_zone_pct", "up_early_pct"):
    H[c] = H[c].round(0) if c in H else np.nan
H["flow40"] = H.flow40.round(0)
keep = [c for c in HS.columns if c != "geometry"] + ["t_first_pass", "t_last_pass", "n_pass", "zone", "up_n", "up_dist_med", "up_far1k_pct", "up_other_vil_pct", "up_other_zone_pct", "up_early_pct"]
keep = list(dict.fromkeys(keep))
HO = gpd.GeoDataFrame(H[keep], geometry=HS.geometry.values, crs=3826)
HO.to_file(work, layer="garbage_hotspots", driver="GPKG", engine="pyogrio")
# 路段：標記收運／往返
L["pass_min"] = L.a.where(L.kind == "收運")
L.drop(columns=["a", "b", "dt"]).to_file(work, layer="garbage_routes", driver="GPKG", engine="pyogrio")
# 上游來源範圍（A 熱點與反覆通報）：上游住家的 80% 最近者凸包
ups = []
for _, r in H[H.tier2.isin(["A 公所熱點", "B 反覆通報（≥2 筆）"])].iterrows():
    p = r.geometry if hasattr(r, "geometry") else None
    p = HS.geometry[HS.hid == r.hid].iloc[0]
    nodes = T.query_ball_point([p.x, p.y], 40); ids = set()
    for n in nodes: ids |= node_orig.get(n, set())
    g = O.iloc[sorted(ids)]; dd = np.hypot(g.x - p.x, g.y - p.y); g = g[dd > 150]
    if len(g) < 5: continue
    hull = MultiPoint([Point(x, y) for x, y in zip(g.x, g.y)]).convex_hull.buffer(60).intersection(city)
    ups.append(dict(uid=r.hid, hid=r.hid, name=r["name"], tier2=r.tier2, up_n=int(len(g)), geometry=hull))
UP = gpd.GeoDataFrame(ups, crs=3826); UP["status"] = ""; UP["note"] = ""
UP.to_file(work, layer="garbage_upstream", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
H.drop(columns="geometry", errors="ignore").to_csv(root / "data/clean/garbage_hotspots_timing_20261201.csv", index=False, encoding="utf-8-sig")
Sj = json.loads((root / "web/data/garbage_summary.json").read_text())
Sj["timing"] = dict(scen=SC, edge=EDGE, edge_share=edge_share, north_exits=len(north), rows=rows, weighted_B=wrow, tests=tests, base_early18=round(base_early, 1), base_early1730=round(base_early17, 1),
                    transfer_segments=int((L.kind != "收運").sum()), n_origins=NO,
                    tier_counts=H.tier2.value_counts().to_dict(),
                    list=H[H.tier2 != "B 單次通報"].sort_values(["tier2", "n_reports"], ascending=[True, False])[["hid", "name", "tier2", "n_reports", "t_last_pass", "n_pass", "up_n", "up_dist_med", "up_other_vil_pct", "up_other_zone_pct", "up_early_pct", "zone"]].fillna("").to_dict("records"),
                    generated="2026-12-01（Asia/Taipei, UTC+8）")
tmp = Path("/tmp/gs3.json"); tmp.write_text(json.dumps(Sj, ensure_ascii=False, indent=1, default=str)); shutil.copyfile(tmp, root / "web/data/garbage_summary.json")
pd.set_option("display.width", 250)
print("往返／異常路段", (L.kind != "收運").sum(), "基準：全市住戶最後經過 <18:00", round(base_early, 1), "<17:30", round(base_early17, 1))
print(pd.DataFrame(rows).to_string()); print(json.dumps(SC, ensure_ascii=False, indent=0)); print("B 加權", wrow); print(json.dumps(tests, ensure_ascii=False, indent=0))
print(H[H.tier2 != "B 單次通報"][["tier2", "name", "n_reports", "t_last_pass", "n_pass", "zone", "up_n", "up_dist_med", "up_other_vil_pct", "up_other_zone_pct", "up_early_pct"]].sort_values("tier2").to_string())
# ---------- 街景稽核樣本（scripts/24 使用）：A＋反覆堆頭各配 2 個對照點 ----------
RP = pd.read_csv(root / "data/clean/garbage_reports_geocoded_20261201.csv").dropna(subset=["x"])
RT = cKDTree(np.r_[RP[["x", "y"]].to_numpy(), H[["px", "py"]].to_numpy()])
rs = np.random.default_rng(24); AUD = []
for _, r in H[H.tier2.isin(["A 公所熱點", "B 反覆通報（≥2 筆）"])].iterrows():
    AUD.append(dict(kind="堆頭", hid=r.hid, tier2=r.tier2, x=r.px, y=r.py))
    c = CT[CT.hid == r.hid].copy(); c["dh"] = np.hypot(c.px - r.px, c.py - r.py)
    c = c[(c.dh >= 300) & (c.dh <= 2500)]
    c = c[[RT.query([x, y])[0] >= 150 for x, y in c[["px", "py"]].to_numpy()]]
    for _, k in c.sample(min(2, len(c)), random_state=int(rs.integers(1e6))).iterrows():
        AUD.append(dict(kind="對照", hid=r.hid, tier2=r.tier2, x=k.px, y=k.py))
pd.DataFrame(AUD).to_csv(root / "data/clean/sv_audit_sample_raw_20261201.csv", index=False, encoding="utf-8-sig")
print("街景樣本", pd.DataFrame(AUD).kind.value_counts().to_dict())
# ---------- 匯出給 26 號（早晨定點最佳化）使用的通勤路徑 ----------
import pickle
with open("/tmp/garbage_commute_paths.pkl", "wb") as fh:
    pickle.dump(dict(XY=XY, oi=oi, OX=OX, OY=OY, S1=NODE["S1 最近目的地"], S3=NODE["S3 往縣府"], S2=NODE["S2 北向通勤"]), fh)
print("已匯出通勤路徑")
