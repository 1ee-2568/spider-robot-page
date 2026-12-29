/*
  sim.js: the #sim section, drawn from the owner's simulation (sim-data.js, made by tools/sim/build_sim.py):
  - the centre of mass marked on the render, and what the 393 g is made of;
  - the stable gait from above, step by step as gait_plan.py planned it: the body shifts, then a foot lifts,
    swings and lands; the support triangle and the CoM's distance to its nearest edge are worked out live;
  - the tilt of the four walks over 8 s, a playhead running at real speed;
  - the averages of the 20 random runs.
  One animation loop for all of it, running only while a drawing is on screen; reduced motion gets a still.
*/
import D from './sim-data.js?v=20261229a';

const SVG = 'http://www.w3.org/2000/svg';
const zh = () => document.documentElement.dataset.lang !== 'en';
const T = (z, e) => (zh() ? z : e);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEYS = ['none', 'pid', 'rl', 'new'];
const NAME = { none: ['原步態', 'Original'], pid: ['原步態 + PID', 'Original + PID'], rl: ['原步態 + RL', 'Original + RL'], new: ['新步態', 'New gait'] };
const SHORT = { none: ['原步態', 'Original'], pid: ['+ PID', '+ PID'], rl: ['+ RL', '+ RL'], new: ['新步態', 'New'] };
const name = (k, s) => T(...(s ? SHORT : NAME)[k]);
const LEG = 'ABCD';

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};
const ease = u => (u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
const f1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('-', '−');

// ---------------------------------------------------------------- one loop, each drawing ticks while seen
const jobs = [];
let raf = 0, last = 0;
function frame(now) {
  raf = 0;
  const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
  last = now;
  let any = false;
  for (const j of jobs) if (j.on) { j.tick(dt); any = true; }
  if (any) raf = requestAnimationFrame(frame); else last = 0;
}
function job(host, tick) {
  const j = { on: false, tick };
  jobs.push(j);
  if (still) return j;
  new IntersectionObserver(es => {
    j.on = es[0].isIntersecting;
    if (j.on && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }).observe(host);
  return j;
}

// ---------------------------------------------------------------- the centre of mass on the render
function iso() {
  const f = document.querySelector('[data-sim-iso]');
  if (!f) return;
  f.style.setProperty('--cx', D.iso.com[0] * 100 + '%');
  f.style.setProperty('--cy', D.iso.com[1] * 100 + '%');
  f.style.setProperty('--gy', D.iso.ground[1] * 100 + '%');
}

// ---------------------------------------------------------------- what the 393 g is made of
const GROUP_EN = { '電池與電池盒': 'Cells and holder', '12 顆舵機（含舵盤螺絲）': '12 servos (horns, screws)', '3D 列印件': '3D-printed parts',
  '洞洞板': 'Perfboard', '線材、束帶、螺絲、腳套': 'Wires, ties, screws, foot caps' };
function mass() {
  const host = document.querySelector('[data-sim-mass]');
  if (!host) return;
  const top = D.groups[0][1];
  host.innerHTML = D.groups.map(([n, g]) => `<li><span class="sim-bar__name">${zh() ? n : GROUP_EN[n] || n}</span>` +
    `<span class="sim-bar__track"><i style="--w:${(g / top * 100).toFixed(1)}%"></i></span><span class="sim-bar__v">${Math.round(g)} g</span></li>`).join('');
  if (still) return host.classList.add('is-in');
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { host.classList.add('is-in'); o.disconnect(); } }, { threshold: .3 }).observe(host);
}

// ---------------------------------------------------------------- the stable gait, from above
const G = D.gait, MS = G.ms;
const T_SHIFT = MS.shift / 1000, T_UP = MS.up / 1000, T_OVER = MS.over / 1000, T_DOWN = MS.down / 1000, T_SET = MS.settle / 1000;
const T_STEP = T_SHIFT + T_UP + T_OVER + T_DOWN + T_SET, CYCLE = 4 * T_STEP;
const BODY_MEAN = G.steps.reduce((a, s) => a + s.body[0], 0) / 4;
const COM = D.com;
const FRONT = [1, 1, -1, -1], SIDE = [1, -1, 1, -1];

// where everything is at time tau of the cycle (world mm: x forward, y left)
function pose(tau) {
  const i = Math.min(3, Math.floor(tau / T_STEP)), u = tau - i * T_STEP, s = G.steps[i];
  const prev = i ? G.steps[i - 1].body : [G.steps[3].body[0] - G.step, G.steps[3].body[1]];
  const body = u < T_SHIFT ? lerp(prev, s.body, ease(u / T_SHIFT)) : s.body;
  const feet = s.before.map(p => p.slice());
  let h = 0, phase = 'shift', k = 0;
  const w = u - T_SHIFT;
  if (w >= 0) {
    const a = s.before[s.leg], b = s.land;
    if (w < T_UP) { h = ease(w / T_UP); phase = 'swing'; k = w / (T_UP + T_OVER + T_DOWN); }
    else if (w < T_UP + T_OVER) { feet[s.leg] = lerp(a, b, ease((w - T_UP) / T_OVER)); h = 1; phase = 'swing'; k = w / (T_UP + T_OVER + T_DOWN); }
    else if (w < T_UP + T_OVER + T_DOWN) { feet[s.leg] = b; h = 1 - ease((w - T_UP - T_OVER) / T_DOWN); phase = 'swing'; k = w / (T_UP + T_OVER + T_DOWN); }
    else { feet[s.leg] = b; phase = 'settle'; }
  }
  const cam = BODY_MEAN + G.step * (tau / CYCLE - .5);
  return { i, u, s, body, feet, h, phase, cam, com: [body[0] + COM[0], body[1] + COM[1]] };
}

// signed distance from p to the triangle's nearest edge (inside > 0), and the point on that edge
function margin(p, tri) {
  let best = Infinity, at = null;
  for (let e = 0; e < 3; e++) {
    const a = tri[e], b = tri[(e + 1) % 3], c = tri[(e + 2) % 3];
    const ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
    let nx = -ey / len, ny = ex / len;
    if (nx * (c[0] - a[0]) + ny * (c[1] - a[1]) < 0) { nx = -nx; ny = -ny; }
    const d = nx * (p[0] - a[0]) + ny * (p[1] - a[1]);
    if (d < best) { best = d; at = [p[0] - nx * d, p[1] - ny * d]; }
  }
  return [best, at];
}

function gait() {
  const host = document.querySelector('[data-sim-gait]');
  if (!host) return;
  const svg = el('svg', { viewBox: '-122 -128 244 236', class: 'sg', 'aria-hidden': 'true' });
  host.querySelector('.sg-stage').replaceChildren(svg);
  const S = p => [-p[1], -p[0]];                         // world -> screen: forward up, left left
  const grid = el('g', { class: 'sg-grid' }, svg);
  for (let x = -200; x <= 200; x += 20) for (let y = -140; y <= 140; y += 20) el('circle', { cx: y, cy: x, r: .9 }, grid);
  const body = el('rect', { width: 82, height: 106, rx: 10, class: 'sg-body' }, svg);
  const head = el('path', { class: 'sg-head' }, svg);
  const tri = el('path', { class: 'sg-tri' }, svg);
  const legs = [0, 1, 2, 3].map(() => el('path', { class: 'sg-leg' }, svg));
  const hips = [0, 1, 2, 3].map(() => el('circle', { r: 3.4, class: 'sg-hip' }, svg));
  const gap = el('path', { class: 'sg-gap' }, svg);
  const gapT = el('text', { class: 'sg-gapt' }, svg);
  const shadows = [0, 1, 2, 3].map(() => el('circle', { r: 9, class: 'sg-shadow' }, svg));
  const feet = [0, 1, 2, 3].map(l => {
    const g = el('g', { class: 'sg-foot' }, svg);
    el('circle', { r: 9 }, g);
    el('text', { y: .5 }, g).textContent = LEG[l];
    return g;
  });
  const com = el('g', { class: 'sg-com' }, svg);
  el('circle', { r: 6.5, class: 'sg-com__ring' }, com);
  el('path', { d: 'M0 0V-5.2A5.2 5.2 0 0 1 5.2 0ZM0 0V5.2A5.2 5.2 0 0 1 -5.2 0Z', class: 'sg-com__q' }, com);
  const headT = el('text', { class: 'sg-headt', 'text-anchor': 'middle' }, svg);

  const phaseEl = host.querySelector('[data-sg-phase]'), mEl = host.querySelector('[data-sg-margin]'), lab = host.querySelector('[data-sg-label]');
  const cursor = host.querySelector('.sg-time__cursor'), segs = host.querySelectorAll('.sg-time__seg'), order = host.querySelectorAll('.sg-order b');
  const T_SW = T_UP + T_OVER + T_DOWN;
  host.style.setProperty('--a', T_SHIFT / T_STEP); host.style.setProperty('--b', T_SW / T_STEP); host.style.setProperty('--c', T_SET / T_STEP);
  let tau = 1.0, lastKey = '';

  function draw() {
    const P = pose(tau), off = p => { const q = S([p[0] - P.cam, p[1]]); return q; };
    grid.setAttribute('transform', `translate(0 ${(P.cam % 20).toFixed(2)})`);
    const b = off(P.body);
    body.setAttribute('x', b[0] - 41); body.setAttribute('y', b[1] - 53);
    head.setAttribute('d', `M${b[0] - 9} ${b[1] - 57}L${b[0]} ${b[1] - 66}L${b[0] + 9} ${b[1] - 57}`);
    headT.setAttribute('x', b[0]); headT.setAttribute('y', b[1] - 72); headT.textContent = T('機頭', 'Head');
    const l = P.s.leg;
    P.feet.forEach((f, j) => {
      const hp = off([P.body[0] + FRONT[j] * G.hip, P.body[1] + SIDE[j] * G.hip]), fp = off(f), up = j === l && P.h > 0;
      legs[j].setAttribute('d', `M${hp[0]} ${hp[1]}L${fp[0]} ${fp[1]}`);
      legs[j].classList.toggle('is-up', j === l && P.phase === 'swing');
      hips[j].setAttribute('cx', hp[0]); hips[j].setAttribute('cy', hp[1]);
      feet[j].setAttribute('transform', `translate(${fp[0].toFixed(2)} ${fp[1].toFixed(2)}) scale(${(1 + .32 * (up ? P.h : 0)).toFixed(3)})`);
      feet[j].classList.toggle('is-up', up);
      shadows[j].setAttribute('cx', fp[0]); shadows[j].setAttribute('cy', fp[1]);
      shadows[j].style.opacity = up ? Math.min(1, P.h * 2) : 0;
    });
    // the triangle the body is about to stand on (dashed while it shifts into it)
    const stance = P.feet.filter((_, j) => j !== l);
    const [m, at] = margin(P.com, stance);
    tri.setAttribute('d', 'M' + stance.map(p => off(p).map(v => v.toFixed(2)).join(' ')).join('L') + 'Z');
    tri.classList.toggle('is-ready', P.phase !== 'shift');
    tri.classList.toggle('is-out', m < 0);
    const c = off(P.com), a = off(at);
    com.setAttribute('transform', `translate(${c[0].toFixed(2)} ${c[1].toFixed(2)})`);
    gap.setAttribute('d', `M${c[0]} ${c[1]}L${a[0]} ${a[1]}`);
    const mx = (c[0] + a[0]) / 2, my = (c[1] + a[1]) / 2, dx = a[0] - c[0], dy = a[1] - c[1], dl = Math.hypot(dx, dy) || 1;
    gapT.setAttribute('x', (mx - dy / dl * 13).toFixed(1)); gapT.setAttribute('y', (my + dx / dl * 13).toFixed(1));
    gapT.textContent = `${f1(m)} mm`;
    gap.classList.toggle('is-out', m < 0); gapT.classList.toggle('is-out', m < 0);
    // the words under it
    const key = P.phase + P.i + (zh() ? 'z' : 'e');
    if (key !== lastKey) {
      lastKey = key;
      phaseEl.textContent = P.phase === 'shift' ? T(`移重心，準備抬 ${LEG[l]}`, `Shifting the body before lifting ${LEG[l]}`)
        : P.phase === 'swing' ? T(`抬 ${LEG[l]}：抬起、往前、放下`, `${LEG[l]}: lift, swing, set down`)
          : T('踩地後等穩定，由 MPU6050 確認', `Settling; the MPU6050 checks it is still`);
      segs.forEach((s, n) => s.classList.toggle('is-on', n === ['shift', 'swing', 'settle'].indexOf(P.phase)));
      order.forEach((o, n) => o.classList.toggle('is-on', n === P.i));
    }
    lab.textContent = P.phase === 'shift' ? T('重心離下一個支撐三角形', 'CoM to the next triangle') : T('重心離三角形邊緣', 'CoM to the triangle edge');
    mEl.textContent = `${f1(m)} mm`;
    mEl.classList.toggle('is-out', m < 0);
    cursor.style.transform = `translateX(${(P.u / T_STEP * 100).toFixed(2)}%)`;
  }
  draw();
  job(host, dt => { tau = (tau + dt) % CYCLE; draw(); });
  document.addEventListener('i18n:changed', () => { lastKey = ''; draw(); });
}

// ---------------------------------------------------------------- how far each step leaves the CoM inside
function margins() {
  const host = document.querySelector('[data-sim-margins]');
  if (!host) return;
  // the old gait's margins when each foot has just lifted (重心分析.pdf, p. 5); the new one from gait_plan.py
  const old = { A: 13, D: -1, B: 13, C: -2 }, nu = Object.fromEntries(G.steps.map(s => [LEG[s.leg], s.margin]));
  const W = 20, bar = v => `<span class="sm-bar ${v < 0 ? 'is-out' : ''}" style="--v:${Math.abs(v) / W * 50}%;--d:${v < 0 ? -1 : 1}"></span>`;
  host.innerHTML = `<div class="sm-head"><span></span><span>${T('原步態', 'Original')}</span><span>${T('新步態', 'New gait')}</span></div>` +
    ['A', 'D', 'B', 'C'].map(k => `<div class="sm-row"><span class="sm-k">${T('抬', 'Lift')} ${k}</span>` +
      `<span class="sm-cell">${bar(old[k])}<b class="${old[k] < 0 ? 'is-out' : ''}">${old[k] < 0 ? T('外', 'out ') : T('內', 'in ')} ${Math.abs(old[k])} mm</b></span>` +
      `<span class="sm-cell">${bar(nu[k])}<b>${T('內', 'in ')} ${Math.round(nu[k])} mm</b></span></div>`).join('');
}

// ---------------------------------------------------------------- the tilt over 8 s
const COL = { none: '#8d959c', pid: '#4b95f2', rl: '#f39026', new: '#34c785' };
function chart() {
  const host = document.querySelector('[data-sim-chart]');
  if (!host) return;
  const stage = host.querySelector('.sc-stage'), key = host.querySelector('.sc-key');
  const n = D.walks.rl.pitch.length, secs = n * .02;
  let axis = 'pitch', t = 0, parts, narrow = null;

  function build() {
    narrow = host.clientWidth < 560;                     // a phone gets a taller plot, so the words stay readable
    const [W, H, L, R, TOP, BOT] = narrow ? [400, 300, 38, 394, 12, 274] : [720, 250, 46, 712, 12, 226];
    const vals = KEYS.flatMap(k => D.walks[k][axis].map(Math.abs));
    const top = Math.ceil(Math.max(5, ...vals) / 5) * 5;
    const x = i => L + i / (n - 1) * (R - L), y = v => (TOP + BOT) / 2 - v / top * (BOT - TOP) / 2;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sc', role: 'img',
      'aria-label': T(`四種走法的${axis === 'pitch' ? '前後' : '左右'}傾斜曲線，8 秒`, `${axis === 'pitch' ? 'Pitch' : 'Roll'} of the four walks over 8 s`) });
    const ax = el('g', { class: 'sc-axis' }, svg);
    for (let v = -top; v <= top; v += 5) {
      el('line', { x1: L, x2: R, y1: y(v), y2: y(v), class: v ? '' : 'is-zero' }, ax);
      el('text', { x: L - 8, y: y(v), 'text-anchor': 'end' }, ax).textContent = `${v}°`.replace('-', '−');
    }
    for (let s = 1; s < secs; s++) el('text', { x: x(s * 50), y: H - 6, 'text-anchor': 'middle' }, ax).textContent = T(`${s} 秒`, `${s} s`);
    const clip = el('clipPath', { id: 'sc-clip' }, el('defs', {}, svg));
    const cr = el('rect', { x: L, y: 0, width: 0, height: H }, clip);
    const dim = el('g', { class: 'sc-dim' }, svg), lit = el('g', { 'clip-path': 'url(#sc-clip)' }, svg);
    for (const k of KEYS) {
      const pts = D.walks[k][axis].map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      el('polyline', { points: pts, stroke: COL[k], class: `sc-line ${k === 'new' ? 'is-main' : ''}` }, dim);
      el('polyline', { points: pts, stroke: COL[k], class: `sc-line ${k === 'new' ? 'is-main' : ''}` }, lit);
    }
    const head = el('line', { y1: TOP - 6, y2: BOT + 4, class: 'sc-head' }, svg);
    const dots = KEYS.map(k => el('circle', { r: k === 'new' ? 4.5 : 3.6, fill: COL[k], class: 'sc-dot' }, svg));
    stage.replaceChildren(svg);
    key.innerHTML = KEYS.map(k => `<li><i style="background:${COL[k]}"></i><span>${name(k)}</span><b data-k="${k}"></b></li>`).join('');
    parts = { L, x, y, cr, head, dots, out: KEYS.map(k => key.querySelector(`[data-k="${k}"]`)) };
  }
  function draw() {
    const i = Math.min(n - 1, Math.floor(t / .02)), { L, x, y, cr, head, dots, out } = parts, hx = x(i);
    cr.setAttribute('width', Math.max(0, hx - L));
    head.setAttribute('x1', hx); head.setAttribute('x2', hx);
    KEYS.forEach((k, j) => {
      const v = D.walks[k][axis][i];
      dots[j].setAttribute('cx', hx); dots[j].setAttribute('cy', y(v));
      out[j].textContent = `${f1(v)}°`;
    });
  }
  host.querySelectorAll('[data-axis]').forEach(b => b.addEventListener('click', () => {
    axis = b.dataset.axis;
    host.querySelectorAll('[data-axis]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
    build(); draw();
  }));
  build();
  new ResizeObserver(() => { if ((host.clientWidth < 560) !== narrow) { build(); draw(); } }).observe(host);
  t = still ? secs * .66 : 0;
  draw();
  job(host, dt => { t = (t + dt) % secs; draw(); });
  document.addEventListener('i18n:changed', () => { build(); draw(); });
}

// ---------------------------------------------------------------- the 20 random runs
function table() {
  const host = document.querySelector('[data-sim-table]');
  if (!host) return;
  const ROWS = [['tilt', '平均傾斜', 'Mean tilt', '°'], ['roll', '最大左右傾斜', 'Max roll', '°'], ['pitch', '最大前後傾斜', 'Max pitch', '°'],
    ['yaw', '走偏', 'Drift off course', '°'], ['load', '舵機出力', 'Servo effort', '%', 0], ['speed', '速度', 'Speed', ' cm/s', 1, true]];
  const body = ROWS.map(([k, z, e, unit, dp = 1, high]) => {
    const v = KEYS.map(w => +D.walks[w].random[k].toFixed(dp));
    const best = (high ? Math.max : Math.min)(...v);
    return `<tr><th scope="row">${T(z, e)}</th>${v.map(x => `<td class="${x === best ? 'is-best' : ''}">${x.toFixed(dp)}<small>${unit}</small></td>`).join('')}</tr>`;
  }).join('');
  host.innerHTML = `<table class="st"><thead><tr><th></th>${KEYS.map(k => `<th scope="col"><i style="background:${COL[k]}"></i>${name(k, true)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
}

function words() { mass(); margins(); table(); }
iso(); gait(); chart(); words();
document.addEventListener('i18n:changed', words);
