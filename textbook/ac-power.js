// B EE 200 course text, chapter "Power in AC Circuits": the static circuits and the five interactive figures.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { cx, add, mul, div, abs, angle, polar, zR, zC, zL } from '../lib/complex.js';
import { plot, sample } from '../lib/plot.js';
import { drawScope } from '../lib/scope.js';
import { schematic } from '../lib/schematic.js';
import { initChapter } from '../lib/book.js';

const COLOR = { v: '#2a62a8', i: '#b8521c', p: '#217a4e', q: '#6446b9', s: '#b33366', gray: '#8a8995', ink: '#26252e' };
const FONT = { 'font-family': '"Source Sans 3", sans-serif', 'font-size': 14, fill: COLOR.ink };

/* ───────── helpers ───────── */

// Convert degrees to radians.
function rad(degrees) { return degrees * Math.PI / 180; }

// Give a plot a viewBox as wide as the space it has, so that its text keeps its size on a phone.
function fit(svg, height) {
  const width = Math.max(290, Math.min(700, Math.round(svg.parentElement.clientWidth - 26)));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
}

// Definition-list rows from [label, value] pairs.
function readout(node, rows) {
  node.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}

// A power with its unit; values that are only rounding noise next to `scale` print as 0.
function power(value, unit, scale) {
  return formatEng(Math.abs(value) < 1e-9 * scale ? 0 : value, unit);
}

// "lagging", "leading" or "unity" from the sign of the reactive power.
function sense(Q, S) {
  if (Math.abs(Q) < 1e-6 * S) return 'unity';
  return Q > 0 ? 'lagging' : 'leading';
}

// Rewrite SVG labels written as "Z_Th" so that the part after "_" is a subscript.
function subscripts(svg) {
  svg.querySelectorAll('text').forEach((node) => {
    const text = node.textContent;
    if (!text.includes('_')) return;
    node.textContent = '';
    const parts = text.split(/_([A-Za-z0-9]+)/);
    let lowered = false;
    parts.forEach((piece, k) => {
      if (k % 2 === 1) {
        svgEl('tspan', { dy: 4, 'font-size': '75%' }, node, piece);
        lowered = true;
      } else if (piece) {
        svgEl('tspan', lowered ? { dy: -4 } : {}, node, piece);
        lowered = false;
      }
    });
  });
}

// A straight arrow with a filled head, for phasors and power-triangle sides.
function arrow(svg, x1, y1, x2, y2, color, width = 2.5, dash = '') {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 2) return;
  const head = Math.min(9, length);
  const a = Math.atan2(y2 - y1, x2 - x1);
  svgEl('line', { x1, y1, x2: x2 - 0.7 * head * Math.cos(a), y2: y2 - 0.7 * head * Math.sin(a), stroke: color, 'stroke-width': width, 'stroke-dasharray': dash }, svg);
  const point = (turn) => `${x2 - head * Math.cos(a + turn)},${y2 - head * Math.sin(a + turn)}`;
  svgEl('polygon', { points: `${x2},${y2} ${point(0.42)} ${point(-0.42)}`, fill: color }, svg);
}

// A text label in the figure font.
function label(svg, x, y, text, extra = {}) {
  return svgEl('text', { ...FONT, x, y, ...extra }, svg, text);
}

/* ───────── static circuits ───────── */

// A box standing for a load between (x, 40) and (x, 120), with its name inside.
function loadBox(s, svg, x, name, top = 40, bottom = 120) {
  const mid = (top + bottom) / 2;
  s.wire([[x, top], [x, mid - 24]]);
  svgEl('rect', { x: x - 30, y: mid - 24, width: 60, height: 48, rx: 4, fill: '#fff', stroke: COLOR.ink, 'stroke-width': 2 }, svg);
  s.wire([[x, mid + 24], [x, bottom]]);
  s.text(x, mid + 5, name, 'middle');
}

// A load with two open terminals, its voltage polarity and the current entering the plus terminal.
function drawTerminalLoad(id, vName, iName) {
  const svg = $(id);
  const s = schematic(svg);
  s.wire([[60, 30], [210, 30]]);
  s.wire([[60, 120], [210, 120]]);
  loadBox(s, svg, 210, 'load', 30, 120);
  s.terminal(60, 30);
  s.terminal(60, 120);
  s.arrow(90, 18, 150, 18, {});
  s.text(120, 12, iName, 'middle', COLOR.i);
  s.vlabel(60, 50, 60, 100, '', COLOR.v);
  s.text(60, 80, vName, 'middle', COLOR.v);
  subscripts(svg);
}

// Source with one capacitor, for the energy example.
function drawCapExample() {
  const svg = $('exB');
  const s = schematic(svg);
  s.acsource(90, 130, 90, 30, { label: '5.00 V rms', value: '1.00 kHz', side: -1 });
  s.wire([[90, 30], [230, 30]]);
  s.capacitor(230, 30, 230, 130, { label: 'C', value: '470 nF' });
  s.wire([[230, 130], [90, 130]]);
}

// Series RL load on a source, for the complex power example.
function drawSeriesExample() {
  const svg = $('exC');
  const s = schematic(svg);
  s.acsource(90, 140, 90, 40, { label: '5.00 V rms', value: '1.00 kHz', side: -1 });
  s.wire([[90, 40], [110, 40]]);
  s.resistor(110, 40, 230, 40, { label: 'R = 220 Ω' });
  s.wire([[230, 40], [250, 40]]);
  s.inductor(250, 40, 250, 140, { label: 'L', value: '33 mH' });
  s.wire([[250, 140], [90, 140]]);
}

// Source, line resistance and three parallel loads.
function drawThreeLoads() {
  const svg = $('exD');
  const s = schematic(svg);
  s.acsource(28, 150, 28, 50, {});
  s.text(28, 174, 'source', 'middle');
  s.wire([[28, 50], [48, 50]]);
  s.resistor(48, 50, 120, 50, { label: '0.40 Ω' });
  s.wire([[120, 50], [300, 50]]);
  s.wire([[28, 150], [300, 150]]);
  loadBox(s, svg, 145, 'heater', 50, 150);
  loadBox(s, svg, 222, 'motor', 50, 150);
  loadBox(s, svg, 300, 'supply', 50, 150);
  s.dot(145, 50); s.dot(222, 50); s.dot(145, 150); s.dot(222, 150);
  s.text(205, 30, '120 V rms at the loads', 'middle');
}

// Source, optional line resistance, capacitor and inductive load.
function drawCorrection(id, withLine) {
  const svg = $(id);
  const s = schematic(svg);
  s.acsource(65, 145, 65, 40, withLine ? {} : { label: '120 V', value: '60 Hz', side: -1 });
  if (withLine) {
    s.text(65, 169, 'source', 'middle');
    s.resistor(65, 40, 160, 40, { label: 'R_line' });
    s.wire([[160, 40], [260, 40]]);
  } else {
    s.wire([[65, 40], [260, 40]]);
  }
  s.wire([[65, 145], [260, 145]]);
  s.capacitor(185, 40, 185, 145, { label: 'C', side: -1 });
  loadBox(s, svg, 260, withLine ? 'load' : 'motor', 40, 145);
  s.dot(185, 40); s.dot(185, 145);
  if (!withLine) {
    s.text(298, 88, '800 W');
    s.text(298, 106, 'pf 0.65');
  }
  subscripts(svg);
}

// Thevenin source and load. `parts` draws the load as the resistor and capacitor of the example.
function drawThevenin(id, parts) {
  const svg = $(id);
  const s = schematic(svg);
  s.acsource(60, 150, 60, 40, {});
  s.text(60, 174, parts ? '6.00 V rms' : 'V_Th', 'middle');
  s.wire([[60, 40], [70, 40]]);
  if (parts) {
    s.resistor(70, 40, 140, 40, { label: '150 Ω' });
    s.inductor(140, 40, 210, 40, { label: '+j200 Ω' });
  } else {
    svgEl('rect', { x: 110, y: 26, width: 60, height: 28, rx: 4, fill: '#fff', stroke: COLOR.ink, 'stroke-width': 2 }, svg);
    s.wire([[70, 40], [110, 40]]);
    s.wire([[170, 40], [210, 40]]);
    s.text(140, 18, 'Z_Th', 'middle');
  }
  s.wire([[210, 40], [255, 40]]);
  s.terminal(225, 40);
  s.terminal(225, 150);
  s.wire([[60, 150], [255, 150]]);
  if (parts) {
    s.resistor(255, 40, 255, 100, { label: '150 Ω' });
    s.capacitor(255, 100, 255, 150, { label: 'C' });
  } else {
    loadBox(s, svg, 255, 'Z_L', 40, 150);
  }
  subscripts(svg);
}

// Generator, load and sense resistor with the two probe points.
function drawBench(id, readings) {
  const svg = $(id);
  const s = schematic(svg);
  s.acsource(60, 180, 60, 40, {});
  s.text(60, 204, readings ? '1.50 kHz' : 'generator', 'middle');
  s.wire([[60, 40], [200, 40]]);
  loadBox(s, svg, 200, 'load', 40, 115);
  s.resistor(200, 115, 200, 180, { label: readings ? '22.1 Ω' : 'R_s', side: -1 });
  s.wire([[200, 180], [60, 180]]);
  s.ground(130, 180);
  s.dot(130, 180);
  s.dot(200, 40);
  s.dot(200, 115);
  s.wire([[200, 40], [246, 40]]);
  s.terminal(250, 40);
  s.text(260, 38, 'CH1');
  s.wire([[200, 115], [246, 115]]);
  s.terminal(250, 115);
  s.text(260, 113, 'CH2');
  if (readings) {
    s.text(260, 56, '2.50 V');
    s.text(260, 131, '221 mV');
  } else {
    s.text(260, 56, 'v_1');
    s.text(260, 131, 'v_s');
  }
  subscripts(svg);
}

// Scope screen of the bench example: CH1 leads CH2 by the measured time.
function drawBenchScope() {
  const svg = $('exGscope');
  const f = 1500, lead = 75e-6, tdiv = 100e-6;
  const v1 = (t) => 2.5 * Math.sin(2 * Math.PI * f * (t + lead));
  const v2 = (t) => 0.221 * Math.sin(2 * Math.PI * f * t);
  drawScope(svg, {
    tdiv, t0: -5 * tdiv,
    channels: [{ fn: v1, vdiv: 1, label: 'CH1' }, { fn: v2, vdiv: 0.1, label: 'CH2' }],
    cursorsT: [-lead, 0],
  });
}

// One power triangle with its corner at (x0, y0): base P, height Q (pixels, positive upward).
function triangle(svg, x0, y0, P, Q, names) {
  const x = x0 + P, y = y0 - Q;
  arrow(svg, x0, y0, x, y0, COLOR.p, 3.5);
  arrow(svg, x, y0, x, y, COLOR.q, 3.5);
  arrow(svg, x0, y0, x, y, COLOR.s, 2.5);
  const up = Q >= 0;
  label(svg, (x0 + x) / 2, y0 + (up ? 20 : -9), names[0], { fill: COLOR.p, 'text-anchor': 'middle', 'font-weight': 700 });
  label(svg, x + 8, (y0 + y) / 2 + 5, names[1], { fill: COLOR.q, 'font-weight': 700 });
  label(svg, (x0 + x) / 2 - 10, (y0 + y) / 2 + (up ? -8 : 18), names[2], { fill: COLOR.s, 'text-anchor': 'end', 'font-weight': 700 });
}

// The lagging and leading triangles side by side.
function drawTriangleSigns() {
  const svg = $('figTri');
  triangle(svg, 35, 150, 100, 90, ['P', 'Q > 0', 'S']);
  triangle(svg, 205, 60, 80, -90, ['P', 'Q < 0', 'S']);
  label(svg, 85, 206, 'lagging (inductive)', { 'text-anchor': 'middle' });
  label(svg, 260, 206, 'leading (capacitive)', { 'text-anchor': 'middle' });
}

/* ───────── figure 1: v, i and p with a phase slider ───────── */

const S1 = { Vm: 10, Im: 0.1, theta: 60 };

// Shade the area between the power curve and zero: one polygon for p > 0 and one for p < 0.
function shadePower(svg, axes, fn) {
  const points = sample(fn, 0, 720, 720);
  for (const [sign, color] of [[1, '#62b58a'], [-1, '#e0708a']]) {
    const edge = points.map(([x, y]) => [x, sign * Math.max(0, sign * y)]);
    const all = [[0, 0], ...edge, [720, 0]];
    svgEl('polygon', { points: all.map(([x, y]) => `${axes.toX(x).toFixed(1)},${axes.toY(y).toFixed(1)}`).join(' '), fill: color, 'fill-opacity': 0.4 }, svg);
  }
}

// Redraw the waveforms, the shaded power and the readouts for the current angle.
function drawS1() {
  const th = rad(S1.theta);
  const half = S1.Vm * S1.Im / 2;
  const P = half * Math.cos(th), Q = half * Math.sin(th);
  const v = (deg) => S1.Vm * Math.cos(rad(deg) + th);
  const i = (deg) => S1.Im * Math.cos(rad(deg));
  const p = (deg) => v(deg) * i(deg);
  const x = { min: 0, max: 720, label: 'ωt (degrees)', eng: false };

  fit($('s1Wave'), 190);
  plot($('s1Wave'), {
    x, y: { min: -1.15, max: 2.3, label: 'of amplitude' },
    series: [
      { points: sample((d) => v(d) / S1.Vm, 0, 720, 360), color: COLOR.v, label: 'v (10 V)' },
      { points: sample((d) => i(d) / S1.Im, 0, 720, 360), color: COLOR.i, label: 'i (100 mA)', dash: '7 4' },
    ],
  });
  fit($('s1Power'), 250);
  const axes = plot($('s1Power'), {
    x, y: { min: -0.55, max: 1.25, label: 'p (W)' },
    series: [
      { points: sample(p, 0, 720, 360), color: COLOR.ink, label: 'p(t)' },
      { points: [[0, P], [720, P]], color: COLOR.p, label: 'average P', dash: '6 4' },
    ],
    hlines: [{ y: 0, color: COLOR.gray }],
  });
  shadePower($('s1Power'), axes, p);

  readout($('s1Out'), [
    ['θ = θ<sub>v</sub> − θ<sub>i</sub>', `${S1.theta}°`],
    ['P (average)', power(P, 'W', half)],
    ['Q', power(Q, 'VAR', half)],
    ['Largest p', power(P + half, 'W', half)],
    ['Smallest p', power(P - half, 'W', half)],
    ['Time with p < 0', `${(Math.abs(S1.theta) / 180 * 100).toFixed(1)} % of each cycle`],
  ]);
}

// Create the angle slider of figure 1.
function buildS1() {
  slider($('s1Sliders'), { label: 'Angle θ', min: -90, max: 90, value: S1.theta, step: 1, format: (v) => v.toFixed(0) + '°' },
    (v) => { S1.theta = Math.round(v); drawS1(); });
}

/* ───────── figure 2: energy exchange with a reactive element ───────── */

const S2 = { V: 5, f: 1000, kind: 'C', C: 470e-9, L: 56e-3, deg: 45, frame: 0, last: 0, slider: null };

// Voltage, current, power and stored energy of the element at angle `deg` of the source voltage.
function exchange(deg) {
  const w = 2 * Math.PI * S2.f;
  const Vm = S2.V * Math.SQRT2;
  const Im = S2.kind === 'C' ? w * S2.C * Vm : Vm / (w * S2.L);
  const v = Vm * Math.cos(rad(deg));
  // capacitor current leads the voltage by 90 degrees, inductor current lags it by 90 degrees
  const i = Im * Math.cos(rad(deg) + (S2.kind === 'C' ? Math.PI / 2 : -Math.PI / 2));
  const energy = S2.kind === 'C' ? 0.5 * S2.C * v * v : 0.5 * S2.L * i * i;
  const peak = S2.kind === 'C' ? 0.5 * S2.C * Vm * Vm : 0.5 * S2.L * Im * Im;
  return { v, i, p: v * i, energy, peak, Vm, Im, pPeak: Vm * Im / 2 };
}

// The circuit with an arrow showing the direction of energy flow and the stored energy bar.
function drawS2Circuit(now) {
  const svg = $('s2Circ');
  svg.textContent = '';
  const s = schematic(svg);
  s.acsource(40, 150, 40, 50, {});
  s.text(40, 176, '5 V rms', 'middle');
  s.wire([[40, 50], [190, 50], [190, 60]]);
  s.wire([[40, 150], [190, 150], [190, 140]]);
  if (S2.kind === 'C') s.capacitor(190, 60, 190, 140, { label: '470 nF' });
  else s.inductor(190, 60, 190, 140, { label: '56 mH' });

  const size = now.p / now.pPeak;
  if (Math.abs(size) < 0.03) {
    label(svg, 115, 104, 'p = 0', { 'text-anchor': 'middle' });
  } else {
    const half = 14 + 38 * Math.abs(size);
    const from = size > 0 ? 115 - half : 115 + half;
    const to = size > 0 ? 115 + half : 115 - half;
    arrow(svg, from, 100, to, 100, size > 0 ? COLOR.p : COLOR.s, 5);
    label(svg, 115, 84, size > 0 ? 'energy in' : 'energy back', { 'text-anchor': 'middle', fill: size > 0 ? COLOR.p : COLOR.s });
  }

  const level = now.energy / now.peak;
  svgEl('rect', { x: 262, y: 50, width: 28, height: 100, fill: '#fff', stroke: COLOR.ink, 'stroke-width': 1.5 }, svg);
  svgEl('rect', { x: 262, y: 150 - 100 * level, width: 28, height: 100 * level, fill: '#6446b9', 'fill-opacity': 0.65 }, svg);
  label(svg, 276, 40, 'stored w', { 'text-anchor': 'middle' });
  label(svg, 276, 168, formatEng(now.energy < 1e-9 * now.peak ? 0 : now.energy, 'J'), { 'text-anchor': 'middle' });

  label(svg, 20, 212, `v = ${formatEng(Math.abs(now.v) < 1e-9 ? 0 : now.v, 'V')}`, { fill: COLOR.v });
  label(svg, 150, 212, `i = ${formatEng(Math.abs(now.i) < 1e-9 ? 0 : now.i, 'A')}`, { fill: COLOR.i });
  label(svg, 20, 238, `p = v i = ${power(now.p, 'W', now.pPeak)}`);
}

// Power and stored energy over one cycle, each as a fraction of its peak, with the present instant marked.
function drawS2Plot(now) {
  fit($('s2Plot'), 250);
  plot($('s2Plot'), {
    x: { min: 0, max: 360, label: 'ωt (degrees)', eng: false }, y: { min: -1.15, max: 1.15, label: 'of peak value' },
    series: [
      { points: sample((d) => exchange(d).v / now.Vm, 0, 360, 180), color: COLOR.v, dash: '2 3', width: 1.6 },
      { points: sample((d) => exchange(d).i / now.Im, 0, 360, 180), color: COLOR.i, dash: '7 4', width: 1.6 },
      { points: sample((d) => exchange(d).p / now.pPeak, 0, 360, 180), color: COLOR.p },
      { points: sample((d) => exchange(d).energy / now.peak, 0, 360, 180), color: COLOR.q },
    ],
    vlines: [{ x: S2.deg, color: COLOR.gray }],
    marks: [{ x: S2.deg, y: now.p / now.pPeak, color: COLOR.p }, { x: S2.deg, y: now.energy / now.peak, color: COLOR.q }],
  });
}

// Redraw figure 2 at the present angle.
function drawS2() {
  const now = exchange(S2.deg);
  drawS2Circuit(now);
  drawS2Plot(now);
  const period = 1 / S2.f;
  readout($('s2Out'), [
    ['Time', formatEng(S2.deg / 360 * period, 's') + ` of a ${formatEng(period, 's')} period`],
    ['Q', formatEng((S2.kind === 'C' ? -1 : 1) * now.pPeak, 'VAR')],
    ['Peak stored energy', formatEng(now.peak, 'J')],
    ['Average power', '0 W'],
  ]);
}

// Advance the angle while the animation runs (one cycle in six seconds).
function stepS2(time) {
  if (!S2.frame) return;
  const elapsed = S2.last ? time - S2.last : 0;
  S2.last = time;
  S2.slider.set((S2.deg + elapsed * 0.06) % 360);
  S2.frame = requestAnimationFrame(stepS2);
}

// Start or stop the animation.
function togglePlay() {
  const button = $('s2Play');
  if (S2.frame) {
    cancelAnimationFrame(S2.frame);
    S2.frame = 0;
  } else {
    S2.last = 0;
    S2.frame = requestAnimationFrame(stepS2);
  }
  button.textContent = S2.frame ? 'Pause' : 'Play';
  button.classList.toggle('on', Boolean(S2.frame));
  button.setAttribute('aria-pressed', String(Boolean(S2.frame)));
}

// Choose the capacitor or the inductor.
function chooseElement(kind) {
  S2.kind = kind;
  for (const name of ['C', 'L']) {
    $('s2' + name).classList.toggle('on', name === kind);
    $('s2' + name).setAttribute('aria-pressed', String(name === kind));
  }
  drawS2();
}

// Create the controls of figure 2.
function buildS2() {
  S2.slider = slider($('s2Slider'), { label: 'Angle ωt', min: 0, max: 360, value: S2.deg, step: 1, format: (v) => v.toFixed(0) + '°' },
    (v) => { S2.deg = v; drawS2(); });
  $('s2C').addEventListener('click', () => chooseElement('C'));
  $('s2L').addEventListener('click', () => chooseElement('L'));
  $('s2Play').addEventListener('click', togglePlay);
}

/* ───────── figure 3: the power triangle ───────── */

const S3 = { V: 10, mode: 'rx', R: 100, X: 75, S: 0.8, pf: 0.8 };

// P, Q and the series load R + jX of the present description.
function loadPowers() {
  if (S3.mode === 'rx') {
    const I = div(cx(S3.V), cx(S3.R, S3.X));
    const P = abs(I) ** 2 * S3.R, Q = abs(I) ** 2 * S3.X;
    return { P, Q, R: S3.R, X: S3.X, I: abs(I) };
  }
  const sign = $('s3Lead').checked ? -1 : 1;
  const P = S3.S * S3.pf, Q = sign * S3.S * Math.sqrt(1 - S3.pf ** 2);
  const I = S3.S / S3.V;
  return { P, Q, R: P / I ** 2, X: Q / I ** 2, I };
}

// Draw the triangle with equal scales on both axes, and list the numbers.
function drawS3() {
  const s = loadPowers();
  const S = Math.hypot(s.P, s.Q);
  const svg = $('s3Tri');
  svg.textContent = '';
  const scale = Math.min(250 / s.P, 240 / Math.max(Math.abs(s.Q), 1e-12));
  const x0 = 45, y0 = s.Q >= 0 ? 265 : 35;
  svgEl('line', { x1: 10, y1: y0, x2: 345, y2: y0, stroke: '#cfc9bc' }, svg);
  label(svg, 352, y0 + (s.Q >= 0 ? 20 : -8), 'Re', { 'text-anchor': 'end', fill: COLOR.gray });
  svgEl('line', { x1: x0, y1: 10, x2: x0, y2: 290, stroke: '#cfc9bc' }, svg);
  label(svg, x0 - 6, s.Q >= 0 ? 20 : 286, s.Q >= 0 ? 'Im' : '−Im', { 'text-anchor': 'end', fill: COLOR.gray });
  const P = s.P * scale, Q = s.Q * scale;
  const th = Math.atan2(s.Q, s.P);
  if (Math.abs(Q) < 2) {
    arrow(svg, x0, y0, x0 + P, y0, COLOR.p, 4);
    label(svg, x0 + P / 2, y0 - 10, '|S| = P', { 'text-anchor': 'middle', fill: COLOR.p, 'font-weight': 700 });
  } else {
    const narrow = P < 45 || Math.abs(Q) < 30;   // too small for labels on every side
    triangle(svg, x0, y0, P, Q, narrow ? ['', '', ''] : ['P', 'Q', 'S']);
    if (narrow) label(svg, 90, 150, 'P (green), Q (violet), S (red)', { fill: COLOR.gray });
    if (Math.abs(th) > rad(15) && P > 90 && Math.abs(Q) > 40) {
      const r = 34;
      svgEl('path', { d: `M${x0 + r},${y0} A${r},${r} 0 0 ${th > 0 ? 0 : 1} ${x0 + r * Math.cos(th)},${y0 - r * Math.sin(th)}`, fill: 'none', stroke: COLOR.ink }, svg);
      label(svg, x0 + (r + 9) * Math.cos(th / 2), y0 - (r + 9) * Math.sin(th / 2) + 5, 'θ');
    }
  }
  readout($('s3Out'), [
    ['P', power(s.P, 'W', S)],
    ['Q', power(s.Q, 'VAR', S)],
    ['|S|', power(S, 'VA', S)],
    ['θ', `${(th * 180 / Math.PI).toFixed(1)}°`],
    ['pf = P/|S|', `${(s.P / S).toFixed(3)} ${sense(s.Q, S)}`],
    ['I<sub>rms</sub>', formatEng(s.I, 'A')],
    ['Series R', formatEng(s.R, 'Ω')],
    ['Series X', formatEng(Math.abs(s.X) < 1e-9 * s.R ? 0 : s.X, 'Ω')],
  ]);
}

// Switch between the two ways of describing the load.
function chooseMode(mode) {
  S3.mode = mode;
  $('s3SlidersRX').hidden = mode !== 'rx';
  $('s3SlidersPF').hidden = mode !== 'pf';
  for (const [id, name] of [['s3RX', 'rx'], ['s3PF', 'pf']]) {
    $(id).classList.toggle('on', name === mode);
    $(id).setAttribute('aria-pressed', String(name === mode));
  }
  drawS3();
}

// Create the sliders of figure 3.
function buildS3() {
  let ready = false;
  const make = (box, key, name, min, max, step, format) => slider($(box), { label: name, min, max, value: S3[key], step, format },
    (v) => { S3[key] = v; if (ready) drawS3(); });
  make('s3SlidersRX', 'R', 'R', 10, 500, 5, (v) => formatEng(v, 'Ω'));
  make('s3SlidersRX', 'X', 'X', -500, 500, 5, (v) => formatEng(v, 'Ω'));
  make('s3PFbox', 'S', '|S|', 0.1, 2, 0.05, (v) => formatEng(v, 'VA'));
  make('s3PFbox', 'pf', 'Power factor', 0.1, 1, 0.01, (v) => v.toFixed(2));
  ready = true;
  $('s3RX').addEventListener('click', () => chooseMode('rx'));
  $('s3PF').addEventListener('click', () => chooseMode('pf'));
  $('s3Lead').addEventListener('change', drawS3);
  drawS3();
}

/* ───────── figure 4: power-factor correction ───────── */

const S5 = { V: 120, f: 60, P: 800, Rline: 0.3, pf: 0.65, C: 0 };

// Currents and reactive powers of the load with capacitance C across it.
function correction() {
  const Iload = S5.P / (S5.V * S5.pf);
  const load = polar(Iload, -Math.acos(S5.pf) * 180 / Math.PI);
  const cap = S5.C > 0 ? div(cx(S5.V), zC(S5.C, S5.f)) : cx(0);
  const line = add(load, cap);
  const QL = -S5.V * load.im, Q = -S5.V * line.im;
  return { load, cap, line, QL, Q, S: Math.hypot(S5.P, Q) };
}

// Colored text lines in the top right corner of a figure.
function legend(svg, x, y, items) {
  items.forEach(([text, color], k) => {
    svgEl('line', { x1: x, y1: y + 18 * k - 5, x2: x + 18, y2: y + 18 * k - 5, stroke: color, 'stroke-width': 3 }, svg);
    label(svg, x + 24, y + 18 * k, text);
  });
  subscripts(svg);
}

// Load current, then capacitor current from its tip; their sum is the line current. 11 px per ampere.
function drawCurrentPhasors(c) {
  const svg = $('s5Phasor');
  svg.textContent = '';
  const k = 11, x0 = 40, y0 = 150;
  const X = (z) => x0 + z.re * k, Y = (z) => y0 - z.im * k;
  svgEl('line', { x1: 10, y1: y0, x2: 290, y2: y0, stroke: '#cfc9bc' }, svg);
  svgEl('line', { x1: x0, y1: 10, x2: x0, y2: 335, stroke: '#cfc9bc' }, svg);
  arrow(svg, x0, y0, x0 + 150, y0, COLOR.v, 1.5, '4 3');
  label(svg, x0 + 156, y0 + 5, 'V', { fill: COLOR.v, 'font-weight': 700 });
  arrow(svg, x0, y0, X(c.load), Y(c.load), COLOR.i, 3);
  arrow(svg, X(c.load), Y(c.load), X(c.line), Y(c.line), COLOR.q, 3);
  arrow(svg, x0, y0, X(c.line), Y(c.line), COLOR.s, 3);
  legend(svg, 160, 250, [['I_load', COLOR.i], ['I_C', COLOR.q], ['I_line', COLOR.s]]);
}

// The load's triangle dashed, the corrected one solid, on the same fixed scale in P and Q.
function drawCorrectionTriangle(c) {
  const svg = $('s5Tri');
  svg.textContent = '';
  const k = 0.108, x0 = 40, y0 = 170;
  const x = x0 + S5.P * k, yLoad = y0 - c.QL * k, y = y0 - c.Q * k;
  svgEl('line', { x1: 10, y1: y0, x2: 290, y2: y0, stroke: '#cfc9bc' }, svg);
  svgEl('path', { d: `M${x0},${y0} L${x},${yLoad} L${x},${y0}`, fill: 'none', stroke: COLOR.gray, 'stroke-width': 1.8, 'stroke-dasharray': '6 4' }, svg);
  arrow(svg, x0, y0, x, y0, COLOR.p, 3.5);
  arrow(svg, x, y0, x, y, COLOR.q, 3.5);
  arrow(svg, x0, y0, x, y, COLOR.s, 2.5);
  arrow(svg, x + 14, yLoad, x + 14, y, COLOR.gray, 2);
  if (Math.abs(yLoad - y) > 12) {
    const name = label(svg, x + 22, (yLoad + y) / 2 + 5, 'Q_C', { fill: COLOR.ink });
    name.setAttribute('font-weight', 700);
  }
  legend(svg, 170, 280, [['P', COLOR.p], ['Q with C', COLOR.q], ['S with C', COLOR.s], ['load alone', COLOR.gray]]);
}

// Redraw the correction figure and its numbers.
function drawS5() {
  const c = correction();
  drawCurrentPhasors(c);
  drawCorrectionTriangle(c);
  const pf = S5.P / c.S;
  const Iline = abs(c.line), Iload = abs(c.load);
  readout($('s5Out'), [
    ['I<sub>load</sub> (rms)', formatEng(Iload, 'A')],
    ['I<sub>C</sub> (rms)', formatEng(abs(c.cap), 'A')],
    ['I<sub>line</sub> (rms)', formatEng(Iline, 'A')],
    ['Q seen by the line', power(c.Q, 'VAR', c.S)],
    ['|S|', formatEng(c.S, 'VA', 4)],
    ['Power factor', `${pf.toFixed(3)} ${pf > 0.99995 ? '' : c.Q > 0 ? 'lagging' : 'leading'}`],
    ['Line loss', `${formatEng(Iline ** 2 * S5.Rline, 'W')} (without C: ${formatEng(Iload ** 2 * S5.Rline, 'W')})`],
  ]);
}

// Create the sliders of the correction figure.
function buildS5() {
  let ready = false;
  const make = (key, name, min, max, step, format) => slider($('s5Sliders'), { label: name, min, max, value: S5[key], step, format },
    (v) => { S5[key] = v; if (ready) drawS5(); });
  make('C', 'Capacitor C', 0, 300e-6, 1e-6, (v) => formatEng(v, 'F'));
  make('pf', 'Load pf (lag)', 0.5, 0.95, 0.01, (v) => v.toFixed(2));
  ready = true;
  drawS5();
}

/* ───────── figure 5: load power over the load impedance plane ───────── */

const S6 = { V: 6, Rth: 150, Xth: 200, RL: 400, XL: 0, sliders: {} };

// Average power in the load RL + jXL.
function loadPower(RL, XL) {
  const total = add(cx(S6.Rth, S6.Xth), cx(RL, XL));
  return (S6.V / abs(total)) ** 2 * RL;
}

// The circle of loads that receive the fraction k of the maximum power.
function contour(k) {
  const center = S6.Rth * (2 / k - 1);
  const radius = 2 * S6.Rth * Math.sqrt(1 - k) / k;
  const points = [];
  for (let n = 0; n <= 360; n++) points.push([center + radius * Math.cos(rad(n)), -S6.Xth + radius * Math.sin(rad(n))]);
  return points;
}

// Redraw the plane and the numbers for the chosen load.
function drawS6() {
  const svg = $('s6Plot');
  fit(svg, 380);
  const Pmax = S6.V ** 2 / (4 * S6.Rth);
  const Rres = Math.hypot(S6.Rth, S6.Xth);
  plot(svg, {
    x: { min: 0, max: 600, label: 'load resistance R_L (Ω)', eng: false },
    y: { min: -600, max: 300, label: 'load reactance X_L (Ω)' },
    series: [
      { points: contour(0.95), color: '#217a4e' },
      { points: contour(0.75), color: '#2a62a8' },
      { points: contour(0.5), color: '#6446b9' },
      { points: contour(0.25), color: '#8a8995' },
    ],
    hlines: [{ y: 0, color: COLOR.gray }],
    marks: [
      { x: S6.Rth, y: -S6.Xth, color: COLOR.p },
      { x: Rres, y: 0, color: COLOR.v },
      { x: S6.RL, y: S6.XL, color: COLOR.s },
    ],
  });
  subscripts(svg);
  const P = loadPower(S6.RL, S6.XL);
  const Irms = S6.V / abs(cx(S6.Rth + S6.RL, S6.Xth + S6.XL));
  readout($('s6Out'), [
    ['<span style="color:#b33366">●</span> your load', `${S6.RL.toFixed(0)} ${S6.XL < 0 ? '−' : '+'} j${Math.abs(S6.XL).toFixed(0)} Ω`],
    ['Load power', `${formatEng(P, 'W')} = ${(100 * P / Pmax).toFixed(1)} % of P<sub>max</sub>`],
    ['Current (rms)', formatEng(Irms, 'A')],
    ['Lost in R<sub>Th</sub>', formatEng(Irms ** 2 * S6.Rth, 'W')],
    ['<span style="color:#217a4e">●</span> conjugate match', `${S6.Rth} − j${S6.Xth} Ω: ${formatEng(Pmax, 'W')}`],
    ['<span style="color:#2a62a8">●</span> best resistor', `${formatEng(Rres, 'Ω')}: ${formatEng(loadPower(Rres, 0), 'W')}`],
  ]);
}

// Create the sliders and buttons of the matching figure.
function buildS6() {
  let ready = false;
  const make = (key, name, min, max) => {
    S6.sliders[key] = slider($('s6Sliders'), { label: name, min, max, value: S6[key], step: 5, format: (v) => v.toFixed(0) + ' Ω' },
      (v) => { S6[key] = v; if (ready) drawS6(); });
  };
  make('RL', 'R<sub>L</sub>', 5, 600);
  make('XL', 'X<sub>L</sub>', -600, 300);
  ready = true;
  $('s6Conj').addEventListener('click', () => { S6.sliders.RL.set(S6.Rth); S6.sliders.XL.set(-S6.Xth); });
  $('s6Res').addEventListener('click', () => { S6.sliders.RL.set(Math.hypot(S6.Rth, S6.Xth)); S6.sliders.XL.set(0); });
  drawS6();
}

/* ───────── start ───────── */

// Draw every static figure.
function drawStatic() {
  drawTerminalLoad('figSign', 'v', 'i');
  drawTerminalLoad('exA', '12 V', '40 mA, 50° behind');
  drawCapExample();
  drawSeriesExample();
  drawTriangleSigns();
  drawThreeLoads();
  drawCorrection('figPfc', true);
  drawCorrection('exE', false);
  drawThevenin('figThev', false);
  drawThevenin('exF', true);
  drawBench('figBench', false);
  drawBench('exG', true);
  drawBenchScope();
}

// Draw everything, then number and typeset the page.
function start() {
  drawStatic();
  buildS1();
  buildS2();
  buildS3();
  buildS5();
  buildS6();
  initChapter('ac-power');
}

start();

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { drawS1(); drawS2(); drawS6(); }, 150);
});
