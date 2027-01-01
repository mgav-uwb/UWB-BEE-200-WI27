// B EE 200, Equipment Exercise II: sinusoid figure, scope trainer, reading practice, phase bench,
// load bench and self-check.

import { $, svgEl, formatEng, parseEng, markPrediction, selfCheck } from '../../lib/ui.js';
import { drawScope, triggerTime, steps125, SCOPE_COLORS } from '../../lib/scope.js';
import { schematic } from '../../lib/schematic.js';

const TAU = 2 * Math.PI;
const VDIVS = steps125(0.005, 5);
const TDIVS = steps125(1e-7, 0.1);

/* ───────── shared helpers ───────── */

// Unit-amplitude waveform at angle theta (radians), cosine convention.
function wave(shape, theta) {
  if (shape === 'square') return Math.cos(theta) >= 0 ? 1 : -1;
  if (shape === 'triangle') return 2 / Math.PI * Math.asin(Math.cos(theta));
  return Math.cos(theta);
}

// Draw a scope screen and add minor ticks (0.2 division) on the two center lines.
function screenWithTicks(svg, opts) {
  const { xOf, yOf } = drawScope(svg, opts);
  const unit = { vdiv: 1, pos: 0 };
  const tick = { stroke: '#6b7280', 'stroke-width': 1 };
  const cx = xOf(opts.t0 + 5 * opts.tdiv), cy = yOf(0, unit);
  for (let i = 1; i < 50; i++) {
    const x = xOf(opts.t0 + i * opts.tdiv / 5);
    svgEl('line', { ...tick, x1: x, y1: cy - 3, x2: x, y2: cy + 3 }, svg);
  }
  for (let j = -19; j < 20; j++) {
    const y = yOf(j / 5, unit);
    svgEl('line', { ...tick, x1: cx - 3, y1: y, x2: cx + 3, y2: y }, svg);
  }
}

// Append a labeled row to a fieldset and return it.
function row(box, labelHtml) {
  const wrap = document.createElement('label');
  wrap.className = 'f';
  const name = document.createElement('span');
  name.innerHTML = labelHtml;
  wrap.appendChild(name);
  box.appendChild(wrap);
  return wrap;
}

// A drop-down of [value, text] pairs.
function selectControl(box, label, options, value, onChange) {
  const el = document.createElement('select');
  for (const [v, text] of options) el.add(new Option(text, v));
  el.value = value;
  el.addEventListener('change', () => onChange(el.value));
  row(box, label).appendChild(el);
  return el;
}

// A range slider with a value shown beside it. `set` changes it without calling onInput.
function rangeControl(box, label, min, max, step, value, format, onInput) {
  const wrap = row(box, label);
  const el = document.createElement('input');
  el.type = 'range';
  const shown = document.createElement('span');
  shown.className = 'val';
  wrap.append(el, shown);
  function set(v) {
    el.value = v;
    shown.textContent = format(Number(el.value));
  }
  el.min = min;
  el.max = max;
  el.step = step;
  set(value);
  el.addEventListener('input', () => { shown.textContent = format(Number(el.value)); onInput(Number(el.value)); });
  return { el, shown, set };
}

// A typed generator setting, like a keypad entry. Values outside [min, max] are limited and reported.
function entryControl(box, label, value, min, max, unit, onChange) {
  const el = document.createElement('input');
  el.type = 'text';
  el.value = value;
  row(box, label).appendChild(el);
  let current = parseEng(value);
  el.addEventListener('change', () => {
    const typed = parseEng(el.value);
    let note = '';
    if (isNaN(typed)) {
      note = `"${el.value}" is not a number; the previous value is kept.`;
      el.value = String(current);
    } else {
      current = Math.min(max, Math.max(min, typed));
      if (current !== typed) {
        note = `Limited to the range ${formatEng(min, unit)} to ${formatEng(max, unit)}.`;
        el.value = String(current);
      }
    }
    $(box.id === 'lKnobs' ? 'lNote' : 'genNote').textContent = note;
    onChange(current);
  });
  return el;
}

// Drop-down options for volts per division or time per division.
function scaleOptions(values, unit) {
  return values.map((v) => [v, formatEng(v, unit) + '/div']);
}

// Mark an answer: 5 percent, or the absolute `slack` if that is wider.
function mark(cell, guess, truth, slack) {
  if (truth === 0 && !isNaN(guess)) {
    cell.innerHTML = Math.abs(guess) <= slack ? '<span class="ok">✓</span>' : '<span class="no">✗</span>';
    return;
  }
  markPrediction(cell, guess, truth, Math.max(5, 100 * slack / Math.abs(truth)));
}

// A typed answer as a number; accepts a typographic minus sign.
function answer(id) {
  return parseEng($(id).value.replace('−', '-'));
}

/* ───────── 1 · labeled sinusoid ───────── */

// Draw the figure from v(t) = Vdc + Vp cos(wt + phi), with time measured in periods.
function drawFigure() {
  const svg = $('fig');
  const vdc = 1, vp = 2, phi = -60 * Math.PI / 180;
  const X = (u) => 70 + u * 215;        // u = t / T, from 0 to 2.4
  const Y = (v) => 210 - v * 55;
  const v = (u) => vdc + vp * Math.cos(TAU * u + phi);
  const ink = { stroke: '#26252e', 'stroke-width': 1.5 };
  const dashed = { stroke: '#6a6975', 'stroke-width': 1, 'stroke-dasharray': '5 4' };

  // Text with an optional subscript, as in V with subscript dc.
  function label(x, y, main, sub = '', rest = '', anchor = 'start') {
    const node = svgEl('text', { x, y, 'text-anchor': anchor }, svg, main);
    if (sub) svgEl('tspan', { 'baseline-shift': 'sub', 'font-size': '75%' }, node, sub);
    if (rest) svgEl('tspan', {}, node, rest);
  }
  // A dimension line with arrow heads at both ends.
  function arrow(x1, y1, x2, y2) {
    svgEl('line', { ...ink, x1, y1, x2, y2 }, svg);
    const a = Math.atan2(y2 - y1, x2 - x1);
    for (const [x, y, dir] of [[x1, y1, a], [x2, y2, a + Math.PI]]) {
      const p = [-0.4, 0.4].map((d) => `${x + 9 * Math.cos(dir + d)},${y + 9 * Math.sin(dir + d)}`);
      svgEl('path', { d: `M${x},${y} L${p[0]} L${p[1]} Z`, fill: '#26252e' }, svg);
    }
  }

  svgEl('line', { ...ink, x1: X(0), y1: Y(0), x2: X(2.4) + 20, y2: Y(0) }, svg);
  svgEl('line', { ...ink, x1: X(0), y1: 20, x2: X(0), y2: 305 }, svg);
  label(X(2.4) + 26, Y(0) + 4, 't');
  label(X(0) - 8, 28, 'v(t)', '', '', 'end');
  label(X(0) - 8, Y(0) + 4, '0 V', '', '', 'end');
  svgEl('line', { ...dashed, x1: X(0), y1: Y(vdc), x2: X(2.4), y2: Y(vdc) }, svg);

  const pts = [];
  for (let i = 0; i <= 480; i++) pts.push(`${X(i / 200)},${Y(v(i / 200))}`);
  svgEl('polyline', { points: pts.join(' '), fill: 'none', stroke: '#2a62a8', 'stroke-width': 2.5 }, svg);

  const peak1 = -phi / TAU, peak2 = peak1 + 1;   // crests, where wt + phi = 0 and 2 pi
  const top = Y(vdc + vp), bottom = Y(vdc - vp);
  for (const u of [peak1, peak2]) svgEl('line', { ...dashed, x1: X(u), y1: top, x2: X(u), y2: 22 }, svg);
  arrow(X(peak1), 34, X(peak2), 34);
  label((X(peak1) + X(peak2)) / 2, 27, 'period T', '', '', 'middle');
  arrow(X(peak2), Y(vdc), X(peak2), top);
  label(X(peak2) + 8, (Y(vdc) + top) / 2 + 4, 'V', 'p');

  const low = peak1 + 1.5;
  svgEl('line', { ...dashed, x1: X(peak2), y1: top, x2: X(low) + 22, y2: top }, svg);
  svgEl('line', { ...dashed, x1: X(low), y1: bottom, x2: X(low) + 22, y2: bottom }, svg);
  arrow(X(low) + 14, top, X(low) + 14, bottom);
  label(X(low) + 22, 130, 'V', 'pp');

  arrow(X(2.25), Y(0), X(2.25), Y(vdc));
  label(X(2.25) - 8, (Y(0) + Y(vdc)) / 2 + 5, 'V', 'dc', '', 'end');

  svgEl('line', { ...dashed, x1: X(peak1), y1: top, x2: X(peak1), y2: 302 }, svg);
  arrow(X(0), 292, X(peak1), 292);
  label(X(peak1) + 8, 297, 'first crest at t = −φ/ω (here φ = −60°)');
}

/* ───────── 3 · oscilloscope trainer ───────── */

const gen = {
  f: 1000,
  ch: [
    { shape: 'sine', vpp: 2, offset: 0, phase: 0 },
    { shape: 'sine', vpp: 1, offset: 0, phase: -60 },
  ],
};
const scope = {
  tdiv: 2e-4,
  ch: [
    { on: true, vdiv: 0.5, pos: 0, coupling: 'DC' },
    { on: false, vdiv: 0.5, pos: 0, coupling: 'DC' },
  ],
  trig: { source: 0, level: 0, rising: true },
  run: true,
  drift: 0,          // where an untriggered sweep starts, as a fraction of the period
  t0: 0,
  cur: { show: false, ch: 0, t1: -2.5, t2: 2.5, v1: 2, v2: -2 },  // positions in divisions from center
};
const ui = { ch: [] };

// Voltage at the scope input of channel k after its coupling switch.
function coupled(k) {
  const g = gen.ch[k], mode = scope.ch[k].coupling;
  return (t) => {
    if (mode === 'GND') return 0;
    const ac = g.vpp / 2 * wave(g.shape, TAU * gen.f * t + g.phase * Math.PI / 180);
    return mode === 'AC' ? ac : g.offset + ac;
  };
}

// Lowest and highest voltage of channel k after coupling.
function limits(k) {
  const g = gen.ch[k], mode = scope.ch[k].coupling;
  if (mode === 'GND') return [0, 0];
  const mid = mode === 'AC' ? 0 : g.offset;
  return [mid - g.vpp / 2, mid + g.vpp / 2];
}

// True when the trigger level is inside the source signal, so the signal crosses it.
function isTriggered() {
  const [lo, hi] = limits(scope.trig.source);
  return scope.trig.level > lo && scope.trig.level < hi;
}

// Automatic measurements on the data across the screen. Period comes from the middle-level crossings.
function measure(k) {
  const fn = coupled(k), ch = scope.ch[k];
  const span = 10 * scope.tdiv;
  if (span * gen.f > 500) return { dense: true };
  const n = 20000, v = [];
  for (let i = 0; i <= n; i++) v.push(fn(scope.t0 + span * i / n));
  let lo = Infinity, hi = -Infinity;
  for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  const clipped = hi / ch.vdiv + ch.pos > 4.001 || lo / ch.vdiv + ch.pos < -4.001;
  const mid = (hi + lo) / 2, at = [];
  for (let i = 1; i <= n && hi - lo > 1e-9; i++) {
    if ((v[i - 1] < mid) !== (v[i] < mid)) at.push(i - 1 + (mid - v[i - 1]) / (v[i] - v[i - 1]));
  }
  // an odd number of crossings bounds a whole number of periods
  if (at.length % 2 === 0) at.pop();
  let period = NaN, first = 0, last = n;
  if (at.length >= 3) {
    first = at[0];
    last = at[at.length - 1];
    period = (last - first) * span / n / ((at.length - 1) / 2);
  }
  let sum = 0, count = 0;
  for (let i = Math.ceil(first); i < last; i++) { sum += v[i]; count++; }
  return { vpp: hi - lo, mean: sum / count, period, clipped };
}

// A voltage with at most three decimals of a volt shown, so that rounding noise reads as zero.
function volts(x) {
  return formatEng(Math.abs(x) < 5e-4 ? 0 : x, 'V');
}

// Fill the measurement table for the displayed channels.
function showMeasurements() {
  const m = [0, 1].map((k) => (scope.ch[k].on ? measure(k) : null));
  const cell = (r, pick) => {
    if (!r) return 'off';
    if (r.dense) return 'too many cycles';
    return pick(r);
  };
  const rows = [
    ['V<sub>pp</sub>', (r) => (r.clipped ? 'off screen' : volts(r.vpp))],
    ['Mean', (r) => (r.clipped ? 'off screen' : volts(r.mean))],
    ['Frequency', (r) => (isNaN(r.period) ? '–' : formatEng(1 / r.period, 'Hz', 4))],
    ['Period', (r) => (isNaN(r.period) ? '–' : formatEng(r.period, 's', 4))],
  ];
  $('tMeas').innerHTML = rows.map(([name, pick]) => `<tr><th>${name}</th><td>${cell(m[0], pick)}</td><td>${cell(m[1], pick)}</td></tr>`).join('');
}

// Cursor values: time from the trigger point, voltage on the chosen channel.
function showCursors() {
  const c = scope.cur, ch = scope.ch[c.ch];
  if (!c.show) { $('cursOut').textContent = ''; return; }
  const t1 = c.t1 * scope.tdiv, t2 = c.t2 * scope.tdiv;
  const v1 = (c.v1 - ch.pos) * ch.vdiv, v2 = (c.v2 - ch.pos) * ch.vdiv;
  const dt = Math.abs(t2 - t1) < 1e-12 ? 0 : t2 - t1;
  const entries = [
    ['t1', formatEng(t1, 's')], ['t2', formatEng(t2, 's')], ['Δt = t2 − t1', formatEng(dt, 's')],
    ['1 / |Δt|', dt === 0 ? '–' : formatEng(1 / Math.abs(dt), 'Hz')],
    [`V1 (CH${c.ch + 1})`, volts(v1)], [`V2 (CH${c.ch + 1})`, volts(v2)], ['ΔV = V2 − V1', volts(v2 - v1)],
  ];
  $('cursOut').innerHTML = entries.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

// Redraw the trainer screen, status, measurements and cursor readout.
function drawTrainer() {
  const trig = scope.trig, triggered = isTriggered();
  const T = 1 / gen.f;
  if (scope.run) {
    const cross = triggered
      ? triggerTime(coupled(trig.source), trig.level, T, trig.rising)
      : scope.drift * T;
    scope.t0 = cross - 5 * scope.tdiv;
  }
  const shown = [0, 1].filter((k) => scope.ch[k].on);
  const channels = shown.map((k) => ({
    fn: coupled(k), vdiv: scope.ch[k].vdiv, pos: scope.ch[k].pos, color: SCOPE_COLORS[k],
    // AC and GND are applied in coupled(), so only the label tells drawScope about them
    label: `CH${k + 1}${scope.ch[k].coupling === 'DC' ? '' : ' ' + scope.ch[k].coupling}`,
  }));
  const c = scope.cur;
  const first = channels[0];
  screenWithTicks($('tScreen'), {
    tdiv: scope.tdiv,
    t0: scope.t0,
    channels,
    trigger: shown.includes(trig.source) ? { level: trig.level, channel: shown.indexOf(trig.source) } : undefined,
    cursorsT: c.show ? [c.t1, c.t2].map((d) => scope.t0 + (5 + d) * scope.tdiv) : [],
    cursorsV: c.show && first ? [c.v1, c.v2].map((d) => (d - first.pos) * first.vdiv) : [],
  });
  const status = $('tStatus');
  status.textContent = !scope.run ? 'Stopped' : triggered ? 'Triggered' : 'Auto: no trigger';
  status.className = 'status' + (!scope.run ? ' stop' : triggered ? '' : ' lost');
  $('tNote').textContent = 10 * scope.tdiv * gen.f > 100
    ? 'More than 100 cycles are on the screen; the trace cannot show their shape. Reduce the time per division.' : '';
  showMeasurements();
  showCursors();
}

// Keep the level slider spanning at least 8 divisions either side of the source channel's scale.
function syncLevel() {
  const ch = scope.ch[scope.trig.source], level = scope.trig.level;
  const reach = Math.max(8 * ch.vdiv, Math.ceil(Math.abs(level) / ch.vdiv) * ch.vdiv);
  ui.level.el.min = -reach;
  ui.level.el.max = reach;
  ui.level.el.step = ch.vdiv / 20;
  ui.level.set(level);
  // the slider rounds to its step; the readout shows the level in use
  ui.level.shown.textContent = volts(level);
}

// Show the current scope settings on the controls.
function syncControls() {
  scope.ch.forEach((ch, k) => {
    ui.ch[k].on.checked = ch.on;
    ui.ch[k].vdiv.value = ch.vdiv;
    ui.ch[k].pos.set(ch.pos);
    ui.ch[k].coupling.value = ch.coupling;
  });
  ui.tdiv.value = scope.tdiv;
  ui.source.value = scope.trig.source;
  ui.slope.value = scope.trig.rising ? 'rising' : 'falling';
  syncLevel();
}

// Choose scales, positions and trigger for the displayed channels, as an autoscale button does.
function autoscale() {
  let shown = [0, 1].filter((k) => scope.ch[k].on);
  if (!shown.length) { scope.ch[0].on = true; shown = [0]; }
  let offsetWarning = false;
  shown.forEach((k) => {
    const ch = scope.ch[k];
    const [lo, hi] = limits(k);
    const mid = (lo + hi) / 2;
    const room = shown.length === 1 ? 6 : 3.6;
    const centre = shown.length === 1 ? 0 : (k === 0 ? 2 : -2);
    const fits = VDIVS.find((v) => (hi - lo) / v <= room) || VDIVS[VDIVS.length - 1];
    // the position control only reaches 8 divisions, so a large offset forces a coarser scale
    ch.vdiv = VDIVS.find((v) => v >= fits && Math.abs(centre - mid / v) <= 8) || VDIVS[VDIVS.length - 1];
    ch.pos = Math.round((centre - mid / ch.vdiv) * 10) / 10;
    if (ch.vdiv > fits) offsetWarning = true;
  });
  scope.tdiv = TDIVS.find((t) => t >= 1 / gen.f / 5 * 0.999) || TDIVS[TDIVS.length - 1];
  if (!shown.includes(scope.trig.source)) scope.trig.source = shown[0];
  const [lo, hi] = limits(scope.trig.source);
  scope.trig.level = (lo + hi) / 2;
  scope.trig.rising = true;
  scope.run = true;
  $('tRun').textContent = 'Stop';
  $('genNote').textContent = offsetWarning
    ? 'The offset is large compared with the signal, so the trace is small. AC coupling lets you magnify it.' : '';
  syncControls();
  drawTrainer();
}

// Build the vertical controls of channel k and the generator controls that feed it.
function buildChannel(k) {
  const ch = scope.ch[k], g = gen.ch[k];
  const vert = $('vert' + k), src = $('gen' + k);
  const on = document.createElement('input');
  on.type = 'checkbox';
  on.checked = ch.on;
  on.addEventListener('change', () => { ch.on = on.checked; drawTrainer(); });
  row(vert, 'Display').appendChild(on);
  ui.ch[k] = {
    on,
    vdiv: selectControl(vert, 'Scale', scaleOptions(VDIVS, 'V'), ch.vdiv, (v) => { ch.vdiv = Number(v); syncLevel(); drawTrainer(); }),
    pos: rangeControl(vert, 'Position', -8, 8, 0.1, ch.pos, (v) => v.toFixed(1) + ' div', (v) => { ch.pos = v; drawTrainer(); }),
    coupling: selectControl(vert, 'Coupling', [['DC', 'DC'], ['AC', 'AC'], ['GND', 'GND']], ch.coupling, (v) => { ch.coupling = v; drawTrainer(); }),
  };

  selectControl(src, 'Waveform', [['sine', 'Sine'], ['square', 'Square'], ['triangle', 'Triangle']], g.shape, (v) => { g.shape = v; drawTrainer(); });
  if (k === 0) {
    entryControl(src, 'Frequency (Hz)', '1k', 10, 1e6, 'Hz', (v) => { gen.f = v; drawTrainer(); });
  }
  entryControl(src, 'Amplitude (V<sub>pp</sub>)', String(g.vpp), 0.02, 10, 'Vpp', (v) => { g.vpp = v; drawTrainer(); });
  entryControl(src, 'Offset (V)', String(g.offset), -5, 5, 'V', (v) => { g.offset = v; drawTrainer(); });
  if (k === 1) {
    rangeControl(src, 'Phase', -180, 180, 5, g.phase, (v) => v + '°', (v) => { g.phase = v; drawTrainer(); });
  }
}

// Build all trainer controls and start the timer that moves an untriggered trace.
function buildTrainer() {
  buildChannel(0);
  buildChannel(1);
  ui.tdiv = selectControl($('horiz'), 'Scale', scaleOptions(TDIVS, 's'), scope.tdiv, (v) => { scope.tdiv = Number(v); drawTrainer(); });
  const trig = $('trig');
  ui.source = selectControl(trig, 'Source', [[0, 'CH1'], [1, 'CH2']], 0, (v) => { scope.trig.source = Number(v); syncLevel(); drawTrainer(); });
  ui.slope = selectControl(trig, 'Slope', [['rising', 'Rising'], ['falling', 'Falling']], 'rising', (v) => { scope.trig.rising = v === 'rising'; drawTrainer(); });
  ui.level = rangeControl(trig, 'Level', -4, 4, 0.025, 0, volts, (v) => { scope.trig.level = v; drawTrainer(); });
  const half = document.createElement('button');
  half.textContent = 'Level to 50%';
  half.addEventListener('click', () => {
    const [lo, hi] = limits(scope.trig.source);
    scope.trig.level = (lo + hi) / 2;
    syncLevel();
    drawTrainer();
  });
  trig.appendChild(half);

  const curs = $('curs'), c = scope.cur;
  const show = document.createElement('input');
  show.type = 'checkbox';
  show.addEventListener('change', () => { c.show = show.checked; drawTrainer(); });
  row(curs, 'Show cursors').appendChild(show);
  const div = (v) => v.toFixed(2) + ' div';
  for (const [key, label, reach] of [['t1', 'Time 1', 5], ['t2', 'Time 2', 5], ['v1', 'Voltage 1', 4], ['v2', 'Voltage 2', 4]]) {
    rangeControl(curs, label, -reach, reach, 0.05, c[key], div, (v) => { c[key] = v; drawTrainer(); });
  }
  selectControl(curs, 'Voltages on', [[0, 'CH1'], [1, 'CH2']], 0, (v) => { c.ch = Number(v); drawTrainer(); });

  $('tAuto').addEventListener('click', autoscale);
  $('tRun').addEventListener('click', () => {
    scope.run = !scope.run;
    $('tRun').textContent = scope.run ? 'Stop' : 'Run';
    drawTrainer();
  });
  setInterval(() => {
    if (!scope.run || isTriggered()) return;
    scope.drift = (scope.drift + 0.137) % 1;
    drawTrainer();
  }, 150);
  syncControls();
  drawTrainer();
}

/* ───────── 4 · reading practice ───────── */

let unknown = null;
const view = {};
const rui = {};

// A random whole number from a to b inclusive.
function randInt(a, b) {
  return a + Math.floor(Math.random() * (b - a + 1));
}

// A random element of a list.
function pickOne(list) {
  return list[randInt(0, list.length - 1)];
}

// Pick a hidden sine whose size, period and offset are multiples of 0.2 division on the starting scales.
function newUnknown() {
  const vdiv = pickOne([0.2, 0.5, 1]), tdiv = pickOne([5e-5, 1e-4, 2e-4, 5e-4]);
  let height, shift;
  do {
    height = randInt(12, 30) * 0.2;
    shift = randInt(2, 8) * 0.2 * pickOne([-1, 1]);
  } while (Math.abs(shift) + height / 2 > 3.8);
  const period = randInt(12, 24) * 0.2;   // at most 4.8 div, so two rising crossings show
  unknown = { f: 1 / (period * tdiv), vpp: height * vdiv, offset: shift * vdiv, vdiv0: vdiv };
  Object.assign(view, { vdiv, tdiv, pos: 0, hshift: 0 });
  rui.vdiv.value = vdiv;
  rui.tdiv.value = tdiv;
  rui.pos.set(0);
  rui.hshift.set(0);
  for (const id of ['rF', 'rVpp', 'rOff']) $(id).value = '';
  for (const id of ['rFm', 'rVm', 'rOm', 'rTruth']) $(id).textContent = '';
  drawReading();
}

// Draw the hidden signal, triggered at its rising middle crossing.
function drawReading() {
  const u = unknown;
  screenWithTicks($('rScreen'), {
    tdiv: view.tdiv,
    t0: -(5 + view.hshift) * view.tdiv,
    channels: [{ fn: (t) => u.offset + u.vpp / 2 * Math.sin(TAU * u.f * t), vdiv: view.vdiv, pos: view.pos, label: 'CH1' }],
  });
}

// Check the three readings.
function checkReading() {
  const u = unknown;
  mark($('rFm'), answer('rF'), u.f, 0);
  mark($('rVm'), answer('rVpp'), u.vpp, 0);
  mark($('rOm'), answer('rOff'), u.offset, 0.2 * u.vdiv0 + 1e-9);
  $('rTruth').textContent = ['rF', 'rVpp', 'rOff'].every((id) => !isNaN(answer(id)))
    ? `Generator settings: ${formatEng(u.f, 'Hz', 4)}, ${formatEng(u.vpp, 'V')} peak-to-peak, offset ${formatEng(u.offset, 'V')}.`
    : 'Enter all three readings to see the generator settings.';
}

// Build the reading-practice controls.
function buildReading() {
  const box = $('rKnobs');
  const div = (v) => v.toFixed(1) + ' div';
  rui.vdiv = selectControl(box, 'Volts', scaleOptions(VDIVS, 'V'), 0.5, (v) => { view.vdiv = Number(v); drawReading(); });
  rui.tdiv = selectControl(box, 'Time', scaleOptions(TDIVS, 's'), 2e-4, (v) => { view.tdiv = Number(v); drawReading(); });
  rui.pos = rangeControl(box, 'Vertical', -4, 4, 0.2, 0, div, (v) => { view.pos = v; drawReading(); });
  rui.hshift = rangeControl(box, 'Horizontal', -5, 5, 0.2, 0, div, (v) => { view.hshift = v; drawReading(); });
  $('rCheck').addEventListener('click', checkReading);
  $('rNew').addEventListener('click', newUnknown);
  newUnknown();
}

/* ───────── 6 · phase bench ───────── */

const ph = { f: 1000, phi: 45, vpp2: 1.2, hidden: false, tdiv: 1e-4, c1: -1, c2: 1 };
const pui = {};

// Draw CH1 = sin(wt) and CH2 = sin(wt + phi) with the two time cursors.
function drawPhase() {
  const w = TAU * ph.f, rad = ph.phi * Math.PI / 180;
  const t0 = -5 * ph.tdiv;
  screenWithTicks($('pScreen'), {
    tdiv: ph.tdiv,
    t0,
    channels: [
      { fn: (t) => Math.sin(w * t), vdiv: 0.5, pos: 0, label: 'CH1' },
      { fn: (t) => ph.vpp2 / 2 * Math.sin(w * t + rad), vdiv: 0.5, pos: 0, label: 'CH2' },
    ],
    cursorsT: [ph.c1, ph.c2].map((d) => d * ph.tdiv),
  });
  const dt = (ph.c2 - ph.c1) * ph.tdiv;
  const entries = [
    ['Frequency', formatEng(ph.f, 'Hz')], ['Period T', formatEng(1 / ph.f, 's')],
    ['Cursor 1', formatEng(ph.c1 * ph.tdiv, 's')], ['Cursor 2', formatEng(ph.c2 * ph.tdiv, 's')],
    ['Cursor 2 − 1', formatEng(Math.abs(dt) < 1e-12 ? 0 : dt, 's')],
  ];
  $('pOut').innerHTML = entries.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

// Erase the answers and their marks.
function clearPhaseAnswers() {
  $('pDt').value = $('pPhi').value = '';
  for (const id of ['pDtm', 'pPhim', 'pTruth']) $(id).textContent = '';
}

// Choose a hidden phase between 18 and 162 degrees either way, and a new frequency.
function hidePhase() {
  ph.hidden = true;
  ph.phi = randInt(1, 9) * 18 * pickOne([-1, 1]);
  ph.f = pickOne([500, 1000, 2000]);
  ph.tdiv = TDIVS.find((t) => t >= 1 / ph.f / 8);
  pui.tdiv.value = ph.tdiv;
  pui.phi.el.disabled = true;
  pui.phi.shown.textContent = 'hidden';
  clearPhaseAnswers();
  drawPhase();
}

// Return to a phase chosen with the slider.
function ownPhase() {
  ph.hidden = false;
  pui.phi.el.disabled = false;
  pui.phi.set(ph.phi = 45);
  ph.f = 1000;
  clearPhaseAnswers();
  drawPhase();
}

// Check the measured time shift and the phase computed from it.
function checkPhase() {
  const T = 1 / ph.f;
  const dt = Math.abs(ph.phi) / 360 * T;
  const slackS = 0.05 * ph.tdiv;
  mark($('pDtm'), Math.abs(answer('pDt')) * 1e-6, dt, slackS);
  mark($('pPhim'), answer('pPhi'), ph.phi, 360 * slackS / T);
  if (isNaN(answer('pDt')) || isNaN(answer('pPhi'))) {
    $('pTruth').textContent = 'Enter both answers to see the settings.';
    return;
  }
  const order = ph.phi > 0 ? 'CH2 leads CH1' : ph.phi < 0 ? 'CH2 lags CH1' : 'the two are in phase';
  $('pTruth').textContent = `CH2 phase ${ph.phi}°: ${order}, with Δt = ${formatEng(dt, 's')}.`;
}

// Build the phase bench controls.
function buildPhase() {
  const box = $('pKnobs');
  const div = (v) => v.toFixed(2) + ' div';
  pui.phi = rangeControl(box, 'CH2 phase', -175, 175, 5, ph.phi, (v) => v + '°', (v) => { ph.phi = v; drawPhase(); });
  pui.tdiv = selectControl(box, 'Time', scaleOptions(steps125(2e-5, 5e-4), 's'), ph.tdiv, (v) => { ph.tdiv = Number(v); drawPhase(); });
  rangeControl(box, 'Cursor 1', -5, 5, 0.02, ph.c1, div, (v) => { ph.c1 = v; drawPhase(); });
  rangeControl(box, 'Cursor 2', -5, 5, 0.02, ph.c2, div, (v) => { ph.c2 = v; drawPhase(); });
  $('pHide').addEventListener('click', hidePhase);
  $('pOwn').addEventListener('click', ownPhase);
  $('pCheck').addEventListener('click', checkPhase);
  drawPhase();
}

/* ───────── 8 · load bench ───────── */

const R_OUT = 50, R_SCOPE = 1e6, R_SMALL = 49.9;
const load = { setting: '50', kind: 'r50', vset: 3, r1: 100, r2: 220 };

// Two resistances in parallel.
function par(a, b) {
  return a * b / (a + b);
}

// Voltages of the generator and its load. Probe on each measured node: 1 MΩ to ground.
function solveLoad() {
  // the source voltage that makes the display right for the assumed load
  const voc = load.setting === '50' ? load.vset * (R_OUT + R_OUT) / R_OUT : load.vset;
  let rl = R_SCOPE;
  if (load.kind === 'r50') rl = par(R_SMALL, R_SCOPE);
  if (load.kind === 'div') rl = par(load.r1 + par(load.r2, R_SCOPE), R_SCOPE);
  const v1 = voc * rl / (rl + R_OUT);
  const v2 = load.kind === 'div' ? v1 * par(load.r2, R_SCOPE) / (load.r1 + par(load.r2, R_SCOPE)) : null;
  return { voc, rl, v1, v2 };
}

// Schematic of the source, its 50 Ω resistor and the chosen load.
function drawLoad(r) {
  const svg = $('lSch');
  svg.textContent = '';
  const s = schematic(svg);
  s.acsource(50, 200, 50, 60, {});
  s.text(22, 224, 'source ' + formatEng(r.voc, 'Vpp'));
  s.resistor(50, 60, 190, 60, { label: 'inside', value: '50 Ω' });
  svgEl('rect', { x: 14, y: 14, width: 164, height: 218, rx: 10, fill: 'none', stroke: '#6a6975', 'stroke-dasharray': '6 4' }, svg);
  s.text(20, 30, 'generator');
  s.wire([[190, 60], [260, 60]]);
  s.terminal(190, 60);
  s.text(196, 48, 'V1');
  s.ground(260, 200);
  s.wire([[50, 200], [260, 200]]);
  if (load.kind === 'r50') {
    s.resistor(260, 60, 260, 200, { label: formatEng(R_SMALL, 'Ω') });
  } else if (load.kind === 'scope') {
    s.resistor(260, 60, 260, 200, { label: 'scope input', value: '1 MΩ' });
  } else {
    s.wire([[260, 60], [330, 60]]);
    s.resistor(330, 60, 330, 130, { label: 'R1', value: formatEng(load.r1, 'Ω') });
    s.resistor(330, 130, 330, 200, { label: 'R2', value: formatEng(load.r2, 'Ω') });
    s.wire([[330, 200], [260, 200]]);
    s.wire([[330, 130], [300, 130]]);
    s.terminal(300, 130);
    s.text(290, 120, 'V2', 'end');
  }
}

// Recompute the load bench.
function updateLoad() {
  const r = solveLoad();
  const entries = [
    ['Front panel shows', formatEng(load.vset, 'Vpp')],
    ['Hidden source voltage', formatEng(r.voc, 'Vpp')],
    ['Load seen by generator', formatEng(r.rl, 'Ω')],
    ['V1 at the output', formatEng(r.v1, 'Vpp')],
  ];
  if (r.v2 !== null) entries.push(['V2 across R2', formatEng(r.v2, 'Vpp')]);
  entries.push(['V1 / front panel', (r.v1 / load.vset).toFixed(3)]);
  $('lOut').innerHTML = entries.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  drawLoad(r);
}

// Build the load bench controls.
function buildLoad() {
  const box = $('lKnobs');
  selectControl(box, 'Load setting', [['50', '50 Ω'], ['hz', 'High-Z']], load.setting, (v) => { load.setting = v; updateLoad(); });
  entryControl(box, 'Amplitude (V<sub>pp</sub>)', String(load.vset), 0.02, 10, 'Vpp', (v) => { load.vset = v; updateLoad(); });
  selectControl(box, 'Connected', [['r50', '49.9 Ω resistor'], ['scope', 'Scope only'], ['div', 'Divider']], load.kind, (v) => {
    load.kind = v;
    for (const el of [r1, r2]) el.disabled = v !== 'div';
    updateLoad();
  });
  const r1 = entryControl(box, 'Divider R1 (Ω)', String(load.r1), 10, 1e7, 'Ω', (v) => { load.r1 = v; updateLoad(); });
  const r2 = entryControl(box, 'Divider R2 (Ω)', String(load.r2), 10, 1e7, 'Ω', (v) => { load.r2 = v; updateLoad(); });
  r1.disabled = r2.disabled = true;
  updateLoad();
}

/* ───────── 10 · self-check ───────── */

const QUESTIONS = [
  { q: 'On the screen one cycle of a sine wave spans 4 divisions at 250 µs/div. What is its frequency?',
    opts: ['250 Hz', '1 kHz', '4 kHz'], a: 1,
    why: 'T = 4 × 250 µs = 1 ms, so f = 1/T = 1 kHz.' },
  { q: 'A sine wave has V<sub>pp</sub> = 6 V and no offset. What is its RMS value?',
    opts: ['2.12 V', '3.00 V', '4.24 V'], a: 0,
    why: 'V<sub>m</sub> = 3 V and V<sub>rms</sub> = 3 V / √2 = 2.12 V.' },
  { q: 'A signal is 50 mV<sub>pp</sub> riding on a 4 V offset. How do you make the 50 mV variation fill several divisions?',
    opts: ['Reduce the time per division', 'Switch to AC coupling, then reduce the volts per division', 'Raise the trigger level to 4 V'], a: 1,
    why: 'AC coupling removes the 4 V mean, so the fine vertical scale no longer pushes the trace off the screen.' },
  { q: 'Two 500 Hz sine waves are triggered on CH1. CH2 makes its rising middle crossing 0.25 ms after CH1. The phase of CH2 relative to CH1 is',
    opts: ['+45°', '−45°', '−90°'], a: 1,
    why: 'T = 2 ms, so 0.25 ms is one eighth of a period, 45°. CH2 crosses later, so it lags: −45°.' },
  { q: 'A generator set to 50 Ω displays 4 V<sub>pp</sub>. It drives a 150 Ω resistor. What is the voltage across the resistor?',
    opts: ['4 V<sub>pp</sub>', '6 V<sub>pp</sub>', '8 V<sub>pp</sub>'], a: 1,
    why: 'The source behind the 50 Ω resistor is 8 V<sub>pp</sub>; the divider gives 8 × 150 / (150 + 50) = 6 V<sub>pp</sub>.' },
  { q: 'The probe switch is on 10× but the scope is set for a 1× probe. A 2 V signal reads',
    opts: ['0.2 V', '2 V', '20 V'], a: 0,
    why: 'The probe passes one tenth of the voltage and the scope does not multiply it back.' },
  { q: 'Where does the ground clip of a scope probe go in a circuit driven by a function generator?',
    opts: ['On either end of the part being measured', 'On the ground node of the circuit', 'It can be left on any node, since the scope floats'], a: 1,
    why: 'The clip is earth ground. On any other node it connects that node to ground.' },
];

drawFigure();
buildTrainer();
buildReading();
buildPhase();
buildLoad();
selfCheck($('quiz'), QUESTIONS);
