"""苗栗市門牌／地名定位共用模組（18、19 號腳本使用）。2026-12-01 建立（Asia/Taipei, UTC+8）。"""
import re, shutil, csv
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point
from shapely.ops import unary_union, nearest_points
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/gc_work.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = gpd.read_file(work, layer="boundary").to_crs(3826).geometry.iloc[0]
FW = str.maketrans("０１２３４５６７８９―爲庒", "0123456789-為庄")
# ---------- 門牌 ----------
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")
dp = dp[dp["鄉鎮市區代碼"] == "1000501"].copy()
dp["road"] = dp["街、路段"].fillna("").str.translate(FW)
dp["lane"] = dp["巷"].fillna("").str.translate(FW).str.replace("巷", "")
dp["alley"] = dp["弄"].fillna("").str.translate(FW).str.replace("弄", "")
dp["num"] = dp["號"].fillna("").str.translate(FW).str.extract(r"^(\d+)")[0]
dp["lin"] = pd.to_numeric(dp["鄰"].fillna("").str.translate(FW).str.extract(r"(\d+)")[0], errors="coerce")
dp["vil"] = dp["村里"].fillna("")
dp["area"] = dp["地區"].fillna("").str.translate(FW).str.strip()
dp["sub"] = dp["號"].fillna("").str.translate(FW).str.extract(r"^\d+之(\d+)")[0].fillna("")
AREAS = sorted({a for a in dp.area.unique() if len(a) >= 2}, key=len, reverse=True)
dp["x"] = dp["橫座標"].astype(float); dp["y"] = dp["縱座標"].astype(float)
ROADS = sorted(set(dp.road) - {""}, key=len, reverse=True)
CN = {"一": "1", "二": "2", "三": "3", "四": "4", "五": "5"}
def norm_road(s):  # 「復興路三段」「復興路3段」統一
    return re.sub(r"(\d)段", lambda m: {v: k for k, v in CN.items()}[m.group(1)] + "段", s)
def door(road, lane="", num=None, alley=""):
    s = dp[dp.road == road]
    if lane: s = s[s.lane == lane]
    else: s = s[s.lane == ""]
    if alley: s2 = s[s.alley == alley]; s = s2 if len(s2) else s
    if num:
        h = s[s.num == num]
        if len(h): return Point(h.x.mean(), h.y.mean()), "門牌", "高"
        n = int(num); nn = pd.to_numeric(s.num, errors="coerce"); c = s[nn.notna() & ((nn - n).abs() <= 20)]
        if len(c):
            cn = pd.to_numeric(c.num); side = c[(cn % 2) == (n % 2)]; c = side if len(side) else c
            k = (pd.to_numeric(c.num) - n).abs().idxmin(); return Point(dp.loc[k, "x"], dp.loc[k, "y"]), f"門牌近似（{dp.loc[k,'num']}號）", "高"
    if lane and len(s): return Point(s.x.median(), s.y.median()), "巷中位點", "中"
    return None, "", ""
# ---------- 道路幾何 ----------
rd = gpd.read_file(work, layer="roads").to_crs(3826); rd = rd[rd["name"].notna()]
rd["name"] = rd["name"].str.translate(FW)
RG = {n: unary_union(g.geometry.values) for n, g in rd.groupby("name")}
def road_geom(name):
    if name in RG: return RG[name]
    c = [k for k in RG if k.startswith(name) or name.startswith(k)]
    return unary_union([RG[k] for k in c]) if c else None
def inter(a, b):
    ga, gb = road_geom(a), road_geom(b)
    if ga is None or gb is None: return None
    i = ga.intersection(gb)
    if i.is_empty:
        if ga.distance(gb) < 40: return nearest_points(ga, gb)[0]
        return None
    return i.centroid if i.geom_type != "Point" else i
# ---------- 地名索引 ----------
gz = []
osm = gpd.read_file(root / "data/clean/osm_named_20261201.gpkg")
for r in osm.itertuples():
    if r.olayer == "lines" and isinstance(r.highway, str): continue
    gz.append((str(r.name).translate(FW), r.geometry, "OSM"))
for L in ["life_faith", "life_cook", "life_eatout", "life_convenience"]:
    for r in gpd.read_file(work, layer=L).to_crs(3826).itertuples(): gz.append((r.name, r.geometry, "生活圈設施"))
TAX = list(csv.DictReader(open(root / "data/raw/gov/tax/tax_miaoli_city_20261201.csv", encoding="utf-8")))
def taxname(n): return re.sub(r"(股份)?有限公司|企業社|商行|工作室|實業社|行號$", "", n)
GZ = pd.DataFrame(gz, columns=["name", "geometry", "src"]); GZ = GZ[~GZ.name.isin(["苗栗市", "苗栗", "苗栗縣"]) & (GZ.name.str.len() >= 2)]
STOPW = r"(前方|前|旁邊|旁|後方|後|對面|口|往北|往南|北向|南向|東向|西向|入口|上方|下方|內|全線|一帶)$"
def clean(s):
    s = s.translate(FW)
    s = re.sub(r"[（(][^）)]*[）)]", "", s); s = re.sub(r"\s+", "", s)
    s = re.sub(r"(星期|週)[一二三四五六日、]+.*$", "", s)
    return s
SWAP = {"路": "街", "街": "路"}
def parse_addr(s):
    """回傳 (road, lane, alley, num) 或 None；路／街字尾誤植時（例：新東路353巷→新東街）以門牌既有路名校正"""
    s2 = norm_road(s)
    m0 = re.match(r"^(\D{1,4}?)(路|街)(?=\d|$)", s2)
    if m0 and m0.group(0) not in ROADS and (m0.group(1) + SWAP[m0.group(2)]) in ROADS:
        s2 = m0.group(1) + SWAP[m0.group(2)] + s2[len(m0.group(0)):]
    for road in ROADS:
        if s2.startswith(road):
            rest = s2[len(road):]
            m = re.match(r"^(\d+)巷(?:(\d+)弄)?(?:(\d+)(?:之\d+|-\d+)?號)?|^(\d+)(?:之\d+|-\d+)?號", rest)
            if m:
                if m.group(4): return road, "", "", m.group(4)
                return road, m.group(1), m.group(2) or "", m.group(3)
            return road, "", "", None
    return None
def geo_one(raw):
    s = clean(raw)
    # 里＋鄰
    m = re.match(r"^(\D{1,2}?)里?(\d+)[-~、至]?(\d+)?鄰", s)
    if m:
        v = m.group(1) + "里"; a = int(m.group(2)); b = int(m.group(3) or a)
        c = dp[(dp.vil == v) & dp.lin.between(min(a, b), max(a, b))]
        if len(c): return Point(c.x.median(), c.y.median()), "里鄰門牌中位點", "中", []
    # 聚落（門牌「地區」欄，如松園、三山、龍岡、大坑、賞翠）：有號碼取該號，否則取聚落門牌中位點
    s_ = s.replace(" ", "")
    ar = next((a for a in AREAS if s_.startswith(a)), None)
    if ar and not re.search(r"(路|街|道)\d|國小|國中|祠|宮|廟|公路|學校", s_):
        mm = re.search(r"(\d+)(?:[-之](\d+))?號?", s_[s_.find(ar) + len(ar):])
        c = dp[dp.area == ar]
        if mm:
            h = c[(c.num == mm.group(1)) & ((c["sub"] == (mm.group(2) or "")) if mm.group(2) else True)]
            if len(h): return Point(h.x.mean(), h.y.mean()), f"聚落門牌（{ar}）", "高", []
        if len(c): return Point(c.x.median(), c.y.median()), f"聚落門牌中位點（{ar}）", "中", []
    mb = re.fullmatch(r"(\d+)(?:[-之](\d+))?號?", s_)
    if mb:   # 只有號碼（鄉間門牌省略聚落名）：同號門牌全部列為候選，取最接近前後站者
        c = dp[(dp.road == "") & (dp.num == mb.group(1)) & ((dp["sub"] == (mb.group(2) or "")) if mb.group(2) else True)]
        if len(c): return None, "候選", "", [(Point(x, y), f"鄉間門牌候選（{a}{mb.group(0)}）") for x, y, a in zip(c.x, c.y, c.area)]
    pa = parse_addr(s)
    if pa:
        road, lane, alley, num = pa
        if lane or num:
            p, how, conf = door(road, lane, num, alley)
            if p is not None: return p, how, conf, []
        # A路B街／A路與B路口
        rest = norm_road(s)[len(road):]
        rest = re.sub(STOPW, "", re.sub(r"^(與|和|、|&)", "", rest))
        other = next((r2 for r2 in ROADS if rest.startswith(r2)), None) or (rest if re.search(r"(路|街)$", rest) else None)
        if other:
            p = inter(road, other)
            if p is not None: return p, "路口", "中", []
        return None, "僅路名", "", [road]
    # 地名索引
    key = re.sub(STOPW, "", s)
    key = re.sub(r"^(中正路|中山路|中華路|為公路|國華路|至公路|英才路|府前路|自治路|民族路)", "", key) if len(key) > 5 else key
    cands = []
    if len(key) >= 2:
        hit = GZ[GZ.name.str.contains(re.escape(key), regex=True) | GZ.name.map(lambda n: len(n) >= 3 and n in key)]
        cands += [(r.geometry, f"地名索引（{r.src}：{r.name}）") for r in hit.itertuples()]
        tx = [t for t in TAX if key in t["營業人名稱"] or (len(taxname(t["營業人名稱"])) >= 3 and taxname(t["營業人名稱"]) in key)]
        for t in tx[:6]:
            a = re.sub(r"^苗栗縣苗栗市", "", t["營業地址"].translate(FW)); a = re.sub(r"^\D{1,3}里", "", a); a = re.sub(r"^\d+鄰", "", a)
            pa2 = parse_addr(a)
            if pa2 and (pa2[1] or pa2[3]):
                p, how, conf = door(pa2[0], pa2[1], pa2[3], pa2[2])
                if p is not None: cands.append((p, f"地名索引（稅籍：{t['營業人名稱']}）"))
    if cands: return None, "候選", "", cands
    # 路名包含於字串中（例「往經國路→玉清路211號」已在上面處理）
    r2 = next((r for r in ROADS if r in norm_road(s)), None)
    if r2: return None, "僅路名", "", [r2]
    return None, "未定位", "", []
