"""25 街景環境稽核分析（2026-12-01，Asia/Taipei, UTC+8）
編碼：data/clean/sv_audit_codes_20261201.csv（Chrome 人工檢視 Google 街景，以 SV 代碼編碼，只存編碼不存影像）
對照：data/clean/sv_audit_key_20261201.csv（編碼完成後才合併）
比較：堆頭 vs 配對對照（流量級距、是否主要道路相同），條件邏輯斯迴歸（以堆頭為層）＋ Fisher 精確檢定
"""
import json, warnings
from pathlib import Path
import numpy as np, pandas as pd
from scipy.stats import fisher_exact
from statsmodels.discrete.conditional_models import ConditionalLogit
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parents[1]
C = pd.read_csv(root / "data/clean/sv_audit_codes_20261201.csv"); K = pd.read_csv(root / "data/clean/sv_audit_key_20261201.csv")
D = K.merge(C, on="code"); D = D[pd.to_numeric(D.year, errors="coerce").notna()].copy()
for c in ["litter", "bulky", "vacant", "dilap", "frontage", "blank", "corner", "light", "cctv", "arcade"]: D[c] = D[c].astype(float)
D["y"] = (D.kind == "堆頭").astype(int)
D["litter_any"] = (D.litter > 0).astype(int)
D["front_active"] = (D.frontage >= 2).astype(int)       # 兩側多為臨街門窗或開放店面
D["front_none"] = (D.frontage == 0).astype(int)
D["unwatched"] = ((D.blank == 1) & (D.frontage <= 1)).astype(int)   # 有實牆／圍籬且臨街門窗少
D["disorder_env"] = ((D.vacant + D.dilap) >= 1).astype(int)          # 空地雜草或老舊破損（不含垃圾本身）
D["year"] = pd.to_numeric(D.year).astype(int)
VARS = {"litter_any": "街景可見垃圾袋或雜物（驗證用）", "bulky": "大型廢棄物", "vacant": "空地或雜草", "dilap": "老舊破損", "disorder_env": "環境失序（空地或破損）",
        "front_active": "臨街活躍（門窗店面多）", "front_none": "無臨街門窗", "blank": "實牆或圍籬", "unwatched": "實牆且臨街門窗少",
        "corner": "轉角或巷口", "arcade": "騎樓", "light": "可見路燈", "cctv": "可見監視器"}
# 只保留同時有堆頭與至少一個對照的層
ok = D.groupby("hid").y.agg(["sum", "count"]); ok = ok[(ok["sum"] == 1) & (ok["count"] >= 2)].index
M = D[D.hid.isin(ok)]
rows = []
for v, lab in VARS.items():
    h = D[D.y == 1][v]; c = D[D.y == 0][v]
    t = [[int(h.sum()), int(len(h) - h.sum())], [int(c.sum()), int(len(c) - c.sum())]]
    p_f = fisher_exact(t)[1]
    try:
        r = ConditionalLogit(M.y, M[[v]], groups=M.hid).fit(disp=0); orr = float(np.exp(r.params.iloc[0])); p_c = float(r.pvalues.iloc[0])
        lo, hi = np.exp(r.conf_int().iloc[0]).tolist()
    except Exception:
        orr = p_c = lo = hi = np.nan
    rows.append(dict(var=v, label=lab, hs_pct=round(h.mean() * 100, 1), ctl_pct=round(c.mean() * 100, 1),
                     or_matched=round(orr, 2) if np.isfinite(orr) else None, ci=[round(lo, 2), round(hi, 2)] if np.isfinite(lo) else None,
                     p_matched=round(p_c, 3) if np.isfinite(p_c) else None, p_fisher=round(p_f, 3)))
R = pd.DataFrame(rows); print(R.to_string())
# 主要道路子樣本：通勤要道「無人看管」假設
art = pd.read_csv(root / "data/clean/garbage_hotspots_timing_20261201.csv") if False else None
n = dict(hs=int(D.y.sum()), ctl=int((D.y == 0).sum()), strata=int(len(ok)), na=int(len(K) - len(D)),
         years=D.year.value_counts().sort_index().to_dict())
print(n)
sp = root / "web/data/garbage_summary.json"; Sj = json.loads(sp.read_text())
Sj["sv_audit"] = dict(n=n, rows=rows, generated="2026-12-01（Asia/Taipei, UTC+8）",
                      method="Chrome 人工檢視 Google 街景，每點左右兩側各一視角；以代碼盲測編碼（單一編碼者，部分地點從街景路名可辨認，盲測不完全）；只記錄編碼，不存影像。")
sp.write_text(json.dumps(Sj, ensure_ascii=False, indent=1, default=str))
