// Chapter "First-Order Circuits": circuit drawings and the interactive figures.

import { $, svgEl, formatEng, parseEng, slider } from '../lib/ui.js';
import { plot, sample } from '../lib/plot.js';
import { schematic } from '../lib/schematic.js';
import { initChapter } from '../lib/book.js';

const BLUE = '#2a62a8', AMBER = '#b7791f', ROSE = '#b33366', GREEN = '#217a4e', GRAY = '#6a6975';
const narrow = window.matchMedia('(max-width: 600px)');

/* ───────── helpers ───────── */

// Give a plot svg a viewBox suited to the window width, so that its text stays readable.
function fit(svg, height, smallHeight) {
  svg.setAttribute('viewBox', narrow.matches ? `0 0 360 ${smallHeight}` : `0 0 640 ${height}`);
}

// The first-order general solution: from x0 at t = 0 toward xf with time constant tau.
function firstOrder(t, x0, xf, tau) {
  return xf + (x0 - xf) * Math.exp(-t / tau);
}

// Fill a definition list with [name, value] rows.
function readout(dl, rows) {
  dl.innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
}

// Mark one button of a group as pressed.
function press(buttons, chosen) {
  for (const button of buttons) {
    button.classList.toggle('on', button === chosen);
    button.setAttribute('aria-pressed', String(button === chosen));
  }
}

// Call onTime(x value) while the pointer drags on a plot. `axis` returns the current { min, max }.
// The left and right margins match the ones lib/plot.js uses.
function dragX(svg, axis, onStart, onTime) {
  let active = false;
  // pointer position converted to the x value of the plot
  function valueAt(ev) {
    const box = svg.getBoundingClientRect();
    const width = Number(svg.getAttribute('viewBox').split(/\s+/)[2]);
    const px = (ev.clientX - box.left) / box.width * width;
    const { min, max } = axis();
    const f = Math.min(1, Math.max(0, (px - 58) / (width - 58 - 16)));
    return min + f * (max - min);
  }
  svg.addEventListener('pointerdown', (ev) => {
    active = true;
    svg.setPointerCapture(ev.pointerId);
    onStart(valueAt(ev));
    onTime(valueAt(ev));
  });
  svg.addEventListener('pointermove', (ev) => { if (active) onTime(valueAt(ev)); });
  svg.addEventListener('pointerup', () => { active = false; });
  svg.addEventListener('pointercancel', () => { active = false; });
}

/* ───────── static schematics ───────── */

// A box with a caption, used to stand for "the rest of the circuit".
function box(svg, x, y, w, h, lines) {
  svgEl('rect', { x, y, width: w, height: h, rx: 10, fill: '#f6f2ea', stroke: '#8a8894', 'stroke-width': 1.5 }, svg);
  lines.forEach((line, i) => {
    svgEl('text', { x: x + w / 2, y: y + h / 2 + 5 + (i - (lines.length - 1) / 2) * 17, 'text-anchor': 'middle' }, svg, line);
  });
}

function drawReduce() {
  const svg = $('schReduce');
  const s = schematic(svg);
  box(svg, 10, 30, 110, 110, ['sources', 'and', 'resistors']);
  s.wire([[120, 40], [160, 40]]);
  s.wire([[120, 130], [160, 130]]);
  s.capacitor(160, 40, 160, 130, { label: 'C' });
  s.text(205, 92, '=', 'middle');
  s.vsource(270, 130, 270, 40, { label: 'VTh', side: -1 });
  s.resistor(270, 40, 400, 40, { label: 'RTh' });
  s.capacitor(400, 40, 400, 130, { label: 'C' });
  s.wire([[400, 130], [270, 130]]);
  s.vlabel(448, 55, 448, 118, 'vC');
}

function drawNatural() {
  const svg = $('schNatural');
  const s = schematic(svg);
  s.capacitor(50, 30, 50, 140, { label: 'C', side: -1 });
  s.wire([[50, 30], [150, 30]]);
  s.resistor(150, 30, 150, 140, { label: 'R' });
  s.wire([[150, 140], [50, 140]]);
  s.vlabel(80, 55, 80, 115, 'v');
  s.inductor(290, 30, 290, 140, { label: 'L', side: -1 });
  s.wire([[290, 30], [410, 30]]);
  s.resistor(410, 30, 410, 140, { label: 'R' });
  s.wire([[410, 140], [290, 140]]);
  s.arrow(320, 18, 380, 18, { label: '' });
  s.text(350, 48, 'i', 'middle', AMBER);
}

function drawStep() {
  const svg = $('schStep');
  const s = schematic(svg);
  for (const [x, kind] of [[45, 'capacitor'], [290, 'inductor']]) {
    s.vsource(x, 150, x, 40, { label: 'Vs', side: -1 });
    s.sw(x, 40, x + 60, 40, { label: 't = 0' });
    s.resistor(x + 60, 40, x + 140, 40, { label: 'R' });
    s[kind](x + 140, 40, x + 140, 150, { label: kind === 'capacitor' ? 'C' : 'L' });
    s.wire([[x + 140, 150], [x, 150]]);
  }
  s.vlabel(163, 68, 163, 122, 'v');
  s.arrow(408, 55, 408, 85);
  s.text(398, 75, 'i', 'middle', AMBER);
}

// A two-position switch: pole at (px, py), contacts a and b; `to` is the contact the blade touches.
function selector(svg, pole, a, b, to) {
  const on = to === 'a' ? a : b, off = to === 'a' ? b : a;
  svgEl('line', { x1: pole[0], y1: pole[1], x2: off[0], y2: off[1], stroke: GRAY, 'stroke-width': 1.5, 'stroke-dasharray': '3 4' }, svg);
  svgEl('line', { x1: pole[0], y1: pole[1], x2: on[0], y2: on[1], stroke: '#26252e', 'stroke-width': 2.2 }, svg);
  for (const [x, y] of [pole, a, b]) svgEl('circle', { cx: x, cy: y, r: 3.5, fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, svg);
}

function drawExamples() {
  let svg = $('schEx1'), s = schematic(svg);
  s.vsource(60, 140, 60, 35, { label: '12 V', side: -1 });
  s.wire([[60, 35], [120, 35]]);
  s.wire([[60, 140], [320, 140]]);
  selector(svg, [170, 60], [120, 35], [220, 35], 'b');
  s.text(112, 25, 'source', 'middle');
  s.wire([[170, 60], [170, 70]]);
  s.capacitor(170, 70, 170, 140, { label: '22 µF', side: -1 });
  s.wire([[220, 35], [320, 35]]);
  s.resistor(320, 35, 320, 140, { label: '47 kΩ', side: -1 });

  svg = $('schEx2'); s = schematic(svg);
  s.vsource(45, 150, 45, 40, { label: '6 V', side: 1 });
  s.resistor(45, 40, 145, 40, { label: '150 Ω' });
  s.sw(145, 40, 215, 40, { label: 'opens at t = 0' });
  s.wire([[215, 40], [340, 40]]);
  s.inductor(240, 40, 240, 150, { label: '33 mH', side: -1 });
  s.resistor(340, 40, 340, 150, { label: '2.2 kΩ', side: -1 });
  s.wire([[340, 150], [45, 150]]);
  s.dot(240, 40); s.dot(240, 150);
  s.text(258, 70, '+', 'start', BLUE); s.text(258, 99, 'vL', 'start', BLUE); s.text(258, 130, '−', 'start', BLUE);

  svg = $('schEx3'); s = schematic(svg);
  s.vsource(55, 150, 55, 40, { label: '15 V', side: -1 });
  s.resistor(55, 40, 165, 40, { label: 'R1 4.7 kΩ' });
  s.wire([[165, 40], [200, 40]]);
  s.capacitor(200, 40, 200, 150, { label: '4.7 µF', side: -1 });
  s.sw(200, 40, 320, 40, { label: 't = 0' });
  s.resistor(320, 40, 320, 150, { label: 'R2', value: '10 kΩ' });
  s.wire([[320, 150], [55, 150]]);
  s.dot(200, 40); s.dot(200, 150);

  svg = $('schEx4'); s = schematic(svg);
  s.vsource(50, 165, 50, 60, { label: '9 V', side: -1 });
  s.resistor(50, 60, 165, 60, { label: 'R1 330 Ω' });
  s.resistor(165, 60, 300, 60, { value: 'R2 680 Ω', side: -1 });
  s.wire([[170, 60], [170, 25]]);
  s.sw(170, 25, 290, 25);
  s.text(230, 45, 't = 0', 'middle');
  s.wire([[290, 25], [290, 60]]);
  s.dot(170, 60); s.dot(290, 60);
  s.inductor(300, 60, 300, 165, { label: '47 mH' });
  s.wire([[300, 165], [50, 165]]);

  svg = $('schEx5'); s = schematic(svg);
  s.vsource(45, 160, 45, 35, { label: '10 V', side: 1 });
  s.resistor(45, 35, 145, 35, { label: '15 kΩ' });
  selector(svg, [200, 65], [150, 35], [250, 95], 'a');
  s.text(158, 26, 'a'); s.text(258, 92, 'b');
  s.wire([[145, 35], [150, 35]]);
  s.wire([[200, 65], [200, 75]]);
  s.capacitor(200, 75, 200, 160, { label: '0.68 µF', side: -1 });
  s.wire([[250, 95], [310, 95]]);
  s.resistor(310, 95, 310, 160, { label: '33 kΩ' });
  s.wire([[45, 160], [310, 160]]);

  svg = $('schEx6'); s = schematic(svg);
  s.squaresource(60, 140, 60, 40, { label: 'source', side: 1 });
  s.resistor(60, 40, 230, 40, { label: 'R' });
  s.wire([[230, 40], [320, 40]]);
  s.capacitor(240, 40, 240, 140, { label: '8.2 nF', side: -1 });
  s.wire([[60, 140], [320, 140]]);
  s.dot(240, 40); s.dot(240, 140);
  s.terminal(320, 40); s.terminal(320, 140);
  s.vlabel(320, 62, 320, 118, 'out');
}

/* ───────── fraction table ───────── */

function fillFractions() {
  const times = [1, 2, 3, 5];
  const row = (name, fn) => `<tr><td>${name}</td>` + times.map((n) => `<td class="num">${(100 * fn(n)).toFixed(1)}%</td>`).join('') + '</tr>';
  $('fractions').innerHTML = '<tr><th>time</th>' + times.map((n) => `<th>${n} τ</th>`).join('') + '</tr>' +
    row('left: e<sup>−t/τ</sup>', (n) => Math.exp(-n)) +
    row('completed', (n) => 1 - Math.exp(-n));
}

/* ───────── time marker with tangent ───────── */

const settle = { rising: false, t: 1 };   // t in units of tau
let settleSlider;

function drawSettle() {
  const svg = $('setPlot');
  fit(svg, 300, 260);
  const x0 = settle.rising ? 0 : 1, xf = settle.rising ? 1 : 0;
  const curve = (t) => firstOrder(t, x0, xf, 1);
  const t = settle.t, x = curve(t);
  plot(svg, {
    x: { min: 0, max: 7, label: 'time t / τ', eng: false },
    y: { min: -0.08, max: 1.12, label: 'x / total change' },
    series: [
      { points: sample(curve, 0, 7), color: BLUE },
      { points: [[t, x], [t + 1, xf]], color: ROSE, dash: '6 4', width: 2 },
    ],
    hlines: [{ y: xf, color: GRAY, label: 'final value' }],
    vlines: [{ x: t, color: ROSE }, { x: t + 1, color: GRAY }],
    marks: [{ x: t, y: x, color: ROSE }, { x: t + 1, y: xf, color: ROSE, label: 't + τ' }],
  });
  const left = Math.exp(-t);
  readout($('setOut'), [
    ['time', t.toFixed(2) + ' τ'],
    ['value', x.toFixed(3) + ' of the total change'],
    ['still to go', (100 * left).toFixed(1) + '%'],
    ['completed', (100 * (1 - left)).toFixed(1) + '%'],
    ['slope', ((xf - x) > 0 ? '+' : '−') + left.toFixed(3) + ' per τ'],
  ]);
}

function buildSettle() {
  settleSlider = slider($('setSliders'), { label: 'time t', min: 0, max: 6, value: settle.t, step: 0.01, format: (v) => v.toFixed(2) + ' τ' },
    (v) => { settle.t = v; if (settleSlider) drawSettle(); });
  const buttons = [$('setFall'), $('setRise')];
  buttons.forEach((button) => button.addEventListener('click', () => {
    press(buttons, button);
    settle.rising = button === $('setRise');
    drawSettle();
  }));
  dragX($('setPlot'), () => ({ min: 0, max: 7 }), () => {}, (v) => settleSlider.set(Math.min(6, v)));
  drawSettle();
}

/* ───────── energy bars ───────── */

const EN_C = 100e-6;   // capacitance, farads
const en = { V: 10, Ra: 100, Rb: 1000, t: 0.02 };
let enReady = false;

// Energies delivered, stored and dissipated from the start of charging until time t.
function energies(V, C, R, t) {
  const e = Math.exp(-t / (R * C));
  return {
    source: C * V * V * (1 - e),
    stored: 0.5 * C * V * V * (1 - e) * (1 - e),
    heat: 0.5 * C * V * V * (1 - e * e),
  };
}

function drawEnergy() {
  if (!enReady) return;
  const svg = $('enBars');
  fit(svg, 300, 300);
  svg.textContent = '';
  const [, , W, H] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const top = 34, base = H - 48, full = EN_C * en.V * en.V;
  const groups = [['A', en.Ra], ['B', en.Rb]];
  const parts = [['source', 'delivered', AMBER], ['stored', 'stored', BLUE], ['heat', 'heat', ROSE]];
  const text = (x, y, str, extra = {}) => svgEl('text', { x, y, 'text-anchor': 'middle', 'font-size': 13, fill: '#26252e', ...extra }, svg, str);
  svgEl('line', { x1: 8, y1: base, x2: W - 8, y2: base, stroke: '#26252e' }, svg);
  // dashed levels at C V squared and half of it
  for (const [level, label] of [[1, 'C V²'], [0.5, '½ C V²']]) {
    const y = base - level * (base - top);
    svgEl('line', { x1: 8, y1: y, x2: W - 8, y2: y, stroke: GRAY, 'stroke-dasharray': '4 4' }, svg);
  }
  const groupW = W / 2;
  groups.forEach(([name, R], g) => {
    const w = energies(en.V, EN_C, R, en.t);
    const barW = groupW / 4.6;
    parts.forEach(([key, label, color], i) => {
      const x = g * groupW + groupW / 2 + (i - 1) * (barW + 6) - barW / 2;
      const h = w[key] / full * (base - top);
      svgEl('rect', { x, y: base - h, width: barW, height: h, fill: color, 'data-key': name + key }, svg);
      text(x + barW / 2, base + 15, label);
    });
    text(g * groupW + groupW / 2, base + 36, `${name}: R = ${formatEng(R, 'Ω')}`, { 'font-weight': 700 });
  });
  // level names go on top of the bars, with a white outline so that they stay readable
  for (const [level, label] of [[1, 'C V²'], [0.5, '½ C V²']]) {
    text(W / 2, base - level * (base - top) - 4, label, { fill: GRAY, stroke: '#fff', 'stroke-width': 4, 'paint-order': 'stroke' });
  }
  const a = energies(en.V, EN_C, en.Ra, en.t), b = energies(en.V, EN_C, en.Rb, en.t);
  const line = (w, R) => `delivered ${formatEng(w.source, 'J')}, stored ${formatEng(w.stored, 'J')}, heat ${formatEng(w.heat, 'J')} (τ = ${formatEng(R * EN_C, 's')})`;
  readout($('enOut'), [['A', line(a, en.Ra)], ['B', line(b, en.Rb)]]);
}

function buildEnergy() {
  const box = $('enSliders');
  slider(box, { label: 'source V', min: 1, max: 20, value: en.V, step: 0.5, format: (v) => v.toFixed(1) + ' V' }, (v) => { en.V = v; drawEnergy(); });
  slider(box, { label: 'resistor A', min: 10, max: 10e3, value: en.Ra, log: true, step: 0.001, format: (v) => formatEng(v, 'Ω') }, (v) => { en.Ra = v; drawEnergy(); });
  slider(box, { label: 'resistor B', min: 10, max: 10e3, value: en.Rb, log: true, step: 0.001, format: (v) => formatEng(v, 'Ω') }, (v) => { en.Rb = v; drawEnergy(); });
  slider(box, { label: 'time t', min: 1e-4, max: 10, value: en.t, log: true, step: 0.001, format: (v) => formatEng(v, 's') }, (v) => { en.t = v; drawEnergy(); });
  enReady = true;
  drawEnergy();
}

/* ───────── what jumps ───────── */

const JUMP_C = 0.47e-6, JUMP_L = 47e-3;
const jump = { kind: 'C', Va: 2, Vb: 8, R: 1000 };
let jumpReady = false;

// Values and time functions of the series circuit whose source steps from Va to Vb at t = 0.
function jumpCircuit() {
  const { Va, Vb, R, kind } = jump;
  const source = (t) => (t < 0 ? Va : Vb);
  if (kind === 'C') {
    const tau = R * JUMP_C;
    const state = (t) => (t < 0 ? Va : firstOrder(t, Va, Vb, tau));
    const other = (t) => (source(t) - state(t)) / R;
    return { tau, source, state, other };
  }
  const tau = JUMP_L / R;
  const state = (t) => (t < 0 ? Va / R : firstOrder(t, Va / R, Vb / R, tau));
  const other = (t) => source(t) - R * state(t);
  return { tau, source, state, other };
}

// Samples on both sides of t = 0, so that a jump is drawn as a vertical edge.
function twoSided(fn, t1, t2) {
  return [...sample(fn, t1, -1e-12, 40), ...sample(fn, 0, t2, 240)];
}

// Axis limits that hold all the values with some room, even when they are all equal.
function limits(values) {
  let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  if (hi - lo < 1e-9) hi = lo + 1;
  const room = (hi - lo) * 0.18;
  return { min: lo - room, max: hi + room };
}

function drawJump() {
  if (!jumpReady) return;
  const c = jumpCircuit();
  const t1 = -2 * c.tau, t2 = 6 * c.tau;
  const isC = jump.kind === 'C';
  // plot currents in milliamperes
  const scaleState = isC ? 1 : 1000, scaleOther = isC ? 1000 : 1;
  const state = (t) => c.state(t) * scaleState, other = (t) => c.other(t) * scaleOther;
  const top = $('jumpTop'), bottom = $('jumpBottom');
  fit(top, 210, 220);
  fit(bottom, 200, 210);
  const time = { min: t1, max: t2, label: 'time (s)' };
  const topSeries = [{ points: twoSided(state, t1, t2), color: BLUE, label: isC ? 'vC (V)' : 'iL (mA)' }];
  if (isC) topSeries.unshift({ points: twoSided(c.source, t1, t2), color: AMBER, dash: '6 4', label: 'source (V)' });
  plot(top, {
    x: time,
    y: { ...limits(isC ? [jump.Va, jump.Vb] : [state(t1), 1000 * jump.Vb / jump.R]), label: isC ? 'volts' : 'milliamperes' },
    series: topSeries, vlines: [{ x: 0, color: GRAY }], legend: jump.Vb >= jump.Va ? 'br' : 'tr',
  });
  plot(bottom, {
    x: time,
    y: { ...limits([other(0), other(t1)]), label: isC ? 'iC (mA)' : 'vL (V)' },
    series: [{ points: twoSided(other, t1, t2), color: ROSE }], vlines: [{ x: 0, color: GRAY }],
    marks: [{ x: 0, y: other(-1e-12), color: GRAY }, { x: 0, y: other(0), color: ROSE }],
  });
  const before = -1e-12;
  const volts = (v) => v.toFixed(2) + ' V', amps = (i) => (1000 * i).toFixed(2) + ' mA';
  const rows = isC
    ? [['capacitor voltage', c.state, volts], ['capacitor current', c.other, amps], ['resistor voltage', (t) => c.other(t) * jump.R, volts]]
    : [['inductor current', c.state, amps], ['inductor voltage', c.other, volts], ['resistor voltage', (t) => c.state(t) * jump.R, volts]];
  $('jumpTable').innerHTML = '<tr><th></th><th>at 0<sup>−</sup></th><th>at 0<sup>+</sup></th><th></th></tr>' + rows.map(([name, fn, show]) => {
    const a = fn(before), b = fn(0);
    const jumps = Math.abs(b - a) > 1e-9 * Math.max(1e-3, Math.abs(a), Math.abs(b));
    return `<tr><td>${name}</td><td class="num">${show(a)}</td><td class="num">${show(b)}</td><td>${jumps ? 'jumps' : 'no jump'}</td></tr>`;
  }).join('') + `<tr><td>time constant</td><td class="num" colspan="3">${formatEng(c.tau, 's')} (${isC ? 'C = 0.47 µF' : 'L = 47 mH'})</td></tr>`;
}

function buildJump() {
  const box = $('jumpSliders');
  const volts = (v) => v.toFixed(1) + ' V';
  slider(box, { label: 'source before', min: -10, max: 10, value: jump.Va, step: 0.5, format: volts }, (v) => { jump.Va = v; drawJump(); });
  slider(box, { label: 'source after', min: -10, max: 10, value: jump.Vb, step: 0.5, format: volts }, (v) => { jump.Vb = v; drawJump(); });
  slider(box, { label: 'R', min: 220, max: 4700, value: jump.R, log: true, step: 0.001, format: (v) => formatEng(v, 'Ω') }, (v) => { jump.R = v; drawJump(); });
  const buttons = [$('jumpC'), $('jumpL')];
  buttons.forEach((button) => button.addEventListener('click', () => {
    press(buttons, button);
    jump.kind = button === $('jumpC') ? 'C' : 'L';
    drawJump();
  }));
  jumpReady = true;
  drawJump();
}

/* ───────── three-step method ───────── */

// [key, label, unit, starting value, may be zero or negative]
const TS_FIELDS = [
  ['V1', 'V₁', 'V', '12', true], ['R1', 'R₁', 'Ω', '2.2k', false],
  ['V2', 'V₂', 'V', '-6', true], ['R2', 'R₂', 'Ω', '3.3k', false],
  ['R3', 'R₃', 'Ω', '6.8k', false], ['C', 'C', 'F', '1u', false], ['L', 'L', 'H', '33m', false],
];
const ts = { kind: 'C' };

// A number from a text field: sign allowed, SI prefixes as on the bench.
function fieldValue(text) {
  const t = text.trim().replace('−', '-');
  return t.startsWith('-') ? -parseEng(t.slice(1)) : parseEng(t);
}

// x(0+), x(inf), Thevenin resistance and tau of the switched circuit.
function threeStep(v) {
  const rTh = v.R2 * v.R3 / (v.R2 + v.R3);
  if (ts.kind === 'C') {
    return { x0: v.V1 * v.R3 / (v.R1 + v.R3), xf: v.V2 * v.R3 / (v.R2 + v.R3), rTh, tau: rTh * v.C };
  }
  // in steady state the inductor shorts R3, so its current is the source current
  return { x0: v.V1 / v.R1, xf: v.V2 / v.R2, rTh, tau: v.L / rTh };
}

function drawTsCircuit(v) {
  const svg = $('tsSch');
  svg.textContent = '';
  const s = schematic(svg);
  const isC = ts.kind === 'C';
  s.vsource(62, 210, 62, 40, { label: 'V₁', value: formatEng(v.V1, 'V'), side: -1 });
  s.resistor(62, 40, 200, 40, { label: 'R₁ ' + formatEng(v.R1, 'Ω') });
  s.vsource(140, 210, 140, 110, { label: 'V₂', value: formatEng(v.V2, 'V'), side: -1 });
  s.resistor(140, 110, 200, 110, { value: 'R₂ ' + formatEng(v.R2, 'Ω') });
  selector(svg, [238, 70], [200, 40], [200, 110], 'b');
  s.text(204, 30, 'a'); s.text(200, 130, 'b', 'middle');
  s.wire([[238, 70], [366, 70]]);
  s.resistor(300, 70, 300, 210, { label: 'R₃', value: formatEng(v.R3, 'Ω'), side: 1 });
  if (isC) s.capacitor(366, 70, 366, 210, { label: 'C', value: formatEng(v.C, 'F') });
  else s.inductor(366, 70, 366, 210, { label: 'L', value: formatEng(v.L, 'H') });
  s.wire([[366, 210], [62, 210]]);
  s.dot(300, 70); s.dot(300, 210); s.dot(140, 210);
  s.ground(220, 210);
  s.text(250, 62, 't = 0');
  s.text(372, 62, isC ? '+ vC' : 'iL ↓', 'middle', BLUE);
}

function drawThreeStep() {
  const v = {};
  const bad = [];
  for (const [key, label, , , signed] of TS_FIELDS) {
    const input = $('ts_' + key);
    v[key] = fieldValue(input.value);
    const ok = isFinite(v[key]) && (signed || v[key] > 0);
    input.setAttribute('aria-invalid', String(!ok));
    input.style.borderColor = ok ? '' : ROSE;
    if (!ok) bad.push(label);
  }
  $('ts_C').parentElement.style.display = ts.kind === 'C' ? '' : 'none';
  $('ts_L').parentElement.style.display = ts.kind === 'L' ? '' : 'none';
  const unused = ts.kind === 'C' ? 'L' : 'C';
  const wrong = bad.filter((name) => name !== unused);
  if (wrong.length) {
    readout($('tsOut'), [['check', 'enter a valid value for ' + wrong.join(', ') + ' (resistance, capacitance and inductance must be positive)']]);
    return;
  }
  drawTsCircuit(v);
  const r = threeStep(v);
  const isC = ts.kind === 'C';
  const unit = isC ? 'V' : 'A', name = isC ? 'vC' : 'iL';
  const scale = isC ? 1 : 1000;
  const x = (t) => scale * (t < 0 ? r.x0 : firstOrder(t, r.x0, r.xf, r.tau));
  const svg = $('tsPlot');
  fit(svg, 260, 250);
  plot(svg, {
    x: { min: -2 * r.tau, max: 6 * r.tau, label: 'time (s)' },
    y: { ...limits([scale * r.x0, scale * r.xf]), label: isC ? 'vC (V)' : 'iL (mA)' },
    series: [{ points: twoSided(x, -2 * r.tau, 6 * r.tau), color: BLUE }],
    hlines: [{ y: scale * r.xf, color: GREEN, label: 'final' }],
    vlines: [{ x: 0, color: GRAY }, { x: r.tau, color: ROSE, label: 'τ' }],
    marks: [{ x: 0, y: scale * r.x0, color: AMBER }, { x: r.tau, y: x(r.tau), color: ROSE }],
  });
  const show = (value) => (value === 0 ? '0 ' + unit : formatEng(value, unit, 4));
  const other = isC ? formatEng((r.xf - r.x0) / r.rTh, 'A', 4) : formatEng((r.xf - r.x0) * r.rTh, 'V', 4);
  readout($('tsOut'), [
    [`1. ${name}(0⁺) = ${name}(0⁻)`, show(r.x0)],
    [`2. ${name}(∞)`, show(r.xf)],
    ['3. RTh = R₂ ∥ R₃', formatEng(r.rTh, 'Ω', 4)],
    [isC ? 'τ = RTh C' : 'τ = L / RTh', formatEng(r.tau, 's', 4)],
    [`${name}(t), t ≥ 0`, `${show(r.xf)} + (${show(r.x0 - r.xf)}) e^(−t/τ)`],
    [isC ? 'iC(0⁺), which jumps' : 'vL(0⁺), which jumps', other],
  ]);
}

function buildThreeStep() {
  const holder = $('tsInputs');
  for (const [key, label, unit, value] of TS_FIELDS) {
    const wrap = document.createElement('label');
    wrap.innerHTML = `${label} <input type="text" id="ts_${key}" value="${value}" inputmode="text"> ${unit}`;
    holder.appendChild(wrap);
    wrap.querySelector('input').addEventListener('input', drawThreeStep);
  }
  const buttons = [$('tsC'), $('tsL')];
  buttons.forEach((button) => button.addEventListener('click', () => {
    press(buttons, button);
    ts.kind = button === $('tsC') ? 'C' : 'L';
    drawThreeStep();
  }));
  drawThreeStep();
}

/* ───────── square wave ───────── */

const SQ_HIGH = 4;   // volts; the low level is 0 V
const sq = { half: 1, periods: 6 };   // half period in units of tau
let sqReady = false, sqHalf, sqPeriods;

// Capacitor voltage at the end of each half period, starting from rest.
function squareCorners(half, periods) {
  const corners = [0];
  for (let k = 0; k < 2 * periods; k++) {
    const target = k % 2 === 0 ? SQ_HIGH : 0;
    corners.push(firstOrder(half, corners[k], target, 1));
  }
  return corners;
}

function drawSquare() {
  if (!sqReady) return;
  const svg = $('sqPlot');
  fit(svg, 300, 280);
  const half = sq.half, n = Math.round(sq.periods);
  const corners = squareCorners(half, n);
  const output = [], input = [];
  for (let k = 0; k < 2 * n; k++) {
    const target = k % 2 === 0 ? SQ_HIGH : 0;
    input.push([k * half, target], [(k + 1) * half, target]);
    for (let i = 0; i <= 30; i++) output.push([k * half + half * i / 30, firstOrder(half * i / 30, corners[k], target, 1)]);
  }
  const a = Math.exp(-half);
  const vMax = SQ_HIGH / (1 + a), vMin = SQ_HIGH * a / (1 + a);
  plot(svg, {
    x: { min: 0, max: 2 * n * half, label: 'time t / τ', eng: false },
    y: { min: -0.2, max: 5.2, label: 'volts' },
    series: [
      { points: input, color: AMBER, label: 'input', width: 1.4 },
      { points: output, color: BLUE, label: 'vC' },
    ],
    hlines: [{ y: vMax, color: ROSE }, { y: vMin, color: ROSE }],
  });
  const last = corners[2 * n - 1] - corners[2 * n];
  readout($('sqOut'), [
    ['a = e<sup>−T/(2τ)</sup>', a.toFixed(4)],
    ['steady upper turning point', vMax.toFixed(3) + ' V'],
    ['steady lower turning point', vMin.toFixed(3) + ' V'],
    ['steady ripple', (vMax - vMin).toFixed(3) + ' V'],
    ['triangle estimate ΔV T/(4τ)', (SQ_HIGH * half / 2).toFixed(3) + ' V' + (half > 1.5 ? ' (not valid: T/2 is not small)' : '')],
    [`upper and lower points in period ${n}`, `${corners[2 * n - 1].toFixed(3)} V, ${corners[2 * n].toFixed(3)} V (swing ${last.toFixed(3)} V)`],
  ]);
}

function buildSquare() {
  const box = $('sqSliders');
  sqHalf = slider(box, { label: 'half period T/2', min: 0.05, max: 8, value: sq.half, log: true, step: 0.001, format: (v) => v.toPrecision(2) + ' τ' },
    (v) => { sq.half = v; drawSquare(); });
  sqPeriods = slider(box, { label: 'periods shown', min: 1, max: 40, value: sq.periods, step: 1, format: (v) => v.toFixed(0) },
    (v) => { sq.periods = v; drawSquare(); });
  $('sqLong').addEventListener('click', () => { sqPeriods.set(3); sqHalf.set(6); });
  $('sqShort').addEventListener('click', () => { sqPeriods.set(20); sqHalf.set(0.2); });
  sqReady = true;
  drawSquare();
}

/* ───────── two-point measurement ───────── */

const TP_END = 400e-6;   // length of the record, seconds
const TP_FINAL = 4;      // true final value, volts
const TP_N = 800;        // samples in the record
const tp = { tau: 45e-6, noise: 0.04, t1: 20e-6, t2: 90e-6, unit: [], show: false, dragging: 1 };
let tpReady = false, tpT1, tpT2;

// A new hidden time constant and a new set of unit-size noise samples (uniform in −1 to 1).
function newTrace() {
  tp.tau = (28 + 32 * Math.random()) * 1e-6;
  tp.unit = Array.from({ length: TP_N + 1 }, () => 2 * Math.random() - 1);
  tp.show = false;
}

// The measured (noisy) voltage at sample number i.
function measured(i) {
  return firstOrder(i * TP_END / TP_N, 0, TP_FINAL, tp.tau) + tp.noise * tp.unit[i];
}

// tau from two readings and the final value; NaN when a reading is at or past the final value.
function twoPoint(t1, x1, t2, x2, xf) {
  const ratio = (xf - x1) / (xf - x2);
  if (!(xf - x1 > 0 && xf - x2 > 0 && ratio !== 1)) return NaN;
  const tau = (t2 - t1) / Math.log(ratio);
  return tau > 0 ? tau : NaN;
}

function drawTwoPoint() {
  if (!tpReady) return;
  const svg = $('tpPlot');
  fit(svg, 300, 270);
  const trace = Array.from({ length: TP_N + 1 }, (_, i) => [i * TP_END / TP_N, measured(i)]);
  // final value: the mean of the last eighth of the record
  const tail = trace.slice(Math.floor(TP_N * 7 / 8));
  const xf = tail.reduce((sum, p) => sum + p[1], 0) / tail.length;
  const i1 = Math.round(tp.t1 / TP_END * TP_N), i2 = Math.round(tp.t2 / TP_END * TP_N);
  const p1 = trace[i1], p2 = trace[i2];
  plot(svg, {
    x: { min: 0, max: TP_END, label: 'time (s)' },
    y: { min: -0.3, max: 4.8, label: 'volts' },
    series: [{ points: trace, color: BLUE, width: 1.3 }],
    hlines: [{ y: xf, color: GREEN, label: 'final' }],
    vlines: [{ x: p1[0], color: AMBER }, { x: p2[0], color: ROSE }],
    marks: [{ x: p1[0], y: p1[1], color: AMBER, label: '1' }, { x: p2[0], y: p2[1], color: ROSE, label: '2' }],
  });
  // order the two points in time, so that the formula also works when they are swapped
  const [early, late] = i1 <= i2 ? [p1, p2] : [p2, p1];
  const estimate = twoPoint(early[0], early[1], late[0], late[1], xf);
  // the two worst cases when each reading may be wrong by the noise amplitude
  const high = twoPoint(early[0], early[1] + tp.noise, late[0], late[1] - tp.noise, xf);
  const low = twoPoint(early[0], early[1] - tp.noise, late[0], late[1] + tp.noise, xf);
  const time = (t) => (t * 1e6).toFixed(1) + ' µs';
  const range = tp.noise === 0 ? 'no noise'
    : `${isFinite(low) ? time(low) : time(0)} to ${isFinite(high) ? time(high) : 'no upper limit'}`;
  const rows = [
    ['point 1', `${time(p1[0])}, ${p1[1].toFixed(3)} V`],
    ['point 2', `${time(p2[0])}, ${p2[1].toFixed(3)} V`],
    ['final value', xf.toFixed(3) + ' V'],
    ['τ from the two points', isFinite(estimate) ? time(estimate) : 'no answer: move the points apart or out of the tail'],
    ['range allowed by the noise', range],
  ];
  if (tp.show) {
    rows.push(['true τ', time(tp.tau) + (isFinite(estimate) ? ` (estimate off by ${((estimate / tp.tau - 1) * 100).toFixed(1)}%)` : '')]);
  }
  readout($('tpOut'), rows);
}

function buildTwoPoint() {
  newTrace();
  const box = $('tpSliders');
  const time = (v) => (v * 1e6).toFixed(1) + ' µs';
  tpT1 = slider(box, { label: 'point 1 at', min: 0, max: TP_END, value: tp.t1, step: 0.5e-6, format: time }, (v) => { tp.t1 = v; drawTwoPoint(); });
  tpT2 = slider(box, { label: 'point 2 at', min: 0, max: TP_END, value: tp.t2, step: 0.5e-6, format: time }, (v) => { tp.t2 = v; drawTwoPoint(); });
  slider(box, { label: 'noise (±)', min: 0, max: 0.15, value: tp.noise, step: 0.005, format: (v) => (v * 1000).toFixed(0) + ' mV' }, (v) => { tp.noise = v; drawTwoPoint(); });
  const show = $('tpShow');
  // keep the button's look in step with tp.show
  function showState() {
    show.classList.toggle('on', tp.show);
    show.setAttribute('aria-pressed', String(tp.show));
  }
  show.addEventListener('click', () => { tp.show = !tp.show; showState(); drawTwoPoint(); });
  $('tpNew').addEventListener('click', () => { newTrace(); showState(); drawTwoPoint(); });
  dragX($('tpPlot'), () => ({ min: 0, max: TP_END }),
    (t) => { tp.dragging = Math.abs(t - tp.t1) <= Math.abs(t - tp.t2) ? 1 : 2; },
    (t) => (tp.dragging === 1 ? tpT1 : tpT2).set(t));
  tpReady = true;
  drawTwoPoint();
}

/* ───────── time and frequency ───────── */

const TF_TAUS = [20e-6, 200e-6];

function drawTimeFrequency() {
  const stepSvg = $('tfStep'), freqSvg = $('tfFreq');
  fit(stepSvg, 230, 230);
  fit(freqSvg, 230, 230);
  const colors = [BLUE, AMBER];
  const names = TF_TAUS.map((tau) => 'τ = ' + formatEng(tau, 's'));
  plot(stepSvg, {
    x: { min: 0, max: 1e-3, label: 'time after the step (s)' },
    y: { min: 0, max: 1.15, label: 'vC / step' },
    series: TF_TAUS.map((tau, i) => ({ points: sample((t) => firstOrder(t, 0, 1, tau), 0, 1e-3), color: colors[i], label: names[i] })),
    legend: 'br',
  });
  const ratio = (f, tau) => 1 / Math.sqrt(1 + (2 * Math.PI * f * tau) ** 2);
  const cutoffs = TF_TAUS.map((tau) => 1 / (2 * Math.PI * tau));
  plot(freqSvg, {
    x: { min: 10, max: 1e5, log: true, label: 'frequency (Hz)' },
    y: { min: 0, max: 1.15, label: 'amplitude ratio' },
    series: TF_TAUS.map((tau, i) => ({ points: sample((f) => ratio(f, tau), 10, 1e5, 300, true), color: colors[i] })),
    marks: cutoffs.map((f, i) => ({ x: f, y: ratio(f, TF_TAUS[i]), color: colors[i], label: formatEng(f, 'Hz') })),
  });
}

/* ───────── start ───────── */

drawReduce();
drawNatural();
drawStep();
drawExamples();
fillFractions();
buildSettle();
buildEnergy();
buildJump();
buildThreeStep();
buildSquare();
buildTwoPoint();
drawTimeFrequency();
initChapter('first-order-circuits');

narrow.addEventListener('change', () => {
  drawSettle();
  drawEnergy();
  drawJump();
  drawThreeStep();
  drawSquare();
  drawTwoPoint();
  drawTimeFrequency();
});
