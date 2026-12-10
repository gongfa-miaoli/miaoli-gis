"""29 連鎖飲料店與早餐店：推估日間上班族活動與早餐外食人口（2026-12-03，Asia/Taipei, UTC+8）
資料：
  data/raw/gmaps/gmaps_drink_breakfast_20261203.csv  2026-12-03 於 Google 地圖以關鍵字查詢後人工整理的店名與座標（僅存店名、座標）
      查詢詞：手搖飲、飲料店、茶飲、紅茶、早餐店、早餐、美而美、早午餐、漢堡早餐、蛋餅，以及 35 個品牌名稱
  SipSpot 飲料地圖（sipspot.wisplu.com.tw）苗栗市門市清單，2026-12-03 讀取，作為連鎖飲料店第二來源
  財政部稅籍登記（sanmiao_biz 圖層，已門牌定位 4,191 筆）：店家設立年份、全市營業據點（工作地代理變數）
  最小統計區年齡三段人口 113 年 12 月；村里人口 115 年 10 月；OSM 學校與機關
  國民健康署 102–104 年國民營養健康狀況變遷調查：早餐外食比率 7–12 歲 69.5%、19 歲以上 59.9%
輸出圖層：drink_shops、bfast_shops（等時圈、商圈與涵蓋率在 scripts/30_food_access.py）
（2026-12-03 17:52 使用者指示只需圖資；18:02 指示日間活動不納入本次，飲料、早餐各自獨立研究）
"""
import re, json, shutil, warnings
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point, box
from scipy.spatial import cKDTree
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/food.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = gpd.read_file(work, layer="boundary").to_crs(3826).union_all()
BF_ADULT, BF_CHILD = 0.599, 0.695 * 8 / 15   # 0–14 歲中約 8/15 為 7–14 歲（假設年齡均勻）
# ---------- 門牌定位（同 17_sanmiao.py） ----------
FW = str.maketrans("０１２３４５６７８９―爲", "0123456789-為")
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")
dp = dp[dp["鄉鎮市區代碼"] == "1000501"].copy()
dp["road"] = dp["街、路段"].fillna("").str.translate(FW); dp["lane"] = dp["巷"].fillna("").str.translate(FW).str.replace("巷", "")
dp["num"] = dp["號"].fillna("").str.translate(FW).str.extract(r"^(\d+)")[0]; dp["x"] = dp["橫座標"].astype(float); dp["y"] = dp["縱座標"].astype(float)
def geocode(addr):
    a = re.sub(r"^苗栗縣苗栗市", "", addr.translate(FW)); a = re.sub(r"^[^路街\d]{1,3}里", "", a)
    m = re.match(r"^(.+?(?:路|街))(?:(\d+)巷)?(\d+)", a)
    if not m: return None
    s = dp[(dp.road == m.group(1)) & (dp.lane == (m.group(2) or ""))]; h = s[s.num == m.group(3)]
    return Point(h.x.mean(), h.y.mean()) if len(h) else None
# ---------- 1. 店家整理 ----------
G = pd.read_csv(root / "data/raw/gmaps/gmaps_drink_breakfast_20261203.csv")
G = gpd.GeoDataFrame(G, geometry=gpd.points_from_xy(120.7 + G.x5 / 1e5, 24.5 + G.y5 / 1e5), crs=4326).to_crs(3826)
G = G[G.within(city)].copy(); G["src"] = "Google 地圖"
DRINK = [("50嵐", r"50嵐"), ("清心福全", r"清心福全"), ("CoCo都可", r"(?i)coco都可"), ("迷客夏", r"迷客夏"), ("得正", r"^得正"), ("有飲", r"有飲"),
         ("順道茶飲", r"順道"), ("一沐日", r"一沐日"), ("大茗本位", r"大茗"), ("青山", r"^青山"), ("麻古茶坊", r"麻古"), ("龜記", r"龜記"),
         ("可不可", r"可不可"), ("功夫茶", r"功夫茶|KUNGFU"), ("UG", r"^UG"), ("茶湯會", r"茶湯會"), ("茶聚", r"茶聚"), ("大苑子", r"大苑子"),
         ("鮮茶道", r"鮮茶道"), ("五桐號", r"五桐號"), ("清原芋圓", r"清原"), ("Mr.Wish", r"(?i)mr\.? ?wish"), ("紅茶巴士", r"紅茶巴士"),
         ("十丈波", r"十丈波"), ("好了啦", r"好了啦"), ("黑泷堂", r"黑[泷瀧]堂"), ("醇白", r"醇白"), ("武林茶", r"武林茶"), ("菁採", r"菁採"),
         ("興旺發", r"興旺發")]
COFFEE = [("路易莎", r"路易莎|Louisa"), ("星巴克", r"星巴克"), ("85度C", r"85度C")]
BCHAIN = [("麥味登", r"麥味登|MWD"), ("弘爺漢堡", r"弘爺|(?i)hong ?ya"), ("拉亞漢堡", r"拉亞"), ("早安美芝城", r"美芝城"), ("晨間廚房", r"晨間廚房"),
          ("呷尚寶", r"呷尚[寶宝]"), ("早安山丘", r"早安山丘"), ("蕃茄村", r"蕃茄村"), ("城市漢堡", r"城市漢堡|(?i)cityburger"), ("麥町吐司", r"麥町"),
          ("拉多維亞", r"拉多維亞")]
MEI = r"美而美|美又美|美加美|美天美|美而梅|美好美|東方美"
CNB = r"豆漿|燒餅|煎包|飯糰|蛋餅|小籠|湯包|水晶餃|腸粉|米食|糯米飯|餡餅|油餅|早點"
WB = r"早餐|早午餐|漢堡|三明治|吐司|晨|(?i)brunch|早點|二家合|食光|餐坊$"
XDRINK = r"豆花|剉冰|冰城|冰店|雞蛋糕|麵包|甜點|鬆餅|小吃|湯包|飯店|PASTA|鍋|滷|肉包|茶行|茶業|茗茶|茶廠|簡餐|餐點坊|仙草|五號店|^A$|Morement|喜茶"
XB = r"麵店|小吃店|滷肉飯|餐飲館|飛碟燒|豪鈺|27街|130番|咖啡|磚墩下|兩姐妹|阿蘭姊|福滿香"
def classify(n):
    for b, p in BCHAIN:
        if re.search(p, n): return "bfast", b, "連鎖早餐"
    if re.search(r"麥當勞", n): return "bfast", "麥當勞", "速食早餐"
    if re.search(MEI, n): return "bfast", re.search(r"(瑞麟|巨林|新英)?(" + MEI + ")", n).group(0), "美而美系"
    if re.search(XB, n) and not re.search(MEI, n):
        if re.search(r"咖啡|(?i)coffee|cafe", n):
            for b, p in COFFEE:
                if re.search(p, n): return "drink", b, "連鎖咖啡"
            return "drink", "", "獨立咖啡"
        return None, "", ""
    if re.search(CNB, n) and not re.search(r"茶", n): return "bfast", "", "中式早點"
    if re.search(WB, n): return "bfast", "", "獨立早餐"
    for b, p in DRINK:
        if re.search(p, n): return "drink", b, "連鎖手搖"
    for b, p in COFFEE:
        if re.search(p, n): return "drink", b, "連鎖咖啡"
    if re.search(XDRINK, n): return None, "", ""
    if re.search(r"(?i)咖啡|coffee|cafe", n): return "drink", "", "獨立咖啡"
    if re.search(r"茶|飲|冷飲|粉圓|奶茶|泰|TEA|(?i)tea|HH|方舟|鳳圓|剉勒丹", n): return "drink", "", "獨立手搖"
    return None, "", ""
C = G.name.map(classify); G["cat"] = [c[0] for c in C]; G["brand"] = [c[1] for c in C]; G["kind"] = [c[2] for c in C]
G = G[G.cat.notna()].copy()
# SipSpot 清單（第二來源）
SIP = {"清心福全": ["中正路1062號", "新東街140號", "府前路105號", "為公路222號", "玉清街16號"], "CoCo都可": ["中正路886號", "府前路133號", "玉清路9-2號", "正發路35號"],
       "50嵐": ["中正路1077號", "府前路86-2號", "為公路156號"], "路易莎": ["民族路70-1號"], "麻古茶坊": ["至公路156號", "為公路138號"], "UG": ["府前路144號"],
       "上宇林": ["府前路127號"], "可不可": ["府前路138號"], "大茗本位": ["府前路165號"], "得正": ["府前路148號"], "功夫茶": ["府前路162號"], "星巴克": ["國華路1128號"],
       "有飲": ["府前路163號"], "紅茶巴士": ["光復路167號"], "茶湯會": ["中正路925號"], "茶聚": ["新苗街91號"], "迷客夏": ["府前路99號"], "青山": ["至公路140號"],
       "龜記": ["府前路173號"], "武林茶": ["國華路599號"], "醇白": ["民族路68-3號"]}
G["verify"] = "Google 地圖"; G["addr"] = ""
add = []
for b, L in SIP.items():
    for a in L:
        p = geocode("苗栗縣苗栗市" + a)
        if p is None: print("SipSpot 無法定位", b, a); continue
        cand = G[(G.brand == b)]; d = cand.distance(p) if len(cand) else pd.Series(dtype=float)
        if len(d) and d.min() <= 120:
            k = d.idxmin(); G.loc[k, "verify"] = "Google 地圖＋SipSpot"; G.loc[k, "addr"] = a
        else:
            add.append(dict(name=f"{b}（SipSpot：{a}）", cat="drink", brand=b, kind="連鎖咖啡" if b in ("路易莎", "星巴克") else "連鎖手搖", src="SipSpot", verify="SipSpot", addr=a, geometry=p))
if add: G = pd.concat([G, gpd.GeoDataFrame(add, crs=3826)], ignore_index=True)
# 麥當勞：Google 查詢未含此品牌，只順帶抓到 2 家（漏光復店），改用已核對的生活錨點清單 3 家（2026-12-03 18:15 修正）
MC = gpd.read_file(work, layer="sanmiao_anchor").to_crs(3826); MC = MC[MC.atype == "麥當勞"]
G = G[~((G.brand == "麥當勞") & G.geometry.apply(lambda q: MC.distance(q).min() <= 120))]
G = pd.concat([G, gpd.GeoDataFrame(dict(name=MC.name.values, cat="bfast", brand="麥當勞", kind="速食早餐", src="生活錨點清單", verify="苗栗縣衛生局 115 年優良店家名單＋Google 地圖",
                                        addr=MC.addr.str.replace("苗栗市", "").values), geometry=MC.geometry.values, crs=3826)], ignore_index=True)
G = G[G.within(city)].copy()
# 去重：同品牌（或同名）40 m 內只留一筆，保留有雙來源者
G["key"] = np.where(G.brand != "", G.brand, G.name); G["rank"] = G.verify.str.len()
G = G.sort_values("rank", ascending=False); keep = []
for k, g in G.groupby("key"):
    taken = []
    for i, r in g.iterrows():
        if all(r.geometry.distance(t) > 40 for t in taken): keep.append(i); taken.append(r.geometry)
G = G.loc[keep].copy()
# 同座標不同品牌（例：五桐號與迷客夏同點）標待查
xy = G.geometry.apply(lambda p: (round(p.x), round(p.y)))
dup = xy.duplicated(keep=False) & (G.cat == "drink"); G["note"] = np.where(dup, "與其他品牌同一座標，可能已換店或定位重疊，待現場確認", "")
# ---------- 2. 稅籍設立年份 ----------
B = gpd.read_file(work, layer="sanmiao_biz").to_crs(3826)
IND = {"drink": ["手搖飲店", "其他飲料店", "調理飲料攤販", "咖啡館", "飲料零售", "茶館"], "bfast": ["早餐店", "餐食攤販", "麵店、小吃店", "連鎖速食店", "便當、自助餐店", "餐廳"]}
G["est_year"] = pd.NA; G["tax_name"] = ""
for cat, inds in IND.items():
    T = B[B.industry.isin(inds) & B.est_year.notna()]; tr = cKDTree(np.c_[T.geometry.x, T.geometry.y])
    idx = G.index[G.cat == cat]
    d, j = tr.query(np.c_[G.loc[idx].geometry.x, G.loc[idx].geometry.y], k=1)
    for i, dd, jj in zip(idx, d, j):
        if dd <= 30: G.loc[i, "est_year"] = int(T.iloc[jj].est_year); G.loc[i, "tax_name"] = T.iloc[jj]["name"]
# ---------- 3. 位置特性 ----------
R = gpd.read_file(work, layer="roads").to_crs(3826); MAIN = R[R.highway.isin(["primary", "secondary", "tertiary", "trunk"])].union_all()
P = gpd.read_file(work, layer="pois").to_crs(3826)
SCH = P[P["sub"].isin(["school", "university"])]; GOV = P[P.cat.isin(["行政治安"]) | P["sub"].isin(["bank", "post_office", "courthouse"])]
G["d_main_m"] = G.geometry.distance(MAIN).round(0)
G["d_school_m"] = G.geometry.apply(lambda p: SCH.distance(p).min()).round(0)
G["site"] = np.select([G.d_main_m <= 25, G.d_school_m <= 300], ["主要道路沿線", "學校周邊"], "社區巷弄")
V = gpd.read_file(work, layer="villages").to_crs(3826)
G = gpd.sjoin(G, V[["VILLNAME", "geometry"]], how="left", predicate="within").drop(columns="index_right").rename(columns={"VILLNAME": "village"})
D = G[G.cat == "drink"].copy(); F = G[G.cat == "bfast"].copy()
D["chain"] = D.kind.isin(["連鎖手搖", "連鎖咖啡"]); F["chain"] = F.kind.isin(["連鎖早餐", "美而美系", "速食早餐"])
print("飲料", D.kind.value_counts().to_dict(), "\n早餐", F.kind.value_counts().to_dict())
print(D[D.kind == "連鎖手搖"].brand.value_counts().to_dict())
# ---------- 7. 輸出 ----------
D["did"] = [f"D{i:03d}" for i in range(len(D))]; F["fbid"] = [f"F{i:03d}" for i in range(len(F))]
for X in (D, F):
    X["status"] = ""; X["est_year"] = X.est_year.astype("Int64"); X["chain"] = np.where(X.chain, "是", "否")
DO = D[["did", "name", "brand", "kind", "chain", "site", "village", "est_year", "tax_name", "verify", "addr", "d_main_m", "d_school_m", "src", "note", "status", "geometry"]]
FO = F[["fbid", "name", "brand", "kind", "chain", "site", "village", "est_year", "tax_name", "verify", "d_main_m", "d_school_m", "src", "note", "status", "geometry"]]
DO = DO.rename(columns={"kind": "stype"}); FO = FO.rename(columns={"kind": "stype"})
DO.to_file(work, layer="drink_shops", driver="GPKG"); FO.to_file(work, layer="bfast_shops", driver="GPKG")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
DO.drop(columns="geometry").to_csv(root / "data/clean/drink_shops_20261203.csv", index=False)
FO.drop(columns="geometry").to_csv(root / "data/clean/bfast_shops_20261203.csv", index=False)
print("輸出：飲料", len(DO), "早餐", len(FO))
