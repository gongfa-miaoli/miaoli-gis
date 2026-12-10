"use strict";
/* 舊鐵道路網（第十版之十八，v10.17.5 改版）：現行縱貫鐵道、舊線、1944 美軍圖描出的糖鐵與支線、製糖所與官署點位。
   資料：data/rail.geojson（scripts/44_rail_trace.py 產生，描圖紀錄見 data/curation/rail/trace_1944.json）。
   全部為研究初稿，每個物件的依據與確定度寫在彈窗。本檔獨立於 studio.js，用 window.STUDIO_MODULES 接進主題圖資。 */
(() => {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const SRC = "oldrail", IDS = ["oldrail-line", "oldrail-gap", "oldrail-pt-halo", "oldrail-pt"];
  let map, on = false, popup = null, loaded = null, counts = "";
  const load = () => loaded || (loaded = fetch("data/rail.geojson").then(r => r.json()).then(g => { counts = `${new Set(g.features.filter(f => f.geometry.type === "LineString").map(f => f.properties.name)).size} 條路線、${g.features.filter(f => f.geometry.type === "Point").length} 個點位`; return g; }).catch(e => { loaded = null; throw e; }));
  function addLayers(g){
    if(map.getSource(SRC)) return;
    map.addSource(SRC, {type:"geojson", data:g});
    const L = ["==", ["geometry-type"], "LineString"];
    const COL = ["match", ["get", "kind"], "縱貫鐵道", "#3D2F5B", "舊線", "#3D2F5B", "糖鐵", "#B9742E", "糖鐵支線", "#B9742E", "連絡線", "#B9742E", "台肥廠線", "#8C5A8A", "輕便軌道", "#2F7F7A", "#3D2F5B"];
    map.addLayer({id:"oldrail-line", type:"line", source:SRC, filter:["all", L, ["==", ["get", "solid"], 1]], layout:{visibility:"none", "line-cap":"butt"}, paint:{"line-color":COL, "line-width":["match", ["get", "kind"], "縱貫鐵道", 3.2, 2.8]}});
    map.addLayer({id:"oldrail-gap", type:"line", source:SRC, filter:["all", L, ["==", ["get", "solid"], 0]], layout:{visibility:"none"}, paint:{"line-color":COL, "line-width":2.4, "line-dasharray":[2, 2]}});
    map.addLayer({id:"oldrail-pt-halo", type:"circle", source:SRC, filter:["==", ["geometry-type"], "Point"], layout:{visibility:"none"}, paint:{"circle-radius":10, "circle-color":"#FFFFFF", "circle-opacity":.9}});
    map.addLayer({id:"oldrail-pt", type:"circle", source:SRC, filter:["==", ["geometry-type"], "Point"], layout:{visibility:"none"},
      paint:{"circle-radius":6, "circle-color":["match", ["get", "kind"], "車站", "#3D2F5B", "製糖所", "#B9742E", "官署", "#2A2825", "#FFFFFF"], "circle-stroke-color":["match", ["get", "kind"], "車站", "#FFFFFF", "製糖所", "#FFFFFF", "官署", "#FFFFFF", "#B93A2E"], "circle-stroke-width":2.2}});
  }
  function card(p){
    return `<div class="rail-card"><h3>${esc(p.name)}</h3><p class="rc-tag"><span>${esc(p.kind)}</span><span>${esc(p.certainty)}</span></p><p>${esc(p.basis)}</p>${p.note ? `<p class="rc-note">${esc(p.note)}</p>` : ""}<p class="rc-note">資料來源：${esc(p.src || "")}。位置依地圖描繪，可能有數十公尺誤差。</p></div>`;
  }
  function open(f, lngLat){
    if(popup) popup.remove();
    popup = new maplibregl.Popup({maxWidth:"280px", offset:10, className:"rail-pop", focusAfterOpen:false}).setLngLat(lngLat).setHTML(card(f.properties)).addTo(map);
    popup.on("close", () => { popup = null; });
  }
  function setOn(v){
    on = v; IDS.forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", v ? "visible" : "none"));
    if(!v && popup){ popup.remove(); popup = null; }
  }
  async function set(v){
    if(v === on) return;
    if(v){ try{ addLayers(await load()); }catch(e){ console.warn("舊鐵道路網載入失敗", e); return; } }
    setOn(v); document.dispatchEvent(new CustomEvent("studio-module-change", {detail:{module:"rail", on:v}}));
  }
  window.STUDIO_MODULES = Object.assign(window.STUDIO_MODULES || {}, {rail:{isOn:() => on, set, toggle:() => set(!on), count:() => counts,
    hint:() => "現行縱貫鐵道、隧道改線前的舊線、1944 美軍圖描出的苗栗製糖所專用線、1925 年論文圖的人力板車（輕便軌道）。製糖所與官署在「文史軌跡」。可同時加入「1944 美軍地形圖」對照。"}});
  function mount(){
    map = window.STUDIO && window.STUDIO.ui && window.STUDIO.ui.map && window.STUDIO.ui.map(); if(!map) return;
    map.on("click", e => {
      if(!on) return;
      const hit = map.queryRenderedFeatures([[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]], {layers:["oldrail-pt", "oldrail-line", "oldrail-gap"]});
      if(hit.length) open(hit[0], hit[0].geometry.type === "Point" ? hit[0].geometry.coordinates : e.lngLat);
    });
    // 加入其他圖層時地圖樣式可能重建，自己的圖層會被清掉：樣式載入後補回
    map.on("styledata", () => { if(on && loaded && !map.getSource(SRC)) loaded.then(g => { addLayers(g); setOn(true); }); });
    if(location.hash.includes("rail")) set(true);
  }
  document.addEventListener("studio-ready", mount, {once:true});
})();
