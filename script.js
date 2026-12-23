// --- Dot-matrix background ---
const dotCanvas = document.getElementById('dotMatrix');
const dotCtx = dotCanvas.getContext('2d');

function drawDotMatrix() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  dotCanvas.width = w * dpr;
  dotCanvas.height = h * dpr;
  dotCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  dotCtx.clearRect(0, 0, w, h);

  const step = 22;
  dotCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let y = step / 2; y < h; y += step) {
    for (let x = step / 2; x < w; x += step) {
      dotCtx.beginPath();
      dotCtx.arc(x, y, 0.9, 0, Math.PI * 2);
      dotCtx.fill();
    }
  }
}

window.addEventListener('resize', drawDotMatrix);
drawDotMatrix();

// --- DOM refs ---
const glCanvas = document.getElementById('glCanvas');
const histoCanvas = document.getElementById('histoCanvas');
const histoCtx = histoCanvas.getContext('2d');
const viewportFrame = document.getElementById('viewportFrame');
const bypassBadge = document.getElementById('bypassBadge');
const resBadge = document.getElementById('resBadge');
const dropOverlay = document.getElementById('dropOverlay');
const inspector = document.getElementById('inspector');

const uploadBtn = document.getElementById('uploadBtn');
const fileInput = document.getElementById('fileInput');
const soundBtn = document.getElementById('soundBtn');
const drawerToggle = document.getElementById('drawerToggle');
const exportBtn = document.getElementById('exportBtn');
const resetAllBtn = document.getElementById('resetAllBtn');
const lutDock = document.getElementById('lutDock');

// --- State ---
const defaults = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  grain: 0,
};

const state = {
  ...defaults,
  lut: 'none',
  bypass: false,
  sound: false,
};

// --- Glyph flash helper ---
let glyphTimer = null;
function flashGlyph() {
  viewportFrame.classList.add('glyph-flash');
  clearTimeout(glyphTimer);
  glyphTimer = setTimeout(() => viewportFrame.classList.remove('glyph-flash'), 160);
}