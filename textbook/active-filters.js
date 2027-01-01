// B EE 200 course text, chapter "Op Amp Circuits with Capacitors": figures and interactive models.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { plot, sample } from '../lib/plot.js';
import { schematic } from '../lib/schematic.js';
import { cx, add, mul, div, abs, angle, parallel, zR, zC } from '../lib/complex.js';
import { nearestE96 } from '../lib/eseries.js';
import { initChapter } from '../lib/book.js';

const INPUT_COLOR = '#b7791f', OUTPUT_COLOR = '#2a62a8', REF_COLOR = '#6a6975';
const SWING = 10.5;   // output limit of the simulated op amp on ±12 V supplies, volts

/* ───────── small helpers ───────── */

// Gain in decibels, floored so a zero does not break a plot.
function dB(g) {
  return 20 * Math.log10(Math.max(g, 1e-9));
}

// A pure number to three significant digits.
function plain(value) {
  return String(Number(value.toPrecision(3)));
}

// The E12 capacitor value nearest to c (by ratio).
function nearestE12(c) {
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2, 10];
  const decade = Math.pow(10, Math.floor(Math.log10(c)));
  const m = c / decade;
  const best = E12.reduce((a, b) => (Math.abs(Math.log(b / m)) < Math.abs(Math.log(a / m)) ? b : a));
  return Number((best * decade).toPrecision(2));
}

// Rows of a readout list.
function rows(pairs) {
  return pairs.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
}

// Frequency between lo and hi at which the falling function fn reaches `level` (bisection on log f).
function fallingCrossing(fn, level, lo, hi) {
  for (let i = 0; i < 100; i++) {
    const mid = Math.sqrt(lo * hi);
    if (fn(mid) > level) lo = mid; else hi = mid;
  }
  return Math.sqrt(lo * hi);
}

/* ───────── schematics ───────── */

// A box standing for an impedance, centred on (x, y).
function box(svg, x, y, name) {
  svgEl('rect', { x: x - 32, y: y - 14, width: 64, height: 28, rx: 3, fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, svg);
  svgEl('text', { x, y: y + 5, 'text-anchor': 'middle' }, svg, name);
}

// One inverting stage, shifted down by `dy`. The input network ends at the inverting input node (230, 100).
//   input:    { z } box | { r } resistor | { r, c } series resistor and capacitor | { c } capacitor
//   feedback: { z } box | { r } resistor | { c } capacitor | { r, c } in parallel
function stage(svg, { input, feedback, from = 'vi', to = 'vo', load, dy = 0 }) {
  const g = svgEl('g', { transform: `translate(0,${dy})` }, svg);
  const s = schematic(g);
  const op = s.opamp(330, 115);
  s.terminal(20, 100);
  s.text(20, 88, from, 'middle');
  s.wire([[op.plus[0], op.plus[1]], [250, 130], [250, 150]]);
  s.ground(250, 150);
  s.wire([[330, 115], [401, 115]]);
  s.terminal(405, 115);
  s.text(405, 103, to, 'middle');

  if (input.z) {
    s.wire([[24, 100], [230, 100]]);
    box(g, 130, 100, input.z);
  } else if (input.r && input.c) {
    s.resistor(24, 100, 130, 100, { label: input.r });
    s.capacitor(130, 100, 230, 100, { label: input.c });
  } else if (input.r) {
    s.resistor(24, 100, 230, 100, { label: input.r });
  } else {
    s.capacitor(24, 100, 230, 100, { label: input.c });
  }
  s.wire([[230, 100], [op.minus[0], op.minus[1]]]);

  // feedback path from the inverting input node over the op amp to the output
  s.wire([[230, 100], [230, 45]]);
  s.wire([[365, 45], [365, 115]]);
  if (feedback.z) {
    s.wire([[230, 45], [365, 45]]);
    box(g, 297, 45, feedback.z);
  } else if (feedback.r && feedback.c) {
    s.wire([[230, 45], [230, 30]]);
    s.wire([[365, 45], [365, 30]]);
    s.resistor(230, 30, 365, 30, { label: feedback.r });
    s.capacitor(230, 70, 365, 70, { label: feedback.c });
    s.dot(230, 70); s.dot(365, 70);
  } else if (feedback.r) {
    s.resistor(230, 45, 365, 45, { label: feedback.r });
  } else {
    s.capacitor(230, 45, 365, 45, { label: feedback.c });
  }
  s.dot(230, 100); s.dot(365, 115);

  if (load) {
    s.resistor(385, 115, 385, 172, { label: load, side: -1, clear: 10 });
    s.ground(385, 172);
    s.dot(385, 115);
  }
}

// Passive RC low-pass with a load resistor across the capacitor.
function passiveFigure(svg, r, c, load) {
  svg.textContent = '';
  const s = schematic(svg);
  s.terminal(40, 50);
  s.text(40, 38, 'vi', 'middle');
  s.resistor(44, 50, 200, 50, { label: r });
  s.wire([[200, 50], [396, 50]]);
  s.terminal(400, 50);
  s.text(400, 38, 'vo', 'middle');
  s.capacitor(220, 50, 220, 130, { label: c });
  s.resistor(340, 50, 340, 130, { label: load });
  s.wire([[40, 130], [400, 130]]);
  s.terminal(40, 130);
  s.ground(280, 130);
  s.dot(220, 50); s.dot(340, 50); s.dot(220, 130); s.dot(340, 130); s.dot(280, 130);
}

// A high-pass stage above a low-pass stage.
function bandPassFigure(svg, hp, lp) {
  stage(svg, { input: { r: hp.ri, c: hp.c }, feedback: { r: hp.rf }, from: 'vi', to: 'x' });
  stage(svg, { input: { r: lp.ri }, feedback: { r: lp.rf, c: lp.c }, from: 'x', to: 'vo', dy: 175 });
}

// All the schematics that do not change.
function drawSchematics() {
  stage($('schZ'), { input: { z: 'Zi' }, feedback: { z: 'Zf' }, from: 'vs' });
  stage($('schEx1'), { input: { r: '5.11 kΩ' }, feedback: { r: '20.0 kΩ', c: '3.3 nF' } });
  passiveFigure($('schEx2'), '10.0 kΩ', '15 nF', '4.99 kΩ');
  stage($('schLP'), { input: { r: 'Ri' }, feedback: { r: 'Rf', c: 'C' } });
  stage($('schHP'), { input: { r: 'Ri', c: 'C' }, feedback: { r: 'Rf' } });
  stage($('schEx3'), { input: { r: '4.53 kΩ' }, feedback: { r: '22.6 kΩ', c: '4.7 nF' } });
  stage($('schEx4'), { input: { r: '11.3 kΩ', c: '47 nF' }, feedback: { r: '113 kΩ' } });
  bandPassFigure($('schBP'), { ri: 'R1', c: 'C1', rf: 'R1f' }, { ri: 'R2', c: 'C2', rf: 'R2f' });
  bandPassFigure($('schEx5'), { ri: '7.87 kΩ', c: '100 nF', rf: '7.87 kΩ' }, { ri: '4.99 kΩ', c: '1 nF', rf: '20.0 kΩ' });
  stage($('schInt'), { input: { r: 'R' }, feedback: { r: 'Rf', c: 'C' }, from: 'vin', to: 'vout' });
  stage($('schEx6'), { input: { r: '10.0 kΩ' }, feedback: { r: '220 kΩ', c: '22 nF' } });
  stage($('schDif'), { input: { r: 'R1', c: 'C' }, feedback: { r: 'R' }, from: 'vin', to: 'vout' });
  stage($('schEx7'), { input: { r: '1.50 kΩ', c: '10 nF' }, feedback: { r: '15.0 kΩ' } });
  stage($('schEx8'), { input: { r: '7.87 kΩ' }, feedback: { r: '7.87 kΩ', c: '10 nF' } });
}

/* ───────── figure: load on a passive and an active low-pass ───────── */

function loadFigure() {
  const R = 10e3, C = 15e-9;
  stage($('loadSch2'), { input: { r: '10.0 kΩ' }, feedback: { r: '10.0 kΩ', c: '15 nF' }, load: 'RL' });
  passiveFigure($('loadSch'), '10.0 kΩ', '15 nF', 'RL');

  // Redraw the plot and numbers for load resistance RL.
  function draw(raw) {
    const RL = nearestE96(raw);
    const passband = RL / (R + RL);
    const fPassive = 1 / (2 * Math.PI * parallel(zR(R), zR(RL)).re * C);
    const fActive = 1 / (2 * Math.PI * R * C);
    const passive = (f) => dB(passband / Math.hypot(1, f / fPassive));
    const active = (f) => dB(1 / Math.hypot(1, f / fActive));
    plot($('loadPlot'), {
      x: { min: 10, max: 1e6, log: true, label: 'frequency (Hz)' },
      y: { min: -80, max: 10, label: 'gain (dB)' },
      legend: 'bl',
      series: [
        { points: sample(active, 10, 1e6, 300, true), label: 'active', color: OUTPUT_COLOR },
        { points: sample(passive, 10, 1e6, 300, true), label: 'passive', color: '#b33366', dash: '7 4' },
      ],
    });
    $('loadOut').innerHTML = rows([
      ['Passive: passband gain', `${plain(passband)} (${dB(passband).toFixed(1)} dB)`],
      ['Passive: cutoff', formatEng(fPassive, 'Hz', 4)],
      ['Active: passband gain', '1 (0.0 dB), inverted'],
      ['Active: cutoff', formatEng(fActive, 'Hz', 4)],
      ['Op amp output current at 1 V peak', formatEng(1 / RL + 1 / R, 'A') + ' peak'],
    ]);
  }

  slider($('loadSliders'), { label: 'Load R<sub>L</sub>', min: 100, max: 1e6, value: 1e5, step: 0.001, log: true,
    format: (v) => formatEng(nearestE96(v), 'Ω') }, draw);
}

/* ───────── figure: active low-pass ───────── */

function lowPassFigure() {
  const state = { Ri: 2e3, Rf: 20e3, C: 4.7e-9 };
  let ready = false;

  // Redraw from the three part values.
  function draw() {
    if (!ready) return;
    const { Ri, Rf, C } = state;
    const K = Rf / Ri, fc = 1 / (2 * Math.PI * Rf * C);
    const mag = (f) => dB(K / Math.hypot(1, f / fc));
    plot($('lpPlot'), {
      x: { min: Math.min(10, fc / 10), max: 1e7, log: true, label: 'frequency (Hz)' },
      y: { min: -60, max: 60, label: 'gain (dB)' },
      series: [{ points: sample(mag, Math.min(10, fc / 10), 1e7, 400, true) }],
      hlines: [{ y: dB(K), label: 'passband' }],
      vlines: fc <= 1e7 ? [{ x: fc, color: '#6446b9', label: 'fc' }] : [],
      marks: fc <= 1e7 ? [{ x: fc, y: dB(K / Math.SQRT2) }] : [],
    });
    $('lpOut').innerHTML = rows([
      ['Passband gain K = R<sub>f</sub>/R<sub>i</sub>', `${plain(K)} (${dB(K).toFixed(1)} dB)`],
      ['Cutoff f<sub>c</sub> = 1/(2πR<sub>f</sub>C)', formatEng(fc, 'Hz', 4)],
      ['Gain at f<sub>c</sub>', plain(K / Math.SQRT2)],
      ['Frequency of unity gain', K > 1 ? formatEng(fc * Math.sqrt(K * K - 1), 'Hz', 4) : 'none: gain is at most ' + plain(K)],
    ]);
  }

  const resistor = (v) => formatEng(nearestE96(v), 'Ω');
  slider($('lpSliders'), { label: 'R<sub>i</sub>', min: 1e3, max: 1e5, value: state.Ri, step: 0.001, log: true, format: resistor },
    (v) => { state.Ri = nearestE96(v); draw(); });
  slider($('lpSliders'), { label: 'R<sub>f</sub>', min: 1e3, max: 1e6, value: state.Rf, step: 0.001, log: true, format: resistor },
    (v) => { state.Rf = nearestE96(v); draw(); });
  slider($('lpSliders'), { label: 'C', min: 1e-10, max: 1e-6, value: state.C, step: 0.001, log: true,
    format: (v) => formatEng(nearestE12(v), 'F', 2) }, (v) => { state.C = nearestE12(v); draw(); });
  ready = true;
  draw();
}

/* ───────── figure: band-pass cascade ───────── */

function bandPassResponse() {
  const state = { f1: 100, f2: 10000 };
  let ready = false;

  // Magnitudes of the two unity-gain stages and their product.
  function draw() {
    if (!ready) return;
    const { f1, f2 } = state;
    const high = (f) => (f / f1) / Math.hypot(1, f / f1);
    const low = (f) => 1 / Math.hypot(1, f / f2);
    const fo = Math.sqrt(f1 * f2), beta = f1 + f2;
    const peak = f2 / beta;
    const half = Math.sqrt(beta * beta / 4 + fo * fo);
    const lower = half - beta / 2, upper = half + beta / 2;
    plot($('bpPlot'), {
      x: { min: 1, max: 1e7, log: true, label: 'frequency (Hz)' },
      y: { min: -50, max: 10, label: 'gain (dB)' },
      legend: 'bl',
      series: [
        { points: sample((f) => dB(high(f)), 1, 1e7, 400, true), label: 'high-pass', dash: '6 4', color: INPUT_COLOR },
        { points: sample((f) => dB(low(f)), 1, 1e7, 400, true), label: 'low-pass', dash: '2 3', color: '#217a4e' },
        { points: sample((f) => dB(high(f) * low(f)), 1, 1e7, 400, true), label: 'cascade', color: OUTPUT_COLOR },
      ],
      marks: [lower, upper].map((f) => ({ x: f, y: dB(high(f) * low(f)) })),
    });
    $('bpOut').innerHTML = rows([
      ['Center f<sub>o</sub>', formatEng(fo, 'Hz', 4)],
      ['Peak gain', `${plain(peak)} (${dB(peak).toFixed(1)} dB)`],
      ['Half-power frequencies', `${formatEng(lower, 'Hz')} and ${formatEng(upper, 'Hz')}`],
      ['Bandwidth β', formatEng(beta, 'Hz')],
      ['Q = f<sub>o</sub>/β', plain(fo / beta)],
    ]);
  }

  const hertz = (v) => formatEng(v, 'Hz');
  slider($('bpSliders'), { label: 'High-pass f<sub>1</sub>', min: 10, max: 1e4, value: state.f1, step: 0.01, log: true, format: hertz },
    (v) => { state.f1 = v; draw(); });
  slider($('bpSliders'), { label: 'Low-pass f<sub>2</sub>', min: 100, max: 1e5, value: state.f2, step: 0.01, log: true, format: hertz },
    (v) => { state.f2 = v; draw(); });
  ready = true;
  draw();
}

/* ───────── input waveforms ───────── */

// Value at time t of a wave of amplitude 1 and frequency f. All three start their positive half at t = 0.
function wave(shape, f, t) {
  const q = f * t - Math.floor(f * t);
  if (shape === 'sine') return Math.sin(2 * Math.PI * q);
  if (shape === 'square') return q < 0.5 ? 1 : -1;
  if (q < 0.25) return 4 * q;
  if (q < 0.75) return 2 - 4 * q;
  return 4 * q - 4;
}

/* ───────── figure: integrator ───────── */

const INT_R = 10e3, INT_C = 22e-9, INT_AMP = 1;

// Advance the output by one step h with constant input u. Without Rf the capacitor integrates;
// with Rf the output relaxes toward -(Rf/R) u. The step is exact for a constant input.
function integratorStep(vo, u, h, Rf) {
  if (!Rf) return vo - u * h / (INT_R * INT_C);
  const final = -(Rf / INT_R) * u;
  return final + (vo - final) * Math.exp(-h / (Rf * INT_C));
}

// Starting output that makes the response to the alternating part periodic (centred) from t = 0.
function centredStart(shape, f, Rf) {
  const N = 2000, h = 1 / f / N;
  let vo = 0, sum = 0;
  for (let i = 0; i < N; i++) {
    vo = integratorStep(vo, INT_AMP * wave(shape, f, (i + 0.5) * h), h, Rf);
    sum += vo;
  }
  if (!Rf) return -sum / N;                              // ideal: remove the mean
  return vo / -Math.expm1(-1 / f / (Rf * INT_C));        // lossy: end = start * e^(-T/tau) + end from zero
}

// Time response over `span` seconds, with input offset `offset` volts. The output is held at the swing limit.
function integratorRun(shape, f, offset, Rf, span) {
  const perPeriod = 200;
  const steps = Math.min(40000, Math.max(2000, Math.ceil(span * f * perPeriod)));
  const h = span / steps;
  let vo = centredStart(shape, f, Rf);
  const input = [], output = [[0, vo]];
  let reached = null;
  for (let i = 0; i < steps; i++) {
    const u = INT_AMP * wave(shape, f, (i + 0.5) * h) + offset;
    input.push([(i + 0.5) * h * 1000, u]);
    vo = integratorStep(vo, u, h, Rf);
    if (Math.abs(vo) >= SWING) {
      vo = Math.sign(vo) * SWING;
      if (reached === null) reached = (i + 1) * h;
    }
    output.push([(i + 1) * h * 1000, vo]);
  }
  return { input, output, reached };
}

function integratorFigure() {
  const state = { f: 1000, offset: 0, Rf: 220e3 };
  let ready = false;

  // Run the model and redraw.
  function draw() {
    if (!ready) return;
    const shape = $('intShape').value, span = Number($('intSpan').value);
    const leak = $('intLeak').checked;
    const Rf = leak ? state.Rf : 0;
    const run = integratorRun(shape, state.f, state.offset, Rf, span);
    const largest = Math.max(1.2, ...run.output.map((p) => Math.abs(p[1])));
    const top = Math.min(12, Math.ceil(largest * 1.25));
    plot($('intPlot'), {
      x: { min: 0, max: span * 1000, label: 'time (ms)', eng: false },
      y: { min: -top, max: top, label: 'voltage (V)' },
      legend: state.offset > 0 ? 'tr' : 'br',
      series: [
        { points: run.input, label: 'input', color: INPUT_COLOR, width: 1.2 },
        { points: run.output, label: 'output', color: OUTPUT_COLOR, width: 1.8 },
      ],
    });
    const list = [['Ideal gain at f, 1/(2πfRC)', plain(1 / (2 * Math.PI * state.f * INT_R * INT_C))]];
    if (leak) {
      const fc = 1 / (2 * Math.PI * Rf * INT_C);
      list.push(['Corner f<sub>c</sub> = 1/(2πR<sub>f</sub>C)', formatEng(fc, 'Hz')],
        ['f / f<sub>c</sub>', plain(state.f / fc)],
        ['Output offset it settles to', formatEng(-(Rf / INT_R) * state.offset, 'V')]);
    } else {
      list.push(['Drift rate, −offset/(RC)', formatEng(-state.offset / (INT_R * INT_C), 'V/s')]);
    }
    list.push(['Output limit reached', run.reached === null ? 'not in the time shown' : 'after ' + formatEng(run.reached, 's')]);
    $('intOut').innerHTML = rows(list);
  }

  slider($('intSliders'), { label: 'Frequency f', min: 200, max: 1e4, value: state.f, step: 'any', log: true,
    format: (v) => formatEng(v, 'Hz') }, (v) => { state.f = v; draw(); });
  slider($('intSliders'), { label: 'Input offset', min: -100, max: 100, value: 0, step: 5, format: (v) => v + ' mV' },
    (v) => { state.offset = v / 1000; draw(); });
  slider($('intSliders'), { label: 'R<sub>f</sub> (when present)', min: 22e3, max: 1e6, value: state.Rf, step: 0.001, log: true,
    format: (v) => formatEng(nearestE96(v), 'Ω') }, (v) => { state.Rf = nearestE96(v); draw(); });
  for (const id of ['intShape', 'intSpan', 'intLeak']) $(id).addEventListener('change', draw);
  ready = true;
  draw();
}

/* ───────── figure: differentiator ───────── */

const DIF_R = 15e3, DIF_C = 10e-9, DIF_F = 500, DIF_AMP = 1;
// noise: [frequency in Hz, share of the noise amplitude, phase in radians]
const NOISE = [[31300, 0.4, 0.3], [57900, 0.35, 2.1], [83700, 0.25, 4.0]];

// H(j 2 pi f) = -R / (R1 + 1/(j 2 pi f C)).
function differentiatorGain(R1, f) {
  return mul(cx(-1), div(zR(DIF_R), add(zR(R1), zC(DIF_C, f))));
}

// Steady-state output for the clean triangle: a square wave of level -RC * slope, smoothed with tau = R1 C.
function differentiatorSignal(R1, t) {
  const T = 1 / DIF_F, half = T / 2;
  // the triangle rises from -A to +A between t = -T/4 and +T/4
  let s = (t + T / 4) % T;
  if (s < 0) s += T;
  const sign = s < half ? 1 : -1;
  const level = -DIF_R * DIF_C * 4 * DIF_AMP * DIF_F;
  const tau = R1 * DIF_C;
  if (tau === 0) return sign * level;
  const start = level * Math.tanh(half / (2 * tau));       // size of the output at the start of a half period
  const since = s % half;
  return sign * (level - (level + start) * Math.exp(-since / tau));
}

function differentiatorFigure() {
  const state = { noise: 0.005, R1: 0 };
  let ready = false;

  // Noise at the input and at the output at time t.
  function noiseIn(t) {
    return NOISE.reduce((sum, [f, share, ph]) => sum + state.noise * share * Math.sin(2 * Math.PI * f * t + ph), 0);
  }
  function noiseOut(t) {
    return NOISE.reduce((sum, [f, share, ph]) => {
      const H = differentiatorGain(state.R1, f);
      return sum + state.noise * share * abs(H) * Math.sin(2 * Math.PI * f * t + ph + angle(H) * Math.PI / 180);
    }, 0);
  }

  // Redraw two periods of the input and output.
  function draw() {
    if (!ready) return;
    const span = 2 / DIF_F;
    const input = sample((ms) => DIF_AMP * wave('triangle', DIF_F, ms / 1000) + noiseIn(ms / 1000), 0, span * 1000, 3000);
    const output = sample((ms) => differentiatorSignal(state.R1, ms / 1000) + noiseOut(ms / 1000), 0, span * 1000, 3000);
    const noiseSamples = sample(noiseOut, 0, span, 3000).map((p) => Math.abs(p[1]));
    const noisePeak = Math.max(...noiseSamples);
    const largest = Math.max(1, ...output.map((p) => Math.abs(p[1])));
    const top = Math.ceil(largest * 1.5 * 2) / 2;
    plot($('difPlot'), {
      x: { min: 0, max: span * 1000, label: 'time (ms)', eng: false },
      y: { min: -top, max: top, label: 'voltage (V)' },
      series: [
        { points: input, label: 'input', color: INPUT_COLOR, width: 1.4 },
        { points: output, label: 'output', color: OUTPUT_COLOR, width: 1.4 },
      ],
    });
    $('difOut').innerHTML = rows([
      ['Output level of an ideal circuit, 4V<sub>m</sub>fRC', '±' + formatEng(DIF_R * DIF_C * 4 * DIF_AMP * DIF_F, 'V')],
      ['Corner f<sub>c</sub> = 1/(2πR<sub>1</sub>C)', state.R1 ? formatEng(1 / (2 * Math.PI * state.R1 * DIF_C), 'Hz') : 'none (R<sub>1</sub> = 0)'],
      ['Gain at 57.9 kHz', plain(abs(differentiatorGain(state.R1, 57900)))],
      ['Largest noise at the output', formatEng(noisePeak, 'V')],
    ]);
  }

  slider($('difSliders'), { label: 'Noise amplitude', min: 0, max: 20, value: 5, step: 1, format: (v) => v + ' mV' },
    (v) => { state.noise = v / 1000; draw(); });
  slider($('difSliders'), { label: 'Series R<sub>1</sub>', min: 0, max: 10000, value: 0, step: 100,
    format: (v) => formatEng(v, 'Ω') }, (v) => { state.R1 = v; draw(); });
  ready = true;
  draw();
}

/* ───────── figure: gain-bandwidth ───────── */

const A0 = 1e5;   // open-loop DC gain of the simulated op amp

// Open-loop gain with one pole at fT / A0.
function openLoop(fT, f) {
  return div(cx(A0), cx(1, f * A0 / fT));
}

function bandwidthFigure() {
  const state = { K: 20, fc: 2e5, fT: 1e6 };
  let ready = false;

  // Redraw the open-loop, ideal and actual magnitude curves.
  function draw() {
    if (!ready) return;
    const { K, fc, fT } = state;
    const ratio = (f) => div(cx(K), cx(1, f / fc));        // Zf / Zi
    const actual = (f) => {
      const z = ratio(f);
      return abs(div(z, add(cx(1), div(add(cx(1), z), openLoop(fT, f)))));
    };
    const ideal = (f) => abs(ratio(f));
    const cutoff = fallingCrossing(actual, actual(0.01) / Math.SQRT2, 0.01, 1e9);
    plot($('gbPlot'), {
      x: { min: 10, max: 1e7, log: true, label: 'frequency (Hz)' },
      y: { min: -40, max: 110, label: 'gain (dB)' },
      series: [
        { points: sample((f) => dB(abs(openLoop(fT, f))), 10, 1e7, 400, true), label: 'open loop', color: '#b33366', dash: '2 3' },
        { points: sample((f) => dB(ideal(f)), 10, 1e7, 400, true), label: 'ideal', color: REF_COLOR, dash: '7 4' },
        { points: sample((f) => dB(actual(f)), 10, 1e7, 400, true), label: 'actual', color: OUTPUT_COLOR },
      ],
      marks: [{ x: cutoff, y: dB(actual(cutoff)) }],
    });
    $('gbOut').innerHTML = rows([
      ['Design cutoff f<sub>c</sub>', formatEng(fc, 'Hz')],
      ['Op amp limit f<sub>T</sub>/(1 + K)', formatEng(fT / (1 + K), 'Hz')],
      ['Actual cutoff (−3 dB)', formatEng(cutoff, 'Hz')],
    ]);
  }

  slider($('gbSliders'), { label: 'Gain K', min: 1, max: 1000, value: state.K, step: 0.001, log: true, format: (v) => plain(v) },
    (v) => { state.K = v; draw(); });
  slider($('gbSliders'), { label: 'Design f<sub>c</sub>', min: 100, max: 1e6, value: state.fc, step: 0.001, log: true,
    format: (v) => formatEng(v, 'Hz') }, (v) => { state.fc = v; draw(); });
  slider($('gbSliders'), { label: 'Op amp f<sub>T</sub>', min: 3e5, max: 1e7, value: state.fT, step: 0.001, log: true,
    format: (v) => formatEng(v, 'Hz') }, (v) => { state.fT = v; draw(); });
  ready = true;
  draw();
}

/* ───────── start ───────── */

drawSchematics();
loadFigure();
lowPassFigure();
bandPassResponse();
integratorFigure();
differentiatorFigure();
bandwidthFigure();
initChapter('active-filters');
