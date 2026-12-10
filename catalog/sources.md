# 資料來源目錄

建立時間：2026-11-30 18:50（Asia/Taipei，UTC+8）

| 資料集 | 來源 | 授權 | 取得時間 | 版本／檔案 | 狀態 |
|---|---|---|---|---|---|
| 臺灣 OSM extract | Geofabrik（OpenStreetMap contributors） | ODbL 1.0 | 2026-11-30 18:4x（Asia/Taipei），Chrome 下載 | `data/raw/osm/taiwan-261129.osm.pbf`（329,033,832 bytes）；SHA-256 `93eef20e7befc0c84f997536f1e06d1c5c373b91099ecc52d4bb856163881f0a` | 已用 |
| 苗栗縣門牌座標 CSV | 苗栗縣政府／data.gov.tw | 待確認 | — | — | 待取得 |
| 臺灣通用電子地圖向量圖層 | 國土測繪中心 | 待確認 | — | — | 待確認開放範圍 |
| 都市計畫公園用地 | 待確認 | 待確認 | — | — | 待確認 |

衍生輸出：`data/clean/miaoli_city.gpkg`（EPSG:3826）、`data/publish/tiles/*.pmtiles`（EPSG:3857 MVT）。
前端函式庫（npm，已複製進 `web/vendor/`）：maplibre-gl 5.24.1（BSD-3）、pmtiles 4.5.0（BSD-3）。


## studio 新增的衍生資料與套件（2026-12-09 22:10，Asia/Taipei，UTC+8）

| 檔案 | 產生方式 | 輸入 |
|---|---|---|
| `web/data/pop_points.json` | scripts/34_pop_points.py | 苗栗縣門牌（115 年 6 月，`data/raw/gov/address/`）、最小統計區三段年齡人口（113 年 12 月）、村里界 |
| `web/data/entries/park_sites.json` | scripts/35_entries.py | `data/clean/miaoli_city.gpkg` 的 park_sites 公園範圍 |

| 套件 | 版本 | 授權 | 位置 |
|---|---|---|---|
| @maplibre/maplibre-gl-compare | 0.5.0 | ISC | `web/vendor/maplibre-gl-compare.*` |
| Tabler Icons（路徑） | 3.19.0 | MIT | `web/studio-icons.js`、`web/vendor/tabler-icons.LICENSE` |
| d3-array、d3-contour | — | ISC | `web/vendor/` |
| html-to-image | — | MIT | `web/vendor/` |

參考底圖（外部圖磚，使用者瀏覽器直接讀取）：內政部國土測繪中心正射影像、通用電子地圖；中央研究院人社中心臺灣百年歷史地圖（1979 灌溉圖、1904／1921 堡圖、1921 地形圖）。

第八版新增的套件（2026-12-09 22:45）：

| 套件 | 版本 | 授權 | 位置 |
|---|---|---|---|
| Papa Parse | 5.7.1 | MIT | `web/vendor/papaparse.*`（2026-12-09 22:45 加入） |
| proj4js | 2.23.0 | MIT | `web/vendor/proj4.*`（2026-12-09 22:45 加入） |
| terra-draw＋MapLibre 轉接 | 既有 | MIT | `web/vendor/terra-draw*`（第八版起 studio 使用） |
| Turf.js | 7.5.1 | MIT | `web/vendor/turf.min.js`、`turf.LICENSE`（2026-12-10 00:30 加入，sha256 dba00435…92ae） |


## 衍生資料（第九版，2026-12-10 00:30）

- `web/data/geo/<id>.geojson`：站上 28 個線、面圖層的完整幾何（WGS84，座標 6 位小數），由 `data/clean/miaoli_city.gpkg` 以 `scripts/36_geo_export.py` 匯出，授權同原圖層。

## 資料純化（studio v10.1，2026-12-10 10:30，Asia/Taipei，UTC+8）

- `research_waterways`（研究繪製水路，1,010 段；已確認來源 101.4 km、待查證 12.3 km）：由 `scripts/37_research_waterways.py` 整併龜山大陂圳（使用者確認）、使用者補繪（`data/edits/drawn_202611302234.geojson`）、臺灣通用電子地圖水系、OpenStreetMap（ODbL），待查證段來自先前推估。授權依最嚴格來源：OSM 部分 ODbL，需標示 © OpenStreetMap contributors。報告：`data/analysis/research_waterways_report.json`。
- `web/data/geo/_streets.geojson`（115 條街，158 km）：`scripts/38_streets_export.py` 由 OSM roads 同名合併，給「沿街密度」工具用，ODbL。
- 建圖磚用 Python 套件 `pmtiles`（Protomaps，BSD-3-Clause，3.8.1），以 pip 安裝於 VM 使用者環境。

## 人行道、公共設施地標、YouBike（studio v10.3，2026-12-10 12:25，Asia/Taipei，UTC+8）

| 資料 | 來源 | 授權 | 取得 | 原始檔 |
|---|---|---|---|---|
| 人行道（121 段）、公共設施地標（132 處） | 內政部國土管理署「市區道路人行安全地理資訊系統」ArcGIS REST：`https://sidewalk.nlma.gov.tw/arcgis/rest/services/DynamicLayer/MapServer/13`、`/0` | 同資料以政府資料開放授權條款第 1 版於 data.gov.tw 資料集 58791 開放；地標源自 TGOS | 2026-12-10 11:47，使用者授權的 Chrome 查詢 | `data/raw/nlma_sidewalk/sidewalk_nlma_20261210.json` |
| YouBike 站點（50 站） | 交通部 TDX：`https://tdx.transportdata.tw/api/basic/v2/Bike/Station/City/MiaoliCounty` | TDX 服務條款（政府資料，引用需標示來源） | 2026-12-10 11:48，同上 | `data/raw/tdx/youbike_miaoli_20261210.json` |

處理：`scripts/39_sidewalk_youbike.py`；報告 `data/analysis/sidewalk_youbike_report.json`。苗栗市在國土署圖台沒有樹穴與人行道固定設施的逐點資料。

## 生活設施與公共服務 17 個細類（studio v10.7，2026-12-10 16:25（Asia/Taipei，UTC+08:00））

- 來源：第一代 OSM pois（ODbL）與國土署地標比對後，使用者在取捨頁逐筆勾選（`data/raw/curation/facility_picks_20261210.json`）；信仰、市場與超市、便利商店以既有研究繪製資料為基底。
- 處理：`scripts/41_facilities.py`；報告 `data/analysis/facilities_report.json`。授權：OSM 部分 ODbL，國土署與政府資料依政府資料開放授權條款第 1 版。

## 文史軌跡（2026-12-10 23:10，Asia/Taipei，UTC+8）

- 來源：國家文化記憶庫 tcmb.culture.tw（國立臺灣歷史博物館）；各筆再轉自苗栗縣政府文化觀光局、國立彰化師範大學等建檔單位。
- 授權：以每筆原始頁面標示為準，照片與描述文字分開；已確認樣本為 CC BY-NC 3.0 TW（照片）與 CC BY 3.0 TW（文字）。苗圖紙為開源、非商業網站，照片只放在本站。
- 出處格式：素材名稱 / 創作者 / 授權樣態 / 建檔單位 @ 國家文化記憶庫。
- 處理：`scripts/42_history_license.py`、`scripts/43_history_geojson.py`；指南見 `notes/指南-文史軌跡照片授權判斷-2026-12-10.md`。
