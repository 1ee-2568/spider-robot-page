/*
  i18n.js: Chinese (the page's own text) and English.
  Loaded as a classic script at the end of <body>, so it runs before the module scripts (motion.js splits
  the hero's h1 for its entrance; the words must be final by then).
  Every element with data-i18n="key" takes EN[key] in English and gets its Chinese back from the page.
  Plain keys go through textContent; keys in HTML_KEYS (headings with a grey half) through innerHTML.
  data-i18n-aria / data-i18n-alt do the same for aria-label and alt. The choice is kept in localStorage;
  ?lang=en or ?lang=zh in the address sets it too.
*/
(function () {
  const EN = {
    skip: 'Skip to content',
    navLabel: 'Main',
    navModel: 'Model',
    navParts: 'Parts',
    navWiring: 'Wiring',
    menuEsp: 'Main board, works out the gait',
    menuPca: '16-channel PWM driver',
    menuSg90: 'Three on every leg',
    menuMpu: 'Sends back live motion data',
    menu18650: '7.4 V in series',
    menuBuck: 'Steps down to 5 V',
    langBtn: '中文',
    langAria: '切換為中文',
    menu: 'Menu',
    submenu: 'Open the parts menu',
    cta: 'View the 3D model',
    navCta: 'Other projects',
    cta2: 'See the parts list',
    pjTens: 'TENS - wiring test log',
    pjTensP: 'An NE555 pulse oscillator on a breadboard',
    pjRobotP: 'A quadruped spider robot on ESP32',
    kind: 'A quadruped spider robot on ESP32',
    down: 'Scroll down to the 3D model',
    lead: 'Four legs and 12 SG90 servos, driven by an ESP32 through a PCA9685 board and powered by two 18650 cells through a Mini560 buck converter. Every frame part is 3D printed.',
    pause: 'Pause animation',
    play: 'Play animation',
    modelH: '3D model<span class="muted">Drag to turn, pick a part</span>',
    viewerLabel: '3D viewer: arrow keys turn the model, plus and minus zoom',
    pickLabel: 'Choose a model',
    pWhole: 'Whole robot',
    pBodyU: 'Top plate',
    pBodyD: 'Bottom plate',
    pCoxa: 'Hip',
    pFemur: 'Upper leg',
    pTibia: 'Lower leg',
    pHold: 'Servo holder',
    walk: 'Walk',
    reset: 'Reset view',
    loading: 'Loading the model',
    loaded: 'Showing: ',
    failed: 'The model did not load. Try again.',
    demoH: 'Motions<span class="muted">Played the way the firmware runs them</span>',
    dReload: 'Folds home: front pair first, then the rear',
    dStand: 'One leg at a time, then front and rear rise',
    dWalk: 'One leg in the air at a time',
    dLoop: 'A slow 45° turn, then walk on',
    partsH: 'Main parts<span class="muted"><span>Controller · Driver · Servos<span class="sum-sep"> · </span>Sensor · Buck · Battery</span></span>',
    espP: 'The main board works out the gait and sends servo pulse widths to the PCA9685 over I²C. Dual core, up to 240 MHz, with Wi-⁠Fi and Bluetooth 4.2.',
    pcaP: 'A 16-channel, 12-bit PWM driver. Twelve of its channels drive the servos, and the ESP32 needs only two I²C wires to reach it.',
    sgP: '9 g micro servos, three on every leg, turning the hip, the upper leg and the lower leg through about 180°.',
    mpuP: 'A six-axis sensor board (GY-521) that reads acceleration and rotation, and sends the real robot’s data to the ESP32 over the same I²C wires.',
    batH: '18650 cells × 2',
    batP: 'Two cells in series make 7.4 V and power the whole robot. Each cell is 18 × 65 mm.',
    buckP: 'A buck converter that turns the 7.4 V of the cells into a steady 5 V, up to 5 A, for the servos, the ESP32 and the MPU6050.',
    wiringH: 'Wiring<span class="muted">I²C links the driver and the sensor, 12 PWM lines move the servos</span>',
    wI2c: 'GPIO21 (SDA) and GPIO22 (SCL) on the ESP32 run to both the PCA9685 (0x40) and the MPU6050 (0x68).',
    wPwm: 'Three channels a leg, 12 in all; pulses of 600–2300 µs cover 0–180°.',
    wPowK: 'Power',
    wPow: 'Two 18650 cells in series (7.4 V), stepped down to 5 V by the Mini560, power the servos, the ESP32 and the MPU6050. All grounds are joined.',
    wImu: 'The MPU6050 (GY-521) measures tilt and acceleration; AD0 to ground sets address 0x68; XDA, XCL and INT stay open.',
    wWire: 'SG90 lead colours', wBrown: 'brown = GND', wRed: 'red = V+', wOrange: 'orange = signal',
    simCtaT: 'Simulation<span class="muted">balance, gait and tilt</span>',
    simCtaS1: 'CoM behind the hips', simCtaS2: 'CoM margin with a foot up', simCtaS3: 'Worst tilt, new gait',
    navLog: 'Logs', logK: 'On the robot', logH: 'Walk logs: the robot next to the simulation',
    logLib: 'Logs on this site', logEmpty: 'No logs from the robot yet. Download the CSV after a walk and put it in sim/logs/; it shows here.',
    logDrop: 'Drop a CSV here, or click to choose one', logDropS: 'walk_date_time.csv · read in your browser, sent nowhere',
    logHow1: 'After a walk, on the robot’s page: Settings → Download CSV, or open 192.168.4.1/log.csv. The log lives in memory and is lost at power-off, so download it first.',
    logHow2: 'Put walk_date_time.csv into the site’s sim/logs/ folder.',
    logHow3: 'Run python tools/sim/add_logs.py to update the list, then deploy.',
    simCtaK: 'Simulation', simCtaH: 'Balance, gait and tilt',
    simCtaP: 'The centre of mass worked out on a 393 g model, a gait that shifts its weight before each step, and how far four walks tilt; the robot’s own walk logs are there too.',
    simCta: 'See the simulation',
    simBack: '← Back to Spider Robot', simLede: 'Simulated; not yet measured on the robot.',
    navCom: 'Balance', navGait: 'Gait', navRes: 'Results', navCtl: 'PID and RL',
    fCom: 'Where and how sure', fGait: 'Shift, then lift', fRes: 'Four walks', fBack: 'The robot', pjRobotP: 'An ESP32 quadruped spider robot',
    simH: 'Simulation<span class="muted">balance, gait and tilt</span>',
    navSim: 'Simulation',
    altCom: 'The robot model standing, its centre of mass marked in the middle of the body',
    simComK: 'Centre of mass',
    simComH: 'In the middle of the body, 1.7 mm towards the back',
    simPos: 'Where', simErr: 'Possible error (95%)',
    simFB: 'Front–back', simFBv: '1.7 mm behind the hip centre',
    simLR: 'Left–right', simLRv: '0.3 mm to the left',
    simUD: 'Height', simUDv: '41 mm off the ground',
    simKg: 'Weight', simKgv: '393 g (weighed)',
    simMassN: 'The two 18650 cells sit in a holder right under the boards, in the middle of the body, so they pull the centre nowhere.',
    simHowK: 'Method',
    simHow: 'The printed parts, 12 servos and boards were put together in Blender in the standing pose (knee 144° / 31°, tip 143° / 37°). Part positions were measured off a top photo, the 71 mm between hip screws as the scale; 393 g less the parts leaves 113 g of print. Each part was integrated for its centre and inertia, then summed.',
    simChkK: 'Check',
    simChk: 'The print is 103 cm³, so 1.09 g/cm³; solid PLA is 1.24, and a part not printed full comes lower, so that fits. The same data run through MuJoCo puts the centre within 0.1 mm.',
    simErrK: 'Error',
    simErrP: 'Part weights off by 5–30% and the cells off by 5 mm, worked out again 20,000 times. The cells are the biggest unknown: 10 mm out moves the centre about 2.7 mm.',
    simTryK: 'Try it',
    simTry: 'Balance the body on a pen: the point should be just behind the hip centre.',
    simGap: 'CoM to the triangle edge',
    simT1: 'Shift 0.5 s', simT2: 'Lift, swing, set down 0.9 s', simT3: 'Wait',
    simOrder: 'Lift order',
    simGaitK: 'Gait',
    simGaitH: 'Slowing down is not enough: shift the weight, then lift',
    simGaitP: 'With one foot up, the body stands on the other three, and the centre of mass must stay inside their triangle or it tips. The original gait already has it outside when D and C lift; the new one moves the body over while all four feet are down, keeping 16 mm at every step.',
    simGaitN: 'Played from the foot positions gait_plan.py works out; the view follows the body. The triangle is the three feet standing, dashed while the body shifts. Each cycle moves 40 mm in about 6.4 s.',
    simResK: 'Results',
    simResH: 'The 393 g model: the new gait tilts 1° at most, but walks slower',
    simAxis: 'Which tilt', simPitch: 'Pitch', simRoll: 'Roll',
    simChartN: 'Standard conditions, 8 s of the run; the closer to 0°, the steadier. The original gait tips back about 12° every time a rear foot lifts.',
    simTabCap: 'Average of 20 random runs: weight, centre of mass, friction, servo strength, delay and fitting errors all differ; 27 s on the flat. The best in each row is lit.',
    simTabN: 'The new gait gets there without PID or RL; with the centre of mass 7.5 mm wrong it still tilts under 1°. None of the four walks fell over. These are simulated, not yet measured on the robot.',
    simCtlK: 'PID and RL',
    simCtlH: 'Two ways to correct the pose from the MPU6050',
    simPid: 'Corrects once it tilts. The MPU6050 gives roll and pitch, worked out every 20 ms: correction = P × error + I × error built up + D × rate of tilt, added to the knees, one side up, the other down.',
    simLim: 'Limit',
    simPidN: 'It cannot know which foot lifts next, only catch the tilt after it starts, so it softens it: the worst pitch goes from 12.4° to 8.7°.',
    simRl: 'Knows where in the step it will tip, and sets the pose first. A small neural network reads 20 inputs (tilt, rates, gait phase, its own corrections) and gives a correction for each of the 12 joints, added to the original gait.',
    simNet: 'Network', simParams: 'Parameters', simSteps: 'Practice', simStepsV: '6 million steps',
    simRlN: 'Every run changes weight, centre of mass, friction, servo delay, fitting errors and slope at random: 33 hours of walking. The ESP32 only runs the trained network; it does not learn on the robot.',
    closeH: 'See it from every side',
    closeP: 'The frame is Regis Hsu’s open quadruped design from Thingiverse, released under the GPL.',
    lede: 'A 3D-printed quadruped robot on ESP32.',
    fModel: '3D viewer',
    fParts: 'Part specs',
    fWiring: 'I²C and PWM',
    fSrc: 'Original design',
    gpl: 'Frame design by regishsu, GPL',
    credits: 'Design and library credits',
    altHero: 'A close-up of one Spider Robot leg: the servo horn at the knee, the curved lower-leg struts and a blue SG90 servo',
    altIso: 'The assembled quadruped robot in 3D, seen from the front left',
    altEsp: 'The ESP32 development board',
    altPca: 'The PCA9685 16-channel servo driver board',
    altSg90: 'An SG90 micro servo with its three-wire lead',
    altMpu: 'The MPU6050 (GY-521) six-axis sensor board',
    alt18650: 'An 18650 lithium-ion cell',
    altBuck: 'The Mini560 buck converter board',
    altTop: 'The robot from above: the PCA9685 in the middle of the body and the servo leads running to the four legs',
    altSide: 'Spider Robot from the side: the SG90 servos on the legs and the green feet',
    title: 'Spider Robot: a quadruped spider robot on ESP32',
    desc: 'A 3D-printed quadruped with 12 SG90 servos, a PCA9685 driver and two 18650 cells, with a 3D model you can turn and notes on every part.',
  };
  // another page adds or overrides words: window.I18N_PAGE = { en: {...}, html: ['keyWithMarkup'] }
  const PAGE = window.I18N_PAGE || {};
  Object.assign(EN, PAGE.en || {});
  const ZH_EXTRA = { pause: '暫停動畫', play: '播放動畫', submenu: '展開材料選單', loading: '模型載入中', loaded: '正在顯示：', failed: '模型沒有載入成功，請再試一次。' };
  const HTML_KEYS = new Set(['modelH', 'demoH', 'partsH', 'wiringH', 'simH', 'simCtaT', ...(PAGE.html || [])]);

  const html = document.documentElement;
  const ZH = { title: document.title, desc: '' };
  const KEY = 'spider-robot-lang';

  const lang = () => (html.dataset.lang === 'en' ? 'en' : 'zh');
  const t = k => (lang() === 'en' ? EN[k] : ZH_EXTRA[k]);

  function pick() {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'zh') return q;
    try { return localStorage.getItem(KEY) || 'zh'; } catch { return 'zh'; }
  }

  // the hero's pause button names what a click does next
  function pauseLabels() {
    document.querySelectorAll('[data-code-pause]').forEach(b => {
      b.setAttribute('aria-label', t(b.getAttribute('aria-pressed') === 'true' ? 'play' : 'pause'));
    });
  }
  // system.js adds a submenu button on phones with an English label of its own
  function kitLabels() {
    document.querySelectorAll('.nav__expand').forEach(b => b.setAttribute('aria-label', t('submenu')));
  }

  function apply(next) {
    html.dataset.lang = next;
    html.lang = next === 'en' ? 'en' : 'zh-Hant';
    const en = next === 'en';
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const k = el.dataset.i18n, asHTML = HTML_KEYS.has(k);
      if (!('zh' in el.dataset)) el.dataset.zh = asHTML ? el.innerHTML : el.textContent;
      const v = en && EN[k] != null ? EN[k] : el.dataset.zh;
      // a pinned step keeps its lines in a span of their own (pinned-chapters): the words go in there, or the step cannot close
      const box = el.querySelector(':scope > .mo-pc__p-in') || el;
      if (asHTML) box.innerHTML = v; else box.textContent = v;
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
      if (!('zhAria' in el.dataset)) el.dataset.zhAria = el.getAttribute('aria-label') || '';
      el.setAttribute('aria-label', en ? EN[el.dataset.i18nAria] : el.dataset.zhAria);
    });
    document.querySelectorAll('[data-i18n-alt]').forEach(el => {
      if (!('zhAlt' in el.dataset)) el.dataset.zhAlt = el.getAttribute('alt') || '';
      el.setAttribute('alt', en ? EN[el.dataset.i18nAlt] : el.dataset.zhAlt);
    });
    pauseLabels();
    kitLabels();
    const meta = document.querySelector('meta[name="description"]');
    if (meta) { if (!ZH.desc) ZH.desc = meta.content; meta.content = en ? EN.desc : ZH.desc; }
    document.title = en ? EN.title : ZH.title;
    document.dispatchEvent(new CustomEvent('i18n:changed', { detail: { lang: next } }));
  }

  // for other scripts: window.i18n.t('loading')
  window.i18n = { t, lang };

  function init() {
    apply(pick());
    document.querySelectorAll('[data-lang-toggle]').forEach(b => b.addEventListener('click', () => {
      const next = lang() === 'en' ? 'zh' : 'en';
      try { localStorage.setItem(KEY, next); } catch {}
      apply(next);
    }));
    document.addEventListener('i18n:pause', pauseLabels);
    // the kit's phone submenu button is added after load
    window.addEventListener('load', kitLabels);
  }

  if (document.querySelector('[data-i18n]')) init();
  else document.addEventListener('DOMContentLoaded', init);
})();
