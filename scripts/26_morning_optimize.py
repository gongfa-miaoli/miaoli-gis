"""26 早晨定點最佳化（2026-12-01，Asia/Taipei, UTC+8）
前提：量能固定（10 個定點、現行總停留時間），只改「放在哪裡」。
模型：最大涵蓋＋流量截取（flow-capturing, Hodgson 1990）的組合，貪婪法求解（次模函數，近似保證 1−1/e）。
  一戶被某定點「服務」的條件（任一成立）：
    步行：住家距定點 250 m 內（約步行 4–5 分鐘）
    順路：早上通勤的機車最短路徑（往出城口、車站、縣府）通過定點 60 m 內，且定點離家 1 km 以內
  （第一版未設 1 km 上限，幹道上任一點都會被算成服務全市，結果失真，已修正）
  權重：一般門牌 1；集合住宅（同門牌號 4 戶以上）2，因為它們沒有暫存空間、與堆頭關聯最強。
候選點：垃圾車收運路段 15 m 內的路網節點，以 60 m 網格疏化（車輛可到、可臨停的路邊）。
輸入：/tmp/garbage_commute_paths.pkl（scripts/22 匯出，6,000 戶抽樣的通勤路徑）
輸出：圖層 morning_candidates（建議點）、web/data/garbage_summary.json 的 morning_opt 鍵
限制：未考慮車輛排班與各點間行車時間、路邊臨停的實際可行性；建議點需清潔隊現勘。
"""
import json, pickle, shutil, sys, re
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point
from scipy.spatial import cKDTree
sys.path.insert(0, str(Path(__file__).resolve().parent))
from garbage_geocode import root, work, city, dp
P = pickle.load(open("/tmp/garbage_commute_paths.pkl", "rb"))
XY, oi = P["XY"], P["oi"]; NO = len(oi)
dp2 = dp.copy(); dp2["bkey"] = dp2.road + "|" + dp2.lane + "|" + dp2.alley + "|" + dp2.num.fillna("") + "|" + dp2.area
units = dp2.groupby("bkey").size(); apt = (dp2.bkey.map(units) >= 4).to_numpy()[oi]
W = np.where(apt, 2.0, 1.0)
OX, OY = P["OX"], P["OY"]; TO = cKDTree(np.c_[OX, OY])
# 每個節點被哪些起點的早晨通勤路徑經過（出城口、車站：S1 含購物，取 S1 與 S3 聯集近似上班上學）
pass_sets = {}
for D in (P["S1"], P["S3"]):
    for n, s in D.items(): pass_sets.setdefault(n, set()).update(s)
TN = cKDTree(XY)
L = gpd.read_file(work, layer="garbage_routes"); L = L[L.kind == "收運"]
FX = gpd.read_file(work, layer="garbage_fixed")
HS = gpd.read_file(work, layer="garbage_hotspots"); HK = HS[HS.tier2.isin(["A 公所熱點", "B 反覆通報（≥2 筆）"])]
# 候選點
pts = []
for g in L.geometry:
    n = max(2, int(g.length // 30))
    for f in np.linspace(0, 1, n): p = g.interpolate(f, normalized=True); pts.append((p.x, p.y))
pts = np.array(pts); cand_nodes = set()
for lst in TN.query_ball_point(pts, 15):
    cand_nodes.update(lst)
cand = np.array(sorted(cand_nodes)); cxy = XY[cand]
g60 = pd.DataFrame({"n": cand, "gx": (cxy[:, 0] // 60).astype(int), "gy": (cxy[:, 1] // 60).astype(int)}).drop_duplicates(["gx", "gy"])
cand = g60.n.to_numpy(); cxy = XY[cand]
inside = np.array([city.contains(Point(x, y)) for x, y in cxy]); cand = cand[inside]; cxy = cxy[inside]
print("候選點", len(cand))
def cover(x, y):
    s = set(TO.query_ball_point([x, y], 250))                      # 步行 250 m
    near1k = set(TO.query_ball_point([x, y], 1000))                 # 順路：只算離家 1 km 內就經過的人（出門後順手丟）
    for n in TN.query_ball_point([x, y], 60): s |= (pass_sets.get(n, set()) & near1k)
    return s
COV = [cover(x, y) for x, y in cxy]
cur = [cover(p.x, p.y) for p in FX.geometry]
def val(S): return float(W[list(S)].sum()) if S else 0.0
def greedy(k, start=None):
    chosen = list(start or []); covered = set().union(*[COV[i] for i in chosen]) if chosen else set()
    while len(chosen) < k:
        best, bi = -1, None
        for i, s in enumerate(COV):
            if i in chosen: continue
            g = val(s - covered)
            if g > best: best, bi = g, i
        chosen.append(bi); covered |= COV[bi]
    return chosen, covered
opt, opt_cov = greedy(10)
cur_cov = set().union(*cur)
# 實務方案：保留現行 7 處（依邊際貢獻去掉最弱 3 處），再補 3 處
def marginal(sets):
    tot = set().union(*sets); out = []
    for i, s in enumerate(sets):
        rest = set().union(*[x for j, x in enumerate(sets) if j != i]); out.append(val(tot - rest))
    return out
mg = marginal(cur); drop = list(np.argsort(mg)[:3]); keep = [i for i in range(10) if i not in drop]
kept_cov = set().union(*[cur[i] for i in keep]); swap = []; sc = set(kept_cov)
for _ in range(3):
    best, bi = -1, None
    for i, s in enumerate(COV):
        if i in swap: continue
        gain = val(s - sc)
        if gain > best: best, bi = gain, i
    swap.append(bi); sc |= COV[bi]
HT = cKDTree(np.c_[HK.geometry.x, HK.geometry.y])
def hs400(xys):
    d = np.array([min(np.hypot(h.x - x, h.y - y) for x, y in xys) for h in HK.geometry]); return round(float((d <= 400).mean() * 100), 1)
def summ(name, cov, xys):
    idx = list(cov); return dict(plan=name, served_pct=round(len(idx) / NO * 100, 1), served_w_pct=round(val(cov) / W.sum() * 100, 1),
                                 apt_served_pct=round(float(apt[idx].sum() / apt.sum() * 100), 1) if len(idx) else 0, hot400_pct=hs400(xys))
cur_xy = [(p.x, p.y) for p in FX.geometry]
plans = [summ("現行 10 處", cur_cov, cur_xy), summ("保留 7 處＋移設 3 處", sc, [cur_xy[i] for i in keep] + [tuple(cxy[i]) for i in swap]),
         summ("全面重新配置 10 處", opt_cov, [tuple(cxy[i]) for i in opt])]
print(pd.DataFrame(plans).to_string())
print("建議移除", [FX.name.iloc[i] for i in drop], "邊際", [round(mg[i]) for i in drop])
# 建議點的位置描述：最近道路名、最近堆頭距離
R0 = gpd.read_file(work, layer="roads").to_crs(3826); R0 = R0[R0.name.notna()]
def road_of(x, y):
    i = list(R0.sindex.nearest(Point(x, y), return_all=False)[1])[0]; return R0.name.iloc[i]
rows = []
for rank, i in enumerate(swap):
    x, y = cxy[i]; rows.append(dict(cid=f"S{rank+1}", plan="保留 7 處＋移設 3 處", rank=rank + 1, road=road_of(x, y), gain_w=round(val(COV[i] - kept_cov)), geometry=Point(x, y)))
for rank, i in enumerate(opt):
    x, y = cxy[i]; rows.append(dict(cid=f"O{rank+1}", plan="全面重新配置", rank=rank + 1, road=road_of(x, y), gain_w=None, geometry=Point(x, y)))
G = gpd.GeoDataFrame(rows, crs=3826); G["status"] = ""; G["note"] = ""
G["nearest_hot_m"] = [int(min(h.distance(p) for h in HK.geometry)) for p in G.geometry]
print(G.drop(columns="geometry").to_string())
# 時間配置：總分鐘固定，依各點服務權重比例分配（每點至少 5 分鐘）
def mins(t): a, b = re.findall(r"(\d\d):(\d\d)", t); return (int(b[0]) * 60 + int(b[1])) - (int(a[0]) * 60 + int(a[1]))
tot_min = int(sum(mins(t) for t in FX.time))
G.to_file(work, layer="morning_candidates", driver="GPKG")
shutil.copy(work, root / "data/clean/miaoli_city.gpkg")
sp = root / "web/data/garbage_summary.json"; Sj = json.loads(sp.read_text())
Sj["morning_opt"] = dict(plans=plans, drop=[dict(name=FX.name.iloc[i], marginal_w=round(mg[i])) for i in drop],
                         swap=[dict(cid=r["cid"], road=r["road"], gain_w=r["gain_w"]) for r in rows if r["plan"].startswith("保留")],
                         total_minutes=tot_min, n_cand=int(len(cand)), n_origins=int(NO), generated="2026-12-01（Asia/Taipei, UTC+8）")
sp.write_text(json.dumps(Sj, ensure_ascii=False, indent=1, default=str))
