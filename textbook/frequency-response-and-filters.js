// B EE 200 course text, chapter "Frequency Response and Passive Filters": circuit drawings and
// the six interactive figures.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { cx, add, mul, div, abs, angle, parallel, zR, zC } from '../lib/complex.js';
import { plot, sample } from '../lib/plot.js';
import { schematic } from '../lib/schematic.js';
import { initChapter } from '../lib/book.js';

const BLUE = '#2a62a8', GREEN = '#217a4e', ROSE = '#b33366', ORANGE = '#b8521c', GREY = '#6a6975';

/* ───────── transfer functions ───────── */

// First-order transfer function at x = f / fc: kind 'lp' is 1/(1+jx), 'hp' is jx/(1+jx).
function firstOrder(kind, x) {
  const top = kind === 'lp' ? cx(1) : cx(0, x);
  return div(top, cx(1, x));
}

// Gain in decibels.
function toDb(gain) {
  return 20 * Math.log10(gain);
}

/* ───────── drawing helpers ───────── */

// Give an SVG a viewBox as wide as it is drawn, so that its text keeps its size on a phone.
function fitViewBox(svg, ratio, minHeight) {
  const width = Math.max(280, Math.round(svg.clientWidth || 400));
  svg.setAttribute('viewBox', `0 0 ${width} ${Math.max(minHeight, Math.round(width * ratio))}`);
}

// Fill a readout list from [label, value] pairs.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
}

// A series element from (x, 40) to (x + 90, 40) followed by a shunt element down to y = 140.
// `series` and `shunt` are { kind, label } with kind 'resistor', 'capacitor' or 'inductor'.
function section(s, x, series, shunt) {
  s[series.kind](x, 40, x + 90, 40, { label: series.label });
  s[shunt.kind](x + 90, 40, x + 90, 140, { label: shunt.label });
  s.dot(x + 90, 40);
  s.dot(x + 90, 140);
}

// A source on the left at x, its top wire to x + 40, and the ground under it.
function source(s, x, label) {
  s.acsource(x, 140, x, 40, {});
  s.text(x + 24, 95, label);
}

// Output terminals at x with the label between them.
function outputTerminals(s, fromX, x, label) {
  s.wire([[fromX, 40], [x, 40]]);
  s.wire([[fromX, 140], [x, 140]]);
  s.terminal(x, 40);
  s.terminal(x, 140);
  s.text(x, 95, label, 'middle');
}

// A complete divider circuit: source, series element, shunt element, output terminals.
function divider(svgId, series, shunt) {
  const s = schematic($(svgId));
  source(s, 45, 'Vi');
  s.wire([[45, 40], [110, 40]]);
  section(s, 110, series, shunt);
  s.wire([[45, 140], [200, 140]]);
  s.ground(120, 140);
  outputTerminals(s, 200, 300, 'Vo');
}

// A short name for a part: its drawing function and the text beside it.
const R = (label) => ({ kind: 'resistor', label });
const C = (label) => ({ kind: 'capacitor', label });
const L = (label) => ({ kind: 'inductor', label });

/* ───────── static circuits ───────── */

// Example 1: a filter drawn as a box with a probe channel at each side.
function drawBox() {
  const svg = $('figEx1');
  const s = schematic(svg);
  source(s, 45, '');
  s.wire([[45, 40], [140, 40]]);
  s.wire([[45, 140], [140, 140]]);
  svgEl('rect', { x: 140, y: 22, width: 90, height: 136, rx: 8, fill: '#f7f4fd', stroke: '#26252e', 'stroke-width': 2 }, svg);
  s.text(185, 95, 'filter', 'middle');
  s.terminal(100, 40);
  s.terminal(100, 140);
  s.text(100, 28, 'CH1', 'middle');
  outputTerminals(s, 230, 300, '');
  s.text(300, 28, 'CH2', 'middle');
  s.text(108, 95, 'Vi', 'middle');
  s.text(276, 95, 'Vo', 'middle');
  s.ground(120, 140);
}

// Example 4: a gain block followed by the high-pass filter.
function drawGainHighPass() {
  const svg = $('figEx4');
  const s = schematic(svg);
  source(s, 45, 'Vi');
  s.wire([[45, 40], [100, 40]]);
  svgEl('path', { d: 'M100,16 L156,40 L100,64 Z', fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, svg);
  s.text(117, 45, '5', 'middle');
  s.wire([[156, 40], [190, 40]]);
  section(s, 190, C('47 nF'), R('21.5 kΩ'));
  s.wire([[45, 140], [280, 140]]);
  s.ground(120, 140);
  outputTerminals(s, 280, 380, 'Vo');
}

// Source resistance, filter and load; the parts are named by the labels given.
function drawLoaded(svgId, labels) {
  const s = schematic($(svgId));
  source(s, 40, 'Vs');
  if (labels.rs) s.resistor(40, 40, 120, 40, { label: labels.rs });
  else s.wire([[40, 40], [120, 40]]);
  section(s, 120, R(labels.r), C(labels.c));
  s.wire([[210, 40], [280, 40]]);
  s.resistor(280, 40, 280, 140, { label: labels.rl });
  s.dot(280, 40);
  s.dot(280, 140);
  s.wire([[40, 140], [280, 140]]);
  s.ground(120, 140);
  outputTerminals(s, 280, 360, 'Vo');
}

// Two RC sections; returns nothing, draws into `s` with its top wire at y = 40 + dy.
function drawPair(svg, dy, buffered) {
  const g = svgEl('g', { transform: `translate(0,${dy})` }, svg);
  const s = schematic(g);
  source(s, 45, 'Vi');
  s.wire([[45, 40], [100, 40]]);
  section(s, 100, R('R₁'), C('C₁'));
  if (buffered) {
    s.wire([[190, 40], [212, 40]]);
    svgEl('path', { d: 'M212,20 L252,40 L212,60 Z', fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, g);
    s.text(224, 45, '1', 'middle');
    s.wire([[252, 40], [260, 40]]);
    s.text(236, 78, 'buffer', 'middle');
  } else {
    s.wire([[190, 40], [260, 40]]);
  }
  section(s, 260, R('R₂'), C('C₂'));
  s.wire([[45, 140], [350, 140]]);
  s.ground(120, 140);
  outputTerminals(s, 350, 420, 'Vo');
}

// True on a screen too narrow for two drawings side by side.
function isNarrow() {
  return window.innerWidth < 600;
}

// The four first-order filters in a 2 by 2 grid, or in one column on a narrow screen.
function drawFour() {
  const svg = $('figFour');
  svg.textContent = '';
  const columns = isNarrow() ? 1 : 2;
  svg.setAttribute('viewBox', `0 0 ${320 * columns} ${760 / columns}`);
  const cells = [
    { name: 'RC low-pass', series: R('R'), shunt: C('C') },
    { name: 'RL low-pass', series: L('L'), shunt: R('R') },
    { name: 'RC high-pass', series: C('C'), shunt: R('R') },
    { name: 'RL high-pass', series: R('R'), shunt: L('L') },
  ];
  cells.forEach((cell, i) => {
    const place = `translate(${(i % columns) * 320},${Math.floor(i / columns) * 190})`;
    const title = schematic(svgEl('g', { transform: place }, svg));
    title.text(160, 14, cell.name, 'middle');
    // the circuit sits 16 units lower, clear of the title
    const s = schematic(svgEl('g', { transform: `${place} translate(0,16)` }, svg));
    s.terminal(50, 40);
    s.terminal(50, 140);
    s.text(50, 95, 'Vi', 'middle');
    s.wire([[54, 40], [110, 40]]);
    s.wire([[54, 140], [200, 140]]);
    section(s, 110, cell.series, cell.shunt);
    outputTerminals(s, 200, 280, 'Vo');
    s.ground(130, 140);
  });
}

// The four ideal magnitude shapes in a 2 by 2 grid, or in one column on a narrow screen.
function drawShapes() {
  const svg = $('figShapes');
  svg.textContent = '';
  const columns = isNarrow() ? 1 : 2;
  svg.setAttribute('viewBox', `0 0 ${280 * columns} ${640 / columns}`);
  const shapes = [
    { name: 'Low-pass', pass: [[0, 0.5]], edges: [[0.5, 'ωc']] },
    { name: 'High-pass', pass: [[0.5, 1]], edges: [[0.5, 'ωc']] },
    { name: 'Band-pass', pass: [[0.3, 0.7]], edges: [[0.3, 'ωc1'], [0.7, 'ωc2']] },
    { name: 'Band-reject', pass: [[0, 0.3], [0.7, 1]], edges: [[0.3, 'ωc1'], [0.7, 'ωc2']] },
  ];
  const text = { 'font-size': 14, fill: '#26252e', 'font-family': '"Source Sans 3", sans-serif' };
  shapes.forEach((shape, i) => {
    const g = svgEl('g', { transform: `translate(${(i % columns) * 280},${Math.floor(i / columns) * 160})` }, svg);
    const x = (u) => 45 + u * 200;
    const top = 40, base = 120;
    for (const [a, b] of shape.pass) {
      svgEl('rect', { x: x(a), y: top, width: x(b) - x(a), height: base - top, fill: '#cbebd9' }, g);
    }
    svgEl('path', { d: `M45,24 L45,${base} L255,${base}`, fill: 'none', stroke: '#26252e' }, g);
    // walk the frequency axis, stepping between 1 and 0 at each edge
    const cuts = [0, ...shape.edges.map((e) => e[0]), 1];
    const points = [];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const middle = (cuts[k] + cuts[k + 1]) / 2;
      const passing = shape.pass.some(([a, b]) => middle > a && middle < b);
      const y = passing ? top : base;
      points.push(`${x(cuts[k])},${y}`, `${x(cuts[k + 1])},${y}`);
    }
    svgEl('polyline', { points: points.join(' '), fill: 'none', stroke: BLUE, 'stroke-width': 2.5 }, g);
    for (const [u, name] of shape.edges) svgEl('text', { ...text, x: x(u), y: base + 17, 'text-anchor': 'middle' }, g, name);
    svgEl('text', { ...text, x: 38, y: top + 5, 'text-anchor': 'end' }, g, '1');
    svgEl('text', { ...text, x: 38, y: base + 4, 'text-anchor': 'end' }, g, '0');
    svgEl('text', { ...text, x: 52, y: 22 }, g, '|H|');
    svgEl('text', { ...text, x: 255, y: base + 17, 'text-anchor': 'end' }, g, 'ω');
    svgEl('text', { ...text, x: 150, y: 16, 'text-anchor': 'middle', 'font-weight': 700 }, g, shape.name);
  });
}

// Every static circuit of the chapter.
function drawStatic() {
  drawBox();
  divider('figLp', R('R'), C('C'));
  divider('figEx2', R('4.87 kΩ'), C('33 nF'));
  divider('figEx3', R('825 Ω'), L('15 mH'));
  drawGainHighPass();
  drawLoaded('figLoad', { rs: 'Rs', r: 'R', c: 'C', rl: 'RL' });
  drawLoaded('figEx5', { r: '6.81 kΩ', c: '4.7 nF', rl: '22 kΩ' });
  drawPair($('figCasc'), 0, true);
  drawPair($('figCasc'), 170, false);
  const s = schematic($('figEx6'));
  source(s, 45, 'Vi');
  s.wire([[45, 40], [110, 40]]);
  section(s, 110, R('2.21 kΩ'), C('47 nF'));
  section(s, 200, R('2.21 kΩ'), C('10 nF'));
  s.wire([[45, 140], [290, 140]]);
  s.ground(120, 140);
  outputTerminals(s, 290, 380, 'Vo');
  divider('figEx7', R('4.87 kΩ'), C('33 nF'));
  const probes = schematic($('figEx7'));
  probes.text(110, 28, 'CH1', 'middle');
  probes.text(300, 28, 'CH2', 'middle');
}

/* ───────── interactive 1: H in the complex plane ───────── */

let planeSlider = null;

// The complex plane with the semicircle, the arrow to H and its angle.
function drawPlane(H) {
  const svg = $('cpPlane');
  fitViewBox(svg, 0.66, 200);
  svg.textContent = '';
  const [, , W, Hgt] = svg.getAttribute('viewBox').split(' ').map(Number);
  const k = Math.min((W - 70) / 1.1, (Hgt - 60) / 0.62); // pixels per unit, equal on both axes
  const ox = (W - 1.1 * k) / 2 + 0.02 * k, oy = 34;
  const X = (re) => ox + k * re;
  const Y = (im) => oy - k * im;
  const text = { 'font-size': 13, fill: GREY, 'font-family': '"Source Sans 3", sans-serif' };
  svgEl('line', { x1: X(-0.05), y1: oy, x2: X(1.08), y2: oy, stroke: '#26252e' }, svg);
  svgEl('line', { x1: ox, y1: Y(0.06), x2: ox, y2: Y(-0.6), stroke: '#26252e' }, svg);
  svgEl('text', { ...text, x: X(1.08), y: oy + 16, 'text-anchor': 'end' }, svg, 'real');
  svgEl('text', { ...text, x: ox + 6, y: Y(-0.6) }, svg, 'imaginary');
  for (const [re, name] of [[0.5, '0.5'], [1, '1']]) {
    svgEl('line', { x1: X(re), y1: oy - 4, x2: X(re), y2: oy + 4, stroke: '#26252e' }, svg);
    svgEl('text', { ...text, x: X(re), y: oy - 9, 'text-anchor': 'middle' }, svg, name);
  }
  svgEl('line', { x1: ox - 4, y1: Y(-0.5), x2: ox + 4, y2: Y(-0.5), stroke: '#26252e' }, svg);
  svgEl('text', { ...text, x: ox - 7, y: Y(-0.5) + 4, 'text-anchor': 'end' }, svg, '−j0.5');
  svgEl('path', { d: `M${X(0)},${oy} A${k / 2},${k / 2} 0 0 0 ${X(1)},${oy}`, fill: 'none', stroke: '#9a9aa5', 'stroke-dasharray': '5 4' }, svg);
  // the point at fc is the bottom of the semicircle
  svgEl('circle', { cx: X(0.5), cy: Y(-0.5), r: 3, fill: GREY }, svg);
  svgEl('text', { ...text, x: X(0.5), y: Y(-0.5) + 17, 'text-anchor': 'middle' }, svg, 'f = fc');
  svgEl('line', { x1: ox, y1: oy, x2: X(H.re), y2: Y(H.im), stroke: ROSE, 'stroke-width': 3 }, svg);
  svgEl('circle', { cx: X(H.re), cy: Y(H.im), r: 5.5, fill: ROSE }, svg);
  const theta = -Math.atan2(H.im, H.re);
  const r = Math.min(36, k * abs(H) * 0.6);
  svgEl('path', { d: `M${ox + r},${oy} A${r},${r} 0 0 1 ${ox + r * Math.cos(theta)},${oy + r * Math.sin(theta)}`, fill: 'none', stroke: ORANGE, 'stroke-width': 2 }, svg);
}

// Redraw the plane, the two graphs and the readout at the chosen frequency ratio.
function drawComplex() {
  if (!planeSlider) return;
  const x = planeSlider.value;
  const H = firstOrder('lp', x);
  drawPlane(H);
  for (const [id, fn, y, mark] of [
    ['cpMag', (u) => abs(firstOrder('lp', u)), { min: 0, max: 1.1, label: 'magnitude |H|' }, abs(H)],
    ['cpPhase', (u) => angle(firstOrder('lp', u)), { min: -90, max: 0, label: 'phase (degrees)' }, angle(H)],
  ]) {
    fitViewBox($(id), 0.5, 170);
    plot($(id), {
      x: { min: 0.01, max: 100, log: true, label: 'f / fc', eng: false },
      y,
      series: [{ points: sample(fn, 0.01, 100, 300, true) }],
      vlines: [{ x: 1, color: GREY }],
      marks: [{ x, y: mark }],
    });
  }
  readout('cpOut', [
    ['H', `${H.re.toFixed(3)} − j${Math.abs(H.im).toFixed(3)}`],
    ['magnitude', abs(H).toFixed(3)],
    ['phase', angle(H).toFixed(1) + '°'],
  ]);
}

/* ───────── interactive 2: waveforms beside the magnitude curve ───────── */

const wave = { fc: 1500, f: 500, ready: false };

// Input and output over two periods, and the magnitude curve with a marker.
function drawWaves() {
  if (!wave.ready) return;
  const H = firstOrder('lp', wave.f / wave.fc);
  const gain = abs(H), theta = angle(H) * Math.PI / 180;
  const period = 1 / wave.f;
  const input = (t) => Math.cos(2 * Math.PI * wave.f * t);
  const output = (t) => gain * Math.cos(2 * Math.PI * wave.f * t + theta);
  fitViewBox($('wvTime'), 0.65, 240);
  plot($('wvTime'), {
    x: { min: 0, max: 2 * period, label: 'time (s)' },
    y: { min: -1.1, max: 1.9, label: 'voltage (V)' },
    series: [
      { points: sample(input, 0, 2 * period), color: ORANGE, label: 'input' },
      { points: sample(output, 0, 2 * period), color: BLUE, label: 'output' },
    ],
  });
  fitViewBox($('wvBode'), 0.65, 240);
  plot($('wvBode'), {
    x: { min: 10, max: 1e6, log: true, label: 'frequency (Hz)' },
    y: { min: 0, max: 1.15, label: 'magnitude |H|' },
    series: [{ points: sample((f) => abs(firstOrder('lp', f / wave.fc)), 10, 1e6, 300, true) }],
    vlines: [{ x: wave.fc, label: 'fc', color: '#6446b9' }],
    marks: [{ x: wave.f, y: gain }],
  });
  readout('wvOut', [
    ['f / fc', (wave.f / wave.fc).toPrecision(3)],
    ['output peak', formatEng(gain, 'V')],
    ['phase', angle(H).toFixed(1) + '°'],
    ['delay', formatEng(-theta / (2 * Math.PI * wave.f), 's')],
  ]);
}

/* ───────── interactive 3: square wave ───────── */

let squareSlider = null;

// Steady-state capacitor voltage of a low-pass driven by a ±1 V square wave of period 1,
// at time t in periods, with tau in periods. The input is +1 in the first half of each period.
function lowPassSquare(t, tau) {
  const u = ((t % 1) + 1) % 1;
  const sign = u < 0.5 ? 1 : -1;
  const since = u < 0.5 ? u : u - 0.5;
  // by symmetry the capacitor starts each half period at minus the level it ends with
  const end = Math.tanh(1 / (4 * tau));
  return sign * (1 - (1 + end) * Math.exp(-since / tau));
}

// The square wave itself.
function square(t) {
  return ((t % 1) + 1) % 1 < 0.5 ? 1 : -1;
}

// Waveforms, peak values and the first five harmonics.
function drawSquare() {
  if (!squareSlider) return;
  const kind = $('sqKind').value;
  const ratio = squareSlider.value; // fc / f
  const tau = 1 / (2 * Math.PI * ratio);
  const output = kind === 'lp' ? (t) => lowPassSquare(t, tau) : (t) => square(t) - lowPassSquare(t, tau);
  const points = sample(output, 0, 2, 1600);
  const peak = Math.max(...points.map((p) => p[1]));
  fitViewBox($('sqPlot'), 0.42, 240);
  plot($('sqPlot'), {
    x: { min: 0, max: 2, label: 'time (periods)', eng: false },
    y: { min: -2.2, max: 3.4, label: 'voltage (V)' },
    series: [
      { points: sample(square, 0, 2, 1600), color: ORANGE, width: 1.6, label: 'input' },
      { points, color: BLUE, label: 'output' },
    ],
  });
  readout('sqOut', [
    ['fc / f', ratio.toPrecision(3)],
    ['output peak to peak', formatEng(2 * peak, 'V')],
  ]);
  const rows = [1, 3, 5, 7, 9].map((n) => {
    const inPeak = 4 / (Math.PI * n);
    const gain = abs(firstOrder(kind, n / ratio));
    return `<tr><td>${n} f</td><td class="num">${inPeak.toFixed(3)} V</td><td class="num">${gain.toFixed(3)}</td><td class="num">${(inPeak * gain).toFixed(3)} V</td></tr>`;
  });
  $('sqTable').innerHTML = '<tr><th>Harmonic</th><th>In (peak)</th><th>|H|</th><th>Out (peak)</th></tr>' + rows.join('');
}

/* ───────── interactive 4: Bode asymptote builder ───────── */

const bode = { K: 1, f1: 500, f2: 20000, ready: false };

// Straight-line magnitude in dB of one corner at fc.
function lineDb(kind, f, fc) {
  const beyond = kind === 'lp' ? f > fc : f < fc;
  return beyond ? -20 * Math.abs(Math.log10(f / fc)) : 0;
}

// Straight-line phase in degrees: 45 degrees per decade from fc/10 to 10 fc.
function linePhase(kind, f, fc) {
  const decades = Math.min(1, Math.max(-1, Math.log10(f / fc)));
  const lowPass = -45 * (decades + 1);
  return kind === 'lp' ? lowPass : 90 + lowPass;
}

// Exact and straight-line curves for one or two corners, with the largest differences.
function drawBuilder() {
  if (!bode.ready) return;
  const kind = $('bdKind').value;
  const corners = $('bdCount').value === '2' ? [bode.f1, bode.f2] : [bode.f1];
  document.querySelector('#bdSliders .slider:nth-child(3)').hidden = corners.length < 2;
  const exact = (f) => corners.reduce((h, fc) => mul(h, firstOrder(kind, f / fc)), cx(bode.K));
  const exactDb = (f) => toDb(abs(exact(f)));
  // the angle of each factor is added separately, so that two corners can total 180 degrees without wrapping
  const exactPhase = (f) => corners.reduce((sum, fc) => sum + angle(firstOrder(kind, f / fc)), 0);
  const straightDb = (f) => corners.reduce((sum, fc) => sum + lineDb(kind, f, fc), toDb(bode.K));
  const straightPhase = (f) => corners.reduce((sum, fc) => sum + linePhase(kind, f, fc), 0);

  const lo = 1, hi = 1e6;
  const dense = sample((f) => f, lo, hi, 1200, true).map((p) => p[0]).concat(corners);
  const errDb = Math.max(...dense.map((f) => Math.abs(exactDb(f) - straightDb(f))));
  const errPhase = Math.max(...dense.map((f) => Math.abs(exactPhase(f) - straightPhase(f))));
  const span = 90 * corners.length;
  const dashed = { color: ORANGE, dash: '6 4', width: 1.6, label: 'straight lines' };
  const vlines = corners.map((fc) => ({ x: fc, color: '#6446b9' }));

  fitViewBox($('bdMag'), 0.7, 250);
  plot($('bdMag'), {
    x: { min: lo, max: hi, log: true, label: 'frequency (Hz)' },
    y: { min: -80, max: 40, label: 'magnitude (dB)' },
    legend: kind === 'lp' ? 'bl' : 'br',
    series: [
      { points: sample(exactDb, lo, hi, 400, true), label: 'exact' },
      { points: sample(straightDb, lo, hi, 1200, true), ...dashed },
    ],
    vlines,
  });
  // the phase graph uses the same two line styles, so only the magnitude graph carries a legend
  fitViewBox($('bdPhase'), 0.7, 250);
  plot($('bdPhase'), {
    x: { min: lo, max: hi, log: true, label: 'frequency (Hz)' },
    y: kind === 'lp' ? { min: -span, max: 30, label: 'phase (degrees)' } : { min: -30, max: span, label: 'phase (degrees)' },
    series: [
      { points: sample(exactPhase, lo, hi, 400, true) },
      { points: sample(straightPhase, lo, hi, 1200, true), ...dashed, label: '' },
    ],
    vlines,
  });
  readout('bdOut', [
    ['passband level', toDb(bode.K).toFixed(2) + ' dB'],
    ['exact at corner 1', exactDb(bode.f1).toFixed(2) + ' dB'],
    ['largest magnitude error', errDb.toFixed(2) + ' dB'],
    ['largest phase error', errPhase.toFixed(1) + '°'],
  ]);
}

/* ───────── interactive 5: loading ───────── */

const LOAD_R = 10e3, LOAD_C = 1.5e-9;
const load = { Rs: 50, RL: 100e3, ready: false };

// Vo / Vs of the filter with source resistance and load, by series and parallel combination.
function loaded(kind, Rs, RL, f) {
  if (kind === 'lp') {
    const shunt = parallel(zC(LOAD_C, f), zR(RL));
    return div(shunt, add(zR(Rs + LOAD_R), shunt));
  }
  const shunt = parallel(zR(LOAD_R), zR(RL));
  return div(shunt, add(add(zR(Rs), zC(LOAD_C, f)), shunt));
}

// Magnitude of the ideal and the loaded filter, with passband gain and cutoff.
function drawLoading() {
  if (!load.ready) return;
  const kind = $('ldKind').value;
  const { Rs, RL } = load;
  const ideal = 1 / (2 * Math.PI * LOAD_R * LOAD_C);
  const Rp = LOAD_R * RL / (LOAD_R + RL);
  const K = kind === 'lp' ? RL / (Rs + LOAD_R + RL) : Rp / (Rs + Rp);
  const resistance = kind === 'lp' ? (Rs + LOAD_R) * RL / (Rs + LOAD_R + RL) : Rs + Rp;
  const fc = 1 / (2 * Math.PI * resistance * LOAD_C);
  fitViewBox($('ldPlot'), 0.47, 260);
  plot($('ldPlot'), {
    x: { min: 100, max: 1e7, log: true, label: 'frequency (Hz)' },
    y: { min: -60, max: 5, label: 'magnitude (dB)' },
    legend: kind === 'lp' ? 'bl' : 'br',
    series: [
      { points: sample((f) => toDb(abs(firstOrder(kind, f / ideal))), 100, 1e7, 300, true), color: GREY, dash: '6 4', label: 'ideal' },
      { points: sample((f) => toDb(abs(loaded(kind, Rs, RL, f))), 100, 1e7, 300, true), label: 'with Rs, RL' },
    ],
    vlines: [{ x: fc, color: '#6446b9' }],
  });
  readout('ldOut', [
    ['ideal cutoff', formatEng(ideal, 'Hz', 4)],
    ['cutoff with Rs and RL', formatEng(fc, 'Hz', 4)],
    ['passband gain', `${K.toFixed(3)} (${toDb(K).toFixed(2)} dB)`],
  ]);
}

/* ───────── interactive 6: buffered and direct cascade ───────── */

const R1 = 2210, C1 = 47e-9;
const cascade = { fc2: 7200, k: 1, ready: false };

// The two pairs at frequency f: { buffered, direct } as complex transfer functions.
function pair(f) {
  const R2 = cascade.k * R1;
  const C2 = 1 / (2 * Math.PI * cascade.fc2 * R2);
  const H1 = firstOrder('lp', 2 * Math.PI * f * R1 * C1);
  const H2 = firstOrder('lp', f / cascade.fc2);
  // direct: the middle node sees C1 in parallel with the whole of section 2
  const node = parallel(zC(C1, f), add(zR(R2), zC(C2, f)));
  const direct = mul(div(node, add(zR(R1), node)), H2);
  return { buffered: mul(H1, H2), direct, C2 };
}

// Frequency at which a falling gain curve crosses 1/sqrt(2), by bisection on a log axis.
function halfPower(gainAt) {
  let low = 0.1, high = 1e7;
  for (let i = 0; i < 60; i++) {
    const mid = Math.sqrt(low * high);
    if (gainAt(mid) > Math.SQRT1_2) low = mid;
    else high = mid;
  }
  return Math.sqrt(low * high);
}

// The two magnitude curves, section 2's parts and the largest gap between the curves.
function drawCascade() {
  if (!cascade.ready) return;
  const buffered = (f) => toDb(abs(pair(f).buffered));
  const direct = (f) => toDb(abs(pair(f).direct));
  const lo = 10, hi = 1e6;
  const gap = Math.max(...sample((f) => buffered(f) - direct(f), lo, hi, 600, true).map((p) => p[1]));
  fitViewBox($('csPlot'), 0.5, 260);
  plot($('csPlot'), {
    x: { min: lo, max: hi, log: true, label: 'frequency (Hz)' },
    y: { min: -80, max: 5, label: 'magnitude (dB)' },
    legend: 'bl',
    series: [
      { points: sample(buffered, lo, hi, 400, true), color: GREEN, dash: '7 4', label: 'buffered' },
      { points: sample(direct, lo, hi, 400, true), color: ROSE, label: 'direct' },
    ],
    hlines: [{ y: toDb(Math.SQRT1_2), label: '−3 dB', color: GREY }],
  });
  readout('csOut', [
    ['section 2', `${formatEng(cascade.k * R1, 'Ω')}, ${formatEng(pair(1).C2, 'F')}`],
    ['cutoff, buffered', formatEng(halfPower((f) => abs(pair(f).buffered)), 'Hz')],
    ['cutoff, direct', formatEng(halfPower((f) => abs(pair(f).direct)), 'Hz')],
    ['largest difference', gap.toFixed(2) + ' dB'],
  ]);
}

/* ───────── wiring ───────── */

// A logarithmic slider that stores its value in state[key] and redraws.
function logSlider(container, label, state, key, min, max, unit, redraw) {
  const format = unit === null ? (v) => v.toPrecision(3) : (v) => formatEng(v, unit);
  slider($(container), { label, min, max, value: state[key], log: true, step: 0.001, format }, (v) => {
    state[key] = v;
    redraw();
  });
}

// Create the controls of the six interactive figures.
function buildControls() {
  const ratio = (v) => v.toPrecision(3);
  planeSlider = slider($('cpSlider'), { label: 'f / fc', min: 0.01, max: 100, value: 0.5, log: true, step: 0.001, format: ratio }, drawComplex);

  logSlider('wvSliders', 'cutoff fc', wave, 'fc', 100, 20000, 'Hz', drawWaves);
  logSlider('wvSliders', 'frequency f', wave, 'f', 10, 1e6, 'Hz', drawWaves);
  wave.ready = true;

  squareSlider = slider($('sqSlider'), { label: 'fc / f', min: 0.1, max: 30, value: 3, log: true, step: 0.001, format: ratio }, drawSquare);
  $('sqKind').addEventListener('change', drawSquare);

  logSlider('bdSliders', 'gain K', bode, 'K', 0.1, 100, null, drawBuilder);
  logSlider('bdSliders', 'corner 1', bode, 'f1', 10, 100000, 'Hz', drawBuilder);
  logSlider('bdSliders', 'corner 2', bode, 'f2', 10, 100000, 'Hz', drawBuilder);
  bode.ready = true;
  $('bdKind').addEventListener('change', drawBuilder);
  $('bdCount').addEventListener('change', drawBuilder);

  logSlider('ldSliders', 'source Rs', load, 'Rs', 1, 20000, 'Ω', drawLoading);
  logSlider('ldSliders', 'load RL', load, 'RL', 1000, 10e6, 'Ω', drawLoading);
  load.ready = true;
  $('ldKind').addEventListener('change', drawLoading);

  logSlider('csSliders', 'section 2 cutoff', cascade, 'fc2', 100, 100000, 'Hz', drawCascade);
  logSlider('csSliders', 'ratio k', cascade, 'k', 0.1, 100, null, drawCascade);
  cascade.ready = true;
}

// Redraw every interactive figure, each sized to its present width.
function drawAll() {
  drawShapes();
  drawFour();
  drawComplex();
  drawWaves();
  drawSquare();
  drawBuilder();
  drawLoading();
  drawCascade();
}

// Draw the figures, number the chapter, then redraw once the final widths are known.
function start() {
  drawStatic();
  buildControls();
  initChapter('frequency-response-and-filters');
  drawAll();
  let width = window.innerWidth, timer = 0;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    clearTimeout(timer);
    timer = setTimeout(drawAll, 150);
  });
}

start();
