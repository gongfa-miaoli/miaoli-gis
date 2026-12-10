"""28 三苗分區：生活錨點與冠名店家設立年份（2026-12-01 20:30 修正，Asia/Taipei, UTC+8）
修正說明：20:15 版誤把全市稅籍商家（5,588 筆）依設立年份上圖；使用者要的是「店名冠有北苗、中苗、南苗」的店家。
         本版改為只處理 sanmiao_evidence 中納入分析、且有稅籍設立日期的冠名店家；全市商家圖層停用。
輸入：data/clean/miaoli_city.gpkg 的 life_cook（市場、全聯）、life_eatout（麥當勞）、sanmiao_evidence、sanmiao_zone
輸出：圖層 sanmiao_anchor；web/data/sanmiao_summary.json 的 anchors、named 鍵
限制：設立日期來自稅籍登記，只含目前仍登記的店家；連鎖分店常以總公司設立日登記，年份標示為「登記年」。
"""
import json, shutil, warnings
from pathlib import Path
import pandas as pd, geopandas as gpd
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/sm_biz.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
Z = gpd.read_file(work, layer="sanmiao_zone")
ZC = Z[Z.zk.isin(["core", "lean"])][["term", "zk", "geometry"]]
def zone_of(g):
    h = ZC[ZC.contains(g)]
    if not len(h): return "交界或未涵蓋"
    r = h.sort_values("zk").iloc[0]; return f"{r.term}{'核心' if r.zk == 'core' else '傾向'}"
# ---------- 1. 生活錨點 ----------
ck = gpd.read_file(work, layer="life_cook").to_crs(3826); eo = gpd.read_file(work, layer="life_eatout").to_crs(3826)
A = []
for _, r in ck.iterrows():
    if "市場" in str(r.ltype): A.append(dict(atype="傳統市場", name=r["name"], sub=r.ltype, addr=r.addr or "", src=r.src or "", geometry=r.geometry))
    elif str(r.brand) == "全聯": A.append(dict(atype="全聯", name=r["name"], sub="連鎖超市", addr=r.addr or "", src=r.src or "", geometry=r.geometry))
for _, r in eo.iterrows():
    if "麥當勞" in str(r["name"]): A.append(dict(atype="麥當勞", name=r["name"], sub="國際連鎖速食", addr=r.addr or "", src=r.src or "", geometry=r.geometry))
A = gpd.GeoDataFrame(A, crs=3826); A["sm_zone"] = [zone_of(g) for g in A.geometry]
ll = A.to_crs(4326); A["lon"] = ll.geometry.x.round(6); A["lat"] = ll.geometry.y.round(6)
A["aid"] = [f"M{i+1:02d}" for i in range(len(A))]; A["status"] = ""; A["note"] = ""
# ---------- 2. 冠名店家設立年份 ----------
E = gpd.read_file(work, layer="sanmiao_evidence").to_crs(3826)
N = E[(E.used == "是") & E.etype.isin(["店家自稱", "連鎖分店命名"]) & (E.est_year.fillna("") != "")].copy()
N["year"] = N.est_year.astype(int); ll = N.to_crs(4326); N["lon"] = ll.geometry.x.round(6); N["lat"] = ll.geometry.y.round(6)
# 錨點最近的冠名店家
for i, r in A.iterrows():
    d = N.distance(r.geometry); k = d.idxmin()
    A.loc[i, "near_named"] = N.loc[k, "name"]; A.loc[i, "near_named_m"] = int(round(d.min()))
    A.loc[i, "named_300m"] = int((d <= 300).sum())
A.to_file(work, layer="sanmiao_anchor", driver="GPKG")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
sp = root / "web/data/sanmiao_summary.json"; S = json.loads(sp.read_text()); S.pop("biz", None)
S["anchors"] = A.drop(columns="geometry").to_dict("records")
S["named"] = dict(generated="2026-12-01 20:30（Asia/Taipei, UTC+8）",
    items=N.sort_values("year")[["eid", "term", "name", "etype", "year", "lon", "lat"]].to_dict("records"),
    caveat="設立年份取自財政部稅籍登記，只含目前仍登記的店家；連鎖分店多以總公司設立日登記，代表品牌年資，未必是該店開幕年。")
sp.write_text(json.dumps(S, ensure_ascii=False, indent=1, default=str))
print(len(N), "家冠名店家有設立年份"); print(N.groupby("term").year.describe()[["count", "min", "50%", "max"]])
print(A[["name", "sm_zone", "near_named", "near_named_m", "named_300m"]].to_string())
