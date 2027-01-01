// B EE 200 course text, chapter "Capacitors and Inductors": the drawings and interactive figures.

import { $, svgEl, formatEng, parseEng, slider } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';
import { plot } from '../lib/plot.js';
import { initChapter } from '../lib/book.js';

const EPS0 = 8.854e-12; // permittivity of vacuum, F/m
const INK = '#26252e', BLUE = '#2a62a8', ORANGE = '#b8521c', GREEN = '#217a4e', GREY = '#9a9aa5';
const LABEL = { 'font-size': 13, 'font-family': '"Source Sans 3", sans-serif', fill: INK };

/* ───────── small helpers ───────── */

// Write text into an SVG.
function label(svg, x, y, str, anchor = 'middle', color = INK) {
  return svgEl('text', { ...LABEL, x, y, fill: color, 'text-anchor': anchor }, svg, str);
}

// Draw a line in an SVG.
function line(svg, x1, y1, x2, y2, color = INK, width = 2, dash = '') {
  return svgEl('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': width, 'stroke-dasharray': dash }, svg);
}

// Fill a <dl class="readout"> from [name, value] pairs.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

// A row of buttons of which one is selected. Calls onPick(key) on each click.
function buttons(container, choices, selected, onPick) {
  choices.forEach(([key, text]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.className = key === selected ? 'on' : '';
    b.setAttribute('aria-pressed', key === selected);
    b.addEventListener('click', () => {
      container.querySelectorAll('button').forEach((other) => {
        other.className = other === b ? 'on' : '';
        other.setAttribute('aria-pressed', other === b);
      });
      onPick(key);
    });
    container.append(b, ' ');
  });
}

// Give a graph a viewBox as wide as its box on screen, so that its text keeps its size on a phone.
function fitGraph(svg) {
  const height = svg.getAttribute('viewBox').split(' ')[3];
  const width = Math.round(Math.min(760, Math.max(280, svg.parentElement.clientWidth - 30)));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
}

// Choose an SI prefix for an axis whose largest magnitude is `max`.
function axisUnit(max, unit) {
  const steps = [[1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n']];
  const [scale, prefix] = steps.find(([s]) => max >= s) || steps[steps.length - 1];
  return { scale, name: prefix + unit };
}

// Plot one quantity against time. `points` are [t, value]; the y axis is scaled to the data.
function timeGraph(svg, points, span, symbol, unit, color, positive = false) {
  fitGraph(svg);
  const peak = Math.max(...points.map(([, y]) => Math.abs(y))) || 1;
  const u = axisUnit(peak, unit);
  const top = 1.2 * peak / u.scale;
  plot(svg, {
    x: { min: 0, max: span, label: 't (s)' },
    y: { min: positive ? 0 : -top, max: top, label: `${symbol} (${u.name})` },
    series: [{ points: points.map(([t, y]) => [t, y / u.scale]), color }],
  });
}

/* ───────── static drawings ───────── */

// A capacitor or inductor symbol with its voltage and current reference directions.
function drawElement(s, kind, x) {
  s.terminal(x, 30);
  s.terminal(x, 170);
  s[kind](x, 34, x, 166, { label: kind === 'capacitor' ? 'C' : 'L' });
  s.arrow(x - 16, 36, x - 16, 70, { label: 'i', side: -1 });
  s.vlabel(x + 44, 55, x + 44, 145, 'v');
}

// Parallel plates with their charge, beside the capacitor symbol.
function drawCapSymbol() {
  const svg = $('figCapSym');
  const s = schematic(svg);
  svgEl('rect', { x: 60, y: 62, width: 200, height: 10, fill: '#cfe2f8', stroke: INK }, svg);
  svgEl('rect', { x: 60, y: 118, width: 200, height: 10, fill: '#fbd9c4', stroke: INK }, svg);
  for (let i = 0; i < 8; i++) {
    const x = 74 + 24 * i;
    label(svg, x, 59, '+', 'middle', BLUE);
    label(svg, x, 142, '−', 'middle', ORANGE);
    s.arrow(x, 76, x, 114, { color: GREY });
  }
  label(svg, 160, 38, 'charge +q, area A');
  label(svg, 160, 164, 'charge −q');
  line(svg, 272, 72, 272, 118, INK, 1);
  line(svg, 266, 72, 278, 72, INK, 1);
  line(svg, 266, 118, 278, 118, INK, 1);
  label(svg, 282, 100, 'd', 'start');
  label(svg, 38, 99, 'field', 'middle', '#6a6975');
  drawElement(s, 'capacitor', 400);
}

// A coil on a core with its flux, beside the inductor symbol.
function drawIndSymbol() {
  const svg = $('figIndSym');
  const s = schematic(svg);
  svgEl('rect', { x: 50, y: 78, width: 240, height: 34, rx: 6, fill: '#e3ded4', stroke: INK }, svg);
  for (let i = 0; i < 7; i++) {
    const x = 88 + 26 * i;
    svgEl('path', { d: `M${x},66 C${x + 16},66 ${x + 16},124 ${x},124`, fill: 'none', stroke: ORANGE, 'stroke-width': 3 }, svg);
    if (i < 6) line(svg, x, 124, x + 26, 66, ORANGE, 1, '3 3');
  }
  s.wire([[30, 160], [88, 160], [88, 124]]);
  s.wire([[244, 66], [270, 66], [270, 40], [300, 40]]);
  s.arrow(34, 149, 74, 149, { label: 'i' });
  s.arrow(200, 95, 330, 95, { color: BLUE });
  label(svg, 322, 84, 'φ', 'middle', BLUE);
  label(svg, 160, 40, 'N turns on a core');
  drawElement(s, 'inductor', 420);
}

// A diode from (x, yAnode) upward to (x, yCathode); schematic.js has no diode symbol.
function diode(svg, x, yAnode, yCathode) {
  const mid = (yAnode + yCathode) / 2;
  line(svg, x, yAnode, x, mid + 9);
  line(svg, x, mid - 9, x, yCathode);
  svgEl('path', { d: `M${x - 10},${mid + 9} L${x + 10},${mid + 9} L${x},${mid - 9} Z`, fill: '#fff', stroke: INK, 'stroke-width': 2 }, svg);
  line(svg, x - 10, mid - 9, x + 10, mid - 9);
}

// One half of the flyback figure: source, switch, coil and diode, shifted right by `x0`.
function flybackCircuit(svg, x0, closed) {
  const s = schematic(svg);
  s.vsource(x0 + 30, 170, x0 + 30, 40, {});
  label(svg, x0 + 30, 193, 'supply');
  s.sw(x0 + 30, 40, x0 + 130, 40, { closed, label: closed ? 'closed' : 'open' });
  s.wire([[x0 + 130, 40], [x0 + 220, 40]]);
  s.inductor(x0 + 130, 40, x0 + 130, 120, { label: 'L', side: -1 });
  s.resistor(x0 + 130, 120, x0 + 130, 170, {});
  label(svg, x0 + 110, 150, 'Rw');
  diode(svg, x0 + 220, 170, 40);
  s.wire([[x0 + 30, 170], [x0 + 220, 170]]);
  s.dot(x0 + 130, 40);
  s.dot(x0 + 130, 170);
  if (closed) {
    s.arrow(x0 + 45, 56, x0 + 105, 56, { label: 'i', side: -1 });
    s.arrow(x0 + 147, 55, x0 + 147, 100, { label: 'i' });
  } else {
    s.arrow(x0 + 147, 55, x0 + 147, 100, {});
    s.arrow(x0 + 158, 158, x0 + 200, 158, {});
    s.arrow(x0 + 205, 72, x0 + 205, 48, {});
    s.arrow(x0 + 195, 27, x0 + 158, 27, { label: 'i', side: -1 });
  }
}

// The flyback diode figure: switch closed, then just opened.
function drawFlyback() {
  flybackCircuit($('figFlyback'), 5, true);
  flybackCircuit($('figFlyback'), 270, false);
}

// The equivalent circuit of a real capacitor.
function drawRealC() {
  const s = schematic($('figRealC'));
  s.terminal(24, 60);
  s.inductor(28, 60, 130, 60, { label: 'ESL' });
  s.resistor(130, 60, 240, 60, { label: 'ESR' });
  s.wire([[240, 60], [300, 60]]);
  s.capacitor(300, 60, 400, 60, { label: 'C' });
  s.wire([[400, 60], [492, 60]]);
  s.terminal(496, 60);
  s.wire([[280, 60], [280, 115]]);
  s.resistor(280, 115, 420, 115, { label: 'Rleak', side: -1 });
  s.wire([[420, 115], [420, 60]]);
  s.dot(280, 60);
  s.dot(420, 60);
}

// The equivalent circuit of a real inductor.
function drawRealL() {
  const s = schematic($('figRealL'));
  s.terminal(24, 60);
  s.wire([[28, 60], [120, 60]]);
  s.resistor(120, 60, 250, 60, { label: 'Rw' });
  s.inductor(250, 60, 380, 60, { label: 'L' });
  s.wire([[380, 60], [492, 60]]);
  s.terminal(496, 60);
  s.wire([[100, 60], [100, 115]]);
  s.capacitor(100, 115, 400, 115, { label: 'Cw', side: -1 });
  s.wire([[400, 115], [400, 60]]);
  s.dot(100, 60);
  s.dot(400, 60);
}

// The series pair of the worked example.
function drawSeriesExample() {
  const s = schematic($('figSeries'));
  s.vsource(80, 180, 80, 30, { label: '12 V', side: -1 });
  s.wire([[80, 30], [220, 30]]);
  s.capacitor(220, 30, 220, 105, { label: 'C1', value: '47 µF' });
  s.capacitor(220, 105, 220, 180, { label: 'C2', value: '100 µF' });
  s.wire([[220, 180], [80, 180]]);
  s.ground(150, 180);
  s.dot(150, 180);
}

// The DC steady-state circuit of the exercise.
function drawDcExercise() {
  const s = schematic($('exDc'));
  s.vsource(45, 170, 45, 45, { label: '9 V' });
  s.resistor(45, 45, 165, 45, { label: '470 Ω' });
  s.capacitor(165, 45, 165, 170, { label: '100 µF' });
  s.inductor(165, 45, 300, 45, { label: '22 mH' });
  s.resistor(300, 45, 300, 170, { label: '680 Ω' });
  s.wire([[45, 170], [300, 170]]);
  s.ground(165, 170);
  s.dot(165, 170);
  s.dot(165, 45);
}

/* ───────── parallel-plate calculator ───────── */

// Relative permittivities, typical values.
const MATERIALS = [
  ['Air', 1.0006],
  ['Polypropylene film', 2.2],
  ['Polyester film', 3.2],
  ['Aluminum oxide', 9],
  ['Ceramic, class 2', 3000],
];
const plate = { area: 100e-4, gap: 100e-6, volts: 10, er: 1.0006 };

// Redraw the plates and the numbers.
function drawPlates() {
  const C = plate.er * EPS0 * plate.area / plate.gap;
  const q = C * plate.volts;
  const field = plate.volts / plate.gap;
  const svg = $('plateSvg');
  svg.textContent = '';
  const width = 80 + 260 * Math.log10(plate.area / 1e-4) / 4;
  const gap = 14 + 90 * Math.log10(plate.gap / 1e-6) / 3;
  const left = 200 - width / 2, top = 95 - gap / 2, bottom = 95 + gap / 2;
  svgEl('rect', { x: left, y: top, width, height: gap, fill: plate.er > 1.5 ? '#f0faf4' : '#fff' }, svg);
  svgEl('rect', { x: left, y: top - 8, width, height: 8, fill: '#cfe2f8', stroke: INK }, svg);
  svgEl('rect', { x: left, y: bottom, width, height: 8, fill: '#fbd9c4', stroke: INK }, svg);
  const marks = Math.max(1, Math.min(14, Math.round(2 * Math.log10(q / 1e-12))));
  for (let i = 0; i < marks; i++) {
    const x = left + width * (i + 0.5) / marks;
    label(svg, x, top - 11, '+', 'middle', BLUE);
    label(svg, x, bottom + 19, '−', 'middle', ORANGE);
    line(svg, x, top + 2, x, bottom - 2, GREY, 1, '3 3');
  }
  label(svg, 200, 184, 'drawing not to scale', 'middle', '#6a6975');
  const rows = [
    ['Capacitance C = ε<sub>r</sub>ε<sub>0</sub>A/d', formatEng(C, 'F')],
    ['Charge q = Cv', formatEng(q, 'C')],
    ['Field E = v/d', formatEng(field, 'V/m')],
    ['Energy ½Cv²', formatEng(0.5 * C * plate.volts ** 2, 'J')],
  ];
  if (plate.er < 1.01 && field > 3e6) rows.push(['Note', 'above about 3 MV/m, air breaks down and the capacitor arcs']);
  readout('plateOut', rows);
}

// Build the controls of the parallel-plate figure.
function initPlates() {
  const select = $('plateMat');
  MATERIALS.forEach(([name, er]) => select.add(new Option(`${name} (εr = ${er})`, er)));
  select.addEventListener('change', () => { plate.er = Number(select.value); drawPlates(); });
  const box = $('plateSliders');
  slider(box, { label: 'Area A', min: 1e-4, max: 1, value: plate.area, log: true, step: 'any', format: (v) => formatEng(v * 1e4, 'cm²') },
    (v) => { plate.area = v; drawPlates(); });
  slider(box, { label: 'Spacing d', min: 1e-6, max: 1e-3, value: plate.gap, log: true, step: 'any', format: (v) => formatEng(v, 'm') },
    (v) => { plate.gap = v; drawPlates(); });
  slider(box, { label: 'Voltage v', min: 1, max: 100, value: plate.volts, step: 1, format: (v) => `${v.toFixed(0)} V` },
    (v) => { plate.volts = v; drawPlates(); });
}

/* ───────── waveforms: differentiate a chosen signal ───────── */

// Unit waveforms as functions of x = t / T (T the period), with their slopes du/dx.
// `edge` is the edge time of the square wave as a fraction of the period.
const SHAPES = {
  triangle: {
    value(x) { const p = x % 1; return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4; },
    slope(x) { const p = x % 1; return p < 0.25 || p >= 0.75 ? 4 : -4; },
    breaks() { return [0.25, 0.75, 1.25, 1.75]; },
  },
  sine: {
    value(x) { return Math.sin(2 * Math.PI * x); },
    slope(x) { return 2 * Math.PI * Math.cos(2 * Math.PI * x); },
    breaks() { return []; },
  },
  ramp: {
    value(x) { return Math.min(x, 1); },
    slope(x) { return x < 1 ? 1 : 0; },
    breaks() { return [1]; },
  },
  square: {
    value(x, edge) {
      const p = x % 1;
      if (p < edge) return p / edge;
      if (p < 0.5) return 1;
      return p < 0.5 + edge ? 1 - (p - 0.5) / edge : 0;
    },
    slope(x, edge) {
      const p = x % 1;
      if (p < edge) return 1 / edge;
      return p >= 0.5 && p < 0.5 + edge ? -1 / edge : 0;
    },
    breaks(edge) { return [0, 1].flatMap((n) => [n + edge, n + 0.5, n + 0.5 + edge, n + 1]); },
  },
};

// Sample positions over two periods, with a point on each side of every corner.
function positions(breaks) {
  const xs = [];
  for (let i = 0; i <= 600; i++) xs.push(2 * i / 600);
  for (const b of breaks) xs.push(b - 1e-7, b + 1e-7);
  return xs.filter((x) => x >= 0 && x <= 2).map((x) => Math.min(x, 2 - 1e-7)).sort((a, b) => a - b);
}

// One of the two dual figures. `cfg` names the driven quantity, the element and the graphs.
function waveFigure(cfg) {
  const state = { shape: 'triangle', amp: cfg.amp.value, f: 1000, part: cfg.part.value, edge: 0.05 };
  let edgeSlider = null;

  // Redraw the three graphs and the numbers.
  function draw() {
    const shape = SHAPES[state.shape];
    const T = 1 / state.f;
    const xs = positions(shape.breaks(state.edge));
    const driven = xs.map((x) => [x * T, state.amp * shape.value(x, state.edge)]);
    const response = xs.map((x) => [x * T, state.part * state.amp * shape.slope(x, state.edge) * state.f]);
    const energy = driven.map(([t, y]) => [t, 0.5 * state.part * y * y]);
    timeGraph($(cfg.ids[0]), driven, 2 * T, cfg.driven, cfg.drivenUnit, BLUE);
    timeGraph($(cfg.ids[1]), response, 2 * T, cfg.response, cfg.responseUnit, ORANGE);
    timeGraph($(cfg.ids[2]), energy, 2 * T, 'w', 'J', GREEN, true);
    const slopePeak = Math.max(...xs.map((x) => Math.abs(shape.slope(x, state.edge)))) * state.amp * state.f;
    const rows = [
      [`Largest slope |d${cfg.driven}/dt|`, formatEng(slopePeak, cfg.drivenUnit + '/s')],
      [`Largest |${cfg.response}|`, formatEng(state.part * slopePeak, cfg.responseUnit)],
      ['Largest stored energy', formatEng(0.5 * state.part * state.amp ** 2, 'J')],
    ];
    const note = cfg.limit(state.part * slopePeak);
    if (note) rows.push(['Note', note]);
    readout(cfg.out, rows);
    if (edgeSlider) edgeSlider.disabled = state.shape !== 'square';
  }

  buttons($(cfg.shapes), [['triangle', 'Triangle'], ['sine', 'Sine'], ['ramp', 'Ramp and hold'], ['square', 'Square, finite edges']],
    state.shape, (key) => { state.shape = key; draw(); });
  const box = $(cfg.sliders);
  slider(box, { ...cfg.amp, log: true, step: 'any', format: (v) => formatEng(v, cfg.drivenUnit) }, (v) => { state.amp = v; draw(); });
  slider(box, { label: 'Frequency f', min: 50, max: 50000, value: state.f, log: true, step: 'any', format: (v) => formatEng(v, 'Hz') },
    (v) => { state.f = v; draw(); });
  slider(box, { ...cfg.part, log: true, step: 'any', format: (v) => formatEng(v, cfg.partUnit) }, (v) => { state.part = v; draw(); });
  edgeSlider = slider(box, { label: 'Edge time', min: 0.01, max: 0.25, value: state.edge, step: 0.005, format: (v) => `${(100 * v).toFixed(1)} % of T` },
    (v) => { state.edge = v; draw(); }).input;
  draw();
  return draw;
}

const CAP_WAVE = {
  ids: ['cwV', 'cwI', 'cwW'], shapes: 'cwShapes', sliders: 'cwSliders', out: 'cwOut',
  driven: 'v', drivenUnit: 'V', response: 'i', responseUnit: 'A', partUnit: 'F',
  amp: { label: 'Amplitude', min: 0.5, max: 10, value: 3 },
  part: { label: 'Capacitance C', min: 1e-9, max: 100e-6, value: 330e-9 },
  limit(peak) { return peak > 0.1 ? 'an ordinary signal generator cannot supply this current' : ''; },
};

const IND_WAVE = {
  ids: ['lwI', 'lwV', 'lwW'], shapes: 'lwShapes', sliders: 'lwSliders', out: 'lwOut',
  driven: 'i', drivenUnit: 'A', response: 'v', responseUnit: 'V', partUnit: 'H',
  amp: { label: 'Amplitude', min: 1e-3, max: 0.2, value: 0.02 },
  part: { label: 'Inductance L', min: 100e-6, max: 1, value: 22e-3 },
  limit(peak) { return peak > 20 ? 'an ordinary signal generator cannot supply this voltage' : ''; },
};

/* ───────── worked example: integrate a voltage ───────── */

// Voltage steps of the example: [duration in seconds, volts].
const PIECES = [[200e-6, 5], [100e-6, 0], [200e-6, -2.5]];
const EX_L = 22e-3;

// Draw the given voltage and the current found by accumulating its area.
function drawIntegralExample() {
  const v = [], i = [[0, 0]];
  let t = 0, current = 0;
  for (const [duration, volts] of PIECES) {
    v.push([t, volts], [t + duration, volts]);
    t += duration;
    current += volts * duration / EX_L;
    i.push([t, current]);
  }
  const span = 600e-6;
  v.push([t, 0], [span, 0]);
  i.push([span, current]);
  timeGraph($('exV'), v, span, 'v', 'V', BLUE);
  timeGraph($('exI'), i, span, 'i', 'A', ORANGE, true);
}

/* ───────── combination calculator ───────── */

const comb = { kind: 'C', conn: 'series', C1: 4.7e-6, C2: 10e-6, L1: 15e-3, L2: 33e-3 };
const SUPPLY = 10; // volts across the capacitor combination
const TOTAL_CURRENT = 0.1; // amps drawn by the parallel inductor pair, for the current shares
const CURRENT_SLOPE = 1000; // A/s through a series pair of inductors

// Equivalent of two values: sum, or reciprocal of the sum of reciprocals.
function combine(a, b, adds) {
  return adds ? a + b : 1 / (1 / a + 1 / b);
}

// The circuit of the chosen connection, with the chosen values.
function drawCombSchematic() {
  const svg = $('cbSch');
  svg.textContent = '';
  const s = schematic(svg);
  const cap = comb.kind === 'C';
  const part = cap ? 'capacitor' : 'inductor';
  const name = cap ? 'C' : 'L';
  const values = [1, 2].map((k) => formatEng(comb[name + k], cap ? 'F' : 'H'));
  // in series the top wire sits lower, leaving room for the two lines of each label
  const top = comb.conn === 'series' ? 60 : 40;
  s.vsource(45, 170, 45, top, {});
  label(svg, 45, 190, cap ? `${SUPPLY} V` : 'source');
  if (comb.conn === 'series') {
    s.wire([[45, 60], [90, 60]]);
    s[part](90, 60, 200, 60, { label: name + '1', value: values[0] });
    s[part](200, 60, 310, 60, { label: name + '2', value: values[1] });
    s.wire([[310, 60], [310, 170], [45, 170]]);
  } else {
    s.wire([[45, 40], [260, 40]]);
    s[part](150, 40, 150, 170, { label: name + '1', value: values[0] });
    s[part](260, 40, 260, 170, { label: name + '2', value: values[1] });
    s.wire([[260, 170], [45, 170]]);
    s.dot(150, 40);
    s.dot(150, 170);
  }
}

// One capacitor drawn as two plates; `width` stands for area and `gap` for thickness.
function plates(svg, x, y, width, gap, name, color) {
  svgEl('rect', { x: x - width / 2, y, width, height: gap, fill: color }, svg);
  line(svg, x - width / 2, y, x + width / 2, y, INK, 3);
  line(svg, x - width / 2, y + gap, x + width / 2, y + gap, INK, 3);
  label(svg, x, y + gap + 18, name);
}

// The plate picture: parallel capacitors add area, series capacitors add thickness.
function drawCombPlates(equivalent) {
  const svg = $('cbPlates');
  svg.textContent = '';
  svg.style.display = comb.kind === 'C' ? '' : 'none';
  if (comb.kind !== 'C') return;
  const { C1, C2 } = comb;
  if (comb.conn === 'parallel') {
    // same gap, area proportional to C
    const k = 150 / equivalent;
    plates(svg, 95, 25, k * C1, 30, 'C1', '#cfe2f8');
    plates(svg, 265, 25, k * C2, 30, 'C2', '#fbd9c4');
    plates(svg, 180 - k * C2 / 2, 120, k * C1, 30, '', '#cfe2f8');
    plates(svg, 180 + k * C1 / 2, 120, k * C2, 30, '', '#fbd9c4');
    label(svg, 180, 180, 'together: same gap, areas add');
  } else {
    // same area, gap proportional to 1/C
    const k = 120 * equivalent;
    const d1 = k / C1, d2 = k / C2;
    plates(svg, 60, 25, 80, d1, 'C1', '#cfe2f8');
    plates(svg, 160, 25, 80, d2, 'C2', '#fbd9c4');
    svgEl('rect', { x: 250, y: 25, width: 80, height: d1, fill: '#cfe2f8' }, svg);
    plates(svg, 290, 25 + d1, 80, d2, '', '#fbd9c4');
    line(svg, 250, 25, 330, 25, INK, 3);
    label(svg, 290, 25 + d1 + d2 + 18, 'together');
    label(svg, 180, 192, 'same area, thicknesses add');
  }
}

// Redraw the combination figure.
function drawCombination() {
  const cap = comb.kind === 'C';
  const series = comb.conn === 'series';
  const a = comb[comb.kind + '1'], b = comb[comb.kind + '2'];
  // capacitors add in parallel, inductors add in series
  const equivalent = combine(a, b, cap ? !series : series);
  const unit = cap ? 'F' : 'H';
  drawCombSchematic();
  drawCombPlates(equivalent);
  const rows = [
    [`Equivalent ${cap ? 'C' : 'L'}<sub>eq</sub>`, formatEng(equivalent, unit)],
    ['As resistors', formatEng(combine(a, b, series), unit)],
  ];
  if (cap) {
    const v1 = series ? SUPPLY * equivalent / a : SUPPLY;
    const v2 = series ? SUPPLY * equivalent / b : SUPPLY;
    rows.push(['Voltages v1, v2', `${formatEng(v1, 'V')}, ${formatEng(v2, 'V')}`]);
    rows.push(['Charges q1, q2', `${formatEng(a * v1, 'C')}, ${formatEng(b * v2, 'C')}`]);
    rows.push(['Total energy', formatEng(0.5 * equivalent * SUPPLY ** 2, 'J')]);
  } else if (series) {
    rows.push(['v1, v2 at 1 A/ms', `${formatEng(a * CURRENT_SLOPE, 'V')}, ${formatEng(b * CURRENT_SLOPE, 'V')}`]);
  } else {
    // equal voltages build currents in proportion to 1/L from rest
    const i1 = TOTAL_CURRENT * equivalent / a, i2 = TOTAL_CURRENT * equivalent / b;
    rows.push([`i1, i2 of ${formatEng(TOTAL_CURRENT, 'A')}`, `${formatEng(i1, 'A')}, ${formatEng(i2, 'A')}`]);
  }
  readout('cbOut', rows);
}

// Build the controls of the combination figure; one pair of sliders per element type.
function initCombination() {
  const box = $('cbSliders');
  const groups = { C: document.createElement('div'), L: document.createElement('div') };
  box.append(groups.C, groups.L);
  buttons($('cbKind'), [['C', 'Capacitors'], ['L', 'Inductors']], comb.kind, (key) => {
    comb.kind = key;
    groups.C.hidden = key !== 'C';
    groups.L.hidden = key !== 'L';
    drawCombination();
  });
  buttons($('cbConn'), [['series', 'Series'], ['parallel', 'Parallel']], comb.conn, (key) => { comb.conn = key; drawCombination(); });
  groups.L.hidden = true;
  for (const [kind, unit, min, max] of [['C', 'F', 100e-9, 100e-6], ['L', 'H', 1e-3, 100e-3]]) {
    for (const k of [1, 2]) {
      slider(groups[kind], { label: kind + k, min, max, value: comb[kind + k], log: true, step: 'any', format: (v) => formatEng(v, unit) },
        (v) => { comb[kind + k] = v; drawCombination(); });
    }
  }
}

/* ───────── capacitor code decoder ───────── */

const TOLERANCES = { F: [-1, 1], G: [-2, 2], J: [-5, 5], K: [-10, 10], M: [-20, 20], Z: [-20, 80] };

// "104K" or "4R7" -> { farads, letter }, or null when it is not a code.
function decode(text) {
  const t = text.trim().toUpperCase();
  const small = t.match(/^(\d)R(\d)([FGJKMZ]?)$/);
  if (small) return { farads: Number(`${small[1]}.${small[2]}`) * 1e-12, letter: small[3] };
  const m = t.match(/^(\d\d)(\d)?([FGJKMZ]?)$/);
  if (!m) return null;
  // two digits alone are picofarads; a third digit 8 or 9 means divide by 100 or 10
  const digit = m[2] === undefined ? 0 : Number(m[2]);
  if (digit === 7) return null;
  const multiplier = digit === 8 ? 0.01 : digit === 9 ? 0.1 : 10 ** digit;
  return { farads: Number(m[1]) * multiplier * 1e-12, letter: m[3] };
}

// Farads -> the code of the value rounded to two digits, or null outside 1 pF to 99 µF.
function encode(farads) {
  const pf = Number((farads * 1e12).toPrecision(2));
  if (!(pf >= 1 && pf < 1e8)) return null;
  if (pf < 10) return { code: pf.toFixed(1).replace('.', 'R'), farads: pf * 1e-12 };
  const zeros = Math.floor(Math.log10(pf)) - 1;
  const digits = Math.round(pf / 10 ** zeros);
  return { code: `${digits}${zeros}`, farads: pf * 1e-12 };
}

// Show the value of the typed code.
function showDecoded() {
  const result = decode($('decCode').value);
  if (!result) {
    readout('decOut', [['Value', 'not a code: use two digits and a multiplier digit (0 to 6, 8, 9), or the form 4R7']]);
    return;
  }
  const rows = [['Value', `${formatEng(result.farads, 'F')} (${Number((result.farads * 1e12).toPrecision(3))} pF)`]];
  if (result.letter) {
    const [low, high] = TOLERANCES[result.letter];
    rows.push(['Tolerance ' + result.letter, low === -high ? `±${high} %` : `+${high} % / ${low} %`]);
    rows.push(['Within tolerance', `${formatEng(result.farads * (1 + low / 100), 'F', 4)} to ${formatEng(result.farads * (1 + high / 100), 'F', 4)}`]);
  } else {
    rows.push(['Tolerance', 'no letter given']);
  }
  readout('decOut', rows);
}

// Show the code of the typed value.
function showEncoded() {
  const farads = parseEng($('encValue').value);
  const result = encode(farads);
  if (!result) {
    readout('encOut', [['Code', 'enter a value from 1p to 99u, for example 220p, 47n or 2.2u']]);
    return;
  }
  const rows = [['Code', result.code]];
  if (Math.abs(result.farads / farads - 1) > 1e-6) rows.push(['Note', `a code holds two digits: this one means ${formatEng(result.farads, 'F', 2)}`]);
  readout('encOut', rows);
}

// Wire up the two text boxes.
function initDecoder() {
  $('decCode').addEventListener('input', showDecoded);
  $('encValue').addEventListener('input', showEncoded);
  showDecoded();
  showEncoded();
}

/* ───────── real inductor driven by a current ramp ───────── */

const coil = { L: 33e-3, Rw: 85, peak: 0.06, ramp: 1e-3, isat: 0.08, saturate: false };

// Incremental inductance at current i: constant, or falling as the core saturates.
function inductanceAt(i) {
  return coil.saturate ? coil.L / (1 + (i / coil.isat) ** 4) : coil.L;
}

// Redraw the current, the three voltages and the numbers.
function drawCoil() {
  const span = 2 * coil.ramp;
  const slope = coil.peak / coil.ramp;
  const current = [], inductive = [], resistive = [], total = [];
  const times = [];
  for (let n = 0; n <= 400; n++) times.push(span * n / 400);
  times.push(coil.ramp * (1 - 1e-7), coil.ramp * (1 + 1e-7));
  times.sort((a, b) => a - b);
  for (const t of times) {
    const i = t < coil.ramp ? slope * t : coil.peak;
    const vl = t < coil.ramp ? inductanceAt(i) * slope : 0;
    current.push([t, i]);
    inductive.push([t, vl]);
    resistive.push([t, coil.Rw * i]);
    total.push([t, vl + coil.Rw * i]);
  }
  timeGraph($('rlI'), current, span, 'i', 'A', BLUE, true);
  const peak = Math.max(...total.map(([, v]) => v)) || 1;
  const u = axisUnit(peak, 'V');
  const scaled = (points) => points.map(([t, v]) => [t, v / u.scale]);
  fitGraph($('rlV'));
  plot($('rlV'), {
    x: { min: 0, max: span, label: 't (s)' },
    y: { min: 0, max: 1.65 * peak / u.scale, label: `voltage (${u.name})` },
    legend: 'tl',
    series: [
      { points: scaled(total), color: ORANGE, label: 'terminals' },
      { points: scaled(inductive), color: GREEN, dash: '6 4', label: 'L di/dt' },
      { points: scaled(resistive), color: BLUE, dash: '2 3', label: 'Rw i' },
    ],
  });
  const end = inductanceAt(coil.peak) * slope;
  const rows = [
    ['L di/dt at start of ramp', formatEng(inductanceAt(0) * slope, 'V')],
    ['L di/dt at end of ramp', formatEng(end, 'V')],
    ['Terminal voltage at end of ramp', formatEng(end + coil.Rw * coil.peak, 'V')],
    ['Held current: R<sub>w</sub>i', formatEng(coil.Rw * coil.peak, 'V')],
  ];
  if (coil.saturate) rows.push(['Inductance left at peak current', `${(100 * inductanceAt(coil.peak) / coil.L).toFixed(0)} %`]);
  readout('rlOut', rows);
}

// Build the controls of the real-inductor figure.
function initCoil() {
  const box = $('rlSliders');
  const add = (key, text, min, max, log, format, step) =>
    slider(box, { label: text, min, max, value: coil[key], log, format, step: log ? 'any' : step }, (v) => { coil[key] = v; drawCoil(); });
  add('L', 'Inductance L', 1e-3, 0.1, true, (v) => formatEng(v, 'H'));
  add('Rw', 'Winding R<sub>w</sub>', 0, 200, false, (v) => `${v.toFixed(0)} Ω`, 1);
  add('peak', 'Peak current', 5e-3, 0.2, true, (v) => formatEng(v, 'A'));
  add('ramp', 'Ramp time', 20e-6, 20e-3, true, (v) => formatEng(v, 's'));
  const isatInput = add('isat', 'I<sub>sat</sub>', 0.02, 0.5, true, (v) => formatEng(v, 'A')).input;
  isatInput.disabled = true;
  $('rlSat').addEventListener('change', () => {
    coil.saturate = $('rlSat').checked;
    isatInput.disabled = !coil.saturate;
    drawCoil();
  });
}

/* ───────── sinusoid preview ───────── */

// Voltage and current of a capacitor at frequency f, on one graph.
function drawSinusoid(svg, f) {
  const C = 100e-9, Vm = 2;
  const span = 2 / 1500;
  const omega = 2 * Math.PI * f;
  const v = [], i = [];
  for (let n = 0; n <= 400; n++) {
    const t = span * n / 400;
    v.push([t, Vm * Math.cos(omega * t)]);
    i.push([t, 1000 * omega * C * Vm * Math.cos(omega * t + Math.PI / 2)]);
  }
  fitGraph(svg);
  plot(svg, {
    x: { min: 0, max: span, label: 't (s)' },
    y: { min: -4.5, max: 11, label: 'v (V), i (mA)' },
    series: [
      { points: v, color: BLUE, label: 'v' },
      { points: i, color: ORANGE, label: `i, peak ${formatEng(omega * C * Vm, 'A')}` },
    ],
  });
}

/* ───────── start ───────── */

drawCapSymbol();
drawIndSymbol();
drawFlyback();
drawRealC();
drawRealL();
drawSeriesExample();
drawDcExercise();
initPlates();
initCombination();
initDecoder();
initCoil();
const redrawCap = waveFigure(CAP_WAVE);
const redrawInd = waveFigure(IND_WAVE);

// Draw every graph whose width follows the screen.
function drawGraphs() {
  redrawCap();
  redrawInd();
  drawCoil();
  drawIntegralExample();
  drawSinusoid($('sinSlow'), 1500);
  drawSinusoid($('sinFast'), 3000);
}

initChapter('capacitors-and-inductors');
drawGraphs();

// Redraw the graphs when the window width changes.
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  drawGraphs();
});
