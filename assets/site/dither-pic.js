/*
  dither-pic.js: a render drawn the way the robot page's first screen draws its leg, without the character
  grid and without the soft copy or the colour streaks: the render ordered-dithered (8x8 Bayer) in the
  robot's own colours, a slow diagonal wave of light over it, a faint glow, and behind it the firmware's
  lines flowing sideways as behind the first screen (over the whole of data-code-host when it is set); the pointer lifts what is under it. One canvas over
  the <img> of each [data-dither]; ~30 fps while on screen, one still frame under reduced motion. The <img>
  stays as the picture without script.
*/
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const BAYER = (() => {
  const m = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]];
  return Float32Array.from(m.flat(), v => (v + 0.5) / 64);
})();
// the robot's colours (as in hero-ascii.js): the hue each is recognised by, its deep and lit tones
const DCOL = [
  { hue: [235, 110, 30], deep: [122, 44, 14], lit: [255, 138, 52] },    // printed orange
  { hue: [40, 70, 200], deep: [24, 38, 112], lit: [92, 132, 255] },     // servo blue
  { hue: [40, 150, 70], deep: [122, 44, 14], lit: [255, 138, 52] },     // green feet, drawn in the printed orange
  { hue: [225, 220, 210], deep: [92, 90, 86], lit: [246, 240, 230] },   // white horns and boards
  { hue: [70, 72, 78], deep: [34, 36, 40], lit: [120, 124, 132] },      // the dark board
];

// the flowing code behind the picture, as behind the first screen: lines of the robot's own firmware
const CODE = [
  'Adafruit_PWMServoDriver pwm(0x40);',
  'constexpr uint16_t SERVO_MIN_US = 600;  constexpr uint16_t SERVO_MAX_US = 2300;',
  'const uint8_t legs[4][3] = { {12, 13, 14}, {8, 9, 10}, {4, 5, 6}, {0, 1, 2} };',
  'const float HOME[4][3] = { {98, 155, 160}, {94, 17, 25}, {92, 22, 25}, {98, 155, 160} };',
  'const uint8_t ORDER[4] = {0, 3, 1, 2};   // A D B C',
  'constexpr uint16_t READY_MS = 800;  constexpr uint16_t LIFT_MS = 200;  constexpr uint16_t SWING_MS = 400;',
  'float hipAng(uint8_t l, float x) { return CENTER[l] + DIR[l] * x; }',
  'float e = u * u * (3.0f - 2.0f * u);',
  'uint16_t us = SERVO_MIN_US + (uint16_t)(angle * (SERVO_MAX_US - SERVO_MIN_US) / 180.0f + 0.5f);',
  'if (l == s) x[l] = S;  else x[l] -= 2 * S / 3;',
  'struct StablePose { float a[3]; uint16_t ms; };   // shift, lift, swing, set down',
  'balance = P * err + I * sum + D * rate;   // every 20 ms',
  'case \'r\': reload(); break;  case \'t\': stand(); break;  case \'w\': cmdWalk(); break;',
  'r.ang[0] = WalkLog::pack(imu.roll, 100);  r.ang[1] = WalkLog::pack(imu.pitch, 100);',
];
const ACC = [255, 106, 61];

// the render with its green foot tips turned to the printed orange (as the first screen does)
function recolor(img) {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gr = d[i + 1], b = d[i + 2];
    if (gr > r * 1.15 && gr > b * 1.1 && gr > 24) { const v = Math.min(255, gr * 1.15); d[i] = v; d[i + 1] = v * 0.46; d[i + 2] = v * 0.13; }
  }
  g.putImageData(im, 0, 0);
  return c;
}

function mount(host) {
  const img = host.querySelector('img');
  // the framing: data-zoom crops in (1 = the whole render, covering the box), data-focus is the point of the
  // render (0..1, 0..1) kept at the box's data-at point, so the picture can run off the box's edges
  const num = (s, d) => (s ? s.split(',').map(Number) : d);
  const cover = (w, h) => {
    const z = +(host.dataset.zoom || 1), [fx, fy] = num(host.dataset.focus, [.5, .5]), [ax, ay] = num(host.dataset.at, [.5, .5]);
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * z, dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    return [w * ax - dw * fx, h * ay - dh * fy, dw, dh];
  };
  const canvas = document.createElement('canvas');
  canvas.className = 'dither__canvas'; canvas.setAttribute('aria-hidden', 'true');
  img.after(canvas);
  const ctx = canvas.getContext('2d');
  const field = (host.dataset.codeHost && host.closest(host.dataset.codeHost)) || host;
  const ccan = field === host ? canvas : document.createElement('canvas');
  if (ccan !== canvas) { ccan.className = 'dither__code'; ccan.setAttribute('aria-hidden', 'true'); field.prepend(ccan); }
  const cctx = ccan.getContext('2d');
  let CW = 1, CH = 1;
  const dcan = document.createElement('canvas'), dctx = dcan.getContext('2d');
  const glow = document.createElement('canvas'), gctx = glow.getContext('2d');
  let codeRows = [], codeLh = 18, pic = null, picSrc = '', W = 0, H = 0, dpr = 1, dpx = 3, dw = 1, dh = 1, dLum, dCls, dimg, key = '';
  let ready = false, visible = false, raf = 0, last = 0, t0 = 0;
  const pointer = { x: -1e4, y: -1e4, on: false }, sp = { x: -1e4, y: -1e4, a: 0 };

  function layout() {
    const r = host.getBoundingClientRect(), fr = field.getBoundingClientRect();
    const nW = Math.max(1, Math.round(r.width)), nH = Math.max(1, Math.round(r.height)), nD = Math.min(coarse ? 1.5 : 2, devicePixelRatio || 1);
    const k = `${nW}x${nH}@${nD}|${Math.round(fr.width)}x${Math.round(fr.height)}|${img.currentSrc}`;
    if (k === key) return false;
    key = k; W = nW; H = nH; dpr = nD; CW = Math.max(1, Math.round(fr.width)); CH = Math.max(1, Math.round(fr.height));
    if (ccan !== canvas) { ccan.width = Math.round(CW * dpr); ccan.height = Math.round(CH * dpr); }
    const PW = Math.round(W * dpr), PH = Math.round(H * dpr);
    canvas.width = PW; canvas.height = PH;
    if (!pic || picSrc !== img.currentSrc) { pic = recolor(img); picSrc = img.currentSrc; }
    // the dither: each cell's colour class and brightness, sampled once
    dpx = W < 640 ? 2.5 : 3;
    dw = Math.ceil(W / dpx); dh = Math.ceil(H / dpx); dcan.width = dw; dcan.height = dh;
    const ds = document.createElement('canvas'); ds.width = dw; ds.height = dh;
    const dsx = ds.getContext('2d', { willReadFrequently: true }); { const [x, y, w, h] = cover(dw, dh); dsx.drawImage(pic, x, y, w, h); }
    const px = dsx.getImageData(0, 0, dw, dh).data;
    dLum = new Float32Array(dw * dh); dCls = new Uint8Array(dw * dh);
    for (let i = 0; i < dw * dh; i++) {
      const r0 = px[i * 4], g0 = px[i * 4 + 1], b0 = px[i * 4 + 2], a0 = px[i * 4 + 3] / 255;
      dLum[i] = a0 < .05 ? 0 : Math.min(1, Math.pow((0.3 * r0 + 0.59 * g0 + 0.11 * b0) / 255, 0.95) * 1.05) * a0;
      let best = 0, bd = Infinity;
      for (let k = 0; k < DCOL.length; k++) { const c = DCOL[k].hue, d = (c[0] - r0) ** 2 + (c[1] - g0) ** 2 + (c[2] - b0) ** 2; if (d < bd) { bd = d; best = k; } }
      dCls[i] = best;
    }
    dimg = dctx.createImageData(dw, dh);
    // the code rows: one strip per row, the line repeated past the box; one row in five in the accent
    const cfs = W < 640 ? 10 : 12, cfont = `400 ${cfs * dpr}px "Geist Mono", ui-monospace, Menlo, Consolas, monospace`;
    codeLh = Math.round(cfs * 1.75);
    const mc = document.createElement('canvas').getContext('2d'); mc.font = cfont;
    const cadv = mc.measureText('0').width;
    codeRows = [];
    for (let i = 0; i < Math.ceil(CH / codeLh) + 1; i++) {
      const line = CODE[(i * 5 + 2) % CODE.length] + '     ', period = line.length * cadv / dpr, reps = Math.ceil((CW + period) / period) + 1;
      const s = document.createElement('canvas'); s.width = Math.ceil(period * reps * dpr); s.height = Math.ceil(codeLh * dpr);
      const sx = s.getContext('2d'); sx.font = cfont; sx.textBaseline = 'middle';
      sx.fillStyle = i % 5 === 3 ? `rgb(${ACC})` : '#b9bec8'; sx.fillText(line.repeat(reps), 0, s.height / 2);
      codeRows.push({ s, period, speed: (10 + ((i * 29) % 25)) * (i % 4 === 1 ? -1 : 1) });
    }
    glow.width = Math.max(1, Math.round(PW / 5)); glow.height = Math.max(1, Math.round(PH / 5)); gctx.imageSmoothingQuality = 'high';
    return true;
  }

  function frame(t) {
    const PW = canvas.width, PH = canvas.height, ts = t / 1000;
    sp.x += (pointer.x - sp.x) * 0.2; sp.y += (pointer.y - sp.y) * 0.2; sp.a += ((pointer.on ? 1 : 0) - sp.a) * 0.12;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, PW, PH);
    // the code, faint, flowing sideways over the whole field (the card), under the words and the picture
    if (ccan !== canvas) cctx.clearRect(0, 0, ccan.width, ccan.height);
    cctx.globalCompositeOperation = 'lighter'; cctx.globalAlpha = 0.12;
    for (let i = 0; i < codeRows.length; i++) {
      const row = codeRows[i];
      let o = (ts * row.speed) % row.period; if (o < 0) o += row.period;
      cctx.drawImage(row.s, -o * dpr, i * codeLh * dpr);
    }
    cctx.globalCompositeOperation = 'source-over'; cctx.globalAlpha = 1;
    // the dithered render: a slow diagonal wave of light, the pointer lifting what is under it
    const d = dimg.data, pxs = sp.x / dpx, pys = sp.y / dpx, prr = (W < 640 ? 70 : 110) / dpx;
    for (let y = 0, i = 0; y < dh; y++) {
      const row = (y & 7) * 8, wy = y * 0.045;
      for (let x = 0; x < dw; x++, i++) {
        const o = i * 4;
        let v = dLum[i];
        if (v < 0.05) { d[o + 3] = 0; continue; }
        v += 0.12 * Math.sin(x * 0.03 + wy - ts * 1.1) + 0.05 * Math.sin(x * 0.11 - y * 0.07 + ts * 2.3);
        if (sp.a > 0.02) { const dd = Math.hypot(x - pxs, y - pys); if (dd < prr) v += 0.35 * (1 - dd / prr) * sp.a; }
        const th = BAYER[row + (x & 7)], col = DCOL[dCls[i]];
        const c = v > 0.62 + th * 0.36 ? col.lit : v > 0.12 + th * 0.5 ? col.deep : null;
        if (!c) { d[o + 3] = 0; continue; }
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
    }
    dctx.putImageData(dimg, 0, 0);
    ctx.globalAlpha = .95; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(dcan, 0, 0, dw * dpx * dpr, dh * dpx * dpr);
    ctx.imageSmoothingEnabled = true;
    // a glow: the dither shrunk and laid back over itself
    gctx.clearRect(0, 0, glow.width, glow.height); gctx.drawImage(dcan, 0, 0, glow.width, glow.height);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .18; ctx.drawImage(glow, 0, 0, PW, PH);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  function tick(now) {
    raf = 0;
    if (!ready || reduced || !visible || document.hidden) return;
    if (now - last >= (coarse ? 42 : 33)) { last = now; frame(now - t0); }
    raf = requestAnimationFrame(tick);
  }
  const sync = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } if (ready && !reduced && visible && !document.hidden) raf = requestAnimationFrame(tick); };
  function start() {
    if (ready || !img.naturalWidth) return;
    ready = true; layout(); host.classList.add('is-live'); t0 = performance.now();
    if (reduced) frame(2600); else sync();
  }
  const zone = host.closest('a, section') || host;
  if (!reduced) {
    zone.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const r = host.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; if (!pointer.on && sp.a < .02) { sp.x = pointer.x; sp.y = pointer.y; } pointer.on = true; });
    zone.addEventListener('pointerleave', () => { pointer.on = false; });
  }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }).observe(field);
  document.addEventListener('visibilitychange', sync);
  let rz = 0;
  const ro = new ResizeObserver(() => { if (!ready) return; clearTimeout(rz); rz = setTimeout(() => { if (layout() && reduced) frame(2600); }, 150); });
  ro.observe(host); if (field !== host) ro.observe(field);
  img.addEventListener('load', () => { if (ready) { key = ''; layout(); if (reduced) frame(2600); } else go(); });
  // the code is drawn in Geist Mono: wait for it, but never more than 0.8 s (a slow font must not hold the picture back)
  const go = () => Promise.race([document.fonts ? document.fonts.load('400 12px "Geist Mono"').catch(() => {}) : null, new Promise(r => setTimeout(r, 800))]).then(start);
  if (img.complete && img.naturalWidth) go();
}

document.querySelectorAll('[data-dither]').forEach(mount);
