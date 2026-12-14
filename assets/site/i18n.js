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
    menu18650: '7.4 V in series',
    langBtn: '中文',
    langAria: '切換為中文',
    menu: 'Menu',
    submenu: 'Open the parts menu',
    cta: 'View the 3D model',
    cta2: 'See the parts list',
    kind: 'A quadruped spider robot on ESP32-S3',
    down: 'Scroll down to the 3D model',
    lead: 'Four legs and 12 SG90 servos, driven by an ESP32-S3 through a PCA9685 board and powered by two 18650 cells. Every frame part is 3D printed.',
    pause: 'Pause animation',
    play: 'Play animation',
    modelH: 'The robot in 3D. <span class="muted">Drag to turn it, scroll to zoom, or look at one part at a time.</span>',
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
    demoH: 'Four motions. <span class="muted">Power-on, standing up and sitting down, walking on the spot and walking a square.</span>',
    dReboot: 'Power comes on and the four legs unfold one after another',
    dStand: 'Stands up tall and sits back down',
    dWalk: 'A trot: diagonal legs step as a pair',
    dLoop: 'Walks a side, turns 90° on the spot, goes round',
    partsH: 'The four main parts. <span class="muted">One controller, one driver board, 12 servos and the battery.</span>',
    espP: 'The main board: it works out the gait, turns joint angles into PWM pulse widths and sets them on the PCA9685 over I²C. Dual core up to 240 MHz, with Wi-Fi and Bluetooth 5 LE.',
    pcaP: 'A 16-channel, 12-bit PWM driver. Twelve of its channels drive the servos, and the ESP32-S3 needs only two I²C wires to reach it.',
    sgP: '9 g micro servos, three on every leg, turning the hip, the upper leg and the lower leg through about 180°.',
    batH: '18650 cells × 2',
    batP: 'Two cells in series make 7.4 V; a buck converter brings it down to power the servos and the boards. Each cell is 18 × 65 mm.',
    wiringH: 'How it is wired. <span class="muted">One I²C bus runs to the driver board, which splits it into 12 PWM lines.</span>',
    wI2c: 'SDA and SCL run from the ESP32-S3 to the PCA9685, which makes the 12 servo signals.',
    wPwm: 'Each leg takes three channels, 12 for the four legs, with the servo signal at 50 Hz.',
    wPowK: 'Power',
    wPow: 'Two 18650 cells in series (7.4 V) go through a buck converter to the PCA9685’s V+ terminal, which feeds the servos. Every board shares one ground.',
    closeH: 'See the robot from every side',
    closeP: 'The frame is Regis Hsu’s open quadruped design from Thingiverse, released under the GPL.',
    lede: 'A 3D-printed quadruped robot on ESP32-S3.',
    fModel: '3D viewer',
    fParts: 'Part specs',
    fWiring: 'I²C and PWM',
    fSrc: 'Original design',
    gpl: 'Frame design by regishsu, GPL',
    credits: 'Design and library credits',
    altHero: 'A close-up of one Spider Robot leg: the servo horn at the knee, the curved lower-leg struts and a blue SG90 servo',
    altIso: 'The assembled quadruped robot in 3D, seen from the front left',
    altEsp: 'The ESP32-S3-DevKitC-1 board',
    altPca: 'The PCA9685 16-channel servo driver board',
    altSg90: 'An SG90 micro servo with its three-wire lead',
    alt18650: 'An 18650 lithium-ion cell',
    altTop: 'The robot from above: the PCA9685 in the middle of the body and the servo leads running to the four legs',
    altSide: 'Spider Robot from the side: the SG90 servos on the legs and the green feet',
    title: 'Spider Robot: a quadruped spider robot on ESP32-S3',
    desc: 'A 3D-printed quadruped with 12 SG90 servos, a PCA9685 driver and two 18650 cells, with a 3D model you can turn and notes on every part.',
  };
  const ZH_EXTRA = { pause: '暫停動畫', play: '播放動畫', submenu: '展開材料選單', loading: '模型載入中', loaded: '正在顯示：', failed: '模型沒有載入成功，請再試一次。' };
  const HTML_KEYS = new Set(['modelH', 'demoH', 'partsH', 'wiringH']);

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
      if (asHTML) el.innerHTML = v; else el.textContent = v;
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
