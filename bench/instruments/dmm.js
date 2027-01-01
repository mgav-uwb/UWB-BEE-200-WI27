// B EE 200 virtual bench: front panel of a 4 1/2 digit bench digital multimeter (DMM), 19999 counts.
//
//   const dmm = createDmm(element, { onChange, noise = true, seed });
//
// The panel holds no circuit knowledge. The host asks input() what the meter's jacks look like to the
// circuit, solves, and hands the result to show().
//
//   input()        { kind: 'volt', r } | { kind: 'amp', r, jack: 'mA' | '10A', blown? } |
//                  { kind: 'ohm', itest } | { kind: 'cont', itest }
//                  The jack the red lead is in decides the electrical path, not the function key.
//   jacks()        { red: 'V' | 'mA' | '10A', black: 'COM' }
//   needs()        { ac }  true: the host must supply a waveform ({ samples, dt })
//   show(reading)  { dc } (volts at V, amperes at mA or 10 A), { samples, dt } or { r } (ohms)
//   fuse()         { blown };  blow() is called by the host above 400 mA;  replaceFuse() restores it
//   state()        what the panel shows (function, range, annunciators, value), for tutorials and tests
//   destroy()      stop the update timer and the beeper
//
// Samples should span at least two periods (five or more is better) with 100 or more points per period.
//
// Modelled numbers, typical of this class of meter (not of one product):
//   accuracy  +/-(percent of reading + counts), a fixed offset per range drawn once inside that bound,
//             plus one count of flicker.  See ACCURACY below.
//   burden    mA jack 1.0 ohm (fuse and shunt) on all mA ranges; 10 A jack 0.01 ohm
//   ohms      test current 1 mA (200 ohm, 2 kohm), 100 uA (20 k), 10 uA (200 k), 1 uA (2 M), 0.1 uA (20 M)
//   voltage   input resistance 10 Mohm on DC and AC ranges
//   AC        true RMS, AC coupled, second-order roll-off with -3 dB at 200 kHz
//   continuity beeps below 30 ohm

const BURDEN = { mA: 1.0, '10A': 0.01 };
const INPUT_RESISTANCE = 10e6;
const FUSE_RATING = 0.4;
const CONT_THRESHOLD = 30;
const BANDWIDTH = 200e3;
const UPDATE_MS = 333;

// One range: `res` is the value of one count in base units, `counts` the largest reading,
// `scale` and `dec` turn base units into the displayed number.
function range(name, unit, scale, dec, counts, extra = {}) {
  return { name, unit, scale, dec, counts, res: scale * Math.pow(10, -dec), ...extra };
}

const VOLT_RANGES = [
  range('200 mV', 'mV', 1e-3, 2, 19999),
  range('2 V', 'V', 1, 4, 19999),
  range('20 V', 'V', 1, 3, 19999),
  range('200 V', 'V', 1, 2, 19999),
];
const RANGES = {
  dcv: [...VOLT_RANGES, range('1000 V', 'V', 1, 1, 10000)],
  acv: [...VOLT_RANGES, range('750 V', 'V', 1, 1, 7500)],
  mA: [
    range('2 mA', 'mA', 1e-3, 4, 19999),
    range('20 mA', 'mA', 1e-3, 3, 19999),
    range('200 mA', 'mA', 1e-3, 2, 19999),
    range('400 mA', 'mA', 1e-3, 1, 4000),
  ],
  '10A': [
    range('2 A', 'A', 1, 4, 19999),
    range('10 A', 'A', 1, 3, 10000),
  ],
  ohm: [
    range('200 Ω', 'Ω', 1, 2, 19999, { itest: 1e-3 }),
    range('2 kΩ', 'kΩ', 1e3, 4, 19999, { itest: 1e-3 }),
    range('20 kΩ', 'kΩ', 1e3, 3, 19999, { itest: 1e-4 }),
    range('200 kΩ', 'kΩ', 1e3, 2, 19999, { itest: 1e-5 }),
    range('2 MΩ', 'MΩ', 1e6, 4, 19999, { itest: 1e-6 }),
    range('20 MΩ', 'MΩ', 1e6, 3, 19999, { itest: 1e-7 }),
  ],
  cont: [range('200 Ω', 'Ω', 1, 2, 19999, { itest: 1e-3 })],
  freq: [
    range('200 Hz', 'Hz', 1, 2, 19999),
    range('2 kHz', 'kHz', 1e3, 4, 19999),
    range('20 kHz', 'kHz', 1e3, 3, 19999),
    range('200 kHz', 'kHz', 1e3, 2, 19999),
    range('1 MHz', 'kHz', 1e3, 1, 10000),
  ],
};

// [percent of reading, counts]; one pair for all ranges, or one pair per range.
export const ACCURACY = {
  dcv: [0.05, 3],
  acv: [0.5, 30],
  dcimA: [0.2, 5],
  dci10A: [0.5, 10],
  acimA: [0.8, 30],
  aci10A: [1.0, 30],
  ohm: [[0.1, 8], [0.08, 4], [0.08, 4], [0.08, 4], [0.15, 4], [0.8, 5]],
  cont: [0.1, 8],
  freq: [0.01, 2],
};

const FUNCTIONS = [
  { id: 'dcv', key: 'DC V', name: 'DC voltage' },
  { id: 'acv', key: 'AC V', name: 'AC voltage' },
  { id: 'dci', key: 'DC I', name: 'DC current' },
  { id: 'aci', key: 'AC I', name: 'AC current' },
  { id: 'ohm', key: 'Ω', name: 'Resistance' },
  { id: 'cont', key: '•)))', name: 'Continuity' },
  { id: 'freq', key: 'Hz', name: 'Frequency' },
];

// Seeded pseudo-random numbers in [0, 1) (mulberry32).
function randomFrom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Second-order Butterworth low-pass at the meter bandwidth, run twice so the start-up transient of a
// periodic record has died out. Coarsely sampled records cannot hold such frequencies and pass as is.
function bandLimit(x, dt) {
  const fs = 1 / dt;
  if (fs < 4 * BANDWIDTH) return x;
  const k = Math.tan(Math.PI * BANDWIDTH / fs);
  const norm = 1 / (1 + Math.SQRT2 * k + k * k);
  const b0 = k * k * norm, b1 = 2 * b0, b2 = b0;
  const a1 = 2 * (k * k - 1) * norm, a2 = (1 - Math.SQRT2 * k + k * k) * norm;
  const y = new Float64Array(x.length);
  let x1 = x[0], x2 = x[0], y1 = x[0], y2 = x[0];
  for (let pass = 0; pass < 2; pass++) {
    for (let n = 0; n < x.length; n++) {
      const out = b0 * x[n] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[n]; y2 = y1; y1 = out;
      y[n] = out;
    }
  }
  return y;
}

// Rising crossings of the middle level, in fractional sample numbers, with hysteresis against noise.
function risingCrossings(x) {
  let lo = Infinity, hi = -Infinity;
  for (const v of x) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const mid = (lo + hi) / 2, arm = mid - 0.1 * (hi - lo);
  const found = [];
  let armed = false;
  for (let n = 0; n < x.length; n++) {
    if (x[n] < arm) armed = true;
    else if (armed && x[n] >= mid) {
      found.push(n - 1 + (mid - x[n - 1]) / (x[n] - x[n - 1]));
      armed = false;
    }
  }
  return { found, span: hi - lo };
}

// Average of f over sample numbers a to b (fractional), trapezoidal with linear interpolation.
function averageOver(x, a, b, f) {
  const at = (p) => {
    const i = Math.min(Math.floor(p), x.length - 2);
    return x[i] + (x[i + 1] - x[i]) * (p - i);
  };
  let sum = 0, p = a;
  while (p < b - 1e-9) {
    const q = Math.min(Math.floor(p + 1e-9) + 1, b);
    sum += (f(at(p)) + f(at(q))) / 2 * (q - p);
    p = q;
  }
  return sum / (b - a);
}

// Mean, AC-coupled true RMS and frequency of a record, over a whole number of periods when it has one.
export function measureWave(samples, dt) {
  if (!samples || samples.length < 2) return { mean: 0, acRms: 0, freq: 0 };
  const x = bandLimit(samples, dt);
  const { found, span } = risingCrossings(x);
  let a = 0, b = x.length - 1, freq = 0;
  if (found.length >= 2) {
    a = found[0];
    b = found[found.length - 1];
    freq = (found.length - 1) / ((b - a) * dt);
  }
  const mean = averageOver(x, a, b, (v) => v);
  const acRms = Math.sqrt(averageOver(x, a, b, (v) => (v - mean) * (v - mean)));
  // the counter needs a signal of some size
  return { mean, acRms, freq: span > 0.01 ? freq : 0 };
}

// Create an element with a class and text, and append it to `parent`.
function make(tag, cls, parent, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

export function createDmm(element, options = {}) {
  const onChange = options.onChange || (() => {});
  const noisy = options.noise !== false;
  const seed = options.seed !== undefined ? options.seed : Math.floor(Math.random() * 4294967296);
  const flickerSource = randomFrom(seed ^ 0x5bd1e995);

  let fn = 'dcv';
  let auto = true;
  let rangeIndex = 2;
  let red = 'V';
  let blown = false;
  let held = false;
  let rel = null;          // { ref, autoBefore }
  let minmax = null;       // { mode: 'max' | 'min', max, min, autoBefore }
  let muted = false;
  let latest = null;       // the last thing the host showed
  let shown = { text: '----', unit: 'V', value: NaN, overload: false };
  let beeping = false;
  let audio = null, tone = null;

  // The range list in force: current functions follow the jack the red lead is in.
  function ranges() {
    if (fn === 'dci' || fn === 'aci') return RANGES[red === '10A' ? '10A' : 'mA'];
    return RANGES[fn];
  }

  // The offset of this range: fraction of reading and counts, the same every time it is asked.
  function offsets() {
    const amps = fn === 'dci' || fn === 'aci';
    const key = amps ? fn + (red === '10A' ? '10A' : 'mA') : fn;
    const table = ACCURACY[key];
    const [pct, counts] = Array.isArray(table[0]) ? table[rangeIndex] : table;
    let h = seed;
    for (const c of key + rangeIndex) h = Math.imul(h ^ c.charCodeAt(0), 2654435761);
    const draw = randomFrom(h);
    return {
      gain: (draw() * 2 - 1) * 0.5 * pct / 100,
      counts: (draw() * 2 - 1) * 0.6 * Math.max(0, counts - 1),
    };
  }

  /* ───────── building the panel ───────── */

  element.textContent = '';
  const root = make('div', 'pb-case dmm-case', element);
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Digital multimeter front panel');
  const head = make('div', 'pb-head', root);
  make('span', 'pb-title', head, 'Digital Multimeter · 4½ digit');
  make('span', 'pb-sub', head, 'true RMS · 19999 counts');
  const body = make('div', 'dmm-body', root);
  const left = make('div', 'dmm-left', body);

  const screen = make('div', 'pb-display dmm-screen', left);
  const annRow = make('div', 'dmm-ann', screen);
  const ann = {};
  for (const [id, text] of [['dc', 'DC'], ['ac', 'AC'], ['auto', 'AUTO'], ['man', 'MAN'], ['hold', 'HOLD'],
    ['rel', 'REL'], ['max', 'MAX'], ['min', 'MIN'], ['cont', '•)))'], ['mute', 'MUTE']]) {
    ann[id] = make('span', 'dmm-flag', annRow, text);
  }
  const main = make('div', 'dmm-main', screen);
  const digits = make('span', 'dmm-digits', main);
  const unit = make('span', 'dmm-unit', main);
  const foot = make('div', 'dmm-foot', screen);
  const fnName = make('span', '', foot);
  const rangeName = make('span', '', foot);
  const live = make('div', 'pb-sr', screen);
  live.setAttribute('aria-live', 'polite');

  // A push key with a label and an accessible name.
  function key(parent, label, name, action, cls = '') {
    const b = make('button', 'pb-key ' + cls, parent, label);
    b.type = 'button';
    b.setAttribute('aria-label', name);
    b.title = name;
    b.addEventListener('click', action);
    return b;
  }

  const fnKeys = {};
  const fnRow = make('div', 'dmm-keys', left);
  for (const f of FUNCTIONS) fnKeys[f.id] = key(fnRow, f.key, f.name, () => setFunction(f.id));
  for (const id in fnKeys) fnKeys[id].dataset.fn = id;

  const rangeRow = make('div', 'dmm-keys', left);
  const autoKey = key(rangeRow, 'Auto', 'Auto range', setAuto, 'dmm-k-auto');
  key(rangeRow, '▲', 'Range up', () => stepRange(1), 'dmm-k-up');
  key(rangeRow, '▼', 'Range down', () => stepRange(-1), 'dmm-k-down');
  const holdKey = key(rangeRow, 'Hold', 'Hold the reading', toggleHold, 'dmm-k-hold');
  const relKey = key(rangeRow, 'Rel', 'Relative (null)', toggleRel, 'dmm-k-rel');
  const mmKey = key(rangeRow, 'Min/Max', 'Minimum and maximum', cycleMinMax, 'dmm-k-minmax');
  const muteKey = key(rangeRow, 'Beeper', 'Mute the continuity beeper', toggleMute, 'dmm-k-mute');

  const jackBox = make('div', 'dmm-jacks', body);
  make('div', 'dmm-jacks-title', jackBox, 'Inputs: click to move the red lead');
  const grid = make('div', 'dmm-jackgrid', jackBox);
  const jackKeys = {};

  // One input jack: a socket button with its printed legend.
  function jack(id, legend, note, colour, name) {
    const cell = make('div', 'dmm-jackcell', grid);
    make('span', 'dmm-legend', cell, legend);
    const b = make('button', 'dmm-jack dmm-jack-' + colour, cell);
    b.type = 'button';
    b.dataset.jack = id;
    b.title = name;
    make('span', 'dmm-hole', b);
    make('span', 'dmm-note', cell, note);
    jackKeys[id] = { button: b, name };
    b.addEventListener('click', () => plug(id));
  }
  jack('mA', 'mA', '400 mA max, fused', 'amp', 'Current jack, milliamperes, fused at 400 milliamperes');
  jack('V', 'V Ω Hz', '1000 V max', 'red', 'Voltage, resistance and frequency jack');
  jack('10A', '10 A', '10 A max', 'amp', 'Current jack, 10 amperes');
  jack('COM', 'COM', 'black lead', 'black', 'Common jack');

  /* ───────── keys ───────── */

  // Leave Hold, Rel and Min/Max: they belong to one function and one jack.
  function clearModes() {
    held = false;
    if (rel) auto = rel.autoBefore;
    if (minmax) auto = minmax.autoBefore;
    rel = null;
    minmax = null;
  }

  // Forget the old reading after a change that makes it meaningless, then tell the host.
  function restart() {
    latest = null;
    shown = { text: '----', unit: ranges()[rangeIndex].unit, value: NaN, overload: false };
    setBeep(false);
    paint();
    onChange();
  }

  function setFunction(id) {
    if (id === fn) return;
    clearModes();
    fn = id;
    auto = fn !== 'cont';
    rangeIndex = Math.min(2, ranges().length - 1);
    restart();
  }

  function plug(id) {
    if (id === 'COM' || id === red) return;
    clearModes();
    red = id;
    rangeIndex = Math.min(rangeIndex, ranges().length - 1);
    restart();
  }

  function setAuto() {
    if (ranges().length < 2) return;
    clearModes();
    auto = true;
    update();
    onChange();
  }

  function stepRange(dir) {
    if (ranges().length < 2) return;
    held = false;
    rel = null;
    minmax = null;
    auto = false;
    rangeIndex = Math.min(ranges().length - 1, Math.max(0, rangeIndex + dir));
    update();
    onChange();
  }

  function toggleHold() {
    held = !held;
    if (held) paint();
    else update();
  }

  // Rel stores the present reading and subtracts it from the ones that follow. It fixes the range.
  function toggleRel() {
    if (rel) {
      auto = rel.autoBefore;
      rel = null;
    } else {
      if (!isFinite(shown.value) || shown.overload || minmax) return;
      rel = { ref: shown.value, autoBefore: auto };
      auto = false;
    }
    held = false;
    update();
  }

  // Min/Max: first press shows the maximum, second the minimum, third returns to the live reading.
  function cycleMinMax() {
    if (!minmax) {
      minmax = { mode: 'max', max: -Infinity, min: Infinity, autoBefore: auto };
      auto = false;
    } else if (minmax.mode === 'max') {
      minmax.mode = 'min';
    } else {
      auto = minmax.autoBefore;
      minmax = null;
    }
    held = false;
    update();
  }

  function toggleMute() {
    muted = !muted;
    sound();
    paint();
  }

  /* ───────── measuring ───────── */

  // The measured quantity in base units, before the meter's own errors, or null when nothing fits.
  function quantity() {
    if (fn === 'ohm' || fn === 'cont') {
      if (red !== 'V') return Infinity;            // the test current leaves from V Ω, which is open
      return latest && latest.r !== undefined ? latest.r : null;
    }
    const current = fn === 'dci' || fn === 'aci';
    // a voltage function senses the V Ω jack, a current function the shunt behind the red lead's jack
    if (current !== (red !== 'V')) return 0;
    if (current && red === 'mA' && blown) return 0;
    if (!latest) return null;
    if (latest.samples) {
      const m = measureWave(latest.samples, latest.dt);
      if (fn === 'freq') return m.freq;
      return fn === 'acv' || fn === 'aci' ? m.acRms : m.mean;
    }
    if (latest.dc === undefined) return null;
    // a single number carries no alternating part
    return fn === 'dcv' || fn === 'dci' ? latest.dc : 0;
  }

  // Pick the range for a magnitude: up on overload, down below 90 % of the next lower full scale.
  function autorange(size) {
    const list = ranges();
    const before = rangeIndex;
    const counts = (i) => Math.round(size / list[i].res);
    while (rangeIndex < list.length - 1 && !(counts(rangeIndex) <= list[rangeIndex].counts)) rangeIndex++;
    while (rangeIndex > 0 && size < 0.9 * list[rangeIndex - 1].counts * list[rangeIndex - 1].res) rangeIndex--;
    // a new ohms range changes the test current, which the host has to apply
    if (before !== rangeIndex && (fn === 'ohm') && red === 'V') queueMicrotask(onChange);
  }

  // Take one reading from the latest input and put it on the display.
  function update() {
    if (held) { paint(); return; }
    const x = quantity();
    if (x === null) {
      shown = { text: '----', unit: ranges()[rangeIndex].unit, value: NaN, overload: false };
      setBeep(false);
      paint();
      return;
    }
    if (auto) autorange(Math.abs(x));
    const r = ranges()[rangeIndex];
    const dead = (fn === 'dci' || fn === 'aci') && red === 'mA' && blown;
    let value = x;
    if (noisy && isFinite(x) && !dead && !(fn === 'freq' && x === 0)) {
      const off = offsets();
      const u = flickerSource();
      const flicker = u < 0.25 ? -1 : u > 0.75 ? 1 : 0;
      value = x * (1 + off.gain) + (off.counts + flicker) * r.res;
      // an RMS value cannot be negative
      if (fn === 'acv' || fn === 'aci') value = Math.max(0, value);
    }
    setBeep(fn === 'cont' && isFinite(value) && Math.abs(value) < CONT_THRESHOLD);
    const over = !isFinite(value) || Math.round(Math.abs(value) / r.res) > r.counts;
    let result = value;
    if (rel && !over) result = value - rel.ref;
    if (minmax && !over) {
      minmax.max = Math.max(minmax.max, result);
      minmax.min = Math.min(minmax.min, result);
      result = minmax[minmax.mode];
    }
    if (over) {
      shown = { text: 'OL', unit: r.unit, value: Infinity, overload: true };
    } else {
      const counts = Math.round(result / r.res);
      const text = (counts < 0 ? '−' : '') + (Math.abs(counts) * Math.pow(10, -r.dec)).toFixed(r.dec);
      shown = { text, unit: r.unit, value: counts * r.res, overload: false };
    }
    paint();
  }

  /* ───────── beeper ───────── */

  // Browsers allow sound only after the user has touched the page.
  function unlockAudio() {
    if (!audio && (window.AudioContext || window.webkitAudioContext)) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audio && audio.state === 'suspended') audio.resume();
    sound();
  }
  root.addEventListener('pointerdown', unlockAudio);
  root.addEventListener('keydown', unlockAudio);

  // Start or stop the tone to match the beeper state.
  function sound() {
    const wanted = beeping && !muted && audio;
    if (wanted && !tone) {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.value = 2300;
      osc.type = 'square';
      gain.gain.value = 0.04;
      osc.connect(gain).connect(audio.destination);
      osc.start();
      tone = osc;
    } else if (!wanted && tone) {
      tone.stop();
      tone = null;
    }
  }

  function setBeep(on) {
    beeping = on;
    sound();
  }

  /* ───────── drawing ───────── */

  function paint() {
    const r = ranges()[rangeIndex];
    digits.textContent = shown.text;
    unit.textContent = fn === 'freq' ? shown.unit : shown.unit + (fn === 'acv' || fn === 'aci' ? ' AC' : '');
    ann.dc.classList.toggle('on', fn === 'dcv' || fn === 'dci');
    ann.ac.classList.toggle('on', fn === 'acv' || fn === 'aci');
    ann.auto.classList.toggle('on', auto);
    ann.man.classList.toggle('on', !auto && fn !== 'cont');
    ann.hold.classList.toggle('on', held);
    ann.rel.classList.toggle('on', !!rel);
    ann.max.classList.toggle('on', !!minmax && minmax.mode === 'max');
    ann.min.classList.toggle('on', !!minmax && minmax.mode === 'min');
    ann.cont.classList.toggle('on', beeping);
    ann.mute.classList.toggle('on', muted);
    fnName.textContent = FUNCTIONS.find((f) => f.id === fn).name;
    rangeName.textContent = 'Range ' + r.name;
    for (const id in fnKeys) {
      fnKeys[id].classList.toggle('on', id === fn);
      fnKeys[id].setAttribute('aria-pressed', String(id === fn));
    }
    for (const [node, on] of [[autoKey, auto], [holdKey, held], [relKey, !!rel], [mmKey, !!minmax], [muteKey, muted]]) {
      node.classList.toggle('on', on);
      node.setAttribute('aria-pressed', String(on));
    }
    for (const id in jackKeys) {
      const { button, name } = jackKeys[id];
      const lead = id === 'COM' ? 'black' : id === red ? 'red' : '';
      button.dataset.lead = lead;
      button.setAttribute('aria-pressed', String(!!lead));
      button.setAttribute('aria-label', name + (lead ? `, ${lead} lead plugged in` : ', empty'));
    }
  }

  const timer = setInterval(() => { if (latest || red !== 'V') update(); }, UPDATE_MS);
  paint();

  return {
    input() {
      if (red !== 'V') {
        if (red === 'mA' && blown) return { kind: 'amp', r: 1e12, jack: 'mA', blown: true };
        return { kind: 'amp', r: BURDEN[red], jack: red };
      }
      if (fn === 'ohm') return { kind: 'ohm', itest: ranges()[rangeIndex].itest };
      if (fn === 'cont') return { kind: 'cont', itest: RANGES.cont[0].itest };
      return { kind: 'volt', r: INPUT_RESISTANCE };
    },
    jacks() {
      return { red, black: 'COM' };
    },
    needs() {
      return { ac: fn === 'acv' || fn === 'aci' || fn === 'freq' };
    },
    show(reading) {
      latest = reading || null;
      update();
      // announced when the host has something new, not on every flicker of the last digit
      live.textContent = `${shown.text} ${shown.unit}`;
    },
    fuse() {
      return { blown, rating: FUSE_RATING };
    },
    blow() {
      if (blown) return;
      blown = true;
      update();
      onChange();
    },
    replaceFuse() {
      blown = false;
      update();
      onChange();
    },
    state() {
      const r = ranges()[rangeIndex];
      return {
        fn, auto, range: r.name, rangeIndex, resolution: r.res, unit: shown.unit, text: shown.text,
        value: shown.value, overload: shown.overload, hold: held, rel: !!rel, relRef: rel ? rel.ref : null,
        minmax: minmax ? minmax.mode : null, muted, beeping, red, blown,
      };
    },
    destroy() {
      clearInterval(timer);
      setBeep(false);
    },
  };
}
