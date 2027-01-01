// B EE 200 course text, "The s Domain and Transfer Functions": schematics and interactive figures.
// In the interactive figures s, ω, poles and zeros are in thousands of inverse seconds and t is in
// milliseconds, so that the product s t needs no unit conversion.

import { $, svgEl, slider } from '../lib/ui.js';
import { plot, sample } from '../lib/plot.js';
import { schematic } from '../lib/schematic.js';
import { cx, add, sub, mul, div, abs, angle } from '../lib/complex.js';
import { initChapter, renderMath } from '../lib/book.js';

const BLUE = '#2a62a8', ROSE = '#b33366', GREY = '#9a9aa5', INK = '#26252e', MINT = '#217a4e';
const FONT = { 'font-size': 13, 'font-family': '"Source Sans 3", sans-serif', fill: '#6a6975' };

// A number with `digits` significant digits, without trailing zeros and with a true minus sign.
function num(x, digits = 4) {
  if (!isFinite(x)) return '–';
  if (Math.abs(x) < 1e-9) return '0';
  return String(Number(x.toPrecision(digits))).replace('-', '−');
}

// Fill a readout list from [term, value] pairs.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

/* ───────── static schematics ───────── */

// A horizontal DC source centred at (x, y) with upright polarity marks. The library's vsource turns
// its minus sign with the part, which reads as a vertical bar when the source lies flat.
function drawSeriesSource(svg, s, x, y, left, right, label) {
  svgEl('circle', { cx: x, cy: y, r: 18, fill: '#fff', stroke: INK, 'stroke-width': 2 }, svg);
  s.text(x - 9, y + 5, left, 'middle');
  s.text(x + 9, y + 5, right, 'middle');
  s.text(x, y - 25, label, 'middle');
}

// Charged capacitor (kind 'C') or inductor carrying current ('L'): impedance in series with its source.
function drawInitialModel(id, kind) {
  const s = schematic($(id));
  s.terminal(20, 60);
  s.text(20, 45, 'a', 'middle');
  s.wire([[24, 60], [50, 60]]);
  if (kind === 'C') {
    s.capacitor(50, 60, 150, 60, { label: '1/(sC)' });
    s.wire([[150, 60], [192, 60]]);
    // + faces terminal a: this source adds a drop of V0/s from a to b
    drawSeriesSource($(id), s, 210, 60, '+', '−', 'V₀/s');
  } else {
    s.inductor(50, 60, 150, 60, { label: 'sL' });
    s.wire([[150, 60], [192, 60]]);
    // + faces terminal b: this source aids the current, a rise from a to b
    drawSeriesSource($(id), s, 210, 60, '−', '+', 'LI₀');
  }
  s.wire([[228, 60], [296, 60]]);
  s.terminal(300, 60);
  s.text(300, 45, 'b', 'middle');
  s.arrow(28, 78, 68, 78, { label: 'I', side: -1 });
  s.text(40, 112, '+', 'middle', BLUE);
  s.text(160, 112, 'V (a to b)', 'middle', BLUE);
  s.text(280, 112, '−', 'middle', BLUE);
}

// The RC loop of the first worked example, drawn in the s domain.
function drawRC() {
  const s = schematic($('schRC'));
  s.vsource(70, 180, 70, 30, { label: '3/s', side: -1 });
  s.resistor(70, 30, 250, 30, { label: 'R = 4.7 kΩ' });
  s.capacitor(250, 30, 250, 105, { label: '1/(sC)' });
  s.vsource(250, 180, 250, 105, { label: '1.2/s' });
  s.wire([[250, 180], [70, 180]]);
  s.ground(160, 180);
  s.dot(160, 180);
  s.arrow(95, 52, 135, 52, { label: 'I', side: -1 });
}

// The series RLC loop, drawn in the s domain.
function drawRLC() {
  const s = schematic($('schRLC'));
  s.vsource(60, 170, 60, 50, { label: '3/s', side: -1 });
  s.resistor(60, 50, 180, 50, { label: 'R' });
  s.inductor(180, 50, 300, 50, { label: 'sL' });
  s.capacitor(300, 50, 300, 170, { label: '1/(sC)', side: -1 });
  s.wire([[300, 170], [60, 170]]);
  s.ground(180, 170);
  s.dot(180, 170);
  s.arrow(85, 72, 125, 72, { label: 'I', side: -1 });
}

// R1 in parallel with C feeding R2 to ground.
function drawLead() {
  const s = schematic($('schLead'));
  s.vsource(50, 190, 50, 70, { label: 'V', value: 'g', side: -1 });
  s.wire([[50, 70], [90, 70]]);
  s.resistor(90, 70, 220, 70, { label: 'R₁ = 18 kΩ', side: -1 });
  s.wire([[90, 70], [90, 30]]);
  s.capacitor(90, 30, 220, 30, { label: 'C = 47 nF', side: -1, clear: 12 });
  s.wire([[220, 30], [220, 70]]);
  s.wire([[220, 70], [300, 70]]);
  s.dot(90, 70);
  s.dot(220, 70);
  s.dot(260, 70);
  s.resistor(260, 70, 260, 190, { label: 'R₂', value: '2.0 kΩ', side: -1 });
  s.wire([[300, 190], [50, 190]]);
  s.ground(155, 190);
  s.dot(155, 190);
  s.dot(260, 190);
  s.terminal(304, 70);
  s.terminal(304, 190);
  s.text(320, 90, '+', 'middle', BLUE);
  s.text(322, 135, 'Vₒ', 'middle', BLUE);
  s.text(320, 180, '−', 'middle', BLUE);
}

/* ───────── s-plane drawing shared by the figures ───────── */

// Clear `svg` and draw axes for the window re ∈ [reMin, reMax], im ∈ [imMin, imMax].
// Returns the coordinate maps in both directions.
function splane(svg, { reMin, reMax, imMin, imMax, reStep, imStep }) {
  svg.textContent = '';
  const [, , W, H] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const m = 22;
  const kx = (W - 2 * m) / (reMax - reMin);
  const ky = (H - 2 * m) / (imMax - imMin);
  const X = (re) => m + kx * (re - reMin);
  const Y = (im) => H - m - ky * (im - imMin);
  svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#fff' }, svg);
  svgEl('line', { x1: m, y1: Y(0), x2: W - m, y2: Y(0), stroke: INK }, svg);
  svgEl('line', { x1: X(0), y1: m, x2: X(0), y2: H - m, stroke: INK }, svg);
  for (let v = Math.ceil(reMin / reStep) * reStep; v <= reMax; v += reStep) {
    if (v === 0) continue;
    svgEl('line', { x1: X(v), y1: Y(0) - 3, x2: X(v), y2: Y(0) + 3, stroke: INK }, svg);
    svgEl('text', { ...FONT, x: X(v), y: Y(0) + 16, 'text-anchor': 'middle' }, svg, num(v));
  }
  for (let v = Math.ceil(imMin / imStep) * imStep; v <= imMax; v += imStep) {
    if (v === 0) continue;
    svgEl('line', { x1: X(0) - 3, y1: Y(v), x2: X(0) + 3, y2: Y(v), stroke: INK }, svg);
    svgEl('text', { ...FONT, x: X(0) + 6, y: Y(v) + 4 }, svg, num(v));
  }
  svgEl('text', { ...FONT, x: W - 4, y: Y(0) - 7, 'text-anchor': 'end', fill: INK }, svg, 'σ');
  svgEl('text', { ...FONT, x: X(0) - 6, y: 16, 'text-anchor': 'end', fill: INK }, svg, 'jω');
  // pointer position on the screen to a point of the plane
  function fromEvent(ev) {
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return { re: reMin + (pt.x - m) / kx, im: imMin + (H - m - pt.y) / ky };
  }
  return { X, Y, fromEvent };
}

// A pole mark (×) at a point of the plane.
function drawPole(svg, plane, p, color = ROSE) {
  const x = plane.X(p.re), y = plane.Y(p.im);
  svgEl('path', { d: `M${x - 7},${y - 7} L${x + 7},${y + 7} M${x - 7},${y + 7} L${x + 7},${y - 7}`, stroke: color, 'stroke-width': 3, fill: 'none', class: 'pole' }, svg);
}

// Call `move(point, ev)` while the pointer is down on the svg. `start` may return data for the drag.
function draggable(svg, getPlane, start, move) {
  let drag = null;
  svg.addEventListener('pointerdown', (ev) => {
    drag = start(getPlane().fromEvent(ev));
    if (drag === null) return;
    svg.setPointerCapture(ev.pointerId);
    move(getPlane().fromEvent(ev), drag);
  });
  svg.addEventListener('pointermove', (ev) => {
    if (drag !== null) move(getPlane().fromEvent(ev), drag);
  });
  for (const name of ['pointerup', 'pointercancel']) svg.addEventListener(name, () => { drag = null; });
}

// Keep v between lo and hi.
function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/* ───────── figure: a point s and its waveform ───────── */

const cf = { sigma: -0.6, omega: 8 };
let cfPlaneMap, cfSliderS, cfSliderW;

// Describe the kind of waveform at the chosen s.
function waveKind() {
  const grows = cf.sigma > 0.001, decays = cf.sigma < -0.001;
  if (cf.omega === 0) return grows ? 'growing exponential' : decays ? 'decaying exponential' : 'constant';
  return grows ? 'growing oscillation' : decays ? 'decaying oscillation' : 'steady sinusoid';
}

function drawComplexFrequency() {
  cfPlaneMap = splane($('cfPlane'), { reMin: -4, reMax: 1, imMin: -22, imMax: 22, reStep: 1, imStep: 5 });
  const svg = $('cfPlane');
  drawPole(svg, cfPlaneMap, { re: cf.sigma, im: cf.omega }, BLUE);
  if (cf.omega > 0) drawPole(svg, cfPlaneMap, { re: cf.sigma, im: -cf.omega }, '#8fb0d8');
  svgEl('text', { ...FONT, fill: BLUE, 'font-weight': 700, x: clamp(cfPlaneMap.X(cf.sigma), 30, 320),
    y: cfPlaneMap.Y(cf.omega) - 12, 'text-anchor': 'middle' }, svg, 's');

  const tMax = 3;
  const envelope = (t) => Math.exp(cf.sigma * t);
  const wave = (t) => envelope(t) * Math.cos(cf.omega * t);
  const top = Math.max(1.2, envelope(tMax) * 1.05);
  const series = [{ points: sample(wave, 0, tMax, 900), color: BLUE }];
  if (cf.omega > 0) {
    series.push({ points: sample(envelope, 0, tMax, 100), color: GREY, dash: '5 4', width: 1.5 });
    series.push({ points: sample((t) => -envelope(t), 0, tMax, 100), color: GREY, dash: '5 4', width: 1.5 });
  }
  plot($('cfWave'), {
    x: { min: 0, max: tMax, label: 't (ms)', eng: false },
    y: { min: -top, max: top, label: 'real part of exp(st)' },
    series,
  });
  readout('cfOut', [
    ['s', `${num(cf.sigma * 1000)} ${cf.omega > 0 ? '± j' + num(cf.omega * 1000) : ''} s⁻¹`],
    ['waveform', waveKind()],
    ['period 2π/ω', cf.omega > 0 ? num(2 * Math.PI / cf.omega) + ' ms' : 'none'],
    [cf.sigma > 0 ? 'time to grow e-fold 1/σ' : 'time constant 1/|σ|', cf.sigma !== 0 ? num(1 / Math.abs(cf.sigma)) + ' ms' : 'none'],
    ['value at t = 1 ms', num(wave(1))],
  ]);
}

// Wire up the sliders and dragging of the complex-frequency figure.
function buildComplexFrequency() {
  cfSliderS = slider($('cfSliders'), { label: 'σ (10³ s⁻¹)', min: -4, max: 1, step: 0.1, value: cf.sigma, format: (v) => num(v) },
    (v) => { cf.sigma = Math.round(v * 10) / 10; if (cfSliderW) drawComplexFrequency(); });
  cfSliderW = slider($('cfSliders'), { label: 'ω (10³ rad/s)', min: 0, max: 20, step: 0.5, value: cf.omega, format: (v) => num(v) },
    (v) => { cf.omega = v; drawComplexFrequency(); });
  cfSliderW.set(cf.omega);
  draggable($('cfPlane'), () => cfPlaneMap, () => true, (pt) => {
    cfSliderS.set(clamp(pt.re, -4, 1));
    cfSliderW.set(clamp(Math.abs(pt.im), 0, 20));
  });
}

/* ───────── figure: partial-fraction stepper ───────── */

const pf = { b1: 2, b0: 14, a1: 6, a0: 8, step: false, shown: 1 };

// LaTeX for a polynomial with the given coefficients, highest power first.
function poly(coeffs) {
  let out = '';
  coeffs.forEach((c, i) => {
    if (c === 0) return;
    const power = coeffs.length - 1 - i;
    const size = Math.abs(c);
    const sign = c < 0 ? '-' : out ? '+' : '';
    const factor = size === 1 && power > 0 ? '' : String(size);
    const variable = power === 0 ? '' : power === 1 ? 's' : `s^{${power}}`;
    out += `${sign} ${factor}${variable} `;
  });
  return out.trim() || '0';
}

// A real number in LaTeX.
function tex(x) {
  return num(x).replace('−', '-');
}

// A complex number a + jb in LaTeX.
function texC(z) {
  if (Math.abs(z.im) < 1e-9) return tex(z.re);
  const im = `j${tex(Math.abs(z.im))}`;
  if (Math.abs(z.re) < 1e-9) return (z.im < 0 ? '-' : '') + im;
  return `${tex(z.re)} ${z.im < 0 ? '-' : '+'} ${im}`;
}

// "(s - p)" for a real pole p.
function factor(p) {
  if (Math.abs(p) < 1e-9) return 's';
  return `(s ${p < 0 ? '+' : '-'} ${tex(Math.abs(p))})`;
}

// "e^{pt}" in LaTeX, with nothing for p = 0 and no written 1 for p = ±1.
function expo(p) {
  if (Math.abs(p) < 1e-9) return '';
  const size = Math.abs(p - 1) < 1e-9 ? '' : Math.abs(p + 1) < 1e-9 ? '-' : tex(p);
  return `e^{${size}t}`;
}

// "K e^{pt}" with its sign, for a sum of terms.
function expTerm(K, p, first) {
  const sign = K < 0 ? '-' : first ? '' : '+';
  return ` ${sign} ${tex(Math.abs(K))}${expo(p)}`;
}

// The expansion of F(s) for the current coefficients: roots, residues, f(t) and the text of each part.
function expand() {
  const { b1, b0, a1, a0, step } = pf;
  const N = (s) => add(mul(cx(b1), s), cx(b0));
  const disc = a1 * a1 - 4 * a0;
  const K0 = b0 / a0; // residue of the pole at 0 that a step input adds
  const K0text = step ? `K_0 = \\left.\\frac{${poly([b1, b0])}}{${poly([1, a1, a0])}}\\right|_{s=0} = ${tex(K0)}` : '';
  const out = { disc };

  if (disc > 0) {
    const p1 = (-a1 + Math.sqrt(disc)) / 2, p2 = (-a1 - Math.sqrt(disc)) / 2;
    const residue = (p, q) => N(cx(p)).re / (p - q) / (step ? p : 1);
    const K1 = residue(p1, p2), K2 = residue(p2, p1);
    out.kind = 'two distinct real poles';
    out.poles = `p_1 = ${tex(p1)}, \\quad p_2 = ${tex(p2)}`;
    out.form = `${step ? '\\frac{K_0}{s} + ' : ''}\\frac{K_1}{${factor(p1)}} + \\frac{K_2}{${factor(p2)}}`;
    const line = (k, p, q, K) => `K_${k} = \\frac{N(${tex(p)})}{${step ? `(${tex(p)})` : ''}(${tex(p)} - (${tex(q)}))} = ${tex(K)}`;
    out.residues = [step ? K0text : '', line(1, p1, p2, K1), line(2, p2, p1, K2)].filter(Boolean);
    out.f = (t) => (step ? K0 : 0) + K1 * Math.exp(p1 * t) + K2 * Math.exp(p2 * t);
    out.ftext = `${step ? tex(K0) : ''}${expTerm(K1, p1, !step)}${expTerm(K2, p2, false)}`;
    out.maxRe = p1;
    out.rates = [Math.abs(p1), Math.abs(p2)];
    out.wd = 0;
  } else if (disc === 0) {
    const p = -a1 / 2;
    const A = step ? N(cx(p)).re / p : N(cx(p)).re; // over (s - p) squared
    const B = step ? -b0 / (p * p) : b1;             // over (s - p)
    out.kind = 'one repeated real pole';
    out.poles = `p_1 = p_2 = ${tex(p)}`;
    out.form = `${step ? '\\frac{K_0}{s} + ' : ''}\\frac{K_2}{${factor(p)}^2} + \\frac{K_1}{${factor(p)}}`;
    const inner = step ? `\\frac{N(s)}{s}` : 'N(s)';
    out.residues = [step ? K0text : '', `K_2 = \\left.${inner}\\right|_{s=${tex(p)}} = ${tex(A)}`,
      `K_1 = \\left.\\frac{d}{ds}\\,${inner}\\right|_{s=${tex(p)}} = ${tex(B)}`].filter(Boolean);
    out.f = (t) => (step ? K0 : 0) + (A * t + B) * Math.exp(p * t);
    const power = p === 0 ? '' : `\\,${expo(p)}`;
    out.ftext = `${step ? `${tex(K0)} + ` : ''}(${tex(A)}\\,t ${B < 0 ? '-' : '+'} ${tex(Math.abs(B))})${power}`;
    out.maxRe = p;
    out.rates = [Math.abs(p)];
    out.wd = 0;
  } else {
    const alpha = a1 / 2, wd = Math.sqrt(-disc) / 2;
    const p = cx(-alpha, wd);
    let K = div(N(p), cx(0, 2 * wd));
    if (step) K = div(K, p);
    const mag = abs(K), theta = angle(K);
    out.kind = 'a complex conjugate pair';
    out.poles = `p, p^* = ${alpha === 0 ? '' : tex(-alpha)} \\pm j${tex(wd)}`;
    out.form = `${step ? '\\frac{K_0}{s} + ' : ''}\\frac{\\mathbf{K}}{s - p} + \\frac{\\mathbf{K}^*}{s - p^*}`;
    out.residues = [step ? K0text : '',
      `\\mathbf{K} = \\frac{N(p)}{${step ? 'p\\,' : ''}(p - p^*)} = ${texC(K)} = ${tex(mag)}\\angle ${tex(theta)}^\\circ`].filter(Boolean);
    out.f = (t) => (step ? K0 : 0) + 2 * mag * Math.exp(-alpha * t) * Math.cos(wd * t + theta * Math.PI / 180);
    const decay = expo(-alpha);
    const phase = Math.abs(theta) < 1e-9 ? '' : ` ${theta < 0 ? '-' : '+'} ${tex(Math.abs(theta))}^\\circ`;
    out.ftext = `${step && K0 !== 0 ? `${tex(K0)} + ` : ''}${tex(2 * mag)}\\,${decay}\\cos(${tex(wd)}t${phase})`;
    out.maxRe = -alpha;
    out.rates = [Math.abs(alpha)];
    out.wd = wd;
  }
  return out;
}

// A time span long enough to show the slowest term, or a few periods of an undamped one.
function pfSpan(e) {
  if (e.maxRe > 1e-9) return clamp(3 / e.maxRe, 0.5, 8);
  const rate = Math.min(...e.rates.filter((r) => r > 1e-9), Infinity);
  if (e.wd > 0) return Math.min(isFinite(rate) ? 5 / rate : Infinity, 8 * 2 * Math.PI / e.wd);
  return isFinite(rate) ? 5 / rate : 5;
}

// Draw the visible steps of the expansion and the plot of f(t).
function drawStepper() {
  const e = expand();
  const F = pf.step
    ? `\\frac{${poly([pf.b1, pf.b0])}}{s\\,(${poly([1, pf.a1, pf.a0])})}`
    : `\\frac{${poly([pf.b1, pf.b0])}}{${poly([1, pf.a1, pf.a0])}}`;
  const steps = [
    `<p><b>1. The function.</b></p>\\[F(s) = ${F}\\]`,
    `<p><b>2. Poles.</b> \\(a_1^2 - 4a_0 = ${tex(e.disc)}\\): ${e.kind}${pf.step ? ', plus the pole at 0 from the step' : ''}.</p>\\[${e.poles}\\]`,
    `<p><b>3. One term for each pole.</b></p>\\[F(s) = ${e.form}\\]`,
    `<p><b>4. Residues</b>, with \\(N(s) = ${poly([pf.b1, pf.b0])}\\).</p>` + e.residues.map((r) => `\\[${r}\\]`).join(''),
    `<p><b>5. Back to time</b>, for \\(t \\gt 0\\).</p>\\[f(t) = ${e.ftext}\\]`,
  ];
  pf.shown = clamp(pf.shown, 1, steps.length);
  $('pfSteps').innerHTML = steps.slice(0, pf.shown).map((s) => `<div>${s}</div>`).join('');
  renderMath($('pfSteps'));
  $('pfCount').textContent = `step ${pf.shown} of ${steps.length}`;
  $('pfPrev').disabled = pf.shown === 1;
  $('pfNext').disabled = pf.shown === steps.length;

  // the plot and values are the answer, so they appear with the last step
  const done = pf.shown === steps.length;
  $('pfPlot').style.display = done ? '' : 'none';
  $('pfOut').style.display = done ? '' : 'none';
  if (!done) return;
  const tMax = pfSpan(e);
  const points = sample(e.f, 0, tMax, 600);
  const values = points.map((p) => p[1]);
  let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  if (hi - lo < 1e-6) hi = lo + 1;
  const pad = 0.08 * (hi - lo);
  plot($('pfPlot'), {
    x: { min: 0, max: tMax, label: 't (ms)', eng: false },
    y: { min: lo - pad, max: hi + pad, label: 'f(t)' },
    series: [{ points, color: BLUE }],
    hlines: [{ y: 0, color: GREY }],
  });
  readout('pfOut', [
    ['f(0⁺)', num(e.f(0))],
    [`f at t = ${num(tMax / 4, 3)} ms`, num(e.f(tMax / 4))],
    [`f at t = ${num(tMax, 3)} ms`, num(e.f(tMax))],
    ['behavior', e.maxRe > 1e-9 ? 'grows without limit'
      : e.maxRe < -1e-9 ? (pf.step ? `settles at ${num(pf.b0 / pf.a0)}` : 'decays to 0')
        : 'does not die out'],
  ]);
}

// Wire up the sliders and buttons of the stepper.
function buildStepper() {
  let ready = false;
  const knob = (key, label, min, max) => slider($('pfSliders'), { label, min, max, step: 1, value: pf[key], format: (v) => num(v) },
    (v) => { pf[key] = Math.round(v); if (ready) { pf.shown = 1; drawStepper(); } });
  knob('b1', 'b₁', -5, 10);
  knob('b0', 'b₀', -20, 40);
  knob('a1', 'a₁', -4, 12);
  knob('a0', 'a₀', 1, 40);
  ready = true;
  $('pfStep').addEventListener('change', (ev) => { pf.step = ev.target.checked; pf.shown = 1; drawStepper(); });
  $('pfPrev').addEventListener('click', () => { pf.shown -= 1; drawStepper(); });
  $('pfNext').addEventListener('click', () => { pf.shown += 1; drawStepper(); });
  $('pfAll').addEventListener('click', () => { pf.shown = 5; drawStepper(); });
  drawStepper();
}

/* ───────── figure: poles and zeros, step response and magnitude ───────── */

const pz = { pair: true, zeroOn: false, sigma: -1, wd: 6, zero: 4 };
const pzSliders = {};
let pzPlaneMap;

// The poles of the chosen system.
function pzPoles() {
  if (!pz.pair) return [cx(pz.sigma)];
  return [cx(pz.sigma, pz.wd), cx(pz.sigma, -pz.wd)];
}

// H(s), scaled so that H(0) = 1: numerator (1 + s/zero), denominator the product of (1 - s/p).
function pzH(s) {
  let value = pz.zeroOn ? add(cx(1), div(s, cx(pz.zero))) : cx(1);
  for (const p of pzPoles()) value = div(value, sub(cx(1), div(s, p)));
  return value;
}

// Unit step response: 1 from the pole at 0, plus one residue term for each pole of H.
function pzStepResponse() {
  const poles = pzPoles();
  const residues = poles.map((p) => {
    // residue of H(s)/s at p: N(p) (-p) / (p * product over the other poles of (1 - p/q))
    let r = pz.zeroOn ? add(cx(1), div(p, cx(pz.zero))) : cx(1);
    for (const q of poles) if (q !== p) r = div(r, sub(cx(1), div(p, q)));
    return mul(r, cx(-1));
  });
  return (t) => poles.reduce((sum, p, i) => {
    const grow = Math.exp(p.re * t);
    const term = mul(residues[i], cx(grow * Math.cos(p.im * t), grow * Math.sin(p.im * t)));
    return sum + term.re;
  }, 1);
}

// Draw the pole-zero plot.
function drawPzPlane() {
  const svg = $('pzPlane');
  pzPlaneMap = splane(svg, { reMin: -10, reMax: 2, imMin: -12, imMax: 12, reStep: 2, imStep: 4 });
  svgEl('rect', { x: pzPlaneMap.X(0), y: 22, width: pzPlaneMap.X(2) - pzPlaneMap.X(0), height: 276, fill: '#b33366', opacity: 0.08 }, svg);
  for (const p of pzPoles()) drawPole(svg, pzPlaneMap, p);
  if (pz.zeroOn) svgEl('circle', { cx: pzPlaneMap.X(-pz.zero), cy: pzPlaneMap.Y(0), r: 7, fill: 'none', stroke: MINT, 'stroke-width': 3, class: 'zero' }, svg);
}

// Draw everything that depends on the poles and the zero.
function drawPz() {
  drawPzPlane();
  const unstable = pz.sigma >= 0;
  const y = pzStepResponse();

  let tMax;
  if (pz.sigma < 0) tMax = Math.min(6 / -pz.sigma, pz.pair ? 10 * 2 * Math.PI / pz.wd : Infinity);
  else if (pz.sigma > 0) tMax = Math.min(3 / pz.sigma, pz.pair ? 8 * 2 * Math.PI / pz.wd : Infinity);
  else tMax = 5 * 2 * Math.PI / pz.wd;
  const points = sample(y, 0, tMax, 700);
  const values = points.map((p) => p[1]);
  const lo = Math.min(0, ...values), hi = Math.max(1.2, ...values);
  const pad = 0.06 * (hi - lo);
  plot($('pzStepPlot'), {
    x: { min: 0, max: tMax, label: 't (ms)', eng: false },
    y: { min: lo - pad, max: hi + pad, label: 'unit step response' },
    series: [{ points, color: BLUE }],
    hlines: [{ y: 1, color: GREY }],
  });

  const dB = (w) => 20 * Math.log10(abs(pzH(cx(0, w))));
  plot($('pzBode'), {
    x: { min: 0.1, max: 100, log: true, label: 'ω (10³ rad/s)', eng: false },
    y: { min: -60, max: 30, label: '|H(jω)| (dB)' },
    series: unstable ? [] : [{ points: sample(dB, 0.1, 100, 500, true), color: ROSE }],
    hlines: [{ y: 0, color: GREY }],
  });
  if (unstable) {
    svgEl('text', { ...FONT, fill: ROSE, x: 230, y: 120, 'text-anchor': 'middle' }, $('pzBode'), 'no sinusoidal steady state');
  }

  const poleText = pz.pair
    ? `${num(pz.sigma * 1000)} ± j${num(pz.wd * 1000)} s⁻¹`
    : `${num(pz.sigma * 1000)} s⁻¹`;
  const rows = [
    ['poles', poleText],
    ['zero', pz.zeroOn ? `${num(-pz.zero * 1000)} s⁻¹` : 'none'],
    ['stability', pz.sigma < 0 ? 'stable' : pz.sigma > 0 ? 'unstable: a pole in the right half plane' : 'on the boundary: undamped'],
  ];
  if (pz.pair) {
    const w0 = Math.hypot(pz.sigma, pz.wd);
    rows.push(['ω₀, ζ', `${num(w0 * 1000)} rad/s, ${num(-pz.sigma / w0, 3)}`]);
  }
  if (!unstable) {
    // largest value of the response and of the magnitude, searched over the plotted ranges
    const peak = Math.max(...sample(y, 0, tMax, 4000).map((p) => p[1]));
    const gainPeak = Math.max(...sample(dB, 0.1, 100, 3000, true).map((p) => p[1]));
    rows.push(['step overshoot', `${Math.max(0, (peak - 1) * 100).toFixed(1)} %`]);
    rows.push(['largest |H| plotted', `${gainPeak.toFixed(2)} dB`]);
  }
  rows.push(['step value at 0.5 ms', num(y(0.5))]);
  readout('pzOut', rows);
}

// Switch between one real pole and a complex pair.
function pzMode(pair) {
  pz.pair = pair;
  $('pzOne').className = pair ? '' : 'on';
  $('pzTwo').className = pair ? 'on' : '';
  $('pzOne').setAttribute('aria-pressed', !pair);
  $('pzTwo').setAttribute('aria-pressed', pair);
  pzSliders.wd.input.closest('label').style.display = pair ? '' : 'none';
  // a single pole at the origin has no H(0), so keep it just left of it
  if (!pair && Math.abs(pz.sigma) < 0.2) pzSliders.sigma.set(-0.2);
  else drawPz();
}

// Wire up the sliders, buttons and dragging of the pole-zero figure.
function buildPz() {
  let ready = false;
  const knob = (key, label, min, max, step) => slider($('pzSliders'), { label, min, max, step, value: pz[key], format: (v) => num(v) },
    (v) => {
      let value = Math.round(v / step) * step;
      if (key === 'sigma' && !pz.pair && Math.abs(value) < 0.2) value = value > 0 ? 0.2 : -0.2;
      pz[key] = value;
      if (ready) drawPz();
    });
  pzSliders.sigma = knob('sigma', 'pole σ', -8, 1, 0.1);
  pzSliders.wd = knob('wd', 'pole ω', 0.5, 12, 0.1);
  pzSliders.zero = knob('zero', 'zero at −z, z =', 0.5, 10, 0.1);
  ready = true;
  pzSliders.zero.input.closest('label').style.display = 'none';
  $('pzOne').addEventListener('click', () => pzMode(false));
  $('pzTwo').addEventListener('click', () => pzMode(true));
  $('pzZeroOn').addEventListener('change', (ev) => {
    pz.zeroOn = ev.target.checked;
    pzSliders.zero.input.closest('label').style.display = pz.zeroOn ? '' : 'none';
    drawPz();
  });
  // grab whichever of the zero and the poles is nearest to the pointer
  draggable($('pzPlane'), () => pzPlaneMap, (pt) => {
    const distance = (re, im) => Math.hypot(pzPlaneMap.X(re) - pzPlaneMap.X(pt.re), pzPlaneMap.Y(im) - pzPlaneMap.Y(pt.im));
    const toPole = Math.min(...pzPoles().map((p) => distance(p.re, p.im)));
    const toZero = pz.zeroOn ? distance(-pz.zero, 0) : Infinity;
    if (Math.min(toPole, toZero) > 30) return null;
    return toZero < toPole ? 'zero' : 'pole';
  }, (pt, what) => {
    if (what === 'zero') {
      pzSliders.zero.set(clamp(-pt.re, 0.5, 10));
    } else {
      pzSliders.sigma.set(clamp(pt.re, -8, 1));
      if (pz.pair) pzSliders.wd.set(clamp(Math.abs(pt.im), 0.5, 12));
    }
  });
  pzMode(true);
}

/* ───────── figure: distances from the poles to jω ───────── */

const ds = { alpha: 1.5, wd: 6, w: 3 };

// The two-pole low-pass quantities at frequency w: distances from the poles and |H|.
function twoPole(alpha, wd, w) {
  const w02 = alpha * alpha + wd * wd;
  const d1 = Math.hypot(alpha, w - wd);
  const d2 = Math.hypot(alpha, w + wd);
  return { w02, d1, d2, mag: w02 / (d1 * d2) };
}

function drawDistances() {
  const svg = $('dsPlane');
  const plane = splane(svg, { reMin: -9, reMax: 2, imMin: -12, imMax: 16, reStep: 2, imStep: 4 });
  const poles = [cx(-ds.alpha, ds.wd), cx(-ds.alpha, -ds.wd)];
  const colors = [ROSE, '#6446b9'];
  poles.forEach((p, i) => {
    svgEl('line', { x1: plane.X(p.re), y1: plane.Y(p.im), x2: plane.X(0), y2: plane.Y(ds.w), stroke: colors[i], 'stroke-width': 2 }, svg);
    drawPole(svg, plane, p, colors[i]);
    svgEl('text', { ...FONT, fill: colors[i], 'font-weight': 700, x: plane.X(p.re), y: plane.Y(p.im) + (i ? 24 : -12), 'text-anchor': 'middle' }, svg, i ? 'p*' : 'p');
  });
  svgEl('circle', { cx: plane.X(0), cy: plane.Y(ds.w), r: 5, fill: BLUE }, svg);
  svgEl('text', { ...FONT, fill: BLUE, 'font-weight': 700, x: plane.X(0) + 24, y: plane.Y(ds.w) + 4 }, svg, 'jω');

  const now = twoPole(ds.alpha, ds.wd, ds.w);
  const mag = (w) => twoPole(ds.alpha, ds.wd, w).mag;
  const points = sample(mag, 0, 16, 800);
  const top = Math.max(1.2, ...points.map((p) => p[1]));
  plot($('dsMag'), {
    x: { min: 0, max: 16, label: 'ω (10³ rad/s)', eng: false },
    y: { min: 0, max: top * 1.08, label: '|H(jω)|' },
    series: [{ points, color: BLUE }],
    marks: [{ x: ds.w, y: now.mag }],
    hlines: [{ y: 1, color: GREY }],
  });
  const angle1 = Math.atan2(ds.w - ds.wd, ds.alpha) * 180 / Math.PI;
  const angle2 = Math.atan2(ds.w + ds.wd, ds.alpha) * 180 / Math.PI;
  readout('dsOut', [
    ['distance from p', num(now.d1)],
    ['distance from p*', num(now.d2)],
    ['ω₀² = α² + ω<sub>d</sub>²', num(now.w02)],
    ['|H| = ω₀² / (product)', num(now.mag)],
    ['∠H = −(angle 1 + angle 2)', num(-(angle1 + angle2)) + '°'],
  ]);
}

// Wire up the sliders of the distance figure.
function buildDistances() {
  let ready = false;
  const knob = (key, label, min, max) => slider($('dsSliders'), { label, min, max, step: 0.1, value: ds[key], format: (v) => num(v) },
    (v) => { ds[key] = Math.round(v * 10) / 10; if (ready) drawDistances(); });
  knob('alpha', 'α', 0.3, 8);
  knob('wd', 'ω<sub>d</sub>', 1, 10);
  knob('w', 'frequency ω', 0, 16);
  ready = true;
  drawDistances();
}

/* ───────── figure: |H(s)| over the plane ───────── */

const ct = { alpha: 2, wd: 5 };
const CT_LEVELS = [-24, -18, -12, -6, 0, 6, 12, 18]; // band edges in dB
const CT_COLORS = ['#ffffff', '#eef4fc', '#dbe8f8', '#c3d8f2', '#a4c3ea', '#7fa8de', '#5888cc', '#3566ad', '#1f4377'];

// |H(s)| in dB for the two-pole low-pass circuit at the point (re, im).
function ctGain(re, im) {
  const w02 = ct.alpha * ct.alpha + ct.wd * ct.wd;
  const d1 = Math.hypot(re + ct.alpha, im - ct.wd);
  const d2 = Math.hypot(re + ct.alpha, im + ct.wd);
  return 20 * Math.log10(w02 / (d1 * d2));
}

// Filled contour bands: a fine grid, with equal neighbours in a row merged into one rectangle.
function drawContourMap() {
  const svg = $('ctMap');
  const plane = splane(svg, { reMin: -10, reMax: 4, imMin: -12, imMax: 12, reStep: 2, imStep: 4 });
  const NX = 112, NY = 96;
  const reAt = (i) => -10 + 14 * i / NX, imAt = (j) => -12 + 24 * j / NY;
  const band = (v) => CT_LEVELS.filter((level) => v >= level).length;
  const layer = svgEl('g', {});
  for (let j = 0; j < NY; j++) {
    let start = 0, current = band(ctGain(reAt(0.5), imAt(j + 0.5)));
    for (let i = 1; i <= NX; i++) {
      const next = i < NX ? band(ctGain(reAt(i + 0.5), imAt(j + 0.5))) : -1;
      if (next === current) continue;
      svgEl('rect', { x: plane.X(reAt(start)), y: plane.Y(imAt(j + 1)), width: plane.X(reAt(i)) - plane.X(reAt(start)) + 0.4,
        height: plane.Y(imAt(j)) - plane.Y(imAt(j + 1)) + 0.4, fill: CT_COLORS[current] }, layer);
      start = i;
      current = next;
    }
  }
  svg.insertBefore(layer, svg.children[1]); // above the white background, under the axes
  svgEl('line', { x1: plane.X(0), y1: plane.Y(-12), x2: plane.X(0), y2: plane.Y(12), stroke: '#d6336c', 'stroke-width': 3.5 }, svg);
  for (const sign of [1, -1]) drawPole(svg, plane, cx(-ct.alpha, sign * ct.wd), '#f5a623');
}

// Draw the contour map and the slice along the jω axis.
function drawContour() {
  drawContourMap();
  const slice = (w) => ctGain(0, w);
  const points = sample(slice, 0, 12, 600);
  const peak = points.reduce((best, p) => (p[1] > best[1] ? p : best));
  plot($('ctSlice'), {
    x: { min: 0, max: 12, label: 'ω (10³ rad/s), along the red line', eng: false },
    y: { min: -24, max: 24, label: '|H(jω)| (dB)' },
    series: [{ points, color: '#d6336c' }],
    hlines: [{ y: 0, color: GREY }],
  });
  readout('ctOut', [
    ['poles', `${num(-ct.alpha * 1000)} ± j${num(ct.wd * 1000)} s⁻¹`],
    ['|H| at ω = 0', `${num(slice(0), 3)} dB`],
    ['largest |H| on the axis', `${peak[1].toFixed(2)} dB at ω = ${num(peak[0] * 1000, 3)} rad/s`],
  ]);
}

// Wire up the sliders of the contour figure.
function buildContour() {
  let ready = false;
  const knob = (key, label, min, max) => slider($('ctSliders'), { label, min, max, step: 0.1, value: ct[key], format: (v) => num(v) },
    (v) => { ct[key] = Math.round(v * 10) / 10; if (ready) drawContour(); });
  knob('alpha', 'α', 0.4, 8);
  knob('wd', 'ω<sub>d</sub>', 1, 10);
  ready = true;
  drawContour();
}

/* ───────── build ───────── */

drawInitialModel('schIcC', 'C');
drawInitialModel('schIcL', 'L');
drawRC();
drawRLC();
drawLead();
buildComplexFrequency();
buildStepper();
buildPz();
buildDistances();
buildContour();
initChapter('s-domain');
