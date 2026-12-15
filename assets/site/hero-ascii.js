/*
  hero-ascii.js: the first screen. A close-up render of one leg, dark and soft, whose bright parts turn
  into glowing characters, with slow colour streaks drifting across it.

  Layers, drawn each frame on one canvas:
    1. base    the render, blurred and dimmed (pre-built once per size by down- and up-scaling)
    2. streak  the render smeared sideways and saturated, added with 'lighter', drifting slowly
    3. glyphs  a character grid: each cell's brightness (from a pre-sampled grid, plus a moving noise
               field, the entrance and the pointer) picks a character from a ramp and its opacity; the
               glyphs are tinted by the render's own colours (source-atop) and added with 'lighter'
  Cost: one drawImage per lit cell (a glyph atlas), ~30 fps, nothing while off screen or paused.
  Reduced motion: one still frame. The <img> stays as the picture without script.
*/
// a page may set window.HERO_ASCII = { colors, code, accent: [r,g,b], recolor: false } before this module runs
const CFG = window.HERO_ASCII || {};
const ACC = CFG.accent || [255, 106, 61];
const RAMP = ' .·:-=+*/e2#';

// ordered dithering: the 8x8 Bayer matrix, normalised to 0..1
const BAYER = (() => {
  const m = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]];
  return Float32Array.from(m.flat(), v => (v + 0.5) / 64);
})();
// the robot's colours, each as the hue it is recognised by and the deep and lit tones it is dithered in
const DCOL = CFG.colors || [
  { hue: [235, 110, 30], deep: [122, 44, 14], lit: [255, 138, 52] },    // printed orange
  { hue: [40, 70, 200], deep: [24, 38, 112], lit: [92, 132, 255] },     // servo blue
  { hue: [40, 150, 70], deep: [122, 44, 14], lit: [255, 138, 52] },     // the feet (green in the render), drawn in the printed orange
  { hue: [225, 220, 210], deep: [92, 90, 86], lit: [246, 240, 230] },   // white horns
];
// the flowing code behind the hero: lines from the robot's own firmware (Wi-Fi details left out)
const CODE = CFG.code || [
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
  'constexpr float TURN_S = 20;  constexpr uint16_t TURN_BODY_MS = 1200;',
  'case \'r\': reload(); break;  case \'t\': stand(); break;  case \'w\': cmdWalk(); break;',
  'void startPhase(uint8_t p) { phase = p; const Phase& ph = curTable[p - 1]; }',
  'setPoseF(q[1], s, xs[s], WALK_FEMUR_UP, LIFT[s], TURN_SWING_MS);',
];

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

// a blur without ctx.filter: halve the picture n times, then double it back up with smoothing
function blurred(img, x, y, w, h, PW, PH, n) {
  let c = document.createElement('canvas'), k = 2;
  c.width = Math.max(1, Math.round(PW / k)); c.height = Math.max(1, Math.round(PH / k));
  let g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, x / k, y / k, w / k, h / k);
  for (let i = 1; i < n; i++) { const d = document.createElement('canvas'); d.width = Math.max(1, c.width >> 1); d.height = Math.max(1, c.height >> 1); const dg = d.getContext('2d'); dg.imageSmoothingQuality = 'high'; dg.drawImage(c, 0, 0, d.width, d.height); c = d; }
  for (let i = 1; i < n; i++) { const u = document.createElement('canvas'); u.width = c.width * 2; u.height = c.height * 2; const ug = u.getContext('2d'); ug.imageSmoothingQuality = 'high'; ug.drawImage(c, 0, 0, u.width, u.height); c = u; }
  return c;
}

function hash(i) { i = (i ^ 61) ^ (i >>> 16); i = i + (i << 3); i ^= i >>> 4; i = Math.imul(i, 0x27d4eb2d); i ^= i >>> 15; return (i >>> 0) / 4294967295; }

// the render with its green foot tips turned to the printed orange (same brightness), so no layer shows green
function recolor(img) {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gr = d[i + 1], b = d[i + 2];
    if (gr > r * 1.15 && gr > b * 1.1 && gr > 24) {
      const v = Math.min(255, gr * 1.15);
      d[i] = v; d[i + 1] = v * 0.46; d[i + 2] = v * 0.13;
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}

export function mountHeroAscii(host) {
  const img = host.querySelector('img');
  const hero = host.closest('.hero') || host;
  const btn = hero.querySelector('[data-code-pause]');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const mk = () => { const c = document.createElement('canvas'); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [base, bctx] = mk(), [streak, sctx] = mk(), [glyph, gctx] = mk(), [tint, tctx] = mk(), [atlas, actx] = mk(), [grid, grctx] = mk(), [glow, glowCtx] = mk();

  let codeRows = [], codeLh = 18;
  let dpx = 3, dw = 1, dh = 1, dLum = new Float32Array(1), dCls = new Uint8Array(1), dimg = null;
  const dcan = document.createElement('canvas'), dctx = dcan.getContext('2d');
  const sp = { x: -1e4, y: -1e4, a: 0 };                         // the pointer, eased: the light trails it a little
  const spot = document.createElement('canvas'), spctx = spot.getContext('2d');
  let W = 0, H = 0, dpr = 1, cw = 12, ch = 16, cols = 0, rows = 0, lum = null, phase = null, key = '', src = '';
  let exit = 0, ready = false, raf = 0, paused = false, visible = true, last = 0, t0 = 0, frozen = 0;
  const pointer = { x: -1e4, y: -1e4, on: false };
  let pic = null;

  // the render placed like object-fit: cover, anchored where the picture's own focus is
  function cover(w, h) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    return [(w - dw) * 0.85, (h - dh) * 0.5, dw, dh];
  }

  function layout(force) {
    const r = host.getBoundingClientRect();
    const nW = Math.max(1, Math.round(r.width)), nH = Math.max(1, Math.round(r.height));
    const nD = Math.min(coarse ? 1.5 : 2, window.devicePixelRatio || 1);
    const k = `${nW}x${nH}@${nD}|${img.currentSrc}`;
    if (!force && k === key) return false;
    if (src !== img.currentSrc || !pic) pic = CFG.recolor === false ? img : recolor(img);
    key = k; W = nW; H = nH; dpr = nD; src = img.currentSrc;
    const PW = Math.round(W * dpr), PH = Math.round(H * dpr);
    for (const c of [canvas, glyph, tint]) { c.width = PW; c.height = PH; }
    glow.width = Math.max(1, Math.round(PW / 5)); glow.height = Math.max(1, Math.round(PH / 5)); glowCtx.imageSmoothingQuality = 'high';

    // 1. base: a soft, dim copy (stepped down by halves and back up, so the blur has no blocks)
    const [x, y, w, h] = cover(PW, PH);
    base.width = PW; base.height = PH;
    const soft = blurred(pic, x, y, w, h, PW, PH, 5);
    bctx.drawImage(soft, 0, 0, PW, PH);
    bctx.globalCompositeOperation = 'multiply';
    bctx.fillStyle = 'rgb(150,150,158)'; bctx.fillRect(0, 0, PW, PH);
    bctx.globalCompositeOperation = 'source-over';

    // 1b. the dither: the render sampled on a coarse pixel grid, each cell's colour class and brightness kept
    //     once; every frame an 8x8 Bayer matrix turns brightness into a dark or a lit tone of that colour
    dpx = W < 640 ? 3 : 3;
    dw = Math.ceil(W / dpx); dh = Math.ceil(H / dpx);
    dcan.width = dw; dcan.height = dh;
    const ds = document.createElement('canvas'); ds.width = dw; ds.height = dh;
    const dsx = ds.getContext('2d', { willReadFrequently: true });
    const [qx, qy, qw, qh] = cover(dw, dh);
    dsx.drawImage(pic, qx, qy, qw, qh);
    const dsrc = dsx.getImageData(0, 0, dw, dh).data;
    dLum = new Float32Array(dw * dh); dCls = new Uint8Array(dw * dh);
    for (let i = 0; i < dw * dh; i++) {
      const r = dsrc[i * 4], g = dsrc[i * 4 + 1], b = dsrc[i * 4 + 2];
      const l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
      dLum[i] = Math.min(1, Math.pow(l, 0.7) * 1.35);
      let best = 0, bd = Infinity;                                  // which of the robot's colours this pixel is
      for (let k = 0; k < DCOL.length; k++) {
        const c = DCOL[k].hue, d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2;
        if (d < bd) { bd = d; best = k; }
      }
      dCls[i] = best;
    }
    dimg = dctx.createImageData(dw, dh);
    // 2. streak: squeezed hard sideways, then stretched back: long horizontal smears of colour
    const sq = document.createElement('canvas'), sqx = sq.getContext('2d');
    sq.width = Math.max(2, Math.round(PW / 70)); sq.height = Math.max(2, Math.round(PH / 7));
    sqx.filter = 'saturate(2.2) brightness(1.2)';
    sqx.drawImage(pic, x / 70, y / 7, w / 70, h / 7);
    streak.width = PW; streak.height = PH;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(sq, 0, 0, PW, PH);

    // 3a. the tint: the sharp render, saturated and lifted, that colours the glyphs
    tctx.filter = 'saturate(1.7) brightness(1.9) contrast(1.1)';
    tctx.clearRect(0, 0, PW, PH);
    tctx.drawImage(pic, x, y, w, h);
    tctx.filter = 'none';

    // 3b. the grid: cell size from the screen, then each cell's brightness sampled once
    const fs = W < 640 ? 11 : W < 1100 ? 12 : 13;
    actx.font = `500 ${fs * dpr}px "Geist Mono", ui-monospace, Menlo, Consolas, monospace`;
    cw = Math.ceil(actx.measureText('0').width / dpr) + (W < 640 ? 3 : 5);
    ch = Math.round(fs * 1.5);
    cols = Math.ceil(W / cw); rows = Math.ceil(H / ch);
    grid.width = cols; grid.height = rows;
    const [gx, gy, gw, gh] = cover(cols * cw, rows * ch);
    grctx.clearRect(0, 0, cols, rows);
    grctx.drawImage(pic, gx / cw, gy / ch, gw / cw, gh / ch);
    const d = grctx.getImageData(0, 0, cols, rows).data;
    lum = new Float32Array(cols * rows); phase = new Float32Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      const l = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
      lum[i] = Math.min(1, Math.pow(l, 0.6) * 1.15);
      phase[i] = hash(i + 7) * Math.PI * 2;
    }

    // the glyph atlas: one white glyph per ramp step
    atlas.width = Math.ceil(cw * dpr) * RAMP.length; atlas.height = Math.ceil(ch * dpr);
    actx.font = `500 ${fs * dpr}px "Geist Mono", ui-monospace, Menlo, Consolas, monospace`;
    actx.fillStyle = '#fff'; actx.textBaseline = 'middle'; actx.textAlign = 'center';
    for (let i = 0; i < RAMP.length; i++) actx.fillText(RAMP[i], (i + 0.5) * Math.ceil(cw * dpr), atlas.height / 2);

    // the code field: one pre-rendered strip per row, the line repeated past the screen; one row in five in the accent
    const cfs = W < 640 ? 10 : 12;
    codeLh = Math.round(cfs * 1.75);
    const cfont = `400 ${cfs * dpr}px "Geist Mono", ui-monospace, Menlo, Consolas, monospace`;
    actx.font = cfont;
    const cadv = actx.measureText('0').width;
    const nRows = Math.ceil(H / codeLh) + 1, old = codeRows;
    codeRows = [];
    for (let i = 0; i < nRows; i++) {
      const line = CODE[(i * 5 + 2) % CODE.length] + '     ';
      const period = line.length * cadv / dpr;
      const reps = Math.ceil((W + period) / period) + 1;
      const s = old[i]?.s || document.createElement('canvas');
      s.width = Math.ceil(period * reps * dpr); s.height = Math.ceil(codeLh * dpr);
      const sx = s.getContext('2d');
      sx.clearRect(0, 0, s.width, s.height);
      sx.font = cfont; sx.textBaseline = 'middle';
      sx.fillStyle = i % 5 === 3 ? `rgb(${ACC})` : '#b9bec8';
      sx.fillText(line.repeat(reps), 0, s.height / 2);
      // 10 to 34 px a second; one row in four runs the other way
      const speed = (10 + ((i * 29) % 25)) * (i % 4 === 1 ? -1 : 1);
      codeRows.push({ s, period, speed });
    }
    return true;
  }

  function frame(t, enter) {
    const PW = canvas.width, PH = canvas.height, aw = Math.ceil(cw * dpr), ah = Math.ceil(ch * dpr);
    ctx.globalCompositeOperation = 'source-over';
    const keep = 1 - exit;
    if (pointer.on && sp.a < 0.02) { sp.x = pointer.x; sp.y = pointer.y; }
    sp.x += (pointer.x - sp.x) * 0.2; sp.y += (pointer.y - sp.y) * 0.2;
    sp.a += ((pointer.on ? 1 : 0) - sp.a) * 0.12;
    ctx.clearRect(0, 0, PW, PH);
    ctx.globalAlpha = Math.max(0, 1 - exit * 1.4);
    ctx.drawImage(base, 0, 0);
    ctx.globalAlpha = 0.35 * Math.max(0, 1 - exit * 1.4);               // the soft copy stays as a faint glow
    ctx.fillStyle = '#0b0b0c'; ctx.fillRect(0, 0, PW, PH);

    // the dithered leg: a slow diagonal wave of light runs over it; the pointer lifts what is under it
    {
      const d = dimg.data, ts = t / 1000, pxs = sp.x / dpx, pys = sp.y / dpx, prr = (W < 640 ? 70 : 120) / dpx;
      for (let y = 0, i = 0; y < dh; y++) {
        const row = (y & 7) * 8, wy = y * 0.045;
        for (let x = 0; x < dw; x++, i++) {
          const o = i * 4;
          let v = dLum[i];
          if (v < 0.05) { d[o + 3] = 0; continue; }
          v += 0.12 * Math.sin(x * 0.03 + wy - ts * 1.1) + 0.05 * Math.sin(x * 0.11 - y * 0.07 + ts * 2.3);
          if (sp.a > 0.02) { const dd = Math.hypot(x - pxs, y - pys); if (dd < prr) v += 0.35 * (1 - dd / prr) * sp.a; }
          const th = BAYER[row + (x & 7)];
          const col = DCOL[dCls[i]];
          // three levels: nothing, the deep tone, the lit tone
          const c = v > 0.62 + th * 0.36 ? col.lit : v > 0.12 + th * 0.5 ? col.deep : null;
          if (!c) { d[o + 3] = 0; continue; }
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
        }
      }
      dctx.putImageData(dimg, 0, 0);
      ctx.globalAlpha = 0.92 * Math.max(0, 1 - exit * 1.4) * enter;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(dcan, 0, 0, dw * dpx * dpr, dh * dpx * dpr);
      ctx.imageSmoothingEnabled = true;
    }

    // the flowing code field across the whole hero, faint, lifting away with the characters on scroll
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.11 * enter * Math.max(0, 1 - exit * 1.2);
    const ts0 = t / 1000;
    for (let i = 0; i < codeRows.length; i++) {
      const row = codeRows[i];
      let o = (ts0 * row.speed) % row.period; if (o < 0) o += row.period;
      ctx.drawImage(row.s, -o * dpr, (i * codeLh - exit * H * 0.15) * dpr);
    }
    ctx.globalCompositeOperation = 'source-over';
    // the code steps back behind the words (left on a desktop, the top on a phone); the render there is black anyway
    ctx.globalAlpha = 1;
    const calm = W < 640 ? ctx.createLinearGradient(0, 0, 0, PH * 0.5) : ctx.createLinearGradient(0, 0, PW * 0.55, 0);
    calm.addColorStop(0, 'rgba(11,11,12,.72)'); calm.addColorStop(0.75, 'rgba(11,11,12,.5)'); calm.addColorStop(1, 'rgba(11,11,12,0)');
    ctx.fillStyle = calm; ctx.fillRect(0, 0, W < 640 ? PW : PW * 0.55, W < 640 ? PH * 0.5 : PH);

    // under the pointer the code lights up in a soft round glow and its rows ripple sideways
    if (sp.a > 0.02 && keep > 0) {
      const RR = W < 1100 ? 120 : 170, S = Math.ceil(2 * RR * dpr);
      if (spot.width !== S) { spot.width = S; spot.height = S; }
      spctx.globalCompositeOperation = 'source-over';
      spctx.clearRect(0, 0, S, S);
      const top = sp.y - RR, left = sp.x - RR, lift = exit * H * 0.15;
      const r0 = Math.max(0, Math.floor((top + lift) / codeLh)), r1 = Math.min(codeRows.length - 1, Math.ceil((sp.y + RR + lift) / codeLh));
      for (let i = r0; i <= r1; i++) {
        const row = codeRows[i], y = i * codeLh - lift;
        let o = (ts0 * row.speed) % row.period; if (o < 0) o += row.period;
        const near = Math.exp(-(((y + codeLh / 2 - sp.y) / 55) ** 2));
        const wob = 16 * near * Math.sin(ts0 * 7 - i * 0.9);
        spctx.drawImage(row.s, (-o + wob - left) * dpr, (y - top) * dpr);
      }
      const fall = spctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      fall.addColorStop(0, 'rgba(0,0,0,1)'); fall.addColorStop(0.55, 'rgba(0,0,0,.55)'); fall.addColorStop(1, 'rgba(0,0,0,0)');
      spctx.globalCompositeOperation = 'destination-in';
      spctx.fillStyle = fall; spctx.fillRect(0, 0, S, S);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.7 * sp.a * enter * keep;
      ctx.drawImage(spot, left * dpr, top * dpr);
      // and a faint warm light under it
      const halo = ctx.createRadialGradient(sp.x * dpr, sp.y * dpr, 0, sp.x * dpr, sp.y * dpr, RR * 1.3 * dpr);
      halo.addColorStop(0, `rgba(${ACC},.10)`); halo.addColorStop(1, `rgba(${ACC},0)`);
      ctx.globalAlpha = sp.a * keep;
      ctx.fillStyle = halo; ctx.fillRect((sp.x - RR * 1.3) * dpr, (sp.y - RR * 1.3) * dpr, RR * 2.6 * dpr, RR * 2.6 * dpr);
      ctx.globalCompositeOperation = 'source-over';
    }

    // colour streaks, breathing and drifting sideways
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (0.16 + 0.08 * Math.sin(t / 2300)) * enter * keep;
    const dx = Math.sin(t / 5200) * PW * 0.025;
    ctx.drawImage(streak, dx - PW * 0.04, 0, PW * 1.08, PH);

    // glyphs
    gctx.globalCompositeOperation = 'source-over';
    gctx.clearRect(0, 0, PW, PH);
    const thr = 0.34 + (1 - enter) * 0.66;                           // the entrance lights the grid from the brightest cells down
    const px = sp.x / cw, py = sp.y / ch, pr = W < 640 ? 7 : 10, lit = sp.a > 0.02;
    const ts = t / 1000;
    for (let r = 0; r < rows; r++) {
      const fy = r / rows;
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let l = lum[i], b = 0;
        if (lit) { const d = Math.hypot(c - px, (r - py) * 1.4); if (d < pr) b = 0.55 * (1 - d / pr) * sp.a; }
        if (l < 0.06 && b === 0) continue;
        // a moving field of light: two slow waves plus each cell's own flicker
        l += 0.16 * Math.sin(c * 0.21 + ts * 0.9 + Math.sin(fy * 6 + ts * 0.4)) * Math.cos(r * 0.17 - ts * 0.6);
        l += 0.07 * Math.sin(phase[i] + ts * (2 + (i % 5)));
        l += b;
        if (l <= thr) continue;
        const v = Math.min(1, (l - thr) / (1 - thr));
        const g = Math.min(RAMP.length - 1, 1 + ((v * (RAMP.length - 1)) | 0));
        let gy = r * ch, ga = 0.45 + 0.55 * v;
        if (exit > 0) {
          const s = phase[i] / (Math.PI * 2);                    // this cell's own share of the scatter
          gy -= exit * (0.25 + 0.75 * s) * H * 0.45;
          ga *= Math.max(0, 1 - exit * (0.6 + s));
          if (ga <= 0.01) continue;
        }
        gctx.globalAlpha = ga;
        gctx.drawImage(atlas, g * aw, 0, aw, ah, c * cw * dpr, gy * dpr, aw, ah);
      }
    }
    gctx.globalAlpha = 1;
    gctx.globalCompositeOperation = 'source-atop';
    gctx.drawImage(tint, 0, 0);
    // near the pointer the glyphs take a warm white (the render is black there, so they would vanish)
    if (lit) {
      const gr = pr * cw * 1.1 * dpr, gx0 = sp.x * dpr, gy0 = sp.y * dpr;
      const warm = gctx.createRadialGradient(gx0, gy0, 0, gx0, gy0, gr);
      warm.addColorStop(0, `rgba(${ACC.map(v => Math.round(v + (255 - v) * 0.7))},${0.9 * sp.a})`); warm.addColorStop(0.6, `rgba(${ACC},${0.45 * sp.a})`); warm.addColorStop(1, `rgba(${ACC},0)`);
      gctx.fillStyle = warm; gctx.fillRect(gx0 - gr, gy0 - gr, gr * 2, gr * 2);
    }
    // a glow: the glyph layer shrunk to a quarter and laid back over itself, then the crisp glyphs
    glowCtx.clearRect(0, 0, glow.width, glow.height);
    glowCtx.drawImage(glyph, 0, 0, glow.width, glow.height);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(glow, 0, 0, PW, PH);
    ctx.globalAlpha = 1;
    ctx.drawImage(glyph, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  const ENTER = 1400, ease = x => 1 - Math.pow(1 - Math.min(1, x), 3);
  const still = () => frame(paused ? frozen : 2600, 1);
  function tick(now) {
    raf = 0;
    if (!ready || reduced || paused || !visible || document.hidden) return;
    if (now - last >= (coarse ? 42 : 33)) { last = now; const el = now - t0; frame(el, ease(el / ENTER)); }
    raf = requestAnimationFrame(tick);
  }
  function sync() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (ready && !reduced && !paused && visible && !document.hidden) raf = requestAnimationFrame(tick);
  }
  function start() {
    if (ready || !img.naturalWidth) return;
    ready = true;
    layout(true);
    host.classList.add('is-live');
    t0 = performance.now();
    if (reduced) { still(); return; }
    if (btn) btn.hidden = false;
    sync();
  }

  if (!reduced) {
    hero.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = host.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.on = true;
    });
    hero.addEventListener('pointerleave', () => { pointer.on = false; });
  }
  // scrolling away scatters the characters (scrubbed: it runs back on the way up); none under reduced motion
  if (!reduced) {
    let sr = 0;
    const read = () => {
      sr = 0;
      const r = hero.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (r.height * 0.85)));
      if (p === exit) return;
      exit = p;
      if (ready && paused) still();
    };
    window.addEventListener('scroll', () => { if (!sr) sr = requestAnimationFrame(read); }, { passive: true });
    read();
  }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }).observe(host);
  document.addEventListener('visibilitychange', sync);
  let rz = 0;
  new ResizeObserver(() => {
    if (!ready) return;
    clearTimeout(rz);
    rz = setTimeout(() => { if (layout(false) && (reduced || paused)) still(); }, 150);
  }).observe(host);
  // the <picture> may swap its file at the phone breakpoint
  img.addEventListener('load', () => { if (ready && img.currentSrc !== src) { layout(true); if (reduced || paused) still(); } });

  btn?.addEventListener('click', () => {
    paused = !paused;
    if (paused) frozen = performance.now() - t0; else t0 = performance.now() - frozen;
    btn.classList.toggle('is-paused', paused);
    btn.setAttribute('aria-pressed', String(paused));
    document.dispatchEvent(new CustomEvent('i18n:pause'));
    sync();
  });
  img.addEventListener('error', () => { if (btn) btn.hidden = true; }, { once: true });

  const go = () => (document.fonts ? document.fonts.load('500 12px "Geist Mono"').catch(() => {}) : Promise.resolve()).then(start);
  if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
}

const host = document.querySelector('[data-hero-ascii]');
if (host) mountHeroAscii(host);
