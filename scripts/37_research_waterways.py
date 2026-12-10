#!/usr/bin/env python3
"""研究繪製水路：把水圳與水路的多個來源壓成一個圖層（SPEC ADR-38）。
建立：2026-12-10（Asia/Taipei，UTC+8）。用法：python3 scripts/37_research_waterways.py（不要加 -I）

查證等級
  已確認來源（實線藍色）：龜山大陂圳系統（使用者確認段）＞ 補繪線段 ＞ 通用電子地圖水系 ＞ OSM 河川溝渠
  待查證（虛線）：龜山大陂圳推測連結 ＞ 水圳整合網推估段 ＞ 渠道推估路線；水路疑似斷點
整併技術
  1. 依優先序處理；每一層扣掉「更高優先來源」5 公尺緩衝內的部分（去重）。
  2. 扣除後短於 10 公尺的碎段捨棄；多段線拆成單段。
  3. 待查證來源另外扣掉所有已確認來源的 5 公尺緩衝，只留沒有既有圖資的段落。
  4. 只保留苗栗市市界內。
輸出：data/clean/miaoli_city.gpkg 圖層 research_waterways；web/data/attrs/research_waterways.json；
      notes 用的整併報告 data/analysis/research_waterways_report.json
"""
import json, shutil, warnings
from pathlib import Path
import geopandas as gpd, pandas as pd
from shapely.ops import unary_union
warnings.filterwarnings("ignore")
root = Path(__file__).resolve().parent.parent
work = Path("/tmp/rw.gpkg"); shutil.copyfile(root / "data/clean/miaoli_city.gpkg", work)
rd = lambda l: gpd.read_file(work, layer=l).to_crs(3826)
B = rd("boundary").geometry.union_all()
BUF, MIN_M = 5, 10

def rows(g, src, grade, name, cls, orig, system=""):
    out = []
    for _, r in g.iterrows():
        out.append({"name": name(r) or "", "class": cls(r) or "", "系統": system if not callable(system) else system(r),
                    "來源": src, "原編號": str(orig(r)), "查證": grade, "geometry": r.geometry})
    return out

gs = rd("guishan_system")
gs_ok, gs_guess = gs[~gs.basis.str.startswith("推測")], gs[gs.basis.str.startswith("推測")]
drawn = gpd.read_file(root / "data/edits/drawn_202611302234.geojson").to_crs(3826)
emap = rd("emap_waterlines"); osm = rd("waterways")
net = rd("canal_network"); net_guess = net[net.src == "推估"]
routes = rd("canal_routes"); gaps = rd("waterway_gaps")

OK = [  # 已確認來源，依優先序
    ("龜山大陂圳系統（使用者確認）", gs_ok, lambda r: r["name"], lambda r: "圳路", lambda r: r.gid, "龜山大陂圳"),
    ("補繪線段", drawn, lambda r: r.get("name"), lambda r: r.get("class") or "圳路", lambda r: r.key, ""),
    ("通用電子地圖水系", emap, lambda r: "", lambda r: "", lambda r: r.eid, ""),
    ("OSM 河川溝渠", osm, lambda r: r["name"], lambda r: r["class"], lambda r: r.osm_id, ""),
]
GUESS = [
    ("龜山大陂圳推測連結", gs_guess, lambda r: r["name"], lambda r: "圳路", lambda r: r.gid, "龜山大陂圳"),
    ("水圳整合網推估段", net_guess, lambda r: r["name"], lambda r: r.wclass, lambda r: r.nid, ""),
    ("渠道推估路線", routes, lambda r: r["name"], lambda r: r.kind, lambda r: r.rid, ""),
]

def explode_clip(g, mask):
    g = g[g.geometry.notna()].copy()
    g["geometry"] = g.geometry.intersection(B)
    if mask is not None: g["geometry"] = g.geometry.difference(mask)
    g = g[~g.geometry.is_empty].explode(index_parts=False)
    g = g[g.geom_type == "LineString"]
    return g[g.length >= MIN_M]

out, report, taken = [], [], None
for src, g, nm, cl, og, sysn in OK:
    n0, km0 = len(g), g.length.sum() / 1000
    e = explode_clip(g, taken.buffer(BUF) if taken is not None else None)
    out += rows(e, src, "已確認來源", nm, cl, og, sysn)
    report.append({"來源": src, "查證": "已確認來源", "原筆數": n0, "原長度km": round(km0, 2), "保留段數": len(e), "保留長度km": round(e.length.sum() / 1000, 2)})
    u = unary_union(list(e.geometry)); taken = u if taken is None else taken.union(u)
ok_union = taken
for src, g, nm, cl, og, sysn in GUESS:
    n0, km0 = len(g), g.length.sum() / 1000
    e = explode_clip(g, taken.buffer(BUF))
    out += rows(e, src, "待查證", nm, cl, og, sysn)
    report.append({"來源": src, "查證": "待查證", "原筆數": n0, "原長度km": round(km0, 2), "保留段數": len(e), "保留長度km": round(e.length.sum() / 1000, 2)})
    taken = taken.union(unary_union(list(e.geometry)))
gg = gaps[gaps.geometry.notna()]
out += rows(gg, "水路疑似斷點", "待查證", lambda r: r["name"], lambda r: r.wclass, lambda r: r.gap_id, "")
report.append({"來源": "水路疑似斷點", "查證": "待查證", "原筆數": len(gaps), "原長度km": round(gaps.length.sum() / 1000, 2), "保留段數": len(gg), "保留長度km": round(gg.length.sum() / 1000, 2)})

R = gpd.GeoDataFrame(out, crs=3826)
# 沒有名稱的段落（多為電子地圖水系）：取 5 公尺內重疊最長的 OSM 水路名稱與類別
nm = R[(R["name"] == "") | (R["class"] == "")].copy()
if len(nm):
    ob = osm[["name", "class", "geometry"]].copy(); ob["geometry"] = ob.buffer(BUF)
    j = gpd.overlay(nm.reset_index()[["index", "geometry"]], ob, how="intersection", keep_geom_type=True)
    j["ov"] = j.length; best = j.sort_values("ov").groupby("index").last()
    for i, r in best.iterrows():
        if r.ov < 10: continue
        if R.at[i, "name"] == "" and isinstance(r["name"], str): R.at[i, "name"] = r["name"]
        if R.at[i, "class"] == "" and isinstance(r["class"], str): R.at[i, "class"] = r["class"]
R.loc[R["class"] == "", "class"] = "水路"
R["length_m"] = R.length.round(1)
R["rwid"] = [f"W{i:04d}" for i in range(len(R))]
R["整併方式"] = "依優先序以 5 公尺緩衝去重；短於 10 公尺捨棄；市界內"
R["status"] = ""; R["note"] = ""
R = R[["rwid", "name", "class", "系統", "來源", "原編號", "查證", "length_m", "整併方式", "status", "note", "geometry"]]
R.to_file(work, layer="research_waterways", driver="GPKG", engine="pyogrio")
shutil.copyfile(work, root / "data/clean/miaoli_city.gpkg")

# 屬性表（比照 05_export_attrs）
A = R.copy(); c = A.geometry.representative_point().to_crs(4326); A["lon"] = c.x.round(6); A["lat"] = c.y.round(6)
bb = A.geometry.to_crs(4326).bounds.round(6); A["bbox"] = bb.apply(lambda r: [r.minx, r.miny, r.maxx, r.maxy], axis=1)
df = pd.DataFrame(A.drop(columns="geometry")).rename(columns={"rwid": "key"}).where(lambda d: d.notna(), None)
(root / "web/data/attrs/research_waterways.json").write_text(df.to_json(orient="records", force_ascii=False), encoding="utf-8")
summary = {"時間": pd.Timestamp.now(tz="Asia/Taipei").strftime("%Y-%m-%d %H:%M（Asia/Taipei，UTC+08:00）"), "總段數": len(R),
           "已確認來源km": round(R[R.查證 == "已確認來源"].length.sum() / 1000, 2), "待查證km": round(R[R.查證 == "待查證"].length.sum() / 1000, 2), "各來源": report}
(root / "data/analysis").mkdir(parents=True, exist_ok=True)
(root / "data/analysis/research_waterways_report.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(summary, ensure_ascii=False, indent=1))
