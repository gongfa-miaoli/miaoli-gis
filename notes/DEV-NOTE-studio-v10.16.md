# DEV-NOTE｜studio v10.16.0　操作說明與新手引導

- 時間：2026-12-10 22:22（Asia/Taipei，UTC+08:00）
- 依據：使用者 2026-12-10 22:14「依據你的建議，把這些完善」；22:19「PDF 版與使用統計不用做」
- 對應決策：SPEC ADR-54；修補腳本：`_work/v10/patch_v116.py`；備份：`_backup/studio-v10.15/`

## 新增檔案
- `web/studio-help.js`：歡迎卡、導覽、任務卡、「?」選單、一次性提示（約 150 行）。
- `web/help/tour.json`：全部文字與步驟；改說法只改這個檔。
- `web/help.html`：操作說明頁（快速上手、三個練習、手機、名詞表、常見問題、資料與授權），可直接列印。
- `web/vendor/driver.js.iife.js`、`driver.css`、`driver.LICENSE`：driver.js 1.14.0（MIT）。

## 修改
- `studio.js`：`window.STUDIO.ui`（showTab、unfold、fold、narrow、themes、hasTheme、openTheme、openKid、openToolbox、closeMenus）；載入完成發出 `studio-ready`；圖層分頁空白時附「到資料挑主題」按鈕。
- **修正**：v10.11 加的註解吃掉同一行後面的程式，村里界的偏好還原與工具列、圖例重繪沒有執行；已拆成兩行。
- `studio.html`：「?」按鈕、說明選單、driver.js 與 studio-help.js；`studio.js?v=10.16.0`、`studio.css?v=10.16.0`。
- `studio.css`：「?」、選單、歡迎卡、導覽外框配色、手機排列。

## 驗證（Chrome，本機）
- 清除紀錄後首次進站：歡迎卡出現，三張主題捷徑；按「60 秒導覽」自動開公園近用，約 1 秒後導覽開始。
- 電腦導覽 6 步依序框到：標頭小卡、主題清單、圖層、圖例、分析步驟、工具箱。
- 任務卡「哪幾條街是早餐街？」：自動開早餐店，3 步依序框到分析步驟、右側結果、地圖；完成後記錄打勾。
- 任務卡「自己加一步分析」：框到「加一步分析」、自動開工具箱、最後關閉。
- 手機寬 390 px：導覽 4 步，對話框寬 364 px 不超出畫面。
- `help.html` 回應 200；主控台無錯誤。
