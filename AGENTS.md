# AGENTS.md｜給 AI 協作者的入口

- 更新：2026-12-10 00:30（Asia/Taipei，UTC+08:00），studio v10.0.0
- 對象：Claude 或其他 AI 協作者。人類讀者請從 `HANDOFF.md` 開始。
- 目的：先讀這份就能找到檔案、看懂頁面狀態，少讀整份程式、少截圖。

## 1. 先讀這三份

1. `HANDOFF.md`：目前版本、下一步、已知問題。
2. `SPEC.md`：決策紀錄（ADR）。改決策請新增 ADR 取代，不改寫舊的。
3. 最新的 `notes/DEV-NOTE-studio-v*.md`：這一版改了什麼。

## 2. 工作規則（摘自 SPEC §5，必守）

- 使用者語言：繁體中文、台灣用語；文件內文寫日期、時間、時區（Asia/Taipei）。
- 只處理苗栗市市界內的資料。
- 規劃、分析寫成 `notes/` 的 Markdown，不開線上文件。
- 改檔前備份到 `_backup/studio-v版本/`；不刪檔，移到 `_to_delete/`；暫存放 `_work/`。
- 每版更新：DEV-NOTE、HANDOFF、`version.json`、`progress/`、`studio.html` 的 `?v=`。
- 不提交、不推送 git，除非使用者要求。
- 使用者說「唯讀分析」時只分析，不改程式。

## 3. 檔案地圖

| 檔案 | 內容 |
|---|---|
| `web/studio.html` | 頁面骨架；區塊以 `data-ai` 標記。第十版：左側單一面板（`#projPane`、`#layPane`、`#catPane`），右側工作區 `#sideBox`，條件表單 `#fxPop` 固定在右側（class `docked`） |
| `web/studio.js` | 介面與狀態（單一 IIFE）。檔頭有段落索引，用 `grep -n "§名稱"` 跳轉 |
| `web/studio-fx.js` | 一般效果的登錄表與計算（純函式，不碰 DOM）。新增工具：在 `TOOLS` 登錄、在 `RUN` 實作 |
| `web/studio-iso.js` | 路網引擎（可達範圍、最近距離、服務分區、路網流量），門牌人口 |
| `web/studio.css` | 樣式；第九版新增段在檔尾 |
| `web/data/attrs/<id>.json` | 站上圖層屬性表（顯示、列表用） |
| `web/data/geo/<id>.geojson` | 站上線、面圖層的完整幾何（效果用；`scripts/36_geo_export.py`） |
| `web/data/pop_points.json`、`villages.geojson`、`iso_graph.json` | 門牌推估人口、村里界、路網 |
| `web/projects/` | 站上專案（專案檔＋index.json） |
| `web/vendor/` | 第三方套件與授權（MapLibre、Turf.js、terra-draw 等） |

### studio.js 段落索引

`§TOKENS` 設計 tokens｜`§CATALOG` 站上圖資目錄｜`§STATE` 狀態｜`§STYLE` 樣式→MapLibre｜`§LAYERS` 新增與移除｜`§CARDS` 圖層卡片｜`§SIDE` 右側細部資訊｜`§FX-NET` 路網效果工具列｜`§FX-MENU` 效果選單｜`§FX-GEN` 一般效果參數與計算｜`§MEASURE` 量測｜`§TABLE` 資料列｜`§PROJECT` 專案檔｜`§AI-API` 狀態介面

## 4. 資料模型（ADR-01、23）

- 圖資（站上或使用者的資料）→ 圖層（`layers[]`，上方在前）→ 效果 → 子圖層（`kind:"analysis"`，`parent` 指向最上層圖層）。
- 子圖層的 `analysis = {tool, params, result, at, note, inputUid}`；`inputUid` 是實際輸入的圖層（效果串接時可能是另一個子圖層）。
- 專案檔格式 `miaoli-studio-project` v1：`layers[].parentIndex`、`inputIndex` 以陣列索引保存關係。

## 5. 看狀態：用 window.STUDIO，不必截圖

在瀏覽器主控台或自動化工具（例如 Claude in Chrome 的 javascript_tool）：

```js
STUDIO.state()        // 專案名稱、是否未存、視角、右側模式、選取、所有圖層（uid、名稱、幾何、筆數、父層、工具、輸入）
STUDIO.manifest()     // 七大類、工具登錄表（參數、怎麼讀）、站上圖資目錄、頁面區塊
STUDIO.layer(uid)     // 單一圖層：欄位、效果參數與摘要、前三筆屬性
STUDIO.effectsFor(uid)// 這個圖層可用的效果
STUDIO.project()      // 目前的專案檔物件（不下載）
```

會改變畫面與專案（等同使用者操作）：

```js
await STUDIO.addSite("bfast_shops")                 // 回傳 uid
await STUDIO.apply("hex", uid, {cell:"250"})        // 一般效果；回傳 {uid, name, summary}
await STUDIO.apply("lisa", hexUid, {field:"處數"})   // 效果串接：輸入可以是子圖層
await STUDIO.apply("trace", lineUid, {}, {pick:3})  // 需要指定一筆的工具
await STUDIO.apply("iso", uid, {mode:"walk"})       // 路網效果（以整個圖層為起點）
await STUDIO.apply("addone", uid, {maxMin:10, k:3})  // 再設一處放哪裡（v10.2，路網工具）
await STUDIO.apply("street", uid, {dist:40, axis:4})  // 沿街密度（v10.1），街道底圖 data/geo/_streets.geojson
STUDIO.select(uid, i); STUDIO.open(uid)
await STUDIO.openProject(projectObject)
```

頁面上的 `data-ai` 標記：`map`、`fx-toolbar`、`toolbox`、`measure`、`legend-toggle`、`output`、`add-step`、`project-step`、`layers`、`layer-card`（另有 `data-ai-geom`、`data-ai-kind`）、`apply-effect`、`effect-menu`、`effect:<工具>`、`effect-params`、`effect-form:<工具>`、`inspector`、`how-to-read`、`catalog`、`projects`、`table`、`legend`。

v10.2（2026-12-10 11:55）：左側分頁為「資料」（#catPane：主題圖資＋單一圖資）與「圖層」（#layPane）；左上 #brandBox 放網站名稱、版權聲明（#aboutDlg）、我的專案；圖層的 `theme` 記錄所屬主題圖資。

資料純化（v10.1，2026-12-10 10:30 Asia/Taipei）：目錄項目有 `grade`（既有圖資／研究繪製／推估）；`retired:true` 的項目不在目錄與 manifest，只為舊專案檔保留。水圳只用 `research_waterways`（欄位「查證」：已確認來源／待查證，待查證以虛線畫在 `u<uid>-d`）。

## 6. 測試方式

- 伺服器：`http://127.0.0.1:8080/studio.html`（Caddy，`serve/`）。改檔後把 `?v=` 加一，或網址加 `?r=N` 強制重新載入。
- 頁面有未儲存的專案時，離開會跳出確認；自動化導覽時用強制導覽，或先用 `STUDIO.state().dirty` 檢查。
- 驗收以 `STUDIO.apply()` 跑一輪工具、比對 `summary`，再截一張圖看外觀；讀主控台錯誤時過濾掉 html-to-image 讀取外部字型 CSS 的既有錯誤。
- 語法檢查：`node --check web/studio.js web/studio-fx.js`。
- 不觸發下載；要驗證匯出時攔截內容。

## 7. 新增一個效果的步驟

1. 在 `studio-fx.js` 的 `TOOLS` 加一筆：`group`、`tier`（依 ADR-22 的四個條件判斷）、`engine:"turf"`、`in`、`out`、`params`、`read`（怎麼讀，含限制）。
2. 在 `RUN` 實作，回傳 `{gj, name, style, summary, table}`。
3. 在 `studio.js` 的 `TOOL_SVG` 加圖示；分類欄位的固定色加到 `SEM`。
4. 用 `STUDIO.apply()` 測試，再寫 DEV-NOTE。
