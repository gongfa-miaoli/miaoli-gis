"""40 公共設施校正：國土署地標細分、去除電信門市，並與第一代 OSM 公共設施點（pois）比對（2026-12-10 15:20，Asia/Taipei，UTC+8）

1. nlma_landmarks：「生活設施」細分為醫療、郵局、加油站、公用事業、農會與市場、公園、百貨商場；電信門市（中華、台灣大、遠傳、亞太、威寶、大眾）移除。
2. pois_check（工作資料）：pois 844 點與國土署地標以 80 公尺內、名稱相近配對，標出
   「兩邊都有」「只有 OSM」（再分有無名稱、是否為小型設施）「只有國土署」，供使用者決定純化規則。
輸出：gpkg 圖層 nlma_landmarks（覆寫）、pois_check；web/data/attrs/ 同名；data/analysis/facility_check_report.json
"""
import json, re, shutil
from pathlib import Path
from difflib import SequenceMatcher
import pandas as pd, geopandas as gpd

root = Path(__file__).resolve().parent.parent
work = Path("/tmp/fc.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
rd = lambda l: gpd.read_file(work, layer=l).to_crs(3826)
L = rd("nlma_landmarks"); P = rd("pois")

TEL = re.compile(r"電信|台灣大哥大|My ?Phone|震旦通訊")
def refine(r):
    n, c = r["name"], r["設施類別"]
    if c != "生活設施": return c
    if re.search(r"醫院|診所|中醫", n): return "醫療"
    if "郵局" in n: return "郵局"
    if "加油站" in n: return "加油站"
    if re.search(r"自來水|電力", n): return "公用事業"
    if re.search(r"農會|魚市場|市場", n): return "農會與市場"
    if "公園" in n: return "公園"
    if re.search(r"百貨", n): return "百貨商場"
    return "其他生活設施"
tel = L[L["name"].str.contains(TEL)]
L = L[~L["name"].str.contains(TEL)].copy()
L["設施類別"] = L.apply(refine, axis=1)

# ---------- 比對 ----------
norm = lambda s: re.sub(r"[\s\-－（）()．・·]|苗栗縣|苗栗市|苗栗|縣立|市立|國立|私立|台灣省|臺灣省", "", s or "")
SMALL = {"artwork": "藝術品", "toilets": "廁所", "shelter": "候車亭或涼亭", "bench": "座椅", "drinking_water": "飲水機", "waste_basket": "垃圾桶", "vending_machine": "販賣機", "telephone": "公共電話", "atm": "提款機", "post_box": "郵筒", "bicycle_parking": "腳踏車停放"}
P["name"] = P["name"].fillna("")
Lx = L.reset_index(drop=True); used = set(); rows = []
KEY = [(("加油", "fuel"), ("加油",)), (("郵局", "post_office"), ("郵局",)), (("醫院", "hospital", "clinic"), ("醫院",)), (("國小", "國中", "高中", "school"), ("國小", "國中", "高中")), (("公園", "park"), ("公園",)), (("農會",), ("農會",)), (("市場", "marketplace"), ("市場",)), (("警察", "派出所", "police"), ("警察", "派出所")), (("消防", "fire_station"), ("消防",)), (("圖書", "library"), ("圖書",)), (("旅社", "飯店", "hotel", "賓館"), ("旅社", "飯店", "賓館")), (("火車站", "車站", "station"), ("火車站",)), (("客運",), ("客運",))]
for i, p in P.iterrows():
    cand = Lx[Lx.distance(p.geometry) <= 80] if p["sub"] not in ("公車站", "公共自行車") else Lx.iloc[0:0]   # 公車站常以地標命名，不拿來配對
    best, bs = None, 0
    for j, l in cand.iterrows():
        a, b = norm(p["name"]), norm(l["name"])
        s = SequenceMatcher(None, a, b).ratio() if a and b else 0
        if a and b and (a in b or b in a): s = max(s, .9)
        if any(any(k in p["name"] + str(p["sub"]) for k in ok) and any(k in l["name"] for k in nk) for ok, nk in KEY): s = max(s, .8)   # 同一類設施在 80 m 內（例如 OSM 叫「台灣中油」、國土署叫「中油加油站-中苗站」）
        if s > bs: best, bs = j, s
    if best is not None and bs >= .5:
        used.add(best); res = "兩邊都有"
    elif not p["name"]:
        res = "只有 OSM：無名稱"
    elif p["sub"] in SMALL or str(p["sub"]).lower() in SMALL:
        res = "只有 OSM：小型設施"
    else:
        res = "只有 OSM：有名稱"
    rows.append({"pcid": f"P{i:04d}", "name": p["name"] or SMALL.get(p["sub"], p["sub"] or ""), "來源": "OSM（第一代 pois）", "OSM類別": p["cat"], "OSM細類": SMALL.get(p["sub"], p["sub"]),
                 "校正結果": res, "對應國土署": Lx.loc[best, "name"] if res == "兩邊都有" else "", "名稱相似度": round(bs, 2) if res == "兩邊都有" else None, "geometry": p.geometry})
for j, l in Lx.iterrows():
    if j in used: continue
    rows.append({"pcid": f"N{j:03d}", "name": l["name"], "來源": "國土署地標", "OSM類別": "", "OSM細類": l["設施類別"], "校正結果": "只有國土署", "對應國土署": l["name"], "名稱相似度": None, "geometry": l.geometry})
C = gpd.GeoDataFrame(rows, geometry="geometry", crs=3826)

for name, g in [("nlma_landmarks", L), ("pois_check", C)]:
    g.to_file(work, layer=name, driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
def attrs(g, key, name):
    A = g.copy(); c = A.geometry.to_crs(4326); A["lon"] = c.x.round(6); A["lat"] = c.y.round(6)
    df = pd.DataFrame(A.drop(columns="geometry")).rename(columns={key: "key"}).where(lambda d: d.notna(), None)
    (root / f"web/data/attrs/{name}.json").write_text(df.to_json(orient="records", force_ascii=False), encoding="utf-8")
attrs(L, "lmid", "nlma_landmarks"); attrs(C, "pcid", "pois_check")

osm = C[C["來源"].str.startswith("OSM")]
by = osm.groupby(["OSM類別", "OSM細類"])["校正結果"].value_counts().unstack(fill_value=0)
by["合計"] = by.sum(axis=1); by = by.sort_values("合計", ascending=False)
rep = {"時間": pd.Timestamp.now(tz="Asia/Taipei").strftime("%Y-%m-%d %H:%M（Asia/Taipei，UTC+08:00）"),
       "電信門市移除": tel["name"].tolist(), "國土署地標（去除電信後）": len(L), "國土署類別": L["設施類別"].value_counts().to_dict(),
       "校正結果": C["校正結果"].value_counts().to_dict(),
       "只有國土署": C[C["校正結果"] == "只有國土署"][["name", "OSM細類"]].values.tolist(),
       "OSM 各細類": {f"{a}／{b}": {k: int(v) for k, v in r.items()} for (a, b), r in by.iterrows()},
       "配對範例": C[C["校正結果"] == "兩邊都有"][["name", "對應國土署", "名稱相似度"]].head(40).values.tolist()}
(root / "data/analysis/facility_check_report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
print(json.dumps({k: rep[k] for k in ["電信門市移除", "國土署地標（去除電信後）", "國土署類別", "校正結果"]}, ensure_ascii=False, indent=1))
print(by.head(40).to_string())
print("只有國土署", rep["只有國土署"])
