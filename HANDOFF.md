# HANDOFF｜苗圖紙（苗栗市地圖工作台）

- 更新時間：2026-12-11 00:12（Asia/Taipei，UTC+08:00）
- 目前版本：studio v10.17.4（2026-12-11 00:12；新增主題圖資「舊鐵道路網」（1921 堡圖描圖初稿）；文史軌跡列為主題圖資、28 張老照片縮圖標記、30 筆標為傳聞有照片；見 `notes/DEV-NOTE-studio-v10.17.md`）。v10.16.0 已上線 https://gongfa-miaoli.github.io/miaoli-gis/ ；v10.17.4 尚未推送，推送 main 即自動部署。
- 下一步（依序）：① 31 筆 NEEDS_SEARCH 重新比對（老照片類，舊站資料沒搬到新站）② 投稿已改用許願池表單（不用另建） ③ 糖鐵與人力板車路線：1921 堡圖沒有，需 1930–40 年代地圖；縱貫鐵道已描初稿待你核對 ④ 手機實機、歷史圖、維修切換手動檢查 ⑤ 樂圾車車賽
- 規格：`SPEC.md`（ADR-01～55；36 待開發；35 已由 39 取代）。改決策請新增 ADR 取代。
- AI 協作入口：`AGENTS.md`（檔案地圖、段落索引、`window.STUDIO` 狀態介面、測試方式）。
- 規劃歷程：`notes/規劃單-改版規劃歷程-2026-12-05至12-09.md`（原 Claude 文件轉存，不再更新）
- 進度：`progress/milestones.json`、`progress/log.json`。**每次發版都要更新**。
- 資料來源與授權：`catalog/sources.md`；資料稽核報告：`docs/audit/`

## 網址

- studio：http://127.0.0.1:8080/studio.html
- 第一代（凍結，studio 不再連結）：http://127.0.0.1:8080/
- 啟動：雙擊 `serve/啟動本地伺服器.command`，或 `make serve`

## 目錄

| 位置 | 用途 |
|---|---|
| `SPEC.md`、`HANDOFF.md`、`version.json` | 規格、交接、版本 |
| `notes/` | DEV-NOTE（每版一份）、規劃單、討論單、分析單、驗收單 |
| `progress/` | 里程碑與工作紀錄（JSON） |
| `catalog/sources.md` | 資料來源與授權 |
| `design/` | 設計系統副本（線上版見 design/README.md） |
| `docs/audit/` | 各圖層的資料稽核報告 |
| `scripts/` | 建置腳本，依編號；順序見 `Makefile` |
| `data/raw → clean → analysis → publish` | 資料分層；`publish/tiles` 為 PMTiles |
| `web/projects/` | 站上專案（專案檔＋index.json），效果開啟時計算 |
| `web/` | 網站：`index.html`（第一代）、`studio.*`（studio）、`data/`（屬性與路網）、`vendor/`（第三方套件與授權） |
| `serve/` | Caddy 設定與啟動檔 |
| `exports/` | 使用者要保留的輸出成果（截圖等），依日期分資料夾 |
| `_backup/` | 改檔前備份，依版本 |
| `_work/` | 暫存與半成品 |
| `_to_delete/` | 待刪檔案；確認後由使用者刪除 |

## 工作規則（摘自 SPEC §5）

- 每版：DEV-NOTE 內文寫日期、時間、時區；更新本檔、`version.json`、`progress/`；同步 `?v=`；改檔前備份到 `_backup/`。
- 規劃與討論一律寫成 `notes/` 的 Markdown。
- 不刪檔，移到 `_to_delete/`。不提交、不推送 git，除非使用者要求。
- 只處理苗栗市市界內的資料。

## 已知問題

- 開啟符號編輯器後，地圖曾自行放大並選取「貓貍山公園」，之後無法重現（2026-12-09 21:30）。M0 追查。
- 列印排版沒有比例尺；路網流量尚無法完全重現通勤要道（驗收單）。
- 產生效果資料：`python3 scripts/34_pop_points.py`、`python3 scripts/35_entries.py`、`python3 scripts/36_geo_export.py`（需 geopandas；不要加 -I）。
- 上下游追溯、河道分級依線段數化方向判斷流向，圳路分合處可能中斷（DEV-NOTE v9.0）。
- 水圳與水路圖層含先前工作遺留的推估與雜訊，站上專案尚未純化（ADR-37）。

- 版本控制（2026-12-10 21:32 起）：專案已是 git repo，遠端 gongfa-miaoli/miaoli-gis。`.github/workflows/` 為受保護位置，AI 無法代改，需由使用者在終端機修改。


## 2026-12-11 01:05 Asia/Taipei（UTC+08:00）接手補充：v10.17.5
- 目前版本 10.17.5，本機未推送（含 10.17.4）。推送由使用者在自己的終端機執行。
- 舊鐵道路網已改版：見 notes/DEV-NOTE-studio-v10.17.md 的「v10.17.5」與 SPEC ADR-57。
- 下一步：用 1944 航照圳路對位糖鐵、用 1955 圖與 1953 臺糖鐵道網圖複核、處理板車（輕便軌道）、查街役場附近的其他設施。

## 2026-12-11 03:15 Asia/Taipei (UTC+08:00) v10.17.6（未推送）
- 舊鐵道路網加入 1925 輕便軌道（人力板車）5 條，來源 trace_litmap.json，色 #2F7F7A。
- 文史軌跡新增 公學校×2、小學校、警察直轄所、郵便電信局、市場，郡役所改用圖 2-15 位置。
- 待辦：街役場位置矛盾、兩篇掃描檔 OCR、糖鐵與板車的關係、舊官道圖層。
