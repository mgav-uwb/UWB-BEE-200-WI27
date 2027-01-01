// B EE 200 course text, chapter "Thevenin and Norton Equivalents": figures and interactive figures.
import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';
import { plot, sample } from '../lib/plot.js';
import { initChapter } from '../lib/book.js';

const BLUE = '#2a62a8', RED = '#b33366', GREEN = '#217a4e', ORANGE = '#b8521c', GRAY = '#9a9aa5';
const NARROW = window.innerWidth < 560;

/* ───────── shared helpers ───────── */

// Four significant digits with a unit prefix.
function eng(value, unit) {
  return formatEng(Math.abs(value) < 1e-12 ? 0 : value, unit, 4).trim();
}

// Turn "R_Th" inside SVG text into R with a lowered "Th". A suffix runs to the next space or "=".
function subscripts(svg) {
  svg.querySelectorAll('text').forEach((node) => {
    const text = node.textContent;
    if (!text.includes('_')) return;
    node.textContent = '';
    let lowered = false;
    text.split(/_([A-Za-z0-9]+)/).forEach((piece, i) => {
      if (!piece) return;
      const attrs = {};
      if (i % 2 === 1) { attrs.dy = 3; attrs['font-size'] = '75%'; lowered = true; }
      else if (lowered) { attrs.dy = -3; lowered = false; }
      svgEl('tspan', attrs, node, piece);
    });
  });
}

// Fill a <dl class="readout"> from [name, value] rows.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
}

// Give a plot's svg a smaller coordinate box on a phone, so that its labels stay readable.
function plotBox(id) {
  const svg = $(id);
  svg.setAttribute('viewBox', NARROW ? '0 0 340 270' : '0 0 520 300');
  return svg;
}

// A resistance in parallel with another.
function par(a, b) {
  return a * b / (a + b);
}

/* ───────── the running circuit: 12 V, 2.2 kΩ, 4.7 kΩ, 680 Ω ───────── */

const RUN = { Vs: 12, R1: 2200, R2: 4700, R3: 680 };
RUN.Voc = RUN.Vs * RUN.R2 / (RUN.R1 + RUN.R2);
RUN.Rth = par(RUN.R1, RUN.R2) + RUN.R3;
RUN.Isc = RUN.Voc / RUN.Rth;

// Draw the running circuit with terminals a and b at x = 310. `load` adds a load resistor with that label.
function drawRunning(svg, load, sourceOff) {
  svg.textContent = '';
  svg.setAttribute('viewBox', load ? '-8 0 456 210' : '-8 0 368 210');
  const s = schematic(svg);
  if (sourceOff) s.wire([[50, 180], [50, 60]]);
  else s.vsource(50, 180, 50, 60, { label: '12 V', side: -1 });
  s.resistor(50, 60, 180, 60, { label: 'R1', value: '2.2 kΩ' });
  s.resistor(180, 60, 180, 180, { label: 'R2', value: '4.7 kΩ', side: -1 });
  s.resistor(180, 60, 300, 60, { label: 'R3', value: '680 Ω' });
  s.dot(180, 60);
  s.dot(180, 180);
  s.wire([[50, 180], [310, 180]]);
  s.wire([[300, 60], [310, 60]]);
  s.terminal(310, 60);
  s.terminal(310, 180);
  s.text(310, 48, 'a', 'middle');
  s.text(310, 202, 'b', 'middle');
  s.ground(115, 180);
  s.dot(115, 180);
  if (load) {
    s.wire([[314, 60], [370, 60]]);
    s.wire([[314, 180], [370, 180]]);
    s.resistor(370, 60, 370, 180, { label: 'R_L', value: load, side: 1 });
    s.arrow(320, 47, 358, 47, { label: 'i' });
    s.vlabel(332, 82, 332, 158, 'v');
  }
  subscripts(svg);
}

/* ───────── section 1: the terminal line ───────── */

// Interactive figure: vary the load of the running circuit and watch the operating point.
function terminalLineFigure() {
  const visited = [];
  slider($('tlSlider'), { label: 'Load R<sub>L</sub>', min: 10, max: 1e6, value: 2200, log: true, format: (v) => eng(v, 'Ω') }, (RL) => {
    const i = RUN.Voc / (RUN.Rth + RL);
    const v = i * RL;
    visited.push([v, i * 1000]);
    if (visited.length > 60) visited.shift();
    drawRunning($('tlCircuit'), eng(RL, 'Ω'));
    const trail = visited.map(([x, y]) => ({ x, y, color: '#e0a8c0' }));
    plot(plotBox('tlPlot'), {
      x: { min: 0, max: 10, label: 'terminal voltage v (V)' },
      y: { min: 0, max: 4.5, label: 'terminal current i (mA)' },
      series: [{ points: [[0, RUN.Isc * 1000], [RUN.Voc, 0]], color: BLUE, label: 'source line' },
        { points: [[0, 0], [v * 1.5, i * 1500]], color: ORANGE, dash: '5 4', label: 'load line' }],
      marks: [...trail, { x: 0, y: RUN.Isc * 1000, color: BLUE }, { x: RUN.Voc, y: 0, color: BLUE }, { x: v, y: i * 1000 }],
    });
    readout('tlOut', [['v', eng(v, 'V')], ['i', eng(i, 'A')], ['p = v i in the load', eng(v * i, 'W')]]);
  });
}

// Current of the model light-emitting diode at voltage v: an exponential with 10 mA at 2.0 V.
const LED_NVT = 2 * 0.02585;
const LED_IS = 0.010 / Math.expm1(2.0 / LED_NVT);
function ledCurrent(v) {
  return LED_IS * Math.expm1(v / LED_NVT);
}

// Voltage at which the source line meets the load curve, found by bisection.
function operatingVoltage(loadCurrent, Voc, Rth) {
  let low = 0, high = Voc;
  for (let k = 0; k < 60; k++) {
    const mid = (low + high) / 2;
    if ((Voc - mid) / Rth > loadCurrent(mid)) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

// Interactive figure: the load line construction with a resistor or a light-emitting diode.
function loadLineFigure() {
  const state = { Voc: 6, Rth: 680, RL: 1000, type: 'led' };
  function draw() {
    const current = state.type === 'led' ? ledCurrent : (v) => v / state.RL;
    const v = operatingVoltage(current, state.Voc, state.Rth);
    const i = (state.Voc - v) / state.Rth;
    const yMax = Math.min(40, Math.max(2, 1.25 * state.Voc / state.Rth * 1000));
    // sample the load only up to just above the top of the plot
    const curve = sample((x) => current(x) * 1000, 0, 12, 600).filter(([, y]) => y <= yMax * 1.3);
    plot(plotBox('llPlot'), {
      x: { min: 0, max: 12, label: 'voltage v (V)' },
      y: { min: 0, max: yMax, label: 'current i (mA)' },
      series: [{ points: [[0, state.Voc / state.Rth * 1000], [state.Voc, 0]], color: BLUE, label: 'source line' },
        { points: curve, color: ORANGE, label: state.type === 'led' ? 'LED' : 'resistor' }],
      marks: [{ x: v, y: i * 1000 }],
    });
    readout('llOut', [['Operating point v', eng(v, 'V')], ['Operating point i', eng(i, 'A')],
      ['Power in the load', eng(v * i, 'W')], ['Short-circuit current', eng(state.Voc / state.Rth, 'A')]]);
  }
  slider($('llSliders'), { label: 'V<sub>Th</sub>', min: 1, max: 12, value: state.Voc, step: 0.1, format: (v) => v.toFixed(1) + ' V' },
    (v) => { state.Voc = v; draw(); });
  slider($('llSliders'), { label: 'R<sub>Th</sub>', min: 100, max: 10000, value: state.Rth, log: true, format: (v) => eng(v, 'Ω') },
    (v) => { state.Rth = v; draw(); });
  const load = slider($('llSliders'), { label: 'Load R<sub>L</sub>', min: 100, max: 10000, value: state.RL, log: true, format: (v) => eng(v, 'Ω') },
    (v) => { state.RL = v; draw(); });
  // The load resistor slider does nothing while the LED is the load.
  function chooseLoad() {
    state.type = $('llType').value;
    load.input.disabled = state.type === 'led';
    draw();
  }
  $('llType').addEventListener('change', chooseLoad);
  chooseLoad();
}

/* ───────── section 2: the two equivalents ───────── */

// Static figure: the Thevenin and Norton forms side by side.
function equivalentsFigure() {
  const t = $('eqThev');
  let s = schematic(t);
  s.vsource(60, 170, 60, 60, { label: 'V_Th', side: -1 });
  s.resistor(60, 60, 200, 60, { label: 'R_Th' });
  s.wire([[200, 60], [236, 60]]);
  s.wire([[60, 170], [236, 170]]);
  s.terminal(240, 60);
  s.terminal(240, 170);
  s.text(255, 65, 'a');
  s.text(255, 175, 'b');
  s.text(140, 198, 'Thevenin', 'middle');
  subscripts(t);
  const n = $('eqNort');
  s = schematic(n);
  s.isource(60, 170, 60, 60, { label: 'I_N', side: -1 });
  s.resistor(160, 60, 160, 170, { label: 'R_Th' });
  s.wire([[60, 60], [236, 60]]);
  s.wire([[60, 170], [236, 170]]);
  s.dot(160, 60);
  s.dot(160, 170);
  s.terminal(240, 60);
  s.terminal(240, 170);
  s.text(255, 65, 'a');
  s.text(255, 175, 'b');
  s.text(140, 198, 'Norton', 'middle');
  subscripts(n);
}

/* ───────── section 3: finding the resistance ───────── */

// Static figure of the example with a voltage source and a current source.
function twoSourceFigure() {
  const svg = $('twoSrc');
  const s = schematic(svg);
  s.vsource(50, 180, 50, 60, { label: '15 V', side: -1 });
  s.resistor(50, 60, 160, 60, { label: 'R1', value: '3.3 kΩ' });
  s.isource(160, 180, 160, 60, { label: '2 mA', side: -1 });
  s.wire([[160, 60], [250, 60]]);
  s.resistor(250, 60, 250, 180, { label: 'R2', value: '6.8 kΩ' });
  s.resistor(250, 60, 380, 60, { label: 'R3', value: '1.2 kΩ' });
  s.wire([[50, 180], [380, 180]]);
  s.dot(160, 60); s.dot(250, 60); s.dot(160, 180); s.dot(250, 180);
  s.terminal(384, 60);
  s.terminal(384, 180);
  s.text(394, 65, 'a');
  s.text(394, 185, 'b');
  s.text(205, 48, 'x', 'middle');
  s.ground(105, 180);
  s.dot(105, 180);
}

// The circuit with a dependent current source. `test` replaces the 5 V source by a wire and adds a test source.
function drawDependent(svg, test) {
  const s = schematic(svg);
  if (test) s.wire([[50, 180], [50, 70]]);
  else s.vsource(50, 180, 50, 70, { label: '5 V', side: -1 });
  s.resistor(50, 70, 170, 70, { label: 'R1', value: '12 kΩ' });
  s.arrow(60, 90, 100, 90, { label: 'i_x', side: -1 });
  s.idep(170, 180, 170, 70, { label: '99 i_x', side: -1 });
  s.wire([[170, 70], [300, 70]]);
  s.resistor(250, 70, 250, 180, { label: 'R2', value: '2.2 kΩ', side: -1 });
  s.wire([[50, 180], [300, 180]]);
  s.dot(170, 70); s.dot(250, 70); s.dot(170, 180); s.dot(250, 180);
  s.ground(110, 180);
  s.dot(110, 180);
  if (test) {
    s.wire([[300, 70], [340, 70]]);
    s.wire([[300, 180], [340, 180]]);
    s.vsource(340, 180, 340, 70, { label: 'v_t', side: 1 });
    s.arrow(336, 55, 296, 55, { label: 'i_t', side: -1 });
    s.dot(300, 70); s.dot(300, 180);
    s.text(300, 98, 'a', 'middle');
    s.text(300, 170, 'b', 'middle');
  } else {
    s.terminal(304, 70);
    s.terminal(304, 180);
    s.text(316, 75, 'a');
    s.text(316, 185, 'b');
  }
  subscripts(svg);
}

/* ───────── section 4: the source-transformation stepper ───────── */

const LADDER = { V: 18, R1: 3300, R2: 6800, R3: 1800, I2: 0.002, R4: 10000, R5: 2700 };

// Every form of the ladder, each with the move that produced it and the parts the next move changes.
// src: the leftmost source with its resistor (form 'T' series voltage source, 'N' parallel current source).
// rest: the elements to its right, in order. hi: which parts are marked ('src' or indexes into rest).
function ladderSteps() {
  const L = LADDER;
  const I1 = L.V / L.R1;
  const R12 = par(L.R1, L.R2);
  const V12 = I1 * R12;
  const R123 = R12 + L.R3;
  const I12 = V12 / R123;
  const Ia = I12 + L.I2;
  const Rp = par(R123, L.R4);
  const Va = Ia * Rp;
  const Rth = Rp + L.R5;
  const shunt = (r) => ({ kind: 'shunt', r });
  const series = (r) => ({ kind: 'series', r });
  const inject = { kind: 'inject', i: L.I2 };
  const tail = [inject, shunt(L.R4), series(L.R5)];
  const full = [shunt(L.R2), series(L.R3), ...tail];
  const T = (v, r) => ({ form: 'T', v, r });
  const N = (i, r) => ({ form: 'N', i, r });
  return [
    { src: T(L.V, L.R1), rest: full, hi: ['src'], text: 'The original circuit. The 18 V source is in series with 3.3 kΩ.' },
    { src: N(I1, L.R1), rest: full, hi: ['src', 0], text: `Transformed to a current source: 18 V / 3.3 kΩ = ${eng(I1, 'A')}, with 3.3 kΩ across it.` },
    { src: N(I1, R12), rest: [series(L.R3), ...tail], hi: ['src'], text: `3.3 kΩ and 6.8 kΩ are now in parallel: ${eng(R12, 'Ω')}.` },
    { src: T(V12, R12), rest: [series(L.R3), ...tail], hi: ['src', 0], text: `Back to a voltage source: ${eng(I1, 'A')} × ${eng(R12, 'Ω')} = ${eng(V12, 'V')}.` },
    { src: T(V12, R123), rest: tail, hi: ['src'], text: `The two series resistances add: ${eng(R123, 'Ω')}.` },
    { src: N(I12, R123), rest: tail, hi: ['src', 0], text: `To a current source again: ${eng(V12, 'V')} / ${eng(R123, 'Ω')} = ${eng(I12, 'A')}.` },
    { src: N(Ia, R123), rest: [shunt(L.R4), series(L.R5)], hi: ['src', 0], text: `Two current sources in parallel, both pointing up, add: ${eng(I12, 'A')} + ${eng(L.I2, 'A')} = ${eng(Ia, 'A')}.` },
    { src: N(Ia, Rp), rest: [series(L.R5)], hi: ['src'], text: `${eng(R123, 'Ω')} in parallel with 10 kΩ is ${eng(Rp, 'Ω')}.` },
    { src: T(Va, Rp), rest: [series(L.R5)], hi: ['src', 0], text: `To a voltage source: ${eng(Ia, 'A')} × ${eng(Rp, 'Ω')} = ${eng(Va, 'V')}.` },
    { src: T(Va, Rth), rest: [], hi: [], text: `The last series resistors add to ${eng(Rth, 'Ω')}. This is the Thevenin equivalent.` },
    { src: N(Va / Rth, Rth), rest: [], hi: [], text: `One more transformation gives the Norton equivalent: ${eng(Va / Rth, 'A')} in parallel with ${eng(Rth, 'Ω')}.` },
  ];
}

// Open-circuit voltage and resistance of one form of the ladder, computed element by element from the left.
function ladderEquivalent(step) {
  let v = step.src.form === 'T' ? step.src.v : step.src.i * step.src.r;
  let r = step.src.r;
  for (const e of step.rest) {
    if (e.kind === 'series') r += e.r;
    else if (e.kind === 'inject') v += e.i * r;
    else { v = v * e.r / (r + e.r); r = par(r, e.r); }
  }
  return { v, r };
}

// Draw one form of the ladder from left to right. The view box fits the width that is used.
function drawLadder(svg, step) {
  svg.textContent = '';
  const s = schematic(svg);
  const top = 70, bottom = 190;
  const ohms = (r) => eng(r, 'Ω').replace(/\.?0+ /, ' ');
  const amps = (i) => formatEng(i, 'A', 3);
  const volts = (v) => formatEng(v, 'V', 3);
  // a pale box behind the parts that the next move changes
  const mark = (x, w) => svgEl('rect', { x, y: top - 45, width: w, height: bottom - top + 55, rx: 8, fill: '#fdeeb5' }, svg);
  const marked = (k) => step.hi.includes(k);
  let x = 85;
  if (step.src.form === 'T') {
    if (marked('src')) mark(12, 176);
    s.vsource(x, bottom, x, top, { label: volts(step.src.v), side: -1, clear: 16 });
    s.resistor(x, top, x + 100, top, { label: ohms(step.src.r) });
    s.wire([[x, bottom], [x + 100, bottom]]);
    x += 100;
  } else {
    if (marked('src')) mark(12, 180);
    s.isource(x, bottom, x, top, { label: amps(step.src.i), side: -1, clear: 16 });
    s.wire([[x, top], [x + 55, top]]);
    s.resistor(x + 55, top, x + 55, bottom, { label: ohms(step.src.r) });
    s.dot(x + 55, top); s.dot(x + 55, bottom);
    s.wire([[x, bottom], [x + 55, bottom]]);
    x += 55;
  }
  step.rest.forEach((e, k) => {
    if (e.kind === 'series') {
      if (marked(k)) mark(x + 8, 84);
      s.resistor(x, top, x + 100, top, { label: ohms(e.r) });
      s.wire([[x, bottom], [x + 100, bottom]]);
      x += 100;
      return;
    }
    // shunt parts sit a fixed distance to the right, leaving room for the label beside them
    const width = e.kind === 'inject' ? 75 : 85;
    if (marked(k)) mark(x + width - 24, e.kind === 'inject' ? 48 : 78);
    s.wire([[x, top], [x + width, top]]);
    s.wire([[x, bottom], [x + width, bottom]]);
    x += width;
    if (e.kind === 'inject') s.isource(x, bottom, x, top, { label: amps(e.i), side: -1, clear: 16 });
    else s.resistor(x, top, x, bottom, { label: ohms(e.r) });
    s.dot(x, top); s.dot(x, bottom);
  });
  s.wire([[x, top], [x + 76, top]]);
  s.wire([[x, bottom], [x + 76, bottom]]);
  s.terminal(x + 80, top);
  s.terminal(x + 80, bottom);
  s.text(x + 80, top - 12, 'a', 'middle');
  s.text(x + 80, bottom + 20, 'b', 'middle');
  const width = x + 95;
  const box = Math.max(width, 440);
  svg.setAttribute('viewBox', `${(width - box) / 2} 15 ${box} 205`);
  svg.style.minWidth = box > 500 ? '500px' : '';
  svg.style.maxWidth = box + 'px';
}

// Interactive figure: walk through the reduction of the ladder one move at a time.
function stepperFigure() {
  const steps = ladderSteps();
  let k = 0;
  function show() {
    drawLadder($('stSvg'), steps[k]);
    const eq = ladderEquivalent(steps[k]);
    $('stText').textContent = `Step ${k} of ${steps.length - 1}. ${steps[k].text}`;
    readout('stOut', [['Open-circuit voltage of this drawing', eng(eq.v, 'V')],
      ['Resistance seen at a, b (sources off)', eng(eq.r, 'Ω')]]);
    $('stBack').disabled = k === 0;
    $('stNext').disabled = k === steps.length - 1;
  }
  $('stBack').addEventListener('click', () => { k = Math.max(0, k - 1); show(); });
  $('stNext').addEventListener('click', () => { k = Math.min(steps.length - 1, k + 1); show(); });
  $('stReset').addEventListener('click', () => { k = 0; show(); });
  show();
}

/* ───────── section 5: two measurements ───────── */

// A small repeatable random generator, so that the spread readout does not flicker.
function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

// The equivalent that follows from two readings (v, i).
function fromTwoReadings(a, b) {
  const Rth = (a.v - b.v) / (b.i - a.i);
  return { Rth, Voc: a.v + Rth * a.i };
}

// One reading of the source with load RL (Infinity: no load). `error` is the fractional voltmeter error.
function reading(source, RL, error) {
  const vTrue = RL === Infinity ? source.Voc : source.Voc * RL / (source.Rth + RL);
  const v = vTrue * (1 + error);
  return { v, i: RL === Infinity ? 0 : v / RL };
}

// Root mean square percent error of R_Th over many repeated pairs of readings.
function spreadOfRth(source, RA, RB, noise) {
  const random = seeded(12345);
  let sum = 0;
  const trials = 2000;
  for (let n = 0; n < trials; n++) {
    const a = reading(source, RA, noise * (2 * random() - 1));
    const b = reading(source, RB, noise * (2 * random() - 1));
    const est = fromTwoReadings(a, b);
    const err = (est.Rth - source.Rth) / source.Rth * 100;
    sum += err * err;
  }
  return Math.sqrt(sum / trials);
}

// Interactive figure: choose two loads, read two noisy voltages, recover the equivalent.
function twoMeasurementFigure() {
  const state = { source: { Voc: 7.4, Rth: 820 }, RA: 3300, RB: 470, noise: 0.005, eA: 0.6, eB: -0.7 };
  function draw() {
    const RA = $('tmOpen').checked ? Infinity : state.RA;
    const a = reading(state.source, RA, state.noise * state.eA);
    const b = reading(state.source, state.RB, state.noise * state.eB);
    const est = fromTwoReadings(a, b);
    const Isc = state.source.Voc / state.source.Rth;
    // two loads within 1% of each other give one point twice, not two points
    const distinct = RA === Infinity || Math.abs(RA - state.RB) > 0.01 * state.RB;
    const usable = distinct && isFinite(est.Rth) && Math.abs(b.i - a.i) > 1e-9;
    const series = [{ points: [[0, Isc * 1000], [state.source.Voc, 0]], color: GRAY, dash: '6 4', label: 'true line' }];
    if (usable) {
      const line = (v) => (est.Voc - v) / est.Rth * 1000;
      series.push({ points: [[0, line(0)], [12, line(12)]], color: BLUE, label: 'recovered' });
    }
    plot(plotBox('tmPlot'), {
      x: { min: 0, max: 12, label: 'voltage v (V)' },
      y: { min: 0, max: Isc * 1350, label: 'current i (mA)' },
      series,
      marks: [{ x: a.v, y: a.i * 1000, label: 'A' }, { x: b.v, y: b.i * 1000, color: GREEN, label: 'B' }],
    });
    const pct = (got, truth) => ((got - truth) / truth * 100).toFixed(2) + '%';
    const spread = distinct ? spreadOfRth(state.source, RA, state.RB, state.noise) : Infinity;
    readout('tmOut', [
      ['Reading A', `${eng(a.v, 'V')} (${RA === Infinity ? 'no load' : 'with ' + eng(RA, 'Ω')})`],
      ['Reading B', `${eng(b.v, 'V')} (with ${eng(state.RB, 'Ω')})`],
      ['Recovered V<sub>Th</sub>', usable ? `${eng(est.Voc, 'V')} (true ${eng(state.source.Voc, 'V')}, error ${pct(est.Voc, state.source.Voc)})` : 'the two loads are too alike to fix a line'],
      ['Recovered R<sub>Th</sub>', usable ? `${eng(est.Rth, 'Ω')} (true ${eng(state.source.Rth, 'Ω')}, error ${pct(est.Rth, state.source.Rth)})` : 'the two loads are too alike to fix a line'],
      ['RMS error of R<sub>Th</sub>, 2000 repeats', isFinite(spread) ? spread.toPrecision(3) + '%' : 'unbounded'],
    ]);
  }
  slider($('tmSliders'), { label: 'Load A', min: 47, max: 100000, value: state.RA, log: true, format: (v) => eng(v, 'Ω') },
    (v) => { state.RA = v; draw(); });
  slider($('tmSliders'), { label: 'Load B', min: 47, max: 100000, value: state.RB, log: true, format: (v) => eng(v, 'Ω') },
    (v) => { state.RB = v; draw(); });
  slider($('tmSliders'), { label: 'Meter error', min: 0, max: 2, value: 0.5, step: 0.05, format: (v) => '±' + v.toFixed(2) + '%' },
    (v) => { state.noise = v / 100; draw(); });
  $('tmOpen').addEventListener('change', draw);
  $('tmAgain').addEventListener('click', () => {
    state.eA = 2 * Math.random() - 1;
    state.eB = 2 * Math.random() - 1;
    draw();
  });
  $('tmNew').addEventListener('click', () => {
    state.source = { Voc: Math.round((3 + 7 * Math.random()) * 10) / 10, Rth: Math.round((200 + 2800 * Math.random()) / 10) * 10 };
    draw();
  });
  draw();
}

/* ───────── section 6: stiff and soft sources ───────── */

// Interactive figure: the same load on two sources with equal open-circuit voltage.
function stiffSoftFigure() {
  const state = { stiff: 10, soft: 10000, RL: 1000 };
  const Voc = 5;
  const loaded = (Rs, RL) => Voc * RL / (Rs + RL);
  function draw() {
    const a = loaded(state.stiff, state.RL), b = loaded(state.soft, state.RL);
    plot(plotBox('ssPlot'), {
      x: { min: 1, max: 1e7, log: true, label: 'load resistance (Ω)' },
      y: { min: 0, max: 5.5, label: 'load voltage (V)' },
      legend: 'br',
      series: [{ points: sample((R) => loaded(state.stiff, R), 1, 1e7, 300, true), color: BLUE, label: 'stiff source' },
        { points: sample((R) => loaded(state.soft, R), 1, 1e7, 300, true), color: ORANGE, label: 'soft source' }],
      vlines: [{ x: state.RL, color: GRAY }],
      marks: [{ x: state.RL, y: a, color: BLUE }, { x: state.RL, y: b, color: ORANGE }],
    });
    const row = (v, Rs) => `${eng(v, 'V')}, ${Number((v / Voc * 100).toPrecision(3))}% of open circuit, ${eng(v / state.RL, 'A')} (R<sub>L</sub>/R<sub>out</sub> = ${Number((state.RL / Rs).toPrecision(3)).toLocaleString('en-US', { maximumSignificantDigits: 3 })})`;
    readout('ssOut', [['Stiff source', row(a, state.stiff)], ['Soft source', row(b, state.soft)]]);
  }
  slider($('ssSliders'), { label: 'Stiff R<sub>out</sub>', min: 1, max: 100, value: state.stiff, log: true, format: (v) => eng(v, 'Ω') },
    (v) => { state.stiff = v; draw(); });
  slider($('ssSliders'), { label: 'Soft R<sub>out</sub>', min: 100, max: 100000, value: state.soft, log: true, format: (v) => eng(v, 'Ω') },
    (v) => { state.soft = v; draw(); });
  slider($('ssSliders'), { label: 'Load R<sub>L</sub>', min: 1, max: 1e7, value: state.RL, log: true, format: (v) => eng(v, 'Ω') },
    (v) => { state.RL = v; draw(); });
}

/* ───────── section 7: maximum power transfer ───────── */

// Interactive figure: load power and efficiency against load resistance.
function maxPowerFigure() {
  const Voc = RUN.Voc, Rth = RUN.Rth;
  const power = (RL) => Voc * Voc * RL / ((Rth + RL) * (Rth + RL));
  const pMax = Voc * Voc / (4 * Rth);
  slider($('mpSlider'), { label: 'Load R<sub>L</sub>', min: 50, max: 100000, value: 470, log: true, format: (v) => eng(v, 'Ω') }, (RL) => {
    const p = power(RL), eta = RL / (RL + Rth);
    plot(plotBox('mpPlot'), {
      x: { min: 50, max: 100000, log: true, label: 'load resistance R_L (Ω)' },
      y: { min: 0, max: 1.4, label: 'fraction' },
      legend: 'tl',
      series: [{ points: sample((R) => power(R) / pMax, 50, 100000, 300, true), color: BLUE, label: 'p / p max' },
        { points: sample((R) => R / (R + Rth), 50, 100000, 300, true), color: ORANGE, label: 'efficiency' }],
      vlines: [{ x: Rth, color: GRAY }],
      marks: [{ x: RL, y: p / pMax, color: BLUE }, { x: RL, y: eta, color: ORANGE }],
    });
    subscripts($('mpPlot'));
    readout('mpOut', [['Load power p', eng(p, 'W')], ['p / p max', (p / pMax * 100).toFixed(1) + '%'],
      ['Efficiency η (eta)', (eta * 100).toFixed(1) + '%'], ['Lost in R<sub>Th</sub>', eng(Voc * Voc * Rth / ((Rth + RL) ** 2), 'W')]]);
  });
}

/* ───────── static figures of the worked examples ───────── */

// Thevenin source of the load-line example with its nonlinear device drawn as a box.
function quadraticFigure() {
  const svg = $('exQuad');
  const s = schematic(svg);
  s.vsource(60, 170, 60, 50, { label: '6 V', side: -1 });
  s.resistor(60, 50, 200, 50, { label: '1 kΩ' });
  s.wire([[200, 50], [260, 50], [260, 85]]);
  svgEl('rect', { x: 240, y: 85, width: 40, height: 50, fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, svg);
  s.text(260, 115, 'N', 'middle');
  s.wire([[260, 135], [260, 170], [60, 170]]);
  s.arrow(205, 38, 245, 38, { label: 'i' });
  s.vlabel(305, 80, 305, 140, 'v');
}

// The current source circuit of the source-transformation example.
function transformFigure() {
  const s = schematic($('exTrans'));
  s.isource(70, 170, 70, 60, { label: '10 mA', side: -1 });
  s.wire([[70, 60], [150, 60]]);
  s.resistor(150, 60, 150, 170, { label: '1.5 kΩ' });
  s.resistor(150, 60, 290, 60, { label: '500 Ω' });
  s.resistor(290, 60, 290, 170, { label: '3 kΩ' });
  s.wire([[70, 170], [290, 170]]);
  s.dot(150, 60);
  s.dot(150, 170);
  s.arrow(358, 95, 358, 135);
  s.text(368, 120, 'i_L');
  subscripts($('exTrans'));
}

// The two-terminal box with a voltmeter and a switched load.
function boxFigure() {
  const svg = $('exBox');
  const s = schematic(svg);
  svgEl('rect', { x: 20, y: 35, width: 100, height: 120, rx: 8, fill: '#f1ede3', stroke: '#26252e', 'stroke-width': 2 }, svg);
  s.text(70, 100, 'unknown', 'middle');
  s.wire([[120, 55], [180, 55]]);
  s.wire([[120, 135], [180, 135]]);
  s.meter(180, 55, 180, 135, 'V');
  s.sw(180, 55, 290, 55, {});
  s.wire([[290, 55], [310, 55]]);
  s.resistor(310, 55, 310, 135, { label: '470 Ω' });
  s.wire([[310, 135], [180, 135]]);
  s.dot(180, 55);
  s.dot(180, 135);
}

// A cell as a source with internal resistance, feeding its load.
function cellFigure() {
  const svg = $('exCell');
  const s = schematic(svg);
  svgEl('rect', { x: 12, y: 18, width: 200, height: 170, rx: 10, fill: 'none', stroke: '#9a9aa5', 'stroke-dasharray': '6 5' }, svg);
  s.vsource(70, 160, 70, 60, { label: '1.580 V', side: 1 });
  s.resistor(70, 60, 190, 60, { label: 'R_out' });
  s.wire([[190, 60], [250, 60]]);
  s.wire([[70, 160], [250, 160]]);
  s.terminal(212, 60);
  s.terminal(212, 160);
  s.resistor(250, 60, 250, 160, { label: '4.7 Ω' });
  subscripts(svg);
}

/* ───────── build the page ───────── */

terminalLineFigure();
loadLineFigure();
equivalentsFigure();
drawRunning($('ex1Circuit'));
drawRunning($('offCircuit'), null, true);
twoSourceFigure();
drawDependent($('depCircuit'), false);
drawDependent($('depTest'), true);
quadraticFigure();
transformFigure();
boxFigure();
cellFigure();
drawRunning($('exMax'), '2.179 kΩ');
stepperFigure();
twoMeasurementFigure();
stiffSoftFigure();
maxPowerFigure();
initChapter('thevenin-and-norton');
