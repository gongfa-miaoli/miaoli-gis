"""35 有範圍設施的入口點（studio 效果用）（2026-12-09 22:05，Asia/Taipei, UTC+8）
與 scripts/33 相同：公園邊界每 25 m 取一點作為入口近似。studio 套用效果時，若該點位有入口點，就以入口點為起點。
輸出 web/data/entries/<圖層>.json：{key: [[lon, lat], ...]}
"""
import json, shutil
from pathlib import Path
import geopandas as gpd
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/entries35.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
for layer, key in (("park_sites", "pid"),):
    P = gpd.read_file(work, layer=layer).to_crs(3826); out = {}
    for k, g in zip(P[key], P.geometry):
        ring = g.boundary; n = max(int(ring.length // 25), 4)
        pts = gpd.GeoSeries([ring.interpolate(i / n, normalized=True) for i in range(n)], crs=3826).to_crs(4326)
        out[str(k)] = [[round(p.x, 6), round(p.y, 6)] for p in pts]
    (root / f"web/data/entries/{layer}.json").write_text(json.dumps(out, separators=(",", ":")))
    print(layer, len(out), sum(len(v) for v in out.values()), "個入口")
