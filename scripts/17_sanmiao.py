#!/usr/bin/env python3
"""北苗／中苗／南苗：通俗區域（vernacular region）的界定。
學理：Reed（1976）、Zelinsky（1980）以商業名錄中冠有區域名稱的店家界定通俗區域；
      Jones 等（2008）以密度面模型（density surface）表示模糊地名的範圍，保留邊界的不確定性。
證據：財政部全國營業（稅籍）登記資料（2026-12-01 版，營業中）＋ OSM 地標名稱（站牌、機構）＋公有市場。
方法：門牌定位 → 各名稱的核密度（Gaussian，h=350 m，另做 250／500 m 敏感度）
      → 歸屬機率 P(名稱|位置)=f_c/Σf（支持域：距最近證據 ≤ 2h）
      → 核心（P≥0.7）、傾向（0.5≤P<0.7）、交界（各名稱皆 <0.5）；另以最高密度區（HDR）含 80% 機率質量畫主要範圍。
用法：python -I scripts/17_sanmiao.py
"""
import re, json, shutil, warnings, csv
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point, shape
from shapely.ops import unary_union
import rasterio.features as rf
from rasterio.transform import from_origin
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/sanmiao.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = unary_union(gpd.read_file(work, layer="boundary").to_crs(3826).geometry)
FW = str.maketrans("０１２３４５６７８９―爲", "0123456789-為")
TERMS = ["北苗", "中苗", "南苗"]
# ---------- 門牌定位（同 16_life_pois.py） ----------
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")
dp = dp[dp["鄉鎮市區代碼"] == "1000501"].copy()
dp["road"] = dp["街、路段"].fillna("").str.translate(FW)
dp["lane"] = dp["巷"].fillna("").str.translate(FW).str.replace("巷", "")
dp["num"] = dp["號"].fillna("").str.translate(FW).str.extract(r"^(\d+)")[0]
dp["x"] = dp["橫座標"].astype(float); dp["y"] = dp["縱座標"].astype(float)
def geocode(addr):
    """門牌定位。比對順序：路＋巷＋號完全相符 → 同路同巷（無巷則限主路門牌）同側最近號（優先同里）→ 街巷中位點。
    2026-12-01 修正：原版近似比對未排除巷內門牌，主路號碼可能誤配到某巷同號（例：為公路110號→562巷109號）。"""
    a = addr.translate(FW)
    a = re.sub(r"^苗栗縣苗栗市|^苗栗市", "", a)
    mv = re.match(r"^([^路街\d]{1,3}里)", a); vil = mv.group(1) if mv else ""
    a = re.sub(r"^[^路街\d]{1,3}里", "", a); a = re.sub(r"^\d+鄰", "", a)
    m = re.match(r"^(.+?(?:路|街|大道)(?:[一二三四五六七八九]段)?)(?:(\d+)巷)?(?:(\d+)(?:-\d+)?號)?", a)
    if not m: return None, "無法解析"
    road, lane, num = m.group(1), m.group(2) or "", m.group(3)
    s = dp[dp.road == road]
    if lane and not (s.lane == lane).any(): num, lane = num or lane, ""
    s = s[s.lane == lane]
    if num:
        hit = s[s.num == num]
        if len(hit): return Point(hit.x.mean(), hit.y.mean()), "門牌"
        nums = pd.to_numeric(s.num, errors="coerce"); n = int(num)
        c = s[nums.notna() & ((nums - n).abs() <= 20)]
        if len(c):
            cn = pd.to_numeric(c.num); side = c[(cn % 2) == (n % 2)]; c = side if len(side) else c
            if vil and (c["村里"] == vil).any(): c = c[c["村里"] == vil]
            k = (pd.to_numeric(c.num) - n).abs().idxmin()
            return Point(dp.loc[k, "x"], dp.loc[k, "y"]), f"門牌近似（{dp.loc[k,'num']}號）"
    if len(s): return Point(s.x.median(), s.y.median()), "街巷中位點（待查）"
    return None, "查無門牌"
# ---------- 1. 稅籍登記 ----------
EXCL = {  # 名稱含字串但不屬三苗用法（人工判讀，理由寫入 note）
    "苗北": "苗北指竹南、頭份一帶（縣域北部）",
    "小北苗栗": "「小北（百貨）＋苗栗中正」，誤判字串",
    "南苗栗營業所": "汽車經銷的縣域分區（南苗栗＝縣南），尺度不同",
    "台灣寬頻通訊顧問股份有限公司南苗營業所": "營業所設於北安街辦公樓，服務區名稱，與所在地無關",
    "北苗段": "地號登記，無法定位",
}
rows = []
tax = list(csv.DictReader(open(root / "data/raw/gov/tax/tax_miaoli_city_20261201.csv", encoding="utf-8")))
pat = re.compile(r"北苗|中苗|南苗|苗北|苗南|苗中")
for r in tax:
    n = r["營業人名稱"]
    if not pat.search(n): continue
    found = [t for t in TERMS if t in n]
    note = next((v for k, v in EXCL.items() if k in n or k in r["營業地址"]), "")
    if not found: note = note or "變體（苗中／苗南），語意不明，僅列參考"
    chain = bool(re.search(r"(股份)?有限公司.+(分公司|門市|營業處|營業所|分店|外送|站|門市部)$", n)) or bool(re.search(r"(店|分行)$", n) and re.search(r"(南苗|北苗)(店|分店|分行)$", n))
    kind = "連鎖分店命名" if chain else "店家自稱"
    if re.search(r"郵局|加油站", n): kind = "地標與機構"
    g, how = geocode(r["營業地址"])
    rows.append(dict(term=found[0] if found else "", name=n, etype=kind, src="財政部稅籍登記（2026-12-01）", addr=r["營業地址"].replace("苗栗縣", ""),
                     industry=r["名稱"], est=r["設立日期"], geo=how, note=note, geometry=g))
# ---------- 2. OSM 地標與機構名稱 ----------
po = gpd.read_file(work, layer="pois").to_crs(3826); po["name"] = po["name"].fillna("")
po = po[po["name"].str.contains("北苗|中苗|南苗")]
SUBZH = {"公車站": "公車站牌", "police": "派出所", "post_office": "郵局", "community_centre": "社區活動中心", "車站": "客運站", "restaurant": "餐飲",
         "公共自行車": "YouBike 站", "hotel": "旅館", "停車場": "停車場", "place_of_worship": "教堂"}
for r in po.itertuples():
    t = next(t for t in TERMS if t in r.name)
    k = "地名站牌" if r.sub == "公車站" and re.fullmatch(r"(北苗|中苗|南苗)站?", r.name) else ("公車站牌（以設施命名）" if r.sub == "公車站" else "地標與機構")
    note = "名稱與里名相同，可能沿用里名" if r.sub == "community_centre" else ""
    rows.append(dict(term=t, name=r.name, etype=k, src="OpenStreetMap（2026-11-29）", addr="", industry=SUBZH.get(r.sub, r.sub), est="",
                     geo="OSM", note=note, geometry=r.geometry))
# ---------- 3. 公有市場（生活圈錨點） ----------
ck = gpd.read_file(work, layer="life_cook").to_crs(3826)
for r in ck[ck["name"].str.contains("北苗|中苗|南苗")].itertuples():
    rows.append(dict(term=next(t for t in TERMS if t in r.name), name=r.name, etype="市場", src=r.src, addr=r.addr, industry=r.ltype, est="", geo=r.geo, note="", geometry=r.geometry))
E = gpd.GeoDataFrame(rows, crs=3826)
# ---------- 定位自檢 ----------
# (1) 地址所載的里 vs 點落入的里；(2) 與 OSM 同名地物的距離；(3) 定位方式為近似或中位點者列為需檢查
vil0 = gpd.read_file(work, layer="villages").to_crs(3826)[["VILLNAME", "geometry"]]
osm_all = gpd.read_file(work, layer="pois").to_crs(3826); osm_all["name"] = osm_all["name"].fillna("")
def qc(r):
    if r.geometry is None: return ""
    out = []
    m = re.search(r"([^\s市]{1,2}里)", re.sub(r"^苗栗市", "", r.addr or ""))
    if m and r.src.startswith("財政部"):
        hit = vil0[vil0.contains(r.geometry)]
        got = hit.VILLNAME.iloc[0] if len(hit) else "市界外"
        if got != m.group(1):
            d = vil0[vil0.VILLNAME == m.group(1)].distance(r.geometry)
            out.append(f"地址為{m.group(1)}、點落在{got}（距該里 {d.min():.0f} m）" if len(d) else f"點落在{got}")
    if not r.src.startswith("OpenStreetMap"):
        key = re.sub(r"^(中華郵政股份有限公司|台灣中油股份有限公司油品行銷事業部竹苗營業處|苗栗)", "", r["name"])[:6]
        o = osm_all[osm_all["name"].str.contains(re.escape(key[-4:])) & osm_all["name"].str.contains(r.term or "~")] if r.term else osm_all.iloc[0:0]
        o = o[o["sub"] != "公車站"]
        if len(o):
            d = o.distance(r.geometry).min()
            if d > 120: out.append(f"與 OSM 同名地物相距 {d:.0f} m")
    if r.geo.startswith("街巷中位點"): out.append("僅定位到街道")
    return "；".join(out)
E["qc"] = E.apply(qc, axis=1)
# ---------- 去重 ----------
def core(n):
    for _ in range(3): n = re.sub(r"^(中華郵政股份有限公司|台灣中油股份有限公司油品行銷事業部竹苗營業處|苗栗市|苗栗縣|苗栗)", "", n)
    return re.sub(r"(公有零售市場|市場|站)$", "", n)
E["used"] = np.where((E.note == "") | E.note.str.startswith("名稱與里名"), "是", "否")
E.loc[E.note.str.startswith("名稱與里名"), "used"] = "否"
E.loc[E.geometry.isna(), ["used"]] = "否"
E = E.reset_index(drop=True)
prio = {"市場": 0, "店家自稱": 1, "連鎖分店命名": 1, "地標與機構": 2, "地名站牌": 3, "公車站牌（以設施命名）": 4}
E["p"] = E.etype.map(prio); E = E.sort_values(["p", "src"]).reset_index(drop=True)
for i, r in E.iterrows():
    if r.used != "是" or r.geometry is None: continue
    prev = E.iloc[:i]; prev = prev[(prev.used == "是") & prev.geometry.notna()]
    if not len(prev): continue
    d = prev.distance(r.geometry)
    same = prev[(d < 400) & prev["name"].map(core).eq(core(r["name"]))]
    if r.etype == "公車站牌（以設施命名）":   # 以設施命名的站牌，若 400 m 內已有同名設施、市場或同名站牌，視為同一證據
        base = re.sub(r"站$", "", r["name"])
        same = prev[(d < 800) & (prev["name"].str.contains(re.escape(base)) | prev["name"].map(core).eq(core(r["name"])) )]
    if "市場" in r["name"] and r.etype != "市場":   # 以市場命名的站牌、停車場：與該市場為同一證據
        same = prev[(d < 400) & (prev.etype == "市場") & (prev.term == r.term)]
    if r.etype == "地名站牌": same = prev[(d < 250) & (prev.etype == "地名站牌") & (prev.term == r.term)]
    if len(same):
        E.loc[i, "used"] = "否"; E.loc[i, "note"] = f"與「{same.iloc[d[same.index].argmin()]['name']}」為同一證據"
E = E[E.geometry.isna() | E.within(city.buffer(30)) | (E.used == "否")].copy()
E["eid"] = [f"SM{i:03d}" for i in range(len(E))]
E["est_year"] = E.est.map(lambda s: str(int(s[:-4]) + 1911) if s and s[:-4].isdigit() else "")
U = E[E.used == "是"].copy()
print(pd.crosstab(U.term, U.etype, margins=True).to_string())
# ---------- 4. 密度面與機率面 ----------
R = 20; x0, y0, x1, y1 = city.bounds; x0 -= 200; y1 += 200
W = int((x1 + 200 - x0) / R); H = int((y1 - (y0 - 200)) / R)
T = from_origin(x0, y1, R, R)
xs = x0 + (np.arange(W) + .5) * R; ys = y1 - (np.arange(H) + .5) * R
XX, YY = np.meshgrid(xs, ys)
inside = rf.rasterize([(city, 1)], out_shape=(H, W), transform=T).astype(bool)
vil = gpd.read_file(work, layer="villages").to_crs(3826)
vil["pd"] = vil["pop"] / vil.geometry.area
popr = rf.rasterize([(g, v) for g, v in zip(vil.geometry, vil.pd)], out_shape=(H, W), transform=T, dtype="float64") * R * R
vid = rf.rasterize([(g, i + 1) for i, g in enumerate(vil.geometry)], out_shape=(H, W), transform=T, dtype="int32")
WT = {"市場": 1.0, "店家自稱": 1.0, "連鎖分店命名": 1.0, "地標與機構": 1.0, "地名站牌": 1.0, "公車站牌（以設施命名）": 1.0}
def kde(pts, h):
    f = np.zeros((H, W))
    for p in pts: f += np.exp(-((XX - p.x) ** 2 + (YY - p.y) ** 2) / (2 * h * h))
    return f / (2 * np.pi * h * h)
def mindist(pts):
    d = np.full((H, W), np.inf)
    for p in pts: d = np.minimum(d, np.hypot(XX - p.x, YY - p.y))
    return d
def analyse(h):
    F = {t: kde(list(U[U.term == t].geometry), h) for t in TERMS}
    S = sum(F.values()) + 1e-30
    P = {t: F[t] / S for t in TERMS}
    sup = (mindist(list(U.geometry)) <= 2 * h) & inside
    return F, P, sup
def polys(mask):
    out = [shape(g) for g, v in rf.shapes(mask.astype("uint8"), mask=mask, transform=T) if v == 1]
    if not out: return None
    g = unary_union(out).buffer(25).buffer(-25).simplify(8).intersection(city)
    return g if not g.is_empty else None
def hdr(f, q=.8):
    v = np.where(inside, f, 0); s = np.sort(v.ravel())[::-1]; c = np.cumsum(s) / s.sum()
    return v >= s[np.searchsorted(c, q)]
zones, summ = [], {"bandwidth_m": 350, "terms": {}, "sensitivity": {}, "villages": []}
for h in (250, 350, 500):
    F, P, sup = analyse(h)
    res = {}
    for t in TERMS:
        core_m = sup & (P[t] >= .7); lean = sup & (P[t] >= .5) & (P[t] < .7); hd = hdr(F[t])
        res[t] = dict(core_km2=round(core_m.sum() * R * R / 1e6, 2), core_pop=int(popr[core_m].sum()), hdr80_km2=round(hd.sum() * R * R / 1e6, 2), hdr80_pop=int(popr[hd].sum()))
        if h == 350:
            for lvl, m, tag in (("核心（P≥0.7）", core_m, "core"), ("傾向（0.5≤P<0.7）", lean, "lean"), ("主要範圍（含 80% 密度）", hd, "hdr80")):
                g = polys(m)
                if g is not None: zones.append(dict(zid=f"{tag}-{t}", term=t, level=lvl, zk=tag, area_km2=round(g.area / 1e6, 2), pop=int(popr[m].sum()), geometry=g))
    mixm = sup & (np.maximum.reduce([P[t] for t in TERMS]) < .5)
    res["交界"] = dict(core_km2=round(mixm.sum() * R * R / 1e6, 2), core_pop=int(popr[mixm].sum()))
    if h == 350:
        g = polys(mixm)
        if g is not None: zones.append(dict(zid="mix", term="交界", level="交界帶（三者皆未過半）", zk="mix", area_km2=round(g.area / 1e6, 2), pop=int(popr[mixm].sum()), geometry=g))
        # 每里：各區核心＋傾向占該里人口比例
        for i, v in vil.iterrows():
            m = (vid == i + 1)
            if not m.any(): continue
            tot = popr[m].sum(); d = {"village": v.VILLNAME, "pop": int(v["pop"])}
            for t in TERMS: d[t] = round(float(popr[m & sup & (P[t] >= .5)].sum() / tot * 100), 1)
            d["交界"] = round(float(popr[m & mixm].sum() / tot * 100), 1)
            d["未涵蓋"] = max(0.0, round(100 - d["北苗"] - d["中苗"] - d["南苗"] - d["交界"], 1))
            summ["villages"].append(d)
        np.savez_compressed("/tmp/sanmiao_p.npz", **{t: P[t].astype("float32") for t in TERMS}, sup=sup, x0=x0, y1=y1, R=R)
    summ["sensitivity"][str(h)] = res
summ["terms"] = summ["sensitivity"]["350"]
for t in TERMS:
    u = U[U.term == t]; summ["terms"][t]["n"] = int(len(u)); summ["terms"][t]["by_kind"] = u.etype.value_counts().to_dict()
    c = u.geometry; summ["terms"][t]["centroid"] = list(gpd.GeoSeries([Point(c.x.mean(), c.y.mean())], crs=3826).to_crs(4326).iloc[0].coords[0])
summ["n_used"] = int(len(U)); summ["n_all"] = int(len(E)); summ["generated"] = "2026-12-01（Asia/Taipei, UTC+8）"
summ["villages"].sort(key=lambda d: -max(d["北苗"], d["中苗"], d["南苗"]))
Z = gpd.GeoDataFrame(zones, crs=3826)
# ---------- 輸出 ----------
E["status"] = ""; E = E.drop(columns=["p", "est"])
E[E.geometry.notna()].to_file(work, layer="sanmiao_evidence", driver="GPKG", engine="pyogrio")
Z.to_file(work, layer="sanmiao_zone", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
E.drop(columns="geometry").to_csv(root / "data/clean/sanmiao_evidence_20261201.csv", index=False, encoding="utf-8-sig")
tmpj = Path("/tmp/sanmiao_summary.json"); tmpj.write_text(json.dumps(summ, ensure_ascii=False, indent=1)); shutil.copyfile(tmpj, root / "web/data/sanmiao_summary.json")
print(json.dumps(summ["terms"], ensure_ascii=False)); print({h: {t: (v["core_km2"], v.get("hdr80_km2")) for t, v in r.items()} for h, r in summ["sensitivity"].items()})
print(pd.DataFrame(summ["villages"]).to_string())
print(E[["eid", "term", "used", "name", "addr", "geo", "qc"]].to_string())
