#!/usr/bin/env bash
# 組合要發布的網站：web/ ＋ data/publish/tiles → 輸出資料夾
# 2026-12-10 17:33（Asia/Taipei，UTC+8）建立
# 用法：bash scripts/90_build_site.sh [輸出資料夾，預設 _site]
#   GitHub Actions 用 _site；本機預演可輸出到 web/_preview/<名稱>，再以 http://127.0.0.1:8080/_preview/<名稱>/ 開啟，
#   模擬 GitHub 專案頁「/repo名/」的網址前綴。
# 輸出資料夾必須不存在或是空的（本專案不刪檔，舊的預演請移到 _to_delete/）。
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:-_site}"
if [ -d "$out" ] && [ -n "$(ls -A "$out" 2>/dev/null)" ]; then
  echo "輸出資料夾 $out 已有內容，請換一個名稱或先移到 _to_delete/" >&2; exit 1
fi
mkdir -p "$out/tiles"
rsync -a --exclude "_preview" --exclude ".DS_Store" web/ "$out/"
rsync -a --exclude ".DS_Store" data/publish/tiles/ "$out/tiles/"
touch "$out/.nojekyll"
n=$(find "$out" -type f | wc -l | tr -d ' ')
sz=$(du -sh "$out" | cut -f1)
big=$(find "$out" -type f -size +50M | head -1)
echo "網站已組合：$out（$n 個檔，$sz）"
if [ -n "$big" ]; then echo "注意：有超過 50 MB 的檔案：$big" >&2; fi
