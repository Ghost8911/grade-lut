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
const soundIcon = document.getElementById('soundIcon');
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

// --- Glyph flash & Web Audio click ---
let glyphTimer = null;
let audioCtx = null;

function flashGlyph() {
  viewportFrame.classList.add('glyph-flash');
  clearTimeout(glyphTimer);
  glyphTimer = setTimeout(() => viewportFrame.classList.remove('glyph-flash'), 160);
}

function playClick(freq = 640, dur = 0.03) {
  if (!state.sound) return;
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + dur);
}

// --- WebGL setup ---
const gl = glCanvas.getContext('webgl', { preserveDrawingBuffer: true });

const VERT_SRC = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  void main() {
    v_uv = a_uv;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_tex;
  uniform float u_exposure;
  uniform float u_contrast;
  uniform float u_saturation;
  uniform float u_temperature;
  uniform float u_tint;
  uniform float u_grain;
  uniform float u_time;
  uniform int u_lut;
  uniform int u_bypass;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec3 applyLut(vec3 c, int lut) {
    if (lut == 1) {
      // KODAK 2383
      c = pow(max(c, 0.0), vec3(1.06, 1.02, 0.96));
      c.r += 0.03 * c.r;
      c.b -= 0.02 * (1.0 - c.b);
    } else if (lut == 2) {
      // FUJI 400H
      c = pow(max(c, 0.0), vec3(0.98, 0.96, 1.0));
      c.g += 0.03;
      c.b += 0.02;
    } else if (lut == 3) {
      // TEAL // ORANGE
      float luma = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 shadows = vec3(0.0, 0.06, 0.09);
      vec3 highlights = vec3(0.08, 0.03, -0.05);
      c += mix(shadows, highlights, smoothstep(0.2, 0.8, luma));
    } else if (lut == 4) {
      // MONO 01
      float g = dot(c, vec3(0.299, 0.587, 0.114));
      g = (g - 0.5) * 1.18 + 0.5;
      c = vec3(g);
    } else if (lut == 5) {
      // PORTRA 800
      c = pow(max(c, 0.0), vec3(0.96, 0.98, 1.02));
      c.r += 0.025;
      c.g += 0.01;
    }
    return clamp(c, 0.0, 1.0);
  }

  void main() {
    vec4 tex = texture2D(u_tex, v_uv);
    vec3 c = tex.rgb;

    if (u_bypass == 0) {
      c *= pow(2.0, u_exposure);
      c.r += u_temperature * 0.18;
      c.b -= u_temperature * 0.18;
      c.g += u_tint * 0.15;
      c = (c - 0.5) * (1.0 + u_contrast * 0.8) + 0.5;
      float luma = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(luma), c, 1.0 + u_saturation);
      c = applyLut(clamp(c, 0.0, 1.0), u_lut);

      if (u_grain > 0.001) {
        float n = hash(v_uv * 1024.0 + u_time) - 0.5;
        c += n * u_grain * 0.16;
      }
    }

    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }
`;

function compileShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s;
}

const program = gl.createProgram();
gl.attachShader(program, compileShader(gl.VERTEX_SHADER, VERT_SRC));
gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, FRAG_SRC));
gl.linkProgram(program);
gl.useProgram(program);

const quad = new Float32Array([
  -1, -1, 0, 1,
   1, -1, 1, 1,
  -1,  1, 0, 0,
   1,  1, 1, 0,
]);

const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

const aPos = gl.getAttribLocation(program, 'a_pos');
const aUv = gl.getAttribLocation(program, 'a_uv');
gl.enableVertexAttribArray(aPos);
gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
gl.enableVertexAttribArray(aUv);
gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

const tex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, tex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

const uniforms = {
  exposure: gl.getUniformLocation(program, 'u_exposure'),
  contrast: gl.getUniformLocation(program, 'u_contrast'),
  saturation: gl.getUniformLocation(program, 'u_saturation'),
  temperature: gl.getUniformLocation(program, 'u_temperature'),
  tint: gl.getUniformLocation(program, 'u_tint'),
  grain: gl.getUniformLocation(program, 'u_grain'),
  time: gl.getUniformLocation(program, 'u_time'),
  lut: gl.getUniformLocation(program, 'u_lut'),
  bypass: gl.getUniformLocation(program, 'u_bypass'),
};

const LUT_MAP = { none: 0, kodak: 1, fuji: 2, teal: 3, mono: 4, portra: 5 };

// --- Render & histogram ---
const sampleCanvas = document.createElement('canvas');
sampleCanvas.width = 64;
sampleCanvas.height = 36;
const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
let mediaEl = null;
let rafId = null;

function drawHistogram() {
  sampleCtx.drawImage(glCanvas, 0, 0, sampleCanvas.width, sampleCanvas.height);
  const { data } = sampleCtx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height);
  const bins = new Uint32Array(64);
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    bins[Math.min(63, Math.floor((luma / 255) * 64))]++;
  }
  const max = Math.max(...bins, 1);
  const w = histoCanvas.width;
  const h = histoCanvas.height;
  histoCtx.clearRect(0, 0, w, h);
  histoCtx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  const bw = w / 64;
  for (let i = 0; i < 64; i++) {
    const bh = (bins[i] / max) * (h - 6);
    histoCtx.fillRect(i * bw, h - bh, bw - 0.5, bh);
  }
  document.getElementById('ledHisto').classList.add('on');
}

function updateLeds() {
  document.getElementById('ledExposure').classList.toggle('on', state.exposure !== 0);
  document.getElementById('ledColor').classList.toggle(
    'on',
    state.contrast !== 0 || state.saturation !== 0 || state.temperature !== 0 || state.tint !== 0
  );
  document.getElementById('ledGrain').classList.toggle('on', state.grain !== 0);
}

function renderFrame(time = 0) {
  if (mediaEl && mediaEl.tagName === 'VIDEO' && mediaEl.readyState >= 2) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mediaEl);
  }

  gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  gl.uniform1f(uniforms.exposure, state.exposure);
  gl.uniform1f(uniforms.contrast, state.contrast / 100);
  gl.uniform1f(uniforms.saturation, state.saturation / 100);
  gl.uniform1f(uniforms.temperature, state.temperature / 100);
  gl.uniform1f(uniforms.tint, state.tint / 100);
  gl.uniform1f(uniforms.grain, state.grain / 100);
  gl.uniform1f(uniforms.time, (time * 0.001) % 100);
  gl.uniform1i(uniforms.lut, LUT_MAP[state.lut] || 0);
  gl.uniform1i(uniforms.bypass, state.bypass ? 1 : 0);

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  drawHistogram();
  updateLeds();
}

function startLoop() {
  cancelAnimationFrame(rafId);
  const loop = (t) => {
    renderFrame(t);
    if ((mediaEl && mediaEl.tagName === 'VIDEO') || state.grain > 0) {
      rafId = requestAnimationFrame(loop);
    }
  };
  rafId = requestAnimationFrame(loop);
}

// --- Media loaders ---
function loadDefaultCard() {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, c.width, c.height);
  g.addColorStop(0, '#10141c');
  g.addColorStop(0.5, '#2b3240');
  g.addColorStop(1, '#d97a4a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(640, 360, 210, 0, Math.PI * 2);
  ctx.fill();

  const swatches = ['#d71921', '#f2a65a', '#e8e8ec', '#4e8098', '#1b1d24'];
  swatches.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(465 + i * 74, 330, 56, 60);
  });

  glCanvas.width = c.width;
  glCanvas.height = c.height;
  resBadge.textContent = `${c.width} × ${c.height}`;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  renderFrame();
}

function loadFile(file) {
  if (!file) return;
  const url = URL.createObjectURL(file);

  if (file.type.startsWith('video/')) {
    const vid = document.createElement('video');
    vid.src = url;
    vid.loop = true;
    vid.muted = true;
    vid.playsInline = true;
    vid.onloadedmetadata = () => {
      mediaEl = vid;
      glCanvas.width = vid.videoWidth;
      glCanvas.height = vid.videoHeight;
      resBadge.textContent = `${vid.videoWidth} × ${vid.videoHeight}`;
      vid.play();
      flashGlyph();
      playClick(780, 0.04);
      startLoop();
    };
  } else if (file.type.startsWith('image/')) {
    const img = new Image();
    img.onload = () => {
      mediaEl = img;
      glCanvas.width = img.naturalWidth;
      glCanvas.height = img.naturalHeight;
      resBadge.textContent = `${img.naturalWidth} × ${img.naturalHeight}`;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      flashGlyph();
      playClick(780, 0.04);
      startLoop();
    };
    img.src = url;
  }
}

// --- Controls wiring ---
const sliderKeys = Object.keys(defaults);
sliderKeys.forEach((key) => {
  const sl = document.getElementById(`sl-${key}`);
  const val = document.getElementById(`val-${key}`);
  if (!sl || !val) return;

  sl.addEventListener('input', () => {
    const v = parseFloat(sl.value);
    state[key] = v;
    val.textContent = key === 'exposure' ? v.toFixed(2) : v;
    startLoop();
  });
});

document.querySelectorAll('[data-reset]').forEach((el) => {
  el.addEventListener('click', () => {
    const key = el.dataset.reset;
    state[key] = defaults[key];
    const sl = document.getElementById(`sl-${key}`);
    const val = document.getElementById(`val-${key}`);
    if (sl) sl.value = defaults[key];
    if (val) val.textContent = key === 'exposure' ? '0.00' : '0';
    playClick(520, 0.025);
    startLoop();
  });
});

resetAllBtn.addEventListener('click', () => {
  sliderKeys.forEach((key) => {
    state[key] = defaults[key];
    const sl = document.getElementById(`sl-${key}`);
    const val = document.getElementById(`val-${key}`);
    if (sl) sl.value = defaults[key];
    if (val) val.textContent = key === 'exposure' ? '0.00' : '0';
  });
  state.lut = 'none';
  lutDock.querySelectorAll('.lut-chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.lut === 'none');
  });
  flashGlyph();
  playClick(420, 0.05);
  startLoop();
});

lutDock.addEventListener('click', (e) => {
  const chip = e.target.closest('.lut-chip');
  if (!chip) return;
  state.lut = chip.dataset.lut;
  lutDock.querySelectorAll('.lut-chip').forEach((c) => c.classList.toggle('active', c === chip));
  flashGlyph();
  playClick(880, 0.03);
  startLoop();
});

// Hold canvas to bypass (RAW)
const setBypass = (on) => {
  state.bypass = on;
  bypassBadge.classList.toggle('show', on);
  startLoop();
};
glCanvas.addEventListener('pointerdown', () => setBypass(true));
window.addEventListener('pointerup', () => {
  if (state.bypass) setBypass(false);
});

// Top bar buttons
uploadBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => loadFile(e.target.files[0]));

drawerToggle.addEventListener('click', () => {
  const collapsed = inspector.classList.toggle('collapsed');
  drawerToggle.classList.toggle('active', !collapsed);
  playClick(600, 0.025);
});

soundBtn.addEventListener('click', () => {
  state.sound = !state.sound;
  soundBtn.classList.toggle('active', state.sound);
  soundIcon.innerHTML = state.sound
    ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" />'
    : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" />';
  if (state.sound) playClick(920, 0.04);
});

exportBtn.addEventListener('click', () => {
  renderFrame();
  const a = document.createElement('a');
  a.download = `grade-lut-${state.lut}-${Date.now()}.png`;
  a.href = glCanvas.toDataURL('image/png');
  a.click();
  flashGlyph();
  playClick(1040, 0.05);
});

// Drag & drop
window.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropOverlay.classList.add('active');
});
dropOverlay.addEventListener('dragleave', (e) => {
  if (e.target === dropOverlay) dropOverlay.classList.remove('active');
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dropOverlay.classList.remove('active');
  loadFile(e.dataTransfer.files[0]);
});

loadDefaultCard();0