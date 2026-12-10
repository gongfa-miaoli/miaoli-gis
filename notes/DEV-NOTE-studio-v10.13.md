# DEV-NOTE｜studio v10.13.0　許願池改 GitHub、拿掉左上紅圈、垃圾清運標註來源

- 時間：2026-12-10 20:51（Asia/Taipei，UTC+08:00）
- 依據：使用者 2026-12-10 20:49「許願表單，我不要用 google form……直接用 github 收集。以及左上『苗』那個紅圈整個不要……垃圾堆頭，只要標註來源就好，已確認。」
- 對應決策：SPEC ADR-51；修補腳本：`_work/v10/patch_v113.py`；備份：`_backup/studio-v10.12/`

## 改動
- 許願池：新增 `deploy/ISSUE_TEMPLATE/wish.yml`（GitHub Issue 表單，欄位：想許什麼願、說說看、你是、主題、地圖位置、頁面、版本）；按鈕組出 `github.com/<repo>/issues/new?template=wish.yml&theme=…&view=…&page=…&version=…`。repo 在 github.io 自動判斷，或由 status.json 的 repo 指定；判斷不到時開說明視窗。status.json 移除 wish、wishPrefill，改為 repo。維修畫面的許願池連結同步改用 GitHub。
- 標頭小卡：拿掉「苗」紅圈與其點擊事件；桌機左側收合時標頭小卡一併收起，左側面板上移；手機版標頭顯示「苗圖紙」文字。
- 垃圾清運：清運點、路線圖資說明與地圖署名、版權聲明加註「樂圾通（gup.com.tw）」。
- `studio.js?v=10.13.0`、`studio.css?v=10.13.0`。

## 驗證（Chrome）
- 紅圈已移除；許願池在模擬 repo「owner/miaoli-gis」時開啟 `/owner/miaoli-gis/issues/new`，帶入 template、page、theme（垃圾清運與堆頭）、view、version。
- 主控台無錯誤。
