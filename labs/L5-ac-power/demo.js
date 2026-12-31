// B EE 200, Lab 5 companion page: parallel RLC, impedance bench, AC power, power-factor correction.

import { $, svgEl, formatEng, parseEng, percentError, selfCheck, slider } from '../../lib/ui.js';
import { cx, add, mul, div, abs, angle, parallel, zR, zC, zL } from '../../lib/complex.js';
import { plot, sample } from '../../lib/plot.js';
import { drawScope, steps125, SCOPE_COLORS } from '../../lib/scope.js';
import { schematic } from '../../lib/schematic.js';

const COLOR = { R: '#217a4e', L: '#b8521c', C: '#2a62a8', sum: '#b33366', v: '#2a62a8', i: '#b8521c', p: '#217a4e' };

// Give a plot a viewBox as wide as the space it has, so that its text keeps its size on a phone.
function fit(svg, height) {
  const width = Math.max(300, Math.min(620, Math.round(svg.parentElement.clientWidth - 12)));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
}

// Definition-list rows from [label, value] pairs.
function readout(node, rows) {
  node.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}

// An angle in degrees as text, without a negative zero.
function degrees(value, digits = 1) {
  const text = value.toFixed(digits);
  return (Number(text) === 0 ? (0).toFixed(digits) : text) + '°';
}

/* ───────── figures ───────── */

// Parallel RLC between two rails, drawn from x = left, for the tutorial and the bench.
function drawBranches(s, xs, labels) {
  s.resistor(xs[0], 55, xs[0], 165, { label: labels[0][0], value: labels[0][1] });
  s.inductor(xs[1], 55, xs[1], 165, { label: labels[1][0], value: labels[1][1] });
  s.capacitor(xs[2], 55, xs[2], 165, { label: labels[2][0], value: labels[2][1] });
}

// Source and three parallel branches.
function drawRlcFigure() {
  const s = schematic($('figRlc'));
  s.acsource(60, 165, 60, 55, { label: 'v(t)', side: -1 });
  s.wire([[60, 55], [320, 55]]);
  s.wire([[60, 165], [320, 165]]);
  drawBranches(s, [140, 230, 320], [['R'], ['L'], ['C']]);
  s.dot(140, 55); s.dot(140, 165); s.dot(230, 55); s.dot(230, 165);
  s.text(92, 45, 'i(t) →', 'middle');
}

// The simulated bench circuit, with the two probe points.
function drawBenchFigure() {
  const s = schematic($('figBench'));
  s.acsource(40, 165, 40, 55, {});
  s.text(40, 195, 'generator', 'middle');
  s.wire([[40, 55], [70, 55]]);
  s.resistor(70, 55, 180, 55, { label: 'Rref  100 Ω' });
  s.wire([[180, 55], [380, 55]]);
  s.wire([[40, 165], [380, 165]]);
  drawBranches(s, [210, 290, 380], [['R', '50 Ω'], ['L', '10 mH'], ['C', '2.2 µF']]);
  s.dot(70, 55); s.terminal(70, 55); s.terminal(180, 55);
  s.text(70, 42, 'CH1', 'middle');
  s.text(180, 42, 'CH2', 'middle');
  s.dot(210, 55); s.dot(210, 165); s.dot(290, 55); s.dot(290, 165);
  s.ground(120, 165);
}

// Source, correction capacitor, and a series R-L load.
function drawPfcFigure() {
  const s = schematic($('figPfc'));
  s.acsource(80, 165, 80, 35, { label: 'source', side: -1 });
  s.wire([[80, 35], [320, 35]]);
  s.wire([[80, 165], [320, 165]]);
  s.capacitor(190, 35, 190, 165, { label: 'C' });
  s.resistor(320, 35, 320, 100, { label: 'R' });
  s.inductor(320, 100, 320, 165, { label: 'L' });
  s.dot(190, 35); s.dot(190, 165);
  s.text(135, 26, 'I source →', 'middle');
  s.text(258, 26, 'I load →', 'middle');
  s.text(350, 104, 'load');
}

/* ───────── 2 · parallel RLC explorer ───────── */

const ex = { R: 220, L: 4.7e-3, C: 1e-6, f: 1000 };
let exSlider = null;

// Resonant frequency of the ideal parallel circuit, where the two susceptances cancel.
function resonance() { return 1 / (2 * Math.PI * Math.sqrt(ex.L * ex.C)); }

// Impedance of the explorer circuit at f.
function exZ(f) { return parallel(zR(ex.R), zL(ex.L, f), zC(ex.C, f)); }

// The frequency axis spans a factor of 30 on each side of resonance.
function exRange() {
  const fr = resonance();
  return [fr / 30, fr * 30];
}

// Rebuild the marker slider when the parts change, keeping the marker inside the new range.
function buildMarker() {
  const [min, max] = exRange();
  ex.f = Math.min(max, Math.max(min, ex.f));
  $('exSlider').textContent = '';
  exSlider = slider($('exSlider'),
    { label: 'Marker f', min, max, value: ex.f, log: true, step: 0.001, format: (v) => formatEng(v, 'Hz') },
    (f) => { ex.f = f; drawExplorer(); });
}

// One arrow of the phasor diagram.
function arrow(svg, x1, y1, x2, y2, color, width = 3) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 1) return;
  svgEl('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': width, 'stroke-linecap': 'round' }, svg);
  const a = Math.atan2(y2 - y1, x2 - x1), h = Math.min(10, length);
  const point = (turn) => `${x2 - h * Math.cos(a + turn)},${y2 - h * Math.sin(a + turn)}`;
  svgEl('polygon', { points: `${x2},${y2} ${point(0.4)} ${point(-0.4)}`, fill: color }, svg);
}

// Branch currents for a 1 V source and their sum, all from one origin, on equal axis scales.
function drawPhasors(currents) {
  const svg = $('exPhasor');
  svg.textContent = '';
  const { iR, iL, iC, total } = currents;
  const across = Math.max(abs(iR), 1e-12);
  const up = Math.max(abs(iC), abs(iL), 1e-12);
  const scale = Math.min(240 / across, 125 / up);
  const x0 = 40, y0 = 150;
  const X = (z) => x0 + z.re * scale, Y = (z) => y0 - z.im * scale;
  const text = { 'font-size': 12, fill: '#6a6975' };
  svgEl('line', { x1: 8, y1: y0, x2: 312, y2: y0, stroke: '#cfc9bc' }, svg);
  svgEl('line', { x1: x0, y1: 10, x2: x0, y2: 290, stroke: '#cfc9bc' }, svg);
  svgEl('text', { ...text, x: 312, y: y0 + 16, 'text-anchor': 'end' }, svg, 'Re');
  svgEl('text', { ...text, x: x0 - 6, y: 18, 'text-anchor': 'end' }, svg, 'Im');
  // dashed construction line: the sum is I_R plus the net reactive current
  svgEl('line', { x1: X(iR), y1: y0, x2: X(total), y2: Y(total), stroke: '#6a6975', 'stroke-dasharray': '4 3' }, svg);
  arrow(svg, x0, y0, X(iC), Y(iC), COLOR.C);
  arrow(svg, x0, y0, X(iL), Y(iL), COLOR.L);
  arrow(svg, x0, y0, X(iR), Y(iR), COLOR.R, 5);
  arrow(svg, x0, y0, X(total), Y(total), COLOR.sum, 2.5);
}

// Redraw both frequency plots, the phasor diagram and the readouts.
function drawExplorer() {
  const [min, max] = exRange();
  const fr = resonance();
  const z = exZ(ex.f);
  const x = { min, max, log: true, label: 'frequency (Hz)' };
  const lines = [{ x: fr, color: '#6a6975', label: 'fr' }, { x: ex.f, color: COLOR.sum }];
  fit($('exMag'), 240);
  plot($('exMag'), {
    x, y: { min: 0, max: ex.R * 1.15, label: '|Z| (Ω)' }, vlines: lines,
    series: [{ points: sample((f) => abs(exZ(f)), min, max, 600, true) }],
    marks: [{ x: ex.f, y: abs(z) }],
  });
  fit($('exPh'), 220);
  plot($('exPh'), {
    x, y: { min: -100, max: 100, label: 'θ (degrees)' }, vlines: lines,
    series: [{ points: sample((f) => angle(exZ(f)), min, max, 600, true), color: COLOR.i }],
    marks: [{ x: ex.f, y: angle(z) }],
  });

  const v = cx(1);
  const iR = div(v, zR(ex.R)), iL = div(v, zL(ex.L, ex.f)), iC = div(v, zC(ex.C, ex.f));
  const total = add(add(iR, iL), iC);
  drawPhasors({ iR, iL, iC, total });
  const th = angle(z);
  const kind = Math.abs(th) < 0.5 ? 'resistive (at resonance)' : th > 0 ? 'inductive' : 'capacitive';
  const key = (color, name) => `<span class="key" style="color:${color}">${name}</span>`;
  const amps = (i) => `${formatEng(abs(i), 'A')} at ${degrees(angle(i))}`;
  readout($('exOut'), [
    [key(COLOR.R, 'I<sub>R</sub>'), amps(iR)],
    [key(COLOR.L, 'I<sub>L</sub>'), amps(iL)],
    [key(COLOR.C, 'I<sub>C</sub>'), amps(iC)],
    [key(COLOR.sum, 'I (sum)'), amps(total)],
    ['|Z|', formatEng(abs(z), 'Ω', 4)],
    ['θ', degrees(th)],
    ['At this f', kind],
    ['f<sub>r</sub>', formatEng(fr, 'Hz', 4)],
  ]);
}

// Read the three part fields. Values outside a physical bench range are refused.
function readParts() {
  const limits = { R: [1, 1e6], L: [1e-6, 10], C: [1e-12, 0.1] };
  const next = {};
  for (const name of ['R', 'L', 'C']) {
    const value = parseEng($('ex' + name).value);
    const [lo, hi] = limits[name];
    const unit = { R: 'Ω', L: 'H', C: 'F' }[name];
    if (!(value >= lo && value <= hi)) {
      $('exMsg').textContent = `${name} must be between ${formatEng(lo, unit)} and ${formatEng(hi, unit)}. The plots show the last valid values.`;
      return;
    }
    next[name] = value;
  }
  $('exMsg').textContent = '';
  Object.assign(ex, next);
  buildMarker();
}

/* ───────── 4 · impedance bench ───────── */

const NOMINAL = { R: 50, Rref: 100, L: 10e-3, C: 2.2e-6 };
const SOURCE = { emf: 0.5, rs: 50 };   // 1 V peak-to-peak, High Z setting; 50 ohm output resistance
let parts = null;
const bench = { f: 800, tdiv: 200e-6, vdiv: [0.1, 0.1, 0.1], t1: -1, t2: 1, level: 2, channel: 1 };
const T_STEPS = steps125(5e-6, 5e-3);
const V_STEPS = steps125(2e-3, 0.5);
const curs = {};

// Draw part values inside their tolerances.
function newParts() {
  const off = (pct) => 1 + (Math.random() * 2 - 1) * pct / 100;
  parts = {
    R: NOMINAL.R * off(1), Rref: NOMINAL.Rref * off(1),
    L: NOMINAL.L * off(10), C: NOMINAL.C * off(10),
    rL: 3 + 5 * Math.random(),
  };
}

// True impedance of the parallel circuit, and the three phasors the scope shows.
function solveBench() {
  const f = bench.f;
  const Z = parallel(zR(parts.R), add(zL(parts.L, f), zR(parts.rL)), zC(parts.C, f));
  const current = div(cx(SOURCE.emf), add(Z, zR(SOURCE.rs + parts.Rref)));
  const v2 = mul(current, Z);
  const vRef = mul(current, zR(parts.Rref));
  return { Z, v1: add(v2, vRef), v2, vRef };
}

// Waveform of a phasor, with time zero at a rising zero crossing of CH1.
function wave(phasor, reference) {
  const shift = (angle(phasor) - angle(reference)) * Math.PI / 180;
  return (t) => abs(phasor) * Math.sin(2 * Math.PI * bench.f * t + shift);
}

// Fill a select with scope settings.
function fillSelect(id, steps, unit) {
  $(id).innerHTML = steps.map((s) => `<option value="${s}">${formatEng(s, unit)}</option>`).join('');
}

// Show about two periods, and make each trace fill most of the screen.
function autoset() {
  const s = solveBench();
  bench.tdiv = T_STEPS.find((t) => t * 10 >= 2 / bench.f) || T_STEPS[T_STEPS.length - 1];
  bench.vdiv = [s.v1, s.v2, s.vRef].map((p) => V_STEPS.find((v) => abs(p) / v <= 3.5) || V_STEPS[V_STEPS.length - 1]);
  $('bT').value = bench.tdiv;
  bench.vdiv.forEach((v, k) => { $('bV' + k).value = v; });
  drawBenchScope();
}

// Screen, cursors and cursor readouts.
function drawBenchScope() {
  if (!curs.ready) return;
  const s = solveBench();
  const names = ['CH1', 'CH2', 'MATH'];
  const channels = [s.v1, s.v2, s.vRef].map((p, k) => ({ fn: wave(p, s.v1), vdiv: bench.vdiv[k], label: names[k] }));
  const t1 = bench.t1 * bench.tdiv, t2 = bench.t2 * bench.tdiv;
  const { yOf } = drawScope($('bScope'), { tdiv: bench.tdiv, t0: -5 * bench.tdiv, channels, cursorsT: [t1, t2] });
  const ch = channels[bench.channel];
  const volts = bench.level * ch.vdiv;
  const y = yOf(volts, ch);
  svgEl('line', { x1: 8, y1: y, x2: 512, y2: y, stroke: SCOPE_COLORS[bench.channel], 'stroke-width': 1, 'stroke-dasharray': '6 4' }, $('bScope'));
  readout($('bCur'), [
    ['t<sub>1</sub>', formatEng(t1, 's')],
    ['t<sub>2</sub>', formatEng(t2, 's')],
    ['t<sub>2</sub> − t<sub>1</sub>', formatEng(t2 - t1, 's')],
    [`V cursor (${names[bench.channel]})`, formatEng(volts, 'V')],
  ]);
}

// Remove the last check, which no longer describes the screen.
function clearResult() { $('bResult').textContent = ''; }

// Compare the student's |Z| and angle with the simulated circuit.
function checkBench() {
  const s = solveBench();
  const size = abs(s.Z), th = angle(s.Z);
  const guessZ = parseFloat($('bZ').value), guessTh = parseFloat($('bTh').value);
  if (isNaN(guessZ) || isNaN(guessTh)) {
    $('bResult').innerHTML = '<p class="dim">Enter both |Z| and θ, then check.</p>';
    return;
  }
  const errZ = percentError(guessZ, size), errTh = guessTh - th;
  const mark = (good, text) => `<span class="${good ? 'ok' : 'no'}">${good ? '✓' : '✗'} ${text}</span>`;
  let html = `<p>At ${formatEng(bench.f, 'Hz')}: ` +
    mark(Math.abs(errZ) <= 5, `|Z| is off by ${errZ.toFixed(1)}%`) + ' (accepted within 5%), ' +
    mark(Math.abs(errTh) <= 5, `θ is off by ${errTh.toFixed(1)}°`) + ' (accepted within 5°).</p>';
  if (Math.abs(errZ) <= 5 && Math.abs(errTh) <= 5) {
    html += `<p>Simulated circuit: |Z| = ${formatEng(size, 'Ω')}, θ = ${degrees(th)}. Write Z = R + jX and compare with your calculation for ideal parts at nominal values.</p>`;
  } else if (Math.abs(th) > 8 && Math.abs(guessTh + th) <= 5) {
    html += '<p>The size of θ is right and its sign is not: check which of V<sub>2</sub> and MATH crosses zero first.</p>';
  }
  $('bResult').innerHTML = html;
}

// Controls of the bench.
function buildBench() {
  drawBenchFigure();
  fillSelect('bT', T_STEPS, 's');
  [0, 1, 2].forEach((k) => {
    fillSelect('bV' + k, V_STEPS, 'V');
    $('bV' + k).addEventListener('change', (e) => { bench.vdiv[k] = Number(e.target.value); drawBenchScope(); });
  });
  $('bT').addEventListener('change', (e) => { bench.tdiv = Number(e.target.value); drawBenchScope(); });
  const divs = (v) => v.toFixed(2) + ' div';
  const cursorSlider = (box, label, key, limit) => slider($(box),
    { label, min: -limit, max: limit, value: bench[key], step: 0.02, format: divs },
    (v) => { bench[key] = v; drawBenchScope(); });
  cursorSlider('bCurT', 't<sub>1</sub>', 't1', 5);
  cursorSlider('bCurT', 't<sub>2</sub>', 't2', 5);
  cursorSlider('bCurV', 'level', 'level', 4);
  $('bCurCh').addEventListener('change', (e) => { bench.channel = Number(e.target.value); drawBenchScope(); });
  $('bF').addEventListener('input', () => {
    const f = Number($('bF').value);
    clearResult();
    if (!(f >= 100 && f <= 10000)) {
      $('bMsg').textContent = 'Choose a frequency from 100 Hz to 10 kHz.';
      return;
    }
    $('bMsg').textContent = '';
    bench.f = f;
    autoset();
  });
  $('bAuto').addEventListener('click', autoset);
  $('bNew').addEventListener('click', () => { newParts(); clearResult(); autoset(); });
  $('bCheck').addEventListener('click', checkBench);
  newParts();
  curs.ready = true;
  autoset();
}

/* ───────── 6 · power explorer ───────── */

const pw = { V: 5, f: 500, R: 100, L: 30e-3, mode: 'series' };

// Power triangle from P and Q. `before`, when given, is drawn dashed behind it.
function drawTriangle(svg, now, before) {
  svg.textContent = '';
  const [, , W, H] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const all = before ? [now, before] : [now];
  const maxP = Math.max(...all.map((s) => s.P), 1e-12);
  const top = Math.max(0, ...all.map((s) => s.Q));
  const bottom = Math.max(0, ...all.map((s) => -s.Q));
  const scale = Math.min((W - 70) / maxP, (H - 70) / Math.max(top + bottom, 1e-12));
  const x0 = 16, y0 = 35 + top * scale + (H - 70 - (top + bottom) * scale) / 2;
  const text = { 'font-size': 14, 'font-weight': 700 };
  const corner = (s) => [x0 + s.P * scale, y0 - s.Q * scale];
  if (before) {
    const [x, y] = corner(before);
    svgEl('path', { d: `M${x0},${y0} L${x},${y0} L${x},${y} Z`, fill: 'none', stroke: '#8a8995', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }, svg);
  }
  const [x, y] = corner(now);
  svgEl('line', { x1: x0, y1: y0, x2: x, y2: y0, stroke: COLOR.R, 'stroke-width': 4 }, svg);
  svgEl('line', { x1: x, y1: y0, x2: x, y2: y, stroke: COLOR.L, 'stroke-width': 4 }, svg);
  svgEl('line', { x1: x0, y1: y0, x2: x, y2: y, stroke: COLOR.sum, 'stroke-width': 2.5 }, svg);
  const side = now.Q < 0 ? -1 : 1;   // labels of P and S go on opposite sides of the base
  svgEl('text', { ...text, fill: COLOR.R, x: (x0 + x) / 2, y: y0 + (side > 0 ? 20 : -9), 'text-anchor': 'middle' }, svg, 'P');
  svgEl('text', { ...text, fill: COLOR.L, x: x + 8, y: (y0 + y) / 2 + 5 }, svg, 'Q');
  svgEl('text', { ...text, fill: COLOR.sum, x: (x0 + x) / 2 - 8, y: (y0 + y) / 2 - side * 10 + (side < 0 ? 8 : 0), 'text-anchor': 'middle' }, svg, 'S');
}

// Load impedance of the power explorer.
function loadZ() {
  const l = zL(pw.L, pw.f);
  return pw.mode === 'series' ? add(zR(pw.R), l) : parallel(zR(pw.R), l);
}

// Complex power S = V I* for an rms voltage at angle zero and the current phasor I.
function complexPower(Vrms, I) {
  return { P: Vrms * I.re, Q: -Vrms * I.im, S: Vrms * abs(I) };
}

// Waveforms, triangle and readouts of the power explorer.
function drawPower() {
  const Z = loadZ();
  const I = div(cx(pw.V), Z);
  const th = angle(Z) * Math.PI / 180;
  const s = complexPower(pw.V, I);
  const T = 1 / pw.f;
  const vm = pw.V * Math.SQRT2, im = abs(I) * Math.SQRT2;
  const v = (t) => vm * Math.cos(2 * Math.PI * pw.f * t);
  const i = (t) => im * Math.cos(2 * Math.PI * pw.f * t - th);
  // each curve is drawn against its own unit so that all three are readable on one axis
  const curve = (fn) => sample((ms) => fn(ms / 1000), 0, 2000 * T, 400);
  fit($('pPlot'), 300);
  plot($('pPlot'), {
    x: { min: 0, max: 2000 * T, label: 'time (ms)', eng: false }, y: { min: -1.3, max: 2.7, label: 'fraction of unit' },
    series: [
      { points: curve((t) => v(t) / vm), color: COLOR.v, label: 'v(t)' },
      { points: curve((t) => i(t) / im), color: COLOR.i, label: 'i(t)', dash: '7 4' },
      { points: curve((t) => v(t) * i(t) / s.S), color: COLOR.p, label: 'p(t)', width: 3 },
      { points: [[0, s.P / s.S], [2000 * T, s.P / s.S]], color: COLOR.p, label: 'P', dash: '3 4', width: 1.8 },
    ],
  });
  $('pScale').textContent = `One unit on the vertical axis is ${formatEng(vm, 'V')} for v, ${formatEng(im, 'A')} for i, and ${formatEng(s.S, 'W')} for p.`;
  drawTriangle($('pTri'), s);
  const thetaDeg = angle(Z);
  readout($('pOut'), [
    ['I<sub>rms</sub>', formatEng(abs(I), 'A')],
    ['θ', degrees(thetaDeg)],
    ['P', formatEng(s.P, 'W')],
    ['Q', formatEng(s.Q, 'VAR')],
    ['|S|', formatEng(s.S, 'VA')],
    ['pf', (s.P / s.S).toFixed(3) + (thetaDeg > 0.05 ? ' lagging' : '')],
  ]);
}

// Sliders and topology buttons.
function buildPower() {
  const box = $('pSliders');
  let ready = false;
  const make = (label, key, min, max, unit, log) => slider(box,
    { label, min, max, value: pw[key], log, step: log ? 0.001 : (max - min) / 90, format: (v) => formatEng(v, unit) },
    (v) => { pw[key] = v; if (ready) drawPower(); });
  make('V<sub>rms</sub>', 'V', 1, 10, 'V', false);
  make('f', 'f', 50, 2000, 'Hz', true);
  make('R', 'R', 10, 1000, 'Ω', true);
  make('L', 'L', 1e-3, 100e-3, 'H', true);
  ready = true;
  for (const [id, mode] of [['pSer', 'series'], ['pPar', 'parallel']]) {
    $(id).addEventListener('click', () => {
      pw.mode = mode;
      $('pSer').className = mode === 'series' ? 'on' : '';
      $('pPar').className = mode === 'parallel' ? 'on' : '';
      drawPower();
    });
  }
  drawPower();
}

/* ───────── 8 · power-factor correction ───────── */

const pf = { V: 120, f: 60, R: 12, L: 40e-3, C: 0 };

// Source current and power with a capacitance C across the load.
function corrected(C) {
  const load = div(cx(pf.V), add(zR(pf.R), zL(pf.L, pf.f)));
  const cap = C > 0 ? div(cx(pf.V), zC(C, pf.f)) : cx(0);
  const source = add(load, cap);
  return { ...complexPower(pf.V, source), I: abs(source), Iload: abs(load), Icap: abs(cap) };
}

// Current plot, triangles and the before-and-after table.
function drawPfc() {
  const before = corrected(0), after = corrected(pf.C);
  const cMax = 400e-6;
  fit($('cPlot'), 280);
  plot($('cPlot'), {
    x: { min: -8, max: cMax * 1e6 + 8, label: 'capacitance C (µF)', eng: false },
    y: { min: 0, max: 1.15 * Math.max(before.I, corrected(cMax).I), label: 'source current (A rms)' },
    series: [{ points: sample((uF) => corrected(uF * 1e-6).I, 0, cMax * 1e6, 400) }],
    marks: [{ x: pf.C * 1e6, y: after.I }],
  });
  drawTriangle($('cTri'), after, before);
  const factor = (s) => (s.P / s.S).toFixed(3) + (Math.abs(s.Q) < 0.005 * s.S ? '' : s.Q > 0 ? ' lagging' : ' leading');
  const q = (s) => (Math.abs(s.Q) < 1e-9 * s.S ? 0 : s.Q);
  const row = (name, fn) => `<tr><td>${name}</td><td class="num">${fn(before)}</td><td class="num">${fn(after)}</td></tr>`;
  $('cTable').innerHTML = `<tr><th>Seen by the source</th><th>C = 0</th><th>With C = ${formatEng(pf.C, 'F')}</th></tr>` +
    row('Source current (rms)', (s) => formatEng(s.I, 'A')) +
    row('Load current (rms)', (s) => formatEng(s.Iload, 'A')) +
    row('Capacitor current (rms)', (s) => formatEng(s.Icap, 'A')) +
    row('P', (s) => formatEng(s.P, 'W')) +
    row('Q', (s) => formatEng(q(s), 'VAR')) +
    row('|S|', (s) => formatEng(s.S, 'VA')) +
    row('Power factor', factor);
}

// Sliders of the correction tool.
function buildPfc() {
  drawPfcFigure();
  const box = $('cSliders');
  let ready = false;
  const make = (label, key, min, max, step, unit) => slider(box,
    { label, min, max, value: pf[key], step, format: (v) => formatEng(v, unit) },
    (v) => { pf[key] = v; if (ready) drawPfc(); });
  make('Capacitor C', 'C', 0, 400e-6, 0.5e-6, 'F');
  make('Load R', 'R', 5, 40, 0.5, 'Ω');
  make('Load L', 'L', 10e-3, 100e-3, 1e-3, 'H');
  ready = true;
  drawPfc();
}

/* ───────── 10 · self-check ───────── */

const QUESTIONS = [
  { q: 'A parallel RLC circuit is driven well above its resonant frequency. Seen from the source it is',
    opts: ['inductive', 'capacitive', 'purely resistive'], a: 1,
    why: 'The capacitor has the smaller impedance there, so it carries the larger reactive current and the current leads the voltage.' },
  { q: 'At resonance in an ideal parallel RLC circuit, the currents in L and C are',
    opts: ['both zero', 'equal in size and 180° apart, so they cancel in the source current', 'equal and in phase'], a: 1,
    why: 'I<sub>L</sub> lags the voltage by 90° and I<sub>C</sub> leads it by 90°. With equal magnitudes their sum is zero and the source supplies only the resistor current.' },
  { q: 'At 1 kHz the voltage across an unknown impedance crosses zero 125 µs after its current. The impedance angle is',
    opts: ['+45°', '−45°', '−12.5°'], a: 1,
    why: '360° × 1000 Hz × 125 µs = 45°. The voltage comes second, so it lags and θ is negative (capacitive).' },
  { q: 'A sinusoid of 10 V peak-to-peak has an RMS value of about',
    opts: ['7.07 V', '5.00 V', '3.54 V'], a: 2,
    why: 'The amplitude is 5 V, and 5 V divided by √2 is 3.54 V.' },
  { q: 'A load takes 80 W at a power factor of 0.8 lagging. Its reactive power is',
    opts: ['+60 VAR', '+64 VAR', '−60 VAR'], a: 0,
    why: '|S| = 80 / 0.8 = 100 VA, and Q = √(100² − 80²) = 60 VAR, positive for a lagging load.' },
  { q: 'A capacitor that corrects the power factor to 1 is added across an inductive load on an ideal source. The average power delivered to the load',
    opts: ['rises', 'falls', 'stays the same'], a: 2,
    why: 'The load voltage is unchanged, so the load current and P are unchanged. The source current falls because the capacitor supplies the reactive current.' },
  { q: 'You use the amplitudes V<sub>m</sub> and I<sub>m</sub> from the screen in P = V I cos φ without dividing by √2. Your P is',
    opts: ['correct', 'twice the true value', '1.41 times the true value'], a: 1,
    why: 'P = V<sub>m</sub> I<sub>m</sub> cos φ / 2. Each missing √2 contributes a factor of 1.41, and together they give 2.' },
];

/* ───────── start ───────── */

// Draw every figure and tool.
function start() {
  drawRlcFigure();
  $('exR').addEventListener('input', readParts);
  $('exL').addEventListener('input', readParts);
  $('exC').addEventListener('input', readParts);
  buildMarker();
  buildBench();
  buildPower();
  buildPfc();
  selfCheck($('quiz'), QUESTIONS);
}

start();

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { drawExplorer(); drawPower(); drawPfc(); }, 150);
});
