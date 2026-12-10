#!/usr/bin/env python3
"""農田水利署苗栗管理處「農田水利設施範圍」公告清冊（PDF）→ 苗栗市範圍內渠道起迄點。
公告只給起點與迄點座標（TWD97），路線本身要靠 OSM、舊圖與等高線判讀。
輸出 GPKG 圖層 ia_endpoints（點）並列出與 OSM 水路名稱比對結果。
用法：python -I scripts/08_ia_canals.py   （需 pdftotext，poppler-utils）
"""
import re, shutil, subprocess
from pathlib import Path
import geopandas as gpd, pandas as pd
from shapely.geometry import Point
from shapely.ops import unary_union

root = Path(__file__).resolve().parent.parent
pdf = root / "data/raw/gov/ia/miaoli_ia_facilities.pdf"
txt = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True).stdout
lines = txt.splitlines()
pat = re.compile(r"^\s*(06(?:IR|DA)\d{5})\s+(.*?)\s*(\d{6})\s+(\d{7})\s+(\d{6})\s+(\d{7})")
rows = []
for i, ln in enumerate(lines):
    m = pat.search(ln)
    if not m: continue
    code, name = m.group(1), m.group(2).strip()
    if not name:                                  # 名稱折行：取上下行的文字片段
        frag = [lines[j].strip() for j in (i - 1, i + 1) if 0 <= j < len(lines)
                and lines[j].strip() and not re.search(r"\d{6}", lines[j]) and "原住民" not in lines[j]]
        name = "".join(frag)
    else:                                         # 名稱後半折到下一行
        nx = lines[i + 1].strip() if i + 1 < len(lines) else ""
        if nx and not re.search(r"\d{5}|原住民|公告|渠道", nx) and len(nx) <= 8: name += nx
    sx, sy, ex, ey = map(int, m.group(3, 4, 5, 6))
    rows.append(dict(code=code, name=name, kind="灌溉" if "IR" in code else "排水", sx=sx, sy=sy, ex=ex, ey=ey))
df = pd.DataFrame(rows).drop_duplicates("code")
work = Path("/tmp/ia_miaoli.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
city = unary_union(gpd.read_file(work, layer="boundary").to_crs(3826).geometry)
area = city.buffer(300)
df["in_s"] = [area.contains(Point(x, y)) for x, y in zip(df.sx, df.sy)]
df["in_e"] = [area.contains(Point(x, y)) for x, y in zip(df.ex, df.ey)]
sel = df[df.in_s | df.in_e].copy()
pts = []
for r in sel.itertuples():
    for end, x, y in (("起點", r.sx, r.sy), ("迄點", r.ex, r.ey)):
        pts.append(dict(pid=f"{r.code}-{'S' if end=='起點' else 'E'}", code=r.code, name=r.name, kind=r.kind, end=end, geometry=Point(x, y)))
g = gpd.GeoDataFrame(pts, crs=3826)
ww = gpd.read_file(work, layer="waterways").to_crs(3826)
names = set(ww["name"].dropna())
def match(n):
    if n in names: return "同名"
    base = re.sub(r"(幹線|支線|分線|導水路|小排.*|中排.*|\d.*)$", "", n)
    hit = [w for w in names if base and (base in w or w in n)]
    return "近似：" + "、".join(sorted(hit)[:3]) if hit else "OSM 無"
sel["osm"] = sel["name"].map(match)
# 端點到最近 OSM 水路的距離
wu = unary_union(ww.geometry)
g["d_osm_m"] = g.geometry.distance(wu).round(1)
g = g.merge(sel[["code", "osm"]], on="code")
g.to_file(work, layer="ia_endpoints", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")
out = root / "data/clean/ia_canals_miaoli_city.csv"
sel.drop(columns=["in_s", "in_e"]).to_csv(out, index=False, encoding="utf-8-sig")
print(f"公告渠道共 {len(df)} 條；端點落在苗栗市（含 300 m 緩衝）{len(sel)} 條：灌溉 {(sel.kind=='灌溉').sum()}、排水 {(sel.kind=='排水').sum()}")
print(sel["osm"].str.split("：").str[0].value_counts().to_string())
print(f"端點距 OSM 水路：≤20 m {(g.d_osm_m<=20).sum()}、20–80 m {((g.d_osm_m>20)&(g.d_osm_m<=80)).sum()}、>80 m {(g.d_osm_m>80).sum()}（共 {len(g)} 點）")
