"""23 近重複分析（Knox 檢定）：垃圾棄置通報是否在時空上「傳染」
撰寫：2026-12-01（Asia/Taipei, UTC+8）
輸入：data/clean/garbage_reports_geocoded_20261201.csv（scripts/19 產出，含 x, y, cl 群集）
方法：
  1. 事件層級 Knox：所有通報兩兩配對，依距離帶 × 時間帶計數，日期隨機置換 999 次求期望值與 p。
     同址重複（同群集）另列一帶；敏感度：排除同日配對（同一通報人一次通報多處）。
  2. 新地點出現：每個群集取第一次通報日，看新地點出現前 N 天內，附近是否已有其他地點被通報，
     與日期置換比較。這一項排除「同一地點反覆被同一人通報」的干擾，最接近破窗的「擴散」。
輸出：web/data/garbage_summary.json 的 near_repeat 鍵、data/clean/garbage_near_repeat_20261201.csv
"""
import json
from pathlib import Path
import numpy as np
import pandas as pd

root = Path(__file__).resolve().parents[1]
R = pd.read_csv(root / "data/clean/garbage_reports_geocoded_20261201.csv")
R = R.dropna(subset=["x", "y", "created"])
def roc(s):
    y, m, d = [int(v) for v in str(s).split("/")]
    return pd.Timestamp(y + 1911, m, d)
R["date"] = R.created.map(roc); R["day"] = (R.date - R.date.min()).dt.days
rng = np.random.default_rng(23)
XY = R[["x", "y"]].to_numpy(); D = R.day.to_numpy(); CL = R.cl.to_numpy()
n = len(R); iu = np.triu_indices(n, 1)
ds = np.hypot(*(XY[iu[0]] - XY[iu[1]]).T); same = CL[iu[0]] == CL[iu[1]]
SB = [("同址（同群集）", None), ("0–200 m", (0, 200)), ("200–400 m", (200, 400)), ("400–800 m", (400, 800)), ("800 m 以上", (800, 1e9))]
TB = [("0–14 天", (0, 14)), ("15–30 天", (15, 30)), ("31–90 天", (31, 90)), ("91–365 天", (91, 365)), ("365 天以上", (366, 1e9))]
def smask(lab, rg):
    return same if rg is None else (~same) & (ds >= rg[0]) & (ds < rg[1])
SM = [smask(l, r) for l, r in SB]
def table(days, excl_sameday=False):
    dt = np.abs(days[iu[0]] - days[iu[1]])
    keep = dt > 0 if excl_sameday else np.ones_like(dt, bool)
    return np.array([[int(((sm & keep) & (dt >= a) & (dt <= b)).sum()) for (_, (a, b)) in TB] for sm in SM])
def knox(excl):
    obs = table(D, excl); sims = np.array([table(rng.permutation(D), excl) for _ in range(999)])
    exp = sims.mean(0); p = ((sims >= obs).sum(0) + 1) / 1000
    return obs, exp, p
out = {}
for key, excl in (("all", False), ("no_sameday", True)):
    o, e, p = knox(excl)
    out[key] = [dict(space=SB[i][0], time=TB[j][0], obs=int(o[i, j]), exp=round(float(e[i, j]), 1),
                     ratio=round(float(o[i, j] / e[i, j]), 2) if e[i, j] > 0 else None, p=round(float(p[i, j]), 3))
                for i in range(len(SB)) for j in range(len(TB))]
    print(key); print(pd.DataFrame(out[key]).pivot(index="space", columns="time", values="ratio").reindex([s for s, _ in SB])[[t for t, _ in TB]])
    print(pd.DataFrame(out[key]).pivot(index="space", columns="time", values="p").reindex([s for s, _ in SB])[[t for t, _ in TB]])

# ---------- 新地點出現 ----------
S = R.groupby("cl").agg(x=("x", "first"), y=("y", "first"), first=("day", "min"), last=("day", "max"), n=("day", "size")).reset_index()
EV = R[["cl", "x", "y", "day"]].to_numpy()
def emergence(first, rad, win):
    hit = 0; tot = 0
    for i, r in S.iterrows():
        f = first[i]
        if f < win: continue   # 觀察期開頭沒有足夠前期資料
        tot += 1
        other = R[(R.cl != r.cl)]
        d_ = np.hypot(other.x - r.x, other.y - r.y)
        # 他處事件的日期依其所屬地點平移（置換時整個地點的時間軸一起移動）
        od = other.day.to_numpy() + shift[other.cl.to_numpy()]
        hit += int(((d_ < rad) & (od < f) & (od >= f - win)).any())
    return hit, tot
EM = []
base_first = S["first"].to_numpy(); cl_index = {c: i for i, c in enumerate(S.cl)}
for rad in (200, 400):
    for win in (30, 90):
        shift = np.zeros(int(S.cl.max()) + 1)
        h, t = emergence(base_first, rad, win)
        sims = []
        for _ in range(499):
            perm = rng.permutation(base_first)            # 地點的首次通報日彼此交換，整條時間軸跟著平移
            shift = np.zeros(int(S.cl.max()) + 1); shift[S.cl.to_numpy()] = perm - base_first
            sims.append(emergence(perm, rad, win)[0])
        sims = np.array(sims)
        EM.append(dict(radius=rad, window=win, sites=t, obs=h, exp=round(float(sims.mean()), 1), p=round(float(((sims >= h).sum() + 1) / 500), 3)))
        print("新地點", EM[-1])
# 同一地點的持續期
dur = dict(sites=int(len(S)), repeat_sites=int((S.n >= 2).sum()), median_span_days=int((S["last"] - S["first"])[S.n >= 2].median()),
           sameday_pairs=int((np.abs(D[iu[0]] - D[iu[1]]) == 0).sum()))
print(dur)
pd.DataFrame(out["all"]).to_csv(root / "data/clean/garbage_near_repeat_20261201.csv", index=False, encoding="utf-8-sig")
sp = root / "web/data/garbage_summary.json"; Sj = json.loads(sp.read_text())
Sj["near_repeat"] = dict(n_events=int(n), period=f"{R.created.min()}–{R.created.max()}", knox=out, emergence=EM, sites=dur,
                         generated="2026-12-01（Asia/Taipei, UTC+8）")
sp.write_text(json.dumps(Sj, ensure_ascii=False, indent=1))
