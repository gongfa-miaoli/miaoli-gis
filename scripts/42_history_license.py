#!/usr/bin/env python3
"""文史軌跡：舊「超不精準地圖」資料的授權檢查（42_history_license.py）

建立：2026-12-10 22:45 Asia/Taipei（UTC+8）
只用 Python 標準函式庫，在本機終端機執行（雲端工作區連不到 tcmb.culture.tw）。

用法：
  python3 scripts/42_history_license.py kml                # 下載舊地圖 KML 到 data/raw/history/
  python3 scripts/42_history_license.py check --limit 3    # 試做：只查前 3 筆
  python3 scripts/42_history_license.py check --ids 203003 # 只查指定編號（新站編號）
  python3 scripts/42_history_license.py check              # 全部
  python3 scripts/42_history_license.py check --download   # 同時下載「可顯示」的照片（本機，不進 git）
  python3 scripts/42_history_license.py parse 某頁.html    # 離線解析一個已存的網頁，除錯用

輸出：
  data/curation/history/license_check.csv   一筆一列，給人或 AI 模型複核（進 git）
  data/curation/history/license_check.json  同內容
  data/curation/history/remap.json         舊編號→新站編號的人工對照（check 會自動套用）
  data/raw/history/cache/*.html             抓過的原始網頁（重跑不重抓）
  data/raw/history/photos/*                 --download 的照片

判斷規則寫在 RULES，與 notes/指南-文史軌跡照片授權判斷-2026-12-10.md 一致。
苗圖紙是開源、非商業網站，CC BY-NC 類授權可以顯示。
"""
import csv, html, json, re, sys, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data/raw/history"
CACHE = RAW / "cache"
PHOTOS = RAW / "photos"
OUT = ROOT / "data/curation/history"
KML = RAW / "old_map.kml"
KML_URL = "https://www.google.com/maps/d/kml?mid=1_cAKUNGwZLVibxXxj8QsxCl-SpxjQEnF&forcekml=1"
TCMB = "https://tcmb.culture.tw"
UA = "miaoli-gis license check (+https://gongfa-miaoli.github.io/miaoli-gis/)"
DELAY = 2.0  # 秒；對文化部網站客氣一點

# 授權代碼：比對順序由長到短，避免 CC BY-NC-ND 被當成 CC BY
LIC_PATTERNS = [
    ("PDM", r"公眾領域|Public Domain|PDM"),
    ("CC0", r"CC0|CC 0"),
    ("OGDL", r"政府資料開放授權"),
    ("CC BY-NC-ND", r"CC BY-NC-ND|姓名標示-非商業性-禁止改作"),
    ("CC BY-NC-SA", r"CC BY-NC-SA|姓名標示-非商業性-相同方式分享"),
    ("CC BY-NC", r"CC BY-NC|姓名標示-非商業性"),
    ("CC BY-ND", r"CC BY-ND|姓名標示-禁止改作"),
    ("CC BY-SA", r"CC BY-SA|姓名標示-相同方式分享"),
    ("CC BY", r"CC BY|姓名標示"),
    ("ARR", r"著作權所有|保留所有權利|All Rights Reserved|僅供瀏覽"),
]

# 照片在苗圖紙上的處理方式（非商業網站）
RULES = {
    "PDM": ("show", "可顯示，可縮圖"),
    "CC0": ("show", "可顯示，可縮圖"),
    "OGDL": ("show", "可顯示，可縮圖"),
    "CC BY": ("show", "可顯示，可縮圖"),
    "CC BY-SA": ("show", "可顯示，縮圖沿用 CC BY-SA"),
    "CC BY-NC": ("show", "可顯示，限非商業"),
    "CC BY-NC-SA": ("show", "可顯示，限非商業，縮圖沿用 CC BY-NC-SA"),
    "CC BY-ND": ("show_asis", "原樣顯示：只等比縮放，不裁切、不調色、不疊字"),
    "CC BY-NC-ND": ("show_asis", "原樣顯示：只等比縮放，不裁切、不調色、不疊字；限非商業"),
    "ARR": ("link_only", "不顯示照片，只放原始資料連結"),
    "": ("link_only", "授權不明，不顯示照片，只放原始資料連結"),
}

FIELDS = ["n", "name", "lon", "lat", "old_code", "old_id", "status", "tcmb_url",
          "tcmb_title", "title_match", "unit", "creator", "img_license_raw", "img_license",
          "text_license_raw", "text_license", "photo_action", "photo_note",
          "img_url", "credit", "search_url", "local_photo", "todo"]


def lic_code(raw):
    for code, pat in LIC_PATTERNS:
        if raw and re.search(pat, raw, re.I):
            return code
    return ""


def get(url, binary=False):
    """先用 urllib；python.org 版 Python 沒裝憑證時（CERTIFICATE_VERIFY_FAILED），改用系統 curl（讀 macOS 鑰匙圈）。
    不關閉憑證驗證。也可以執行 /Applications/Python 3.x/Install Certificates.command 一次解決。"""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as r:
            data, final = r.read(), r.geturl()
    except urllib.error.URLError as e:
        if "CERTIFICATE_VERIFY_FAILED" not in str(e):
            raise
        import subprocess
        # -L 跟隨轉址；-w 把最終網址接在內容後面，用特殊標記切開
        mark = b"\n@@FINAL@@"
        out = subprocess.run(["curl", "-sSL", "--max-time", "30", "-A", UA, "-w", mark.decode() + "%{url_effective}", url],
                             capture_output=True, check=True).stdout
        data, _, final = out.rpartition(mark)
        final = final.decode()
    return (data, final) if binary else (data.decode("utf-8", "replace"), final)


# ---------- KML ----------
def cmd_kml():
    RAW.mkdir(parents=True, exist_ok=True)
    text, _ = get(KML_URL)
    KML.write_text(text, encoding="utf-8")
    print("已存", KML.relative_to(ROOT), len(text), "字元")


def read_kml(path=KML):
    ns = {"k": "http://www.opengis.net/kml/2.2"}
    root = ET.parse(path).getroot()
    rows = []
    for folder in root.iter("{%s}Folder" % ns["k"]):
        fname = (folder.findtext("k:name", "", ns) or "")
        if "文史軌跡" not in fname and "明鋒" not in fname:
            continue
        for pm in folder.findall("k:Placemark", ns):
            pt = pm.find(".//k:Point/k:coordinates", ns)
            if pt is None:
                continue  # 線（糖鐵）另案處理
            lon, lat = pt.text.strip().split(",")[:2]
            desc = pm.findtext("k:description", "", ns) or ""
            m = re.search(r"memory\.culture\.tw/Home/Detail\?[^\s\"'<]*", desc, re.I)
            old_id = old_code = ""
            if m:
                q = urllib.parse.parse_qs(urllib.parse.urlparse("https://" + html.unescape(m.group(0))).query)
                q = {k.lower(): v[0] for k, v in q.items()}
                old_id, old_code = q.get("id", ""), q.get("indexcode", "")
            rows.append({"name": (pm.findtext("k:name", "", ns) or "").strip(),
                         "lon": lon, "lat": lat, "old_id": old_id, "old_code": old_code,
                         "folder": fname, "desc": desc})
    for i, r in enumerate(rows, 1):
        r["n"] = i
    return rows


# ---------- tcmb 網頁解析 ----------
def parse_tcmb(page):
    def one(pat):
        m = re.search(pat, page, re.S)
        return html.unescape(m.group(1)).strip() if m else ""
    out = {
        "tcmb_title": one(r"<h2[^>]*>([^<]+)</h2>") or one(r"<title>([^<｜|]+)"),
        "img_license_raw": one(r'title="數位物件授權：([^"\[]+)'),
        "text_license_raw": one(r'title="描述文字授權：([^"\[]+)'),
        "unit": one(r"建檔單位(?:<[^>]+>|\s)+([^<]{2,40})<"),
        "img_url": "",
    }
    i = page.find("查看大圖")
    if i > 0:
        imgs = re.findall(r'src="(https?://[^"]+?\.(?:jpe?g|png|webp|gif))"', page[max(0, i - 3000):i], re.I)
        if imgs:
            out["img_url"] = html.unescape(imgs[-1])
    plain = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style).*?</\1>", "", page, flags=re.S))))
    m = re.search(r"創作者 ([^\s]{1,20}(?: [^\s]{1,10})?) (?:時間資訊|地點資訊|關鍵詞|基本資訊)", plain)
    out["creator"] = m.group(1).strip() if m else ""
    out["found"] = bool(out["img_license_raw"] or out["text_license_raw"] or out["unit"])
    return out


def norm(s):
    return re.sub(r"[\s（）()〔〕\[\]年代0-9]", "", s or "")


def judge(row, info):
    """把網頁解析結果轉成判斷。只做機械判斷，模稜兩可的交給人或 AI 複核（todo 欄）。"""
    todo = []
    row.update({k: info.get(k, "") for k in ("tcmb_title", "img_license_raw", "text_license_raw", "unit", "img_url", "creator")})
    row["img_license"] = lic_code(row["img_license_raw"])
    row["text_license"] = lic_code(row["text_license_raw"])
    a, b = norm(row["name"]), norm(row["tcmb_title"])
    row["title_match"] = "Y" if a and b and (a in b or b in a) else "N"
    if row["title_match"] == "N":
        todo.append("標題與舊地圖不同；舊編號相同即為同一筆，標題以記憶庫為準")
    action, note = RULES.get(row["img_license"], RULES[""])
    if not row["img_url"]:
        action, note = "link_only", "此筆沒有照片"
    elif not row["img_license_raw"]:
        todo.append("找不到照片授權字樣，人工看網頁")
    row["photo_action"], row["photo_note"] = action, note
    lic_label = row["img_license_raw"] or "授權待查"
    row["credit"] = f"{row['tcmb_title'] or row['name']} / {row['creator'] or '創作者見原始頁面'} / {lic_label} / {row['unit'] or '建檔單位待補'} @ 國家文化記憶庫"
    if not row["creator"]:
        todo.append("網頁沒有「創作者」欄；確認後再決定是否填「不詳」")
    return todo


def search_url(name):
    kw = re.sub(r"[（(].*?[)）]", "", name).strip()
    return f"{TCMB}/zh-tw/datasearch?keyword={urllib.parse.quote(kw)}&limit=10&offset=0&sort=relevance&order=desc&isFuzzyMode=false&query=%7B%7D"


def cmd_check(args):
    if not KML.exists():
        sys.exit("先執行：python3 scripts/42_history_license.py kml")
    rows = read_kml()
    ids = set()
    if "--ids" in args:
        ids = set(args[args.index("--ids") + 1].split(","))
    limit = int(args[args.index("--limit") + 1]) if "--limit" in args else 0
    download = "--download" in args
    CACHE.mkdir(parents=True, exist_ok=True)
    remap_file = OUT / "remap.json"   # 舊編號 → 新站編號（人工確認過的重新比對結果）
    remap = json.loads(remap_file.read_text(encoding="utf-8")) if remap_file.exists() else {}
    out, fetched = [], 0
    for r in rows:
        if r["old_id"] in remap:
            r["old_code"], r["old_id"] = remap[r["old_id"]]["code"], remap[r["old_id"]]["id"]
        if ids and r["old_id"] not in ids:
            continue
        row = {k: "" for k in FIELDS}
        row.update({k: r[k] for k in ("n", "name", "lon", "lat", "old_code", "old_id")})
        todo = []
        code = r["old_code"]
        if "明鋒" in r["folder"] or "明鋒" in r["desc"]:
            row["status"], row["photo_action"] = "EXCLUDED", "link_only"
            row["photo_note"] = "明鋒攝影社照片，使用者決定汰除（2026-12-10 22:53）"
            todo.append("已汰除，不上線")
        elif not r["old_id"] or code.lower() == "online_metadata":
            row["status"], row["photo_action"] = "NEEDS_SEARCH", "link_only"
            row["search_url"] = search_url(r["name"])
            todo.append("舊站資料沒有搬到新站，用 search_url 重新找；找到後把 indexCode 和 id 填回再跑一次")
        else:
            if limit and fetched >= limit:
                continue
            row["tcmb_url"] = f"{TCMB}/zh-tw/detail?indexCode={code}&id={r['old_id']}"
            cache = CACHE / f"{code}_{r['old_id']}.html"
            try:
                if cache.exists():
                    page = cache.read_text(encoding="utf-8")
                else:
                    page, final = get(row["tcmb_url"])
                    fetched += 1
                    time.sleep(DELAY)
                    if "/404" in final:
                        page = ""
                    cache.write_text(page, encoding="utf-8")
                info = parse_tcmb(page) if page else {"found": False}
            except Exception as e:  # 網路錯誤：記下來，下次重跑
                info = {"found": False}
                todo.append(f"抓取失敗：{e}")
            if not info.get("found"):
                row["status"], row["photo_action"] = "NOT_FOUND", "link_only"
                row["search_url"] = search_url(r["name"])
                todo.append("新站找不到這個編號，用 search_url 重新找")
            else:
                row["status"] = "OK"
                todo += judge(row, info)
                if download and row["photo_action"] in ("show", "show_asis") and row["img_url"]:
                    PHOTOS.mkdir(parents=True, exist_ok=True)
                    ext = Path(urllib.parse.urlparse(row["img_url"]).path).suffix or ".jpg"
                    dest = PHOTOS / f"{code}_{r['old_id']}{ext}"
                    if not dest.exists():
                        data, _ = get(row["img_url"], binary=True)
                        dest.write_bytes(data)
                        time.sleep(DELAY)
                    row["local_photo"] = str(dest.relative_to(ROOT))
        row["todo"] = "；".join(todo)
        out.append(row)
        print(f"{row['n']:>3} {row['status']:<17} {row['photo_action']:<9} {row['img_license'] or '-':<12} {row['name']}")
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "license_check.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(out)
    (OUT / "license_check.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    stat = {}
    for r in out:
        stat[r["status"]] = stat.get(r["status"], 0) + 1
    print("\n合計", len(out), "筆", stat, "→", (OUT / "license_check.csv").relative_to(ROOT))


def cmd_parse(path):
    info = parse_tcmb(Path(path).read_text(encoding="utf-8"))
    info["img_license"] = lic_code(info["img_license_raw"])
    info["text_license"] = lic_code(info["text_license_raw"])
    info["photo_action"] = RULES.get(info["img_license"], RULES[""])
    print(json.dumps(info, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] not in ("kml", "check", "parse"):
        sys.exit(__doc__)
    {"kml": lambda: cmd_kml(), "check": lambda: cmd_check(a[1:]), "parse": lambda: cmd_parse(a[1])}[a[0]]()
