"""27 公所熱點逐點核實圖層（2026-12-01，Asia/Taipei, UTC+8）
輸入：data/clean/garbage_hotspotA_verified_20261201.csv（使用者現地指認、公所新聞照片與街景比對的人工核實結果）
輸出：圖層 garbage_hotspotA（僅含有座標者），web/data/garbage_summary.json 的 hotspotA 鍵
"""
import json, shutil
from pathlib import Path
import pandas as pd, geopandas as gpd
root = Path(__file__).resolve().parents[1]
D = pd.read_csv(root / "data/clean/garbage_hotspotA_verified_20261201.csv").fillna("")
G = D[D.lon != ""].copy()
G = gpd.GeoDataFrame(G, geometry=gpd.points_from_xy(G.lon.astype(float), G.lat.astype(float)), crs=4326).to_crs(3826)
G["note"] = ""; G["stop_dist_m"] = G.stop_dist_m.astype(str); G = G.drop(columns=["lon", "lat"])
work = Path("/tmp/hsA.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
G.to_file(work, layer="garbage_hotspotA", driver="GPKG"); shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
sp = root / "web/data/garbage_summary.json"; S = json.loads(sp.read_text())
S["hotspotA"] = dict(rows=D.drop(columns=["lon", "lat"]).to_dict("records"), generated="2026-12-01 13:08（Asia/Taipei, UTC+8）",
                     n_verified=int((D.status.str.startswith("已核實") & D.aid.str.startswith("A")).sum()), n_extra=int(D.aid.str.startswith("X").sum()), n_total=int(len(D)))
sp.write_text(json.dumps(S, ensure_ascii=False, indent=1))
print(G[["aid", "name", "status"]])
