"""站上線、面圖層 → web/data/geo/<id>.geojson（studio 第九版效果的幾何來源）。
PMTiles 只供顯示；效果需要完整幾何，因此另存 WGS84 GeoJSON（座標 6 位小數，約 0.1 m）。
建立：2026-12-10（Asia/Taipei，UTC+8）
用法：python3 scripts/36_geo_export.py（不要加 -I；gpkg 先複製到 /tmp 讀取）"""
import json, re, shutil, tempfile
from pathlib import Path
import geopandas as gpd
from shapely.geometry import mapping

ROOT = Path(__file__).resolve().parents[1]
js = (ROOT / "web/studio.js").read_text()
ids = re.findall(r'\{id:"([a-z0-9_]+)",[^\n]*?geom:"(fill|line)"', js)   # 2026-12-10：目錄項目多了 retired、grade 欄位
tmp = Path(tempfile.mkdtemp()) / "m.gpkg"
shutil.copyfile(ROOT / "data/clean/miaoli_city.gpkg", tmp)
out = ROOT / "web/data/geo"; out.mkdir(parents=True, exist_ok=True)

def rnd(o):
    if isinstance(o, float): return round(o, 6)
    if isinstance(o, (list, tuple)): return [rnd(x) for x in o]
    return o

for lid, geom in ids:
    try: g = gpd.read_file(tmp, layer=lid).to_crs(4326)
    except Exception as e: print(f"略過 {lid}：{e}"); continue
    feats = []
    for i, row in g.iterrows():
        if row.geometry is None or row.geometry.is_empty: continue
        props = {k: (None if (isinstance(v, float) and v != v) else (v.isoformat() if hasattr(v, "isoformat") else v)) for k, v in row.drop("geometry").items()}
        gm = mapping(row.geometry); feats.append({"type": "Feature", "properties": props, "geometry": {"type": gm["type"], "coordinates": rnd(gm["coordinates"])}})
    (out / f"{lid}.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False, separators=(",", ":"), default=str))
    print(f"{lid:22s} {geom:4s} {len(feats):5d} 筆 {(out / f'{lid}.geojson').stat().st_size/1024:8.0f} KB")
