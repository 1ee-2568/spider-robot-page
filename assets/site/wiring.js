/*
  wiring.js: the robot's wiring, drawn in code from the owner's schematic (spider_mpu6050/接線圖): two 18650 cells through a Mini560 (5 V),
  the ESP32 DevKit V1, the PCA9685 and the MPU6050 on one I²C bus, twelve SG90s on four legs.
  Two layouts of the same circuit: wide (as the schematic) and a narrow one for phones. Every wire has a
  ground-coloured halo under it, so a wire laid later reads as passing over the one before; dots mark joints.
  The wires rest dim and lights run on them in the order the robot works: the ESP32 reads the MPU6050, works
  out the gait, sets the PCA9685 over I²C, and the legs move one at a time; the supply runs all the while.
  One requestAnimationFrame loop drives it, only while the drawing is on screen; under reduced motion it
  stands still with every wire lit.
*/
const host = document.querySelector('[data-wiring]');
const SVG = 'http://www.w3.org/2000/svg';
const zh = () => document.documentElement.dataset.lang !== 'en';
const T = (z, e) => (zh() ? z : e);

function wide() {
  const legs = [['A', '左前', 'front left', 80, [12, 13, 14]], ['B', '右前', 'front right', 260, [8, 9, 10]],
    ['C', '左後', 'rear left', 440, [4, 5, 6]], ['D', '右後', 'rear right', 620, [0, 1, 2]]];
  return {
    vb: [-14, 50, 1534, 746], fs: { title: 27, sub: 15.5, pin: 17, ch: 16, leg: 20 },
    boxes: [
      { id: 'bat', x: 55, y: 60, w: 255, h: 66, cls: 'bat', title: '18650 × 2', tag: T('串聯', 'series') },
      { id: 'psu', x: 55, y: 164, w: 255, h: 134, cls: 'psu', title: 'Mini560', sub: T('降壓 7.4V → 5V', 'buck, 7.4 V → 5 V') },
      { id: 'esp', x: 55, y: 330, w: 255, h: 340, title: 'ESP32', sub: 'DevKit V1' },
      { id: 'pca', x: 700, y: 60, w: 320, h: 405, title: 'PCA9685', tag: 'I²C 0x40' },
      { id: 'mpu', x: 700, y: 515, w: 320, h: 270, title: 'MPU6050', tag: 'I²C 0x68', sub: T('GY-521，內建 3.3V 穩壓', 'GY-521, 3.3 V regulator on board') },
      ...legs.map(([k, z, e, y], i) => ({ id: 'leg' + i, x: 1160, y, w: 350, h: 150, cls: 'leg', title: `${k} ${T(z, e)}`, tag: 'SG90 × 3' })),
    ],
    block: { x: 700, y: 122, w: 82, h: 96 },
    horizon: [858, 672, 46], gait: [76, 452, 84, 52], outs: [812, 290, 25],
    labels: [
      [142, 145, '7.4V', 'l', 'bat'], [247, 145, 'GND', 'l', 'muted'], [296, 202, '+5V', 'r', 'v5'], [70, 270, 'GND', 'l'],
      [300, 380, 'VIN', 'r'], [300, 430, '3V3', 'r'], [300, 490, 'GPIO21 (SDA)', 'r'], [300, 550, 'GPIO22 (SCL)', 'r'], [70, 620, 'GND', 'l'],
      [714, 145, 'V+', 'l', 'on'], [714, 195, 'GND', 'l', 'on'], [800, 158, T('舵機電源', 'Servo power'), 'l', 'muted s'], [800, 184, T('螺絲端子', 'screw terminal'), 'l', 'muted s'],
      [714, 250, 'VCC', 'l'], [775, 250, T('邏輯電源', 'logic'), 'l', 'muted s'], [714, 320, 'SDA', 'l'], [714, 380, 'SCL', 'l'],
      [1006, 155, 'CH12–14', 'r', 'pwm'], [1006, 235, 'CH8–10', 'r', 'pwm'], [1006, 325, 'CH4–6', 'r', 'pwm'], [1006, 415, 'CH0–2', 'r', 'pwm'],
      [714, 610, 'VCC', 'l'], [714, 670, 'SDA', 'l'], [714, 730, 'SCL', 'l'],
      [1006, 600, 'GND', 'r'], [1006, 640, 'AD0', 'r'], [1006, 680, 'XDA', 'r'], [1006, 720, 'XCL', 'r'], [1006, 760, 'INT', 'r'],
      [1054, 680, 'NC', 'l', 'muted s'], [1054, 720, 'NC', 'l', 'muted s'], [1054, 760, 'NC', 'l', 'muted s'],
      [55, 725, T('I²C 並聯', 'I²C shared'), 'l', 'b'], [55, 757, T('兩個模組共用 GPIO21（SDA）與 GPIO22（SCL）。', 'Both modules share GPIO21 (SDA) and GPIO22 (SCL).'), 'l', 'muted s'],
    ],
    legs: legs.map(([, , , y, ch], i) => ({ y, ch, x: 1160, w: 350, i })),
    wires: [
      ['bat', [[130, 126], [130, 164]]], ['gnd', [[235, 126], [235, 164]]],
      ['v5', [[310, 202], [365, 202], [365, 145], [700, 145]]], ['v5', [[365, 202], [365, 380], [310, 380]]], ['v5', [[365, 380], [365, 610], [700, 610]]],
      ['v3', [[310, 430], [430, 430], [430, 250], [700, 250]]],
      ['gnd', [[55, 270], [12, 270], [12, 286]]], ['gnd', [[55, 620], [12, 620], [12, 636]]], ['gnd', [[700, 195], [650, 195], [650, 211]]],
      ['gnd', [[1020, 600], [1105, 600], [1105, 656]]], ['gnd', [[1020, 640], [1105, 640]]],
      ['nc', [[1020, 680], [1046, 680]]], ['nc', [[1020, 720], [1046, 720]]], ['nc', [[1020, 760], [1046, 760]]],
      ['sda', [[310, 490], [510, 490], [510, 320], [700, 320]]], ['sda', [[510, 490], [510, 670], [700, 670]]],
      ['scl', [[310, 550], [590, 550], [590, 380], [700, 380]]], ['scl', [[590, 550], [590, 730], [700, 730]]],
      ['pwm', [[1020, 155], [1160, 155]], 0], ['pwm', [[1020, 235], [1120, 235], [1120, 335], [1160, 335]], 1],
      ['pwm', [[1020, 325], [1080, 325], [1080, 515], [1160, 515]], 2], ['pwm', [[1020, 415], [1045, 415], [1045, 585], [1130, 585], [1130, 695], [1160, 695]], 3],
    ],
    dots: [[365, 202, 'v5'], [365, 380, 'v5'], [510, 490, 'sda'], [590, 550, 'scl'], [1105, 640, 'gnd']],
    grounds: [[12, 286], [12, 636], [650, 211], [1105, 656]],
    routes: {
      power: [['bat', [[130, 126], [130, 164]]], ['v5', [[310, 202], [365, 202], [365, 145], [700, 145]]], ['v5', [[310, 202], [365, 202], [365, 380], [310, 380]]],
        ['v5', [[310, 202], [365, 202], [365, 610], [700, 610]]], ['v3', [[310, 430], [430, 430], [430, 250], [700, 250]]]],
      sdaPca: ['sda', [[310, 490], [510, 490], [510, 320], [700, 320]]], sdaMpu: ['sda', [[310, 490], [510, 490], [510, 670], [700, 670]]],
      sclPca: ['scl', [[310, 550], [590, 550], [590, 380], [700, 380]]], sclMpu: ['scl', [[310, 550], [590, 550], [590, 730], [700, 730]]],
    },
  };
}

function narrow() {
  const cards = [['A', '左前', 'Front L', 6, [12, 13, 14]], ['B', '右前', 'Front R', 92, [8, 9, 10]],
    ['C', '左後', 'Rear L', 178, [4, 5, 6]], ['D', '右後', 'Rear R', 264, [0, 1, 2]]];
  return {
    vb: [0, -12, 352, 880], fs: { title: 14, sub: 9.5, pin: 10, ch: 10.5, leg: 11.5 },
    boxes: [
      { id: 'bat', x: 6, y: -6, w: 340, h: 40, cls: 'bat', title: '18650 × 2', tag: T('串聯', 'series') },
      { id: 'psu', x: 6, y: 58, w: 144, h: 70, cls: 'psu', title: 'Mini560', sub: '7.4V → 5V' },
      { id: 'esp', x: 6, y: 180, w: 144, h: 230, title: 'ESP32', sub: 'DevKit V1' },
      { id: 'pca', x: 206, y: 58, w: 140, h: 272, title: 'PCA9685', sub: 'I²C 0x40' },
      { id: 'mpu', x: 6, y: 470, w: 144, h: 170, title: 'MPU6050', sub: 'GY-521 · I²C 0x68' },
      ...cards.map(([k, z, e, x], i) => ({ id: 'leg' + i, x, y: 722, w: 80, h: 140, cls: 'leg', title: `${k} ${T(z, e)}` })),
    ],
    block: { x: 206, y: 106, w: 40, h: 52 },
    horizon: [40, 594, 20], gait: [18, 268, 62, 32], outs: [276, 192, 14],
    labels: [
      [46, 46, '7.4V', 'l', 'bat'], [114, 46, 'GND', 'l', 'muted s'], [142, 80, '+5V', 'r', 'v5'], [40, 120, 'GND', 'm', 'muted s'],
      [142, 252, 'VIN', 'r'], [142, 292, '3V3', 'r'], [142, 336, 'GPIO21', 'r'], [142, 350, 'SDA', 'r', 'muted s'], [142, 376, 'GPIO22', 'r'], [142, 390, 'SCL', 'r', 'muted s'], [40, 402, 'GND', 'm', 'muted s'],
      [212, 121, 'V+', 'l', 'on'], [212, 147, 'GND', 'l', 'on'], [254, 128, T('舵機', 'Servo'), 'l', 'muted s'], [254, 141, T('電源', 'power'), 'l', 'muted s'],
      [214, 189, 'VCC', 'l'], [214, 231, 'SDA', 'l'], [214, 271, 'SCL', 'l'], [214, 300, 'CH', 'l', 'pwm s'],
      [226, 318, '12–14', 'm', 'pwm s'], [258, 318, '8–10', 'm', 'pwm s'], [290, 318, '4–6', 'm', 'pwm s'], [322, 318, '0–2', 'm', 'pwm s'],
      [142, 522, 'VCC', 'r'], [142, 562, 'SDA', 'r'], [142, 602, 'SCL', 'r'],
      [100, 632, 'GND', 'm', 'muted s'], [128, 618, 'AD0', 'm', 'muted s'], [14, 548, T('XDA、XCL、', 'XDA, XCL,'), 'l', 'muted s'], [14, 561, T('INT 不接', 'INT open'), 'l', 'muted s'],
    ],
    legs: cards.map(([, , , x, ch], i) => ({ x, y: 722, w: 80, ch, i })),
    wires: [
      ['bat', [[40, 34], [40, 58]]], ['gnd', [[108, 34], [108, 58]]],
      ['v5', [[150, 78], [160, 78], [160, 120], [206, 120]]], ['v5', [[160, 120], [160, 250], [150, 250]]], ['v5', [[160, 250], [160, 520], [150, 520]]],
      ['v3', [[150, 290], [172, 290], [172, 186], [206, 186]]],
      ['gnd', [[40, 128], [40, 140]]], ['gnd', [[40, 410], [40, 424]]], ['gnd', [[206, 146], [196, 146], [196, 154]]],
      ['gnd', [[100, 640], [100, 656]]], ['gnd', [[128, 640], [128, 648], [100, 648]]],
      ['sda', [[150, 334], [184, 334], [184, 228], [206, 228]]], ['sda', [[184, 334], [184, 560], [150, 560]]],
      ['scl', [[150, 374], [196, 374], [196, 268], [206, 268]]], ['scl', [[196, 374], [196, 600], [150, 600]]],
      ['pwm', [[226, 330], [226, 690], [46, 690], [46, 722]], 0], ['pwm', [[258, 330], [258, 696], [132, 696], [132, 722]], 1],
      ['pwm', [[290, 330], [290, 702], [218, 702], [218, 722]], 2], ['pwm', [[322, 330], [322, 708], [304, 708], [304, 722]], 3],
    ],
    dots: [[160, 120, 'v5'], [160, 250, 'v5'], [184, 334, 'sda'], [196, 374, 'scl'], [100, 648, 'gnd']],
    grounds: [[40, 140], [40, 424], [196, 154], [100, 656]],
    routes: {
      power: [['bat', [[40, 34], [40, 58]]], ['v5', [[150, 78], [160, 78], [160, 120], [206, 120]]], ['v5', [[150, 78], [160, 78], [160, 250], [150, 250]]],
        ['v5', [[150, 78], [160, 78], [160, 520], [150, 520]]], ['v3', [[150, 290], [172, 290], [172, 186], [206, 186]]]],
      sdaPca: ['sda', [[150, 334], [184, 334], [184, 228], [206, 228]]], sdaMpu: ['sda', [[150, 334], [184, 334], [184, 560], [150, 560]]],
      sclPca: ['scl', [[150, 374], [196, 374], [196, 268], [206, 268]]], sclMpu: ['scl', [[150, 374], [196, 374], [196, 600], [150, 600]]],
    },
  };
}

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};
const div = (cls, parent, tag = 'div') => { const n = document.createElement(tag); n.className = cls; parent?.append(n); return n; };
const text = (g, x, y, s, cls, anchor = 'start') => { const t = el('text', { x, y, class: cls, 'text-anchor': anchor }, g); t.textContent = s; return t; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };
const bump = u => Math.sin(Math.PI * clamp(u));

// a polyline with its corners rounded by r
function d(pts, r) {
  let s = `M${pts[0].join(' ')}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], to = q => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r, l / 2) / l;
      return `${p[0] + (q[0] - p[0]) * k} ${p[1] + (q[1] - p[1]) * k}`;
    };
    s += `L${to(pts[i - 1])}Q${p.join(' ')} ${to(pts[i + 1])}`;
  }
  return s + `L${pts[pts.length - 1].join(' ')}`;
}

function groundMark(parent, x, y, k) {
  el('path', { d: `M${x - 16 * k} ${y}h${32 * k}M${x - 10 * k} ${y + 7 * k}h${20 * k}M${x - 4.5 * k} ${y + 14 * k}h${9 * k}`, class: 'wf-ground' }, parent);
}

/* one light on one route: a tail of stacked strokes that thins out behind a bright head, and a ring where it
   lands. SCL is a train of clock ticks instead of a tail. at(head) places it; head in user units, null hides it. */
function light(g, route, k, r, soft) {
  const [c, pts] = route, path = d(pts, r), end = pts[pts.length - 1];
  const root = el('g', { class: `wf-l wf-l--${c} ${soft ? 'wf-l--soft' : ''}`, opacity: 0 }, g);
  const layers = [];
  const layer = (cls, dash) => { layers.push([el('path', { d: path, class: cls, 'stroke-dasharray': dash.join(' ') + ' 9999' }, root), dash.reduce((a, b) => a + b, 0)]); };
  if (c === 'scl') {
    const ticks = Array.from({ length: 13 }, (_, i) => (i % 2 ? 9 : 8) * k);
    layer('wf-l__glow', [110 * k]); layer('wf-l__core', ticks);
  } else {
    const len = (soft ? 130 : 170) * k;
    layer('wf-l__glow', [len * .55]);
    for (const f of [1, .72, .48, .28]) layer('wf-l__tail', [len * f]);
    layer('wf-l__core', [len * .1]);
  }
  const ring = soft ? null : el('circle', { cx: end[0], cy: end[1], r: 0, class: `wf-ring wf-ring--${c}` }, g);
  const total = layers[0][0].getTotalLength.bind(layers[0][0]);
  let L = 0;
  return {
    get length() { return L || (L = total()); },
    at(head) {
      const on = head != null && head > 0;
      root.setAttribute('opacity', on ? 1 : 0);
      if (on) for (const [p, len] of layers) p.setAttribute('stroke-dashoffset', len - head);
    },
    land(u) { ring?.setAttribute('r', (u > 0 && u < 1 ? 5 + 17 * smooth(u) : 0) * k); ring?.setAttribute('opacity', 1 - clamp(u)); },
    tail: (soft ? 130 : 170) * k,
  };
}

function draw(L, small) {
  const k = small ? .5 : 1, R = small ? 7 : 16, f = L.fs;
  const svg = el('svg', { viewBox: L.vb.join(' '), class: `wf__svg wf__svg--${small ? 'narrow' : 'wide'}`, 'aria-hidden': 'true' });
  svg.style.cssText = `--fs:${f.pin}px;--title:${f.title}px;--sub:${f.sub}px;--ch:${f.ch}px;--leg:${f.leg}px`;

  // the wires first: per colour, the halos, then the lines, so a later colour reads as passing over
  const wg = el('g', {}, svg), fg = el('g', {}, svg);
  for (const c of ['bat', 'v5', 'v3', 'gnd', 'nc', 'sda', 'scl', 'pwm']) {
    const list = L.wires.filter(w => w[0] === c), g = el('g', { class: 'wf-net', 'data-net': c }, wg);
    for (const [, pts] of list) el('path', { d: d(pts, R), class: 'wf-halo' }, g);
    for (const [, pts] of list) el('path', { d: d(pts, R), class: `wf-w wf-${c}`, pathLength: 1 }, g);
  }

  // the modules
  const box = {}, bg = el('g', {}, svg);
  for (const b of L.boxes) {
    const g = box[b.id] = el('g', { class: `wf-mod wf-mod--${b.cls || 'chip'}` }, bg);
    el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: small ? 9 : 16, class: 'wf-box' }, g);
    const leg = b.cls === 'leg', pad = small ? (leg ? 7 : 10) : 20;
    text(g, b.x + pad, b.y + (small ? (leg ? 17 : 22) : leg ? 30 : 38), b.title, `wf-t wf-t--title ${leg ? 'wf-t--leg' : ''}`);
    if (b.sub) text(g, b.x + pad, b.y + (small ? 37 : 66), b.sub, 'wf-t wf-t--sub');
    if (b.tag) text(g, b.x + b.w - pad, b.y + (small ? 22 : leg ? 30 : 38), b.tag, 'wf-t wf-t--sub wf-t--mono', 'end');
  }
  const t = L.block; el('rect', { x: t.x, y: t.y, width: t.w, height: t.h, rx: small ? 4 : 8, class: 'wf-block' }, bg);

  // what each module is doing: the attitude on the MPU6050, the gait curve on the ESP32, the outputs of the PCA9685
  const [hx, hy, hr] = L.horizon, id = `wf-h-${small ? 'n' : 'w'}`;
  el('circle', { cx: hx, cy: hy, r: hr }, el('clipPath', { id }, svg));
  const hz = el('g', { class: 'wf-hz' }, bg);
  el('circle', { cx: hx, cy: hy, r: hr, class: 'wf-hz__dial' }, hz);
  const tilt = el('g', {}, el('g', { 'clip-path': `url(#${id})` }, hz));
  el('rect', { x: hx - 2 * hr, y: hy, width: 4 * hr, height: 2 * hr, class: 'wf-hz__ground' }, tilt);
  el('path', { d: `M${hx - 2 * hr} ${hy}h${4 * hr}`, class: 'wf-hz__line' }, tilt);
  el('path', { d: `M${hx - hr * .5} ${hy}h${hr * .3}M${hx + hr * .2} ${hy}h${hr * .3}`, class: 'wf-hz__mark' }, hz);

  const [gx, gy, gw, gh] = L.gait;
  const curve = Array.from({ length: 49 }, (_, i) => { const u = i / 48; return `${i ? 'L' : 'M'}${(gx + gw * u).toFixed(1)} ${(gy + gh / 2 - Math.sin(u * Math.PI * 4) * gh * .42).toFixed(1)}`; }).join('');
  el('path', { d: curve, class: 'wf-gait' }, bg);
  const gait = el('path', { d: curve, class: 'wf-gait wf-gait--on', pathLength: 1, 'stroke-dasharray': '0 2' }, bg);

  const [px, py, ps] = L.outs, leds = [];
  for (let i = 0; i < 16; i++) leds.push(el('rect', { x: px + (i % 4) * ps, y: py + Math.floor(i / 4) * ps, width: ps * .62, height: ps * .62, rx: ps * .16, class: 'wf-led' }, bg));

  // the servos: a dial each (a level bar on a phone)
  const names = [T('髖', 'Hip'), T('腳中', 'Knee'), T('腳尖', 'Tip')], servos = [];
  for (const g of L.legs) g.ch.forEach((c, j) => {
    const parent = box['leg' + g.i];
    if (small) {
      const y = g.y + 46 + j * 32, w = g.w - 14;
      text(parent, g.x + 7, y, names[j], 'wf-t wf-t--sub');
      const label = text(parent, g.x + g.w - 7, y, `CH${c}`, 'wf-t wf-t--ch', 'end');
      el('path', { d: `M${g.x + 7} ${y + 11}h${w}`, class: 'wf-dial' }, parent);
      const bar = el('path', { d: `M${g.x + 7} ${y + 11}h${w}`, class: 'wf-dial wf-dial--on', pathLength: 1 }, parent);
      servos.push({ leg: g.i, j, c, label, set: a => bar.setAttribute('stroke-dasharray', `${(a + 90) / 180} 2`) });
    } else {
      const x = g.x + 66 + j * 109, y = g.y + 98, r = 32;
      const arc = `M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}`;
      el('path', { d: arc, class: 'wf-dial' }, parent);
      const on = el('path', { d: arc, class: 'wf-dial wf-dial--on', pathLength: 1 }, parent);
      const hand = el('path', { d: `M${x} ${y}V${y - r + 9}`, class: 'wf-hand' }, parent);
      el('circle', { cx: x, cy: y, r: 4, class: 'wf-hub' }, parent);
      const label = text(parent, x, y + 26, '', 'wf-t wf-t--ch', 'middle');
      const a = el('tspan', { class: 'wf-t--name' }, label), b = el('tspan', { dx: 6 }, label);
      a.textContent = names[j]; b.textContent = `CH${c}`;
      servos.push({ leg: g.i, j, c, label, set: v => { hand.setAttribute('transform', `rotate(${v} ${x} ${y})`); on.setAttribute('stroke-dasharray', `${(v + 90) / 180} 2`); } });
    }
  });

  // joints, pins and words
  const top = el('g', {}, svg);
  for (const [x, y] of L.grounds) groundMark(top, x, y, small ? .55 : 1);
  for (const [x, y, c] of L.dots) el('circle', { cx: x, cy: y, r: small ? 2.8 : 5.5, class: `wf-dot wf-dot--${c}` }, top);
  const ends = new Set();
  for (const [c, pts] of L.wires) for (const p of [pts[0], pts[pts.length - 1]]) {
    const onBox = L.boxes.some(b => (p[0] === b.x || p[0] === b.x + b.w) && p[1] >= b.y && p[1] <= b.y + b.h || (p[1] === b.y || p[1] === b.y + b.h) && p[0] >= b.x && p[0] <= b.x + b.w);
    if (onBox && !ends.has(p.join())) { ends.add(p.join()); el('circle', { cx: p[0], cy: p[1], r: small ? 2.6 : 5, class: `wf-pin wf-pin--${c}` }, top); }
  }
  for (const [x, y, s, a, cls = ''] of L.labels) text(top, x, y, s, `wf-t wf-t--pin ${cls.split(' ').filter(Boolean).map(c => 'wf-t--' + c).join(' ')}`, a === 'r' ? 'end' : a === 'm' ? 'middle' : 'start');

  // the lights, over the wires and under the modules
  const mk = (r, soft) => light(fg, r, k, R, soft), rt = L.routes;
  const back = [rt.sdaMpu[0], [...rt.sdaMpu[1]].reverse()];
  return {
    svg, box, wires: [...wg.querySelectorAll('.wf-w')], tilt, gait, leds, servos, k, hx, hy,
    power: rt.power.map(r => mk(r, true)),
    clockMpu: mk(rt.sclMpu), dataMpu: mk(back), clockPca: mk(rt.sclPca), dataPca: mk(rt.sdaPca),
    pwm: L.wires.filter(w => w[0] === 'pwm').map(w => mk(w)),
  };
}

/* one round, in seconds: the ESP32 reads the MPU6050, works out the gait, sets the PCA9685, the legs move one at
   a time in the firmware's walking order (A, D, B, C) */
const STEPS = [[0, 1.7], [1.7, 2.7], [2.7, 3.9], [3.9, 6.9]], ROUND = 7.5;
const ORDER = [0, 3, 1, 2], LEG_GAP = .55, RUN = .62;
const REST = [0, -28, 34], SWING = [44, 58, -52];

function frame(S, bars, now) {
  const t = now % ROUND, round = Math.floor(now / ROUND);
  const fly = (l, from, dur) => { const u = (t - from) / dur; l.at(u > 0 && u < 1.25 ? smooth(Math.min(u, 1)) * l.length + clamp((u - 1) / .25) * l.tail : null); l.land((u - .96) / .5); };
  const lit = (g, on) => g.classList.toggle('is-live', on);

  // the supply never stops: same speed on every branch, so one light splits at each joint
  const run = (now * 230 * S.k) % (1500 * S.k);
  for (const l of S.power) l.at(run < l.length + l.tail ? run : null);

  fly(S.clockMpu, .05, .8); fly(S.dataMpu, .75, .85);
  fly(S.clockPca, 2.7, .85); fly(S.dataPca, 2.85, .85);
  lit(S.box.mpu, t > .6 && t < 1.7); lit(S.box.esp, t > 1.55 && t < 2.95); lit(S.box.pca, t > 3.6 && t < 6.4);

  // the attitude drifts, and steadies a little differently each round
  const roll = Math.sin(now * .9) * 9 + Math.sin(now * 2.3 + 1) * 3, pitch = Math.sin(now * .7 + 2) * 7 * S.k;
  S.tilt.setAttribute('transform', `translate(0 ${pitch.toFixed(2)}) rotate(${roll.toFixed(2)} ${S.hx} ${S.hy})`);
  const g = smooth((t - 1.6) / 1.1);
  S.gait.setAttribute('stroke-dasharray', `${g} 2`); S.gait.setAttribute('opacity', 1 - smooth((t - 6.7) / .6));

  const hit = new Set();
  ORDER.forEach((leg, n) => {
    const from = 3.8 + n * LEG_GAP;
    fly(S.pwm[leg], from, RUN);
    lit(S.box['leg' + leg], t > from + RUN * .9 && t < from + RUN + .85);
    for (const s of S.servos) if (s.leg === leg) {
      const u = (t - from - RUN * .9 - s.j * .07) / .85, on = u > 0 && u < 1;
      s.set(REST[s.j] + SWING[s.j] * bump(smooth(u)) * (s.j ? 1 : round % 2 ? -1 : 1));
      s.label.classList.toggle('is-live', on);
    }
    if (t > from - .05 && t < from + .5) for (const s of S.servos) if (s.leg === leg) hit.add(s.c);
  });
  S.leds.forEach((n, i) => n.classList.toggle('is-live', hit.has(i)));

  STEPS.forEach(([a, b], i) => {
    bars[i].fill.style.transform = `scaleX(${clamp((t - a) / (b - a)).toFixed(4)})`;
    bars[i].li.classList.toggle('is-on', t >= a && t < b);
    bars[i].fill.style.opacity = t > 6.9 ? 1 - (t - 6.9) / .6 : 1;
  });
}

const still = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width: 639px)');
const INTRO = 1.2;   // the wires draw themselves in once, before the first round
let views, bars, seen = false, raf = 0, clock = -INTRO, last = 0;

function drawIn(u) {
  for (const v of views) for (const w of v.wires) u < 1 ? w.setAttribute('stroke-dasharray', `${smooth(u)} 2`) : w.removeAttribute('stroke-dasharray');
}

function tick(now) {
  clock += Math.min(.05, (now - last) / 1000); last = now;   // a held tab picks up where it stopped
  if (clock < .1) drawIn(1 + clock / INTRO);
  if (clock >= 0) frame(views[phone.matches ? 1 : 0], bars, clock);
  raf = requestAnimationFrame(tick);
}
function sync() {
  const go = seen && !still.matches;
  if (go && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  if (still.matches) render();
}

function render() {
  views = [draw(wide(), false), draw(narrow(), true)];
  for (const v of views) for (const s of v.servos) s.set(REST[s.j]);
  if (!still.matches && clock < 0) drawIn(1 + clock / INTRO);

  const steps = div('wf-steps', null, 'ol');
  steps.setAttribute('aria-hidden', 'true');
  bars = [T('讀取姿態', 'Sense'), T('計算步態', 'Compute'), T('下達指令', 'Command'), T('舵機動作', 'Move')].map(s => {
    const li = div('wf-step', steps, 'li'), name = div('wf-step__name', li, 'span');
    name.textContent = s;
    return { li, fill: div('wf-step__fill', div('wf-step__bar', li, 'span'), 'span') };
  });

  const stage = div('wf-stage');
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', T(
    '接線圖：兩顆 18650 串聯成 7.4V，經 Mini560 降成 5V，供電給 PCA9685 的舵機端子、ESP32 的 VIN 與 MPU6050；ESP32 的 3V3 供給 PCA9685 邏輯電源；GPIO21（SDA）與 GPIO22（SCL）並聯到 PCA9685 與 MPU6050；PCA9685 的 CH12–14、CH8–10、CH4–6、CH0–2 分別接左前、右前、左後、右後三顆舵機；所有接地相連。',
    'Wiring: two 18650 cells in series (7.4 V) feed the Mini560, whose 5 V output feeds the PCA9685 servo terminal, the ESP32 VIN and the MPU6050; the ESP32 3V3 feeds the PCA9685 logic; GPIO21 (SDA) and GPIO22 (SCL) run to both the PCA9685 and the MPU6050; PCA9685 CH12–14, CH8–10, CH4–6 and CH0–2 drive the front left, front right, rear left and rear right legs; all grounds are joined.'));
  stage.append(...views.map(v => v.svg));

  // the legend: point at a colour (or press it) and only that net stays lit
  const legend = div('wf-legend');
  let held = null;
  const show = c => { if (c) stage.dataset.focus = c; else delete stage.dataset.focus; };
  for (const [c, s] of [['bat', '7.4V'], ['v5', '+5V'], ['v3', '3.3V'], ['gnd', 'GND'], ['sda', 'SDA'], ['scl', 'SCL'], ['pwm', T('舵機訊號', 'Servo signal')]]) {
    const b = div(`wf-key wf-key--${c}`, legend, 'button');
    b.type = 'button'; b.textContent = s; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('pointerenter', e => e.pointerType === 'mouse' && show(c));
    b.addEventListener('pointerleave', e => e.pointerType === 'mouse' && show(held));
    b.addEventListener('click', () => {
      held = held === c ? null : c; show(held);
      for (const o of legend.querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b && held === c));
    });
  }
  div('wf-legend__note', legend, 'span').textContent = T('圓點為相接處，所有接地相連', 'Dots mark joints; all grounds are joined');
  host.replaceChildren(steps, stage, legend);
}

if (host) {
  render();
  document.addEventListener('i18n:changed', render);
  still.addEventListener('change', sync);
  new IntersectionObserver(es => {
    seen = es[es.length - 1].isIntersecting;
    sync();
  }, { threshold: .12 }).observe(host);
}
