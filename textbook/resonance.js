// B EE 200 course text, chapter "Resonance": schematics and the seven interactive figures.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { plot, sample } from '../lib/plot.js';
import { drawScope, steps125 } from '../lib/scope.js';
import { schematic } from '../lib/schematic.js';
import { cx, add, div, abs, angle, inv, zR, zL, zC } from '../lib/complex.js';
import { initChapter } from '../lib/book.js';

const BLUE = '#2a62a8', ORANGE = '#b8521c', GREEN = '#217a4e', VIOLET = '#6446b9', INK = '#26252e', GRAY = '#9a9aa5';
const TWO_PI = 2 * Math.PI;

/* ───────── shared helpers ───────── */

// Every figure registers its draw function here, to be run again when the window width changes.
const redraws = [];

// Give a plot a viewBox about as wide as it is shown, so its text stays readable on a phone.
function fit(svg, height) {
  const width = Math.round(Math.min(600, Math.max(320, svg.clientWidth || 480)));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return width;
}

// Resonant frequency in hertz of an inductor and a capacitor.
function f0Of(L, C) {
  return 1 / (TWO_PI * Math.sqrt(L * C));
}

// Half-power frequencies in hertz for a resonant frequency f0 and quality factor Q.
function halfPower(f0, Q) {
  const root = Math.sqrt(1 + 1 / (4 * Q * Q));
  return { f1: f0 * (root - 1 / (2 * Q)), f2: f0 * (root + 1 / (2 * Q)) };
}

// Fill a definition list with [term, value] rows.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join('');
}

// Create the sliders of one figure and draw it. `draw(sliders)` runs again on every change.
function controls(id, specs, draw) {
  const made = {};
  let ready = false;
  // a slider reports its value as soon as it is made, before its neighbours exist
  const update = () => { if (ready) draw(made); };
  for (const key in specs) made[key] = slider($(id), specs[key], update);
  ready = true;
  redraws.push(update);
  update();
}

// Zero for a value that is only rounding residue beside its full scale.
function tidy(value, scale) {
  return Math.abs(value) < 1e-9 * Math.abs(scale) ? 0 : value;
}

// A slider readout formatter with a unit.
function eng(unit) {
  return (v) => formatEng(v, unit);
}

/* ───────── static schematics ───────── */

// The ideal LC loop of section 1.
function drawLoop() {
  const s = schematic($('figLoop'));
  s.capacitor(80, 30, 80, 140, { label: 'C', side: -1 });
  s.inductor(260, 30, 260, 140, { label: 'L' });
  s.wire([[80, 30], [260, 30]]);
  s.wire([[80, 140], [260, 140]]);
  s.arrow(145, 30, 195, 30, { label: 'i' });
  s.vlabel(104, 55, 104, 115, 'v');
}

// A series loop with an AC source; used by the section figure and two examples.
function drawSeries(svg, names, marks) {
  const s = schematic(svg);
  s.acsource(60, 160, 60, 50, { label: names.source, side: -1 });
  s.resistor(60, 50, 180, 50, { label: names.R });
  s.inductor(180, 50, 300, 50, { label: names.L });
  s.capacitor(300, 50, 300, 160, { label: names.C });
  s.wire([[300, 160], [60, 160]]);
  s.ground(180, 160);
  s.dot(180, 160);
  if (marks) {
    s.vlabel(80, 70, 160, 70, 'v_R');
    s.vlabel(200, 70, 280, 70, 'v_L');
    s.vlabel(270, 88, 270, 146, 'v_C');
    s.arrow(100, 148, 140, 148, { label: '' });
    s.text(120, 142, 'i', 'middle', ORANGE);
  }
}

// The band-pass and band-reject schematic: L and C on top, R to ground.
function drawFilterCircuit() {
  const s = schematic($('figFilter'));
  s.acsource(55, 180, 55, 70, { label: 'vs', side: -1 });
  s.inductor(55, 70, 180, 70, { label: 'L' });
  s.capacitor(180, 70, 300, 70, { label: 'C' });
  s.resistor(300, 70, 300, 180, { label: 'R', side: -1 });
  s.wire([[300, 180], [55, 180]]);
  s.ground(180, 180);
  s.dot(180, 180);
  s.vlabel(75, 25, 280, 25, '');
  s.text(178, 20, 'v_LC (band-reject)', 'middle', BLUE);
  s.vlabel(325, 90, 325, 160, '');
  s.text(335, 122, 'v_R', 'start', BLUE);
  s.text(335, 140, '(band-pass)', 'start', BLUE);
}

// A current source with R, L and C in parallel.
function drawParallel(svg, names) {
  const s = schematic(svg);
  s.isource(85, 150, 85, 40, { label: names.source, side: -1 });
  s.resistor(160, 40, 160, 150, { label: names.R });
  s.inductor(270, 40, 270, 150, { label: names.L });
  s.capacitor(370, 40, 370, 150, { label: names.C });
  s.wire([[85, 40], [370, 40]]);
  s.wire([[85, 150], [370, 150]]);
  s.dot(160, 40); s.dot(270, 40); s.dot(160, 150); s.dot(270, 150);
  s.ground(215, 150);
  s.dot(215, 150);
}

// A capacitor across an inductor with winding resistance, drawn at horizontal offset x.
function drawPracticalTank(s, x, names) {
  s.capacitor(x + 70, 30, x + 70, 160, { label: names.C, side: -1 });
  s.resistor(x + 170, 30, x + 170, 95, { label: names.Rw });
  s.inductor(x + 170, 95, x + 170, 160, { label: names.L });
  s.wire([[x + 70, 30], [x + 170, 30]]);
  s.wire([[x + 70, 160], [x + 170, 160]]);
  s.terminal(x + 120, 30);
  s.terminal(x + 120, 160);
}

// The practical tank beside its parallel equivalent.
function drawTankPair() {
  const s = schematic($('figTank'));
  drawPracticalTank(s, 0, { C: 'C', Rw: 'Rw', L: 'L' });
  s.text(255, 100, '≈', 'middle');
  s.capacitor(330, 30, 330, 160, { label: 'C', side: -1 });
  s.resistor(400, 30, 400, 160, { label: 'Rp' });
  s.inductor(470, 30, 470, 160, { label: 'Lp' });
  s.wire([[330, 30], [470, 30]]);
  s.wire([[330, 160], [470, 160]]);
  s.dot(400, 30); s.dot(400, 160);
  s.terminal(365, 30); s.terminal(365, 160);
}

// Example 4's circuit, with the source and winding resistances drawn.
function drawEx4() {
  const s = schematic($('figEx4'));
  s.acsource(50, 160, 50, 60, { label: 'vs', side: -1 });
  s.resistor(50, 60, 150, 60, { label: 'Rs 50 Ω' });
  s.inductor(150, 60, 250, 60, { label: '2.2 mH' });
  s.resistor(250, 60, 350, 60, { label: 'Rw 12 Ω' });
  s.capacitor(350, 60, 430, 60, { label: '4.7 nF' });
  s.resistor(430, 60, 430, 160, { label: '221 Ω' });
  s.wire([[430, 160], [50, 160]]);
  s.ground(240, 160);
  s.dot(240, 160);
}

// Set names written as "v_R" or "Rw" in the schematics with a real subscript.
function subscripts() {
  document.querySelectorAll('svg.sch text').forEach((node) => {
    const match = node.textContent.match(/^([vVIRL])_?(LC|[swpLCR])(?![a-z])(.*)$/);
    if (!match) return;
    const [, base, sub, rest] = match;
    node.textContent = base;
    svgEl('tspan', { dy: 4, 'font-size': '75%' }, node, sub);
    if (rest) svgEl('tspan', { dy: -4 }, node, rest);
  });
}

// All the drawings that never change.
function drawSchematics() {
  drawLoop();
  drawSeries($('figSeries'), { source: 'Vs', R: 'R', L: 'L', C: 'C' }, true);
  drawSeries($('figEx2'), { source: '1 V', R: '121 Ω', L: '15 mH', C: '10 nF' }, false);
  drawSeries($('figEx7'), { source: 'vs', R: 'R', L: '15 mH', C: '10 nF' }, false);
  drawFilterCircuit();
  drawParallel($('figPar'), { source: 'Is', R: 'R', L: 'L', C: 'C' });
  drawParallel($('figEx5'), { source: '0.5 mA', R: '22.1 kΩ', L: '1 mH', C: '1 nF' });
  drawTankPair();
  drawEx4();
  drawPracticalTank(schematic($('figEx6')), 30, { C: '100 nF', Rw: '33 Ω', L: '1 mH' });
  subscripts();
}

/* ───────── 1 · energy exchange ───────── */

const V0 = 5; // initial capacitor voltage of the energy figure, volts
// Waveforms, energies and readouts of the ideal LC loop at the chosen instant.
function drawEnergy(energy) {
  const L = energy.L.value, C = energy.C.value, frac = energy.t.value;
  const w0 = 1 / Math.sqrt(L * C), T = TWO_PI / w0;
  const Imax = V0 * Math.sqrt(C / L), total = 0.5 * C * V0 * V0;
  const v = (t) => V0 * Math.cos(w0 * t);
  const i = (t) => Imax * Math.sin(w0 * t);
  const now = frac * T;
  // both waveforms are scaled to their own peak so they share one axis
  fit($('enWave'), 220);
  plot($('enWave'), {
    x: { min: 0, max: 2 * T, label: 'time (s)' }, y: { min: -1.15, max: 1.75, label: 'fraction of peak' },
    series: [
      { points: sample((t) => v(t) / V0, 0, 2 * T), color: BLUE, label: 'v / V₀' },
      { points: sample((t) => i(t) / Imax, 0, 2 * T), color: ORANGE, label: 'i / Imax' },
    ],
    vlines: [{ x: now, color: INK }],
    marks: [{ x: now, y: v(now) / V0, color: BLUE }, { x: now, y: i(now) / Imax, color: ORANGE }],
  });
  const wC = (t) => 0.5 * C * v(t) ** 2, wL = (t) => 0.5 * L * i(t) ** 2;
  fit($('enEnergy'), 220);
  plot($('enEnergy'), {
    x: { min: 0, max: 2 * T, label: 'time (s)' }, y: { min: 0, max: 1.6 * total, label: 'energy (J)', eng: true },
    series: [
      { points: sample(wC, 0, 2 * T), color: BLUE, label: 'in C' },
      { points: sample(wL, 0, 2 * T), color: ORANGE, label: 'in L' },
      { points: sample((t) => wC(t) + wL(t), 0, 2 * T), color: INK, dash: '6 4', label: 'sum' },
    ],
    vlines: [{ x: now, color: INK }],
    marks: [{ x: now, y: wC(now), color: BLUE }, { x: now, y: wL(now), color: ORANGE }],
  });
  readout('enOut', [
    ['f<sub>0</sub>, period', `${formatEng(w0 / TWO_PI, 'Hz', 4)}, ${formatEng(T, 's', 4)}`],
    ['√(L/C)', formatEng(Math.sqrt(L / C), 'Ω', 4)],
    ['time shown', formatEng(now, 's')],
    ['v, i', `${tidy(v(now), V0).toFixed(2)} V, ${(tidy(i(now), Imax) * 1e3).toFixed(2)} mA`],
    ['energy in C', formatEng(tidy(wC(now), total), 'J')],
    ['energy in L', formatEng(tidy(wL(now), total), 'J')],
    ['sum', formatEng(wC(now) + wL(now), 'J')],
  ]);
}

function setupEnergy() {
  controls('enSliders', {
    L: { label: 'L', min: 1e-3, max: 33e-3, value: 3.3e-3, log: true, step: 'any', format: eng('H') },
    C: { label: 'C', min: 1e-9, max: 220e-9, value: 22e-9, log: true, step: 'any', format: eng('F') },
    t: { label: 'time / period', min: 0, max: 2, value: 0.125, step: 0.01, format: (v) => v.toFixed(2) },
  }, drawEnergy);
}

/* ───────── 2 · current against frequency ───────── */

// Impedance of the series loop at frequency f.
function seriesZ(R, L, C, f) {
  return add(add(zR(R), zL(L, f)), zC(C, f));
}

function drawSeriesResponse(se) {
  const R = se.R.value, L = se.L.value, C = se.C.value, Vs = 1;
  const f0 = f0Of(L, C), Q = Math.sqrt(L / C) / R;
  const { f1, f2 } = halfPower(f0, Q);
  const amps = (f) => Vs / abs(seriesZ(R, L, C, f));
  const phase = (f) => -angle(seriesZ(R, L, C, f));
  const x = { min: f0 / 10, max: f0 * 10, log: true, step: 'any', label: 'frequency (Hz)' };
  const Imax = Vs / R;
  fit($('seMag'), 260);
  plot($('seMag'), {
    x, y: { min: 0, max: 1.15 * Imax, label: 'current (A RMS)', eng: true },
    series: [{ points: sample(amps, x.min, x.max, 800, true), color: BLUE }],
    vlines: [{ x: f0, label: 'f₀' }],
    hlines: [{ y: Imax / Math.SQRT2, color: GRAY, label: '0.707 of peak' }],
    marks: [{ x: f1, y: amps(f1) }, { x: f2, y: amps(f2) }],
  });
  fit($('sePhase'), 210);
  plot($('sePhase'), {
    x, y: { min: -100, max: 100, label: 'phase of i (degrees)' },
    series: [{ points: sample(phase, x.min, x.max, 800, true), color: ORANGE }],
    vlines: [{ x: f0, label: 'f₀' }],
    marks: [{ x: f1, y: phase(f1) }, { x: f2, y: phase(f2) }],
  });
  readout('seOut', [
    ['f<sub>0</sub>', formatEng(f0, 'Hz', 4)],
    ['Q', Q.toPrecision(3)],
    ['f<sub>1</sub>, f<sub>2</sub>', `${formatEng(f1, 'Hz', 4)}, ${formatEng(f2, 'Hz', 4)}`],
    ['bandwidth f<sub>2</sub> − f<sub>1</sub>', formatEng(f2 - f1, 'Hz', 4)],
    ['current at f<sub>0</sub>', formatEng(Imax, 'A', 4) + ' RMS'],
    ['V<sub>C</sub> at f<sub>0</sub>', formatEng(Q * Vs, 'V') + ' RMS'],
  ]);
}

function setupSeries() {
  controls('seSliders', {
    R: { label: 'R', min: 10, max: 2000, value: 121, log: true, step: 'any', format: eng('Ω') },
    L: { label: 'L', min: 1e-3, max: 100e-3, value: 15e-3, log: true, step: 'any', format: eng('H') },
    C: { label: 'C', min: 1e-9, max: 100e-9, value: 10e-9, log: true, step: 'any', format: eng('F') },
  }, drawSeriesResponse);
}

/* ───────── 2 · phasor diagram ───────── */

// An arrow between two points of the phasor diagram.
function phasorArrow(svg, x1, y1, x2, y2, color, width) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const head = Math.min(11, len);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const hx = (a) => x2 - head * Math.cos(ang + a), hy = (a) => y2 - head * Math.sin(ang + a);
  svgEl('path', { d: `M${x1},${y1} L${x2},${y2} M${hx(0.4)},${hy(0.4)} L${x2},${y2} L${hx(-0.4)},${hy(-0.4)}`,
    stroke: color, 'stroke-width': width, fill: 'none', 'stroke-linecap': 'round' }, svg);
}

// Head-to-tail sum of the element voltages, with the current along the real axis.
function drawPhasors(ph) {
  const x = 2 ** ph.u.value, Q = ph.Q.value, Vs = 1;
  // element values normalized to R = 1: the reactances at w0 are then Q
  const XL = Q * x, XC = Q / x;
  const Z = cx(1, XL - XC);
  const I = Vs / abs(Z);
  const VR = I, VL = I * XL, VC = I * XC;
  const svg = $('phasor');
  const W = fit(svg, 340), H = 340;
  svg.textContent = '';
  const oy = H / 2;
  const k = Math.min((H / 2 - 24) / Math.max(VL, VC, 1.1), (W - 90) / Math.max(VR, 1.1));
  // centre the diagram across the drawing
  const ox = Math.max(30, (W - VR * k - 9) / 2);
  svgEl('line', { x1: ox - 16, y1: oy, x2: W - 10, y2: oy, stroke: GRAY, 'stroke-dasharray': '5 4' }, svg);
  const text = { 'font-size': 13, fill: '#6a6975', 'font-family': '"Source Sans 3", sans-serif' };
  svgEl('text', { ...text, x: W - 12, y: oy - 7, 'text-anchor': 'end' }, svg, 'direction of I');
  const xR = ox + VR * k, yL = oy - VL * k, yEnd = yL + VC * k;
  phasorArrow(svg, ox, oy, xR, oy, GREEN, 5);
  phasorArrow(svg, xR, oy, xR, yL, VIOLET, 3);
  phasorArrow(svg, xR + 9, yL, xR + 9, yEnd, ORANGE, 3);
  svgEl('line', { x1: xR, y1: yL, x2: xR + 9, y2: yL, stroke: GRAY, 'stroke-dasharray': '2 2' }, svg);
  svgEl('line', { x1: xR, y1: yEnd, x2: xR + 9, y2: yEnd, stroke: GRAY, 'stroke-dasharray': '2 2' }, svg);
  phasorArrow(svg, ox, oy, xR, yEnd, INK, 2);
  const theta = angle(Z);
  readout('phOut', [
    ['V<sub>R</sub>', formatEng(VR, 'V')],
    ['V<sub>L</sub>', formatEng(VL, 'V')],
    ['V<sub>C</sub>', formatEng(VC, 'V')],
    ['V<sub>L</sub> − V<sub>C</sub>', formatEng(Math.abs(VL - VC) < 1e-9 ? 0 : VL - VC, 'V')],
    ['angle of V<sub>s</sub> from I', `${(Math.abs(theta) < 0.05 ? 0 : theta).toFixed(1)}°`],
    ['circuit', Math.abs(theta) < 0.05 ? 'resistive (resonance)' : theta > 0 ? 'inductive, current lags' : 'capacitive, current leads'],
  ]);
}

function setupPhasors() {
  controls('phSliders', {
    u: { label: 'frequency ω/ω<sub>0</sub>', min: -1, max: 1, value: -0.23, step: 0.01, format: (v) => (2 ** v).toFixed(2) },
    Q: { label: 'Q', min: 0.5, max: 8, value: 3, step: 0.1, format: (v) => v.toFixed(1) },
  }, drawPhasors);
}

/* ───────── 3 · Q explorer ───────── */

// Current relative to its resonant value, at frequency ratio x = w/w0.
function normalized(Q, x) {
  return 1 / Math.sqrt(1 + (Q * (x - 1 / x)) ** 2);
}

function drawQ(qx) {
  const Q = qx.Q.value;
  const curve = (q) => sample((r) => normalized(q, r), 0.3, 3, 900, true);
  const { f1, f2 } = halfPower(1, Q);
  fit($('qPlot'), 290);
  plot($('qPlot'), {
    x: { min: 0.3, max: 3, label: 'ω / ω₀', eng: false }, y: { min: 0, max: 1.08, label: 'current / peak current' },
    series: [
      ...[1, 3, 10, 30].map((q) => ({ points: curve(q), color: '#c4c0b6', width: 1.5 })),
      { points: curve(Q), color: BLUE, width: 2.6, label: 'Q = ' + Q.toPrecision(3) },
    ],
    hlines: [{ y: Math.SQRT1_2, color: GRAY }],
    marks: [{ x: f1, y: Math.SQRT1_2 }, { x: f2, y: Math.SQRT1_2 }],
  });
  const a1 = 1 - 1 / (2 * Q), a2 = 1 + 1 / (2 * Q);
  readout('qOut', [
    ['exact ω<sub>1</sub>/ω<sub>0</sub>, ω<sub>2</sub>/ω<sub>0</sub>', `${f1.toFixed(4)}, ${f2.toFixed(4)}`],
    ['high-Q: 1 ∓ 1/(2Q)', `${a1.toFixed(4)}, ${a2.toFixed(4)}`],
    ['error in ω<sub>1</sub>', `${(100 * (a1 - f1) / f1).toFixed(2)}%`],
    ['bandwidth β/ω<sub>0</sub> = 1/Q', (f2 - f1).toFixed(4)],
    ['damping ratio ζ = 1/(2Q)', (1 / (2 * Q)).toFixed(4)],
  ]);
}

function setupQ() {
  controls('qSliders', {
    Q: { label: 'Q', min: 0.5, max: 50, value: 5, log: true, step: 'any', format: (v) => v.toPrecision(3) },
  }, drawQ);
}

/* ───────── 4 · band-pass and band-reject ───────── */

const FL = 2.2e-3, FC = 4.7e-9; // parts of the filter figure

// Both transfer functions at frequency f: the divider across R, and across L and C together.
function filterGains(R, f) {
  const zLC = add(zL(FL, f), zC(FC, f));
  const total = add(zR(R), zLC);
  return { bp: div(zR(R), total), br: div(zLC, total) };
}

function drawFilters(fil) {
  const R = fil.R.value, f = fil.f.value;
  const f0 = f0Of(FL, FC), Q = Math.sqrt(FL / FC) / R;
  const { bp, br } = filterGains(R, f);
  const w = TWO_PI * f;
  const wave = (h) => (t) => abs(h) * Math.sin(w * t + angle(h) * Math.PI / 180);
  const tdiv = steps125(1e-9, 1).find((d) => 10 * d >= 2 / f);
  drawScope($('fScope'), {
    tdiv, t0: 0,
    channels: [
      { fn: (t) => Math.sin(w * t), vdiv: 0.5, pos: 0, color: '#f5d547', label: 'vs' },
      { fn: wave(bp), vdiv: 0.5, pos: 0, color: '#4fd1e8', label: 'vR' },
      { fn: wave(br), vdiv: 0.5, pos: 0, color: '#f58bd0', label: 'vLC' },
    ],
  });
  const x = { min: f0 / 10, max: f0 * 10, log: true, step: 'any', label: 'frequency (Hz)' };
  fit($('fPlot'), 260);
  plot($('fPlot'), {
    x, y: { min: 0, max: 1.4, label: 'gain' }, legend: 'tl',
    series: [
      { points: sample((g) => abs(filterGains(R, g).bp), x.min, x.max, 800, true), color: '#0f8aa6', label: 'band-pass' },
      { points: sample((g) => abs(filterGains(R, g).br), x.min, x.max, 800, true), color: '#c0398f', label: 'band-reject' },
    ],
    vlines: [{ x: f, color: INK }],
    marks: [{ x: f, y: abs(bp), color: '#0f8aa6' }, { x: f, y: abs(br), color: '#c0398f' }],
  });
  readout('fOut', [
    ['f<sub>0</sub>, Q, bandwidth', `${formatEng(f0, 'Hz', 4)}, ${Q.toPrecision(3)}, ${formatEng(f0 / Q, 'Hz')}`],
    ['f / f<sub>0</sub>', (f / f0).toFixed(3)],
    ['v<sub>R</sub> amplitude, phase', `${abs(bp).toFixed(3)} V, ${angle(bp).toFixed(1)}°`],
    ['v<sub>LC</sub> amplitude, phase', `${abs(br).toFixed(3)} V, ${abs(br) < 5e-4 ? 'none (zero output)' : angle(br).toFixed(1) + '°'}`],
    ['|H<sub>bp</sub>|² + |H<sub>br</sub>|²', (abs(bp) ** 2 + abs(br) ** 2).toFixed(3)],
  ]);
}

function setupFilters() {
  const f0 = f0Of(FL, FC);
  controls('fSliders', {
    f: { label: 'frequency', min: f0 / 10, max: f0 * 10, value: f0 * 0.8, log: true, step: 'any', format: eng('Hz') },
    R: { label: 'R', min: 47, max: 4700, value: 332, log: true, step: 'any', format: eng('Ω') },
  }, drawFilters);
}

/* ───────── 6 · practical parallel circuit ───────── */

const TL = 1e-3; // inductance of the tank figure, henries
// Impedance of C in parallel with Rw + L.
function tankZ(Rw, C, f) {
  const branch = add(zR(Rw), zL(TL, f));
  return inv(add(inv(branch), inv(zC(C, f))));
}

// Impedance of the ideal parallel RLC circuit with resistance Rp.
function idealTankZ(Rp, C, f) {
  return inv(add(add(inv(zR(Rp)), inv(zL(TL, f))), inv(zC(C, f))));
}

function drawTank(tk) {
  const Rw = tk.Rw.value, C = tk.C.value;
  const f0 = f0Of(TL, C), Q0 = Math.sqrt(TL / C) / Rw;
  const Rp = TL / (Rw * C);
  const fr = Q0 > 1 ? f0 * Math.sqrt(1 - 1 / (Q0 * Q0)) : NaN;
  // frequency of the largest impedance magnitude
  const fm = f0 * Math.sqrt(Math.max(0, Math.sqrt(1 + 2 / (Q0 * Q0)) - 1 / (Q0 * Q0)));
  const zm = abs(tankZ(Rw, C, fm));
  const x = { min: 0.3 * f0, max: 2 * f0, label: 'frequency (Hz)' };
  const mag = (f) => abs(tankZ(Rw, C, f));
  const ideal = (f) => abs(idealTankZ(Rp, C, f));
  const vlines = [{ x: f0, color: GRAY, label: 'f₀' }];
  fit($('tkMag'), 270);
  plot($('tkMag'), {
    x, y: { min: 0, max: 1.15 * Math.max(zm, Rp), label: '|Z| (Ω)', eng: true },
    series: [
      { points: sample(ideal, x.min, x.max, 1200), color: ORANGE, width: 1.6 },
      { points: sample(mag, x.min, x.max, 1200), color: BLUE },
    ],
    vlines: isFinite(fr) ? [...vlines, { x: fr, color: GREEN }] : vlines,
    marks: [{ x: fm, y: zm, color: BLUE }],
  });
  fit($('tkPhase'), 210);
  plot($('tkPhase'), {
    x, y: { min: -100, max: 100, label: 'angle of Z (degrees)' },
    series: [
      { points: sample((f) => angle(idealTankZ(Rp, C, f)), x.min, x.max, 1200), color: ORANGE, width: 1.6 },
      { points: sample((f) => angle(tankZ(Rw, C, f)), x.min, x.max, 1200), color: BLUE },
    ],
    vlines: isFinite(fr) ? [...vlines, { x: fr, color: GREEN, label: '' }] : vlines,
    hlines: [{ y: 0, color: GRAY }],
  });
  readout('tkOut', [
    ['f<sub>0</sub> = 1/(2π√(LC))', formatEng(f0, 'Hz', 4)],
    ['Q<sub>0</sub> = ω<sub>0</sub>L/R<sub>w</sub>', Q0.toPrecision(3)],
    ['f<sub>r</sub>, zero phase', isFinite(fr) ? `${formatEng(fr, 'Hz', 4)} (${(100 * (fr / f0 - 1)).toFixed(2)}%)` : 'none'],
    ['f of largest |Z|', `${formatEng(fm, 'Hz', 4)} (${(100 * (fm / f0 - 1)).toFixed(2)}%)`],
    ['L/(R<sub>w</sub>C)', formatEng(Rp, 'Ω', 4)],
    ['largest |Z|', formatEng(zm, 'Ω', 4)],
  ]);
}

function setupTank() {
  controls('tkSliders', {
    Rw: { label: 'R<sub>w</sub>', min: 2, max: 80, value: 33, log: true, step: 'any', format: eng('Ω') },
    C: { label: 'C', min: 22e-9, max: 470e-9, value: 100e-9, log: true, step: 'any', format: eng('F') },
  }, drawTank);
}

/* ───────── 7 · tolerance ───────── */

const NL = 15e-3, NC = 10e-9; // nominal parts of the tolerance figure
let built = null; // random position of one built circuit inside the tolerances, each part from -1 to 1

function drawTolerance(tol) {
  const tL = tol.tL.value / 100, tC = tol.tC.value / 100, Q = tol.Q.value;
  const f0 = f0Of(NL, NC);
  const fmin = f0Of(NL * (1 + tL), NC * (1 + tC));
  const fmax = f0Of(NL * (1 - tL), NC * (1 - tC));
  const x = { min: 0.7 * f0, max: 1.4 * f0, label: 'frequency (Hz)' };
  const curve = (centre) => sample((f) => normalized(Q, f / centre), x.min, x.max, 900);
  const series = [
    { points: curve(fmin), color: GRAY, width: 1.4 },
    { points: curve(fmax), color: GRAY, width: 1.4 },
    { points: curve(f0), color: BLUE, label: 'nominal' },
  ];
  const marks = [];
  let fb = NaN;
  if (built) {
    fb = f0Of(NL * (1 + built.L * tL), NC * (1 + built.C * tC));
    series.push({ points: curve(fb), color: ORANGE, label: 'built' });
    marks.push({ x: fb, y: 1, color: ORANGE });
  }
  const svg = $('tolPlot');
  fit(svg, 280);
  const { toX, toY } = plot(svg, { x, y: { min: 0, max: 1.35, label: 'current / peak current' }, series, marks, legend: 'tr' });
  // shade the allowed range of resonant frequencies, translucent, over the curves
  svgEl('rect', { x: toX(fmin), y: toY(1.35), width: toX(fmax) - toX(fmin), height: toY(0) - toY(1.35), fill: '#e0b94a', 'fill-opacity': 0.22 }, svg);
  const rows = [
    ['nominal f<sub>0</sub>', formatEng(f0, 'Hz', 4)],
    ['lowest', `${formatEng(fmin, 'Hz', 4)} (${(100 * (fmin / f0 - 1)).toFixed(1)}%)`],
    ['highest', `${formatEng(fmax, 'Hz', 4)} (+${(100 * (fmax / f0 - 1)).toFixed(1)}%)`],
    ['bandwidth f<sub>0</sub>/Q', formatEng(f0 / Q, 'Hz')],
  ];
  if (built) {
    rows.push(['built: L, C', `${formatEng(NL * (1 + built.L * tL), 'H', 4)}, ${formatEng(NC * (1 + built.C * tC), 'F', 4)}`]);
    rows.push(['built: resonance', `${formatEng(fb, 'Hz', 4)}; gain at nominal f<sub>0</sub> = ${normalized(Q, f0 / fb).toFixed(2)}`]);
  }
  readout('tolOut', rows);
}

function setupTolerance() {
  const percent = (v) => '±' + v.toFixed(0) + '%';
  let sliders;
  controls('tolSliders', {
    tL: { label: 'L tolerance', min: 0, max: 20, value: 10, step: 1, format: percent },
    tC: { label: 'C tolerance', min: 0, max: 20, value: 5, step: 1, format: percent },
    Q: { label: 'Q', min: 2, max: 50, value: 15, log: true, step: 'any', format: (v) => v.toPrecision(3) },
  }, (made) => { sliders = made; drawTolerance(made); });
  $('tolBuild').addEventListener('click', () => {
    built = { L: 2 * Math.random() - 1, C: 2 * Math.random() - 1 };
    drawTolerance(sliders);
  });
}

/* ───────── start ───────── */

drawSchematics();
setupEnergy();
setupSeries();
setupPhasors();
setupQ();
setupFilters();
setupTank();
setupTolerance();
initChapter('resonance');

// Redraw the plots when the window width changes (their viewBox follows the width).
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  redraws.forEach((draw) => draw());
});
