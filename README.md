# 苗圖紙｜苗栗市基礎 GIS 與地圖工作台

> 接手請先讀 `HANDOFF.md`（目前版本、下一步、目錄說明），規格見 `SPEC.md`，進度見 `progress/`。規劃與討論一律寫在 `notes/`。（2026-12-09 21:43 Asia/Taipei 加入）

建立：2026-11-30（Asia/Taipei）。資料分層：`data/raw`（原始）→ `clean`（TWD97 GeoPackage）→ `analysis` → `publish`（PMTiles）。

## 在 Mac mini 啟動
```
brew install caddy
cd /Volumes/ai-disk/miaoli-gis
caddy run --config serve/Caddyfile --adapter caddyfile
# 開啟 http://127.0.0.1:8080
```
Caddy 原生支援 HTTP Range，PMTiles 可直接讀取。

## 重新建置
需 Python 套件：pyogrio、geopandas、shapely、pmtiles。
```
python -I scripts/01_extract_osm.py data/raw/osm/taiwan-261129.osm.pbf
python -I scripts/02_build_tiles.py
```
資料來源與授權見 `catalog/sources.md`，OSM 資料需標示 © OpenStreetMap contributors。

## 網頁
- 地圖工作台（studio，開發中）：http://127.0.0.1:8080/studio.html
- 第一代頁面（凍結對照）：http://127.0.0.1:8080/

## 授權

程式碼採 MIT 授權（見 `LICENSE`）。圖資依各自來源授權，見 `catalog/sources.md`；由 OpenStreetMap 衍生的圖資為 ODbL 1.0。
