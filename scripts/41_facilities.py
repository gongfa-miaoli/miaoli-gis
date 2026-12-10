"""41 生活設施與公共服務：依使用者取捨結果拆成細類圖資（2026-12-10 16:10，Asia/Taipei，UTC+8）

輸入：data/raw/curation/facility_picks_20261210.json（使用者在取捨頁勾「要」的 571 處）
      web/data/attrs/life_faith.json、life_convenience.json、life_cook.json（既有研究繪製資料，作為基底）
規則（使用者 2026-12-10 15:54）：
- 幼兒園、公園、餐飲這批不要（已在取捨頁標記）。
- 宮廟拆出土地公與教會：以既有「信仰祭祀」為基底，取捨結果中基底沒有的補進來。
- 市場補上北苗市場：以既有「日常採買」的市場為基底，加上取捨結果的農會與市場。
- 取捨結果裡的 YouBike（OSM）與 TDX 站點重複，不另建。
合併去重：40 公尺內且名稱相近（相似度 ≥ 0.5 或互相包含）視為同一處，保留基底那筆。
輸出：gpkg 圖層 fac_*；web/data/attrs/fac_*.json；data/analysis/facilities_report.json
"""
import json, re, shutil
from pathlib import Path
from difflib import SequenceMatcher
import pandas as pd, geopandas as gpd

root = Path(__file__).resolve().parent.parent
picks = json.load(open(root / "data/raw/curation/facility_picks_20261210.json", encoding="utf-8"))["rows"]
A = lambda n: json.load(open(root / f"web/data/attrs/{n}.json", encoding="utf-8"))

def faith_type(n):
    if re.search(r"福德|土地公|伯公", n): return "土地公"
    if re.search(r"教會|天主堂|基督|福音|聚會所|禮拜堂", n): return "教會"
    return "宮廟與寺院"
FAITH_LT = {"土地公廟（角頭／庄）": "土地公", "基督宗教教會": "教會"}

LAYERS = {   # id: (名稱, 細類集合, 說明)
    "fac_medical": ("醫療院所與藥局", {"醫療院所", "藥局"}, "醫院、診所與藥局"),
    "fac_toilet": ("公共廁所", {"公共廁所"}, "公共廁所（含 OSM 未具名者，使用者確認保留）"),
    "fac_school": ("學校與圖書館", {"學校", "圖書館"}, "國中小、高中職、大專與圖書館"),
    "fac_gov": ("政府機關與公用服務", {"政府機關", "警察消防", "郵局", "公用事業"}, "機關、警察消防、郵局、水電營業處"),
    "fac_community": ("社區活動中心", {"社區活動中心"}, "各里社區活動中心"),
    "fac_culture": ("文化場館", {"文化場館"}, "博物館、展覽與表演場地、景點"),
    "fac_bus": ("公車站", {"公車站"}, "公車與客運站牌"),
    "fac_station": ("車站與交流道", {"火車站", "客運站", "交通設施"}, "火車站、客運站與交流道"),
    "fac_parking": ("停車場", {"停車場"}, "有名稱的停車場"),
    "fac_bank": ("金融機構", {"金融"}, "銀行與信用合作社"),
    "fac_fuel": ("加油站", {"加油站"}, "加油站"),
    "fac_lodging": ("旅宿", {"旅宿"}, "旅館、飯店與民宿"),
}
rows = []
def add(layer, name, typ, src, lon, lat, extra=None):
    rows.append({"layer": layer, "name": name, "類型": typ, "來源": src, "lon": lon, "lat": lat, **(extra or {})})
SRC = lambda r: "國土署地標" if r["id"].startswith("N") else ("OSM＋國土署" if r["m"] == "兩邊都有" else "OpenStreetMap")
for r in picks:
    c = r["c"]
    for lid, (nm, cs, _) in LAYERS.items():
        if c in cs: add(lid, r["n"], c, SRC(r), r["x"], r["y"], {"里": r["v"], "地址": r["a"]})

# ---------- 信仰：既有信仰祭祀為基底，補上取捨結果 ----------
base_f = [{"name": x["name"], "類型": FAITH_LT.get(x["ltype"], "宮廟與寺院"), "細分": x["ltype"], "主祀": x.get("deity") or "", "來源": x["src"], "lon": x["lon"], "lat": x["lat"]} for x in A("life_faith")]
# ---------- 採買：既有日常採買（市場、超市）＋便利商店為基底 ----------
base_m = [{"name": x["name"], "類型": "傳統市場" if "市場" in x["ltype"] else ("超市" if "超市" in x["ltype"] or "量販" in x["ltype"] or "生鮮" in x["ltype"] else x["ltype"]), "細分": x["ltype"], "來源": x["src"], "lon": x["lon"], "lat": x["lat"]} for x in A("life_cook")]
base_c = [{"name": x["name"], "類型": "便利商店", "細分": x.get("brand") or "", "來源": x["src"], "lon": x["lon"], "lat": x["lat"]} for x in A("life_convenience")]

g = lambda L: gpd.GeoDataFrame(L, geometry=gpd.points_from_xy([x["lon"] for x in L], [x["lat"] for x in L]), crs=4326).to_crs(3826)
norm = lambda s: re.sub(r"[\s（）()\-－]|苗栗縣|苗栗市|苗栗", "", s or "")
def same(a, b):
    x, y = norm(a), norm(b)
    return bool(x and y and (x in y or y in x or SequenceMatcher(None, x, y).ratio() >= .5))
def merge(base, extra, dist=40):
    B = g(base) if base else None; out = list(base); added = 0
    for e in extra:
        p = gpd.GeoSeries(gpd.points_from_xy([e["lon"]], [e["lat"]]), crs=4326).to_crs(3826).iloc[0]
        dup = B is not None and any(B.geometry.iloc[i].distance(p) <= dist and same(base[i]["name"], e["name"]) for i in range(len(base)))
        if not dup: out.append(e); added += 1
    return out, added

faith_extra = [{"name": r["n"], "類型": faith_type(r["n"]), "細分": "", "主祀": "", "來源": SRC(r), "lon": r["x"], "lat": r["y"]} for r in picks if r["c"] == "宮廟與教會"]
faith, fa = merge(base_f, faith_extra)
for f in faith: f["類型"] = faith_type(f["name"]) if f["類型"] == "宮廟與寺院" and faith_type(f["name"]) != "宮廟與寺院" else f["類型"]
mk_extra = [{"name": r["n"], "類型": "農會" if "農會" in r["n"] else "傳統市場", "細分": "", "來源": SRC(r), "lon": r["x"], "lat": r["y"]} for r in picks if r["c"] == "農會與市場"]
mk_extra += [{"name": r["n"], "類型": "超市", "細分": "", "來源": SRC(r), "lon": r["x"], "lat": r["y"]} for r in picks if r["c"] == "便利商店與超市" and not re.search(r"7-?ELEVEN|7-11|全家|萊爾富|OK|統一超商|便利", r["n"], re.I)]
def mtype(n, t):
    if "夜市" in n: return "夜市"
    if "商場" in n: return "商場"
    if re.search(r"寶雅|蝦皮", n): return "其他零售"
    return t
for e in mk_extra: e["類型"] = mtype(e["name"], e["類型"])
market, ma = merge(base_m, mk_extra)
cv_extra = [{"name": r["n"], "類型": "便利商店", "細分": "", "來源": SRC(r), "lon": r["x"], "lat": r["y"]} for r in picks if r["c"] == "便利商店與超市" and re.search(r"7-?ELEVEN|7-11|全家|萊爾富|OK|統一超商|便利", r["n"], re.I)]
conv, ca = merge(base_c, cv_extra)
for f in faith: add({"土地公": "fac_tudigong", "教會": "fac_church"}.get(f["類型"], "fac_temple"), f["name"], f["類型"], f["來源"], f["lon"], f["lat"], {"細分": f["細分"], "主祀": f["主祀"]})
for f in market: add("fac_market", f["name"], f["類型"], f["來源"], f["lon"], f["lat"], {"細分": f["細分"]})
for f in conv: add("fac_conv", f["name"], f["類型"], f["來源"], f["lon"], f["lat"], {"品牌": f["細分"]})

D = pd.DataFrame(rows)
work = Path("/tmp/fac.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = gpd.read_file(work, layer="boundary").to_crs(4326).union_all()
G = gpd.GeoDataFrame(D, geometry=gpd.points_from_xy(D.lon, D.lat), crs=4326)
G = G[G.within(city.buffer(0.0005))].copy()
rep = {"時間": pd.Timestamp.now(tz="Asia/Taipei").strftime("%Y-%m-%d %H:%M（Asia/Taipei，UTC+08:00）"), "圖層": {}, "信仰補入": fa, "市場與超市補入": ma, "便利商店補入": ca}
for lid, sub in G.groupby("layer"):
    sub = sub.drop(columns="layer").sort_values(["類型", "name"]).reset_index(drop=True)
    sub.insert(0, "fcode", [f"{lid}-{i:03d}" for i in range(len(sub))])
    sub = sub.dropna(axis=1, how="all")
    sub.to_crs(3826).to_file(work, layer=lid, driver="GPKG", engine="pyogrio")
    a = pd.DataFrame(sub.drop(columns="geometry")).rename(columns={"fcode": "key"}).fillna("")
    (root / f"web/data/attrs/{lid}.json").write_text(a.to_json(orient="records", force_ascii=False), encoding="utf-8")
    rep["圖層"][lid] = {"處數": len(sub), "類型": sub["類型"].value_counts().to_dict()}
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
(root / "data/analysis/facilities_report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(rep, ensure_ascii=False, indent=1))
