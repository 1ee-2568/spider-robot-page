/*
  dither-pic.js: a render drawn the way the robot page's first screen draws its leg, but without any
  characters or code: a soft dim copy, the render ordered-dithered (8x8 Bayer) in the robot's own colours,
  a slow diagonal wave of light over it, colour streaks drifting sideways, a glow; the pointer lifts what
  is under it. One canvas over the <img> of each [data-dither]; ~30 fps while on screen, one still frame
  under reduced motion. The <img> stays as the picture without script.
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

function blurred(src, PW, PH, n, [x, y, w, h]) {
  let c = document.createElement('canvas');
  c.width = Math.max(1, PW >> 1); c.height = Math.max(1, PH >> 1);
  let g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, x / 2, y / 2, w / 2, h / 2);
  for (let i = 1; i < n; i++) { const d = document.createElement('canvas'); d.width = Math.max(1, c.width >> 1); d.height = Math.max(1, c.height >> 1); const dg = d.getContext('2d'); dg.imageSmoothingQuality = 'high'; dg.drawImage(c, 0, 0, d.width, d.height); c = d; }
  const o = document.createElement('canvas'); o.width = PW; o.height = PH;
  const og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(c, 0, 0, PW, PH);
  return o;
}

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
  const dcan = document.createElement('canvas'), dctx = dcan.getContext('2d');
  const glow = document.createElement('canvas'), gctx = glow.getContext('2d');
  let pic = null, picSrc = '', W = 0, H = 0, dpr = 1, dpx = 3, dw = 1, dh = 1, dLum, dCls, dimg, base, streak, key = '';
  let ready = false, visible = false, raf = 0, last = 0, t0 = 0;
  const pointer = { x: -1e4, y: -1e4, on: false }, sp = { x: -1e4, y: -1e4, a: 0 };

  function layout() {
    const r = host.getBoundingClientRect();
    const nW = Math.max(1, Math.round(r.width)), nH = Math.max(1, Math.round(r.height)), nD = Math.min(coarse ? 1.5 : 2, devicePixelRatio || 1);
    const k = `${nW}x${nH}@${nD}|${img.currentSrc}`;
    if (k === key) return false;
    key = k; W = nW; H = nH; dpr = nD;
    const PW = Math.round(W * dpr), PH = Math.round(H * dpr);
    canvas.width = PW; canvas.height = PH;
    // the soft, dim copy under everything
    if (!pic || picSrc !== img.currentSrc) { pic = recolor(img); picSrc = img.currentSrc; }
    base = blurred(pic, PW, PH, 5, cover(PW, PH));
    const bg = base.getContext('2d'); bg.globalCompositeOperation = 'source-atop'; bg.fillStyle = 'rgba(8,8,10,.5)'; bg.fillRect(0, 0, PW, PH);
    // colour streaks: squeezed hard sideways, stretched back
    const sq = document.createElement('canvas'), sqx = sq.getContext('2d');
    sq.width = Math.max(2, Math.round(PW / 60)); sq.height = Math.max(2, Math.round(PH / 7));
    sqx.filter = 'saturate(2.2) brightness(1.2)'; { const [x, y, w, h] = cover(sq.width, sq.height); sqx.drawImage(pic, x, y, w, h); }
    streak = document.createElement('canvas'); streak.width = PW; streak.height = PH;
    const sg = streak.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(sq, 0, 0, PW, PH);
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
    glow.width = Math.max(1, Math.round(PW / 5)); glow.height = Math.max(1, Math.round(PH / 5)); gctx.imageSmoothingQuality = 'high';
    return true;
  }

  function frame(t) {
    const PW = canvas.width, PH = canvas.height, ts = t / 1000;
    sp.x += (pointer.x - sp.x) * 0.2; sp.y += (pointer.y - sp.y) * 0.2; sp.a += ((pointer.on ? 1 : 0) - sp.a) * 0.12;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, PW, PH);
    ctx.globalAlpha = .55; ctx.drawImage(base, 0, 0);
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
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .3; ctx.drawImage(glow, 0, 0, PW, PH);
    // colour streaks, breathing and drifting sideways
    ctx.globalAlpha = 0.09 + 0.05 * Math.sin(t / 2300);
    ctx.drawImage(streak, Math.sin(t / 5200) * PW * 0.025 - PW * 0.04, 0, PW * 1.08, PH);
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
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }).observe(host);
  document.addEventListener('visibilitychange', sync);
  let rz = 0;
  new ResizeObserver(() => { if (!ready) return; clearTimeout(rz); rz = setTimeout(() => { if (layout() && reduced) frame(2600); }, 150); }).observe(host);
  img.addEventListener('load', () => { if (ready) { key = ''; layout(); if (reduced) frame(2600); } else start(); });
  if (img.complete && img.naturalWidth) start();
}

document.querySelectorAll('[data-dither]').forEach(mount);
