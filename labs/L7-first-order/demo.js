// Lab 7 page: figures, the RC and RL explorers, the time-constant bench and the self-check.

import { $, svgEl, formatEng, percentError, selfCheck, slider } from '../../lib/ui.js';
import { plot, sample } from '../../lib/plot.js';
import { drawScope, steps125, SCOPE_COLORS } from '../../lib/scope.js';
import { schematic } from '../../lib/schematic.js';

const R_GEN = 50;       // function generator output resistance, ohms
const V_STEP = 1;       // square wave high level (low level is 0 V), volts

const narrow = window.matchMedia('(max-width: 600px)');

/* ───────── physics ───────── */

// A first-order quantity x driven by a square wave that is high for the first half of each period:
// x relaxes toward `final` while high and toward 0 while low. This is the repeating (steady) response.
function squareResponse(t, tau, period, final) {
  const half = period / 2;
  const a = Math.exp(-half / tau);
  const atRise = final * a / (1 + a);       // value at each rising edge
  const atFall = final / (1 + a);           // value at each falling edge
  const u = ((t % period) + period) % period;
  if (u < half) return final - (final - atRise) * Math.exp(-u / tau);
  return atFall * Math.exp(-(u - half) / tau);
}

// Open-circuit voltage of the generator at time t.
function source(t, period) {
  const u = ((t % period) + period) % period;
  return u < period / 2 ? V_STEP : 0;
}

// Traces of the series RC circuit: capacitor voltage and generator terminal voltage.
function rcCircuit(R, C, freq) {
  const period = 1 / freq;
  const tau = (R + R_GEN) * C;
  const vC = (t) => squareResponse(t, tau, period, V_STEP);
  const current = (t) => (source(t, period) - vC(t)) / (R + R_GEN);
  const vIn = (t) => source(t, period) - R_GEN * current(t);
  return { period, tau, vC, vIn };
}

// Traces of the series RL circuit, the inductor having winding resistance Rw.
function rlCircuit(R, L, Rw, freq) {
  const period = 1 / freq;
  const total = R_GEN + R + Rw;
  const tau = L / total;
  const current = (t) => squareResponse(t, tau, period, V_STEP / total);
  const vR = (t) => current(t) * R;
  // what is left of the source voltage after the generator resistance and R
  const vL = (t) => source(t, period) - current(t) * (R_GEN + R);
  return { period, tau, total, current, vR, vL };
}

/* ───────── drawing helpers ───────── */

// Smallest 1-2-5 time per division that is at least `seconds`.
function tdivAtLeast(seconds) {
  return steps125(seconds, seconds * 10)[0];
}

// Give a scope or plot svg a viewBox suited to the window width, so that text stays readable.
function fit(svg, wide, small) {
  svg.setAttribute('viewBox', narrow.matches ? small : wide);
}

// Draw a generator symbol (circle with a square wave) centred on (x, y).
function squareSource(svg, x, y) {
  svgEl('circle', { cx: x, cy: y, r: 18, fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, svg);
  svgEl('path', { d: `M${x - 10},${y + 5} L${x - 10},${y - 6} L${x},${y - 6} L${x},${y + 6} L${x + 10},${y + 6} L${x + 10},${y - 5}`,
    fill: 'none', stroke: '#26252e', 'stroke-width': 1.6 }, svg);
}

// The generator with its internal 50 ohm resistor, common to both schematics. Ends at (150, 40).
function drawGenerator(svg, s, bottom) {
  svgEl('rect', { x: 18, y: 18, width: 122, height: bottom - 30, rx: 8, fill: 'none', stroke: '#8a8894', 'stroke-dasharray': '5 4' }, svg);
  s.wire([[50, 87], [50, 40], [58, 40]]);
  s.resistor(58, 40, 130, 40, { value: '50 Ω', side: -1 });
  s.wire([[130, 40], [150, 40]]);
  s.wire([[50, 123], [50, bottom]]);
  squareSource(svg, 50, 105);
  s.text(74, bottom - 20, 'generator');
}

function drawRcSchematic() {
  const svg = $('rcSch');
  const s = schematic(svg);
  drawGenerator(svg, s, 190);
  s.resistor(150, 40, 270, 40, { label: 'R' });
  s.wire([[270, 40], [310, 40]]);
  s.capacitor(310, 40, 310, 190, { label: 'C' });
  s.wire([[50, 190], [310, 190]]);
  s.ground(180, 190);
  s.dot(150, 40); s.terminal(150, 68); s.wire([[150, 40], [150, 64]]);
  s.text(158, 73, 'CH1');
  s.dot(310, 40); s.wire([[310, 40], [346, 40]]); s.terminal(350, 40);
  s.text(358, 45, 'CH2');
}

function drawRlSchematic() {
  const svg = $('rlSch');
  const s = schematic(svg);
  drawGenerator(svg, s, 200);
  s.resistor(150, 40, 270, 40, { label: 'R' });
  s.wire([[270, 40], [310, 40]]);
  svgEl('rect', { x: 282, y: 48, width: 88, height: 138, rx: 8, fill: 'none', stroke: '#8a8894', 'stroke-dasharray': '5 4' }, svg);
  s.inductor(310, 40, 310, 120, { label: 'L' });
  s.resistor(310, 120, 310, 200, { label: 'Rw' });
  s.wire([[50, 200], [310, 200]]);
  s.ground(180, 200);
  s.dot(310, 40); s.wire([[310, 40], [346, 40]]); s.terminal(350, 40);
  s.text(358, 45, 'node');
  s.text(276, 122, 'real inductor', 'end');
}

/* ───────── 1 · square wave figure ───────── */

// Square wave and a settling response over two periods, with T and T/2 marked.
function drawStepFigure() {
  const svg = $('figStep');
  fit(svg, '0 0 640 230', '0 0 360 230');
  const tau = 1, period = 10 * tau;
  const input = (t) => source(t, period);
  const response = (t) => squareResponse(t, tau, period, V_STEP);
  const { toX, toY } = plot(svg, {
    x: { min: 0, max: 2 * period, label: 'time, in units of τ', eng: false },
    y: { min: -0.15, max: 1.75, label: 'voltage / step' },
    series: [
      { points: sample(input, 0, 2 * period, 800), color: '#b7791f', label: 'input' },
      { points: sample(response, 0, 2 * period, 800), color: '#2a62a8', label: 'response' },
    ],
  });
  // a horizontal dimension line with end ticks and a centred label
  function span(a, b, v, label) {
    const y = toY(v);
    svgEl('path', { d: `M${toX(a)},${y} L${toX(b)},${y} M${toX(a)},${y - 5} L${toX(a)},${y + 5} M${toX(b)},${y - 5} L${toX(b)},${y + 5}`,
      stroke: '#26252e', fill: 'none' }, svg);
    svgEl('text', { x: (toX(a) + toX(b)) / 2, y: y - 5, 'text-anchor': 'middle', 'font-size': 13, fill: '#26252e' }, svg, label);
  }
  span(0, period / 2, 1.15, 'T/2 = 5 τ');
  span(0, period, 1.4, 'period T');
}

// The s plane: the step's pole at 0 and the circuit's pole at -1/tau.
function drawPoleFigure() {
  const svg = $('figPole');
  const text = (x, y, str, anchor = 'middle') => svgEl('text', { x, y, 'text-anchor': anchor, 'font-size': 14, fill: '#26252e' }, svg, str);
  const axis = { stroke: '#6a6975', 'stroke-width': 1.5 };
  svgEl('line', { ...axis, x1: 20, y1: 90, x2: 330, y2: 90 }, svg);
  svgEl('line', { ...axis, x1: 260, y1: 15, x2: 260, y2: 135 }, svg);
  text(348, 95, 'Re');
  text(272, 22, 'Im', 'start');
  for (const x of [100, 260]) {
    svgEl('path', { d: `M${x - 7},83 L${x + 7},97 M${x + 7},83 L${x - 7},97`, stroke: '#b33366', 'stroke-width': 3 }, svg);
  }
  text(100, 118, '−1/τ');
  text(100, 70, 'circuit pole');
  text(252, 70, 'step pole', 'end');
  text(270, 118, '0', 'start');
}

/* ───────── explorers (shared) ───────── */

// Wire a group of two buttons that choose the screen view; `set(view)` receives the chosen name.
function viewButtons(twoBtn, edgeBtn, set) {
  function choose(view) {
    for (const [button, name] of [[twoBtn, 'two'], [edgeBtn, 'edge']]) {
      button.classList.toggle('on', name === view);
      button.setAttribute('aria-pressed', String(name === view));
    }
    set(view);
  }
  twoBtn.addEventListener('click', () => choose('two'));
  edgeBtn.addEventListener('click', () => choose('edge'));
}

// Time per division for a view: about two periods, or the first few time constants after the edge.
function viewTdiv(view, tau, period) {
  return tdivAtLeast(view === 'two' ? period / 5 : Math.min(tau, period / 10));
}

// Put a dot and the label "1τ" on the trace at t = tau, when that point is still in the same half period,
// on screen, and far enough from the edge to see.
function markTau(svg, scope, channel, fn, tau, tdiv, period) {
  if (tau > period / 2 || tau > 9 * tdiv || tau < 0.15 * tdiv) return;
  const x = scope.xOf(tau), y = scope.yOf(fn(tau), channel);
  svgEl('line', { x1: x, y1: 8, x2: x, y2: y, stroke: '#e8e8e8', 'stroke-dasharray': '4 4' }, svg);
  svgEl('circle', { cx: x, cy: y, r: 4.5, fill: '#fff' }, svg);
  svgEl('text', { x: x + 4, y: 22, fill: '#e8e8e8', 'font-size': 14 }, svg, '1τ');
}

// Sentence about how the square wave period compares with tau.
function periodNote(tau, period) {
  const ratio = period / 2 / tau;
  const shown = ratio >= 1000 ? 'more than 1000' : ratio < 0.01 ? 'less than 0.01' : Number(ratio.toPrecision(3));
  if (ratio >= 9.95) return `<span class="ok">Settled:</span> each half period is ${shown} τ.`;
  if (ratio >= 4.95) return `<span class="ok">Nearly settled:</span> each half period is ${shown} τ, enough to be within 1% of the final value.`;
  return `<span class="no">Too fast:</span> each half period is only ${shown} τ. The next edge arrives before the last change has finished, so each step starts from where the previous one left off.`;
}

function readout(dl, rows) {
  dl.innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
}

/* ───────── 2 · RC explorer ───────── */

const rc = { R: 1000, C: 100e-9, f: 500, view: 'two' };
let rcReady = false;

function drawRc() {
  if (!rcReady) return;
  const svg = $('rcScope');
  fit(svg, '0 0 720 390', '0 0 380 320');
  const c = rcCircuit(rc.R, rc.C, rc.f);
  const tdiv = viewTdiv(rc.view, c.tau, c.period);
  const channels = [
    { fn: c.vIn, vdiv: 0.2, pos: -2.75, label: 'CH1', color: SCOPE_COLORS[0] },
    { fn: c.vC, vdiv: 0.2, pos: -2.75, label: 'CH2', color: SCOPE_COLORS[1] },
  ];
  const scope = drawScope(svg, { tdiv, t0: -tdiv, channels, trigger: { level: V_STEP / 2, channel: 0 } });
  markTau(svg, scope, channels[1], c.vC, c.tau, tdiv, c.period);
  readout($('rcOut'), [
    ['total resistance', formatEng(rc.R + R_GEN, 'Ω', 4)],
    ['τ = (R + 50 Ω) C', formatEng(c.tau, 's', 4)],
    ['about 5 τ', formatEng(5 * c.tau, 's', 4)],
    ['period T = 1/f', formatEng(c.period, 's', 4)],
  ]);
  $('rcNote').innerHTML = periodNote(c.tau, c.period);
}

function buildRc() {
  const box = $('rcSliders');
  const R = slider(box, { label: 'R', min: 10, max: 100e3, value: rc.R, log: true, step: 0.001, format: (v) => formatEng(v, 'Ω') },
    (v) => { rc.R = v; drawRc(); });
  const C = slider(box, { label: 'C', min: 1e-9, max: 10e-6, value: rc.C, log: true, step: 0.001, format: (v) => formatEng(v, 'F') },
    (v) => { rc.C = v; drawRc(); });
  const f = slider(box, { label: 'frequency f', min: 1, max: 1e6, value: rc.f, log: true, step: 0.001, format: (v) => formatEng(v, 'Hz') },
    (v) => { rc.f = v; drawRc(); });
  // set f so that the period is `periods` time constants (the slider clamps it to its range)
  const setPeriod = (periods) => f.set(1 / (periods * (R.value + R_GEN) * C.value));
  $('rcSlow').addEventListener('click', () => setPeriod(10));
  $('rcFast').addEventListener('click', () => setPeriod(1));
  viewButtons($('rcTwo'), $('rcEdge'), (view) => { rc.view = view; drawRc(); });
  rcReady = true;
  drawRc();
}

/* ───────── 3 · time-constant bench ───────── */

const BENCH = { R: 49.9, Rtol: 0.01, C: 100e-9, Ctol: 0.05, freq: 5000 };
const bench = { R: 0, C: 0, tdiv: 10e-6, a: 2e-6, b: 6e-6 };   // a, b: cursor times in seconds
let cursorA, cursorB, benchReady = false;

// A value drawn uniformly within the tolerance of the nominal one.
function withTolerance(nominal, tol) {
  return nominal * (1 + (Math.random() * 2 - 1) * tol);
}

// Time at a position given in divisions from the left edge (the trigger is one division in).
function timeAt(divisions) {
  return (divisions - 1) * bench.tdiv;
}

function drawBench() {
  if (!benchReady) return;
  const svg = $('mScope');
  fit(svg, '0 0 720 390', '0 0 380 320');
  const c = rcCircuit(bench.R, bench.C, BENCH.freq);
  const channels = [
    { fn: c.vIn, vdiv: 0.2, pos: -2.75, label: 'CH1', color: SCOPE_COLORS[0] },
    { fn: c.vC, vdiv: 0.2, pos: -2.75, label: 'CH2', color: SCOPE_COLORS[1] },
  ];
  const scope = drawScope(svg, { tdiv: bench.tdiv, t0: -bench.tdiv, channels, cursorsT: [bench.a, bench.b],
    trigger: { level: V_STEP / 2, channel: 0 } });
  for (const [name, t] of [['A', bench.a], ['B', bench.b]]) {
    svgEl('circle', { cx: scope.xOf(t), cy: scope.yOf(c.vC(t), channels[1]), r: 3.5, fill: '#fff' }, svg);
    svgEl('text', { x: scope.xOf(t) + 4, y: name === 'A' ? 22 : 38, fill: '#e8e8e8', 'font-size': 14 }, svg, name);
  }
  const volts = (v) => v.toFixed(3) + ' V';
  const time = (t) => (t * 1e6).toFixed(2) + ' µs';
  $('mReadout').innerHTML = '<tr><th></th><th>time</th><th>CH2 voltage</th></tr>' +
    `<tr><td>cursor A</td><td class="num">${time(bench.a)}</td><td class="num">${volts(c.vC(bench.a))}</td></tr>` +
    `<tr><td>cursor B</td><td class="num">${time(bench.b)}</td><td class="num">${volts(c.vC(bench.b))}</td></tr>` +
    `<tr><td>B − A</td><td class="num">${time(bench.b - bench.a)}</td><td class="num">${volts(c.vC(bench.b) - c.vC(bench.a))}</td></tr>`;
}

// Move the two cursor sliders to the positions of the stored cursor times (after a change of time base).
function placeCursors() {
  const clamp = (d) => Math.min(10, Math.max(0, d));
  const a = clamp(bench.a / bench.tdiv + 1), b = clamp(bench.b / bench.tdiv + 1);
  cursorA.set(a);
  cursorB.set(b);
}

function clearAnswer() {
  $('mResult').textContent = '';
  $('mTruth').textContent = '';
}

function newParts() {
  bench.R = withTolerance(BENCH.R, BENCH.Rtol);
  bench.C = withTolerance(BENCH.C, BENCH.Ctol);
  $('mTau').value = '';
  clearAnswer();
  drawBench();
}

function revealParts() {
  const tau = (bench.R + R_GEN) * bench.C;
  $('mTruth').innerHTML = `R = <span class="num">${bench.R.toFixed(2)} Ω</span>, C = <span class="num">${(bench.C * 1e9).toFixed(2)} nF</span>, ` +
    `τ = (R + 50 Ω) C = <span class="num">${(tau * 1e6).toFixed(2)} µs</span>.`;
}

function checkTau() {
  const guess = parseFloat($('mTau').value) * 1e-6;
  const tau = (bench.R + R_GEN) * bench.C;
  if (!(guess > 0)) {
    $('mResult').innerHTML = '<span class="dim">Enter τ in microseconds (µs).</span>';
    return;
  }
  const err = percentError(guess, tau);
  if (Math.abs(err) <= 5) {
    $('mResult').innerHTML = `<span class="ok">✓ within 5% (${err.toFixed(1)}%)</span>`;
    revealParts();
  } else {
    $('mResult').innerHTML = `<span class="no">✗ ${Math.abs(err).toFixed(0)}% too ${err > 0 ? 'high' : 'low'}</span>`;
    $('mTruth').textContent = '';
  }
}

function buildBench() {
  const select = $('mTdiv');
  for (const v of steps125(1e-6, 20e-6)) {
    const option = new Option(Math.round(v * 1e6) + ' µs/div', v);
    select.add(option);
  }
  select.value = String(bench.tdiv);
  const box = $('mCursors');
  const format = (d) => (timeAt(d) * 1e6).toFixed(2) + ' µs';
  cursorA = slider(box, { label: 'cursor A', min: 0, max: 10, value: bench.a / bench.tdiv + 1, step: 0.01, format },
    (d) => { bench.a = timeAt(d); drawBench(); });
  cursorB = slider(box, { label: 'cursor B', min: 0, max: 10, value: bench.b / bench.tdiv + 1, step: 0.01, format },
    (d) => { bench.b = timeAt(d); drawBench(); });
  select.addEventListener('change', () => {
    bench.tdiv = Number(select.value);
    placeCursors();
  });
  $('mNew').addEventListener('click', newParts);
  $('mCheck').addEventListener('click', checkTau);
  $('mReveal').addEventListener('click', revealParts);
  $('mTau').addEventListener('input', clearAnswer);
  benchReady = true;
  newParts();
}

/* ───────── 4 · RL explorer ───────── */

const rl = { R: 470, L: 4.7e-3, Rw: 40, f: 5000, view: 'two' };
let rlReady = false;

function drawRl() {
  if (!rlReady) return;
  const svg = $('rlScope');
  fit(svg, '0 0 720 390', '0 0 380 320');
  const c = rlCircuit(rl.R, rl.L, rl.Rw, rl.f);
  const tdiv = viewTdiv(rl.view, c.tau, c.period);
  const channels = [
    { fn: c.vL, vdiv: 0.5, pos: 1.5, label: 'vL', color: SCOPE_COLORS[1] },
    { fn: c.vR, vdiv: 0.5, pos: -3, label: 'vR', color: SCOPE_COLORS[2] },
  ];
  const scope = drawScope(svg, { tdiv, t0: -tdiv, channels });
  markTau(svg, scope, channels[1], c.vR, c.tau, tdiv, c.period);
  // extremes of the repeating response: just after a rising edge, and just before the next falling edge
  // t = 0 is the rising edge itself; the falling edge is approached from below
  const eps = Math.min(c.tau, c.period) * 1e-9;
  readout($('rlOut'), [
    ['total resistance', formatEng(c.total, 'Ω', 4)],
    ['τ = L / total', formatEng(c.tau, 's', 4)],
    ['period T = 1/f', formatEng(c.period, 's', 4)],
    ['v<sub>L</sub> just after a rising edge', formatEng(c.vL(0), 'V', 4)],
    ['v<sub>L</sub> just before the falling edge', formatEng(c.vL(c.period / 2 - eps), 'V', 4)],
  ]);
  $('rlNote').innerHTML = periodNote(c.tau, c.period);
}

function buildRl() {
  const box = $('rlSliders');
  const R = slider(box, { label: 'R', min: 47, max: 10e3, value: rl.R, log: true, step: 0.001, format: (v) => formatEng(v, 'Ω') },
    (v) => { rl.R = v; drawRl(); });
  const L = slider(box, { label: 'L', min: 100e-6, max: 100e-3, value: rl.L, log: true, step: 0.001, format: (v) => formatEng(v, 'H') },
    (v) => { rl.L = v; drawRl(); });
  const Rw = slider(box, { label: 'R<sub>W</sub> (winding)', min: 0, max: 200, value: rl.Rw, step: 1, format: (v) => v.toFixed(0) + ' Ω' },
    (v) => { rl.Rw = v; drawRl(); });
  const f = slider(box, { label: 'frequency f', min: 10, max: 1e6, value: rl.f, log: true, step: 0.001, format: (v) => formatEng(v, 'Hz') },
    (v) => { rl.f = v; drawRl(); });
  const setPeriod = (periods) => f.set((R_GEN + R.value + Rw.value) / (periods * L.value));
  $('rlSlow').addEventListener('click', () => setPeriod(10));
  $('rlFast').addEventListener('click', () => setPeriod(1));
  viewButtons($('rlTwo'), $('rlEdge'), (view) => { rl.view = view; drawRl(); });
  rlReady = true;
  drawRl();
}

/* ───────── 7 · self-check ───────── */

const QUESTIONS = [
  { q: 'A circuit has τ = 2 ms. Which square wave lets every step start from a settled circuit, with five time constants in each half period?',
    opts: ['50 Hz', '500 Hz', '5 kHz'], a: 0,
    why: 'T/2 = 5 τ = 10 ms, so T = 20 ms and f = 1/T = 50 Hz.' },
  { q: 'A 150 Ω resistor and a 1 µF capacitor are driven by a generator with 50 Ω output resistance. What is τ?',
    opts: ['150 µs', '200 µs', '100 µs'], a: 1,
    why: 'The capacitor charges through both resistances: (150 Ω + 50 Ω) × 1 µF = 200 µs.' },
  { q: 'A capacitor charges from 0 V toward 3 V. Where do you read τ?',
    opts: ['where the trace reaches 3 V', 'where the trace reaches about 1.90 V', 'where the trace reaches 1.50 V'], a: 1,
    why: 'One time constant is the time to complete 63.2% of the change: 0.632 × 3 V = 1.90 V.' },
  { q: 'The square wave is set much too fast for the circuit. What does the capacitor voltage look like on the scope?',
    opts: ['A square wave equal to the input', 'A small, nearly triangular ripple around the average of the input', 'A flat line at 0 V'], a: 1,
    why: 'The capacitor only starts each exponential before the input reverses, so it moves a little up and a little down around the mean of the square wave.' },
  { q: 'You want to record what happens the one time you close a switch. Which setting does it?',
    opts: ['Auto trigger, sweeping continuously', 'Single-shot, with an edge trigger set before the switch is closed', 'Alternating current (AC) coupling'], a: 1,
    why: 'Single-shot arms the trigger, waits for the edge, records one sweep and holds it.' },
  { q: 'In a series RL circuit you double the total resistance and leave L alone. The time constant',
    opts: ['doubles', 'halves', 'stays the same'], a: 1,
    why: 'τ = L / R. This is the opposite of the RC case, where τ = R C grows with R.' },
  { q: 'A first-order circuit has its pole at s = −2000 per second. What is its time constant?',
    opts: ['2000 s', '2 ms', '0.5 ms'], a: 2,
    why: 'The pole is at s = −1/τ, so τ = 1/2000 s = 0.5 ms.' },
  { q: 'In PULSE(0 2 0 1n 1n 3m 8m), for how long in each period is the source at 2 V?',
    opts: ['3 ms', '4 ms', '8 ms'], a: 0,
    why: 'The sixth value is Ton = 3 ms and the seventh is Tperiod = 8 ms (the edges take only 1 ns).' },
];

/* ───────── start ───────── */

drawRcSchematic();
drawRlSchematic();
drawStepFigure();
drawPoleFigure();
buildRc();
buildBench();
buildRl();
selfCheck($('quiz'), QUESTIONS);
narrow.addEventListener('change', () => { drawStepFigure(); drawRc(); drawBench(); drawRl(); });
