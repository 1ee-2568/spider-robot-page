/*
  hero-code.js: the robot's front view drawn in flowing code.

  The cut-out photograph (assets/img/robot-front-cut.webp) is turned into a colour layer: every pixel
  snapped to the robot's own palette (orange print, blue servos, green feet, white ties, wire colours).
  Rows of firmware-like code scroll sideways across the stage, each row at its own speed. The colour
  layer is kept only where a glyph is drawn (destination-in), so the robot exists only as moving text.
  A faint copy of the same rows fills the rest of the stage.

  Cost: one drawImage per row per frame (rows are pre-rendered strips), two composites, ~30 fps cap.
  Pointer: glyphs near the pointer scramble. Reduced motion: one still frame. A pause button freezes it.
*/

const CODE = `#include <Wire.h>
#include <Adafruit_PWMServoDriver.h>
Adafruit_PWMServoDriver pwm = Adafruit_PWMServoDriver(0x40);
const uint8_t LEGS = 4, JOINTS = 3; // coxa, femur, tibia
const uint16_t SERVO_MIN = 102, SERVO_MAX = 512; // 0.5 ms .. 2.5 ms @ 50 Hz
float stance[LEGS][JOINTS] = {{-9, 32, -37}, {9, 32, -37}, {9, 32, -37}, {-9, 32, -37}};
void setup() { Wire.begin(); pwm.begin(); pwm.setPWMFreq(50); stand(); }
uint16_t angleToTicks(float deg) { return map(constrain(deg, 0, 180), 0, 180, SERVO_MIN, SERVO_MAX); }
void writeJoint(uint8_t leg, uint8_t j, float deg) { pwm.setPWM(leg * JOINTS + j, 0, angleToTicks(90 + deg)); }
void stand() { for (uint8_t l = 0; l < LEGS; l++) for (uint8_t j = 0; j < JOINTS; j++) writeJoint(l, j, stance[l][j]); }
void step(uint8_t leg, float lift, float swing) { writeJoint(leg, 1, stance[leg][1] + lift); delay(60); writeJoint(leg, 0, stance[leg][0] + swing); }
void walk(int cycles) { const uint8_t order[4] = {0, 3, 1, 2}; while (cycles--) for (uint8_t i : order) { step(i, 18, 12); stand(); } }
void loop() { walk(4); turn(+15); walk(2); sit(); delay(1200); stand(); }
void turn(float deg) { for (uint8_t l = 0; l < LEGS; l++) { step(l, 18, (l % 2 ? -deg : deg)); } stand(); }
void sit() { for (uint8_t l = 0; l < LEGS; l++) writeJoint(l, 2, stance[l][2] - 40); }
// ESP32-S3 · PCA9685 · 12 x SG90 · 18650 Li-ion
`.split('\n').filter(Boolean);

// the robot's own colours, read off the photographs: everything on the robot snaps to one of these
const PALETTE = [
  [255, 122, 38],  // printed orange
  [255, 160, 80],  // lit orange
  [214, 86, 24],   // shaded orange
  [58, 98, 230],   // servo blue
  [120, 150, 255], // lit servo blue
  [64, 178, 92],   // green feet
  [245, 240, 228], // white ties and horns
  [255, 196, 60],  // yellow wire
  [196, 60, 40],   // red / brown wire
  [150, 150, 158], // metal, screws
];

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function nearest(r, g, b) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < PALETTE.length; i++) {
    const p = PALETTE[i], d = (p[0] - r) ** 2 * 0.8 + (p[1] - g) ** 2 + (p[2] - b) ** 2 * 0.7;
    if (d < bd) { bd = d; best = i; }
  }
  return PALETTE[best];
}

/* The colour layer: the photograph scaled to w x h, saturated, each pixel snapped to the palette and lit
   by its own brightness, alpha from the cut-out. Built once per size. */
function buildColour(img, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const a = p[i + 3];
    if (a < 20) { p[i + 3] = 0; continue; }
    const r = p[i], g = p[i + 1], b = p[i + 2];
    const lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    const q = nearest(r, g, b);
    const k = 0.9 + 0.5 * lum;                         // keep the photo's shading, lifted for thin glyphs
    p[i] = Math.min(255, q[0] * k); p[i + 1] = Math.min(255, q[1] * k); p[i + 2] = Math.min(255, q[2] * k);
    p[i + 3] = Math.min(255, a * 1.1);
  }
  x.putImageData(d, 0, 0);
  return c;
}

export function mountHeroCode(stage) {
  const img = stage.querySelector('img.is-cutout');
  const btn = stage.querySelector('[data-code-pause]');
  const canvas = document.createElement('canvas');
  canvas.className = 'code-robot';
  canvas.setAttribute('aria-hidden', 'true');
  stage.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  // offscreen layers: the text field (stage size) and the robot (robot size only)
  const text = document.createElement('canvas'), tctx = text.getContext('2d');
  const robot = document.createElement('canvas'), rctx = robot.getContext('2d');

  let W = 0, H = 0, dpr = 1, font = 10, lh = 11, adv = 6, rows = [], colour = null, rect = null, wrapKey = '';
  let t0 = 0, paused = false, visible = true, last = 0, frozenT = 0, ready = false, raf = 0;
  const pointer = { x: -1e4, y: -1e4, on: false };
  const coarse = matchMedia('(pointer: coarse)').matches;

  function layout(force) {
    const r = stage.getBoundingClientRect();
    const wrap = stage.closest('.wrap') || stage;
    const wr = wrap.getBoundingClientRect();
    const nW = Math.max(1, Math.round(r.width)), nH = Math.max(1, Math.round(r.height));
    // phones draw at 1.5x at most, and no canvas runs past about 2.4 million pixels
    let nD = Math.min(coarse ? 1.5 : 2, window.devicePixelRatio || 1);
    nD = Math.max(1, Math.min(nD, Math.sqrt(2.4e6 / (nW * nH))));
    const key = `${nW}x${nH}@${nD}|${Math.round(wr.left - r.left)}:${Math.round(wr.width)}`;
    if (!force && colour && key === wrapKey) return false;      // nothing changed: keep every layer
    wrapKey = key; W = nW; H = nH; dpr = nD;

    for (const c of [canvas, text]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';

    // the robot as large as the stage allows, centred on the page's wrap (the stage bleeds past it)
    const ar = img.naturalWidth / img.naturalHeight || 1.95;
    const rw = Math.min(W < 640 ? W * 0.98 : wr.width * 0.96, H * 0.94 * ar);
    const rh = rw / ar;
    const cx = (wr.left + wr.width / 2) - r.left;
    rect = { x: Math.round(cx - rw / 2), y: Math.round((H - rh) / 2), w: Math.round(rw), h: Math.round(rh) };
    robot.width = Math.max(1, Math.round(rect.w * dpr)); robot.height = Math.max(1, Math.round(rect.h * dpr));

    // glyph size from the robot's height: about 52 rows across the robot on a desktop, 34 on a phone
    lh = Math.max(7, Math.min(13, rh / (W < 640 ? 34 : 52)));
    font = lh * 1.02;
    const fontCss = `500 ${font * dpr}px "Geist Mono", ui-monospace, Menlo, Consolas, monospace`;
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.font = fontCss;
    adv = tctx.measureText('0').width / dpr;

    // one strip per row, pre-rendered: the row's code line repeated past the stage width (strips are reused)
    const n = Math.ceil(H / lh) + 1, old = rows;
    rows = [];
    for (let i = 0; i < n; i++) {
      const line = CODE[(i * 7 + 3) % CODE.length] + '   ';
      const period = line.length * adv;
      const reps = Math.ceil((W + period) / period) + 1;
      const s = old[i]?.s || document.createElement('canvas');
      s.width = Math.ceil(period * reps * dpr); s.height = Math.ceil(lh * dpr);
      const sx = s.getContext('2d');
      sx.font = fontCss; sx.fillStyle = '#fff'; sx.textBaseline = 'middle';
      sx.fillText(line.repeat(reps), 0, s.height / 2);
      // each row its own speed: 14 to 46 px a second, one row in five against the flow
      const speed = (14 + ((i * 37) % 33)) * (i % 5 === 2 ? -0.6 : 1);
      rows.push({ s, period, speed });
    }
    colour = buildColour(img, robot.width, robot.height);
    return true;
  }

  function drawText(t) {
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, text.width, text.height);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      let off = (t * row.speed / 1000) % row.period;
      if (off < 0) off += row.period;
      tctx.drawImage(row.s, -off * dpr, i * lh * dpr);
    }
    // the pointer scrambles the glyphs around it
    if (pointer.on && !paused) {
      const R = 70;
      tctx.font = `500 ${font * dpr}px "Geist Mono", ui-monospace, Menlo, monospace`;
      tctx.textBaseline = 'middle';
      tctx.fillStyle = '#fff';
      const r0 = Math.max(0, Math.floor((pointer.y - R) / lh)), r1 = Math.min(rows.length - 1, Math.ceil((pointer.y + R) / lh));
      const glyphs = '01{}[]<>/*=+;:#&%$';
      const c0 = Math.floor((pointer.x - R) / adv), c1 = Math.ceil((pointer.x + R) / adv);
      for (let r = r0; r <= r1; r++) {
        const y = r * lh;
        for (let c = c0; c <= c1; c++) {
          const x = c * adv, d = Math.hypot(x - pointer.x, y + lh / 2 - pointer.y);
          if (d > R || Math.random() > 0.55 * (1 - d / R) + 0.1) continue;
          tctx.clearRect(x * dpr, y * dpr, adv * dpr, lh * dpr);
          tctx.fillText(glyphs[(Math.random() * glyphs.length) | 0], x * dpr, (y + lh / 2) * dpr);
        }
      }
    }
  }

  function frame(t, reveal) {
    drawText(t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const rx = rect.x * dpr, ry = rect.y * dpr;

    // 1. the faint field of code across the stage
    ctx.globalAlpha = 0.07;
    ctx.drawImage(text, 0, 0);
    // 1b. a dim ghost of the robot's colours under the glyphs, so its shape reads at a glance
    ctx.globalAlpha = 0.13 * reveal;
    ctx.drawImage(colour, rx, ry);
    ctx.globalAlpha = 1;

    // 2. the robot (in its own small layer): its colours kept only where glyphs are
    rctx.globalCompositeOperation = 'source-over';
    rctx.clearRect(0, 0, robot.width, robot.height);
    rctx.drawImage(colour, 0, 0);
    // a slow band of light sweeps across the robot (every 6 s)
    const sweep = (((t / 6000) % 1) * (rect.w + 400) - 200) * dpr;
    const g = rctx.createLinearGradient(sweep - 120 * dpr, 0, sweep + 120 * dpr, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,240,220,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    rctx.globalCompositeOperation = 'source-atop';
    rctx.fillStyle = g; rctx.fillRect(0, 0, robot.width, robot.height);
    rctx.globalCompositeOperation = 'destination-in';
    rctx.drawImage(text, -rx, -ry);
    // the entrance: the robot is written from the floor up (reveal 0..1)
    if (reveal < 1) {
      rctx.globalCompositeOperation = 'destination-out';
      rctx.fillStyle = '#000';
      rctx.fillRect(0, 0, robot.width, robot.height * (1 - reveal));
    }
    rctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(robot, rx, ry);
  }

  const ENTER = 1100;
  const ease = x => 1 - Math.pow(1 - x, 3);
  const still = () => frame(paused ? frozenT : 4000, 1);

  // the loop runs only while it is live, unpaused, on screen and the tab is shown
  function tick(now) {
    raf = 0;
    if (!ready || reduced || paused || !visible || document.hidden) return;
    if (now - last >= 33) {                                     // ~30 fps is plenty for drifting text
      last = now;
      const el = now - t0;
      frame(el, Math.min(1, ease(el / ENTER)));
    }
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
    stage.classList.add('is-live');
    t0 = performance.now();
    if (reduced) { still(); return; }
    if (btn) btn.hidden = false;
    sync();
  }

  // pointer (mouse and pen only; touch scrolls the page)
  if (!reduced) {
    stage.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = stage.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.on = true;
    });
    stage.addEventListener('pointerleave', () => { pointer.on = false; });
  }

  // off screen or in a hidden tab the loop stops; the clock keeps running, so nothing restarts on return
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }).observe(stage);
  document.addEventListener('visibilitychange', sync);

  let rz = 0;
  new ResizeObserver(() => {
    if (!ready) return;
    clearTimeout(rz);
    rz = setTimeout(() => { if (layout(false) && (reduced || paused)) still(); }, 120);
  }).observe(stage);

  // the pause button freezes the code where it is
  btn?.addEventListener('click', () => {
    paused = !paused;
    if (paused) frozenT = performance.now() - t0;
    else t0 = performance.now() - frozenT;
    btn.classList.toggle('is-paused', paused);
    btn.setAttribute('aria-pressed', String(paused));
    document.dispatchEvent(new CustomEvent('i18n:pause'));
    sync();
  });

  img.addEventListener('error', () => { if (btn) btn.hidden = true; }, { once: true });
  const go = () => (document.fonts ? document.fonts.load('500 10px "Geist Mono"').catch(() => {}) : Promise.resolve()).then(start);
  if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
}

const stage = document.querySelector('[data-code-robot]');
if (stage) mountHeroCode(stage);
