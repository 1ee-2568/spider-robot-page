/*
  viewer.js: the 3D viewer in #model.

  Two modes: the whole robot (assets/models/robot.glb, legs as joint hierarchies) and one part at a time
  (assets/models/parts/<id>.glb). Orbit with the pointer, zoom with the wheel or a pinch; arrow keys turn
  it and + / - zoom when the viewer has focus. "Walk" plays a simple trot on the joints.
  three.js is imported only when the section nears the screen; the poster stands until the first frame.
  Frames are drawn on demand: while the camera moves, damping settles or the walk plays.

  Joints in robot.glb (Y-up, front +Z): leg_<FL|FR|RL|RR>_coxa turns about Y, _femur and _tibia about Z.
  The right legs are mirrored by their parent, so femur and tibia take the same sign on both sides;
  only the coxa swing flips. Checked against the model: every foot rises 13 mm at full lift.
*/
const root = document.querySelector('[data-viewer]');
const host = root?.querySelector('.viewer__canvas');
const motionQ = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)').matches;
const tr = k => (window.i18n ? window.i18n.t(k) : '');

async function mount() {
  let THREE, OrbitControls, GLTFLoader, RoomEnvironment;
  try {
    [THREE, { OrbitControls }, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/environments/RoomEnvironment.js'),
    ]);
  } catch (err) { console.warn('viewer: three.js did not load', err); root.classList.add('is-fallback'); return; }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });   // r171 needs WebGL 2; throws without it
  } catch (err) { console.warn('viewer: WebGL 2 unavailable', err); root.classList.add('is-fallback'); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  {
    const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose(); pmrem.dispose();
  }

  const camera = new THREE.PerspectiveCamera(32, 1, 0.005, 20);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !motionQ.matches;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.52;

  // a key light with a soft shadow on a ground that only catches the shadow
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(0.35, 0.6, 0.45);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -0.3, right: 0.3, top: 0.3, bottom: -0.3, near: 0.05, far: 2 });
  key.shadow.radius = 6;
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x30302c, 0.6));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(0.6, 64), new THREE.ShadowMaterial({ opacity: 0.35 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.PolarGridHelper(0.32, 8, 4, 64, 0x55575c, 0x34363a);
  grid.material.transparent = true; grid.material.opacity = 0.55;
  scene.add(grid);

  // ------------------------------------------------------------ loading (a failed load can be tried again)
  const loader = new GLTFLoader();
  const cache = new Map();
  const load = url => {
    if (!cache.has(url)) {
      cache.set(url, loader.loadAsync(url).then(g => {
        g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        return g.scene;
      }).catch(err => { cache.delete(url); throw err; }));
    }
    return cache.get(url);
  };

  // ------------------------------------------------------------ render on demand, with an adaptive resolution
  // Shadows are drawn only when the model itself changes (a pose, a new part), never for a camera move.
  // While the view moves the canvas renders a little coarser and sharpens once it rests; if frames still run
  // long (slow GPUs, phones), the moving resolution steps down further.
  renderer.shadowMap.autoUpdate = false;
  const fullDpr = () => Math.min(coarse ? 1.5 : 2, window.devicePixelRatio || 1);
  let moveDpr = Math.min(fullDpr(), 1.25), curDpr = 0, slow = 0, rest = 0;
  function setDpr(d) {
    if (Math.abs(d - curDpr) < 0.01) return;
    curDpr = d;
    renderer.setPixelRatio(d);
    renderer.setSize(host.clientWidth, host.clientHeight, false);
  }
  let dirty = true, shadows = true, raf = 0, visible = true, walking = false, walkT = 0, lastT = 0;
  function invalidate() { dirty = true; if (!raf) raf = requestAnimationFrame(loop); }
  function reshadow() { shadows = true; invalidate(); }
  function loop(now) {
    raf = 0;
    if (!visible || document.hidden) return;                     // resumed by the observers below
    const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0; lastT = now;
    let again = false;
    if (walking) { walkT += dt; pose(walkT); dirty = true; again = true; shadows = shadows || ((walkT * 60) | 0) % 2 === 0; }
    if (controls.update()) { dirty = true; again = true; }        // damping still settling
    if (dirty) {
      setDpr(again ? moveDpr : fullDpr());
      if (shadows) { renderer.shadowMap.needsUpdate = true; shadows = false; }
      const t0 = performance.now();
      renderer.render(scene, camera);
      dirty = false;
      // a moving frame that keeps costing more than ~22 ms lowers the moving resolution one step
      if (again && dt > 0) {
        slow = performance.now() - t0 > 14 || dt > 0.022 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 20 && moveDpr > 0.8) { moveDpr = Math.max(0.8, moveDpr - 0.15); slow = 0; }
      }
    }
    if (again) { raf = requestAnimationFrame(loop); rest = 0; }
    else {
      lastT = 0;
      // the first still frame after a move is drawn sharp
      if (curDpr !== fullDpr() && rest++ === 0) { dirty = true; raf = requestAnimationFrame(loop); }
    }
  }
  controls.addEventListener('change', invalidate);

  // ------------------------------------------------------------ framing
  let current = null, currentId = '', joints = [];
  const rests = new WeakMap();                                   // each joint's rest rotation, read once
  const restOf = o => { if (!rests.has(o)) rests.set(o, o.rotation.clone()); return rests.get(o); };

  function frameObject(obj) {
    const box = new THREE.Box3().setFromObject(obj, true);
    const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z) * 0.5;
    const fit = r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.aspect < 1 ? 1.35 / camera.aspect ** 0.5 : 1.05);
    controls.target.copy(centre);
    camera.position.copy(centre).add(new THREE.Vector3(0.9, 0.62, 1.05).normalize().multiplyScalar(fit));
    controls.minDistance = fit * 0.35; controls.maxDistance = fit * 2.6;
    camera.near = fit / 100; camera.far = fit * 10; camera.updateProjectionMatrix();
    controls.update();
    ground.position.y = box.min.y;
    grid.position.y = box.min.y + 0.0004;
    reshadow();
    restPos.copy(camera.position);
    arrival = -1;
    arrive();
    invalidate();
  }

  // ------------------------------------------------------------ the walk: a trot, diagonal pairs half a cycle apart
  const PHASE = { FL: 0, RR: 0, FR: Math.PI, RL: Math.PI };
  const SWING = { FL: 1, RL: 1, FR: -1, RR: -1 };                // only the coxa swing is mirrored
  function pose(t) {
    for (const { leg, j } of joints) {
      const p = t * 5.2 + PHASE[leg];
      const lift = Math.max(0, Math.sin(p));
      j[0].rotation.y = restOf(j[0]).y + Math.cos(p) * 0.22 * SWING[leg];
      j[1].rotation.z = restOf(j[1]).z + lift * 0.32;
      j[2].rotation.z = restOf(j[2]).z - lift * 0.18;
    }
  }
  const restPose = () => { for (const { j } of joints) j.forEach(o => o.rotation.copy(restOf(o))); };

  const walkBtn = root.querySelector('[data-walk]');
  function setWalk(on) {
    on = on && !motionQ.matches;
    walking = on;
    walkBtn?.setAttribute('aria-pressed', String(on));
    if (!on) { restPose(); walkT = 0; reshadow(); }
    invalidate();
  }
  walkBtn?.addEventListener('click', () => setWalk(!walking));

  // ------------------------------------------------------------ choosing what to show (the last click wins)
  const picks = [...root.querySelectorAll('[data-show]')];
  const status = root.querySelector('[data-viewer-status]');
  const say = s => { if (status) status.textContent = s; };
  let request = 0;

  function commit(obj, id) {
    if (current === obj) return;
    setWalk(false);                                              // back to rest before the joints change
    if (current) scene.remove(current);
    current = obj; currentId = id;
    scene.add(obj);
    joints = [];
    if (id === 'robot') {
      for (const leg of ['FL', 'FR', 'RL', 'RR']) {
        const j = ['coxa', 'femur', 'tibia'].map(n => obj.getObjectByName(`leg_${leg}_${n}`));
        if (j.every(Boolean)) { j.forEach(restOf); joints.push({ leg, j }); }
      }
    }
    root.classList.toggle('has-walk', id === 'robot' && joints.length === 4 && !motionQ.matches);
    frameObject(obj);
  }

  async function show(id, btn) {
    const mine = ++request;
    picks.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.show === id)));
    root.setAttribute('aria-busy', 'true');
    say(tr('loading'));
    try {
      const obj = await load(id === 'robot' ? 'assets/models/robot.glb' : `assets/models/parts/${id}.glb`);
      if (mine !== request) return;
      commit(obj, id);
      root.classList.add('is-live');
      say(tr('loaded') + (btn || picks.find(b => b.dataset.show === id))?.textContent.trim());
    } catch (err) {
      if (mine !== request) return;
      console.error('viewer: model did not load', err);
      say(tr('failed'));
      picks.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.show === currentId)));
      if (!current) root.classList.add('is-fallback');
    } finally {
      if (mine === request) root.removeAttribute('aria-busy');
    }
  }
  picks.forEach(b => b.addEventListener('click', () => { void show(b.dataset.show, b); }));
  root.querySelector('[data-reset]')?.addEventListener('click', () => {
    if (!current) return;
    if (walking) setWalk(false);
    touched = true;                                              // a reset is a choice: the scroll no longer steers
    frameObject(current);
  });

  // ------------------------------------------------------------ keyboard: arrows turn, + and - zoom
  const sph = new THREE.Spherical(), off = new THREE.Vector3();
  host.addEventListener('keydown', e => {
    off.copy(camera.position).sub(controls.target);
    sph.setFromVector3(off);
    switch (e.key) {
      case 'ArrowLeft': sph.theta -= 0.15; break;
      case 'ArrowRight': sph.theta += 0.15; break;
      case 'ArrowUp': sph.phi -= 0.12; break;
      case 'ArrowDown': sph.phi += 0.12; break;
      case '+': case '=': sph.radius *= 0.9; break;
      case '-': case '_': sph.radius *= 1.1; break;
      default: return;
    }
    e.preventDefault();
    sph.phi = THREE.MathUtils.clamp(sph.phi, 0.05, controls.maxPolarAngle);
    sph.radius = THREE.MathUtils.clamp(sph.radius, controls.minDistance, controls.maxDistance);
    camera.position.setFromSpherical(sph).add(controls.target);
    camera.lookAt(controls.target);
    invalidate();
  });

  // ------------------------------------------------------------ arrival: while the section scrolls in, the camera swings
  // round into its resting view (scrubbed to the scroll; it stops for good once the visitor turns the model)
  let touched = false;
  controls.addEventListener('start', () => { touched = true; });
  host.addEventListener('keydown', () => { touched = true; });
  const restSph = new THREE.Spherical(), arrSph = new THREE.Spherical();
  let arrival = -1, ar = 0;
  function arrive() {
    ar = 0;
    if (touched || motionQ.matches || currentId !== 'robot') return;
    const r = root.getBoundingClientRect(), vh = window.innerHeight;
    const q = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.9)));
    if (q === arrival) return;
    arrival = q;
    const e = 1 - Math.pow(1 - q, 3);                             // decelerates into the rest view
    restSph.setFromVector3(off.copy(restPos).sub(controls.target));
    arrSph.set(restSph.radius * (1 + 0.35 * (1 - e)), Math.max(0.05, restSph.phi - 0.35 * (1 - e)), restSph.theta - 1.1 * (1 - e));
    camera.position.setFromSpherical(arrSph).add(controls.target);
    camera.lookAt(controls.target);
    invalidate();
  }
  const restPos = new THREE.Vector3();
  window.addEventListener('scroll', () => { if (!ar) ar = requestAnimationFrame(arrive); }, { passive: true });

  // ------------------------------------------------------------ size, screen and motion preference
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    curDpr = 0; setDpr(fullDpr());
    camera.aspect = w / h; camera.updateProjectionMatrix();
    invalidate();
  };
  new ResizeObserver(resize).observe(host);
  window.addEventListener('resize', resize);
  resize();
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) invalidate(); }).observe(root);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) invalidate(); });
  motionQ.addEventListener?.('change', () => {
    controls.enableDamping = !motionQ.matches;
    if (motionQ.matches) setWalk(false);
    root.classList.toggle('has-walk', currentId === 'robot' && joints.length === 4 && !motionQ.matches);
  });

  await show('robot');
}

if (root && host) {
  let started = false;
  const go = () => { if (started) return; started = true; mount().catch(err => { console.error('viewer:', err); root.classList.add('is-fallback'); }); };
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '600px 0px' });
  io.observe(root);
}
