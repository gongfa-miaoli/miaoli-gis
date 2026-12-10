# DEV-NOTE｜studio v10.14.0　許願池改用 Google 表單站內嵌入

- 時間：2026-12-10 21:15（Asia/Taipei，UTC+08:00）
- 依據：使用者 2026-12-10 21:11「那我給你的問卷 https://forms.gle/31WweTJNsBe45qGK9」
- 對應決策：SPEC ADR-52；修補腳本：`_work/v10/patch_v114.py`；備份：`_backup/studio-v10.13/`

## 改動
- 讀取表單結構：三題，代號 entry.1316060410（類別）、entry.137344685（說說看）、entry.1405310140（聯絡方式）。
- 許願池按鈕開站內小視窗，嵌入表單（embedded=true）；「說說看」預先帶入「主題｜地圖位置｜版本」；附「在新分頁開啟」。手機全螢幕。
- `web/status.json`：wish＝表單網址、wishPrefill.context＝entry.137344685；移除 repo。
- 維修畫面的許願池連結改用表單網址。
- 桌機左側收合時，標頭小卡縮成一列，許願池常駐。
- `deploy/ISSUE_TEMPLATE/wish.yml` 移到 `_to_delete/deploy/ISSUE_TEMPLATE/`；上線單指令同步拿掉 ISSUE_TEMPLATE 與標籤建立。

## 驗證（Chrome）
- 公園近用主題按許願池：小視窗顯示表單，「說說看」帶入「主題：公園近用｜地圖位置：12.7/24.5616/120.8889｜版本：10.14.0」。
- 左側收合：標頭顯示苗圖紙、許願池、©。
