/*
  demo.js: the four motion demos in #demo (pure animation, no controls): Reboot, Stand, Walk, Loop (turn + walk).

  One WebGL renderer and one canvas over the 2x2 grid; each card is a viewport (scissor) with its own scene, camera
  and copy of the robot (geometry and materials shared). Same unlit matcap look as the 3D viewer, a soft disc for
  a shadow. Runs only while on screen, at most ~40 fps; the pause button stops it; reduced motion shows one still
  pose per card.

  Joints (robot.glb): leg_<FL|FR|RL|RR>_coxa turns about Y, _femur and _tibia about Z. A positive femur offset
  lifts the foot, a negative tibia offset folds it in (checked against the model in the viewer's walk).
*/
const root = document.querySelector('[data-demo]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const LEGS = ['FL', 'FR', 'RL', 'RR'];
const SWING = { FL: 1, RL: 1, FR: -1, RR: -1 };
const PHASE = { FL: 0, RR: 0, FR: Math.PI, RL: Math.PI };
const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const clamp01 = x => Math.max(0, Math.min(1, x));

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

  // ---------------------------------------------------------------- the same matcap look as the viewer
  const matcap = (() => {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#1b1b1d'; g.fillRect(0, 0, S, S);
    const body = g.createRadialGradient(S * 0.36, S * 0.32, S * 0.02, S * 0.5, S * 0.5, S * 0.5);
    body.addColorStop(0, '#ffffff'); body.addColorStop(0.25, '#f6f4f1'); body.addColorStop(0.6, '#d2cfcb');
    body.addColorStop(0.88, '#8a878c'); body.addColorStop(1, '#4a494f');
    g.fillStyle = body; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const mats = new Map();
  const matFor = color => {
    const k = color.getHexString();
    if (!mats.has(k)) mats.set(k, new THREE.MeshMatcapMaterial({ color: color.clone().multiplyScalar(1.3), matcap }));
    return mats.get(k);
  };
  const discTex = (() => {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(0.55, 'rgba(0,0,0,.22)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, S, S);
    return new THREE.CanvasTexture(c);
  })();

  const gltf = await new GLTFLoader().loadAsync('assets/models/robot.glb');
  const proto = gltf.scene;
  proto.traverse(o => { if (o.isMesh) o.material = matFor(o.material.color || new THREE.Color(0xcccccc)); });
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
  const protoBox = new THREE.Box3().setFromObject(proto);
  const footprint = Math.max(protoBox.max.x - protoBox.min.x, protoBox.max.z - protoBox.min.z);

  // ---------------------------------------------------------------- one stage per card
  const stages = [...root.querySelectorAll('[data-demo-act]')].map(card => {
    const scene = new THREE.Scene();
    const robot = proto.clone(true);
    const rig = new THREE.Group(); rig.add(robot); scene.add(rig);
    const joints = {};
    for (const leg of LEGS) joints[leg] = ['coxa', 'femur', 'tibia'].map(n => robot.getObjectByName(`leg_${leg}_${n}`));
    const rest = {}; for (const leg of LEGS) rest[leg] = joints[leg].map(o => o.rotation.clone());
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(footprint * 1.2, footprint * 1.2), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.0005; disc.renderOrder = -1;
    rig.add(disc);
    const act = card.dataset.demoAct;
    // a square floor grid for the walking demos (it scrolls under the walk, stays put under the loop)
    let floor = null;
    if (act === 'walk' || act === 'loop') {
      floor = new THREE.GridHelper(act === 'loop' ? 1.2 : 2, act === 'loop' ? 24 : 40, 0x45474c, 0x303236);
      floor.material.transparent = true; floor.material.opacity = 0.6;
      scene.add(floor);
    }
    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    // the robot sits in the lower part of its card, clear of the title and the line under it
    const d = footprint * (act === 'loop' ? 3.9 : 2.25);
    if (act === 'loop') { camera.position.set(0, d * 0.95, d * 0.5); camera.lookAt(0, 0, -footprint * 0.14); }
    else { camera.position.set(d * 0.62, d * 0.42, d * 0.68); camera.lookAt(0, footprint * (act === 'walk' ? 0.36 : 0.3), 0); }
    const target = new THREE.Vector3(); camera.getWorldDirection(target);
    const look = act === 'loop' ? new THREE.Vector3(0, 0, -footprint * 0.14) : new THREE.Vector3(0, footprint * (act === 'walk' ? 0.36 : 0.3), 0);
    return { card, act, scene, robot, rig, joints, rest, floor, camera, look, home: camera.position.clone(), aspect: 0 };
  });

  // ---------------------------------------------------------------- poses
  function setLeg(s, leg, dc, df, dt) {
    const [c, f, t] = s.joints[leg], r = s.rest[leg];
    c.rotation.y = r[0].y + dc; f.rotation.z = r[1].z + df; t.rotation.z = r[2].z + dt;
  }
  const box = new THREE.Box3();
  function ground(s) {                                              // keep the lowest point on the floor
    s.robot.position.y = 0;
    s.robot.updateMatrixWorld(true);
    box.setFromObject(s.robot);
    s.robot.position.y = -box.min.y;
  }
  const FOLD = [0, 1.05, -1.15];                                    // legs tucked up: the body rests on the floor
  const SIT = [0, 0.5, -0.62], TALL = [0, -0.16, 0.26];

  const ACTS = {
    // Reboot: tucked and off, a twitch as power comes on, the legs unfold one after another, a hold, then fold back
    reboot(s, t) {
      const T = t % 6;
      const order = ['FL', 'FR', 'RR', 'RL'];
      for (let i = 0; i < 4; i++) {
        const leg = order[i];
        let k;                                                      // 0 folded .. 1 standing
        if (T < 1.4) k = 0;
        else if (T < 4.6) k = ease((T - 1.4 - i * 0.45) / 0.7);
        else k = 1 - ease((T - 4.6) / 1.1);
        const tw = T > 0.9 && T < 1.4 ? Math.sin(T * 90 + i) * 0.04 : 0;      // the power-on twitch
        setLeg(s, leg, tw, FOLD[1] * (1 - k) + tw, FOLD[2] * (1 - k) - tw);
      }
      ground(s);
    },
    // Stand: from sitting to a tall stance and back down
    stand(s, t) {
      const p = (Math.sin(t * 1.4 - Math.PI / 2) + 1) / 2;          // 0 sit .. 1 tall
      const e = ease(p);
      for (const leg of LEGS) setLeg(s, leg, 0, SIT[1] + (TALL[1] - SIT[1]) * e, SIT[2] + (TALL[2] - SIT[2]) * e);
      ground(s);
    },
    // Walk: a trot in place over a floor that scrolls back under it
    walk(s, t) {
      trot(s, t, 1);
      if (s.floor) s.floor.position.z = -((t * 0.05) % 0.05);
    },
    // Loop: walk a side of a square, turn 90 degrees on the spot, again, four times round
    loop(s, t) {
      const SIDE = 0.16, WALK = 3.2, TURN = 1.6, SEG = WALK + TURN, T = ((t % (SEG * 4)) + SEG * 4) % (SEG * 4);
      const segRaw = Math.min(3, Math.floor(T / SEG));
      const seg = segRaw, u = T - seg * SEG;
      let heading = seg * Math.PI / 2, along = SIDE;
      if (u < WALK) { along = SIDE * (u / WALK); trot(s, t, 1); }
      else { heading += ease((u - WALK) / TURN) * Math.PI / 2; turnStep(s, t); }
      // corner of the square this side starts from (the square is centred on the stage)
      const corners = [[-SIDE / 2, -SIDE / 2], [-SIDE / 2, SIDE / 2], [SIDE / 2, SIDE / 2], [SIDE / 2, -SIDE / 2]];
      const [cx, cz] = corners[seg];
      // heading 0 walks toward +z, then the robot turns left (counter-clockwise from above)
      const dir = [[0, 1], [1, 0], [0, -1], [-1, 0]][seg];
      s.rig.position.set(cx + dir[0] * along, 0, cz + dir[1] * along);
      s.rig.rotation.y = heading;
      ground(s);
    },
  };
  function trot(s, t, k) {
    for (const leg of LEGS) {
      const p = t * 5.2 + PHASE[leg], lift = Math.max(0, Math.sin(p));
      setLeg(s, leg, Math.cos(p) * 0.22 * SWING[leg] * k, lift * 0.32 * k, -lift * 0.18 * k);
    }
  }
  function turnStep(s, t) {                                         // every coxa swings the same way: the body turns
    for (const leg of LEGS) {
      const p = t * 5.2 + PHASE[leg], lift = Math.max(0, Math.sin(p));
      setLeg(s, leg, Math.cos(p) * 0.26, lift * 0.32, -lift * 0.18);
    }
  }

  // ---------------------------------------------------------------- render
  const STILL = { reboot: 4.0, stand: 1.1, walk: 0.3, loop: 2.0 };   // the pose shown under reduced motion
  let W = 0, H = 0;
  function resize() {
    const r = root.getBoundingClientRect();
    W = r.width; H = r.height;
    renderer.setPixelRatio(Math.min(coarse ? 1.25 : 1.5, window.devicePixelRatio || 1));
    renderer.setSize(W, H, false);
  }
  function draw(t) {
    const rr = root.getBoundingClientRect();
    renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H); renderer.clear();
    for (const s of stages) {
      const c = s.card.getBoundingClientRect();
      const x = c.left - rr.left, y = H - (c.bottom - rr.top), w = c.width, h = c.height;
      if (w < 2 || h < 2) continue;
      ACTS[s.act](s, reduced ? STILL[s.act] : Math.max(0, t));
      if (Math.abs(s.aspect - w / h) > 0.01) {                    // a narrow card pulls its camera back so the robot fits
        s.aspect = w / h;
        const f = s.aspect < 1.35 ? Math.pow(1.35 / s.aspect, 0.85) : 1;
        s.camera.position.copy(s.look).addScaledVector(s.home.clone().sub(s.look), f);
        s.camera.lookAt(s.look);
        s.camera.aspect = s.aspect; s.camera.updateProjectionMatrix();
      }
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
  draw(reduced ? 0 : 0.01);
  root.classList.add('is-live');
  sync();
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
