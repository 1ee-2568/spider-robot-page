/*
  wiring.js: the robot's wiring, drawn in code from the owner's schematic (spider_mpu6050/接線圖): a 5 V adapter,
  the ESP32 DevKit V1, the PCA9685 and the MPU6050 on one I²C bus, twelve SG90s on four legs.
  Two layouts of the same circuit: wide (as the schematic) and a narrow one for phones. Every wire is drawn
  twice, a ground-coloured halo under it, so a wire laid later reads as passing over the one before; dots
  mark joints. On top of the wires the currents run: power out of the adapter, the clock on SCL, packets on
  SDA, a PWM pulse to each leg. CSS animates them (stroke-dashoffset), paused while the drawing is off
  screen; under reduced motion the wires simply stand still.
*/
const host = document.querySelector('[data-wiring]');
const SVG = 'http://www.w3.org/2000/svg';
const zh = () => document.documentElement.dataset.lang !== 'en';
const T = (z, e) => (zh() ? z : e);

// what runs on each kind of wire: its dash pattern (sum = one loop), speed in user units a second
const FLOW = {
  v5: { dash: [18, 24], speed: 70 },
  v3: { dash: [10, 22], speed: 55 },
  sda: { dash: [16, 7, 5, 7, 9, 7, 4, 34], speed: 90 },
  scl: { dash: [6, 7], speed: 120 },
  pwm: { dash: [22, 300], speed: 210 },
};

function wide() {
  const legs = [['A', '左前', 'front left', 80, [12, 13, 14]], ['B', '右前', 'front right', 260, [8, 9, 10]],
    ['C', '左後', 'rear left', 440, [4, 5, 6]], ['D', '右後', 'rear right', 620, [0, 1, 2]]];
  return {
    vb: [-30, 0, 1570, 800], fs: { title: 27, sub: 16, pin: 19, small: 15, ch: 24, leg: 22 },
    boxes: [
      { x: 55, y: 100, w: 255, h: 155, cls: 'psu', title: T('5V 變壓器', '5 V adapter'), sub: 'DC 5V' },
      { x: 55, y: 330, w: 255, h: 340, title: 'ESP32', sub: 'DevKit V1' },
      { x: 700, y: 80, w: 320, h: 385, title: 'PCA9685', tag: 'I²C：0x40' },
      { x: 700, y: 515, w: 320, h: 270, title: 'MPU6050', tag: 'I²C：0x68', sub: T('GY-521｜內建 3.3V 穩壓', 'GY-521, 3.3 V regulator on board') },
      ...legs.map(([k, z, e, y]) => ({ x: 1160, y, w: 350, h: 150, cls: 'leg', title: `${k} ${T(z, e)}`, tag: 'SG90 × 3', rule: true })),
    ],
    block: { x: 700, y: 125, w: 82, h: 92 },
    labels: [
      [292, 145, '+5V', 'r', 'v5'], [74, 220, 'GND', 'l'],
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
      ['v5', [[310, 145], [365, 145], [700, 145]]], ['v5', [[365, 145], [365, 380], [310, 380]]], ['v5', [[365, 380], [365, 610], [700, 610]]],
      ['v3', [[310, 430], [430, 430], [430, 250], [700, 250]]],
      ['gnd', [[55, 220], [12, 220], [12, 236]]], ['gnd', [[55, 620], [12, 620], [12, 636]]], ['gnd', [[700, 195], [650, 195], [650, 211]]],
      ['gnd', [[1020, 600], [1105, 600], [1105, 656]]], ['gnd', [[1020, 640], [1105, 640]]],
      ['nc', [[1020, 680], [1046, 680]]], ['nc', [[1020, 720], [1046, 720]]], ['nc', [[1020, 760], [1046, 760]]],
      ['sda', [[310, 490], [510, 490], [510, 320], [700, 320]]], ['sda', [[510, 490], [510, 670], [700, 670]]],
      ['scl', [[310, 550], [590, 550], [590, 380], [700, 380]]], ['scl', [[590, 550], [590, 730], [700, 730]]],
      ['pwm', [[1020, 155], [1160, 155]], 0], ['pwm', [[1020, 235], [1120, 235], [1120, 335], [1160, 335]], 1],
      ['pwm', [[1020, 325], [1080, 325], [1080, 515], [1160, 515]], 2], ['pwm', [[1020, 415], [1045, 415], [1045, 585], [1130, 585], [1130, 695], [1160, 695]], 3],
    ],
    dots: [[365, 145, 'v5'], [365, 380, 'v5'], [510, 490, 'sda'], [590, 550, 'scl'], [1105, 640, 'gnd']],
    grounds: [[12, 236], [12, 636], [650, 211], [1105, 656]],
    legend: { y: 32, x: 0, gap: 0 },
  };
}

function narrow() {
  const cards = [['A', '左前', 'Front L', 6, [12, 13, 14]], ['B', '右前', 'Front R', 92, [8, 9, 10]],
    ['C', '左後', 'Rear L', 178, [4, 5, 6]], ['D', '右後', 'Rear R', 264, [0, 1, 2]]];
  return {
    vb: [0, 0, 352, 872], fs: { title: 14, sub: 9.5, pin: 10.5, small: 9, ch: 12, leg: 11.5 },
    boxes: [
      { x: 6, y: 58, w: 144, h: 70, cls: 'psu', title: T('5V 變壓器', '5 V adapter'), sub: 'DC 5V' },
      { x: 6, y: 180, w: 144, h: 230, title: 'ESP32', sub: 'DevKit V1' },
      { x: 206, y: 58, w: 140, h: 272, title: 'PCA9685', sub: 'I²C 0x40' },
      { x: 6, y: 470, w: 144, h: 170, title: 'MPU6050', sub: 'GY-521 · I²C 0x68' },
      ...cards.map(([k, z, e, x]) => ({ x, y: 722, w: 80, h: 140, cls: 'leg', title: `${k} ${T(z, e)}`, rule: true })),
    ],
    block: { x: 206, y: 106, w: 40, h: 52 },
    labels: [
      [142, 80, '+5V', 'r', 'v5'], [40, 120, 'GND', 'm', 'muted s'],
      [142, 252, 'VIN', 'r'], [142, 292, '3V3', 'r'], [142, 336, 'GPIO21', 'r'], [142, 350, 'SDA', 'r', 'muted s'], [142, 376, 'GPIO22', 'r'], [142, 390, 'SCL', 'r', 'muted s'], [40, 402, 'GND', 'm', 'muted s'],
      [212, 121, 'V+', 'l', 'on'], [212, 147, 'GND', 'l', 'on'], [254, 128, T('舵機', 'Servo'), 'l', 'muted s'], [254, 141, T('電源', 'power'), 'l', 'muted s'],
      [214, 189, 'VCC', 'l'], [214, 231, 'SDA', 'l'], [214, 271, 'SCL', 'l'], [214, 300, 'CH', 'l', 'pwm s'],
      [226, 318, '12–14', 'm', 'pwm s'], [258, 318, '8–10', 'm', 'pwm s'], [290, 318, '4–6', 'm', 'pwm s'], [322, 318, '0–2', 'm', 'pwm s'],
      [142, 522, 'VCC', 'r'], [142, 562, 'SDA', 'r'], [142, 602, 'SCL', 'r'],
      [100, 632, 'GND', 'm', 'muted s'], [128, 618, 'AD0', 'm', 'muted s'], [14, 548, T('XDA、XCL、', 'XDA, XCL,'), 'l', 'muted s'], [14, 561, T('INT 不接', 'INT open'), 'l', 'muted s'],
    ],
    legs: cards.map(([, , , x, ch], i) => ({ x, y: 722, w: 80, ch, i, narrow: true })),
    wires: [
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
    legend: { y: 14, rows: true },
  };
}

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};
const d = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join('');
const text = (g, x, y, s, cls, anchor = 'start') => { const t = el('text', { x, y, class: cls, 'text-anchor': anchor }, g); t.textContent = s; return t; };

function draw(L, narrowOne) {
  const [vx, vy, vw, vh] = L.vb, f = L.fs;
  const svg = el('svg', { viewBox: L.vb.join(' '), class: `wf__svg wf__svg--${narrowOne ? 'narrow' : 'wide'}`, 'aria-hidden': 'true', style: `--fs:${f.pin}px` });

  // the legend
  const lg = el('g', { class: 'wf-legend' }, svg);
  const items = [['v5', '+5V'], ['v3', '3.3V'], ['gnd', 'GND'], ['sda', 'SDA'], ['scl', 'SCL'], ['pwm', T('舵機訊號', 'Servo signal')]];
  items.forEach(([k, s], i) => {
    const x = L.legend.rows ? 6 + (i % 3) * 118 : i * 150, y = L.legend.rows ? L.legend.y + Math.floor(i / 3) * 20 : L.legend.y;
    const len = L.legend.rows ? 20 : 44;
    el('path', { d: `M${x} ${y}h${len}`, class: `wf-w wf-${k}` }, lg);
    text(lg, x + len + (L.legend.rows ? 6 : 12), y, s, 'wf-t wf-t--legend');
  });
  if (!L.legend.rows) {
    groundMark(lg, 935, 20, 1.15); text(lg, 965, 32, T('所有接地相連', 'All grounds are joined'), 'wf-t wf-t--legend');
    el('circle', { cx: 1180, cy: 32, r: 6, class: 'wf-dot wf-dot--ink' }, lg); text(lg, 1196, 32, T('實心點表示相連', 'A dot marks a joint'), 'wf-t wf-t--legend');
    el('path', { d: `M${vx} 66H${vx + vw}`, class: 'wf-rule' }, lg);
  }

  // the boxes
  const bg = el('g', {}, svg);
  for (const b of L.boxes) {
    el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: narrowOne ? 9 : 14, class: `wf-box ${b.cls ? 'wf-box--' + b.cls : ''}` }, bg);
    const pad = narrowOne ? (b.cls === 'leg' ? 7 : 10) : 20;
    text(bg, b.x + pad, b.y + (narrowOne ? (b.cls === 'leg' ? 17 : 22) : 38), b.title, `wf-t wf-t--title ${b.cls === 'leg' ? 'wf-t--leg' : ''}`);
    if (b.sub) text(bg, b.x + pad, b.y + (narrowOne ? 37 : 66), b.sub, 'wf-t wf-t--sub');
    if (b.tag) text(bg, b.x + b.w - pad, b.y + (narrowOne ? 18 : 36), b.tag, 'wf-t wf-t--sub', 'end');
    if (b.rule) el('path', { d: `M${b.x + pad} ${b.y + (narrowOne ? 26 : 56)}H${b.x + b.w - pad}`, class: 'wf-rule' }, bg);
  }
  const k = L.block; el('rect', { x: k.x, y: k.y, width: k.w, height: k.h, rx: narrowOne ? 4 : 6, class: 'wf-block' }, bg);

  // the legs' channels: each lights when its pulse arrives
  const chs = [];
  for (const g of L.legs) {
    const names = [T('髖', 'Hip'), T('腳中', 'Knee'), T('腳尖', 'Tip')];
    g.ch.forEach((c, j) => {
      if (g.narrow) {
        const y = g.y + 48 + j * 30;
        text(bg, g.x + 7, y, names[j], 'wf-t wf-t--sub');
        chs.push([text(bg, g.x + g.w - 7, y, `CH${c}`, 'wf-t wf-t--ch', 'end'), g.i, j]);
      } else {
        const x = g.x + 70 + j * 105;
        text(bg, x, g.y + 86, names[j], 'wf-t wf-t--sub', 'middle');
        chs.push([text(bg, x, g.y + 124, `CH${c}`, 'wf-t wf-t--ch', 'middle'), g.i, j]);
      }
    });
  }

  // the wires: per colour, the halos first, then the lines, so later colours read as passing over
  const order = ['v5', 'v3', 'gnd', 'nc', 'sda', 'scl', 'pwm'];
  const wg = el('g', { class: 'wf-wires' }, svg), fg = el('g', { class: 'wf-flows' }, svg);
  for (const c of order) {
    const list = L.wires.filter(w => w[0] === c);
    for (const [, pts] of list) el('path', { d: d(pts), class: 'wf-halo' }, wg);
    for (const [, pts, leg] of list) {
      el('path', { d: d(pts), class: `wf-w wf-${c}` }, wg);
      const fl = FLOW[c];
      if (!fl) continue;
      const period = fl.dash.reduce((a, b) => a + b, 0), scale = narrowOne ? .5 : 1;
      const dash = fl.dash.map(v => v * scale), p = period * scale;
      const delay = leg != null ? `${-(3 - leg) * .5}s` : `${-Math.random() * 2}s`;
      el('path', { d: d(pts), class: `wf-f wf-f--${c}`, 'stroke-dasharray': dash.join(' '),
        style: `--p:${-p}px;--t:${(p / (fl.speed * scale)).toFixed(3)}s;animation-delay:${c === 'pwm' ? -(3 - leg) * .5 + 's' : delay}` }, fg);
    }
  }
  chs.forEach(([t, i, j]) => t.style.animationDelay = `${(i * .5 + j * .12 + (narrowOne ? .55 : .5)) - 2}s`);
  for (const [x, y] of L.grounds) groundMark(svg, x, y, narrowOne ? .55 : 1);
  for (const [x, y, c] of L.dots) el('circle', { cx: x, cy: y, r: narrowOne ? 3.2 : 6, class: `wf-dot wf-dot--${c}` }, svg);

  // pin dots where a wire meets a box, then the words
  const ends = new Set();
  for (const [c, pts] of L.wires) for (const p of [pts[0], pts[pts.length - 1]]) {
    const onBox = L.boxes.some(b => (p[0] === b.x || p[0] === b.x + b.w) && p[1] >= b.y && p[1] <= b.y + b.h || (p[1] === b.y || p[1] === b.y + b.h) && p[0] >= b.x && p[0] <= b.x + b.w);
    const key = p.join();
    if (onBox && !ends.has(key)) { ends.add(key); el('circle', { cx: p[0], cy: p[1], r: narrowOne ? 2.6 : 5.5, class: `wf-dot wf-dot--${c === 'nc' ? 'gnd' : c}` }, svg); }
  }
  const tg = el('g', {}, svg);
  for (const [x, y, s, a, cls = ''] of L.labels) text(tg, x, y, s, `wf-t wf-t--pin ${cls.split(' ').map(c => 'wf-t--' + c).join(' ')}`, a === 'r' ? 'end' : a === 'm' ? 'middle' : 'start');
  svg.style.setProperty('--title', f.title + 'px'); svg.style.setProperty('--sub', f.sub + 'px'); svg.style.setProperty('--small', f.small + 'px');
  svg.style.setProperty('--ch', f.ch + 'px'); svg.style.setProperty('--leg', f.leg + 'px');
  return svg;
}

function groundMark(parent, x, y, k) {
  el('path', { d: `M${x - 16 * k} ${y}h${32 * k}M${x - 10 * k} ${y + 7 * k}h${20 * k}M${x - 4.5 * k} ${y + 14 * k}h${9 * k}`, class: 'wf-ground' }, parent);
}

function render() {
  host.replaceChildren(draw(wide(), false), draw(narrow(), true));
  host.setAttribute('aria-label', T(
    '接線圖：5V 變壓器供電給 PCA9685 的舵機端子、ESP32 的 VIN 與 MPU6050；ESP32 的 3V3 供給 PCA9685 邏輯電源；GPIO21（SDA）與 GPIO22（SCL）並聯到 PCA9685 與 MPU6050；PCA9685 的 CH12–14、CH8–10、CH4–6、CH0–2 分別接左前、右前、左後、右後三顆舵機；所有接地相連。',
    'Wiring: the 5 V adapter feeds the PCA9685 servo terminal, the ESP32 VIN and the MPU6050; the ESP32 3V3 feeds the PCA9685 logic; GPIO21 (SDA) and GPIO22 (SCL) run to both the PCA9685 and the MPU6050; PCA9685 CH12–14, CH8–10, CH4–6 and CH0–2 drive the front left, front right, rear left and rear right legs; all grounds are joined.'));
}

if (host) {
  render();
  document.addEventListener('i18n:changed', render);
  new IntersectionObserver(es => host.classList.toggle('is-off', !es[0].isIntersecting)).observe(host);
}
