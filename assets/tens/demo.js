const root = document.querySelector('[data-demo]');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)').matches;
const param = new URLSearchParams(location.search).get('demoT');
const frozen = param !== null && Number.isFinite(+param) ? +param : null;

// All times below are circuit seconds; only the playback clock is slowed.
const VCC = 9, R1 = 6800, R2 = 167000, C1 = 47e-9;
const low = VCC / 3, high = 2 * low, outHigh = 7.5;
const rcUp = (R1 + R2) * C1, rcDown = R2 * C1;
const rise = rcUp * Math.LN2, fall = rcDown * Math.LN2, period = rise + fall;
const teal = '#22d3c5', warm = '#fff3df';
function sample(t) {
  const phase = t - Math.floor(t / period) * period;
  const on = phase < rise;
  const volts = on ? VCC - (VCC - low) * Math.exp(-phase / rcUp)
    : high * Math.exp(-(phase - rise) / rcDown);
  // C1's current, and the share of this half's charge that has already moved (the dashes advance by that share,
  // so they run fast at first and at half the speed by the end, as the real current does)
  const amps = on ? (VCC - volts) / (R1 + R2) : volts / R2;
  const moved = on ? (volts - low) / (high - low) : (high - volts) / (high - low);
  return { on, volts, phase, amps, moved };
}

function scope(g, w, h, top, t, font, plain) {
  const left = font * 3.5, right = w - font * 1.3, bottom = h - font * 2.7;
  const span = right - left, divisions = w < 300 ? 6 : 10;
  const dx = span / divisions, dt = .002;
  const y = v => bottom - v / outHigh * (bottom - top);
  g.strokeStyle = '#ffffff17';
  g.beginPath();
  for (let i = 0; i <= divisions; i++) {
    const x = left + i * dx;
    g.moveTo(x, top); g.lineTo(x, bottom);
  }
  for (let i = 0; i <= 5; i++) {
    g.moveTo(left, y(i * 1.5)); g.lineTo(right, y(i * 1.5));
  }
  g.stroke();
  g.fillStyle = '#c2c5c8';
  g.textAlign = 'right';
  g.setLineDash([3, 4]);
  g.strokeStyle = '#ffffff59';
  for (const v of [low, high]) {
    g.fillText(`${v} V`, left - font * .55, y(v));
    g.beginPath(); g.moveTo(left, y(v)); g.lineTo(right, y(v)); g.stroke();
  }
  g.setLineDash([]);
  const base = h - font * 1.2;
  g.fillText(`${(1 / period).toFixed(1)} Hz`, right, base);
  g.textAlign = 'left';
  g.fillText('2 ms', left + dx + 5, base);
  g.strokeStyle = '#a2a6aa';
  g.beginPath();
  g.moveTo(left, base); g.lineTo(left + dx, base);
  for (const x of [left, left + dx]) { g.moveTo(x, base - 3); g.lineTo(x, base + 3); }
  g.stroke();

  // Right edge is now. Place switching edges analytically, even at phone resolution.
  const start = t - divisions * dt;
  const vc = new Path2D(), out = new Path2D();
  const xAt = time => left + (time - start) * dx / dt;
  out.moveTo(left, y(sample(start).on ? outHigh : 0));
  for (let n = Math.floor(start / period); n * period <= t; n++) {
    for (const [edge, v] of [[n * period, outHigh], [n * period + rise, 0]]) {
      if (edge <= start || edge > t) continue;
      out.lineTo(xAt(edge), y(outHigh - v)); out.lineTo(xAt(edge), y(v));
    }
  }
  const now = sample(t);
  out.lineTo(right, y(now.on ? outHigh : 0));
  const steps = Math.ceil(span / 1.5);
  for (let i = 0; i <= steps; i++) {
    vc.lineTo(left + span * i / steps, y(sample(start + divisions * dt * i / steps).volts));
  }
  g.lineJoin = 'round';
  for (const [path, color, v] of [[out, warm, now.on ? outHigh : 0], [vc, teal, now.volts]]) {
    g.shadowColor = g.strokeStyle = g.fillStyle = color;
    g.lineWidth = font * .15;
    g.shadowBlur = plain ? 0 : font * .55;
    g.stroke(path);
    g.beginPath(); g.arc(right, y(v), font * .24, 0, Math.PI * 2); g.fill();
  }
}

function gauge(g, w, h, volts, active, font, amps, feed) {
  const x = font * 1.4, y = h - font * 1.45;
  const length = Math.min(w - font * 7, font * 8);
  const level = length * (volts - low) / (high - low);
  g.lineWidth = font * .25;
  g.lineCap = 'round';
  g.strokeStyle = '#ffffff38';
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + length, y); g.stroke();
  g.fillStyle = g.strokeStyle = active ? teal : '#99b6b5';
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + level, y); g.stroke();
  g.beginPath(); g.arc(x + level, y, font * .27, 0, Math.PI * 2); g.fill();
  g.fillText(`${volts.toFixed(2)} V`, x + length + font * .8, y);
  // only while this card's path is the live one: in the other half C1 and R1 carry current too, along the other path
  if (active && w > 300) g.fillText(`C1 ${Math.round(amps * 1e6)} µA`, x + length + font * 5.8, y);
  if (active && feed && w > font * 28) {                              // the supply current through R1, in its line's colour
    g.fillStyle = warm;
    g.fillText(`R1 ${(VCC / R1 * 1e3).toFixed(1)} mA`, x + length + font * 12, y);
  }
}
async function mount() {
  const [THREE, { GLTFLoader }] = await Promise.all([
    import('three'), import('three/addons/loaders/GLTFLoader.js'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.className = 'demo__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  root.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false });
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
  const [model, paths] = await Promise.all([
    new GLTFLoader().loadAsync(new URL('./models/tens.glb', import.meta.url).href),
    fetch(new URL('./models/paths.json', import.meta.url)).then(response => {
      if (!response.ok) throw new Error(`paths.json: ${response.status}`);
      return response.json();
    }),
  ]);
  const circuit = new THREE.Scene();
  circuit.add(model.scene);
  const lens = circuit.getObjectByName('led_lens');
  const lenses = [];
  circuit.traverse(o => {
    if (!o.isMesh) return;
    const board = o.name === 'board' || o.parent.name === 'board';
    o.material = matFor(board ? o.material.color.clone().multiplyScalar(.42) : o.material.color);
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  lens.traverse(o => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    lenses.push({ material: o.material, off: o.material.color.clone() });
  });
  circuit.updateMatrixWorld();
  const halo = document.createElement('canvas');
  halo.width = halo.height = 128;
  const ctx = halo.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, '#fffbdc'); grad.addColorStop(.21, '#ffaf6fcc'); grad.addColorStop(1, '#ff491600');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(halo), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  }));
  new THREE.Box3().setFromObject(lens).getCenter(glow.position);
  glow.scale.setScalar(.016);
  circuit.add(glow);

  // Fixed orthographic views let the drawn currents follow even the hidden parts
  // of a wire. Fit the relevant components, not the full board and battery.
  const stages = [...root.querySelectorAll('[data-demo-act]')].map(card => {
    const act = card.dataset.demoAct;
    const context = document.createElement('canvas').getContext('2d');
    const map = new THREE.CanvasTexture(context.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    const overlay = new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false });
    const stage = { card, act, context, overlay };
    if (act === 'scope') return stage;
    const points = paths[act].map(p => new THREE.Vector3(...p));
    if (points.length < 2) throw new Error(`Missing ${act} path`);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .001, 1);
    camera.position.set(act === 'charge' ? .035 : -.055, act === 'output' ? .11 : .19, .1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const box = new THREE.Box3();
    const parts = act === 'output' ? ['ic555', 'led', 'R3'] : ['R1', 'R2a', 'R2b', 'R2c', 'C1', ...(act === 'charge' ? [] : ['ic555'])];
    for (const name of parts) {
      const bounds = new THREE.Box3().setFromObject(circuit.getObjectByName(name));
      box.union(bounds.applyMatrix4(camera.matrixWorldInverse));
    }
    // discharging: the supply current R1 feeds into the grounded pin 7
    const supply = act === 'discharge' ? ribbon(paths.supply.map(p => new THREE.Vector3(...p)), camera) : null;
    return { ...stage, camera, path: ribbon(points, camera), box, supply };
  });

  // Fade the board into the CSS ground at the card edges and under the captions.
  const mask = new THREE.ShaderMaterial({
    uniforms: { bounds: { value: new THREE.Vector2() } },
    vertexShader: `varying vec2 coord;
      void main(){ coord = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `varying vec2 coord; uniform vec2 bounds;
      void main(){
        float side = smoothstep(0., .16, min(coord.x, 1.-coord.x));
        float top = smoothstep(bounds.x, bounds.x + .19, 1.-coord.y);
        float base = smoothstep(bounds.y, bounds.y + .18, coord.y);
        gl_FragColor = vec4(side * top * base);
      }`,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mask);
  function layer(material) {
    screen.material = material;
    renderer.render(screen, veilCam);
  }

  /* The currents: each polyline is a strip of capsules drawn on the graphics card (a 2D canvas here would have to be
     uploaded whole every frame). The views are orthographic, so lengths along the projected path are true pixels. */
  const flowMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { unit: { value: 1 }, hw: { value: 1 }, pitch: { value: 1 }, on: { value: 1 }, shift: { value: 0 }, soft: { value: .6 },
      color: { value: new THREE.Vector4() }, mid: { value: new THREE.Vector2() }, rad: { value: new THREE.Vector2() } },
    vertexShader: `attribute vec4 seg; attribute float along; attribute vec2 side;
      uniform float unit, hw; varying vec2 p; varying vec4 s; varying float l;
      void main(){
        vec2 d = normalize(seg.zw - seg.xy); float r = (hw + 1.) * unit;
        p = mix(seg.xy, seg.zw, side.x) + d * (side.x * 2. - 1.) * r + vec2(-d.y, d.x) * side.y * r;
        s = seg; l = along; gl_Position = projectionMatrix * vec4(p, -.2, 1.);
      }`,
    fragmentShader: `uniform float unit, hw, pitch, on, shift, soft; uniform vec4 color; uniform vec2 mid, rad;
      varying vec2 p; varying vec4 s; varying float l;
      void main(){
        vec2 ab = s.zw - s.xy; float len = length(ab), h = clamp(dot(p - s.xy, ab) / (len * len), 0., 1.);
        float off = length(p - s.xy - h * ab) / unit;
        float m = mod((l + h * len) / unit - shift, pitch), gap = m > on ? min(m - on, pitch - m) : 0.;
        float a = 1. - smoothstep(hw - soft, hw + soft, length(vec2(off, gap)));
        a *= clamp((1. - length((gl_FragCoord.xy - mid) / rad)) / .42, 0., 1.);
        if (a <= .003) discard;
        gl_FragColor = vec4(color.rgb, color.a * a);
      }`,
  });
  const flowScene = new THREE.Scene(), flowMesh = new THREE.Mesh(new THREE.BufferGeometry(), flowMat);
  flowMesh.frustumCulled = false; flowScene.add(flowMesh);
  const flowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, .001, 1);
  function ribbon(points, camera) {
    const v = points.map(q => q.clone().applyMatrix4(camera.matrixWorldInverse)), seg = [], along = [], side = [];
    let l = 0;
    for (let i = 1; i < v.length; i++) {
      const a = v[i - 1], b = v[i], d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 1e-7) continue;
      for (const c of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) { seg.push(a.x, a.y, b.x, b.y); along.push(l); side.push(...c); }
      l += d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(along.length * 3), 3));
    g.setAttribute('seg', new THREE.Float32BufferAttribute(seg, 4));
    g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
    g.setAttribute('side', new THREE.Float32BufferAttribute(side, 2));
    return g;
  }
  function stroke(geometry, color, alpha, width, pitch = 1, on = 1, shift = 0) {
    const u = flowMat.uniforms;
    u.color.value.set(...[1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255), alpha);
    u.hw.value = width / 2; u.pitch.value = pitch; u.on.value = on; u.shift.value = shift % pitch;
    flowMesh.geometry = geometry;
    renderer.render(flowScene, flowCam);
  }

  function board(s, x, y, w, h, top, bottom, state, active, font) {
    const { camera, box, act } = s;
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    const unit = Math.max(size.x / (w * .72), size.y / ((h - top - bottom) * .84));
    camera.left = center.x - unit * w / 2;
    camera.right = center.x + unit * w / 2;
    camera.top = center.y + unit * (h + top - bottom) / 2;
    camera.bottom = camera.top - unit * h;
    camera.updateProjectionMatrix();
    glow.visible = state.on;
    for (const { material, off } of lenses) {
      if (state.on) material.color.setHex(0xff9d50).multiplyScalar(2);
      else material.color.copy(off).multiplyScalar(.48);
    }
    renderer.render(circuit, camera);
    mask.uniforms.bounds.value.set((top - font) / h, (bottom - font) / h);
    layer(mask);

    const dpr = renderer.getPixelRatio(), pitch = font * 1.55, u = flowMat.uniforms;
    flowCam.projectionMatrix.copy(camera.projectionMatrix);
    flowCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    u.unit.value = unit; u.soft.value = .75 / dpr;
    u.mid.value.set(x + w / 2, y + h - (h + top - bottom) / 2).multiplyScalar(dpr);
    u.rad.value.set(w / 2, (h - top - bottom) * .6).multiplyScalar(dpr);
    if (s.supply && active) {
      stroke(s.supply, '#2a2118', .8, font * .3);
      stroke(s.supply, warm, 1, font * .17, pitch * .5, pitch * .2, 9 * (state.phase - rise) / fall * pitch);   // a steady 1.3 mA
    }
    // Whole pitches per half cycle, so nothing jumps at the switch. C1's dashes move exactly as its charge does. The
    // three currents are far apart (about 26 uA, 1.3 mA, 5 mA), so between them speed grows with the logarithm: 4, 9, 11.
    const gone = !active ? 0 : act === 'output' ? 11 * state.phase / rise : 4 * state.moved;
    stroke(s.path, active ? '#062c30' : '#123333', active ? .87 : .47, font * .38);
    stroke(s.path, active ? teal : '#81bcb5', active ? 1 : .6, font * .2, pitch, pitch * .36, gone * pitch);
  }
  let W = 0, H = 0;
  function resize() {
    const r = root.getBoundingClientRect();
    W = r.width; H = r.height;
    // the square can be very large: keep the canvas near 2.4 million pixels at most (four live 3D views)
    const budget = Math.sqrt(2.4e6 / Math.max(1, W * H));
    renderer.setPixelRatio(Math.max(1, Math.min(coarse ? 1.25 : 1.5, window.devicePixelRatio || 1, budget)));
    renderer.setSize(W, H, false);
    view.snap = false;
    if (view.open) { measure(); size(); if (view.busy) view.to = view.kTo ? square() : cardRect(view.open); else view.rect = square(); place(); }
  }
  const lookAt = new THREE.Vector3();
  function shoot(s, x, y, w, h, elapsed) {
    const { act, context: g, overlay } = s;
    const still = act === 'discharge' ? rise + fall / 2 : rise / 2;
    const t = frozen !== null ? (frozen / 400) % period : motion.matches ? still : elapsed / 400;
    const state = sample(t);
    const active = act === 'discharge' ? !state.on : state.on;
    const font = Math.max(11, Math.min(17, 10 + w / 135));
    const head = s === view.open ? s.head + (view.head - s.head) * view.k : s.head;
    const top = Math.min(h * .55, head + 12);
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
    renderer.clear();
    renderer.autoClear = false;
    const label = act !== 'output' || w > 300;               // a phone's small output card has no words
    const bottom = label ? font * 2.45 : font;
    if (act !== 'scope') board(s, x, y, w, h, top, bottom, state, active, font);
    // words and traces come from a 2D canvas: the whole card for the scope, only the bottom strip for a gauge
    if (label) {
      const tall = act === 'scope' ? h : Math.ceil(font * 2.9);
      // in motion the buffer keeps one size (no reallocation), the scope's a lighter one
      const dpr = renderer.getPixelRatio(), moving = s === view.open && view.busy, k = act === 'scope' ? .7 : dpr;
      const width = Math.round(moving ? view.full.w * k : w * dpr), height = Math.round(moving ? (act === 'scope' ? view.full.h : 50) * k : tall * dpr);
      if (g.canvas.width !== width || g.canvas.height !== height) {
        overlay.map.dispose();
        g.canvas.width = width; g.canvas.height = height;
      }
      g.setTransform(width / w, 0, 0, height / tall, 0, 0);
      g.clearRect(0, 0, w, tall);
      g.save();
      g.font = `500 ${font}px "Geist Mono", monospace`;
      g.textBaseline = 'middle';
      if (act === 'scope') scope(g, w, h, top, t, font, moving); else if (act === 'output') {
        // (7.5 V out - about 2.4 V across the LED) / 1k
        g.fillStyle = active ? teal : '#99b6b5'; g.fillText(`LED ${active ? '≈5' : 0} mA`, font * 1.4, tall - font * 1.45);
      } else gauge(g, w, tall, state.volts, active, font, state.amps, act === 'discharge');
      g.restore();
      overlay.map.needsUpdate = true;
      renderer.setViewport(x, y, w, tall); renderer.setScissor(x, y, w, tall);
      layer(overlay);
    }
    renderer.autoClear = true;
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
  const view = { open: null, rect: { x: 0, y: 0, w: 0, h: 0 }, k: 0, busy: false, from: null, to: null, kFrom: 0, kTo: 0, t0: 0, dur: 0, done: null };
  const zh = () => (document.documentElement.dataset.lang || 'zh') !== 'en';
  function square() {                       // the enlarged demo fills the whole square of four
    const rr = root.getBoundingClientRect(), g = grid.getBoundingClientRect();
    return { x: g.left - rr.left, y: g.top - rr.top, w: g.width, h: g.height };
  }
  // where everything is, read between motions only: nothing asks the browser for a layout while one runs
  function measure() {
    const rr = root.getBoundingClientRect();
    for (const s of stages) { const c = s.card.getBoundingClientRect(); s.at = { x: c.left - rr.left, y: c.top - rr.top, w: c.width, h: c.height }; }
    const bottom = el => { const b = el.getBoundingClientRect().top; return Math.max(...[...el.querySelectorAll('h3, p, .demo__zoom, .demo__close')].map(x => x.getBoundingClientRect().bottom - b)); };
    for (const s of stages) s.head = bottom(s.card);          // the words' lower edge: the drawing starts under it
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
      if (!view.k) { size(); measure(); }
      grid.classList.add('is-behind', 'is-under');
      stages.forEach(q => q.card.classList.remove('is-back'));
    } else grid.classList.remove('is-behind');
    labels();
    view.t0 = performance.now(); view.dur = motion.matches ? 0 : opening ? 460 : 360; view.busy = true; view.snap = false; view.frame = 0;
    step(view.t0);                            // in place before the next paint, at the start of the motion
    if (opening) closeBtn.focus({ preventScroll: true });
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
      if (top < navH || top > innerHeight * 0.3) scrollBy({ top: top - navH - 16, behavior: motion.matches ? 'auto' : 'smooth' });
    };
    c.addEventListener('click', toggle);
    c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  });
  pop.addEventListener('click', e => {
    if (view.open && !view.kTo && !closeBtn.contains(e.target)) go(view.open, true);
    else close();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.addEventListener('i18n:changed', () => {
    labels();
    if (view.open) {
      const title = view.open.card.querySelector('h3').textContent;
      pop.setAttribute('aria-label', title);
      pop.querySelector('h3').textContent = title;
      pop.querySelector('p').textContent = view.open.card.querySelector('p')?.textContent || '';
    }
    kick();
  });
  labels();

  let raf = 0, last = 0, elapsed = 0, visible = false, dirty = true;
  function tick(now) {
    raf = 0;
    const playing = !motion.matches && frozen === null;
    if (dirty || view.busy || now - last >= (coarse ? 33 : 25)) {
      if (playing && last) elapsed += (now - last) / 1000;
      last = now; dirty = false;
      step(now);
      draw(elapsed);
      if (!root.classList.contains('is-live')) root.classList.add('is-live');
    }
    if (playing || view.busy) raf = requestAnimationFrame(tick);
  }
  function kick() {
    dirty = true;
    if (visible && !document.hidden && !raf) raf = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(raf);
    raf = last = 0;
    kick();
  }
  new ResizeObserver(() => { resize(); kick(); }).observe(root);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }).observe(root);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  document.fonts.ready.then(kick);
  resize();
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
