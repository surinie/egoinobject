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
  while (svg.firstChild) svg.removeChild(svg.firstChild);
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
    if (mode === "tabs") { Wt(102, 204); Wt(204, 306); }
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
  document.documentElement.classList.toggle("is-done", app.dataset.mode === "done");
  document.querySelectorAll(".tab[data-tab]").forEach((t) =>
    t.classList.toggle("active", t.dataset.tab === app.dataset.tab));
  document.querySelectorAll(".thumb.layout").forEach((t) =>
    t.classList.toggle("selected", (doc.layout && doc.layout.type) === t.dataset.layout));
  document.querySelectorAll("#styleStamps .thumb").forEach((t) =>
    t.classList.toggle("selected", t.dataset.pattern === ui.bandPattern));
  document.querySelectorAll("#stampThumbs .thumb").forEach((t) =>
    t.classList.toggle("selected", ui.stampPicked && t.dataset.pattern === ui.stampPattern));
  app.classList.toggle("has-image", !!photo);
  app.dataset.layout = doc.layout ? doc.layout.type : "";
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
  doc.layout = doc.layout && doc.layout.type === type && app.dataset.mode === "tabs"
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

/* ---------- 6. 렌더 ---------- */
function drawPattern(name, x, y, cell, color, c = ctx) {
  c.fillStyle = color;
  PATTERNS[name].rows.forEach((row, ry) =>
    row.forEach((rx) => c.fillRect(Math.round(x + rx * cell), Math.round(y + ry * cell), Math.ceil(cell), Math.ceil(cell))));
}

/* layout 1 : 위·아래 픽셀 패턴 띠 (사진은 전체) */
function drawBands() {
  const L = doc.layout, tile = GRID * L.cell;
  for (const y of [0, H - tile]) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, y, W, tile); ctx.clip();
    for (let tx = 0; tx < W; tx += tile) drawPattern(L.pattern, tx, y, L.cell, PATTERNS[L.pattern].color);
    ctx.restore();
  }
}

/* layout 2·3 : 그래픽 블록 + 사진 (참고 이미지 1·2 비율 그대로, 1659×2212 → 900×1200) */
const SPLIT_Y = 630;                       // 1162 / 2212
// 스타일별 컬러 조합 (참고 이미지에서 추출)
const SCHEMES = {
  orange: { bg: "#dbe64e", fg: "#f55a06" },   // 연두 + 주황 : 물방울
  blue:   { bg: "#ffcf64", fg: "#4d5ef7" },   // 노랑 + 파랑 : 체크
  maroon: { bg: "#8b8bef", fg: "#632633" },   // 라벤더 + 자주 : 삼각형
};
function drawPhoto(x, y, w, h) {
  const s = Math.max(w / photo.width, h / photo.height);
  const dw = photo.width * s, dh = photo.height * s;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(photo, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

// 엇갈린 물방울 무늬. firstRow = 첫 줄 중심 y, x0 = 첫 줄 첫 점 중심 x (영역 기준)
function drawDots(x, y, w, h, sc, firstRow, x0) {
  const k = 1;                              // 고정 크기 (size 슬라이더 없음)
  const step = 194.8, r = 50.7;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = sc.bg; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = sc.fg;
  for (let row = -2; y + firstRow * k + row * step < y + h + r; row++) {
    const cy = y + firstRow * k + row * step;
    const off = (Math.abs(row) % 2) * step / 2;
    for (let cx = x + x0 * k + off - step * 3; cx < x + w + r; cx += step) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// 체크 (참고 이미지 000 : 7칸 × 행 높이 107.3, 첫 줄은 76.5만 보임, 왼쪽 위 = 파랑)
function drawChecker(x, y, w, h, sc) {
  const cw = W / 7, ch = 107.3, first = 76.5;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = sc.bg; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = sc.fg;
  for (let r = 0, ty = y + first - ch; ty < y + h; r++, ty += ch)
    for (let c = 0, tx = x; tx < x + w; c++, tx += cw)
      if ((r + c) % 2 === 0) ctx.fillRect(Math.round(tx), Math.round(ty), Math.ceil(cw), Math.ceil(ch));
  ctx.restore();
}

// 삼각형 (참고 이미지 0000 : 6칸 × 행 높이 140.7, 위 5px 여백, 칸마다 오른쪽 아래 삼각형 = 자주)
function drawTriangles(x, y, w, h, sc) {
  const cw = W / 6, ch = 140.7, top = 5;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = sc.bg; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = sc.fg;
  for (let ty = y + top; ty < y + h; ty += ch)
    for (let tx = x; tx < x + w; tx += cw) {
      ctx.beginPath();
      ctx.moveTo(tx, ty + ch); ctx.lineTo(tx + cw, ty); ctx.lineTo(tx + cw, ty + ch); ctx.closePath();
      ctx.fill();
    }
  ctx.restore();
}

function drawStyleBlock(x, y, w, h, pattern, dotFirstRow, dotX0) {
  const sc = SCHEMES[pattern];
  if (pattern === "blue") drawChecker(x, y, w, h, sc);
  else if (pattern === "maroon") drawTriangles(x, y, w, h, sc);
  else drawDots(x, y, w, h, sc, dotFirstRow, dotX0);
}

// 이미지 2 왼쪽 아래 : 진한 색 블록 + 밝은 색 눈 두 개 (스타일 컬러 조합을 따라감)
function drawEyes(x, y, w, h, sc) {
  ctx.fillStyle = sc.fg; ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 7.6; ctx.strokeStyle = sc.bg;
  const R = 54.8, cy = 925;
  ctx.beginPath(); ctx.arc(171.4, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(277.2, cy, R, 0, Math.PI * 2);   // 오른쪽 눈이 왼쪽 눈 윤곽을 덮음
  ctx.fillStyle = sc.fg; ctx.fill(); ctx.stroke();
  ctx.fillStyle = sc.bg;
  ctx.beginPath(); ctx.arc(193.1, 909.8, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(297.3, 909.8, 12.5, 0, Math.PI * 2); ctx.fill();
}

function drawBase() {
  const L = doc.layout;
  const type = L ? L.type : null;
  if (type === "bottom") {                       // 위 사진 / 아래 패턴
    drawPhoto(0, 0, W, SPLIT_Y);
    drawStyleBlock(0, SPLIT_Y, W, H - SPLIT_Y, L.pattern, 86.8, 17.4);
  } else if (type === "side") {                  // 왼쪽 패턴+눈 / 오른쪽 사진
    drawPhoto(W / 2, 0, W / 2, H);
    drawStyleBlock(0, 0, W / 2, SPLIT_Y, L.pattern, 120.4, 36.9);
    drawEyes(0, SPLIT_Y, W / 2, H - SPLIT_Y, SCHEMES[L.pattern]);
  } else {
    drawPhoto(0, 0, W, H);
    if (type === "bands") drawBands();
  }
}

const FONT_SIZE = 66;

/* 로고 폰트 : Adobe Fonts kit(blb3bbb)에서 불러온 폰트를 자동으로 찾아 씀.
   특정 폰트/굵기로 고정하려면 아래 두 값을 채우면 됨 (예: "neue-machina", 700) */
const LOGO_FONT_FAMILY = "";
const LOGO_FONT_WEIGHT = 0;
const UI_FAMILIES = ["inter"];
const logoFont = { family: LOGO_FONT_FAMILY || null, weight: LOGO_FONT_WEIGHT || 700 };
const fontCss = () => `${logoFont.weight} ${FONT_SIZE}px ${logoFont.family ? `"${logoFont.family}", ` : ""}sans-serif`;

async function detectLogoFont() {
  if (!LOGO_FONT_FAMILY) {
    const faces = [...document.fonts].filter((f) =>
      !UI_FAMILIES.includes(f.family.replace(/["']/g, "").toLowerCase()) && f.style === "normal");
    if (!faces.length) return;
    const fam = faces[0].family.replace(/["']/g, "");
    const weights = faces.filter((f) => f.family.replace(/["']/g, "") === fam).map((f) => parseInt(f.weight) || 400);
    logoFont.family = fam;
    logoFont.weight = weights.includes(700) ? 700 : Math.max(...weights);
  }
  try { await document.fonts.load(fontCss(), "egoinbjct"); } catch (e) {}
  console.info("[egoinobject] logo font:", logoFont.family, logoFont.weight);
  render();
}
addEventListener("typekit-active", detectLogoFont);
if (document.fonts && document.fonts.addEventListener)
  document.fonts.addEventListener("loadingdone", () => { if (!logoFont.family) detectLogoFont(); });

// 'o' 자리의 점 : 그 폰트의 x-height와 'o' 폭에 맞춰 크기·위치 결정
function dotMetrics() {
  ctx.font = fontCss();
  const xh = ctx.measureText("x").actualBoundingBoxAscent || FONT_SIZE * 0.5;
  const adv = ctx.measureText("o").width;
  const r = Math.min(xh * 0.53, adv * 0.45);
  return { adv, r, cx: adv / 2, cy: -xh / 2 };
}
function glyphAdvance(ch) {
  ctx.font = fontCss();
  return ch === "o" ? dotMetrics().adv : ctx.measureText(ch).width;
}
function drawLetter(l) {
  ctx.save();
  ctx.translate(l.x, l.y);
  ctx.rotate(l.angle);
  ctx.fillStyle = "#000";
  if (l.ch === "o") {
    const d = dotMetrics();
    ctx.beginPath(); ctx.arc(d.cx, d.cy, d.r, 0, Math.PI * 2); ctx.fill();
    // 로고처럼 안쪽 오른쪽 위에 흰 점
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(d.cx + d.r * 0.6, d.cy - d.r * 0.4, d.r * 0.24, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.font = fontCss();
    ctx.textBaseline = "alphabetic";
    ctx.fillText(l.ch, 0, 0);
  }
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, W, H);
  if (!photo) return;
  drawBase();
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
    const adv = glyphAdvance(ch) + 1;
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

/* ---------- 8. 시작 : 레이아웃 탭 + 고정 이미지 ---------- */
app.dataset.mode = "tabs";
app.dataset.tab = "layout";
buildThumbs();
syncUI();
loadImage("assets/sample.jpg");   // 이미지 고정

/* ---------- 8b. 바인딩 ---------- */
document.querySelectorAll(".tab[data-tab]").forEach((t) => t.addEventListener("click", () => setTab(t.dataset.tab)));
$("#tabStyle").addEventListener("click", () => setTab("layout"));
// style 창이 열린 상태에서 썸네일·슬라이더 말고 다른 곳(사진, 빈 배경)을 한 번 누르면 원래 창으로
document.addEventListener("pointerdown", (e) => {
  if (app.dataset.mode !== "style") return;
  if (e.target.closest(".thumb, .ctl, #tabStyle")) return;
  e.stopPropagation();
  setTab("layout");
}, true);
let bandBefore = null;
$("#bandSize").addEventListener("input", () => {
  if (!doc.layout) return;
  if (!bandBefore) bandBefore = snap();
  doc.layout.cell = bandCell(); render();
});
$("#bandSize").addEventListener("change", () => { if (bandBefore) commit(bandBefore); bandBefore = null; });
$("#stampColor").addEventListener("input", (e) => { ui.stampColor = e.target.value; });
$("#btnUndo").addEventListener("click", undo);
$("#btnRedo").addEventListener("click", redo);
// → : 저장 후 완료 화면
$("#btnExport").addEventListener("click", () => {
  if (!photo || app.dataset.mode === "done") return;
  render();
  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.download = "egoinobject.png";
  a.href = url;
  a.click();
  $("#resultImg").src = url;
  app.dataset.mode = "done";
  syncUI();
});

// 다시하기 : 편집 내용을 비우고 layout 탭으로
$("#btnRestart").addEventListener("click", () => {
  doc = { layout: null, stamps: [], letters: [], letterIdx: 0 };
  past = []; future = [];
  ui.stampPicked = false;
  setTab("layout");
  render();
});

/* ---------- 9. 화면 맞춤 (421×749 원본 비율 유지) ---------- */
const isFullscreen = () =>
  !!document.fullscreenElement || !!document.webkitFullscreenElement ||
  matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone === true;

function fit() {
  const vp = $("#viewport");
  const full = isFullscreen();
  document.documentElement.classList.toggle("is-fullscreen", full);
  if (full) {
    // 전체화면 : 화면 가로·세로에 맞춰 꽉 차게, 가운데 정렬
    const sc = Math.min(innerWidth / 421, innerHeight / 749);
    app.style.transform = `scale(${sc})`;
    vp.style.padding = "0";
    vp.style.height = `${innerHeight}px`;
    return;
  }
  const pad = innerWidth > 461 ? 40 : 0;
  const sc = Math.min(1, innerWidth / 421);
  app.style.transform = sc < 1 ? `scale(${sc})` : "";
  vp.style.padding = `${pad}px 0`;
  vp.style.height = `${749 * sc + pad * 2}px`;
}
addEventListener("resize", fit);
document.addEventListener("fullscreenchange", fit);
document.addEventListener("webkitfullscreenchange", fit);
fit();

/* 접속 후 첫 터치/클릭에 전체화면 전환
   (브라우저 정책상 사용자 동작 없이 바로 전환은 불가. iPhone Safari는 미지원 → 홈 화면에 추가 시 전체화면) */
function goFullscreen() {
  if (isFullscreen()) return;
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req) Promise.resolve(req.call(el, { navigationUI: "hide" })).catch(() => {});
}
document.addEventListener("pointerdown", goFullscreen, { once: true, capture: true });


if (document.fonts && document.fonts.ready) document.fonts.ready.then(detectLogoFont);
