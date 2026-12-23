/*
  demo.js: the four motion demos in #demo, played the way the robot's firmware runs them (pure animation).

  The firmware (ESP32 + PCA9685) moves every joint with a smoothstep ease from where it is to a target, in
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
    wide = matchMedia('(min-width: 1024px) and (orientation: landscape)').matches;
    root.toggleAttribute('data-demo-wide', wide);
    // the square can be very large: keep the canvas near 2.4 million pixels at most (four live 3D views)
    const budget = Math.sqrt(2.4e6 / Math.max(1, W * H));
    renderer.setPixelRatio(Math.max(1, Math.min(coarse ? 1.25 : 1.5, window.devicePixelRatio || 1, budget)));
    renderer.setSize(W, H, false);
    view.snap = false;
    if (view.open) { measure(); size(); if (view.busy) view.to = view.kTo ? square() : cardRect(view.open); else view.rect = square(); place(); }
  }
  const lookAt = new THREE.Vector3();
  let wide = false;
  function shoot(s, x, y, w, h, t) {        // one stage into one rectangle of the canvas (y from the bottom)
    pose(s, FORCE_T != null ? FORCE_T : reduced ? STILL[s.act] : Math.max(0, t));
    // the camera: a narrow frame pulls back; the loop's camera follows the robot round its path
    const f = w / h < 1.35 ? Math.pow(1.35 / (w / h), 0.62) : 1;
    lookAt.copy(s.look);
    if (s.act === 'loop') lookAt.add(s.rig.position);
    // a short card: the robot (about .32 to .88 of the height) moves down, a little smaller, so it clears the words
    const head = s === view.open ? s.head + (view.head - s.head) * view.k : s.head;
    // a wide card (a landscape screen from 1024px): the robot stands large at the right, beside the words
    const beside = wide && w / h > 1.7;
    const k = beside ? 1.3 : Math.max(.5, Math.min(w < 260 ? 1.22 : 1, (.97 * h - head) / (.56 * h)));    // a phone's small card: closer
    const down = beside ? -.05 * h : Math.max(0, head + 2 - (.5 - .18 * k) * h), right = beside ? .15 * w : 0;
    s.camera.position.copy(lookAt).addScaledVector(s.offset, f / k);
    s.camera.lookAt(lookAt);
    if (Math.abs(s.aspect - w / h) > 0.01) { s.aspect = w / h; s.camera.aspect = s.aspect; }
    s.camera.setViewOffset(w, h, -right, -down, w, h);          // also updates the projection
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
    renderer.render(s.scene, s.camera);
  }
  /* While a demo grows or shrinks only that one is drawn live. The other three are drawn once, copied to a texture
     (the snapshot) and shown from it, darkened by a veil: one 3D view a frame instead of four. Fully open, the
     square covers them, so they are not drawn at all. */
  const veilCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const snapMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, a: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D map; uniform float a; varying vec2 p; void main(){ vec4 c = texture2D(map, p); gl_FragColor = vec4(mix(c.rgb, vec3(.0435), a), mix(c.a, 1., a)); }',
  });
  const snapScene = new THREE.Scene(); snapScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), snapMat));
  let snapTex = null;
  function snapshot(t) {
    for (const s of stages) { const c = s.at; if (s !== view.open && c.w > 2 && c.h > 2) shoot(s, c.x, H - (c.y + c.h), c.w, c.h, t); }
    const cv = renderer.domElement;
    if (!snapTex || snapTex.image.width !== cv.width || snapTex.image.height !== cv.height) { snapTex?.dispose(); snapTex = new THREE.FramebufferTexture(cv.width, cv.height); }
    renderer.copyFramebufferToTexture(snapTex);
    snapMat.uniforms.map.value = snapTex;
    view.snap = true;
  }
  const wipe = () => { renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H); renderer.clear(); };
  function draw(t) {
    if (!view.busy) measure();
    wipe();
    if (!view.open) {
      for (const s of stages) { const c = s.at; if (c.w > 2 && c.h > 2) shoot(s, c.x, H - (c.y + c.h), c.w, c.h, t); }
      return;
    }
    if (view.busy) {
      // closing: the snapshot shows the moment the motion ends, so the live views take over without a jump
      if (!view.snap) { snapshot(t + (view.kTo ? 0 : view.dur / 1000)); wipe(); }
      snapMat.uniforms.a.value = 0.62 * view.k;
      for (const s of stages) {                 // each card only: the gaps between cards stay the page
        const c = s.at;
        renderer.setViewport(0, 0, W, H); renderer.setScissor(c.x, H - (c.y + c.h), c.w, c.h);
        renderer.autoClear = false; renderer.render(snapScene, veilCam); renderer.autoClear = true;
      }
    }
    const r = view.rect;                        // its region is cleared (the card's ground shows) and drawn
    if (r.w > 2 && r.h > 2) shoot(view.open, r.x, H - (r.y + r.h), r.w, r.h, t);
  }

  // ---------------------------------------------------------------- the enlarged view
  /* A click (or Enter) on a card opens that demo over the whole square of four cards.
     It grows out of the card it came from and shrinks back into it (spatial consistency); a click on it, the
     cross, a click beside it or Escape closes it. One eased value a frame drives both the
     frame's clip and the rectangle the 3D view is drawn into, so the two never drift apart; a second click mid-way turns the
     motion round from where it is. Open 460 ms, close 360 ms, cubic-bezier(0.32, 0.72, 0, 1); reduced motion: no
     travel, it simply appears. */
  const ease = bezier(0.32, 0.72, 0, 1);
  const grid = root.querySelector('.demo__grid');
  const pop = document.createElement('div');
  pop.className = 'demo__pop'; pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.innerHTML = '<div class="demo__pop-text"><h3></h3><p></p></div><button type="button" class="demo__close">'
    + '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>';
  root.append(pop);
  const popText = pop.querySelector('.demo__pop-text'), closeBtn = pop.querySelector('.demo__close');
  const view = { open: null, rect: { x: 0, y: 0, w: 0, h: 0 }, k: 0, busy: false, from: null, to: null, kFrom: 0, kTo: 0, t0: 0, dur: 0, done: null, head: 0 };
  const zh = () => (document.documentElement.dataset.lang || 'zh') !== 'en';
  function square() {                       // the enlarged demo fills the whole square of four
    const rr = root.getBoundingClientRect(), g = grid.getBoundingClientRect();
    return { x: g.left - rr.left, y: g.top - rr.top, w: g.width, h: g.height };
  }
  // where everything is, read between motions only: nothing asks the browser for a layout while one runs
  function measure() {
    const rr = root.getBoundingClientRect();
    for (const s of stages) { const c = s.card.getBoundingClientRect(); s.at = { x: c.left - rr.left, y: c.top - rr.top, w: c.width, h: c.height }; }
    const bottom = el => { const b = el.getBoundingClientRect().top; return Math.max(0, ...[...el.querySelectorAll('h3, p')].map(x => x.getBoundingClientRect().bottom - b)); };
    for (const s of stages) s.head = bottom(s.card);          // the words' lower edge
    if (!pop.hidden) view.head = bottom(pop);
  }
  const cardRect = s => ({ ...s.at });
  /* The frame is laid out once, at its full size; a clip-path opens and closes it (no layout, no text reflow).
     Its border and shadow come in when it has settled. */
  function size() {
    const f = view.full = square();
    pop.style.left = f.x + 'px'; pop.style.top = f.y + 'px'; pop.style.width = f.w + 'px'; pop.style.height = f.h + 'px';
    view.radius = parseFloat(getComputedStyle(pop).borderTopLeftRadius) || 0;
  }
  function place() {
    const r = view.rect, f = view.full, px = v => Math.max(0, v).toFixed(2) + 'px';
    pop.style.clipPath = view.busy ? `inset(${px(r.y - f.y)} ${px(f.x + f.w - r.x - r.w)} ${px(f.y + f.h - r.y - r.h)} ${px(r.x - f.x)} round ${view.radius}px)` : 'none';
    pop.classList.toggle('is-settled', !view.busy);
    const o = Math.max(0, Math.min(1, (view.k - 0.55) / 0.45));
    popText.style.opacity = closeBtn.style.opacity = String(o);
  }
  function labels() {
    stages.forEach(s => {
      const on = s === view.open && view.kTo === 1;
      s.card.setAttribute('aria-expanded', String(on));
      s.card.setAttribute('aria-label', s.card.querySelector('h3').textContent + (zh() ? '：放大' : ': enlarge'));
    });
    closeBtn.setAttribute('aria-label', zh() ? '關閉' : 'Close');
  }
  function go(s, opening) {
    if (pop.hidden) measure();
    view.from = pop.hidden ? cardRect(s) : { ...view.rect };
    view.to = opening ? square() : cardRect(view.open);
    view.kFrom = view.k; view.kTo = opening ? 1 : 0;
    if (opening) {
      view.open = s;
      pop.querySelector('h3').textContent = s.card.querySelector('h3').textContent;
      pop.querySelector('p').textContent = s.card.querySelector('p')?.textContent || '';
      pop.setAttribute('aria-label', s.card.querySelector('h3').textContent);
      pop.hidden = false;
      if (!view.k) { size(); }
      grid.classList.add('is-behind', 'is-under');
      stages.forEach(q => q.card.classList.remove('is-back'));
    } else grid.classList.remove('is-behind');
    labels();
    view.t0 = performance.now(); view.dur = reduced ? 0 : opening ? 460 : 360; view.busy = true; view.snap = false; view.frame = 0;
    step(view.t0);                            // in place before the next paint, at the start of the motion
    if (opening) closeBtn.focus({ preventScroll: true });
    if (reduced) draw(0);
    kick();
  }
  function step(now) {
    if (!view.busy) return;
    // the clock starts on the second frame: the first one takes the snapshot and may be slow
    if (view.frame++ === 1) view.t0 = now - 16;
    const u = !view.dur ? 1 : view.frame < 2 ? 0 : Math.min(1, (now - view.t0) / view.dur), e = ease(u);
    const a = view.from, b = view.to;
    view.rect = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, h: a.h + (b.h - a.h) * e };
    view.k = view.kFrom + (view.kTo - view.kFrom) * e;
    if (u >= 1) view.busy = false;
    place();
    if (!view.busy && view.kTo === 0) { const s = view.open; view.open = null; pop.hidden = true; grid.classList.remove('is-under'); s.card.classList.add('is-back'); labels(); s.card.focus({ preventScroll: true }); }
  }
  const close = () => { if (view.open && view.kTo === 1) go(view.open, false); };
  stages.forEach(s => {
    const c = s.card;
    c.setAttribute('role', 'button'); c.tabIndex = 0;
    const z = document.createElement('span');
    z.className = 'demo__zoom'; z.setAttribute('aria-hidden', 'true');
    z.innerHTML = '<svg viewBox="0 0 16 16"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    c.append(z);
    const toggle = () => {
      if (view.open && view.kTo === 1) { close(); return; }          // a click beside the open square closes it
      if (view.open && view.open !== s) return;                       // still shrinking back: wait
      if (view.open === s) { go(s, true); return; }                   // re-open mid-close: turn round
      go(s, true);
      // the square can be taller than the screen: bring its top (title and cross) just under the bar
      const navH = document.querySelector('header.nav')?.getBoundingClientRect().height || 0;
      const top = root.getBoundingClientRect().top;
      if (top < navH || top > innerHeight * 0.3) scrollBy({ top: top - navH - 16, behavior: reduced ? 'auto' : 'smooth' });
    };
    c.addEventListener('click', toggle);
    c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  });
  pop.addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.addEventListener('i18n:changed', () => {
    labels();
    if (view.open) pop.querySelector('p').textContent = view.open.card.querySelector('p')?.textContent || '';
  });
  labels();

  let raf = 0, last = 0, t0 = performance.now(), visible = true;
  function tick(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    if (view.busy) step(now);
    // the demos run at ~40 fps; the open/close motion gets every frame
    if (!reduced && (view.busy || now - last >= (coarse ? 33 : 25))) { last = now; draw((now - t0) / 1000); }
    else if (reduced && view.busy) draw(0);
    if (!reduced || view.busy) raf = requestAnimationFrame(tick);
  }
  function kick() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }
  function sync() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (visible && !document.hidden && (!reduced || view.busy)) raf = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => { resize(); draw((performance.now() - t0) / 1000); }).observe(root);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }).observe(root);
  document.addEventListener('visibilitychange', sync);
  resize();
  draw(0);
  root.classList.add('is-live');
  if (FORCE_T != null) window.__demo = { stages, THREE, footLocal, plate, pose, view };
  sync();
}

// cubic-bezier(x1, y1, x2, y2) as a function of progress 0..1 (Newton's method on x, as browsers do)
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
  return x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const e = X(t) - x, d = dX(t); if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; t -= e / d; }
    if (Math.abs(X(t) - x) > 1e-3) { let lo = 0, hi = 1; t = x; for (let i = 0; i < 20; i++) { if (X(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; } }
    return Y(Math.min(1, Math.max(0, t)));
  };
}
if (root) {
  let started = false;
  const io = new IntersectionObserver(es => {
    if (started || !es.some(e => e.isIntersecting)) return;
    started = true; io.disconnect();
    mount().catch(err => { console.error('demo:', err); root.classList.add('is-fallback'); });
  }, { rootMargin: '500px 0px' });
  io.observe(root);
}
