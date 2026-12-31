// B EE 200, Lab 4 companion page: figures and tools that only this page needs.

import { $, svgEl, formatEng, parseEng, markPrediction, selfCheck, slider } from '../../lib/ui.js';
import { cx, add, div, mul, abs, angle, zR, zC, zL } from '../../lib/complex.js';
import { plot, sample } from '../../lib/plot.js';
import { drawScope, triggerTime, steps125 } from '../../lib/scope.js';
import { schematic } from '../../lib/schematic.js';

const V_COLOR = '#2a62a8', I_COLOR = '#b33366';
const RG = 50;          // output resistance of the function generator, ohms
const VS_PEAK = 0.5;    // open-circuit amplitude for the 1 V peak-to-peak setting, volts

// Match the viewBox width of an svg to its width on screen, so text keeps a readable size.
function fitWidth(svg, height, min, max) {
  const width = Math.round(Math.min(max, Math.max(min, svg.clientWidth || max)));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
}

// Fill a <dl> from [term, value] pairs.
function readout(dl, rows) {
  dl.innerHTML = rows.map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join('');
}

// Highlight the button that is the current choice among `buttons`.
function choose(buttons, chosen) {
  buttons.forEach((b) => { b.className = b === chosen ? 'on' : ''; });
}

/* ───────── 1 · phasor and waveform viewer ───────── */

const ELEMENTS = {
  R: { name: 'R', unit: 'Ω', text: '100', z: (value) => zR(value) },
  L: { name: 'L', unit: 'H', text: '10m', z: (value, f) => zL(value, f) },
  C: { name: 'C', unit: 'F', text: '2.2u', z: (value, f) => zC(value, f) },
};
const view = { el: 'C', value: 2.2e-6, f: 1000, deg: 30, playing: false, last: 0 };

// Smallest 1, 2 or 5 times a power of ten that is not below x: the full scale of the current.
function fullScale(x) {
  return steps125(x / 10, x * 10).find((s) => s >= x * 0.999999);
}

// Zero for a cosine that differs from zero only by rounding.
function noDust(c) {
  return Math.abs(c) < 1e-9 ? 0 : c;
}

// An arrow from the center of the phasor diagram, with its letter beside the tip.
function arrow(svg, radius, deg, color, letter, side, width) {
  const a = deg * Math.PI / 180;
  const x = 150 + radius * Math.cos(a), y = 150 - radius * Math.sin(a);
  svgEl('line', { x1: 150, y1: 150, x2: x, y2: y, stroke: color, 'stroke-width': width }, svg);
  const head = (da) => (x - 11 * Math.cos(a + da)) + ',' + (y + 11 * Math.sin(a + da));
  svgEl('path', { d: `M${x},${y} L${head(0.4)} L${head(-0.4)} Z`, fill: color }, svg);
  svgEl('text', { x: x + 12 * Math.cos(a) - side * 11 * Math.sin(a), y: y - 12 * Math.sin(a) - side * 11 * Math.cos(a) + 5,
    fill: color, 'font-size': 15, 'font-weight': 700, 'text-anchor': 'middle' }, svg, letter);
  // shadow on the real axis: the instantaneous value
  svgEl('line', { x1: x, y1: y, x2: x, y2: 150, stroke: color, 'stroke-dasharray': '3 3' }, svg);
  svgEl('circle', { cx: x, cy: 150, r: 4, fill: color }, svg);
}

// Draw both views for the present element, frequency and angle.
function drawViewer() {
  const z = ELEMENTS[view.el].z(view.value, view.f);
  const current = div(cx(1), z);            // the voltage phasor is 1 V at 0 degrees
  const im = abs(current), phase = angle(current);
  const iFull = fullScale(im);
  const T = 1 / view.f;
  const tNow = view.deg / 360 * T;

  const svg = $('phasorSvg');
  svg.textContent = '';
  svgEl('circle', { cx: 150, cy: 150, r: 110, fill: 'none', stroke: '#e3ded4' }, svg);
  svgEl('line', { x1: 15, y1: 150, x2: 285, y2: 150, stroke: '#aaa59a' }, svg);
  svgEl('line', { x1: 150, y1: 15, x2: 150, y2: 285, stroke: '#aaa59a' }, svg);
  svgEl('text', { x: 296, y: 166, 'font-size': 12, fill: '#6a6975', 'text-anchor': 'end' }, svg, 'Re');
  svgEl('text', { x: 156, y: 18, 'font-size': 12, fill: '#6a6975' }, svg, 'Im');
  arrow(svg, 110, view.deg, V_COLOR, 'V', 1, 5);
  arrow(svg, 110 * im / iFull, view.deg + phase, I_COLOR, 'I', -1, 2.5);

  const wave = (node, label, amp, shift, top, color) => {
    fitWidth(node, 170, 300, 520);
    const fn = (t) => amp * Math.cos(2 * Math.PI * view.f * t + shift * Math.PI / 180);
    plot(node, {
      x: { min: 0, max: 2 * T, label: 'time (s)' },
      y: { min: -1.15 * top, max: 1.15 * top, label, eng: true },
      series: [{ points: sample(fn, 0, 2 * T), color }],
      vlines: [{ x: tNow, color: '#6a6975' }],
      marks: [{ x: tNow, y: fn(tNow), color }],
    });
  };
  wave($('vWave'), 'v (V)', 1, 0, 1, V_COLOR);
  wave($('iWave'), 'i (A)', im, phase, iFull, I_COLOR);

  let relation = 'current and voltage are in phase';
  if (Math.abs(phase) > 0.5) {
    relation = `current ${phase > 0 ? 'leads' : 'lags'} voltage by ${Math.abs(phase).toFixed(0)}°, a time shift of ${formatEng(Math.abs(phase) / 360 * T, 's')}`;
  }
  readout($('vOut'), [
    ['Impedance', `${formatEng(abs(z), 'Ω')} ∠${angle(z).toFixed(0)}°`],
    ['Current amplitude', `${formatEng(im, 'A')} (arrow full circle = ${formatEng(iFull, 'A')})`],
    ['Phase', relation],
    ['Now', `v = ${Math.cos(view.deg * Math.PI / 180).toFixed(3)} V, i = ${formatEng(noDust(Math.cos((view.deg + phase) * Math.PI / 180)) * im, 'A')}`],
  ]);
}

// Advance the angle while playing: one period in 6 s of screen time.
function animate(stamp) {
  if (!view.playing) return;
  if (view.last) angleSlider.set((view.deg + (stamp - view.last) * 360 / 6000) % 720);
  view.last = stamp;
  requestAnimationFrame(animate);
}

slider($('vSliders'), { label: 'Frequency f', min: 100, max: 10000, value: 1000, log: true, step: 0.005,
  format: (v) => formatEng(v, 'Hz') }, (v) => { view.f = v; drawViewer(); });
const angleSlider = slider($('vSliders'), { label: 'Angle ωt', min: 0, max: 720, value: 30, step: 1,
  format: (v) => v.toFixed(0) + '°' }, (v) => { view.deg = v; drawViewer(); });

const elButtons = [...document.querySelectorAll('[data-el]')];
elButtons.forEach((button) => button.addEventListener('click', () => {
  view.el = button.dataset.el;
  const item = ELEMENTS[view.el];
  view.value = parseEng(item.text);
  $('valIn').value = item.text;
  $('valIn').className = '';
  $('valName').textContent = item.name;
  $('valUnit').textContent = item.unit;
  choose(elButtons, button);
  drawViewer();
}));
$('valIn').addEventListener('input', () => {
  const value = parseEng($('valIn').value);
  const good = value > 0 && isFinite(value);
  $('valIn').className = good ? '' : 'bad';
  if (good) { view.value = value; drawViewer(); }
});
$('playBtn').addEventListener('click', () => {
  view.playing = !view.playing;
  view.last = 0;
  $('playBtn').textContent = view.playing ? 'Pause' : 'Play';
  if (view.playing) requestAnimationFrame(animate);
});

/* ───────── 2 · reactance against frequency ───────── */

const reactance = { L: 0.01, C: 2.2e-6, f: 1000 };

// Log-log plot of |X_L| and |X_C| with a marker at the chosen frequency.
function drawReactance() {
  const { L, C, f } = reactance;
  const xl = (freq) => abs(zL(L, freq)), xc = (freq) => abs(zC(C, freq));
  const fMin = 10, fMax = 100000;
  const low = Math.min(xl(fMin), xc(fMax)), high = Math.max(xl(fMax), xc(fMin));
  const fEqual = 1 / (2 * Math.PI * Math.sqrt(L * C));
  fitWidth($('xPlot'), 320, 320, 960);
  plot($('xPlot'), {
    x: { min: fMin, max: fMax, log: true, label: 'frequency (Hz)' },
    y: { min: Math.pow(10, Math.floor(Math.log10(low))), max: Math.pow(10, Math.ceil(Math.log10(high))), log: true, label: '|X| (Ω)', eng: true },
    series: [
      { points: sample(xl, fMin, fMax, 200, true), color: V_COLOR },
      { points: sample(xc, fMin, fMax, 200, true), color: I_COLOR },
    ],
    vlines: [{ x: f, color: '#6a6975' }],
    marks: [{ x: f, y: xl(f), color: V_COLOR }, { x: f, y: xc(f), color: I_COLOR }],
  });
  readout($('xOut'), [
    ['Z of the inductor', `+j ${formatEng(xl(f), 'Ω')}`],
    ['Z of the capacitor', `−j ${formatEng(xc(f), 'Ω')}`],
    ['|X| equal at', formatEng(fEqual, 'Hz')],
  ]);
}

slider($('xSliders'), { label: 'Frequency f', min: 10, max: 100000, value: 1000, log: true, step: 0.005,
  format: (v) => formatEng(v, 'Hz') }, (v) => { reactance.f = v; drawReactance(); });

// Accept L and C within the range the plot can show sensibly.
function readReactanceInputs() {
  const L = parseEng($('lIn').value), C = parseEng($('cIn').value);
  const okL = L >= 1e-6 && L <= 10, okC = C >= 100e-12 && C <= 0.01;
  $('lIn').className = okL ? '' : 'bad';
  $('cIn').className = okC ? '' : 'bad';
  $('xErr').textContent = okL && okC ? '' : 'Use L from 1u to 10 H and C from 100p to 10m F.';
  if (okL && okC) { reactance.L = L; reactance.C = C; drawReactance(); }
}
$('lIn').addEventListener('input', readReactanceInputs);
$('cIn').addEventListener('input', readReactanceInputs);

/* ───────── figures of the tutorials ───────── */

// The measuring divider with generator and probe points.
function drawDividerFigure() {
  const s = schematic($('divFig'));
  s.acsource(40, 170, 40, 50, { label: '1 kHz', side: 1, clear: 20 });
  s.resistor(40, 50, 140, 50, { label: '50 Ω' });
  s.wire([[140, 50], [180, 50]]);
  s.resistor(180, 50, 290, 50, { label: 'Rref' });
  s.wire([[290, 50], [360, 50], [360, 80]]);
  s.resistor(360, 80, 360, 140, { label: 'Z', value: 'unknown', side: -1 });
  s.wire([[360, 140], [360, 170], [40, 170]]);
  s.ground(200, 170);
  s.dot(160, 50); s.dot(320, 50);
  s.wire([[160, 50], [160, 82]]); s.terminal(160, 86); s.text(160, 106, 'CH1: Vin', 'middle', V_COLOR);
  s.wire([[320, 50], [320, 22]]); s.terminal(320, 18); s.text(330, 22, 'CH2: Vout', 'start', I_COLOR);
  s.text(12, 204, 'inside the generator: source and 50 Ω', 'start', '#6a6975');
}

// Circuit models of a real inductor and a real capacitor.
function drawRealFigure() {
  const s = schematic($('realFig'));
  s.terminal(20, 80); s.inductor(24, 80, 110, 80, { label: 'L' }); s.resistor(110, 80, 186, 80, { label: 'RL' }); s.terminal(190, 80);
  s.text(105, 165, 'real inductor', 'middle');
  s.terminal(240, 80); s.wire([[244, 80], [262, 80]]); s.dot(262, 80);
  s.wire([[262, 80], [262, 50]]); s.capacitor(262, 50, 334, 50, { label: 'C' }); s.resistor(334, 50, 402, 50, { label: 'ESR' });
  s.wire([[402, 50], [402, 80]]);
  s.wire([[262, 80], [262, 115]]); s.resistor(262, 115, 402, 115, { label: 'leakage (very large)', side: -1 });
  s.wire([[402, 115], [402, 80]]); s.dot(402, 80);
  s.wire([[402, 80], [418, 80]]); s.terminal(422, 80);
  s.text(332, 165, 'real capacitor', 'middle');
}

/* ───────── series circuit shared by the two benches ───────── */

// Phasors (peak values) for generator, 50 ohm, Rref and the part z in series to ground.
function solveDivider(rref, z) {
  const branch = add(cx(rref), z);
  const current = div(cx(VS_PEAK), add(cx(RG), branch));
  return { vin: mul(current, branch), vout: mul(current, z), current };
}

// v(t) of a phasor of peak value `p` at frequency f.
function waveOf(p, f) {
  return (t) => abs(p) * Math.cos(2 * Math.PI * f * t + angle(p) * Math.PI / 180);
}

/* ───────── 3 · impedance bench ───────── */

const F_BENCH = 1000;
const bench = { part: 'C' };

// A random number between lo and hi.
function between(lo, hi) {
  return lo + Math.random() * (hi - lo);
}

// Draw new parts: values within tolerance, and losses typical of small parts.
function newPart() {
  bench.rref = 100 * between(0.991, 1.009);
  if (bench.part === 'C') {
    bench.value = 2.2e-6 * between(0.9, 1.1);
    bench.loss = between(0.2, 0.8);
    bench.z = add(cx(bench.loss), zC(bench.value, F_BENCH));
  } else {
    bench.value = 10e-3 * between(0.9, 1.1);
    bench.loss = between(20, 40);
    bench.z = add(cx(bench.loss), zL(bench.value, F_BENCH));
  }
  bench.sol = solveDivider(bench.rref, bench.z);
  $('rrefOut').textContent = bench.rref.toPrecision(4) + ' Ω';
  for (const key of ['v1', 'v2', 'dt', 'phi', 'z', 'th']) {
    $('a_' + key).value = '';
    $('r_' + key).textContent = '';
  }
  $('zMsg').textContent = '';
  $('zReveal').innerHTML = '';
  drawBench();
}

// Fill a <select> with the 1-2-5 settings between min and max.
function fillSteps(select, min, max, value, unit) {
  select.innerHTML = steps125(min, max).map((s) => `<option value="${s}">${formatEng(s, unit, 3).replace('.00', '').replace(/\.0(?= )/, '')}/div</option>`).join('');
  select.value = String(value);
}
fillSteps($('v1div'), 0.05, 0.5, 0.2, 'V');
fillSteps($('v2div'), 0.05, 0.5, 0.2, 'V');
fillSteps($('tdiv'), 50e-6, 500e-6, 200e-6, 's');

const cursors = { t1: 5, t2: 6, v1: 1, v2: -1 };   // in screen divisions
const cursorSliders = [
  ['t1', 'Time 1', 0, 10], ['t2', 'Time 2', 0, 10], ['v1', 'Volt 1', -4, 4], ['v2', 'Volt 2', -4, 4],
].map(([key, label, min, max]) => slider($('curSliders'), { label, min, max, value: cursors[key], step: 0.02,
  format: (v) => v.toFixed(2) + ' div' }, (v) => { cursors[key] = v; if (bench.sol) drawBench(); }));

// Scope screen, triggered on CH1 rising through zero at mid-screen, with the cursors.
function drawBench() {
  const tdiv = Number($('tdiv').value);
  const v1 = waveOf(bench.sol.vin, F_BENCH), v2 = waveOf(bench.sol.vout, F_BENCH);
  const channels = [
    { fn: v1, vdiv: Number($('v1div').value), label: 'CH1' },
    { fn: v2, vdiv: Number($('v2div').value), label: 'CH2' },
  ];
  const t0 = triggerTime(v1, 0, 1 / F_BENCH) - 5 * tdiv;
  const svg = $('benchScope');
  fitWidth(svg, 380, 390, 560);
  const curCh = channels[Number($('curCh').value)];
  const tA = t0 + cursors.t1 * tdiv, tB = t0 + cursors.t2 * tdiv;
  const vA = cursors.v1 * curCh.vdiv, vB = cursors.v2 * curCh.vdiv;
  const map = drawScope(svg, { tdiv, t0, channels, cursorsT: [tA, tB] });
  for (const v of [vA, vB]) {
    svgEl('line', { x1: map.xOf(t0), x2: map.xOf(t0 + 10 * tdiv), y1: map.yOf(v, curCh), y2: map.yOf(v, curCh),
      stroke: '#e8e8e8', 'stroke-dasharray': '6 4' }, svg);
  }
  readout($('curOut'), [
    ['Time 2 − Time 1', formatEng(tB - tA, 's')],
    ['Volt 1, Volt 2', `${formatEng(vA, 'V')}, ${formatEng(vB, 'V')}`],
    ['Volt 1 − Volt 2', formatEng(vA - vB, 'V')],
  ]);
}

// Wrap an angle difference into -180 to 180 degrees.
function wrapDeg(a) {
  return ((a + 180) % 360 + 360) % 360 - 180;
}

// Mark one answer by absolute error; `unit` is appended to the shown error.
function markAbs(key, truth, tolerance, unit, wrap = false) {
  const guess = parseFloat($('a_' + key).value);
  const cell = $('r_' + key);
  if (isNaN(guess)) { cell.innerHTML = '<span class="dim">empty</span>'; return false; }
  const err = wrap ? wrapDeg(guess - truth) : guess - truth;
  const good = Math.abs(err) <= tolerance;
  cell.innerHTML = good ? '<span class="ok">✓</span>' : `<span class="no">✗ off by ${Math.abs(err).toFixed(1)}${unit}</span>`;
  return good;
}

// Mark every answer; show the general expression only when |Z| and theta are both right.
function checkBench() {
  const { sol, z, rref } = bench;
  const phi = wrapDeg(angle(sol.vout) - angle(sol.vin));
  markPrediction($('r_v1'), parseFloat($('a_v1').value), 2 * abs(sol.vin), 3);
  markPrediction($('r_v2'), parseFloat($('a_v2').value), 2 * abs(sol.vout), 3);
  markAbs('dt', Math.abs(phi) / 360 / F_BENCH * 1e6, 6, ' µs');
  markAbs('phi', phi, 2.5, '°', true);
  const zOk = markPrediction($('r_z'), parseFloat($('a_z').value), abs(z), 5);
  const thOk = markAbs('th', angle(z), 4, '°', true);
  $('zReveal').innerHTML = '';
  if (!(zOk && thOk)) {
    $('zMsg').textContent = 'The general expression appears when |Z| and θ are both right.';
    return;
  }
  $('zMsg').textContent = '';
  const name = bench.part === 'C' ? 'C' : 'L';
  const lossName = bench.part === 'C' ? 'ESR' : 'R_L';
  const vr = cx(sol.vin.re - sol.vout.re, sol.vin.im - sol.vout.im);
  $('zReveal').innerHTML =
    `<div class="def"><span class="tag">Your method, in symbols</span>` +
    `<p class="eq"><strong>I</strong> = (<strong>V</strong><sub>in</sub> − <strong>V</strong><sub>out</sub>) / R<sub>ref</sub></p>` +
    `<p class="eq">Z = <strong>V</strong><sub>out</sub> / <strong>I</strong> = R<sub>ref</sub> <strong>V</strong><sub>out</sub> / (<strong>V</strong><sub>in</sub> − <strong>V</strong><sub>out</sub>)</p>` +
    `The difference is of phasors, so |<strong>V</strong><sub>in</sub> − <strong>V</strong><sub>out</sub>| is ${formatEng(2 * abs(vr), 'V')} peak-to-peak here, ` +
    `not ${formatEng(2 * (abs(sol.vin) - abs(sol.vout)), 'V')}.</div>` +
    `<p>This part: Z = ${z.re.toPrecision(3)} ${z.im < 0 ? '−' : '+'} j${Math.abs(z.im).toPrecision(3)} Ω = ${abs(z).toPrecision(4)} Ω ∠${angle(z).toFixed(1)}°. ` +
    `The simulation used ${name} = ${formatEng(bench.value, name === 'C' ? 'F' : 'H')}, ${lossName.replace('R_L', 'R<sub>L</sub>')} = ${formatEng(bench.loss, 'Ω')} ` +
    `and R<sub>ref</sub> = ${rref.toPrecision(4)} Ω.</p>`;
}

const partButtons = [...document.querySelectorAll('[data-part]')];
partButtons.forEach((button) => button.addEventListener('click', () => {
  bench.part = button.dataset.part;
  choose(partButtons, button);
  newPart();
}));
$('newPart').addEventListener('click', newPart);
for (const id of ['v1div', 'v2div', 'tdiv', 'curCh']) $(id).addEventListener('change', drawBench);
$('zCheck').addEventListener('click', checkBench);

/* ───────── 4 · ground clip and math trace ───────── */

const G_RREF = 100, G_C = 1e-6;
let across = true;   // true: CH2 tip and clip on the two ends of the resistor

// Schematic with probe tips and ground clips for the chosen connection.
function drawGroundSchematic() {
  const svg = $('gSch');
  svg.textContent = '';
  const s = schematic(svg);
  const red = '#c0392b';
  s.acsource(40, 180, 40, 60, {});
  s.resistor(40, 60, 130, 60, { label: '50 Ω' });
  s.wire([[130, 60], [180, 60]]);
  s.resistor(180, 60, 280, 60, { label: 'Rref 100 Ω', side: -1 });
  s.wire([[280, 60], [350, 60], [350, 90]]);
  s.capacitor(350, 90, 350, 150, { label: '1 µF' });
  s.wire([[350, 150], [350, 180], [40, 180]]);
  s.ground(200, 180);
  s.dot(155, 60); s.dot(315, 60);
  s.text(155, 80, 'A', 'middle'); s.text(302, 80, 'B', 'middle');
  s.wire([[155, 60], [155, 30]]); s.terminal(155, 26);
  s.text(155, 16, across ? 'CH1 and CH2 tips' : 'CH1 tip', 'middle', V_COLOR);
  if (across) {
    const short = s.wire([[315, 60], [315, 130], [262, 130], [262, 180]]);
    short.setAttribute('stroke', red);
    short.setAttribute('stroke-dasharray', '6 4');
    s.dot(262, 180);
    s.text(256, 112, 'CH2 ground clip', 'middle', red);
    s.text(200, 225, 'dashed: the path through the scope to earth', 'middle', red);
  } else {
    s.wire([[315, 60], [315, 30]]); s.terminal(315, 26);
    s.text(315, 16, 'CH2 tip', 'middle', I_COLOR);
    s.text(200, 225, 'both ground clips on circuit ground', 'middle');
  }
}

// Scope screen and the table comparing the circuit as built with the circuit as measured.
function drawGround() {
  drawGroundSchematic();
  $('gWrong').className = across ? 'on' : '';
  $('gRight').className = across ? '' : 'on';
  const built = solveDivider(G_RREF, zC(G_C, F_BENCH));
  const shorted = solveDivider(G_RREF, cx(0));
  const sol = across ? shorted : built;
  const v1 = waveOf(sol.vin, F_BENCH);
  // across the resistor, CH2 shows node A minus node B, and B is now ground
  const v2 = waveOf(across ? shorted.vin : built.vout, F_BENCH);
  const channels = [
    { fn: v1, vdiv: 0.2, pos: 1.5, label: 'CH1' },
    { fn: v2, vdiv: 0.2, pos: across ? -1.5 : 1.5, label: 'CH2' },
  ];
  if (!across) channels.push({ fn: (t) => v1(t) - v2(t), vdiv: 0.2, pos: -2.5, label: 'MATH' });
  const tdiv = 200e-6;
  const svg = $('gScope');
  fitWidth(svg, 380, across ? 390 : 500, 560);
  drawScope(svg, { tdiv, t0: triggerTime(v1, 0, 1 / F_BENCH) - 5 * tdiv, channels });
  $('gText').innerHTML = across
    ? 'The clip ties node B to ground and shorts out the capacitor. CH2 does show the voltage across the resistor, but of a different circuit: CH1 has changed too, and the current is larger than in the circuit you built.'
    : 'CH1 is node A, CH2 is node B, and MATH = CH1 − CH2 is the voltage across the resistor. The circuit is unchanged. CH2 is also the voltage across the capacitor.';
  const vr = (s) => 2 * abs(s.current) * G_RREF;
  const row = (label, a, b) => `<tr><td>${label}</td><td class="num">${a}</td><td class="num">${b}</td></tr>`;
  $('gTable').innerHTML = '<tr><th>Peak-to-peak</th><th>As built</th><th>As measured now</th></tr>' +
    row('Node A', formatEng(2 * abs(built.vin), 'V'), formatEng(2 * abs(sol.vin), 'V')) +
    row('Across R<sub>ref</sub>', formatEng(vr(built), 'V'), formatEng(vr(sol), 'V')) +
    row('Current', formatEng(2 * abs(built.current), 'A'), formatEng(2 * abs(sol.current), 'A'));
}
$('gWrong').addEventListener('click', () => { across = true; drawGround(); });
$('gRight').addEventListener('click', () => { across = false; drawGround(); });

/* ───────── 6 · self-check ───────── */

const QUESTIONS = [
  { q: 'Two sinusoids of 2 kHz are on the screen. CH2 reaches each peak 50 µs before CH1 does. Then CH2',
    opts: ['leads CH1 by 36°', 'lags CH1 by 36°', 'leads CH1 by 18°', 'lags CH1 by 100°'], a: 0,
    why: 'T = 500 µs, so 360° × 50 / 500 = 36°. The trace that peaks first leads.' },
  { q: 'Why can a capacitor be replaced by a complex impedance in steady-state AC analysis?',
    opts: ['Its current is proportional to its voltage at every instant', 'With sinusoids of one frequency, the derivative in i = C dv/dt becomes multiplication by jω', 'A capacitor behaves as a resistor at high frequency'], a: 1,
    why: 'i = C dv/dt becomes I = jωC V, so V / I = 1/(jωC). At each instant v and i are not proportional: they are 90° apart.' },
  { q: 'The frequency of the source is doubled. What happens to the reactance of an inductor and of a capacitor, in magnitude?',
    opts: ['Both double', 'The inductor\'s halves, the capacitor\'s doubles', 'The inductor\'s doubles, the capacitor\'s halves', 'Neither changes'], a: 2,
    why: '|X_L| = ωL is proportional to f; |X_C| = 1/(ωC) is inversely proportional to f.' },
  { q: 'A resistor and a capacitor are in series. The amplitude across the resistor is 3 V and across the capacitor 4 V. The amplitude across the pair is',
    opts: ['7 V', '5 V', '1 V', 'impossible to find without the frequency'], a: 1,
    why: 'The two voltages are 90° apart, so they add as perpendicular vectors: √(3² + 4²) = 5 V.' },
  { q: 'In a series circuit from the generator: R1, then R2, then R3 to ground. An oscilloscope probe is clipped across R2, ground clip on the R2-R3 node. What happens?',
    opts: ['The scope reads the voltage across R2 in the original circuit', 'R3 is shorted out, and the reading belongs to a changed circuit', 'R2 is shorted out', 'Nothing, the scope input resistance is 1 MΩ'], a: 1,
    why: 'The ground clip is earthed, so the R2-R3 node is tied to ground and no current goes through R3. The 1 MΩ input resistance applies to the probe tip, not to the clip.' },
  { q: 'Which trace is in phase with the current of a series circuit?',
    opts: ['The voltage across the capacitor', 'The voltage across the sense resistor', 'The source voltage', 'The voltage across the inductor'], a: 1,
    why: 'A resistor has v = Ri at every instant, so its voltage is a scaled copy of the current.' },
  { q: 'A coil has L = 1 mH and a winding resistance of 6.28 Ω. At 1 kHz the angle of its impedance is',
    opts: ['90°', '45°', '0°', '26.6°'], a: 1,
    why: 'ωL = 2π × 1000 × 0.001 = 6.28 Ω, equal to R, so θ = arctan(1) = 45°.' },
];
selfCheck($('quiz'), QUESTIONS);

/* ───────── start and resize ───────── */

// Redraw everything whose layout depends on the width of the window.
function redraw() {
  drawViewer();
  drawReactance();
  drawBench();
  drawGround();
}
drawDividerFigure();
drawRealFigure();
newPart();
redraw();
window.addEventListener('resize', redraw);
