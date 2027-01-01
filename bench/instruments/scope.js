// B EE 200 virtual bench: two-channel digital oscilloscope front panel.
//
//   createScope(element, { onChange }) -> {
//     needs()   -> { span, dt, pre, trigger: { channel, level, rising, ac }, autoset }
//     feed({ t, ch: [Float64Array | null, Float64Array | null], mean? })
//     channels() -> [{ on, probe, coupling, physical }]
//     setPhysicalProbe(k, factor)       // 1 or 10: the switch on probe k; null means "matches the menu"
//     state(), configure(partial), reset()
//   }
//
// What needs() asks for:
//   span     total seconds of signal in one record, INCLUDING pre
//   dt       sample spacing in seconds (span / dt is at most about 22 500 samples)
//   pre      seconds of record that must lie before the earliest usable trigger instant
//   trigger  a hint, in volts at the probe tip: a host that can choose where its record starts should
//            put a crossing of `level` (rising or falling) on channel `channel` at t[0] + pre. With
//            `ac`, the level is relative to that channel's mean. A host may ignore the hint: the panel
//            searches the whole record after `pre` for the trigger, and t[0] may be any time.
//   autoset  true while Autoset is surveying the inputs: supply exactly the requested span and dt
//            (no trigger hint needed).
// Call needs() before every feed(). `mean` (optional) is [volts, volts], the long-term average of each
// channel at the tip, used by AC coupling when the record is shorter than a cycle.
//
// Also exported, for the other instrument panels and their pages: el, createKnob, createKey, createTutorial.

import { formatEng, parseEng, svgEl } from '../../lib/ui.js';
import { steps125 } from '../../lib/scope.js';

/* ───────── shared panel widgets ───────── */

// Create an HTML element with attributes, append it to `parent`, and return it.
export function el(tag, attrs = {}, parent, text) {
  const node = document.createElement(tag);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  if (text !== undefined) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

// A push key. `onPress` runs on click, Enter and Space (native button behavior).
export function createKey(parent, { label, cls = '', title, onPress }) {
  const key = el('button', { type: 'button', class: 'pk-key ' + cls }, parent, label);
  if (title) {
    key.title = title;
    key.setAttribute('aria-label', title);
  }
  if (onPress) key.addEventListener('click', onPress);
  return key;
}

// A rotary knob. onStep(n) turns it n detents (positive is clockwise); onPush() presses it.
// Mouse: drag up or right, wheel, click the right or left half, click the center to push.
// Keyboard: arrows (1 detent), Page Up and Page Down (10), Enter or Space (push).
// valueText() returns the setting the knob controls, for screen readers and the tooltip.
export function createKnob(parent, { label, size = '', onStep, onPush, valueText }) {
  const wrap = el('div', { class: 'pk-knobwrap' }, parent);
  const knob = el('div', { class: 'pk-knob ' + size, role: 'slider', tabindex: '0', 'aria-label': label }, wrap);
  const svg = svgEl('svg', { viewBox: '-24 -24 48 48', 'aria-hidden': 'true' }, knob);
  svgEl('circle', { r: 22, class: 'pk-knob-skirt' }, svg);
  const rotor = svgEl('g', {}, svg);
  svgEl('circle', { r: 17, class: 'pk-knob-cap' }, rotor);
  for (let i = 0; i < 12; i++) {
    svgEl('line', { x1: 0, y1: -17, x2: 0, y2: -14, class: 'pk-knob-rib', transform: `rotate(${i * 30})` }, rotor);
  }
  svgEl('line', { x1: 0, y1: -14, x2: 0, y2: -5, class: 'pk-knob-mark' }, rotor);
  if (onPush) svgEl('circle', { r: 4, class: 'pk-knob-push' }, svg);

  let angle = 0;
  let drag = null;

  // Update the spoken value and the tooltip.
  function refresh() {
    const text = valueText ? valueText() : '';
    knob.setAttribute('aria-valuetext', text);
    knob.setAttribute('aria-valuenow', String(Math.round(angle / 18)));
    knob.title = `${label}${text ? ': ' + text : ''}${onPush ? ' (click the center to push)' : ''}`;
  }

  // Turn by n detents.
  function turn(n) {
    if (!n) return;
    angle += n * 18;
    rotor.setAttribute('transform', `rotate(${angle})`);
    onStep(n);
    refresh();
  }

  // Press the knob, if it has a push action.
  function push() {
    if (onPush) onPush();
    refresh();
  }

  knob.addEventListener('keydown', (ev) => {
    const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 };
    if (ev.key in steps) turn(steps[ev.key]);
    else if (ev.key === 'Enter' || ev.key === ' ') push();
    else return;
    ev.preventDefault();
    ev.stopPropagation();
  });
  knob.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    turn(ev.deltaY < 0 || ev.deltaX > 0 ? 1 : -1);
  }, { passive: false });
  knob.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    knob.focus({ preventScroll: true });
    knob.setPointerCapture(ev.pointerId);
    drag = { x: ev.clientX, y: ev.clientY, sum: 0, moved: false };
  });
  knob.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    drag.sum += (ev.clientX - drag.x) - (ev.clientY - drag.y);
    drag.x = ev.clientX;
    drag.y = ev.clientY;
    const n = Math.trunc(drag.sum / 8);
    if (n) {
      drag.sum -= n * 8;
      drag.moved = true;
      turn(n);
    }
  });
  knob.addEventListener('pointerup', (ev) => {
    if (drag && !drag.moved) {
      const box = knob.getBoundingClientRect();
      const dx = ev.clientX - (box.left + box.width / 2);
      const dy = ev.clientY - (box.top + box.height / 2);
      if (onPush && Math.hypot(dx, dy) < box.width * 0.2) push();
      else turn(dx >= 0 ? 1 : -1);
    }
    drag = null;
  });
  knob.addEventListener('pointercancel', () => { drag = null; });
  refresh();
  return { el: knob, wrap, refresh };
}

// A list of guided tasks with automatic checks, remembered in localStorage.
// Each task: { id, title, goal, use, setup?(), input?: 'label of a typed reading',
//              check(value) -> true, or a string saying what is still wrong }.
export function createTutorial(element, { storageKey, tasks, onReset }) {
  let done = new Set();
  try { done = new Set(JSON.parse(localStorage.getItem(storageKey)) || []); } catch { done = new Set(); }
  element.textContent = '';
  const head = el('div', { class: 'pk-taskhead' }, element);
  const count = el('span', { role: 'status' }, head);
  const resetKey = el('button', { type: 'button', class: 'pk-taskreset' }, head, 'Reset tasks');
  const list = el('ol', { class: 'pk-tasks' }, element);
  const items = [];

  // Save the finished task ids; a browser that refuses storage keeps them for this visit only.
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify([...done])); } catch { /* private window */ }
  }

  // Show which tasks are done.
  function refresh() {
    count.textContent = `${tasks.filter((t) => done.has(t.id)).length} of ${tasks.length} tasks done`;
    for (const item of items) item.li.classList.toggle('done', done.has(item.task.id));
  }

  for (const task of tasks) {
    const li = el('li', { class: 'pk-task', 'data-task': task.id }, list);
    el('b', {}, li, task.title);
    el('p', {}, li).innerHTML = task.goal;
    el('p', { class: 'dim' }, li).innerHTML = 'Controls: ' + task.use;
    const bar = el('div', { class: 'pk-taskbar' }, li);
    let input = null;
    if (task.setup) {
      el('button', { type: 'button', class: 'pk-tasksetup' }, bar, 'Set up').addEventListener('click', () => {
        task.setup();
        out.textContent = 'Bench set up for this task.';
        out.className = 'pk-taskout';
      });
    }
    if (task.input) {
      const label = el('label', {}, bar, task.input + ' ');
      input = el('input', { type: 'text', inputmode: 'decimal', class: 'pk-taskin' }, label);
    }
    const checkKey = el('button', { type: 'button', class: 'pk-taskcheck' }, bar, 'Check');
    const out = el('div', { class: 'pk-taskout', role: 'status' }, li);
    // Run the task's check and report the result.
    function run() {
      const value = input ? parseEng(input.value.replace('−', '-')) : undefined;
      const result = input && isNaN(value) ? 'Enter your reading as a number first.' : task.check(value);
      if (result === true) {
        done.add(task.id);
        save();
        out.textContent = '✓ Done.';
        out.className = 'pk-taskout ok';
      } else {
        out.textContent = result;
        out.className = 'pk-taskout no';
      }
      refresh();
    }
    checkKey.addEventListener('click', run);
    if (input) input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') run(); });
    items.push({ task, li, out, input });
  }

  resetKey.addEventListener('click', () => {
    done.clear();
    save();
    for (const item of items) {
      item.out.textContent = '';
      if (item.input) item.input.value = '';
    }
    refresh();
    if (onReset) onReset();
  });
  refresh();
}

/* ───────── oscilloscope: constants and formatting ───────── */

const VSTEPS = steps125(0.002, 10);        // volts per division at the input connector
const TSTEPS = steps125(5e-9, 50);         // seconds per division
const COLORS = ['#f5d547', '#52b8ff'];
const MATH_COLOR = '#ff7ab8';
const GX = 16, GY = 30, DIV = 50, DIVS_X = 10, DIVS_Y = 8;
const GW = DIV * DIVS_X, GH = DIV * DIVS_Y, CX = GX + GW / 2, CY = GY + GH / 2;
const W = 600, H = 480;
const PER_DIV = 250;                       // record memory: 2500 points per screen
const MAX_RATE = 1e9;                      // samples per second
const MAX_SEARCH = 20000;                  // record length limit while searching for a trigger
const CODES_PER_DIV = 32;                  // 8 bits over the 8 divisions of the screen
const AC_CORNER = 3.5;                     // hertz
const BW_LIMIT = 20e6;                     // hertz
const SURVEY_DT = [2e-9, 97e-9, 5.03e-6, 253e-6];   // Autoset sample spacings, fine to coarse
const SURVEY_N = 20000;
const MEAS_TYPES = ['Vpp', 'Vmax', 'Vmin', 'Mean', 'RMS', 'Freq', 'Period', 'Rise', 'Phase'];

// "500 mV", "1 V": an engineering value without padding zeros, for scale labels.
function scaleText(value, unit) {
  return formatEng(value, unit, 3).replace(/(\.\d*?)0+ /, '$1 ').replace(/\. /, ' ');
}

// Limit x to the range [lo, hi].
function clamp(x, lo, hi) {
  return Math.min(hi, Math.max(lo, x));
}

// Index of the step in `list` closest to `value`.
function nearestStep(list, value) {
  let best = 0;
  list.forEach((s, i) => { if (Math.abs(Math.log(s / value)) < Math.abs(Math.log(list[best] / value))) best = i; });
  return best;
}

/* ───────── signal processing ───────── */

// Rising and falling crossing positions (fractional sample index) of the middle level, with hysteresis.
function crossings(values, mid, hysteresis) {
  const rising = [], falling = [];
  let side = 0;                                   // -1 below the band, +1 above it
  let lastBelow = 0, lastAbove = 0;

  // Where the signal passed the middle after sample a. Quantized samples can sit exactly on the
  // middle level for a while; the crossing is then the center of that flat stretch.
  function locate(a, sign) {
    let b = a + 1;
    while (sign * (values[b] - mid) <= 0) b++;
    if (b > a + 1) return (a + b) / 2;
    return a + (mid - values[a]) / (values[b] - values[a]);
  }

  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v < mid) lastBelow = i;
    if (v > mid) lastAbove = i;
    if (v > mid + hysteresis) {
      if (side === -1) rising.push(locate(lastBelow, 1));
      side = 1;
    } else if (v < mid - hysteresis) {
      if (side === 1) falling.push(locate(lastAbove, -1));
      side = -1;
    }
  }
  return { rising, falling };
}

// Minimum, maximum and, when a whole cycle is present, the period in samples and the crossing lists.
function describe(values, lsb) {
  let min = Infinity, max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const pp = max - min;
  const out = { min, max, pp, flat: pp <= 1.5 * lsb, period: null, first: 0, last: values.length - 1, rising: [], falling: [] };
  if (out.flat) return out;
  Object.assign(out, crossings(values, (min + max) / 2, Math.max(0.1 * pp, lsb)));
  const list = out.rising.length >= out.falling.length ? out.rising : out.falling;
  if (list.length >= 2) {
    out.first = list[0];
    out.last = list[list.length - 1];
    out.period = (out.last - out.first) / (list.length - 1);
  }
  return out;
}

// Mean of values[a..b) (indices may be fractional and are rounded).
function meanOf(values, a = 0, b = values.length) {
  const i0 = Math.round(a), i1 = Math.round(b);
  let sum = 0;
  for (let i = i0; i < i1; i++) sum += values[i];
  return sum / Math.max(1, i1 - i0);
}

// AC coupling: remove the average, then a first-order high-pass at a few hertz.
function acCouple(x, dt, mean) {
  let average = mean;
  if (average === undefined) {
    const info = describe(x, 0);
    average = info.period ? meanOf(x, info.first, info.last) : meanOf(x);
  }
  const tau = 1 / (2 * Math.PI * AC_CORNER);
  const alpha = tau / (tau + dt);
  const y = new Float64Array(x.length);
  y[0] = x[0] - average;
  for (let i = 1; i < x.length; i++) y[i] = alpha * (y[i - 1] + x[i] - x[i - 1]);
  return y;
}

// First-order low-pass, for the bandwidth limit.
function lowPass(x, dt, corner) {
  const alpha = 1 - Math.exp(-dt * 2 * Math.PI * corner);
  const y = new Float64Array(x.length);
  y[0] = x[0];
  for (let i = 1; i < x.length; i++) y[i] = y[i - 1] + alpha * (x[i] - y[i - 1]);
  return y;
}

/* ───────── the panel ───────── */

// Factory settings.
function defaults() {
  const channel = (on) => ({ on, vdivBnc: 1, pos: 0, coupling: 'DC', probe: 1, bwl: false, invert: false });
  return {
    run: true,
    mode: 'auto',                    // 'auto' | 'normal' | 'single'
    lastMode: 'auto',
    tdiv: 1e-3,
    hpos: 0,                         // time of screen center after the trigger, seconds
    ch: [channel(true), channel(false)],
    trig: { source: 0, level: 0, rising: true },
    menu: 'ch1',
    measures: [],                    // [{ ch, type }]
    measSource: 0,
    measType: 0,
    measAll: false,
    cursors: { type: 'off', source: 0, active: 't1', t1: -2, t2: 2, v1: 2, v2: -2 },  // divisions from center
    math: { on: false, vdiv: 1, pos: 0, knob: 'scale' },
    xy: false,
  };
}

export function createScope(element, { onChange } = {}) {
  let s = defaults();
  const physical = [null, null];       // probe switch positions reported by the host
  let capture = null;                  // the record on screen: { t0, dt, ch, mean, T }
  let latest = null;                   // the last record fed, triggered or not
  let status = 'Auto';
  let drift = 0;                       // where an untriggered sweep starts, 0..1
  let auto = null;                     // Autoset survey in progress
  let showLevelUntil = 0;

  /* ── settings derived from the state ── */

  // Probe factor actually in front of channel k.
  function probeSwitch(k) {
    return physical[k] || s.ch[k].probe;
  }

  // Volts per division shown for channel k (the menu's probe factor included).
  function vdiv(k) {
    return s.ch[k].vdivBnc * s.ch[k].probe;
  }

  // Sample spacing the present time base gives.
  function sampleStep() {
    return Math.max(1 / MAX_RATE, s.tdiv / PER_DIV);
  }

  // Seconds of record that precede and follow the trigger on screen. With the bandwidth limit on,
  // some signal ahead of the screen lets the filter settle.
  function screenAround() {
    const settle = s.ch.some((channel) => channel.bwl) ? 10 / (2 * Math.PI * BW_LIMIT) : 0;
    return { before: Math.max(0, 5 * s.tdiv - s.hpos) + settle, after: Math.max(0, 5 * s.tdiv + s.hpos) };
  }

  /* ── conditioning of a record ── */

  // Channel k of a record as the scope sees it: probe, bandwidth limit, coupling and invert applied.
  function condition(rec, k) {
    const c = s.ch[k];
    const key = [k, c.probe, probeSwitch(k), c.bwl, c.coupling, c.invert].join();
    if (rec.cache[key]) return rec.cache[key];
    const n = rec.n;
    const gain = c.probe / probeSwitch(k);
    let y = new Float64Array(n);
    const raw = rec.ch[k];
    if (raw && c.coupling !== 'GND') {
      for (let i = 0; i < n; i++) y[i] = raw[i] * gain;
      if (c.bwl) y = lowPass(y, rec.dt, BW_LIMIT);
      if (c.coupling === 'AC') y = acCouple(y, rec.dt, rec.mean ? rec.mean[k] * gain : undefined);
      if (c.invert) for (let i = 0; i < n; i++) y[i] = -y[i];
    }
    rec.cache[key] = y;
    return y;
  }

  // The part of the capture that is on screen, digitized: x positions, readings in volts, clipping.
  function view(k) {
    if (!capture) return null;
    const y = condition(capture, k);
    const left = capture.T + s.hpos - 5 * s.tdiv;
    const i0 = Math.max(0, Math.ceil((left - capture.t0) / capture.dt - 1e-6));
    const i1 = Math.min(capture.n - 1, Math.floor((left + 10 * s.tdiv - capture.t0) / capture.dt + 1e-6));
    if (i1 <= i0) return null;
    const n = i1 - i0 + 1;
    const xs = new Float64Array(n), ys = new Float64Array(n), values = new Float64Array(n);
    const scale = vdiv(k), pos = s.ch[k].pos;
    let clipped = false;
    for (let j = 0; j < n; j++) {
      let code = Math.round((y[i0 + j] / scale + pos) * CODES_PER_DIV);
      if (code > 127 || code < -128) {
        clipped = true;
        code = clamp(code, -128, 127);
      }
      xs[j] = GX + (capture.t0 + (i0 + j) * capture.dt - left) / (10 * s.tdiv) * GW;
      ys[j] = code / CODES_PER_DIV;
      values[j] = (code / CODES_PER_DIV - pos) * scale;
    }
    return { xs, ys, values, clipped, dt: capture.dt, lsb: scale / CODES_PER_DIV };
  }

  /* ── measurements ── */

  // Screen views of both channels with their descriptions.
  function analyzeScreen() {
    return [0, 1].map((k) => {
      const v = s.ch[k].on ? view(k) : null;
      return v ? { ...v, info: describe(v.values, v.lsb) } : null;
    });
  }

  // One automatic measurement: { value, text }. value is null when it cannot be measured.
  function measure(screen, k, type) {
    const a = screen[k];
    const none = { value: null, text: '?' };
    if (!a) return none;
    const info = a.info;
    // amplitude readings need an unclipped trace and either a whole cycle or a flat line
    const usable = !a.clipped && (info.flat || info.period !== null);
    const give = (value, unit) => ({ value, text: formatEng(value, unit, 3) });
    if (type === 'Vpp') return usable ? give(info.pp, 'V') : none;
    if (type === 'Vmax') return usable ? give(info.max, 'V') : none;
    if (type === 'Vmin') return usable ? give(info.min, 'V') : none;
    if (type === 'Mean' || type === 'RMS') {
      if (!usable) return none;
      const from = info.flat ? 0 : info.first, to = info.flat ? a.values.length : info.last;
      if (type === 'Mean') return give(meanOf(a.values, from, to), 'V');
      return give(Math.sqrt(meanOf(a.values.map((v) => v * v), from, to)), 'V');
    }
    if (info.period === null) return none;
    if (type === 'Period') return give(info.period * a.dt, 's');
    if (type === 'Freq') return give(1 / (info.period * a.dt), 'Hz');
    if (type === 'Rise') return a.clipped ? none : riseTime(a);
    const other = screen[1 - k];
    if (!other || other.info.period === null || !info.rising.length || !other.info.rising.length) return none;
    if (Math.abs(other.info.period - info.period) > 0.02 * info.period) return none;
    // phase of CH2 relative to CH1, positive when CH2 leads
    const first = screen[0].info, second = screen[1].info;
    let deg = (first.rising[0] - second.rising[0]) / first.period * 360;
    deg = ((deg + 180) % 360 + 360) % 360 - 180;
    return { value: deg, text: deg.toFixed(1) + '°' };
  }

  // 10% to 90% time of the first complete rising edge.
  function riseTime(a) {
    const lo = a.info.min + 0.1 * a.info.pp, hi = a.info.min + 0.9 * a.info.pp;
    let start = null;
    for (let i = 1; i < a.values.length; i++) {
      const p = a.values[i - 1], c = a.values[i];
      if (p < lo && c >= lo) start = i - 1 + (lo - p) / (c - p);
      if (start !== null && p < hi && c >= hi) {
        const time = (i - 1 + (hi - p) / (c - p) - start) * a.dt;
        if (time < a.dt) return { value: null, text: '< ' + formatEng(a.dt, 's', 3) };
        return { value: time, text: formatEng(time, 's', 3) };
      }
    }
    return { value: null, text: '?' };
  }

  // Cursor times (relative to the trigger) and voltages.
  function cursorValues() {
    const c = s.cursors, k = c.source;
    const t1 = s.hpos + c.t1 * s.tdiv, t2 = s.hpos + c.t2 * s.tdiv;
    // source 2 is the math trace
    const pos = k === 2 ? s.math.pos : s.ch[k].pos, scale = k === 2 ? s.math.vdiv : vdiv(k);
    const v1 = (c.v1 - pos) * scale, v2 = (c.v2 - pos) * scale;
    return { type: c.type, source: k, active: c.active, t1, t2, dt: t2 - t1, invDt: 1 / Math.abs(t2 - t1), v1, v2, dv: v2 - v1 };
  }

  /* ── trigger and acquisition ── */

  // Time at which the record satisfies the trigger condition with enough signal before it, or null.
  function findTrigger(rec) {
    const k = s.trig.source;
    if (!rec.ch[k] || s.ch[k].coupling === 'GND') return null;
    const y = condition(rec, k);
    const sign = s.trig.rising ? 1 : -1;
    const level = sign * s.trig.level;
    const around = screenAround();
    const first = clamp(Math.floor(around.before / rec.dt) - 2, 1, rec.n - 1);
    let last = rec.n - 1 - Math.floor(around.after / rec.dt);
    if (last < first) last = rec.n - 1;
    // the signals carry no noise, so the comparator needs no hysteresis
    for (let i = first; i <= last; i++) {
      const p = sign * y[i - 1], c = sign * y[i];
      if (p < level && c >= level) return rec.t0 + (i - 1 + (level - p) / (c - p)) * rec.dt;
    }
    return null;
  }

  // Take `rec` as the record on screen with the trigger instant at T.
  function hold(rec, T) {
    capture = { ...rec, T };
  }

  // Accept a new record from the host.
  function feed(data) {
    const n = data.t.length;
    if (n < 2) return;
    const rec = {
      t0: data.t[0], dt: (data.t[n - 1] - data.t[0]) / (n - 1), n,
      ch: [0, 1].map((k) => (data.ch[k] ? Float64Array.from(data.ch[k]) : null)),
      mean: data.mean || null, cache: {},
    };
    if (auto) {
      surveyFeed(rec);
      return;
    }
    latest = rec;
    if (!s.run) return;
    const T = findTrigger(rec);
    if (T !== null) {
      hold(rec, T);
      status = "Trig'd";
      if (s.mode === 'single') {
        s.run = false;
        status = 'Stop';
      }
    } else if (s.mode === 'auto') {
      // free run: every sweep starts somewhere else, so the trace does not stand still
      drift = (drift + 0.381966) % 1;
      const around = screenAround();
      const room = Math.max(0, rec.n * rec.dt - around.before - around.after);
      hold(rec, rec.t0 + around.before + drift * room);
      status = 'Auto';
    } else {
      status = 'Wait';
    }
    render();
  }

  // The record the panel wants next.
  function needs() {
    const k = s.trig.source, c = s.ch[k];
    if (auto) {
      const dt = SURVEY_DT[auto.stage];
      return { span: SURVEY_N * dt, dt, pre: 0, trigger: null, autoset: true };
    }
    const dt = sampleStep();
    const around = screenAround();
    const pre = around.before + 4 * dt;
    // search at least one screen, and up to 20 ms of signal when the record stays short enough
    const search = Math.max(10 * s.tdiv, Math.min(0.02, MAX_SEARCH * dt - pre - around.after));
    const level = (c.invert ? -s.trig.level : s.trig.level) * probeSwitch(k) / c.probe;
    const trigger = { channel: k, level, rising: c.invert ? !s.trig.rising : s.trig.rising, ac: c.coupling === 'AC' };
    return { span: pre + search + around.after, dt, pre, trigger, autoset: false };
  }

  /* ── Autoset ── */

  // Begin surveying the inputs.
  function startAutoset() {
    auto = { stage: 0, misses: 0, found: [null, null].map(() => ({ min: Infinity, max: -Infinity, period: null })) };
    status = 'Autoset';
  }

  // Use one survey record; when every signal is understood, choose the settings.
  function surveyFeed(rec) {
    const want = SURVEY_DT[auto.stage];
    // ignore a record computed for an earlier request (but do not wait for ever)
    if (Math.abs(rec.dt - want) > 0.5 * want && ++auto.misses < 3) return;
    auto.misses = 0;
    let pending = false;
    [0, 1].forEach((k) => {
      if (!rec.ch[k]) return;
      const f = auto.found[k];
      const atInput = rec.ch[k].map((v) => v / probeSwitch(k));
      const info = describe(atInput, 0.0005);
      f.min = Math.min(f.min, info.min);
      f.max = Math.max(f.max, info.max);
      if (f.period === null && info.period !== null) f.period = info.period * rec.dt;
      if (f.period === null) pending = true;
    });
    if (pending && auto.stage < SURVEY_DT.length - 1) {
      auto.stage++;
    } else {
      finishAutoset();
    }
    render();
    queueMicrotask(changed);
  }

  // Set scales, positions, time base and trigger from what the survey found.
  function finishAutoset() {
    const found = auto.found;
    auto = null;
    const live = [0, 1].filter((k) => {
      const f = found[k];
      return f.max >= f.min && (f.max - f.min > 0.004 || Math.abs(f.max + f.min) > 0.008);
    });
    const shown = live.length ? live : [0];
    [0, 1].forEach((k) => {
      const c = s.ch[k];
      c.on = shown.includes(k);
      c.coupling = 'DC';
      c.invert = false;
    });
    shown.forEach((k, n) => {
      const c = s.ch[k], f = found[k];
      const finite = f.max >= f.min;
      const pp = finite ? f.max - f.min : 0;
      const mid = finite ? (f.max + f.min) / 2 : 0;
      const room = shown.length === 2 ? 3 : 6;
      // fit the swing into its share of the screen, and keep the position control within reach of the offset
      const want = Math.max(0.002, pp / room, Math.abs(mid) / (pp > 0.004 ? 8 : 3));
      c.vdivBnc = VSTEPS.find((v) => v >= want) || VSTEPS[VSTEPS.length - 1];
      const target = shown.length === 2 ? (n === 0 ? 2 : -2) : 0;
      c.pos = clamp(target - (pp > 0.004 ? mid / c.vdivBnc : 0), -20, 20);
    });
    // trigger on the periodic signal that is tallest on the screen
    const height = (k) => (found[k].max - found[k].min) / s.ch[k].vdivBnc;
    const periodic = shown.filter((k) => found[k].period !== null && height(k) >= 0.2);
    const source = periodic.sort((a, b) => height(b) - height(a))[0] ?? shown[0];
    const f = found[source];
    s.trig = { source, level: f.max >= f.min ? (f.max + f.min) / 2 * s.ch[source].probe : 0, rising: true };
    s.tdiv = f.period ? (TSTEPS.find((t) => 10 * t >= 2 * f.period) || TSTEPS[TSTEPS.length - 1]) : 1e-3;
    s.hpos = 0;
    s.xy = false;
    s.mode = 'auto';
    s.run = true;
    status = 'Auto';
    capture = null;
  }

  /* ── actions ── */

  // Tell the host that the needed data or the probe loading may have changed.
  function changed() {
    if (onChange) onChange();
  }

  // Redraw and notify the host.
  function update() {
    render();
    changed();
  }

  // Turn a channel's volts-per-division knob: clockwise gives fewer volts per division.
  function stepScale(k, n) {
    const i = nearestStep(VSTEPS, s.ch[k].vdivBnc);
    s.ch[k].vdivBnc = VSTEPS[clamp(i - n, 0, VSTEPS.length - 1)];
    update();
  }

  // Move a channel up (n > 0) or down by tenths of a division.
  function stepPosition(k, n) {
    s.ch[k].pos = clamp(Math.round((s.ch[k].pos + 0.1 * n) * 100) / 100, -20, 20);
    update();
  }

  // Turn the time-base knob: clockwise gives less time per division.
  function stepTime(n) {
    const i = nearestStep(TSTEPS, s.tdiv);
    s.tdiv = TSTEPS[clamp(i - n, 0, TSTEPS.length - 1)];
    s.hpos = clamp(s.hpos, -5 * s.tdiv, 10 * s.tdiv);
    update();
  }

  // Move the trace right (n > 0) or left by tenths of a division.
  function stepDelay(n) {
    const div = clamp(Math.round((s.hpos / s.tdiv - 0.1 * n) * 100) / 100, -5, 10);
    s.hpos = div * s.tdiv;
    update();
  }

  // Raise or lower the trigger level by a twentieth of a division of the source channel.
  function stepLevel(n) {
    const step = vdiv(s.trig.source) / 20;
    s.trig.level = Math.round((s.trig.level + n * step) / step) * step;
    showLevelUntil = Date.now() + 1500;
    update();
    setTimeout(render, 1600);
  }

  // Set the trigger level to the middle of the source signal.
  function levelToMiddle() {
    const rec = s.run ? latest : capture;
    if (!rec) return;
    const info = describe(condition(rec, s.trig.source), 0);
    s.trig.level = (info.min + info.max) / 2;
    update();
  }

  // Start or stop acquisition.
  function toggleRun() {
    auto = null;
    s.run = !s.run;
    if (s.run) {
      if (s.mode === 'single') s.mode = s.lastMode;
      status = s.mode === 'auto' ? 'Auto' : 'Wait';
    } else {
      status = 'Stop';
    }
    update();
  }

  // Arm one acquisition.
  function single() {
    auto = null;
    if (s.mode !== 'single') s.lastMode = s.mode;
    s.mode = 'single';
    s.run = true;
    status = 'Wait';
    update();
  }

  // Take the latest record without waiting for the trigger.
  function force() {
    if (!s.run || !latest) return;
    hold(latest, latest.t0 + screenAround().before);
    if (s.mode === 'single') {
      s.run = false;
      status = 'Stop';
    }
    update();
  }

  // A channel key: off -> on with its menu; on -> show its menu; menu already shown -> off.
  function channelKey(k) {
    const menu = 'ch' + (k + 1);
    if (!s.ch[k].on) {
      s.ch[k].on = true;
      s.menu = menu;
    } else if (s.menu === menu) {
      s.ch[k].on = false;
      s.menu = null;
    } else {
      s.menu = menu;
    }
    update();
  }

  // Open a menu key's menu, or close it if it is open.
  function openMenu(name) {
    s.menu = s.menu === name ? null : name;
    if (name === 'cursor' && s.menu && s.cursors.type === 'off') s.cursors.type = 'time';
    update();
  }

  // The multipurpose knob acts on whatever the open menu selects.
  function multi(n) {
    if (s.menu === 'measure') {
      s.measType = ((s.measType + n) % MEAS_TYPES.length + MEAS_TYPES.length) % MEAS_TYPES.length;
    } else if (s.menu === 'cursor' && s.cursors.type !== 'off') {
      const c = s.cursors, isTime = c.active[0] === 't';
      const limit = isTime ? 5 : 4;
      c[c.active] = clamp(Math.round((c[c.active] + 0.04 * n) * 100) / 100, -limit, limit);
    } else if (s.menu === 'math' && s.math.on) {
      if (s.math.knob === 'scale') {
        const list = steps125(0.002, 100);
        s.math.vdiv = list[clamp(nearestStep(list, s.math.vdiv) - n, 0, list.length - 1)];
      } else {
        s.math.pos = clamp(Math.round((s.math.pos + 0.1 * n) * 100) / 100, -8, 8);
      }
    } else if (s.menu === 'trigger') {
      stepLevel(n);
      return;
    } else if (s.menu === 'ch1' || s.menu === 'ch2') {
      const list = ['DC', 'AC', 'GND'], c = s.ch[s.menu === 'ch1' ? 0 : 1];
      c.coupling = list[clamp(list.indexOf(c.coupling) + Math.sign(n), 0, 2)];
    } else {
      return;
    }
    update();
  }

  // Pressing the multipurpose knob moves on to the next cursor or math setting.
  function multiPush() {
    if (s.menu === 'cursor') nextCursor();
    else if (s.menu === 'math') s.math.knob = s.math.knob === 'scale' ? 'position' : 'scale';
    else if (s.menu === 'measure') addMeasure();
    update();
  }

  // Select the next movable cursor of the present cursor type.
  function nextCursor() {
    const list = { off: ['t1'], time: ['t1', 't2'], volts: ['v1', 'v2'], both: ['t1', 't2', 'v1', 'v2'] }[s.cursors.type];
    s.cursors.active = list[(list.indexOf(s.cursors.active) + 1) % list.length];
  }

  // Add the selected measurement to the readouts (the oldest of five is dropped).
  function addMeasure() {
    const item = { ch: s.measSource, type: MEAS_TYPES[s.measType] };
    if (!s.measures.some((m) => m.ch === item.ch && m.type === item.type)) s.measures.push(item);
    if (s.measures.length > 4) s.measures.shift();
  }

  /* ── soft-key menus ── */

  // The next value after `value` in `list`, wrapping round.
  function next(list, value) {
    return list[(list.indexOf(value) + 1) % list.length];
  }

  // Title and up to five items { label, value, press } of the open menu.
  function menuItems() {
    if (!s.menu) return [];
    const items = [];
    const add = (label, value, press) => items.push({ label, value, press });
    if (s.menu === 'ch1' || s.menu === 'ch2') {
      const c = s.ch[s.menu === 'ch1' ? 0 : 1];
      add('Coupling', c.coupling, () => { c.coupling = next(['DC', 'AC', 'GND'], c.coupling); });
      add('Probe', c.probe + '×', () => {
        const k = s.menu === 'ch1' ? 0 : 1, before = c.probe;
        c.probe = next([1, 10], c.probe);
        if (s.trig.source === k) s.trig.level *= c.probe / before;
      });
      add('BW limit', c.bwl ? '20 MHz' : 'Off', () => { c.bwl = !c.bwl; });
      add('Invert', c.invert ? 'On' : 'Off', () => { c.invert = !c.invert; });
    } else if (s.menu === 'trigger') {
      add('Source', 'CH' + (s.trig.source + 1), () => { s.trig.source = 1 - s.trig.source; });
      add('Slope', s.trig.rising ? 'Rising' : 'Falling', () => { s.trig.rising = !s.trig.rising; });
      add('Mode', { auto: 'Auto', normal: 'Normal', single: 'Single' }[s.mode], () => {
        s.mode = s.mode === 'auto' ? 'normal' : 'auto';
        s.run = true;
        status = s.mode === 'auto' ? 'Auto' : 'Wait';
      });
    } else if (s.menu === 'measure') {
      add('Source', 'CH' + (s.measSource + 1), () => { s.measSource = 1 - s.measSource; });
      add('Type ↻', MEAS_TYPES[s.measType], () => { s.measType = (s.measType + 1) % MEAS_TYPES.length; });
      add('Add', '+', addMeasure);
      add('Show all', s.measAll ? 'On' : 'Off', () => { s.measAll = !s.measAll; });
      add('Clear', '', () => { s.measures = []; s.measAll = false; });
    } else if (s.menu === 'cursor') {
      const names = { off: 'Off', time: 'Time', volts: 'Voltage', both: 'Both' };
      add('Cursors', names[s.cursors.type], () => {
        s.cursors.type = next(['off', 'time', 'volts', 'both'], s.cursors.type);
        s.cursors.active = s.cursors.type === 'volts' ? 'v1' : 't1';
      });
      add('V source', ['CH1', 'CH2', 'Math'][s.cursors.source], () => {
        s.cursors.source = (s.cursors.source + 1) % (s.math.on ? 3 : 2);
      });
      add('Move ↻', { t1: 'Time A', t2: 'Time B', v1: 'Volt A', v2: 'Volt B' }[s.cursors.active], nextCursor);
    } else if (s.menu === 'acquire') {
      add('Mode', 'Sample', () => {});
      add('Memory', '2.5k pts', () => {});
      add('Rate', formatEng(1 / sampleStep(), 'Sa/s', 3), () => {});
    } else if (s.menu === 'math') {
      add('CH1−CH2', s.math.on ? 'On' : 'Off', () => {
        s.math.on = !s.math.on;
        if (s.math.on) s.math.vdiv = vdiv(0);
        else if (s.cursors.source === 2) s.cursors.source = 0;
      });
      add('Knob ↻', s.math.knob === 'scale' ? 'Scale' : 'Position', () => { s.math.knob = s.math.knob === 'scale' ? 'position' : 'scale'; });
    } else if (s.menu === 'display') {
      add('Format', s.xy ? 'XY' : 'YT', () => { s.xy = !s.xy; });
    }
    while (items.length < 4) items.push(null);
    if (items.length < 5) add('Menu', 'Off', () => { s.menu = null; });
    return items;
  }

  /* ── building the panel ── */

  element.textContent = '';
  const root = el('div', { class: 'pk-case sc-case', role: 'group', 'aria-label': 'Digital oscilloscope front panel' }, element);
  el('div', { class: 'pk-brand' }, root, 'Digital Oscilloscope · 2 channels · 100 MHz');
  const body = el('div', { class: 'sc-body' }, root);
  const left = el('div', { class: 'sc-left' }, body);
  const scroller = el('div', { class: 'sc-scroll' }, left);
  const bezel = el('div', { class: 'pk-bezel sc-bezel' }, scroller);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'pk-display sc-screen', role: 'img', 'data-control': 'screen' }, bezel);
  const softColumn = el('div', { class: 'pk-softcol' }, bezel);
  const softKeys = [0, 1, 2, 3, 4].map((i) => {
    const key = createKey(softColumn, {
      label: '', cls: 'pk-soft',
      onPress: () => {
        const item = menuItems()[i];
        if (item) {
          item.press();
          update();
        }
      },
    });
    key.style.top = `${(GY + GH / 5 * (i + 0.5)) / H * 100}%`;
    key.dataset.control = 'soft' + (i + 1);
    return key;
  });
  const live = el('div', { class: 'pk-sr', role: 'status' }, root);

  const controls = el('div', { class: 'sc-controls' }, body);
  const knobs = [];

  // Make a knob and remember it so that its spoken value follows the settings.
  function knob(parent, options) {
    const made = createKnob(parent, options);
    knobs.push(made);
    return made;
  }

  // A titled block of controls.
  function block(parent, cls, title) {
    const box = el('div', { class: 'pk-block ' + cls, role: 'group', 'aria-label': title }, parent);
    el('div', { class: 'pk-label' }, box, title);
    return box;
  }

  const top = block(controls, 'sc-menus', 'Menus');
  const multiBox = el('div', { class: 'sc-multi' }, top);
  const multiKnob = knob(multiBox, {
    label: 'Multipurpose knob', onStep: multi, onPush: multiPush,
    valueText: () => {
      if (s.menu === 'measure') return 'measurement type ' + MEAS_TYPES[s.measType];
      if (s.menu === 'cursor') return `cursor ${s.cursors.active}`;
      if (s.menu === 'math') return 'math ' + s.math.knob;
      return s.menu ? s.menu + ' menu' : 'no menu open';
    },
  });
  multiKnob.el.dataset.control = 'multi';
  el('div', { class: 'pk-caption' }, multiBox, 'Multipurpose');
  const menuGrid = el('div', { class: 'sc-menugrid' }, top);
  const menuKeys = {};
  for (const [name, label] of [['measure', 'Measure'], ['cursor', 'Cursor'], ['acquire', 'Acquire'], ['math', 'Math'], ['display', 'Display']]) {
    menuKeys[name] = createKey(menuGrid, { label, onPress: () => openMenu(name) });
    menuKeys[name].dataset.control = name;
  }
  const runGrid = el('div', { class: 'sc-rungrid' }, top);
  const runKey = createKey(runGrid, { label: 'Run/Stop', cls: 'sc-run', onPress: toggleRun });
  const singleKey = createKey(runGrid, { label: 'Single', onPress: single });
  const autoKey = createKey(runGrid, { label: 'Auto', cls: 'sc-auto', title: 'Autoset', onPress: () => { startAutoset(); update(); } });
  runKey.dataset.control = 'run';
  singleKey.dataset.control = 'single';
  autoKey.dataset.control = 'autoset';

  const vertical = block(controls, 'sc-vertical', 'Vertical');
  const columns = el('div', { class: 'sc-columns' }, vertical);
  const channelKeys = [0, 1].map((k) => {
    const col = el('div', { class: 'sc-column', style: `--lit:${COLORS[k]}` }, columns);
    const key = createKey(col, { label: 'CH' + (k + 1), cls: 'sc-chkey', onPress: () => channelKey(k) });
    key.dataset.control = 'ch' + (k + 1);
    el('div', { class: 'pk-caption' }, col, 'Position');
    const posKnob = knob(col, {
      label: `Channel ${k + 1} vertical position`, size: 'pk-knob--sm',
      onStep: (n) => stepPosition(k, n),
      onPush: () => { s.ch[k].pos = 0; update(); },
      valueText: () => s.ch[k].pos.toFixed(2) + ' divisions',
    });
    posKnob.el.dataset.control = 'pos' + (k + 1);
    el('div', { class: 'pk-caption' }, col, 'Volts/div');
    const scaleKnob = knob(col, {
      label: `Channel ${k + 1} volts per division`, size: 'pk-knob--lg',
      onStep: (n) => stepScale(k, n),
      valueText: () => scaleText(vdiv(k), 'V') + ' per division',
    });
    scaleKnob.el.dataset.control = 'vdiv' + (k + 1);
    return key;
  });

  const horizontal = block(controls, 'sc-horizontal', 'Horizontal');
  el('div', { class: 'pk-caption' }, horizontal, 'Position');
  const delayKnob = knob(horizontal, {
    label: 'Horizontal position', size: 'pk-knob--sm', onStep: stepDelay,
    onPush: () => { s.hpos = 0; update(); },
    valueText: () => formatEng(s.hpos, 's', 3) + ' after trigger at center',
  });
  delayKnob.el.dataset.control = 'hpos';
  el('div', { class: 'pk-caption' }, horizontal, 'Time/div');
  const timeKnob = knob(horizontal, {
    label: 'Time per division', size: 'pk-knob--lg', onStep: stepTime,
    valueText: () => scaleText(s.tdiv, 's') + ' per division',
  });
  timeKnob.el.dataset.control = 'tdiv';

  const trigger = block(controls, 'sc-trigger', 'Trigger');
  el('div', { class: 'pk-caption' }, trigger, 'Level');
  const levelKnob = knob(trigger, {
    label: 'Trigger level', onStep: stepLevel, onPush: levelToMiddle,
    valueText: () => formatEng(s.trig.level, 'V', 3),
  });
  const trigMenuKey = createKey(trigger, { label: 'Menu', title: 'Trigger menu', onPress: () => openMenu('trigger') });
  const forceKey = createKey(trigger, { label: 'Force', title: 'Force trigger', onPress: force });
  const halfKey = createKey(trigger, { label: '50%', title: 'Set trigger level to 50%', onPress: levelToMiddle });
  levelKnob.el.dataset.control = 'level';
  trigMenuKey.dataset.control = 'trigger-menu';
  forceKey.dataset.control = 'force';
  halfKey.dataset.control = 'half';

  const inputs = el('div', { class: 'sc-inputs' }, left);
  for (let k = 0; k < 2; k++) {
    const jack = el('div', { class: 'pk-jack', style: `--lit:${COLORS[k]}` }, inputs);
    el('span', { class: 'pk-bnc', 'aria-hidden': 'true' }, jack);
    el('span', { class: 'pk-caption' }, jack, `CH${k + 1} · 1 MΩ, 20 pF`);
  }

  /* ── drawing the screen ── */

  const font = 'ui-monospace, Menlo, monospace';
  svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#11151b' }, svg);
  svgEl('rect', { x: GX, y: GY, width: GW, height: GH, fill: '#06090d', stroke: '#6b7280' }, svg);
  for (let i = 1; i < DIVS_X; i++) {
    svgEl('line', { x1: GX + i * DIV, y1: GY, x2: GX + i * DIV, y2: GY + GH, stroke: i === 5 ? '#59616d' : '#262e38' }, svg);
  }
  for (let j = 1; j < DIVS_Y; j++) {
    svgEl('line', { x1: GX, y1: GY + j * DIV, x2: GX + GW, y2: GY + j * DIV, stroke: j === 4 ? '#59616d' : '#262e38' }, svg);
  }
  let ticks = '';
  for (let i = 1; i < DIVS_X * 5; i++) ticks += `M${GX + i * DIV / 5},${CY - 3}v6`;
  for (let j = 1; j < DIVS_Y * 5; j++) ticks += `M${CX - 3},${GY + j * DIV / 5}h6`;
  svgEl('path', { d: ticks, stroke: '#6b7280', fill: 'none' }, svg);
  const clipId = 'sc' + Math.random().toString(36).slice(2);
  svgEl('rect', { x: GX, y: GY, width: GW, height: GH }, svgEl('clipPath', { id: clipId }, svg));
  const layer = svgEl('g', {}, svg);

  // Text on the screen.
  function text(x, y, content, fill = '#e8eaee', extra = {}) {
    return svgEl('text', { x, y, fill, 'font-family': font, 'font-size': 13, ...extra }, layer, content);
  }

  // A small filled box with centered text.
  function tag(x, y, width, content, fill, color = '#06090d') {
    svgEl('rect', { x, y, width, height: 18, rx: 3, fill }, layer);
    text(x + width / 2, y + 13.5, content, color, { 'text-anchor': 'middle', 'font-weight': 700 });
  }

  // Draw a trace from x positions and heights in divisions above center.
  function trace(parent, xs, ys, color, name) {
    let d = '';
    for (let i = 0; i < xs.length; i++) d += (i ? 'L' : 'M') + xs[i].toFixed(1) + ' ' + (CY - ys[i] * DIV).toFixed(1);
    svgEl('path', { d, fill: 'none', stroke: color, 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'data-trace': name }, parent);
  }

  // Draw the status bar.
  function drawStatus() {
    tag(GX, 6, 46, s.run ? 'RUN' : 'STOP', s.run ? '#4ade80' : '#f87171');
    text(GX + 56, 20, 'M ' + scaleText(s.tdiv, 's'));
    text(GX + 140, 20, 'Pos ' + formatEng(s.hpos, 's', 3), '#b8bfca');
    const colors = { "Trig'd": '#4ade80', Auto: '#fbbf24', Wait: '#fbbf24', Stop: '#f87171', Autoset: '#c4b5fd' };
    tag(GX + 296, 6, 72, status, colors[status]);
    const dt = !s.run && capture ? capture.dt : sampleStep();
    text(GX + GW, 20, formatEng(1 / dt, 'Sa/s', 3), '#b8bfca', { 'text-anchor': 'end' });
  }

  // Draw the traces: Y against time, or CH2 against CH1.
  function drawTraces(screen) {
    const plot = svgEl('g', { 'clip-path': `url(#${clipId})` }, layer);
    if (s.xy) {
      const a = view(0), b = view(1);
      if (a && b) trace(plot, Array.from(a.ys, (d) => CX + d * DIV), b.ys, '#8ef0a8', 'xy');
      return;
    }
    for (let k = 0; k < 2; k++) {
      if (screen[k]) trace(plot, screen[k].xs, screen[k].ys, COLORS[k], 'ch' + (k + 1));
    }
    if (s.math.on && capture) {
      const a = view(0), b = view(1);
      if (a && b) {
        const ys = a.values.map((v, i) => (v - b.values[i]) / s.math.vdiv + s.math.pos);
        trace(plot, a.xs, ys, MATH_COLOR, 'math');
      }
    }
  }

  // Ground markers, trigger level and trigger position markers.
  function drawMarkers() {
    if (s.xy) return;
    for (let k = 0; k < 2; k++) {
      if (!s.ch[k].on) continue;
      const y = clamp(CY - s.ch[k].pos * DIV, GY + 6, GY + GH - 6);
      svgEl('path', { d: `M2,${y - 6} H10 L${GX},${y} L10,${y + 6} H2 Z`, fill: COLORS[k] }, layer);
      text(7, y + 3.5, k + 1, '#06090d', { 'font-size': 10, 'text-anchor': 'middle', 'font-weight': 700 });
    }
    const k = s.trig.source;
    const ly = clamp(CY - (s.trig.level / vdiv(k) + s.ch[k].pos) * DIV, GY + 5, GY + GH - 5);
    svgEl('path', { d: `M${GX + GW},${ly} l7,-6 v12 Z`, fill: COLORS[k] }, layer);
    if (Date.now() < showLevelUntil) {
      svgEl('line', { x1: GX, x2: GX + GW, y1: ly, y2: ly, stroke: COLORS[k], 'stroke-dasharray': '3 4' }, layer);
    }
    const tx = clamp(CX - s.hpos / s.tdiv * DIV, GX + 6, GX + GW - 6);
    svgEl('path', { d: `M${tx - 6},${GY} h12 l-6,8 Z`, fill: '#f5a04a' }, layer);
  }

  // Dashed cursor lines and their readout box.
  function drawCursors() {
    const c = s.cursors;
    if (c.type === 'off') return;
    const v = cursorValues();
    const line = (attrs, name) => svgEl('line', {
      stroke: '#f4f4f5', 'stroke-width': c.active === name ? 1.8 : 1, 'stroke-dasharray': c.active === name ? '9 3' : '4 4',
      'data-cursor': name, ...attrs,
    }, layer);
    const rows = [];
    if (c.type === 'time' || c.type === 'both') {
      for (const name of ['t1', 't2']) line({ x1: CX + c[name] * DIV, x2: CX + c[name] * DIV, y1: GY, y2: GY + GH }, name);
      rows.push(`A ${formatEng(v.t1, 's', 4)}`, `B ${formatEng(v.t2, 's', 4)}`,
        `Δt ${formatEng(v.dt, 's', 4)}`, `1/Δt ${formatEng(v.invDt, 'Hz', 4)}`);
    }
    if (c.type === 'volts' || c.type === 'both') {
      for (const name of ['v1', 'v2']) line({ x1: GX, x2: GX + GW, y1: CY - c[name] * DIV, y2: CY - c[name] * DIV }, name);
      rows.push(`A ${formatEng(v.v1, 'V', 3)} (${['CH1', 'CH2', 'Math'][v.source]})`, `B ${formatEng(v.v2, 'V', 3)}`, `ΔV ${formatEng(v.dv, 'V', 3)}`);
    }
    svgEl('rect', { x: GX + 4, y: GY + 12, width: 150, height: rows.length * 16 + 8, rx: 4, fill: '#000c', stroke: '#6b7280' }, layer);
    rows.forEach((row, i) => text(GX + 10, GY + 28 + i * 16, row));
  }

  // The chosen measurements along the bottom of the graticule, or the full table.
  function drawMeasurements(screen) {
    if (s.measAll) {
      const k = s.measSource;
      svgEl('rect', { x: GX + GW - 196, y: GY + 12, width: 190, height: MEAS_TYPES.length * 16 + 28, rx: 4, fill: '#000d', stroke: COLORS[k] }, layer);
      text(GX + GW - 188, GY + 28, `CH${k + 1} measurements`, COLORS[k]);
      MEAS_TYPES.forEach((type, i) => {
        text(GX + GW - 188, GY + 46 + i * 16, type);
        text(GX + GW - 14, GY + 46 + i * 16, measure(screen, k, type).text, '#e8eaee', { 'text-anchor': 'end' });
      });
    }
    s.measures.forEach((m, i) => {
      const x = GX + 4 + (i % 2) * 248, y = GY + GH - 44 + Math.floor(i / 2) * 21;
      svgEl('rect', { x, y, width: 244, height: 19, rx: 3, fill: '#000d' }, layer);
      text(x + 6, y + 14, `CH${m.ch + 1} ${m.type}`, COLORS[m.ch]);
      text(x + 238, y + 14, measure(screen, m.ch, m.type).text, '#e8eaee', { 'text-anchor': 'end' });
    });
  }

  // Channel scales and the trigger summary under the graticule.
  function drawReadouts() {
    for (let k = 0; k < 2; k++) {
      const c = s.ch[k], x = GX + k * 190;
      if (!c.on) {
        text(x + 4, 451, `CH${k + 1} off`, '#6b7280');
        continue;
      }
      tag(x, 437, 34, 'CH' + (k + 1), COLORS[k]);
      const extras = [c.coupling, c.probe === 10 ? '10×' : '', c.bwl ? 'BW' : '', c.invert ? 'Inv' : ''].filter(Boolean).join(' ');
      text(x + 40, 451, `${scaleText(vdiv(k), 'V')} ${extras}`, COLORS[k]);
    }
    const t = s.trig;
    text(GX + GW, 451, `T CH${t.source + 1} ${t.rising ? '↗' : '↘'} ${formatEng(t.level, 'V', 3)}`, COLORS[t.source], { 'text-anchor': 'end' });
    if (s.math.on) text(GX + 4, 472, `M = CH1−CH2  ${scaleText(s.math.vdiv, 'V')}/div`, MATH_COLOR);
    if (s.xy) text(GX + GW, 472, 'XY: CH1 across, CH2 up', '#b8bfca', { 'text-anchor': 'end' });
  }

  // On-screen soft-key labels and the matching keys.
  function drawMenu() {
    const items = menuItems();
    softKeys.forEach((key, i) => {
      const item = items[i];
      key.disabled = !item;
      key.setAttribute('aria-label', item ? `Soft key ${i + 1}: ${item.label} ${item.value}` : `Soft key ${i + 1}: unused`);
      if (!item) return;
      const y = GY + GH / 5 * i;
      svgEl('rect', { x: GX + GW + 10, y: y + 5, width: 72, height: GH / 5 - 10, rx: 5, fill: '#1e293b', stroke: '#475569' }, layer);
      text(GX + GW + 46, y + 34, item.label, '#b8bfca', { 'text-anchor': 'middle', 'font-size': 12 });
      text(GX + GW + 46, y + 54, item.value, '#fff', { 'text-anchor': 'middle', 'font-size': item.value.length > 8 ? 11 : 13, 'font-weight': 700 });
    });
  }

  // Redraw everything that depends on the settings or the record.
  function render() {
    layer.textContent = '';
    const screen = analyzeScreen();
    drawStatus();
    drawTraces(screen);
    drawMarkers();
    drawCursors();
    drawMeasurements(screen);
    drawReadouts();
    drawMenu();
    channelKeys.forEach((key, k) => {
      key.classList.toggle('is-lit', s.ch[k].on);
      key.setAttribute('aria-pressed', String(s.ch[k].on));
    });
    for (const name in menuKeys) menuKeys[name].classList.toggle('is-open', s.menu === name);
    trigMenuKey.classList.toggle('is-open', s.menu === 'trigger');
    runKey.classList.toggle('is-run', s.run);
    runKey.classList.toggle('is-stop', !s.run);
    runKey.setAttribute('aria-label', s.run ? 'Run/Stop, running' : 'Run/Stop, stopped');
    singleKey.classList.toggle('is-open', s.mode === 'single');
    for (const k of knobs) k.refresh();
    const summary = `${status}, ${scaleText(s.tdiv, 's')} per division`;
    svg.setAttribute('aria-label', 'Oscilloscope screen: ' + summary);
    const spoken = `Trigger status ${status}`;
    if (live.textContent !== spoken) live.textContent = spoken;
  }

  /* ── interface for the host ── */

  // Channel settings the host needs.
  function channels() {
    return [0, 1].map((k) => ({ on: s.ch[k].on, probe: s.ch[k].probe, coupling: s.ch[k].coupling, physical: probeSwitch(k) }));
  }

  // The switch on a probe (1 or 10), or null when it follows the menu.
  function setPhysicalProbe(k, factor) {
    physical[k] = factor;
    update();
  }

  // A snapshot of settings and readings, for tutorials and tests.
  function state() {
    const screen = analyzeScreen();
    const measures = [0, 1].map((k) => Object.fromEntries(MEAS_TYPES.map((type) => [type, measure(screen, k, type).value])));
    const source = screen[s.trig.source];
    return {
      run: s.run, mode: s.mode, status, tdiv: s.tdiv, hpos: s.hpos, sampleRate: 1 / sampleStep(),
      ch: s.ch.map((c, k) => ({
        on: c.on, vdiv: vdiv(k), pos: c.pos, coupling: c.coupling, probe: c.probe, physical: probeSwitch(k),
        bwl: c.bwl, invert: c.invert, clipped: !!screen[k]?.clipped,
        divisions: screen[k] ? screen[k].info.pp / vdiv(k) : 0,
      })),
      trigger: { ...s.trig },
      cycles: source?.info.period ? source.values.length / source.info.period : 0,
      measures, shown: s.measures.map((m) => ({ ...m })), cursors: cursorValues(),
      math: { ...s.math }, xy: s.xy, menu: s.menu, autoset: !!auto,
    };
  }

  // Change settings from a host or a tutorial. ch is [partial, partial]; vdiv is the displayed value.
  function configure(partial) {
    const { ch, trigger: trig, cursors, math, ...rest } = partial;
    Object.assign(s, rest);
    (ch || []).forEach((c, k) => {
      if (!c) return;
      const { vdiv: shown, ...other } = c;
      Object.assign(s.ch[k], other);
      if (shown !== undefined) s.ch[k].vdivBnc = shown / s.ch[k].probe;
    });
    if (trig) Object.assign(s.trig, trig);
    if (cursors) Object.assign(s.cursors, cursors);
    if (math) Object.assign(s.math, math);
    auto = null;
    capture = null;
    status = s.run ? (s.mode === 'auto' ? 'Auto' : 'Wait') : 'Stop';
    update();
  }

  // Back to factory settings (probe switches stay as they are: they are on the probes).
  function reset() {
    s = defaults();
    configure({});
  }

  render();
  return { needs, feed, channels, setPhysicalProbe, state, configure, reset };
}
