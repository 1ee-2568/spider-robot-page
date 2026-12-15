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
// another page sets its own: data-models="../assets/tens/models/" data-whole="tens"
const MODELS = root?.dataset.models || 'assets/models/';
const WHOLE = root?.dataset.whole || 'robot';
const tr = k => (window.i18n ? window.i18n.t(k) : '');

async function mount() {
  let THREE, OrbitControls, GLTFLoader, mergeGeometries;
  try {
    [THREE, { OrbitControls }, { GLTFLoader }, { mergeGeometries }] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/utils/BufferGeometryUtils.js'),
    ]);
  } catch (err) { console.warn('viewer: three.js did not load', err); root.classList.add('is-fallback'); return; }

  /* No lighting at all: every surface is a matcap, the shading baked into one small sphere texture, so a pixel
     costs a single texture read (no lights, no environment map, no shadow pass, no tone mapping). The contact
     shadow under the robot is a soft dark disc. Parts that move together and share a colour are merged into one
     mesh, so a frame is a few dozen draw calls. */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false });
  } catch (err) { console.warn('viewer: WebGL 2 unavailable', err); root.classList.add('is-fallback'); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.005, 20);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !motionQ.matches;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.52;

  // the matcap: a neutral studio sphere (key light top-left, soft fill, a dark rim), multiplied by each colour
  const matcap = (() => {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#1b1b1d'; g.fillRect(0, 0, S, S);
    const body = g.createRadialGradient(S * 0.36, S * 0.32, S * 0.02, S * 0.5, S * 0.5, S * 0.5);
    body.addColorStop(0, '#ffffff'); body.addColorStop(0.25, '#f6f4f1'); body.addColorStop(0.6, '#d2cfcb');
    body.addColorStop(0.88, '#8a878c'); body.addColorStop(1, '#4a494f');
    g.fillStyle = body; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.fill();
    const rim = g.createRadialGradient(S * 0.66, S * 0.78, S * 0.3, S * 0.5, S * 0.5, S * 0.5);   // a cool bounce from below right
    rim.addColorStop(0, 'rgba(150,170,210,0)'); rim.addColorStop(0.92, 'rgba(150,170,210,.22)'); rim.addColorStop(1, 'rgba(150,170,210,0)');
    g.fillStyle = rim; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const mats = new Map();
  const matFor = color => {
    const k = color.getHexString();
    if (!mats.has(k)) mats.set(k, new THREE.MeshMatcapMaterial({ color: color.clone().multiplyScalar(1.3), matcap }));
    return mats.get(k);
  };

  // the contact shadow: one soft dark disc, sized to the model under it
  const ground = (() => {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(0.55, 'rgba(0,0,0,.25)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, S, S);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = -1;
    return m;
  })();
  scene.add(ground);
  const grid = new THREE.PolarGridHelper(0.32, 8, 4, 64, 0x55575c, 0x34363a);
  grid.material.transparent = true; grid.material.opacity = 0.55;
  scene.add(grid);

  // merge the meshes that hang off one parent and share a material (they always move together)
  function merge(rootObj) {
    const parents = new Set();
    rootObj.traverse(o => { if (o.isMesh && o.parent && !o.children.length) parents.add(o.parent); });
    for (const p of parents) {
      const groups = new Map();
      for (const m of p.children) if (m.isMesh && !m.children.length) {
        const k = m.material.uuid; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m);
      }
      for (const list of groups.values()) {
        if (list.length < 2) continue;
        try {
          const geos = list.map(m => {
            m.updateMatrix();
            let g = m.geometry.clone();
            for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
            if (g.index) g = g.toNonIndexed();
            g.morphAttributes = {};
            return g.applyMatrix4(m.matrix);
          });
          const merged = mergeGeometries(geos, false);
          if (!merged) continue;
          const one = new THREE.Mesh(merged, list[0].material);
          one.name = list[0].name + '_merged';
          p.add(one);
          list.forEach(m => { p.remove(m); m.geometry.dispose(); });
        } catch (err) { console.warn('viewer: merge skipped', err); }
      }
    }
  }

  // ------------------------------------------------------------ loading (a failed load can be tried again)
  const loader = new GLTFLoader();
  const cache = new Map();
  const load = url => {
    if (!cache.has(url)) {
      cache.set(url, loader.loadAsync(url).then(g => {
        g.scene.traverse(o => {
          if (!o.isMesh) return;
          const old = o.material;
          o.material = matFor(old.color || new THREE.Color(0xcccccc));
          old.dispose?.();
        });
        merge(g.scene);
        // nothing in the model moves by itself except the leg joints: freeze the rest of the matrices
        g.scene.traverse(o => { if (o.isMesh) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
        return g.scene;
      }).catch(err => { cache.delete(url); throw err; }));
    }
    return cache.get(url);
  };

  // ------------------------------------------------------------ render on demand, at one steady resolution
  // The drawing buffer is sized once (1.5x on a desktop, 1.25x on a phone): resizing it mid-gesture reallocates
  // the GPU buffer and stutters. Only if moving frames keep arriving late does it step down, once, for good.
  const capDpr = () => Math.min(coarse ? 1.25 : 1.5, window.devicePixelRatio || 1);
  let dprScale = 1, curDpr = 0, slow = 0;
  function setDpr(d) {
    if (Math.abs(d - curDpr) < 0.01) return;
    curDpr = d;
    renderer.setPixelRatio(d);
    renderer.setSize(host.clientWidth, host.clientHeight, false);
  }
  const fullDpr = () => Math.max(0.75, capDpr() * dprScale);
  let dirty = true, raf = 0, visible = true, walking = false, walkT = 0, lastT = 0;
  function invalidate() { dirty = true; if (!raf) raf = requestAnimationFrame(loop); }
  function reshadow() { invalidate(); }
  function loop(now) {
    raf = 0;
    if (!visible || document.hidden) return;                     // resumed by the observers below
    const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0; lastT = now;
    let again = false;
    if (walking) { walkT += Math.min(dt, 0.05); pose(walkT); dirty = true; again = true; }
    if (controls.update()) { dirty = true; again = true; }        // damping still settling
    if (dirty) {
      renderer.render(scene, camera);
      dirty = false;
      if (again && dt > 0) {
        slow = dt > 0.026 ? slow + 1 : Math.max(0, slow - 2);
        if (slow > 45 && dprScale > 0.6) { dprScale -= 0.2; slow = 0; setDpr(fullDpr()); }
      }
    }
    if (again) raf = requestAnimationFrame(loop); else lastT = 0;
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
    // a phone starts a step further back, so the whole robot and some ground sit in its narrow frame
    const phone = matchMedia('(max-width: 639px)').matches;
    const fit = r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.aspect < 1 ? 1.35 / camera.aspect ** 0.5 : 1.05) * (phone ? 1.25 : 1);
    controls.target.copy(centre);
    camera.position.copy(centre).add(new THREE.Vector3(0.9, 0.62, 1.05).normalize().multiplyScalar(fit));
    controls.minDistance = fit * 0.35; controls.maxDistance = fit * 2.6;
    camera.near = fit / 100; camera.far = fit * 10; camera.updateProjectionMatrix();
    controls.update();
    ground.position.y = box.min.y;
    ground.scale.set(Math.max(size.x, size.z) * 1.15, Math.max(size.x, size.z) * 1.15, 1);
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
      const obj = await load(id === WHOLE ? `${MODELS}${WHOLE}.glb` : `${MODELS}parts/${id}.glb`);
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
    if (touched || motionQ.matches || currentId !== WHOLE) return;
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

  await show(WHOLE);
}

if (root && host) {
  let started = false;
  const go = () => { if (started) return; started = true; mount().catch(err => { console.error('viewer:', err); root.classList.add('is-fallback'); }); };
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '600px 0px' });
  io.observe(root);
}
