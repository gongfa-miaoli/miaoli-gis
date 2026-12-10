"use strict";
/* 文史軌跡（第十版之十七）：舊「超不精準地圖」的文史點，加上老照片小視窗與投稿入口。
   資料：data/history.geojson（scripts/43_history_geojson.py 產生）；投稿共用許願池表單。
   授權判斷見 notes/指南-文史軌跡照片授權判斷-2026-12-10.md。
   本檔獨立於 studio.js，只透過 window.STUDIO.ui.map() 取得地圖。 */
(() => {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const SRC = "history", L_HALO = "history-halo", L_DOT = "history-dot", L_SQ = "history-sq";
  const OFFICIAL = ["in", ["get", "kind"], ["literal", ["官署", "學校", "製糖所"]]];   // 辨識出的舊官署、學校、製糖所：正方形標記
  let map, on = false, popup = null, loaded = null, markers = [];

  async function load(){
    if(loaded) return loaded;
    loaded = fetch("data/history.geojson").then(r => r.json()).then(g => { counts = `${g.features.filter(f => f.properties.has_photo).length} 張照片`; return g; }).catch(e => { loaded = null; throw e; });
    return loaded;
  }
  function addLayers(g){
    if(map.getSource(SRC)) return;
    map.addSource(SRC, {type:"geojson", data:g});
    // 有照片的點用縮圖標記（下面 addThumbs）；沒照片的點留圓點：傳聞有照片＝空心圈，其餘＝實心印章紅
    const noPhoto = ["all", ["!=", ["get", "has_photo"], 1], ["!", OFFICIAL]];
    map.addLayer({id:L_HALO, type:"circle", source:SRC, filter:noPhoto, layout:{visibility:"none"}, paint:{"circle-radius":11, "circle-color":"#FFFFFF", "circle-opacity":.85}});
    map.addLayer({id:L_DOT, type:"circle", source:SRC, filter:noPhoto, layout:{visibility:"none"},
      paint:{"circle-radius":6.5, "circle-color":["case", ["==", ["get", "rumor"], 1], "#FFFFFF", "#B93A2E"], "circle-stroke-color":"#B93A2E", "circle-stroke-width":2}});
    if(!map.hasImage("hist-sq")){
      const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d");
      x.fillStyle = "#FFFFFF"; x.fillRect(2, 2, 28, 28); x.fillStyle = "#2F5D50"; x.fillRect(6, 6, 20, 20);
      map.addImage("hist-sq", x.getImageData(0, 0, 32, 32), {pixelRatio:2});
    }
    map.addLayer({id:L_SQ, type:"symbol", source:SRC, filter:["all", ["!=", ["get", "has_photo"], 1], OFFICIAL], layout:{visibility:"none", "icon-image":"hist-sq", "icon-allow-overlap":true, "icon-size":1}});
    addThumbs(g);
  }
  // 縮圖標記：像相簿牆，一張照片一顆圓形縮圖；縮小地圖時變小，避免擠成一團
  function addThumbs(g){
    if(markers.length) return;   // 樣式重建後補回圖層時，縮圖標記不重複建立
    g.features.filter(f => f.properties.has_photo && (f.properties.thumb || f.properties.photo)).forEach(f => {
      const p = f.properties, el = document.createElement("button");
      el.type = "button"; el.className = "hist-thumb"; el.setAttribute("aria-label", `${p.name}的老照片`);
      const im = new Image(); im.alt = ""; im.decoding = "async"; im.referrerPolicy = "no-referrer"; im.src = p.thumb || p.photo; el.appendChild(im);
      el.addEventListener("click", ev => { ev.stopPropagation(); openCard(f); });
      markers.push(new maplibregl.Marker({element:el, anchor:"center"}).setLngLat(f.geometry.coordinates));
    });
  }
  function sizeThumbs(){ const el = map.getContainer(); el.classList.toggle("hist-far", map.getZoom() < 14.2); }
  function setOn(v){
    on = v;
    [L_HALO, L_DOT, L_SQ].forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", v ? "visible" : "none"));
    markers.forEach(m => v ? m.addTo(map) : m.remove());
    if(v) sizeThumbs(); else map.getContainer().classList.remove("hist-far");
    if(!v && popup){ popup.remove(); popup = null; }
  }
  // 投稿共用「許願池」表單（status.json 的 wish）：預先在「說說看」寫好地點與要填的項目
  function give(name){
    window.STUDIO_WISH_NOTE = `【老照片投稿】地點：${name}\n拍攝年代：\n照片故事：\n拍攝者（顯示名稱）：\n授權：我是拍攝者或有權授權，同意以 CC BY 4.0 刊登於苗圖紙（開源、非商業網站）：是／否\n照片中有可辨識的人物，已取得對方同意：是／否／無人物\n請在下方「聯絡方式」留下信箱，我們會回信收取照片檔。`;
    document.getElementById("wishBtn")?.click();
  }
  function card(p){
    const photo = p.photo ? `<figure class="hc-photo"><img src="${esc(p.photo)}" alt="${esc(p.name)}的老照片" loading="lazy" referrerpolicy="no-referrer"${p.asis ? ' data-asis="1"' : ""}></figure>` : `<div class="hc-nophoto">${p.rumor ? "傳聞這裡有老照片，我們還沒找到可公開使用的版本。如果你有，或知道在哪裡看過，歡迎提供。" : "這裡還沒有授權可用的照片，歡迎提供。"}</div>`;
    const tags = [p.kind, p.year].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join("");
    const lic = p.photo && p.lic ? `<p class="hc-lic">${esc(p.lic)}${p.nc ? "・限非商業使用" : ""}${p.asis ? "・原樣呈現" : ""}</p>` : "";
    const giveBtn = `<button class="hc-give" type="button" data-give="${esc(p.name)}">我有這裡的老照片</button>`;
    return `<div class="hc">${photo}<div class="hc-body"><h3>${esc(p.name)}</h3>${tags ? `<p class="hc-tags">${tags}</p>` : ""}${p.summary ? `<p class="hc-sum">${esc(p.summary)}</p>` : ""}${p.credit ? `<p class="hc-credit">${esc(p.credit)}</p>` : ""}${lic}
      <p class="hc-act">${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.link_label || "看原始資料")}</a>` : ""}${giveBtn}</p></div></div>`;
  }
  function openCard(f){
    if(popup) popup.remove();
    // 卡片就地往上展開，點擊時地圖不移動
    const p0 = f.properties, c = f.geometry.coordinates.slice(), h = map.getContainer().clientHeight;
    popup = new maplibregl.Popup({maxWidth:"300px", offset:p0.photo ? 30 : 12, anchor:"bottom", className:"hist-pop", closeButton:true, focusAfterOpen:false})
      .setLngLat(c).setHTML(card(f.properties)).addTo(map);
    popup.on("close", () => { popup = null; });
    popup.getElement().querySelector("[data-give]")?.addEventListener("click", e => give(e.currentTarget.dataset.give));
  }
  async function set(v){
    if(v === on) return;
    if(v){ try{ addLayers(await load()); }catch(e){ console.warn("文史軌跡載入失敗", e); return; } }
    setOn(v); document.dispatchEvent(new CustomEvent("studio-module-change", {detail:{module:"history", on:v}}));
  }
  const toggle = () => set(!on);
  let counts = "";
  window.STUDIO_MODULES = Object.assign(window.STUDIO_MODULES || {}, {history:{isOn:() => on, set, toggle, count:() => counts, hint:() => "有照片的地點顯示縮圖，點開看照片與出處；空心圈是傳聞有照片、等你提供的地點。"}});
  function mount(){
    map = window.STUDIO && window.STUDIO.ui && window.STUDIO.ui.map && window.STUDIO.ui.map(); if(!map) return;
    map.on("click", e => {
      if(!on) return;
      const hit = map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], {layers:[L_DOT, L_SQ]});
      if(hit.length) openCard(hit[0]);
    });
    map.on("mousemove", e => {
      if(!on) return;
      if(map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], {layers:[L_DOT, L_SQ]}).length) map.getCanvas().style.cursor = "pointer";
    });
    map.on("zoom", () => on && sizeThumbs());
    // 加入其他圖層時地圖樣式可能重建，自己的圖層會被清掉：樣式載入後補回
    map.on("styledata", () => { if(on && loaded && !map.getSource(SRC)) loaded.then(g => { addLayers(g); setOn(true); }); });
    if(location.hash.includes("history")) set(true);
  }
  document.addEventListener("studio-ready", mount, {once:true});
})();
