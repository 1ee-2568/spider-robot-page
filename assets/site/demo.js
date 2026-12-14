/*
  demo.js: the four motion demos in #demo, played the way the robot's firmware runs them (pure animation).

  The firmware (ESP32-S3 + PCA9685) moves every joint with a smoothstep ease from where it is to a target, in
  timed phases. Each demo here is the same list of phases, with the same angles and durations:
    Reload  r  hips, then femurs, then tibias of A+B (600 ms each, 300 ms apart), wait 1.5 s, then C+D:
               the legs fold back to HOME and the body settles on its bottom plate
    Stand   t  from HOME, legs A B C D one at a time: femur up 30, tibia turned in the air, femur down;
               then the front pair and the rear pair each rise to the standing pose over 2.5 s
    Walk    w  a creep gait, one leg in the air at a time, order A D B C; each step: lift 200 ms (femur +15,
               tibia 20), swing 400 ms while the three planted hips push back 2S/3 (the body moves), set down 200 ms
    Loop    w + d  two walk cycles, then one turn cycle: the body turns (1.2 s), each leg is lifted and moved
               across (1.2 s each), the body turns again (1.2 s) - 45 degrees in all, slowly - then walks on
  Angles are the firmware's, in degrees relative to its standing pose: x hip swing (+ forward), f femur lift
  (+ up), t tibia tuck (+ folded in). Legs: A front-left (FL), B front-right (FR), C rear-left (RL), D rear-right (RR).

  No part passes through another or the floor: every frame a support solver finds the lowest points of the four
  feet and of the bottom plate, pitches the body so the front and the rear rest on the floor, and stands it there.
  One renderer and canvas for the four cards (viewports), the viewer's unlit matcap look, ~40 fps while on screen.
*/
const root = document.querySelector('[data-demo]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const LEGS = ['FL', 'FR', 'RL', 'RR'];                  // A B C D
const A = 0, B = 1, C = 2, D = 3;
const ORDER = [A, D, B, C];
const SWING = [1, -1, 1, -1];                           // model: forward hip swing is -SWING * x on the coxa
const R = Math.PI / 180;
// ?demoT=seconds freezes every demo at that moment (for checking poses)
const FORCE_T = (() => { const v = new URLSearchParams(location.search).get('demoT'); return v == null ? null : +v; })();
const smooth = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

// ---------------------------------------------------------------- the firmware's numbers
const S = 15;                                           // walk hip amplitude
const TURN_S = 20;
const WALK_FEMUR_UP = 15, LIFT_T = -20;                 // walking: femur up, tibia lifted (out, the opposite of a tuck)
const HOME = [[0, 25, 25], [0, 28, 20], [0, 23, 20], [0, 25, 25]];   // HOME relative to STAND, from HOME/STAND in the code
const TUCK = 15, LEGUP = 30;
const STANDP = [0, 0, 0];
const STEP_FWD = 0.021;                                 // body travel while the planted hips sweep 2S/3 (10 degrees)
const TURN_YAW = 45;                                    // one turn cycle

/* A program is a list of steps. Each step lasts ms and moves some joints of some legs to new values (anything not
   named holds); it may also move the body forward (metres) or turn it (degrees), eased the same way. */
function program(start, build) {
  const steps = [];
  const st = start.map(l => l.slice());
  const add = (ms, set = {}, body = {}) => {
    const from = st.map(l => l.slice());
    for (const k in set) set[k].forEach((v, j) => { if (v != null) st[k][j] = v; });
    steps.push({ ms, from, to: st.map(l => l.slice()), fwd: body.fwd || 0, yaw: body.yaw || 0 });
  };
  build(add, st);
  let t = 0, fwd = 0, yaw = 0;
  for (const s of steps) { s.t0 = t; s.fwd0 = fwd; s.yaw0 = yaw; t += s.ms; fwd += s.fwd; yaw += s.yaw; }
  return { steps, total: t, fwd, yaw };
}
function sample(p, t) {
  let lo = 0, hi = p.steps.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p.steps[m].t0 <= t) lo = m; else hi = m - 1; }
  const s = p.steps[lo], u = smooth(s.ms ? (t - s.t0) / s.ms : 1);
  return {
    legs: s.from.map((l, i) => l.map((v, j) => v + (s.to[i][j] - v) * u)),
    fwd: s.fwd0 + s.fwd * u, yaw: s.yaw0 + s.yaw * u,
  };
}
const leg3 = (x, f, t) => [x, f, t];

// Walk: the ready stagger, then the four-step cycle; the cycle ends where it began
function walkStart() {
  const x = []; x[ORDER[0]] = -S; x[ORDER[1]] = -S / 3; x[ORDER[2]] = S / 3; x[ORDER[3]] = S;
  return x.map(v => [v, 0, 0]);
}
function walkCycle(add, st) {
  for (const s of ORDER) {
    add(200, { [s]: [null, WALK_FEMUR_UP, LIFT_T] });                       // lift
    const set = {};
    for (let l = 0; l < 4; l++) set[l] = l === s ? [S, WALK_FEMUR_UP, LIFT_T] : [st[l][0] - 2 * S / 3, null, null];
    add(400, set, { fwd: STEP_FWD });                                       // swing; the planted legs push the body on
    add(200, { [s]: [null, 0, 0] });                                        // set down
  }
}
// Turn (d, to the right): body turn, the four legs moved across one by one, body turn again
function turnCycle(add, st, dir = 1) {
  const xs = [], xe = [];
  for (let l = 0; l < 4; l++) { const side = l === A || l === C ? 1 : -1; xs[l] = dir * side * TURN_S; xe[l] = -xs[l]; }
  const all = v => ({ 0: [v[0], 0, 0], 1: [v[1], 0, 0], 2: [v[2], 0, 0], 3: [v[3], 0, 0] });
  add(1200, all(xe), { yaw: -dir * TURN_YAW / 3 });                         // the body turns on planted feet
  for (const s of ORDER) {
    add(300, { [s]: [null, WALK_FEMUR_UP, LIFT_T] });
    add(600, { [s]: [xs[s], null, null] });
    add(300, { [s]: [null, 0, 0] });
  }
  add(1200, all(xe), { yaw: -dir * TURN_YAW * 2 / 3 });                     // hips from xs back to xe: the body turns
}

const PROGRAMS = {
  // Reload: from standing to HOME, A+B then C+D, hip -> femur -> tibia; a hold; then back up to start again
  reload: program(walkStart(), (add) => {
    add(700);
    for (const grp of [[A, B], [C, D]]) {
      for (let j = 0; j < 3; j++) {
        const set = {};
        for (const l of grp) { const v = [null, null, null]; v[j] = HOME[l][j]; set[l] = v; }
        add(600, set);
        add(j < 2 ? 300 : 1500);
      }
    }
    add(1300);
    add(1600, { 0: walkStart()[0], 1: walkStart()[1], 2: walkStart()[2], 3: walkStart()[3] });   // up again, to loop
    add(500);
  }),
  // Stand: from HOME; each leg: femur up, tibia turned in the air (tuck), femur down; front pair rises, rear pair rises
  stand: program(HOME, (add) => {
    add(600);
    for (const l of [A, B, C, D]) {
      add(300, { [l]: [null, HOME[l][1] + LEGUP, null] });
      add(500, { [l]: [null, null, TUCK] });
      add(300, { [l]: [null, HOME[l][1], null] });
      add(200);
    }
    add(300);
    add(2500, { [A]: STANDP, [B]: STANDP });
    add(500);
    add(2500, { [C]: STANDP, [D]: STANDP });
    add(1400);
    add(1400, { 0: HOME[0], 1: HOME[1], 2: HOME[2], 3: HOME[3] });       // back down, to loop
  }),
  walk: program(walkStart(), (add, st) => walkCycle(add, st)),
  // Loop: two walk cycles, a 45-degree turn, back to the walking stagger (the firmware's 800 ms ready phase)
  loop: program(walkStart(), (add, st) => {
    walkCycle(add, st); walkCycle(add, st);
    turnCycle(add, st, 1);
    const ws = walkStart();
    add(800, { 0: ws[0], 1: ws[1], 2: ws[2], 3: ws[3] });
  }),
};

async function mount() {
  const [THREE, { GLTFLoader }, { mergeGeometries }] = await Promise.all([
    import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/BufferGeometryUtils.js'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.className = 'demo__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  root.prepend(canvas);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false }); }
  catch { root.classList.add('is-fallback'); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setScissorTest(true);
  renderer.setClearColor(0x000000, 0);

  // ---------------------------------------------------------------- the viewer's matcap look
  const matcap = (() => {
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d');
    g.fillStyle = '#1b1b1d'; g.fillRect(0, 0, N, N);
    const body = g.createRadialGradient(N * 0.36, N * 0.32, N * 0.02, N * 0.5, N * 0.5, N * 0.5);
    body.addColorStop(0, '#ffffff'); body.addColorStop(0.25, '#f6f4f1'); body.addColorStop(0.6, '#d2cfcb');
    body.addColorStop(0.88, '#8a878c'); body.addColorStop(1, '#4a494f');
    g.fillStyle = body; g.beginPath(); g.arc(N / 2, N / 2, N / 2, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const mats = new Map();
  const matFor = color => {
    const k = color.getHexString();
    if (!mats.has(k)) mats.set(k, new THREE.MeshMatcapMaterial({ color: color.clone().multiplyScalar(1.3), matcap }));
    return mats.get(k);
  };
  const discTex = (() => {
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), r = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(0.55, 'rgba(0,0,0,.22)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, N, N);
    return new THREE.CanvasTexture(c);
  })();

  const proto = (await new GLTFLoader().loadAsync('assets/models/robot.glb')).scene;
  proto.traverse(o => { if (o.isMesh) o.material = matFor(o.material.color || new THREE.Color(0xcccccc)); });
  proto.updateMatrixWorld(true);

  // the support points, found once on the model at rest: each foot's lowest vertex (in its tibia joint's space)
  // and the bottom plate's front and rear lower edges (in the robot's space)
  const v = new THREE.Vector3();
  const footLocal = LEGS.map(leg => {
    const tib = proto.getObjectByName(`leg_${leg}_tibia`);
    let best = null, by = Infinity;
    tib.traverse(o => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (v.y < by) { by = v.y; best = v.clone(); }
      }
    });
    return tib.worldToLocal(best);
  });
  const bodyBox = new THREE.Box3().setFromObject(proto.getObjectByName('body_d') || proto);
  const plate = [new THREE.Vector3(0, bodyBox.min.y, bodyBox.max.z), new THREE.Vector3(0, bodyBox.min.y, bodyBox.min.z)];

  // merge meshes that share a parent and a material (they always move together)
  const parents = new Set();
  proto.traverse(o => { if (o.isMesh && o.parent && !o.children.length) parents.add(o.parent); });
  for (const p of parents) {
    const groups = new Map();
    for (const m of p.children) if (m.isMesh && !m.children.length) { const k = m.material.uuid; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      try {
        const geos = list.map(m => {
          m.updateMatrix();
          let g = m.geometry.clone();
          for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
          if (g.index) g = g.toNonIndexed();
          return g.applyMatrix4(m.matrix);
        });
        const merged = mergeGeometries(geos, false);
        if (!merged) continue;
        p.add(new THREE.Mesh(merged, list[0].material));
        list.forEach(m => p.remove(m));
      } catch {}
    }
  }
  proto.traverse(o => { if (o.isMesh) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
  const pb = new THREE.Box3().setFromObject(proto);
  const footprint = Math.max(pb.max.x - pb.min.x, pb.max.z - pb.min.z);

  // ---------------------------------------------------------------- one stage per card
  const stages = [...root.querySelectorAll('[data-demo-act]')].map(card => {
    const act = card.dataset.demoAct;
    const scene = new THREE.Scene();
    const rig = new THREE.Group(), tilt = new THREE.Group(), robot = proto.clone(true);
    tilt.add(robot); rig.add(tilt); scene.add(rig);
    const joints = LEGS.map(leg => ['coxa', 'femur', 'tibia'].map(n => robot.getObjectByName(`leg_${leg}_${n}`)));
    const rest = joints.map(j => j.map(o => o.rotation.clone()));
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(footprint * 1.2, footprint * 1.2), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.0005; disc.renderOrder = -1;
    rig.add(disc);
    let floor = null;
    if (act === 'walk' || act === 'loop') {
      floor = new THREE.GridHelper(3, 60, 0x45474c, 0x303236);
      floor.material.transparent = true; floor.material.opacity = 0.6;
      scene.add(floor);
    }
    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    const d = footprint * (act === 'loop' ? 3.1 : 2.55);
    const look = new THREE.Vector3(0, footprint * (act === 'loop' ? 0.27 : 0.33), act === 'loop' ? -footprint * 0.1 : 0);
    const offset = act === 'loop' ? new THREE.Vector3(d * 0.35, d * 0.85, d * 0.6) : new THREE.Vector3(d * 0.62, d * 0.42, d * 0.68);
    return { card, act, scene, rig, tilt, robot, joints, rest, floor, camera, look, offset, prog: PROGRAMS[act], aspect: 0, heading: 0, pos: new THREE.Vector3() };
  });

  // ---------------------------------------------------------------- pose, support, body motion
  function applyLegs(s, legs) {
    for (let l = 0; l < 4; l++) {
      const [c, f, t] = s.joints[l], r = s.rest[l], [x, fl, tu] = legs[l];
      c.rotation.y = r[0].y - SWING[l] * x * R;
      f.rotation.z = r[1].z + fl * R;
      t.rotation.z = r[2].z - tu * R;
    }
  }
  const tmp = new THREE.Vector3();
  function support(s) {
    // pitch the body until its front and rear supports are level, then stand the lowest point on the floor
    s.tilt.rotation.x = 0; s.tilt.position.y = 0;
    for (let it = 0; it < 3; it++) {
      s.rig.updateMatrixWorld(true);
      const y = [];
      for (let l = 0; l < 4; l++) { tmp.copy(footLocal[l]); s.joints[l][2].localToWorld(tmp); s.rig.worldToLocal(tmp); y.push(tmp.y); }
      const pf = plate.map(p => { tmp.copy(p); s.robot.localToWorld(tmp); s.rig.worldToLocal(tmp); return tmp.y; });
      const front = Math.min(y[A], y[B], pf[0]), rear = Math.min(y[C], y[D], pf[1]);
      const span = plate[0].z - plate[1].z;
      s.tilt.rotation.x += Math.atan2(front - rear, span) * 0.9;
      s.tilt.rotation.x = Math.max(-0.35, Math.min(0.35, s.tilt.rotation.x));
      if (it === 2) s.tilt.position.y = -Math.min(front, rear);
    }
    // the final lift, measured after the last pitch
    s.rig.updateMatrixWorld(true);
    let low = Infinity;
    for (let l = 0; l < 4; l++) { tmp.copy(footLocal[l]); s.joints[l][2].localToWorld(tmp); s.rig.worldToLocal(tmp); low = Math.min(low, tmp.y); }
    for (const p of plate) { tmp.copy(p); s.robot.localToWorld(tmp); s.rig.worldToLocal(tmp); low = Math.min(low, tmp.y); }
    s.tilt.position.y -= low;
  }
  function pose(s, tSec) {
    const p = s.prog, ms = tSec * 1000;
    const lap = Math.floor(ms / p.total), local = ms - lap * p.total;
    const k = sample(p, local);
    applyLegs(s, k.legs);
    // the body's travel: every finished lap adds the whole lap's forward motion and turn
    const yaw = (lap * p.yaw + k.yaw) * R;
    if (s.act === 'walk') {
      const dist = lap * p.fwd + k.fwd;
      s.floor.position.z = -(dist % 0.05);                  // the floor runs back under the walk (0.05 m cells)
    } else if (s.act === 'loop') {
      // integrate the path: forward distance along the heading at each moment (sampled per lap segment)
      const laps = lap % 8;                                 // eight 45-degree turns close the octagon
      const base = octagon(laps, p);
      const h = base.h + k.yaw * R;
      // forward distance this lap, along the heading the lap started with (turns happen after the walk)
      s.rig.position.set(base.x + Math.sin(base.h) * k.fwd, 0, base.z + Math.cos(base.h) * k.fwd);
      s.rig.rotation.y = h;
      s.floor.position.set(0, 0, 0);
      void yaw;
    }
    support(s);
  }
  const octCache = [];
  function octagon(n, p) {                                  // where lap n starts on the octagon, and its heading
    if (!octCache.length) {
      let x = 0, z = 0, h = 0;
      for (let i = 0; i < 8; i++) {
        octCache.push({ x, z, h });
        x += Math.sin(h) * p.fwd; z += Math.cos(h) * p.fwd; h += p.yaw * R;
      }
      const cx = octCache.reduce((a, o) => a + o.x, 0) / 8, cz = octCache.reduce((a, o) => a + o.z, 0) / 8;
      octCache.forEach(o => { o.x -= cx; o.z -= cz; });
    }
    return octCache[n];
  }

  // ---------------------------------------------------------------- render
  const STILL = { reload: 7.8, stand: 14.5, walk: 0.5, loop: 3.5 };
  let W = 0, H = 0;
  function resize() {
    const r = root.getBoundingClientRect();
    W = r.width; H = r.height;
    renderer.setPixelRatio(Math.min(coarse ? 1.25 : 1.5, window.devicePixelRatio || 1));
    renderer.setSize(W, H, false);
  }
  const lookAt = new THREE.Vector3();
  function draw(t) {
    const rr = root.getBoundingClientRect();
    renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H); renderer.clear();
    for (const s of stages) {
      const c = s.card.getBoundingClientRect();
      const x = c.left - rr.left, y = H - (c.bottom - rr.top), w = c.width, h = c.height;
      if (w < 2 || h < 2) continue;
      pose(s, FORCE_T != null ? FORCE_T : reduced ? STILL[s.act] : Math.max(0, t));
      // the camera: a narrow card pulls back; the loop's camera follows the robot round its path
      const f = w / h < 1.35 ? Math.pow(1.35 / (w / h), 0.62) : 1;
      lookAt.copy(s.look);
      if (s.act === 'loop') lookAt.add(s.rig.position);
      s.camera.position.copy(lookAt).addScaledVector(s.offset, f);
      s.camera.lookAt(lookAt);
      if (Math.abs(s.aspect - w / h) > 0.01) { s.aspect = w / h; s.camera.aspect = s.aspect; s.camera.updateProjectionMatrix(); }
      renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
      renderer.render(s.scene, s.camera);
    }
  }

  let raf = 0, last = 0, t0 = performance.now(), frozen = 0, paused = false, visible = true;
  function tick(now) {
    raf = 0;
    if (paused || !visible || document.hidden || reduced) return;
    if (now - last >= (coarse ? 33 : 25)) { last = now; draw((now - t0) / 1000); }
    raf = requestAnimationFrame(tick);
  }
  function sync() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!paused && visible && !document.hidden && !reduced) raf = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => { resize(); draw(paused ? frozen : (performance.now() - t0) / 1000); }).observe(root);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }).observe(root);
  document.addEventListener('visibilitychange', sync);
  const btn = root.querySelector('[data-demo-pause]');
  if (btn && !reduced) {
    btn.hidden = false;
    btn.addEventListener('click', () => {
      paused = !paused;
      if (paused) frozen = (performance.now() - t0) / 1000; else t0 = performance.now() - frozen * 1000;
      btn.classList.toggle('is-paused', paused);
      btn.setAttribute('aria-pressed', String(paused));
      document.dispatchEvent(new CustomEvent('i18n:pause'));
      sync();
    });
  }
  resize();
  draw(0);
  root.classList.add('is-live');
  if (FORCE_T != null) window.__demo = { stages, THREE, footLocal, plate, pose };
  sync();
}

// On a phone a tap opens one demo over the whole grid; a second tap, the cross or Escape closes it.
// (The canvas draws each card where it is, so an open card simply gets the big viewport.)
if (root) {
  const phone = matchMedia('(max-width: 639px)');
  const grid = root.querySelector('.demo__grid');
  const cards = [...root.querySelectorAll('[data-demo-act]')];
  const zh = () => (document.documentElement.dataset.lang || 'zh') !== 'en';
  const label = (card, open) => `${card.querySelector('h3').textContent}${zh() ? (open ? '：收合' : '：放大') : (open ? ': close' : ': enlarge')}`;
  const set = open => {
    cards.forEach(c => {
      const on = c === open;
      c.classList.toggle('is-open', on);
      if (phone.matches) { c.setAttribute('aria-expanded', String(on)); c.setAttribute('aria-label', label(c, on)); }
    });
    grid.classList.toggle('has-open', !!open);
  };
  const arm = () => {
    cards.forEach(c => {
      if (phone.matches) {
        c.setAttribute('role', 'button'); c.tabIndex = 0; c.setAttribute('aria-expanded', String(c.classList.contains('is-open')));
        c.setAttribute('aria-label', label(c, c.classList.contains('is-open')));
      } else { ['role', 'tabindex', 'aria-expanded', 'aria-label'].forEach(a => c.removeAttribute(a)); }
    });
    if (!phone.matches) set(null);
  };
  cards.forEach(c => {
    const z = document.createElement('span');
    z.className = 'demo__zoom'; z.setAttribute('aria-hidden', 'true');
    z.innerHTML = '<svg class="i-open" viewBox="0 0 16 16"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      + '<svg class="i-close" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    c.append(z);
    const toggle = () => { if (!phone.matches) return; set(c.classList.contains('is-open') ? null : c); if (c.classList.contains('is-open')) root.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }); };
    c.addEventListener('click', toggle);
    c.addEventListener('keydown', e => { if (phone.matches && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(); } });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && grid.classList.contains('has-open')) set(null); });
  phone.addEventListener('change', arm);
  document.addEventListener('i18n:changed', arm);
  arm();

  let started = false;
  const io = new IntersectionObserver(es => {
    if (started || !es.some(e => e.isIntersecting)) return;
    started = true; io.disconnect();
    mount().catch(err => { console.error('demo:', err); root.classList.add('is-fallback'); });
  }, { rootMargin: '500px 0px' });
  io.observe(root);
}
