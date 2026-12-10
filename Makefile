# 建置順序：01 → 03 → 07（等高線）→ 08（水利署渠道）→ 09（1979紅線）→ 11（電子地圖水系）→ 10（渠道推估）→ 12（水圳整合網）→ 13（龜山大陂圳系統）→ 14（公園）→ 16（生活圈設施）→ 17（三苗分區）→ 15（等時圈資料）→ 04 → 06（套用編輯）→ 05 → 02
# 使用前先啟用 Python 環境（需 pyogrio、geopandas、pmtiles）
PBF=data/raw/osm/taiwan-261129.osm.pbf
all: osm villages contours ia red emap routes network system parks life sanmiao garbage iso gaps attrs tiles
osm:      ; python -I scripts/01_extract_osm.py $(PBF)
villages: ; python -I scripts/03_villages_population.py
contours: ; python -I scripts/07_contours.py 2
ia:       ; python -I scripts/08_ia_canals.py
red:      ; python -I scripts/09_irr1979_red.py
emap:     ; python -I scripts/11_emap_waterlines.py
routes:   ; python -I scripts/10_route_canals.py
network:  ; python -I scripts/12_canal_network.py
system:   ; python -I scripts/13_guishan_system.py
parks:    ; python -I scripts/14_parks_audit.py
life:     ; python -I scripts/16_life_pois.py
sanmiao:  ; python -I scripts/17_sanmiao.py && python -I scripts/28_sanmiao_biz.py
garbage:  ; python -I scripts/18_garbage_stops.py && python -I scripts/19_garbage_analysis.py && python -I scripts/20_garbage_morning.py && python -I scripts/21_garbage_hypotheses.py && python -I scripts/22_garbage_timing.py && python -I scripts/23_near_repeat.py && python -I scripts/26_morning_optimize.py && python -I scripts/32_garbage_types.py
iso:      ; python -I scripts/15_isochrone_data.py
gaps:     ; python -I scripts/04_waterway_gaps.py
attrs:    ; python -I scripts/05_export_attrs.py
tiles:    ; python -I scripts/02_build_tiles.py
edits:    ; python -I scripts/06_apply_edits.py
serve:    ; caddy run --config serve/Caddyfile --adapter caddyfile
food:  ; python -I scripts/29_drink_breakfast.py && python -I scripts/30_food_access.py && python -I scripts/31_bfast_garbage.py
parks:  ; python -I scripts/33_parks_access.py
