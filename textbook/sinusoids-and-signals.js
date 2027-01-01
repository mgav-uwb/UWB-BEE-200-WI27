// B EE 200 chapter "Sinusoids and Periodic Signals": figures, interactive figures and computed tables.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { plot, sample } from '../lib/plot.js';
import { schematic } from '../lib/schematic.js';
import { initChapter } from '../lib/book.js';

const BLUE = '#2a62a8', ORANGE = '#b8521c', GREEN = '#217a4e', LILAC = '#6446b9', GREY = '#9a98a6';
const TAU = 2 * Math.PI;

/* ───────── helpers ───────── */

// Functions that redraw a figure at the current width of the page.
const redraws = [];

// Register a drawing function, draw once, and draw again whenever the window width changes.
function responsive(draw) {
  redraws.push(draw);
  draw();
}

// Give an svg a viewBox as wide as it is on screen, so that its text keeps its size on a phone.
function fit(svg, height, maxWidth = 640) {
  const width = Math.round(Math.min(maxWidth, Math.max(260, svg.clientWidth || maxWidth)));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.maxWidth = maxWidth + 'px';
  return width;
}

// A number with a true minus sign and a fixed number of decimals.
function num(value, decimals = 2) {
  const text = value.toFixed(decimals);
  return (Number(text) === 0 ? text.replace('-', '') : text).replace('-', '−');
}

// Fill a <dl class="readout"> from [term, value] pairs.
function readout(id, pairs) {
  $(id).innerHTML = pairs.map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join('');
}

/* ───────── waveforms of unit amplitude, period 1, cosine reference ───────── */

// Square wave: +1 for |x| < 1/4, -1 for the rest of the period.
function squareWave(x) {
  return Math.abs(x - Math.round(x)) < 0.25 ? 1 : -1;
}

// Triangle wave: +1 at x = 0, -1 at x = 1/2.
function triangleWave(x) {
  return 1 - 4 * Math.abs(x - Math.round(x));
}

// Sawtooth: rises from -1 to +1 once per period.
function sawWave(x) {
  return 2 * (x - Math.floor(x)) - 1;
}

const SHAPES = {
  sine: (x) => Math.cos(TAU * x),
  square: squareWave,
  triangle: triangleWave,
};

// Average, mean square, peak and mean magnitude about the average of fn over one period of length 1.
function statistics(fn, n = 3600) {
  const values = [];
  for (let i = 0; i < n; i++) values.push(fn((i + 0.5) / n));
  const mean = values.reduce((sum, v) => sum + v, 0) / n;
  const meanSquare = values.reduce((sum, v) => sum + v * v, 0) / n;
  const meanAbsAc = values.reduce((sum, v) => sum + Math.abs(v - mean), 0) / n;
  const peak = values.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  return { mean, meanSquare, rms: Math.sqrt(meanSquare), acRms: Math.sqrt(Math.max(0, meanSquare - mean * mean)), meanAbsAc, peak };
}

/* ───────── circuit figures ───────── */

// Write the source name v with the subscript g, ending at (x, y).
function sourceName(s, x, y) {
  const node = s.text(x, y, 'v', 'end');
  svgEl('tspan', { dy: 4, 'font-size': '75%' }, node, 'g');
}

// Series source, resistor and capacitor, output across the capacitor.
function drawRC() {
  const s = schematic($('schRC'));
  s.acsource(60, 140, 60, 40, {});
  sourceName(s, 34, 95);
  s.wire([[60, 40], [90, 40]]);
  s.resistor(90, 40, 190, 40, { label: 'R', value: '5.6 kΩ' });
  s.wire([[190, 40], [220, 40]]);
  s.capacitor(220, 40, 220, 140, { label: 'C', value: '18 nF', side: -1 });
  s.wire([[220, 140], [60, 140]]);
  s.ground(140, 140);
  s.dot(140, 140);
  s.dot(220, 40);
  s.dot(220, 140);
  s.wire([[220, 40], [265, 40]]);
  s.wire([[220, 140], [265, 140]]);
  s.terminal(269, 40);
  s.terminal(269, 140);
  s.vlabel(282, 58, 282, 122, 'v');
}

// A sinusoidal source across one resistor.
function drawLoad() {
  const s = schematic($('schLoad'));
  s.acsource(80, 130, 80, 40, {});
  sourceName(s, 54, 90);
  s.wire([[80, 40], [210, 40]]);
  s.resistor(210, 40, 210, 130, { label: 'R', value: '180 Ω' });
  s.wire([[210, 130], [80, 130]]);
  s.ground(145, 130);
  s.dot(145, 130);
}

// A voltage divider feeding an amplifier block drawn as a triangle.
function drawChain() {
  const s = schematic($('schChain'));
  s.terminal(30, 40);
  s.text(30, 28, 'in', 'middle');
  s.wire([[34, 40], [50, 40]]);
  s.resistor(50, 40, 150, 40, { label: 'R₁', value: '8.2 kΩ' });
  s.wire([[150, 40], [220, 40]]);
  s.dot(150, 40);
  s.resistor(150, 40, 150, 140, { label: 'R₂', value: '2.7 kΩ', side: -1 });
  s.ground(150, 140);
  svgEl('path', { d: 'M220,14 L274,40 L220,66 Z', fill: '#fff', stroke: '#26252e', 'stroke-width': 2, 'stroke-linejoin': 'round' }, $('schChain'));
  s.text(236, 45, '×12', 'middle');
  s.wire([[274, 40], [304, 40]]);
  s.terminal(308, 40);
  s.text(308, 28, 'out', 'middle');
}

/* ───────── static plots ───────── */

// The signal of the "reading an expression" example, with its first maximum.
function drawExpression() {
  const svg = $('exExpr');
  fit(svg, 250, 520);
  const amplitude = 3.6, w = 12000, phase = -50 * Math.PI / 180;
  const v = (t) => amplitude * Math.cos(w * t + phase);
  const tPeak = -phase / w;
  const axes = plot(svg, {
    x: { min: 0, max: 1e-3, label: 'time (s)' }, y: { min: -5, max: 5.5, label: 'v (V)' },
    series: [{ points: sample(v, 0, 1e-3) }],
    marks: [{ x: 0, y: v(0) }, { x: tPeak, y: amplitude }],
  });
  // labels placed clear of the curve: above the crest, and under the starting point
  const text = { 'font-size': 12, fill: '#b33366', 'font-family': '"Source Sans 3", sans-serif' };
  svgEl('text', { ...text, x: axes.toX(tPeak), y: axes.toY(amplitude) - 10, 'text-anchor': 'middle' }, svg, formatEng(tPeak, 's', 4));
  svgEl('text', { ...text, x: axes.toX(0) + 4, y: axes.toY(1) }, svg, 'v(0)');
}

// The two traces of the phase example.
function drawTraces() {
  const svg = $('exTraces');
  fit(svg, 250, 520);
  const T = 250e-6, shift = 35e-6;
  plot(svg, {
    x: { min: -50e-6, max: 400e-6, label: 'time (s)' }, y: { min: -3, max: 4.4, label: 'voltage (V)' },
    series: [
      { points: sample((t) => 2.5 * Math.cos(TAU * t / T), -50e-6, 400e-6), color: BLUE, label: 'v1' },
      { points: sample((t) => 1.5 * Math.cos(TAU * (t - shift) / T), -50e-6, 400e-6), color: ORANGE, label: 'v2' },
    ],
    vlines: [{ x: 0, color: BLUE }, { x: shift, color: ORANGE }],
    marks: [{ x: 0, y: 2.5, color: BLUE }, { x: shift, y: 1.5, color: ORANGE }],
  });
}

// Four standard waveforms, one small plot each.
function drawShapes() {
  const shapes = [
    ['shSquare', 'square', squareWave, -1.5],
    ['shTriangle', 'triangle', triangleWave, -1.5],
    ['shSaw', 'sawtooth', sawWave, -1.5],
    ['shPulse', 'pulse train', (x) => (x - Math.floor(x) < 0.25 ? 1 : 0), -0.5],
  ];
  for (const [id, name, fn, low] of shapes) {
    const svg = $(id);
    fit(svg, 190, 320);
    plot(svg, {
      x: { min: 0, max: 2e-3, label: 'time (s)' }, y: { min: low, max: 2, label: 'v (V)' },
      series: [{ points: sample((t) => fn(t / 1e-3), 0, 2e-3, 1200), label: name }],
    });
  }
}

// The pulse train of the duty-cycle example with its average and RMS levels.
function drawPulseExample() {
  const svg = $('exPulse');
  fit(svg, 230, 520);
  const A = 5, D = 0.3;
  const v = (x) => (x - Math.floor(x) < D ? A : 0);
  const stats = statistics(v);
  plot(svg, {
    x: { min: 0, max: 3, label: 'time (periods)', eng: false }, y: { min: -1, max: 9, label: 'v (V)' },
    series: [
      { points: sample(v, 0, 3, 1500), label: 'v' },
      { points: [[0, stats.rms], [3, stats.rms]], color: ORANGE, dash: '5 4', label: `RMS ${num(stats.rms, 3)} V` },
      { points: [[0, stats.mean], [3, stats.mean]], color: GREEN, dash: '5 4', label: `average ${num(stats.mean, 3)} V` },
    ],
  });
}

// Sum of the first `terms` odd harmonics of a square wave of amplitude A, at x periods.
function partialSum(x, terms, A = 1) {
  let sum = 0;
  for (let k = 0; k < terms; k++) {
    const n = 2 * k + 1;
    sum += (k % 2 ? -1 : 1) * Math.cos(TAU * n * x) / n;
  }
  return 4 * A / Math.PI * sum;
}

// The square wave of the harmonics example and the sum of its first three terms.
function drawHarmonicExample() {
  const svg = $('exHarm');
  fit(svg, 250, 520);
  const A = 3, f = 1500, span = 2 / f;
  plot(svg, {
    x: { min: 0, max: span, label: 'time (s)' }, y: { min: -4.5, max: 6.5, label: 'v (V)' },
    series: [
      { points: sample((t) => A * squareWave(f * t), 0, span, 1200), color: GREY, label: 'square' },
      { points: sample((t) => partialSum(f * t, 3, A), 0, span), color: BLUE, label: '1 + 3 + 5' },
    ],
  });
}

/* ───────── computed tables ───────── */

// Compare a true-RMS meter and an average-responding meter on waveforms of peak value 1 V.
function fillMeterTable() {
  const pulse = (x) => (x < 0.1 ? 1 : 0);
  const rows = [
    ['Sine', SHAPES.sine],
    ['Square, ±1 V', squareWave],
    ['Triangle, ±1 V', triangleWave],
    ['Pulse train, 0 to 1 V, D = 0.1', pulse],
  ];
  const formFactor = Math.PI / (2 * Math.SQRT2);
  for (const [name, fn] of rows) {
    const stats = statistics(fn);
    const reading = formFactor * stats.meanAbsAc;
    const error = (reading / stats.acRms - 1) * 100;
    const row = $('meterTable').insertRow();
    row.innerHTML = `<td>${name}</td><td class="num">${num(stats.acRms, 3)} V</td><td class="num">${num(reading, 3)} V</td>` +
      `<td class="num">${num(error, 1)}%</td>`;
  }
}

// Voltage and power ratios for the decibel values worth remembering.
function fillDbTable() {
  for (const dB of [0, 3, 6, 10, 20, 40]) {
    const row = $('dbTable').insertRow();
    const short = (r) => String(Number(r.toPrecision(3)));
    row.innerHTML = `<td class="num">${dB}</td><td class="num">${short(Math.pow(10, dB / 20))}</td><td class="num">${short(Math.pow(10, dB / 10))}</td>`;
  }
}

/* ───────── interactive: rotating vector and waveform ───────── */

const rot = { Vm: 3, f: 1000, phase: 30, offset: 0, t: 0 };
const ROT_SPAN = 2e-3; // seconds shown in the waveform
const ROT_LIMIT = 8;   // volts at the edge of the waveform plot

// Voltage of the rotating-vector signal at time t.
function rotValue(t) {
  return rot.offset + rot.Vm * Math.cos(TAU * rot.f * t + rot.phase * Math.PI / 180);
}

// Draw the vector at the present instant, with its horizontal projection.
function drawVector() {
  const svg = $('rotVector');
  svg.textContent = '';
  const cx = 150, cy = 150, k = 24; // pixels per volt
  const angle = TAU * rot.f * rot.t + rot.phase * Math.PI / 180;
  const x = cx + k * rot.Vm * Math.cos(angle), y = cy - k * rot.Vm * Math.sin(angle);
  const text = { 'font-size': 13, fill: '#6a6975', 'font-family': '"Source Sans 3", sans-serif' };
  svgEl('line', { x1: 10, y1: cy, x2: 290, y2: cy, stroke: '#cfc9bc' }, svg);
  svgEl('line', { x1: cx, y1: 10, x2: cx, y2: 290, stroke: '#cfc9bc' }, svg);
  svgEl('circle', { cx, cy, r: k * rot.Vm, fill: 'none', stroke: '#cfc9bc', 'stroke-dasharray': '4 4' }, svg);
  svgEl('line', { x1: x, y1: y, x2: x, y2: cy, stroke: GREY, 'stroke-dasharray': '4 3' }, svg);
  svgEl('line', { x1: cx, y1: cy, x2: x, y2: cy, stroke: ORANGE, 'stroke-width': 5 }, svg);
  svgEl('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: BLUE, 'stroke-width': 3, 'stroke-linecap': 'round' }, svg);
  svgEl('circle', { cx: x, cy: y, r: 5, fill: BLUE }, svg);
  svgEl('text', { ...text, x: 10, y: 20, fill: BLUE }, svg, 'vector: length Vm');
  svgEl('text', { ...text, x: 10, y: 288, fill: ORANGE }, svg, 'projection: v − offset');
}

// Draw the waveform with the present instant marked.
function drawRotWave() {
  const svg = $('rotWave');
  fit(svg, 300, 520);
  plot(svg, {
    x: { min: 0, max: ROT_SPAN, label: 'time (s)' }, y: { min: -ROT_LIMIT, max: ROT_LIMIT, label: 'v (V)' },
    series: [{ points: sample(rotValue, 0, ROT_SPAN, 500) }],
    hlines: rot.offset ? [{ y: rot.offset, color: GREY }] : [],
    vlines: [{ x: rot.t, color: ORANGE }],
    marks: [{ x: rot.t, y: rotValue(rot.t), color: ORANGE }],
  });
}

// Redraw both halves of the rotating-vector figure and its numbers.
function updateRot() {
  drawVector();
  drawRotWave();
  const angle = 360 * rot.f * rot.t + rot.phase;
  readout('rotOut', [
    ['period T', formatEng(1 / rot.f, 's', 4)],
    ['ω = 2πf', `${(TAU * rot.f).toFixed(0)} rad/s`],
    ['φ in radians', `${num(rot.phase * Math.PI / 180, 3)} rad`],
    ['time t', formatEng(rot.t, 's', 3)],
    ['angle ωt + φ', `${num(((angle % 360) + 360) % 360, 1)}°`],
    ['v(t)', `${num(rotValue(rot.t), 3)} V`],
  ]);
}

// Create the sliders and the play button of the rotating-vector figure.
function setUpRotation() {
  const box = $('rotControls');
  let ready = false;
  const redraw = () => { if (ready) updateRot(); };
  const add = (options, key) => slider(box, options, (value) => { rot[key] = value; redraw(); });
  add({ label: 'amplitude V<sub>m</sub>', min: 0.5, max: 5, step: 0.1, value: rot.Vm, format: (v) => `${v.toFixed(1)} V` }, 'Vm');
  add({ label: 'frequency f', min: 250, max: 4000, step: 50, value: rot.f, format: (v) => `${v.toFixed(0)} Hz` }, 'f');
  add({ label: 'phase φ', min: -180, max: 180, step: 5, value: rot.phase, format: (v) => `${num(v, 0)}°` }, 'phase');
  add({ label: 'offset', min: -3, max: 3, step: 0.1, value: rot.offset, format: (v) => `${num(v, 1)} V` }, 'offset');
  const time = add({ label: 'time t', min: 0, max: ROT_SPAN, step: 1e-5, value: 0, format: (v) => formatEng(v, 's', 3) }, 't');
  ready = true;
  responsive(updateRot);

  // Playing advances the shown time: 2 ms of signal takes 8 s on screen.
  // The time is accumulated here because the slider rounds to its 10 µs step.
  let frame = 0, last = null, playTime = 0;
  const button = $('rotPlay');
  const step = (now) => {
    if (last !== null) {
      playTime = (playTime + (now - last) * ROT_SPAN / 8000) % ROT_SPAN;
      time.set(playTime);
    }
    last = now;
    frame = requestAnimationFrame(step);
  };
  button.addEventListener('click', () => {
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      button.textContent = 'Play';
    } else {
      last = null;
      playTime = time.value;
      frame = requestAnimationFrame(step);
      button.textContent = 'Pause';
    }
  });
}

/* ───────── interactive: lead and lag ───────── */

const pair = { phase: -60, f: 1000 };

// Draw the two sinusoids, the crests used for delta t, and the numbers.
function updatePair() {
  const svg = $('pairPlot');
  fit(svg, 300);
  const T = 1 / pair.f, phase = pair.phase * Math.PI / 180;
  const v1 = (t) => 3 * Math.cos(TAU * pair.f * t);
  const v2 = (t) => 2 * Math.cos(TAU * pair.f * t + phase);
  const t1 = T, dt = -pair.phase / 360 * T, t2 = t1 + dt;
  plot(svg, {
    x: { min: 0, max: 2.5 * T, label: 'time (s)' }, y: { min: -4, max: 6, label: 'voltage (V)' },
    series: [
      { points: sample(v1, 0, 2.5 * T), color: BLUE, label: 'v1' },
      { points: sample(v2, 0, 2.5 * T), color: ORANGE, label: 'v2' },
    ],
    vlines: [{ x: t1, color: BLUE }, { x: t2, color: ORANGE }],
    marks: [{ x: t1, y: 3, color: BLUE }, { x: t2, y: 2, color: ORANGE }],
  });
  let relation = 'v2 and v1 are in phase';
  if (Math.abs(pair.phase) === 180) relation = 'opposite in phase (lead and lag coincide)';
  else if (pair.phase > 0) relation = `v2 leads v1 by ${pair.phase.toFixed(0)}°`;
  else if (pair.phase < 0) relation = `v2 lags v1 by ${(-pair.phase).toFixed(0)}°`;
  readout('pairOut', [
    ['v1', `3 cos(ωt) V`],
    ['v2', `2 cos(ωt ${pair.phase < 0 ? '−' : '+'} ${Math.abs(pair.phase).toFixed(0)}°) V`],
    ['T', formatEng(T, 's', 4)],
    ['Δt = t₂ − t₁', formatEng(dt === 0 ? 0 : dt, 's', 4).replace('-', '−')],
    ['−360° × Δt / T', `${num(-360 * dt / T, 1)}°`],
    ['relation', relation],
  ]);
}

// Create the sliders of the lead and lag figure.
function setUpPair() {
  const box = $('pairControls');
  let ready = false;
  const add = (options, key) => slider(box, options, (value) => { pair[key] = value; if (ready) updatePair(); });
  add({ label: 'phase φ₂', min: -180, max: 180, step: 5, value: pair.phase, format: (v) => `${num(v, 0)}°` }, 'phase');
  add({ label: 'frequency f', min: 100, max: 10000, step: 0.01, log: true, value: pair.f, format: (v) => formatEng(v, 'Hz') }, 'f');
  ready = true;
  responsive(updatePair);
}

/* ───────── interactive: RMS value ───────── */

const rms = { shape: 'sine', A: 3, offset: 0 };

// Shade the area between a curve and zero on a plot that has already been drawn.
function shade(svg, axes, points, color) {
  const path = points.map(([x, y]) => `${axes.toX(x).toFixed(1)},${axes.toY(y).toFixed(1)}`);
  const first = axes.toX(points[0][0]), last = axes.toX(points[points.length - 1][0]);
  path.push(`${last.toFixed(1)},${axes.toY(0).toFixed(1)}`, `${first.toFixed(1)},${axes.toY(0).toFixed(1)}`);
  svgEl('polygon', { points: path.join(' '), fill: color, 'fill-opacity': 0.25 }, svg);
}

// Draw the waveform and its square for the chosen shape, and the numbers.
function updateRms() {
  const fn = (x) => rms.offset + rms.A * SHAPES[rms.shape](x);
  const stats = statistics(fn);
  const wave = $('rmsWave');
  fit(wave, 200);
  plot(wave, {
    x: { min: 0, max: 2, label: 'time (periods)', eng: false }, y: { min: -8, max: 8, label: 'v (V)' },
    series: [{ points: sample(fn, 0, 2, 800) }],
    hlines: [{ y: stats.mean, color: GREEN }],
  });
  const square = $('rmsSquare');
  fit(square, 220);
  const squared = sample((x) => fn(x) * fn(x), 0, 2, 800);
  const top = Math.max(4, 1.25 * stats.peak * stats.peak);
  const axes = plot(square, {
    x: { min: 0, max: 2, label: 'time (periods)', eng: false }, y: { min: 0, max: top, label: 'v² (V²)' },
    series: [{ points: squared, color: LILAC }],
    hlines: [{ y: stats.meanSquare, color: ORANGE }],
  });
  shade(square, axes, squared, LILAC);
  readout('rmsOut', [
    ['average', `${num(stats.mean, 3)} V`],
    ['mean of v²', `${num(stats.meanSquare, 3)} V²`],
    ['RMS = √(mean of v²)', `${num(stats.rms, 3)} V`],
    ['RMS of the AC part', `${num(stats.acRms, 3)} V`],
    ['√(average² + AC RMS²)', `${num(Math.hypot(stats.mean, stats.acRms), 3)} V`],
    ['peak |v|', `${num(stats.peak)} V`],
    ['crest factor', num(stats.peak / stats.rms, 3)],
  ]);
}

// Create the shape buttons and sliders of the RMS figure.
function setUpRms() {
  const box = $('rmsControls');
  let ready = false;
  const add = (options, key) => slider(box, options, (value) => { rms[key] = value; if (ready) updateRms(); });
  add({ label: 'amplitude', min: 0.5, max: 4, step: 0.1, value: rms.A, format: (v) => `${v.toFixed(1)} V` }, 'A');
  add({ label: 'offset', min: -3, max: 3, step: 0.1, value: rms.offset, format: (v) => `${num(v, 1)} V` }, 'offset');
  const buttons = $('rmsShapes').querySelectorAll('button');
  // Mark the button of the chosen shape.
  const mark = () => buttons.forEach((b) => {
    b.classList.toggle('on', b.dataset.shape === rms.shape);
    b.setAttribute('aria-pressed', String(b.dataset.shape === rms.shape));
  });
  buttons.forEach((b) => b.addEventListener('click', () => { rms.shape = b.dataset.shape; mark(); updateRms(); }));
  mark();
  ready = true;
  responsive(updateRms);
}

/* ───────── interactive: harmonic builder ───────── */

const harm = { terms: 3 };
const HARM_MAX = 25;

// Bar chart of the harmonic amplitudes of a 1 V square wave, those in the sum drawn solid.
function drawSpectrum() {
  const svg = $('harmSpectrum');
  const W = fit(svg, 170);
  svg.textContent = '';
  const left = 40, right = 8, base = 130, height = 100;
  const highest = 2 * HARM_MAX - 1;
  const xOf = (n) => left + (W - left - right) * n / (highest + 1);
  const text = { 'font-size': 12, fill: '#6a6975', 'font-family': '"Source Sans 3", sans-serif' };
  const full = 4 / Math.PI; // amplitude of the fundamental
  for (const level of [0, 0.5, 1]) {
    const y = base - height * level / full;
    svgEl('line', { x1: left, y1: y, x2: W - right, y2: y, stroke: '#ece7dc' }, svg);
    svgEl('text', { ...text, x: left - 6, y: y + 4, 'text-anchor': 'end' }, svg, `${level} V`);
  }
  for (let k = 0; k < HARM_MAX; k++) {
    const n = 2 * k + 1;
    const h = height / n;
    svgEl('rect', { x: xOf(n) - 2.5, y: base - h, width: 5, height: h, fill: k < harm.terms ? BLUE : '#d5d2ca' }, svg);
  }
  for (const n of [1, 9, 19, 29, 39, 49]) svgEl('text', { ...text, x: xOf(n), y: base + 16, 'text-anchor': 'middle' }, svg, String(n));
  svgEl('text', { ...text, fill: '#26252e', x: (left + W - right) / 2, y: 164, 'text-anchor': 'middle' }, svg, 'harmonic number n');
}

// Draw the partial sum against the square wave, the spectrum and the numbers.
function updateHarm() {
  const svg = $('harmWave');
  fit(svg, 300);
  const sum = (x) => partialSum(x, harm.terms);
  const series = [{ points: sample(squareWave, 0, 2, 1600), color: GREY, width: 1.6 }];
  if ($('harmEach').checked) {
    for (let k = 0; k < harm.terms; k++) {
      const n = 2 * k + 1;
      const term = (x) => (k % 2 ? -1 : 1) * 4 / (Math.PI * n) * Math.cos(TAU * n * x);
      series.push({ points: sample(term, 0, 2, 1600), color: ORANGE, width: 1 });
    }
  }
  series.push({ points: sample(sum, 0, 2, 1600), color: BLUE });
  plot(svg, { x: { min: 0, max: 2, label: 'time (periods)', eng: false }, y: { min: -1.6, max: 1.6, label: 'v (V)' }, series });
  drawSpectrum();

  let peak = 0, meanSquare = 0;
  for (let k = 0; k < harm.terms; k++) {
    const amplitude = 4 / (Math.PI * (2 * k + 1));
    meanSquare += amplitude * amplitude / 2;
  }
  for (let i = 0; i <= 20000; i++) peak = Math.max(peak, sum(i / 40000));
  readout('harmOut', [
    ['highest harmonic', `n = ${2 * harm.terms - 1}`],
    ['largest value of the sum', `${num(peak, 3)} V`],
    ['RMS value of the sum', `${num(Math.sqrt(meanSquare), 3)} V (square wave: 1.000 V)`],
    ['share of the power', `${num(100 * meanSquare, 1)}%`],
  ]);
}

// Create the slider and checkbox of the harmonic builder.
function setUpHarmonics() {
  let ready = false;
  slider($('harmControls'), { label: 'number of terms', min: 1, max: HARM_MAX, step: 1, value: harm.terms, format: (v) => v.toFixed(0) },
    (value) => { harm.terms = Math.round(value); if (ready) updateHarm(); });
  $('harmEach').addEventListener('change', updateHarm);
  ready = true;
  responsive(updateHarm);
}

/* ───────── interactive: decibel slide rule ───────── */

const DB_MIN = -60, DB_MAX = 60;
const db = { value: 6 };

// An integer written with superscript characters, for a power of ten.
function superscript(n) {
  return String(n).split('').map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])).join('');
}

// Draw the three aligned scales and the cursor at the present value.
function drawRule() {
  const svg = $('dbRule');
  const W = fit(svg, 150);
  svg.textContent = '';
  const left = 30, right = 30;
  const xOf = (dB) => left + (W - left - right) * (dB - DB_MIN) / (DB_MAX - DB_MIN);
  const text = { 'font-size': 12, fill: '#26252e', 'font-family': '"Source Sans 3", sans-serif', 'text-anchor': 'middle' };
  svgEl('rect', { x: 0, y: 0, width: W, height: 150, rx: 8, fill: '#fbf7ee' }, svg);
  svgEl('text', { ...text, x: 8, y: 16, 'text-anchor': 'start', fill: BLUE }, svg, 'voltage ratio');
  svgEl('text', { ...text, x: 8, y: 144, 'text-anchor': 'start', fill: GREEN }, svg, 'power ratio');
  svgEl('line', { x1: xOf(DB_MIN), y1: 76, x2: xOf(DB_MAX), y2: 76, stroke: '#26252e', 'stroke-width': 1.5 }, svg);
  for (let dB = DB_MIN; dB <= DB_MAX; dB += 5) {
    const long = dB % 20 === 0;
    svgEl('line', { x1: xOf(dB), y1: long ? 64 : 71, x2: xOf(dB), y2: long ? 88 : 81, stroke: '#6a6975' }, svg);
  }
  // On a narrow screen the ratios are labelled every 40 dB, otherwise every 20 dB.
  const every = W < 420 ? 40 : 20;
  // very large and small ratios on the scales are written as powers of ten
  const short = (r) => (r >= 1e4 || r < 1e-3 ? `10${superscript(Math.round(Math.log10(r)))}` : String(Number(r.toPrecision(3))));
  for (let dB = DB_MIN; dB <= DB_MAX; dB += 20) {
    svgEl('text', { ...text, x: xOf(dB), y: 102, fill: '#6a6975' }, svg, `${num(dB, 0)}`);
    if (dB % every !== 0) continue;
    svgEl('text', { ...text, x: xOf(dB), y: 50, fill: BLUE }, svg, short(Math.pow(10, dB / 20)));
    svgEl('text', { ...text, x: xOf(dB), y: 120, fill: GREEN }, svg, short(Math.pow(10, dB / 10)));
  }
  svgEl('text', { ...text, x: W - 8, y: 144, 'text-anchor': 'end', fill: '#6a6975' }, svg, 'middle scale: dB');
  const x = xOf(Math.min(DB_MAX, Math.max(DB_MIN, db.value)));
  svgEl('line', { x1: x, y1: 24, x2: x, y2: 128, stroke: ORANGE, 'stroke-width': 2.5 }, svg);
}

// A ratio as readable text, in powers of ten when very large or small.
function ratioText(r) {
  return r >= 1e5 || r < 1e-3 ? r.toExponential(3) : String(Number(r.toPrecision(4)));
}

// Show the present value on the rule, in the readout and in every box except the one being typed in.
function updateDb(source) {
  const volt = Math.pow(10, db.value / 20), power = Math.pow(10, db.value / 10);
  if (source !== 'dbVolt') $('dbVolt').value = ratioText(volt);
  if (source !== 'dbPower') $('dbPower').value = ratioText(power);
  if (source !== 'dbValue') $('dbValue').value = String(Number(db.value.toFixed(2)));
  drawRule();
  const offScale = db.value < DB_MIN || db.value > DB_MAX;
  readout('dbOut', [
    ['decibels', `${num(db.value)} dB${offScale ? ' (off the end of the rule)' : ''}`],
    ['voltage ratio 10^(dB/20)', ratioText(volt)],
    ['power ratio 10^(dB/10)', ratioText(power)],
  ]);
}

// Create the slider and connect the three boxes of the slide rule.
function setUpDecibels() {
  let ready = false;
  const control = slider($('dbControls'), { label: 'decibels', min: DB_MIN, max: DB_MAX, step: 0.5, value: db.value, format: (v) => `${num(v, 1)} dB` },
    (value) => { db.value = value; if (ready) updateDb('slider'); });
  // For each box, the conversion from what is typed to decibels.
  const toDb = {
    dbVolt: (r) => (r > 0 ? 20 * Math.log10(r) : NaN),
    dbPower: (r) => (r > 0 ? 10 * Math.log10(r) : NaN),
    dbValue: (d) => d,
  };
  for (const id of Object.keys(toDb)) {
    $(id).addEventListener('input', () => {
      const typed = $(id).value.trim().replace('−', '-');
      const value = typed === '' ? NaN : toDb[id](Number(typed));
      if (!isFinite(value) || Math.abs(value) > 300) {
        readout('dbOut', [['input', 'enter a number; a ratio must be greater than zero']]);
        return;
      }
      db.value = value;
      const clamped = Math.min(DB_MAX, Math.max(DB_MIN, value));
      control.input.value = clamped;
      control.input.nextElementSibling.textContent = `${num(value, 1)} dB`;
      updateDb(id);
    });
  }
  ready = true;
  responsive(() => updateDb('resize'));
}

/* ───────── start ───────── */

drawRC();
drawLoad();
drawChain();
responsive(drawExpression);
responsive(drawTraces);
responsive(drawShapes);
responsive(drawPulseExample);
responsive(drawHarmonicExample);
fillMeterTable();
fillDbTable();
setUpRotation();
setUpPair();
setUpRms();
setUpHarmonics();
setUpDecibels();
initChapter('sinusoids-and-signals');

// Redraw the plots when the page width changes.
let resizeTimer = 0;
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => redraws.forEach((draw) => draw()), 150);
});
