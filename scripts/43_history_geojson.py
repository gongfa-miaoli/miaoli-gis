#!/usr/bin/env python3
"""文史軌跡：把授權檢查結果（license_check.json）與摘要（summaries.json）合成網站圖層（43_history_geojson.py）

建立：2026-12-10 22:58 Asia/Taipei（UTC+8）
用法：python3 scripts/43_history_geojson.py
輸入：data/curation/history/license_check.json、summaries.json
輸出：web/data/history.geojson；若 license_check 的 local_photo 有檔，複製到 web/data/history/photos/
規則：
  photo_action = show / show_asis 才放照片；link_only 只放連結。
  有本機副本用站內網址，沒有則先連回來源（photo_src = remote）。
  thumb：地圖上顯示的縮圖；rumor=1 代表舊地圖寫有照片，但新站找不到對應來源（傳聞有照片，歡迎提供）。
  摘要沒寫的筆數會列出來，網站上該筆摘要留空。
"""
import json, re, shutil, shutil as _sh, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data/curation/history"
OUT = ROOT / "web/data/history.geojson"
PH = ROOT / "web/data/history/photos"
TH = ROOT / "web/data/history/thumbs"   # 地圖上的縮圖標記（正方形 128 px）


MAXW = 900  # 小視窗只需要這個寬度；原圖留在 data/raw/history/photos/


def resize(src, dst):
    """縮成 MAXW 寬的 JPEG（PIL → macOS sips → 原樣複製）。"""
    try:
        from PIL import Image, ImageOps
        im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
        if im.width > MAXW:
            im = im.resize((MAXW, round(im.height * MAXW / im.width)), Image.LANCZOS)
        im.save(dst, "JPEG", quality=82, optimize=True)
    except ImportError:
        if _sh.which("sips"):
            subprocess.run(["sips", "-Z", str(MAXW), "-s", "format", "jpeg", "-s", "formatOptions", "82", str(src), "--out", str(dst)], check=True, capture_output=True)
        else:
            shutil.copy2(src, dst)


def thumb(src, dst, size=128):
    """地圖縮圖：置中裁成正方形。需要 PIL；沒有就略過（標記退回圓點）。"""
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return False
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    im = ImageOps.fit(im, (size, size), Image.LANCZOS, centering=(0.5, 0.4))
    im.save(dst, "JPEG", quality=78, optimize=True)
    return True


def main():
    rows = json.loads((SRC / "license_check.json").read_text(encoding="utf-8"))
    summ = json.loads((SRC / "summaries.json").read_text(encoding="utf-8"))
    PH.mkdir(parents=True, exist_ok=True)
    TH.mkdir(parents=True, exist_ok=True)
    feats, nosum = [], []
    for r in rows:
        if r["status"] == "EXCLUDED":
            continue  # 明鋒攝影社：汰除
        s = summ.get(r["old_id"], {})
        if not s.get("summary"):
            nosum.append(r["name"])
        name = re.sub(r"\s*[(（]\d{3,4}年?代?[)）]\s*$", "", r["name"]).strip()
        m = re.search(r"\((CC[^)]*|PDM[^)]*)\)", r.get("img_license_raw", ""))
        lic = (m.group(1).replace(" +", "") if m else r.get("img_license", "")) or ""
        action = r["photo_action"]
        photo, src, th = "", "", ""
        if action in ("show", "show_asis"):
            lp = ROOT / r["local_photo"] if r.get("local_photo") else None
            if lp and lp.exists():
                dst = PH / (lp.stem + ".jpg")
                if not dst.exists() or dst.stat().st_mtime < lp.stat().st_mtime:
                    resize(lp, dst)
                photo, src = f"data/history/photos/{dst.name}", "local"
                td = TH / dst.name
                if (td.exists() and td.stat().st_mtime >= dst.stat().st_mtime) or thumb(dst, td):
                    th = f"data/history/thumbs/{dst.name}"
            elif r.get("img_url"):
                photo, src = r["img_url"], "remote"
        title = r.get("tcmb_title") or name
        credit = f"{title} / {r.get('creator') or '創作者見原始頁面'} / {lic or '授權見原始頁面'} / {r.get('unit') or '建檔單位見原始頁面'} @ 國家文化記憶庫" if r["status"] == "OK" else ""
        ym = re.search(r"[(（](\d{3,4})年?(代?)[)）]\s*$", r["name"])
        year = s.get("year") or (ym.group(1) + ("年代" if ym.group(2) else "") if ym else "")
        kind = s.get("type") or ("老照片" if ym else "")
        link = r.get("tcmb_url") or ""   # 找不到對應頁面的不放搜尋連結（搜尋結果不相干）
        feats.append({"type": "Feature",
                      "geometry": {"type": "Point", "coordinates": [float(r["lon"]), float(r["lat"])]},
                      "properties": {"id": r["old_id"], "name": name, "kind": kind, "year": year,
                                     "summary": s.get("summary", ""), "photo": photo, "photo_src": src,
                                     "asis": 1 if action == "show_asis" else 0, "lic": lic, "nc": 1 if "NC" in lic else 0,
                                     "thumb": th, "credit": credit, "link": link,
                                     "link_label": "看原始資料" if link else "", "rumor": 0 if r["status"] == "OK" else 1,
                                     "has_photo": 1 if photo else 0}})
    # 官署與舊址（2026-12-11 加入）：位置由文獻、門牌或使用者指認，沒有照片
    for o in json.loads((SRC / "officials.json").read_text(encoding="utf-8")):
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [o["lon"], o["lat"]]},
                      "properties": {"id": o["id"], "name": o["name"], "kind": o["kind"], "year": o["year"], "summary": o["summary"],
                                     "photo": "", "photo_src": "", "asis": 0, "lic": "", "nc": 0, "thumb": "", "credit": "資料來源：" + o["source"],
                                     "link": "", "link_label": "", "rumor": 0, "has_photo": 0}})
    OUT.write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"寫入 {OUT.relative_to(ROOT)}：{len(feats)} 筆，其中有照片 {sum(f['properties']['has_photo'] for f in feats)} 筆")
    if nosum:
        print("尚無摘要：", "、".join(nosum))


if __name__ == "__main__":
    main()
