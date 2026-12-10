"""34 門牌推估人口點（studio 效果用）（2026-12-09 21:51，Asia/Taipei, UTC+8）
方法同 scripts/30、33：最小統計區三段年齡人口（113 年 12 月）按區內門牌數平均分配到各門牌點；
區內沒有門牌但有人口的統計區，以區內代表點承接。只保留苗栗市市界內的點。
輸出 web/data/pop_points.json：經緯度、全體、0–14 歲、65 歲以上、所在里（索引），供 studio 的等時圈、最近距離、服務負荷、區域彙整、路網流量使用。
"""
import json, time
from pathlib import Path
import numpy as np, pandas as pd, geopandas as gpd
root = Path(__file__).resolve().parent.parent
V = gpd.read_file(root / "web/data/villages.geojson").to_crs(3826)
city = V.union_all()
MA = gpd.read_file(root / "data/raw/gov/census/minarea_shp/G97_10005_U0200_2015.shp").to_crs(3826)
AG = pd.read_csv(root / "data/raw/gov/census/miaoli_county_age3_minarea_113Y12M.csv")
MA = MA.merge(AG[["CODEBASE", "A0A14_CNT", "A15A64_CNT", "A65UP_CNT"]], on="CODEBASE", how="inner")
dp = pd.read_csv(root / "data/raw/gov/address/miaoli_doorplates_11506.csv", dtype=str, encoding="big5hkscs", encoding_errors="replace")
dp = dp[dp["鄉鎮市區代碼"] == "1000501"]
DP = gpd.GeoDataFrame(geometry=gpd.points_from_xy(dp["橫座標"].astype(float), dp["縱座標"].astype(float)), crs=3826)
DP = gpd.sjoin(DP, MA[["CODEBASE", "geometry"]], predicate="within").drop(columns="index_right")
n = DP.groupby("CODEBASE").size(); M2 = MA.set_index("CODEBASE")
for c, s in (("A0A14_CNT", "kid"), ("A15A64_CNT", "mid"), ("A65UP_CNT", "old")): DP[s] = DP.CODEBASE.map(M2[c] / n)
miss = MA[~MA.CODEBASE.isin(n.index) & (MA.A15A64_CNT + MA.A0A14_CNT + MA.A65UP_CNT > 0)]
if len(miss): DP = pd.concat([DP, gpd.GeoDataFrame(dict(kid=miss.A0A14_CNT.values, mid=miss.A15A64_CNT.values, old=miss.A65UP_CNT.values), geometry=miss.representative_point().values, crs=3826)], ignore_index=True)
DP = DP[DP.within(city)].copy(); DP["pop"] = DP.kid + DP.mid + DP.old
DP = gpd.sjoin(DP, V[["VILLNAME", "geometry"]], predicate="within", how="left").drop(columns="index_right")
vil = list(V.VILLNAME); vix = {v: i for i, v in enumerate(vil)}
W = DP.to_crs(4326)
out = {"meta": {"made": time.strftime("%Y-%m-%d %H:%M") + "（Asia/Taipei，UTC+8）", "method": "最小統計區三段年齡人口（113 年 12 月）按門牌數平均分配；門牌資料 115 年 6 月",
                "n": int(len(W)), "total": round(float(W["pop"].sum()))},
       "vil": vil, "lon": [round(x, 6) for x in W.geometry.x], "lat": [round(y, 6) for y in W.geometry.y],
       "pop": [round(float(x), 3) for x in W["pop"]], "kid": [round(float(x), 3) for x in W.kid], "old": [round(float(x), 3) for x in W.old],
       "v": [vix.get(x, -1) for x in W.VILLNAME]}
(root / "web/data/pop_points.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print(out["meta"], "里數", len(vil))
