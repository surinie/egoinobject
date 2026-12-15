/* =========================================================
   egoinobject — frame / stamp / text editor
   흐름: layout(프레임에 패턴 배치) → stamp(클릭으로 장식) → text(문질러서 로고 생성)
   ========================================================= */

/* ---------- 1. 데이터 ---------- */
// 11×11 픽셀 스탬프 (assets/stamp-*.svg 와 동일한 데이터)
const PATTERNS = {
  orange: { color: "#ff5a00", rows: [[0,5,10],[1,4,6,9],[2,5,8],[3,7],[1,5,9],[0,2,4,6,8,10],[1,5,9],[3,7],[2,5,8],[1,4,6,9],[0,5,10]] },
  blue:   { color: "#4b55ff", rows: [[0,4,6,10],[1,3,7,9],[2,4,6,8],[1,3,7,9],[0,2,5,8,10],[4,6],[0,2,5,8,10],[1,3,7,9],[2,4,6,8],[1,3,7,9],[0,4,6,10]] },
  maroon: { color: "#7a2a3c", rows: [[0,5,10],[1,4,6,9],[3,7],[2,3,7,8],[1,4,6,9],[0,5,10],[1,4,6,9],[2,3,7,8],[3,7],[1,4,6,9],[0,5,10]] },
};
const GRID = 11;
const LAYOUTS = ["bands", "bottom", "side"];   // assets/layout-*.svg
const LOGO = "egoinobject";                    // 'o' 는 점(●)으로 렌더

/* ---------- 2. 상태 ---------- */
const $ = (s) => document.querySelector(s);
const app = $("#app");
const canvas = $("#canvas");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;

let photo = null;            // HTMLImageElement
const ui = {
  bandPattern: "orange",
  stampPattern: "orange",
  stampColor: PATTERNS.orange.color,
  stampPicked: false,        // 스탬프 썸네일을 고르기 전엔 선택 표시·click! 안내 없음
};
let doc = {
  layout: null,              // { type, pattern, cell }
  stamps: [],                // { pattern, x, y, cell, color }
  letters: [],               // { ch, x, y, angle }
  letterIdx: 0,
};
let past = [], future = [];

/* ---------- 3. UI 빌드 ---------- */
function thumbBtn(src, cls, onClick) {
  const b = document.createElement("button");
  b.className = `thumb ${cls}`;
  b.innerHTML = `<img src="${src}" alt="">`;
  b.addEventListener("click", onClick);
  return b;
}
function buildThumbs() {
  for (const host of ["#layoutThumbs", "#styleLayouts"]) {
    LAYOUTS.forEach((t) => $(host).append(
      (() => { const b = thumbBtn(`assets/layout-${t}.svg`, "layout", () => pickLayout(t)); b.dataset.layout = t; return b; })()
    ));
  }
  Object.keys(PATTERNS).forEach((p) => {
    const a = thumbBtn(`assets/stamp-${p}.svg`, "pat", () => { ui.bandPattern = p; applyBandStyle(); });
    a.dataset.pattern = p; $("#styleStamps").append(a);
    const b = thumbBtn(`assets/stamp-${p}.svg`, "pat", () => pickStamp(p));
    b.dataset.pattern = p; $("#stampThumbs").append(b);
  });
}

/* ---------- 3b. 탭 모양 (픽셀 계단) ----------
   dock 좌표: y 0–13 윗칸 / 13–39 탭 / 39–52 패널 윗줄, 탭 x = 0·102·204·306, 픽셀 1칸 = 13 */
const SVGNS = "http://www.w3.org/2000/svg";
function drawDock() {
  const svg = $("#dockShape");
  svg.replaceChildren();
  const add = (x, y, w, h, fill, stroke) => {
    const r = document.createElementNS(SVGNS, "rect");
    Object.entries({ x, y, width: w, height: h, fill }).forEach(([k, v]) => r.setAttribute(k, v));
    if (stroke) { r.setAttribute("stroke", "#000"); r.setAttribute("stroke-width", "1"); }
    svg.append(r);
  };
  const B = (x, y, w, h) => add(x, y, w, h, "#000");
  const Wt = (x0, x1) => add(x0 + 0.5, 13.5, x1 - x0, 26, "#fff", true);  // 흰 탭 (테두리 1px, 한 번에 그려 이음새 없음)
  const bg = (x, y, w, h) => add(x, y, w, h, "#fff");                     // 계단 사이 흰 칸

  const mode = app.dataset.mode, tab = app.dataset.tab;
  if (mode === "style" || tab === "layout") {
    if (mode !== "style") { Wt(102, 204); Wt(204, 306); }
    B(0, 13, 102, 26); B(102, 26, 13, 13); B(0, 0, 13, 13);
  } else if (tab === "stamp") {
    Wt(-1, 102); Wt(204, 306);
    bg(89, 12, 13, 14);
    B(102, 13, 102, 26); B(89, 26, 13, 13); B(76, 13, 13, 13);
  } else if (tab === "text") {
    Wt(-1, 102); Wt(102, 204);
    B(204, 13, 102, 26); B(191, 13, 13, 13); B(306, 26, 13, 13); B(306, 0, 13, 13);
  }
  if (mode !== "style") {
    B(0, 39, 421, 13);       // 패널 윗줄
    bg(380, 39, 13, 13);     // 패널 오른쪽 흰 구멍
    B(408, 26, 13, 13);      // 오른쪽 끝 솟은 칸
  }
}

function syncUI() {
  drawDock();
  document.querySelectorAll(".tab[data-tab]").forEach((t) =>
    t.classList.toggle("active", t.dataset.tab === app.dataset.tab));
  document.querySelectorAll(".thumb.layout").forEach((t) =>
    t.classList.toggle("selected", doc.layout?.type === t.dataset.layout));
  document.querySelectorAll("#styleStamps .thumb").forEach((t) =>
    t.classList.toggle("selected", t.dataset.pattern === ui.bandPattern));
  document.querySelectorAll("#stampThumbs .thumb").forEach((t) =>
    t.classList.toggle("selected", ui.stampPicked && t.dataset.pattern === ui.stampPattern));
  app.classList.toggle("has-image", !!photo);
  app.classList.toggle("has-stamps", doc.stamps.length > 0);
  app.classList.toggle("show-click-hint",
    !!photo && ui.stampPicked && app.dataset.mode === "tabs" && app.dataset.tab === "stamp" && doc.stamps.length === 0);
  $("#btnUndo").disabled = past.length === 0;
  $("#btnRedo").disabled = future.length === 0;
}

/* ---------- 4. 히스토리 (← → 버튼) ---------- */
const snap = () => JSON.parse(JSON.stringify(doc));
function commit(before) { past.push(before); future = []; render(); syncUI(); }
function undo() { if (!past.length) return; future.push(snap()); doc = past.pop(); render(); syncUI(); }
function redo() { if (!future.length) return; past.push(snap()); doc = future.pop(); render(); syncUI(); }

/* ---------- 5. 액션 ---------- */
function setTab(tab) { app.dataset.mode = "tabs"; app.dataset.tab = tab; syncUI(); }

function pickLayout(type) {
  if (!photo) return;
  const before = snap();
  doc.layout = doc.layout?.type === type && app.dataset.mode === "tabs"
    ? null
    : { type, pattern: ui.bandPattern, cell: bandCell() };
  if (doc.layout) app.dataset.mode = "style";       // 레이아웃 선택 → style 패널
  commit(before);
}
function applyBandStyle() {
  if (!doc.layout) return syncUI();
  const before = snap();
  doc.layout.pattern = ui.bandPattern;
  doc.layout.cell = bandCell();
  commit(before);
}
const bandCell = () => +$("#bandSize").value * 2.5;
const stampCell = () => +$("#stampSize").value * 2;

function pickStamp(p) {
  ui.stampPattern = p;
  ui.stampPicked = true;
  ui.stampColor = PATTERNS[p].color;
  $("#stampColor").value = ui.stampColor;
  syncUI();
}

function loadImage(src) {
  const img = new Image();
  img.onload = () => {
    photo = img;
    past = []; future = [];
    doc = { layout: null, stamps: [], letters: [], letterIdx: 0 };
    render(); syncUI();
  };
  img.src = src;
}
function readFile(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => loadImage(r.result);
  r.readAsDataURL(file);
}

/* ---------- 6. 렌더 ---------- */
function drawPattern(name, x, y, cell, color, c = ctx) {
  c.fillStyle = color;
  PATTERNS[name].rows.forEach((row, ry) =>
    row.forEach((rx) => c.fillRect(Math.round(x + rx * cell), Math.round(y + ry * cell), Math.ceil(cell), Math.ceil(cell))));
}

function layoutRegions(type, tile) {
  if (type === "bands")  return [{ x: 0, y: 0, w: W, h: tile }, { x: 0, y: H - tile, w: W, h: tile }];
  if (type === "bottom") return [{ x: 0, y: H / 2, w: W, h: H / 2 }];
  if (type === "side")   return [{ x: 0, y: 0, w: W / 2, h: H }];
  return [];
}

function drawLayout() {
  const L = doc.layout; if (!L) return;
  const tile = GRID * L.cell;
  for (const r of layoutRegions(L.type, tile)) {
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    // 아래쪽 밴드는 하단 기준으로 맞춰서 패턴이 잘리지 않게
    const oy = r.y + ((r.h % tile) && r.y > 0 ? (r.h % tile) : 0);
    for (let ty = oy - tile; ty < r.y + r.h; ty += tile)
      for (let tx = r.x; tx < r.x + r.w; tx += tile)
        drawPattern(L.pattern, tx, ty, L.cell, PATTERNS[L.pattern].color);
    ctx.restore();
  }
}

const FONT_SIZE = 66;
function glyphAdvance(ch) {
  ctx.font = `700 ${FONT_SIZE}px "Space Mono", monospace`;
  return ch === "o" ? FONT_SIZE * 0.62 : ctx.measureText(ch).width;
}
function drawLetter(l) {
  ctx.save();
  ctx.translate(l.x, l.y);
  ctx.rotate(l.angle);
  ctx.fillStyle = "#000";
  if (l.ch === "o") {
    const r = FONT_SIZE * 0.26;
    ctx.beginPath(); ctx.arc(r + 2, -FONT_SIZE * 0.27, r, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.font = `700 ${FONT_SIZE}px "Space Mono", monospace`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(l.ch, 0, 0);
  }
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, W, H);
  if (!photo) return;
  // cover-fit
  const s = Math.max(W / photo.width, H / photo.height);
  const dw = photo.width * s, dh = photo.height * s;
  ctx.drawImage(photo, (W - dw) / 2, (H - dh) / 2, dw, dh);
  drawLayout();
  doc.stamps.forEach((st) => {
    const half = (GRID * st.cell) / 2;
    drawPattern(st.pattern, st.x - half, st.y - half, st.cell, st.color);
  });
  doc.letters.forEach(drawLetter);
}

/* ---------- 7. 캔버스 인터랙션 ---------- */
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

let stroke = null; // 텍스트 문지르기 상태

canvas.addEventListener("pointerdown", (e) => {
  if (!photo || app.dataset.mode !== "tabs") return;
  const p = toCanvas(e);

  if (app.dataset.tab === "stamp") {
    ui.stampPicked = true;
    const before = snap();
    doc.stamps.push({ pattern: ui.stampPattern, x: p.x, y: p.y, cell: stampCell(), color: ui.stampColor });
    commit(before);
  }

  if (app.dataset.tab === "text") {
    canvas.setPointerCapture(e.pointerId);
    if (doc.letterIdx >= LOGO.length) doc.letterIdx = 0;  // 한 단어 끝나면 새 로고 시작
    stroke = { before: snap(), anchor: p };
  }
});

canvas.addEventListener("pointermove", (e) => {
  if (!stroke) return;
  const p = toCanvas(e);
  // 문지른 거리만큼 글자를 하나씩 경로 위에 내려놓음
  while (doc.letterIdx < LOGO.length) {
    const ch = LOGO[doc.letterIdx];
    const adv = glyphAdvance(ch) + 2;
    const dx = p.x - stroke.anchor.x, dy = p.y - stroke.anchor.y;
    const dist = Math.hypot(dx, dy);
    if (dist < adv) break;
    const angle = Math.atan2(dy, dx);
    doc.letters.push({ ch, x: stroke.anchor.x, y: stroke.anchor.y, angle });
    stroke.anchor = { x: stroke.anchor.x + Math.cos(angle) * adv, y: stroke.anchor.y + Math.sin(angle) * adv };
    doc.letterIdx++;
  }
  render();
});

function endStroke() {
  if (!stroke) return;
  const { before } = stroke;
  stroke = null;
  if (JSON.stringify(before) !== JSON.stringify(doc)) commit(before);
}
canvas.addEventListener("pointerup", endStroke);
canvas.addEventListener("pointercancel", endStroke);

/* ---------- 8. 바인딩 ---------- */
document.querySelectorAll(".tab[data-tab]").forEach((t) => t.addEventListener("click", () => setTab(t.dataset.tab)));
$("#tabStyle").addEventListener("click", () => setTab("layout"));
let bandBefore = null;
$("#bandSize").addEventListener("input", () => {
  if (!doc.layout) return;
  bandBefore ??= snap();
  doc.layout.cell = bandCell(); render();
});
$("#bandSize").addEventListener("change", () => { if (bandBefore) commit(bandBefore); bandBefore = null; });
$("#stampColor").addEventListener("input", (e) => { ui.stampColor = e.target.value; });
$("#fileInput").addEventListener("change", (e) => readFile(e.target.files[0]));
$("#btnSample").addEventListener("click", () => loadImage("assets/sample.jpg"));
$("#btnUndo").addEventListener("click", undo);
$("#btnRedo").addEventListener("click", redo);
$("#btnExport").addEventListener("click", () => {
  if (!photo) return;
  const a = document.createElement("a");
  a.download = "egoinobject.png";
  a.href = canvas.toDataURL("image/png");
  a.click();
});

/* ---------- 9. 화면 맞춤 (421×749 원본 비율 유지) ---------- */
function fit() {
  const pad = innerWidth > 461 ? 40 : 0;
  const sc = Math.min(1, innerWidth / 421);
  app.style.transform = sc < 1 ? `scale(${sc})` : "";
  const vp = $("#viewport");
  vp.style.padding = `${pad}px 0`;
  vp.style.height = `${749 * sc + pad * 2}px`;
}
addEventListener("resize", fit);
fit();

buildThumbs();
syncUI();
document.fonts?.ready.then(render);
