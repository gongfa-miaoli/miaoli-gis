#!/usr/bin/env python3
"""在地生活圈設施分類：信仰祭祀、自煮採買、外食、便利即食四個向度。
學理：
  信仰祭祀——林美容祭祀圈／信仰圈：祭祀圈為地方人群義務性的共同祭祀組織，層級為角頭、庄、聯庄；
            信仰圈為更大範圍的志願性宗教組織。土地公廟為角頭／庄的基層祭祀單位與聚落指標。
  飲食環境——CDC 修正零售食物環境指數（mRFEI）：超市、生鮮零售為「較健康」，速食與便利商店為「較不健康」；
            臺灣脈絡下傳統市場、黃昏市場為自煮生鮮採買的核心通路。
  生活機能——Moreno 15 分鐘城市六項功能（居住、工作、採買、照護、學習、休閒）。
資料：OSM（2026-11-29）、內政部全國宗教資訊系統寺廟資料（主祀神祇、座標）、經濟部零售市場基本資料、連鎖品牌門市資料；
      地址以苗栗縣門牌座標（115 年上半年）定位。
用法：python -I scripts/16_life_pois.py
"""
import re, shutil, warnings
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/life.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = gpd.read_file(work, layer="boundary").to_crs(3826).union_all() if hasattr(gpd.GeoSeries, "union_all") else gpd.read_file(work, layer="boundary").to_crs(3826).unary_union
FW = str.maketrans("０１２３４５６７８９―爲", "0123456789-為")
# ---------- 門牌定位 ----------
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")   # 原檔為 Big5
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
rows = []
# ---------- 補充清單（市場、全聯、速食） ----------
sup = pd.read_csv(root / "data/clean/life_supplement_20261201.csv", dtype=str).fillna("")
for r in sup.itertuples():
    g, how = geocode(r.address)
    rows.append(dict(layer=r.layer, ltype=r.type, brand=r.brand, name=r.name, addr="苗栗市" + r.address, src=r.src, url=r.url, geo=how, deity="", geometry=g))
# ---------- 寺廟登記 ----------
tp = pd.read_csv(root / "data/raw/gov/religion/temples_miaoli_city_20261201.csv", dtype=str).fillna("")
BIG = {"苗栗縣城隍廟", "祠廟文昌祠", "天后宮", "苗栗義民廟", "財團法人台灣省苗栗縣玉清宮財團"}
def temple_type(name, deity, rel):
    if rel == "佛教": return "佛教寺院、道場"
    if "福德" in deity or re.search("福德|土地|伯公", name): return "土地公廟（角頭／庄）"
    if name in BIG: return "街市大廟（區域信仰中心）"
    return "地方公廟（登記寺廟）"
for r in tp.itertuples():
    if not r.WGS84X: continue
    p = gpd.GeoSeries([Point(float(r.WGS84X), float(r.WGS84Y))], crs=4326).to_crs(3826).iloc[0]
    rows.append(dict(layer="life_faith", ltype=temple_type(r.寺廟名稱, r.主祀神祇, r.教別), brand="", name=re.sub(r"^財團法人(台灣省|臺灣省)?(苗栗縣)?(苗栗市)?|財團$", "", r.寺廟名稱),
                     addr="苗栗市" + r.地址, src="內政部全國宗教資訊系統（寺廟登記）", url="https://data.gov.tw/dataset/8203", geo="登記座標", deity=r.主祀神祇, geometry=p))
# ---------- OSM ----------
po = gpd.read_file(work, layer="pois").to_crs(3826); po["name"] = po["name"].fillna("")
def osm_class(r):
    n, s = r["name"], r["sub"] or ""
    if s == "place_of_worship":
        if re.search("教會|福音|基督|天主|喜信", n): return "life_faith", "基督宗教教會", ""
        if re.search("寺|精舍|道場|講堂|淨苑|佛", n): return "life_faith", "佛教寺院、道場", ""
        if re.search("創價", n): return "life_faith", "其他宗教團體", ""
        if re.search("福德|土地|伯公", n): return "life_faith", "土地公廟（角頭／庄）", ""
        if re.search("石爺|石母|樹爺|有應|萬善|將軍", n): return "life_faith", "自然崇拜與厲祀（石爺、樹爺、有應公）", ""
        if not n: return "life_faith", "未具名小廟或神壇", ""
        return "life_faith", "宮廟（未登記）", ""
    if s == "marketplace":
        if "夜市" in n: return "life_eatout", "夜市", ""
        if "黃昏" in n: return "life_cook", "黃昏市場", ""
        return "life_cook", "傳統市場（公有）", ""          # 高架橋商場：經濟部零售市場基本資料列為公有早市
    if s in ("supermarket",):
        if "全聯" in n: return "life_cook", "連鎖超市", "全聯"
        if "家樂福" in n: return "life_cook", "量販店與大型超市", "家樂福"
        if "美廉社" in n: return "life_cook", "社區型小超市", "美廉社"
        if "寶雅" in n: return None
        return "life_cook", "連鎖超市", ""
    if s in ("greengrocer", "butcher", "seafood"): return "life_cook", "生鮮專賣", ""
    if s == "fast_food":
        for b in ["麥當勞", "肯德基", "漢堡王", "摩斯", "達美樂", "必勝客", "Subway", "拿坡里", "頂呱呱"]:
            if b in n: return "life_eatout", "國際連鎖速食" if b not in ("拿坡里", "頂呱呱") else "本土連鎖速食與早餐", b
        return "life_eatout", "本土連鎖速食與早餐", n if re.search("八方雲集|弘爺|一口香|拉亞|麥味登|美而美", n) else ""
    if s == "restaurant": return "life_eatout", "餐廳", ""
    if s in ("cafe",): return "life_eatout", "咖啡館", ""
    if s in ("beverages", "bubble_tea"): return "life_eatout", "飲料店", ""
    if s in ("pastry", "bakery"): return "life_eatout", "烘焙點心", ""
    if s == "convenience":
        if "蝦皮" in n: return None
        b = next((k for k, v in {"7-ELEVEN": "7-Eleven|7-ELEVEN|7-11", "全家": "全家", "萊爾富": "萊爾富", "OK": "OK"}.items() if re.search(v, n)), "")
        return "life_convenience", "便利商店", b
    return None
for r in po.itertuples():
    c = osm_class(r._asdict() | {"sub": r.sub})
    if not c: continue
    lay, typ, brand = c
    rows.append(dict(layer=lay, ltype=typ, brand=brand, name=r.name or typ, addr="", src="OpenStreetMap", url=f"https://www.openstreetmap.org/node/{str(r.osm_id).replace('.0','')}", geo="OSM", deity="", geometry=r.geometry))
G = gpd.GeoDataFrame(rows, crs=3826)
G = G[G.geometry.notna()].copy()
# ---------- 去重：權威來源優先（補充清單、寺廟登記），OSM 在 80 m（寺廟 60 m）內同類同品牌者併入 ----------
G["prio"] = G.src.map(lambda s: 0 if s != "OpenStreetMap" else 1); G = G.sort_values("prio").reset_index(drop=True)
keep = np.ones(len(G), bool); G["osm_match"] = ""
auth = G[G.prio == 0]
for i, r in G[G.prio == 1].iterrows():
    same = auth[(auth.layer == r.layer)]
    if r.layer == "life_faith":
        cand = same[same.distance(r.geometry) < 60]
        cand = cand[cand.ltype.str[:3] == r["ltype"][:3]] if len(cand) else cand
        nm = r["name"]
        if len(cand) == 0 and nm and nm != r["ltype"]:
            key4 = re.sub(r"[（(].*", "", nm)[:4]
            cand = same[(same.distance(r.geometry) < 200) & same["name"].str.contains(re.escape(key4))]
    else:
        cand = same[(same.distance(r.geometry) < 150) & ((same.brand == r["brand"]) & (same.brand != "") | (same.ltype == r["ltype"]))]
    if len(cand):
        keep[i] = False; j = cand.distance(r.geometry).idxmin()
        G.loc[j, "osm_match"] = (G.loc[j, "osm_match"] + " " + r.url.split("/")[-1]).strip()
        if G.loc[j, "ltype"] == "地方公廟（登記寺廟）" and r["ltype"] == "土地公廟（角頭／庄）": G.loc[j, "ltype"] = r["ltype"]
G = G[keep].copy()
G = G[G.within(city.buffer(50))].copy()
MRFEI = {"傳統市場（公有）": "較健康", "傳統市場（民有）": "較健康", "傳統市場（攤販集中場）": "較健康", "黃昏市場": "較健康", "連鎖超市": "較健康",
         "量販店與大型超市": "較健康", "社區型小超市": "較健康", "生鮮專賣": "較健康", "國際連鎖速食": "較不健康", "本土連鎖速食與早餐": "較不健康", "便利商店": "較不健康"}
G["mrfei"] = G["ltype"].map(MRFEI).fillna("")
DIM = {"life_faith": "信仰祭祀", "life_cook": "自煮採買", "life_eatout": "外食", "life_convenience": "便利即食"}
G["dim"] = G.layer.map(DIM); G["status"] = ""; G["note"] = ""
for lay, g in G.groupby("layer"):
    g = g.reset_index(drop=True).copy(); g["lid"] = [f"{lay[5:8].upper()}{i:03d}" for i in range(len(g))]
    g.drop(columns=["layer", "prio"]).to_file(work, layer=lay, driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
print(G.groupby(["dim", "ltype"]).size().to_string())
print("\n定位方式：", G.geo.value_counts().to_dict())
print("mRFEI：", G.mrfei.value_counts().to_dict()); print("全聯：", "、".join(G[G.brand == "全聯"]["name"]), "｜國際連鎖速食：", "、".join(G[G["ltype"] == "國際連鎖速食"]["name"]))
