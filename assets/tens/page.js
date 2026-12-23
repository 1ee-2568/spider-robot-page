/* page.js: what the TENS page tells the shared scripts (a classic script, before i18n.js and hero-ascii.js) */
window.HERO_ASCII = {
  recolor: false,
  accent: [34, 211, 197],
  colors: [
    { hue: [24, 190, 180], deep: [8, 84, 84], lit: [64, 236, 220] },      // jumper wires
    { hue: [200, 160, 105], deep: [104, 74, 44], lit: [240, 200, 140] },  // resistor bodies, gold
    { hue: [120, 152, 158], deep: [34, 62, 68], lit: [132, 170, 176] },    // the board, dimmed (tools/tens/grade_hero.py)
    { hue: [30, 38, 40], deep: [18, 28, 31], lit: [84, 108, 112] },       // the 555's black body
    { hue: [190, 45, 40], deep: [104, 28, 26], lit: [244, 104, 84] },     // red bands and the + lead
  ],
  code: [
    'NE555 astable: pins 2 + 6 -> C1, pin 7 -> R1 / R2, pin 3 -> OUT',
    'f = 1 / (0.693 * (R1 + 2 * R2) * C1) = 90.1 Hz',
    't_high = 0.693 * (R1 + R2) * C1 = 5.66 ms',
    't_low = 0.693 * R2 * C1 = 5.44 ms',
    'R1 = 6.8k   R2 = 100k + 62k + 5k = 167k   C1 = 47 nF (473)',
    'VCC = 9 V   threshold 2/3 VCC = 6 V   trigger 1/3 VCC = 3 V',
    'pin 1 GND | 2 TRIG | 3 OUT | 4 RESET | 5 CONT | 6 THRES | 7 DISCH | 8 VCC',
    'C2 = 10 nF (103)  pin 5 -> GND',
    'duty = (R1 + R2) / (R1 + 2 * R2) = 51 %',
    'OUT -> R3 1k -> LED -> GND   scope: pin 3 to GND',
  ],
};
window.I18N_PAGE = { html: ['recH'], en: {
  navRec: 'Log', h1b: 'Wiring test log', kind: 'An NE555 pulse oscillator', cta2: 'See the wiring',
  lead: 'One NE555, five resistors and two capacitors on a breadboard make a square wave of about 90 Hz, powered by a 9 V battery.',
  menuIc: 'The timer that makes the pulses', menuRes: 'Set the frequency and the LED current', menuCap: 'Timing, and a steady pin 5', menuBat: 'Powers the circuit',
  pAll: 'Whole build', pBoard: 'Breadboard', pRes: 'Resistors', pCap: 'Capacitors', pBat: 'Battery',
  demoH: 'In motion -<span class="muted">One cycle, slowed about 400 times</span>',
  dCharge: 'Through R1 and R2 into C1', dDis: 'C1 through R2 to pin 7; white: supply via R1', dOut: 'Pin 3 high, LED on', dScope: 'Capacitor voltage and pin 3',
  modelH: '3D model -<span class="muted">Drag to turn, pick a part</span>',
  partsH: 'Main parts -<span class="muted">Timer, R and C, LED, battery</span>',
  icP: 'A timer IC wired as an astable oscillator: the capacitor swings between 3 V and 6 V and pin 3 follows with a square wave.',
  resH: 'Resistors × 5', resP: 'R1 is 6.8 kΩ; R2 is 100 k, 62 k and 5 k in series, 167 kΩ. Together they set the frequency. R3, 1 kΩ, limits the LED current.',
  capH: 'Capacitors × 2', capP: 'C1 is marked 473, 47 nF, and does the timing. C2 is marked 103, 10 nF, and steadies the voltage at pin 5.',
  ledP: 'Lights while pin 3 is high, with the 1 kΩ R3 in series. It blinks about 90 times a second, so the eye sees it as always on.', altLed: 'Two clear LEDs',
  batH: '9 V battery', batP: 'One 6F22 block battery, clipped to the power rails on the two sides of the breadboard.',
  wiringH: 'Wiring -<span class="muted">C1 charges and drains, pin 3 makes the square wave</span>',
  wOscK: 'Timing', wOsc: 'Pins 2 and 6 together watch the voltage on C1: at 6 V it drains through pin 7, at 3 V it charges again.',
  wOutK: 'Output', wOut: 'Pin 3 lights the LED through R3; the oscilloscope reads the same point.',
  wPowK: 'Power', wPow: '9 V goes to pins 8 and 4, pin 1 to ground; every ground point is joined.',
  wSafeK: 'Safety', wSafe: 'This is a circuit test. The output goes to the LED and the oscilloscope only, never to a person.',
  scopeW: 'Scope',
  recH: 'Build log -<span class="muted">The real breadboard and its frequency</span>',
  rCalcK: 'Calculated', rCalc: '1 ÷ (0.693 × (R1 + 2R2) × C1), high for 51% of the time',
  rVidK: 'Measured in the reference video', rVid: 'The same timing values, video by', rDiffK: 'Difference', rDiff: 'Within the usual tolerance of resistors and capacitors',
  closeH: 'See the board from every side', closeP: 'The schematic is rebuilt from the part values in the reference video; the 3D model follows the schematic and the photo.',
  lede: 'An NE555 wiring test on a breadboard.', fWiring: 'Schematic', fRec: 'Build log', fSrc: 'Reference video', fOther: 'Other projects', legal: 'A circuit test log, not a medical device',
  altHero: 'A close-up of the NE555 and jumper wires on the breadboard', altIso: 'The breadboard, NE555 and 9 V battery in 3D',
  altIc: 'An NE555 timer in an 8-pin DIP package', altRes: 'Five colour-banded resistors, left to right 6.8k, 100k, 62k, 5k and 1k ohms', altCap: 'Two small capacitors', altBat: 'A 9 V battery with its clip',
  altSchem: 'NE555 astable schematic: R1, R2 and C1 set the timing, pin 3 feeds the LED and the oscilloscope',
  altPhoto: 'The finished breadboard: blue jumper wires, banded resistors, the NE555 and the battery clip', altSide: 'A low view across the breadboard',
  title: 'TENS - wiring test log: an NE555 pulse oscillator', desc: 'An NE555 pulse oscillator on a breadboard: a 3D model to turn, its charge cycle in motion, part values, the schematic and the build log.',
} };
