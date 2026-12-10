# DEV-NOTE｜studio v10.17.0 文史軌跡與老照片卡（試做）

- 時間：2026-12-10 23:10（Asia/Taipei，UTC+08:00）
- 備份：`_backup/studio-v10.16.0/`（studio.js、studio.css、studio.html）
- 規格：SPEC.md ADR-55

## 變更

| 檔案 | 內容 |
|---|---|
| `web/history.js`（新） | 文史軌跡圖層、切換鈕、照片卡小視窗、投稿按鈕 |
| `web/history.css`（新） | 切換鈕與照片卡樣式 |
| `web/studio.js` | `STUDIO.ui.map()` 讓獨立模組取得地圖，其餘不動 |
| `web/studio.html` | 載入 history.css／history.js；studio 的 `?v=` 改 10.17.0 |
| `web/data/history.geojson` | 試做 3 筆（由 43 腳本產生） |
| `web/studio.js`（補） | 投稿共用許願池：`window.STUDIO_WISH_NOTE` 預填「說說看」，標題顯示「投稿老照片」（v10.17.1，已刪除 history_meta.json） |
| `scripts/42_history_license.py`、`43_history_geojson.py` | 授權檢查、資料轉檔 |
| `data/curation/history/` | `license_check.json`（試做 3 筆，以 Chrome 手動讀取）、`summaries.json` |
| `notes/指南-文史軌跡照片授權判斷-2026-12-10.md` | 給簡易 AI 的判斷指南 |

## 驗收（2026-12-10 22:57，本機 127.0.0.1:8080）

- 切換鈕、圖層、點擊小視窗正常；主控台無錯誤。
- 郊遊登山活動：照片載入，標示 CC BY-NC 3.0 TW 與「限非商業使用」，出處格式符合規定。
- 苗栗神社：顯示「這裡還沒有授權可用的照片」與搜尋連結。
- 小視窗往上展開並把地點移到偏下，不被底部資料列擋住。
- 手機寬度只寫了樣式，尚未實機測試。

## 已知限制

- 試做階段的照片連回 `dcm.s3.hicloud.net.tw`；本機執行 `42 check --download`、再跑 43 後換成站內副本。
- 創作者欄位尚未逐筆讀取，卡片寫「創作者見原始頁面」。
- 我的工作環境與本機 VM 連不到國家文化記憶庫，全量檢查需在使用者終端機執行。

## 補充（2026-12-10 22:50，Asia/Taipei，UTC+8）

- 使用者在 macOS（python.org 版 Python 3.14）執行 42 腳本時出現 `CERTIFICATE_VERIFY_FAILED`。
- 處理：`get()` 遇到憑證錯誤時改用系統 `curl`（讀 macOS 鑰匙圈），不關閉憑證驗證。

## 全量結果（2026-12-10 23:25，Asia/Taipei，UTC+8）

- 使用者在本機執行 `42 check --download`：62 筆中 OK 27（CC BY-NC 18、CC BY 9 上下）、NEEDS_SEARCH 31、PERMISSION_NEEDED 4（明鋒攝影社與相關 3 筆，不上線）。
- 創作者由腳本從網頁讀出（邱德雲、陳雲錦、謝其煚、徐志榮、不詳），地點類資料沒有創作者欄，卡片寫「創作者見原始頁面」。
- 舊地圖標題與記憶庫標題不同的 8 筆（例如「媽祖廟」對應〈選買春聯過好年〉）以編號為準；小視窗標題用舊地圖名稱，出處用記憶庫名稱。
- 照片由 43 腳本縮成 900 px 寬 JPEG 放進 `web/data/history/photos/`（27 張，共 3.3 MB；原圖 15 MB 留在 `data/raw/history/photos/`，不進 git）。
- 27 筆摘要由 Claude 依頁面撰寫（`summaries.json`），請人工抽查。
- `history.geojson` 58 筆（27 有照片）。

## 31 筆重新搜尋與調整（2026-12-10 23:40，Asia/Taipei，UTC+8）

- 明鋒攝影社 4 筆汰除：腳本狀態改為 `EXCLUDED`，不進 `history.geojson`。
- 投稿改用許願池表單（v10.17.1）。
- 31 筆搜尋結果：確認 1 筆（天雲宮），詳見 `notes/對照表-文史軌跡31筆重新搜尋-2026-12-10.md`。
- 新增 `data/curation/history/remap.json`：舊編號 → 新站編號，`42 check` 自動套用；天雲宮的照片需在本機跑 `42 check --download` 後才會出現。

## 修正：找不到來源的點不放搜尋連結（2026-12-10 23:08，Asia/Taipei，UTC+8）

- 原因：31 筆舊資料在新站找不到對應頁面，關鍵字搜尋連結會導向不相干的結果。
- 作法：這些點的小視窗不放連結，改顯示「找不到可公開使用的來源，如果你有，歡迎投稿」，連到許願池投稿。

## 縮圖標記與「傳聞有照片」（2026-12-10 23:55，Asia/Taipei，UTC+8）

- 使用者決定：30 筆舊資料不寫成「已找到但遺失」，改為「傳聞有照片」，讓大家知道可以怎樣參與；先把這批老照片上線。
- 資料欄位：`missing` 改名 `rumor`；新增 `thumb`（128 px 正方形縮圖，`web/data/history/thumbs/`，28 張約 200 KB，由 `43_history_geojson.py` 產生，需要 PIL）。
- 地圖：有照片的 28 點改用圓形縮圖標記（HTML Marker，像相簿牆）；縮放小於 14.2 時縮小為 30 px，避免擠成一團。沒照片的點維持圓點，傳聞有照片為空心圈，其餘為實心印章紅。
- 小視窗文字：傳聞點寫「傳聞這裡有老照片，我們還沒找到可公開使用的版本。如果你有，或知道在哪裡看過，歡迎提供。」不放搜尋連結。
- 臺灣記憶（國家圖書館）：授權要事先申請，且除「電子資源」目的外不含網路公開傳輸，不收錄；詳見對話紀錄與 `notes/對照表-文史軌跡31筆重新搜尋-2026-12-10.md`。
- 版本：v10.17.2；history.js?v=6、history.css?v=3。
- 修正（23:58，Asia/Taipei，UTC+8）：縮圖原本 hover 會放大，而 MapLibre 標記用 transform 定位，放大會覆蓋定位造成縮圖晃動跳位。已移除放大與過渡動畫，hover 只改邊框顏色；history.css?v=4。
- 再修正（23:59）：全站 button 樣式帶有 transition，會讓縮圖標記跟著地圖平移時延遲滑動（晃動主因）；`.hist-thumb` 設 `transition:none`，history.css?v=5。

## 文史軌跡改為主題圖資（2026-12-10 23:58，Asia/Taipei，UTC+8，v10.17.3）

- 使用者指示：文史軌跡放進「主題圖資」，不再用地圖右上的浮動切換鈕。
- `web/projects/index.json` 新增 `history` 項目，帶 `module:"history"`（沒有專案檔）。`studio.js` 對有 `module` 的主題：在「資料」分頁的主題圖資清單點一下開關；開啟後在「圖層」分頁最上方出現「文史軌跡」群組（28 張照片、移除整組）。
- 介面約定：外掛模組在 `window.STUDIO_MODULES[名稱]` 提供 `isOn / set / toggle / count / hint`，狀態改變時送出 `studio-module-change` 事件，`studio.js` 重畫兩個分頁。`#history` 網址仍可直接開啟。
- 移除 `#historyBtn` 與 `.hist-chip` 樣式。版本檔：studio.js?v=10.17.3、history.js?v=7、history.css?v=6、PROJ_VER 20261210-2350。
- 已驗證：資料頁點開 → 28 個縮圖出現、圖層頁有群組 → 移除整組後縮圖與群組消失。未測：手機寬度；開啟後再開別的主題圖資、存專案檔（文史軌跡不寫進專案檔，重開需再點一次）。
