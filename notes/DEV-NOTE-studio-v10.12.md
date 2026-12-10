# DEV-NOTE｜studio v10.12.0　第一波上線準備

- 時間：2026-12-10 17:33（Asia/Taipei，UTC+08:00）
- 依據：使用者 2026-12-10 17:25「以上線為目標……許願池應該要放到『標頭小卡』裡面常駐……達到第一波可以上線的程度……考量上線之後有手機使用者，你把窄頻瀏覽的設計做完善」
- 對應決策：SPEC ADR-50
- 修補腳本：`_work/v10/patch_v112.py`；備份：`_backup/studio-v10.11/`

## 改動
| 項目 | 檔案 |
|---|---|
| 圖磚改相對路徑（studio 與第一代） | `web/studio.js`、`web/app.js` |
| 網址入口轉到 studio；第一代改名 | `web/index.html`（新）、`web/legacy.html`（原 index.html 搬移） |
| 404 頁 | `web/404.html` |
| 網站狀態與維修畫面 | `web/site-status.js`、`web/status.json` |
| 許願池（標頭小卡常駐、預填欄位、未設定時說明視窗） | `web/studio.html`、`web/studio.js`、`web/studio.css` |
| 窄螢幕底部抽屜版面 | `web/studio.css`（≤720 px）、`web/studio.js`（layout 窄螢幕分支、`NARROW`） |
| 窄頻：省流量或 2G／3G 不載網路字型 | `web/studio.html` |
| 頁面描述、主題色、網站圖示 | `web/studio.html` |
| 組站腳本 | `scripts/90_build_site.sh` |
| 部署與切換狀態工作流程（待移到 `.github/workflows/`） | `deploy/workflows/pages.yml`、`deploy/workflows/site-status.yml` |
| 本機預演資料夾不進版本控制 | `.gitignore`（`web/_preview/`、`_site/`） |

## 驗證（Chrome）
- 本機預演 `web/_preview/miaoli-gis/`（模擬 `/repo名/` 前綴）：入口轉到 studio、垃圾清運主題 4 個圖層、PMTiles 全部回應 206、無 4xx。
- 維修畫面：預演 `web/_preview/m2/` 的 status.json 改 maintenance，顯示維修畫面；加 `#preview` 改為頂端預覽公告，主題照常開啟。
- 390 px 寬：標頭一列（苗圖紙、專案名、許願池、©）；抽屜收合只露分頁，點「圖層」拉開；點分析步驟時細部資訊從底部升起，圖例與工具列讓位；頁面無橫向捲動。
- 桌機：許願池在標頭小卡；未設定網址時開說明視窗；主題、圖例、分析正常。
- 主控台錯誤皆來自測試時以 iframe 取代頁面內容的殘留，正式頁面無錯誤。

## 預演資料夾
`web/_preview/miaoli-gis/`、`web/_preview/m2/` 為測試用（已排除於版本控制與組站），可移到 `_to_delete/`。
