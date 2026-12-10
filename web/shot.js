/* 截圖：地圖可視範圍或整個圖台畫面，輸出 PNG。（2026-12-01 21:20，Asia/Taipei, UTC+8）
   擷取 DOM 用 html-to-image 1.11.13（MIT，github.com/bubkoo/html-to-image，web/vendor/html-to-image.min.js）；
   地圖畫布需要 preserveDrawingBuffer（app.js 建立地圖時已開）。
   地圖模式自行合成：標題、地圖（含 DOM 標籤）、圖例、比例尺、指北針、資料來源與時間。 */
(() => {
const $q = s => document.querySelector(s);
const pad2 = n => String(n).padStart(2, "0");
const now = () => { const d = new Date(); return {d, s:`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`, f:`${d.getFullYear()}${pad2(d.getMonth()+1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`}; };
const SANS = getComputedStyle(document.documentElement).getPropertyValue("--sans") || "sans-serif";
const SERIF = getComputedStyle(document.documentElement).getPropertyValue("--serif") || "serif";
const img = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
const idle = () => new Promise(r => { if(map.loaded() && !map.isMoving()) { map.once("render", () => r()); map.triggerRepaint(); } else map.once("idle", () => r()); });

function niceScale(maxPx){            // 依畫面中央緯度算比例尺長度
  const c = map.getContainer(), y = c.clientHeight / 2, x = c.clientWidth / 2;
  const m = map.unproject([x, y]).distanceTo(map.unproject([x + maxPx, y]));
  const p = Math.pow(10, Math.floor(Math.log10(m))), d = m / p, n = d >= 5 ? 5 : d >= 2 ? 2 : 1;
  const len = n * p; return {px: maxPx * len / m, label: len >= 1000 ? `${len/1000} 公里` : `${len} 公尺`};
}
function drawScale(ctx, x, y, r){
  const s = niceScale(140);
  ctx.save(); ctx.fillStyle = "#ffffffe6"; ctx.fillRect(x - 8*r, y - 26*r, s.px*r + 16*r, 34*r);
  ctx.strokeStyle = "#1d2230"; ctx.lineWidth = 2*r; ctx.beginPath();
  ctx.moveTo(x, y - 8*r); ctx.lineTo(x, y); ctx.lineTo(x + s.px*r, y); ctx.lineTo(x + s.px*r, y - 8*r); ctx.stroke();
  ctx.fillStyle = "#1d2230"; ctx.font = `600 ${12*r}px ${SANS}`; ctx.textBaseline = "bottom"; ctx.fillText(s.label, x, y - 10*r); ctx.restore();
}
function drawNorth(ctx, cx, cy, r){
  ctx.save(); ctx.fillStyle = "#ffffffe6"; ctx.beginPath(); ctx.arc(cx, cy, 22*r, 0, Math.PI*2); ctx.fill();
  ctx.translate(cx, cy); ctx.rotate(-map.getBearing() * Math.PI / 180);
  ctx.fillStyle = "#1d2230"; ctx.beginPath(); ctx.moveTo(0, -15*r); ctx.lineTo(7*r, 7*r); ctx.lineTo(0, 3*r); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#9aa0ac"; ctx.beginPath(); ctx.moveTo(0, -15*r); ctx.lineTo(-7*r, 7*r); ctx.lineTo(0, 3*r); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#1d2230"; ctx.font = `700 ${11*r}px ${SANS}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("N", 0, 14*r); ctx.restore();
}
function wrap(ctx, text, maxW){ const out = []; let line = ""; for(const ch of text){ if(ctx.measureText(line + ch).width > maxW && line){ out.push(line); line = ch; } else line += ch; } if(line) out.push(line); return out; }

async function legendImage(r){
  const lg = $q("#legend"); if(!lg || lg.hidden) return null;
  const st = {cls: lg.classList.contains("closed"), mh: lg.style.maxHeight, ov: lg.style.overflow};
  lg.classList.remove("closed"); lg.style.maxHeight = "none"; lg.style.overflow = "visible";
  try{
    return await img(await htmlToImage.toPng(lg, {pixelRatio: r, skipFonts: true, backgroundColor: "#ffffff", width: lg.offsetWidth, height: lg.scrollHeight,
      style: {position: "static", left: "0", top: "0", bottom: "auto", margin: "0", maxHeight: "none", boxShadow: "none"},
      filter: n => !(n.classList && n.classList.contains("lg-t"))}));
  } finally { lg.classList.toggle("closed", st.cls); lg.style.maxHeight = st.mh; lg.style.overflow = st.ov; }
}
async function shootMap(o){
  const r = o.ratio, el = map.getContainer();
  await idle();
  const mapImg = await img(await htmlToImage.toPng(el, {pixelRatio: r, skipFonts: true,
    filter: n => !(n.classList && (n.classList.contains("maplibregl-control-container")))}));
  const lgImg = o.legend ? await legendImage(r) : null;
  const W0 = mapImg.width, H0 = mapImg.height, side = lgImg && o.lgPos === "side";
  const sk = side ? (H0 / (lgImg.height + 24*r) >= 0.65 ? Math.min(1, H0 / (lgImg.height + 24*r)) : 1) : 1;   // 側欄圖例略高於地圖時等比縮小
  const lw = lgImg ? lgImg.width * sk : 0, lh = lgImg ? lgImg.height * sk : 0;
  const titleH = o.title ? 44*r : 0, footH = o.source ? 30*r : 0, sideW = side ? lw + 24*r : 0;
  const cv = document.createElement("canvas"); cv.width = W0 + sideW; cv.height = titleH + Math.max(H0, side ? lh + 24*r : 0) + footH;
  const ctx = cv.getContext("2d"); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
  if(o.title){ ctx.fillStyle = "#1d2230"; ctx.font = `700 ${20*r}px ${SERIF}`; ctx.textBaseline = "middle"; ctx.fillText(o.title, 14*r, titleH/2); }
  ctx.drawImage(mapImg, 0, titleH);
  if(lgImg){
    if(side) ctx.drawImage(lgImg, W0 + 12*r, titleH + 12*r, lw, lh);
    else { const k = Math.min(1, (H0 - 24*r) / lgImg.height); ctx.drawImage(lgImg, 12*r, titleH + H0 - 12*r - lgImg.height*k, lgImg.width*k, lgImg.height*k); }
  }
  if(o.scale) drawScale(ctx, W0 - 170*r, titleH + H0 - 14*r, r);
  if(o.north) drawNorth(ctx, W0 - 34*r, titleH + 34*r, r);
  if(o.source){
    const t = now().s, src = [...document.querySelectorAll(".maplibregl-ctrl-attrib-inner")].map(e => e.textContent.trim()).join(" ") || "OpenStreetMap 貢獻者";
    ctx.fillStyle = "#4a5060"; ctx.font = `${10.5*r}px ${SANS}`; ctx.textBaseline = "middle";
    const L = wrap(ctx, `截圖：${t}（Asia/Taipei, UTC+8）｜苗栗市底圖工作台｜資料：${src}`, cv.width - 40*r), line = L[0] + (L.length > 1 ? "…" : "");
    ctx.fillText(line, 14*r, cv.height - footH/2);
  }
  return cv.toDataURL("image/png");
}
async function shootAll(o){
  await idle();
  const lg = $q("#legend"), hideLg = lg && !o.legend && !lg.hidden; if(hideLg) lg.style.visibility = "hidden";
  try{ return await htmlToImage.toPng($q("#shell"), {pixelRatio: o.ratio, skipFonts: true, backgroundColor: "#ffffff",
    filter: n => !(n.id === "shotMenu")}); }
  finally { if(hideLg) lg.style.visibility = ""; }
}
async function run(){
  const f = $q("#shotForm"), btn = $q("#shotGo"), msg = $q("#shotMsg");
  const o = {area: f.area.value, ratio: +f.ratio.value, title: f.useTitle.checked ? f.title.value.trim() : "", legend: f.legend.checked,
             lgPos: f.lgPos.value, scale: f.scale.checked, north: f.north.checked, source: f.source.checked};
  btn.disabled = true; msg.textContent = "產生中⋯";
  try{
    const url = o.area === "all" ? await shootAll(o) : await shootMap(o);
    const a = document.createElement("a"); a.href = url; a.download = `苗栗市圖台_${o.area === "all" ? "全畫面" : "地圖"}_${now().f}.png`; a.click();
    msg.textContent = "已下載";
  } catch(e){ console.error("[shot]", e); msg.textContent = `截圖失敗：${e.message || e}`; }
  finally { btn.disabled = false; }
}
function boot(){
  const f = $q("#shotForm"); if(!f) return;
  const sync = () => { const m = f.area.value === "map"; f.querySelectorAll(".shot-map").forEach(x => x.disabled = !m); f.title.disabled = !m || !f.useTitle.checked; f.lgPos.disabled = !m || !f.legend.checked; };
  f.onchange = sync; sync();
  f.onsubmit = e => { e.preventDefault(); run(); };
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
