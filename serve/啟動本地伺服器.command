#!/bin/zsh
# 雙擊即可啟動苗栗市底圖工作台（http://127.0.0.1:8080），關閉此視窗即停止
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$(dirname "$0")/.."
echo "啟動中：http://127.0.0.1:8080"
caddy run --config serve/Caddyfile --adapter caddyfile
