// B EE 200 course text, Second-Order Circuits: circuit figures, plots and interactive figures.

import { $, svgEl, formatEng, parseEng, slider } from '../lib/ui.js';
import { plot, sample } from '../lib/plot.js';
import { schematic } from '../lib/schematic.js';
import { initChapter, renderMath } from '../lib/book.js';

const BLUE = '#2a62a8', ORANGE = '#b8521c', GREEN = '#217a4e', ROSE = '#b33366', INK = '#26252e', GREY = '#9a9aa5';

// Redraw functions of every plot, run again when the page width changes.
const redraws = [];

/* ───────── shared mathematics ───────── */

// Solution of x'' + 2 alpha x' + w0^2 x = w0^2 xf with x(0) = x0 and x'(0) = dx0.
// Returns the case, the roots or damped frequency, the two constants, and x(t) and x'(t).
function solve(alpha, w0, x0, dx0, xf = 0) {
  const d = x0 - xf; // what the natural part must supply at t = 0
  if (Math.abs(alpha / w0 - 1) < 1e-3) {
    const D2 = d, D1 = dx0 + alpha * d;
    return {
      kind: 'critical', D1, D2,
      x: (t) => xf + (D1 * t + D2) * Math.exp(-alpha * t),
      dx: (t) => (D1 - alpha * (D1 * t + D2)) * Math.exp(-alpha * t),
    };
  }
  if (alpha > w0) {
    const r = Math.sqrt(alpha * alpha - w0 * w0);
    const s1 = -w0 * w0 / (alpha + r); // the slow root, written to avoid subtracting close numbers
    const s2 = -alpha - r;
    const A1 = (dx0 - s2 * d) / (s1 - s2), A2 = d - A1;
    return {
      kind: 'over', s1, s2, A1, A2,
      x: (t) => xf + A1 * Math.exp(s1 * t) + A2 * Math.exp(s2 * t),
      dx: (t) => A1 * s1 * Math.exp(s1 * t) + A2 * s2 * Math.exp(s2 * t),
    };
  }
  const wd = Math.sqrt(w0 * w0 - alpha * alpha);
  const B1 = d, B2 = (dx0 + alpha * d) / wd;
  return {
    kind: 'under', wd, B1, B2,
    x: (t) => xf + Math.exp(-alpha * t) * (B1 * Math.cos(wd * t) + B2 * Math.sin(wd * t)),
    dx: (t) => Math.exp(-alpha * t) * ((wd * B2 - alpha * B1) * Math.cos(wd * t) - (wd * B1 + alpha * B2) * Math.sin(wd * t)),
  };
}

const CASE_NAMES = { over: 'overdamped', critical: 'critically damped', under: 'underdamped' };

// Neper frequency of a series or parallel RLC circuit.
function neper(series, R, L, C) {
  return series ? R / (2 * L) : 1 / (2 * R * C);
}

// Set an svg's viewBox to its width on the page, so that plot text keeps its size on a phone.
function fit(svg, height) {
  const width = Math.max(280, Math.min(660, svg.clientWidth || 640));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return width;
}

// Draw once now and again after a change of width.
function responsive(draw) {
  redraws.push(draw);
  draw();
}

/* ───────── circuit figures ───────── */

// Append a subscript, and optionally the text after it, to an SVG text element.
function subscript(node, sub, after = '') {
  svgEl('tspan', { dy: 4, 'font-size': '75%' }, node, sub);
  if (after) svgEl('tspan', { dy: -4 }, node, after);
  return node;
}

// Resistor, inductor and capacitor between two nodes, with v across them and the inductor current.
function drawParallel(id, values) {
  const s = schematic($(id));
  s.wire([[60, 35], [240, 35], [270, 35]]);
  s.wire([[60, 140], [240, 140], [270, 140]]);
  s.resistor(60, 35, 60, 140);
  s.inductor(150, 35, 150, 140);
  s.capacitor(240, 35, 240, 140);
  [35, 140].forEach((y) => { s.dot(150, y); s.dot(240, y); });
  s.terminal(274, 35);
  s.terminal(274, 140);
  s.vlabel(292, 45, 292, 130, 'v');
  s.arrow(134, 40, 134, 66);
  subscript(s.text(126, 57, 'i', 'end', ORANGE), 'L');
  [values.R, values.L, values.C].forEach((t, i) => s.text(60 + 90 * i, 164, t, 'middle'));
}

// A one-loop series circuit. `source` is a label (or null for none), `sw` adds an open switch.
function drawSeries(id, values) {
  const s = schematic($(id));
  if (values.source) {
    s.vsource(85, 140, 85, 40);
    s.text(58, 95, values.source, 'end');
  } else {
    s.wire([[85, 40], [85, 140]]);
  }
  if (values.sw) s.sw(85, 40, 130, 40); else s.wire([[85, 40], [130, 40]]);
  s.resistor(130, 40, 195, 40, { label: values.R });
  s.inductor(195, 40, 260, 40, { label: values.L });
  s.wire([[260, 40], [270, 40]]);
  s.capacitor(270, 40, 270, 140);
  s.wire([[270, 140], [85, 140]]);
  s.text(248, 95, values.C, 'end');
  s.vlabel(298, 66, 298, 116, '');
  subscript(s.text(298, 95, 'v', 'middle', BLUE), 'C');
  s.arrow(145, 62, 185, 62);
  s.text(165, 80, 'i', 'middle', ORANGE);
  s.ground(177, 140);
  s.dot(177, 140);
}

drawParallel('schParallel', { R: 'R', L: 'L', C: 'C' });
drawSeries('schSeries', { source: 'Vs', R: 'R', L: 'L', C: 'C', sw: true });
drawParallel('ex1Sch', { R: '200 Ω', L: '22 mH', C: '0.1 µF' });
drawSeries('ex4Sch', { source: '1 V → 5 V', R: '100 Ω', L: '4.7 mH', C: '0.22 µF' });

// Charged capacitor on the left, switched onto the resistor and inductor.
function drawDischarge(id) {
  const s = schematic($(id));
  s.capacitor(70, 40, 70, 140);
  s.text(45, 95, '1 µF', 'end');
  s.vlabel(93, 62, 93, 118, '');
  subscript(s.text(93, 95, 'v', 'middle', BLUE), 'C');
  s.sw(70, 40, 145, 40);
  s.text(107, 18, 't = 0', 'middle');
  s.resistor(145, 40, 250, 40, { label: '200 Ω' });
  s.inductor(250, 40, 250, 140, { label: '10 mH' });
  s.wire([[250, 140], [70, 140]]);
  s.arrow(215, 62, 165, 62);
  s.text(190, 80, 'i', 'middle', ORANGE);
}
drawDischarge('ex2Sch');

// Source and series resistor switched away from a parallel circuit.
function drawSwitched(id) {
  const s = schematic($(id));
  s.vsource(35, 140, 35, 35);
  s.resistor(35, 35, 105, 35, { label: '1.00 kΩ' });
  s.sw(105, 35, 165, 35);
  s.text(135, 14, 't = 0', 'middle');
  s.wire([[165, 35], [315, 35]]);
  s.wire([[35, 140], [315, 140]]);
  s.resistor(175, 35, 175, 140);
  s.inductor(245, 35, 245, 140);
  s.capacitor(315, 35, 315, 140);
  [175, 245].forEach((x) => { s.dot(x, 35); s.dot(x, 140); });
  s.vlabel(340, 50, 340, 125, 'v');
  s.text(35, 164, '12 V', 'middle');
  s.text(175, 164, '2.00 kΩ', 'middle');
  s.text(245, 164, '15 mH', 'middle');
  s.text(315, 164, '47 nF', 'middle');
}
drawSwitched('ex3Sch');

// The bench loop with the two resistances that live inside the instruments and parts.
function drawBenchLoop(id) {
  const s = schematic($(id));
  s.squaresource(30, 140, 30, 45);
  s.resistor(30, 45, 105, 45);
  s.resistor(105, 45, 180, 45);
  s.resistor(180, 45, 255, 45);
  s.inductor(255, 45, 325, 45);
  s.capacitor(325, 45, 325, 140);
  s.wire([[325, 140], [30, 140]]);
  s.ground(180, 140);
  s.dot(180, 140);
  const rg = subscript(s.text(67, 22, 'R', 'middle'), 'g');
  rg.setAttribute('y', 20);
  s.text(67, 72, '50 Ω', 'middle');
  s.text(142, 22, 'R', 'middle');
  s.text(142, 72, '?', 'middle');
  subscript(s.text(217, 22, 'R', 'middle'), 'L');
  s.text(217, 72, '84 Ω', 'middle');
  s.text(290, 22, '47 mH', 'middle');
  s.text(312, 118, '0.1 µF', 'end');
}
drawBenchLoop('ex6Sch');

/* ───────── figure: step responses for several damping ratios ───────── */

function drawZetaFamily() {
  const svg = $('zetaPlot');
  fit(svg, 320);
  const colors = [ROSE, ORANGE, GREEN, BLUE, '#6446b9'];
  const series = [0.1, 0.25, 0.7, 1, 2.5].map((zeta, i) => {
    const sol = solve(zeta, 1, 0, 0, 1); // time in units of 1/w0
    return { points: sample(sol.x, 0, 20, 500), color: colors[i], label: `ζ ${zeta}, Q ${Number((1 / (2 * zeta)).toPrecision(2))}` };
  });
  plot(svg, {
    x: { min: 0, max: 20, label: 'ω₀t', eng: false },
    y: { min: 0, max: 2, label: 'x / final value' },
    series, legend: 'br',
  });
}
responsive(drawZetaFamily);

/* ───────── interactive: roots in the complex plane ───────── */

const LOC_L = 22e-3, LOC_C = 0.1e-6;
const LOC_W0 = 1 / Math.sqrt(LOC_L * LOC_C);
const LOC_RANGE = { series: [100, 2000, 300], parallel: [110, 3000, 900] }; // min, max, start (ohms)
const locus = { series: true, R: 300, slider: null };

// Resistance that makes the chosen circuit critically damped.
function criticalR(series) {
  const z = Math.sqrt(LOC_L / LOC_C);
  return series ? 2 * z : z / 2;
}

// The two roots for resistance R, each as [real, imaginary] in 1/s.
function roots(series, R) {
  const a = neper(series, R, LOC_L, LOC_C);
  const disc = a * a - LOC_W0 * LOC_W0;
  if (Math.abs(a / LOC_W0 - 1) < 1e-3) return [[-a, 0], [-a, 0]];
  if (disc > 0) return [[-a + Math.sqrt(disc), 0], [-a - Math.sqrt(disc), 0]];
  return [[-a, Math.sqrt(-disc)], [-a, -Math.sqrt(-disc)]];
}

// A root written as "−6.82k + j20.2k".
function rootText([re, im]) {
  const real = '−' + formatEng(-re).trim();
  if (im === 0) return real;
  return `${real} ${im > 0 ? '+' : '−'} j${formatEng(Math.abs(im)).trim()}`;
}

function drawLocus() {
  const svg = $('locPlot');
  const W = fit(svg, 300), H = 300;
  svg.textContent = '';
  const k = Math.min((W - 24) / (5 * LOC_W0), 130 / (1.25 * LOC_W0)); // pixels per 1/s, both axes
  const OX = W - 40, OY = H / 2;
  const X = (re) => OX + k * re, Y = (im) => OY - k * im;
  const text = { 'font-size': 13, fill: '#6a6975', 'font-family': '"Source Sans 3", sans-serif' };
  svgEl('line', { x1: 6, y1: OY, x2: W - 6, y2: OY, stroke: INK }, svg);
  svgEl('line', { x1: OX, y1: 10, x2: OX, y2: H - 10, stroke: INK }, svg);
  svgEl('text', { ...text, x: W - 6, y: OY - 6, 'text-anchor': 'end' }, svg, 'σ');
  svgEl('text', { ...text, x: OX + 6, y: 16 }, svg, 'jω');
  for (let n = 1; n <= 4 && X(-n * LOC_W0) > 24; n++) {
    svgEl('line', { x1: X(-n * LOC_W0), y1: OY - 4, x2: X(-n * LOC_W0), y2: OY + 4, stroke: INK }, svg);
    subscript(svgEl('text', { ...text, x: X(-n * LOC_W0) - (n === 1 ? 32 : 12), y: OY + 18 }, svg, `−${n > 1 ? n : ''}ω`), '0');
  }
  for (const sign of [1, -1]) {
    svgEl('line', { x1: OX - 4, y1: Y(sign * LOC_W0), x2: OX + 4, y2: Y(sign * LOC_W0), stroke: INK }, svg);
    subscript(svgEl('text', { ...text, x: OX + 6, y: Y(sign * LOC_W0) + 4 }, svg, sign > 0 ? 'ω' : '−ω'), '0');
  }
  // the path: the left half circle of radius w0 and the negative real axis the roots reach
  const [lo, hi] = LOC_RANGE[locus.series ? 'series' : 'parallel'];
  const paths = [[], []];
  for (let i = 0; i <= 400; i++) {
    roots(locus.series, lo * Math.pow(hi / lo, i / 400)).forEach(([re, im], j) => paths[j].push(`${X(re).toFixed(1)},${Y(im).toFixed(1)}`));
  }
  paths.forEach((pts) => svgEl('polyline', { points: pts.join(' '), fill: 'none', stroke: '#c9b8ee', 'stroke-width': 6, 'stroke-linejoin': 'round' }, svg));

  const [r1, r2] = roots(locus.series, locus.R);
  const kind = r1[1] !== 0 ? 'under' : r1[0] === r2[0] ? 'critical' : 'over';
  [r1, r2].forEach(([re, im], i) => {
    const x = X(re), y = Y(im);
    svgEl('path', { d: `M${x - 6},${y - 6} L${x + 6},${y + 6} M${x - 6},${y + 6} L${x + 6},${y - 6}`, stroke: ROSE, 'stroke-width': 3 }, svg);
    if (kind !== 'critical' || i === 0) {
      const name = kind === 'critical' ? 's₁ = s₂' : i === 0 ? 's₁' : 's₂';
      const below = kind === 'under' ? im < 0 : false;
      svgEl('text', { ...text, fill: ROSE, 'font-weight': 700, x: Math.max(22, Math.min(x, OX - 26)), y: below ? y + 22 : y - 11, 'text-anchor': 'middle' }, svg, name);
    }
  });
  svgEl('text', { ...text, fill: INK, 'font-weight': 700, 'font-size': 15, x: 8, y: 22 }, svg, CASE_NAMES[kind]);

  const alpha = neper(locus.series, locus.R, LOC_L, LOC_C);
  const zeta = alpha / LOC_W0;
  const rows = [
    ['α', formatEng(alpha, 'Np/s')],
    ['ω<sub>0</sub>', formatEng(LOC_W0, 'rad/s')],
    ['ζ, Q', `${zeta.toFixed(3)}, ${(1 / (2 * zeta)).toFixed(3)}`],
    ['s<sub>1</sub> (1/s)', rootText(r1)],
    ['s<sub>2</sub> (1/s)', rootText(r2)],
    ['Critical R', formatEng(criticalR(locus.series), 'Ω')],
  ];
  $('locOut').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
redraws.push(drawLocus);

// A fresh R slider with the range of the chosen circuit.
function buildLocusSlider() {
  const [min, max, start] = LOC_RANGE[locus.series ? 'series' : 'parallel'];
  $('locSlider').textContent = '';
  locus.slider = slider($('locSlider'), { label: 'R', min, max, value: start, log: true, step: 0.001, format: (v) => formatEng(v, 'Ω') },
    (v) => { locus.R = v; drawLocus(); });
}

// Switch between the series and the parallel circuit.
function chooseLocus(series) {
  locus.series = series;
  for (const [id, on] of [['locSeries', series], ['locParallel', !series]]) {
    $(id).className = on ? 'on' : '';
    $(id).setAttribute('aria-pressed', on);
  }
  buildLocusSlider();
}
buildLocusSlider();
$('locSeries').addEventListener('click', () => chooseLocus(true));
$('locParallel').addEventListener('click', () => chooseLocus(false));
$('locCrit').addEventListener('click', () => {
  const rc = criticalR(locus.series);
  locus.slider.set(rc);
  // the slider moves in steps, so restore the exact value afterwards
  locus.R = rc;
  $('locSlider').querySelector('.sval').textContent = formatEng(rc, 'Ω');
  drawLocus();
});

/* ───────── interactive: the two exponentials of an overdamped response ───────── */

const EXP_L = 22e-3, EXP_C = 0.1e-6;
const od = { R: 200, V0: 6, I0: 10 };
let expReady = false;

function drawExponentials() {
  const alpha = neper(false, od.R, EXP_L, EXP_C);
  const w0 = 1 / Math.sqrt(EXP_L * EXP_C);
  const dv0 = -(od.V0 / od.R + od.I0 / 1000) / EXP_C;
  const sol = solve(alpha, w0, od.V0, dv0);
  const tMax = 3 / -sol.s1;
  const top = 1.1 * Math.max(1, Math.abs(sol.A1), Math.abs(sol.A2), Math.abs(od.V0));
  const svg = $('expPlot');
  fit(svg, 300);
  plot(svg, {
    x: { min: 0, max: tMax, label: 'time (s)' },
    y: { min: -top, max: top, label: 'voltage (V)' },
    series: [
      { points: sample((t) => sol.A1 * Math.exp(sol.s1 * t), 0, tMax, 600), color: GREEN, dash: '7 4', label: 'slow term' },
      { points: sample((t) => sol.A2 * Math.exp(sol.s2 * t), 0, tMax, 600), color: ORANGE, dash: '3 3', label: 'fast term' },
      { points: sample(sol.x, 0, tMax, 600), color: BLUE, width: 3, label: 'sum v(t)' },
    ],
    hlines: [{ y: 0, color: GREY }],
    legend: sol.A2 > 0 ? 'tr' : 'br',
  });
  $('expOut').textContent = `v = ${sol.A1.toFixed(2)} e^(${sol.s1.toFixed(0)} t) + ${sol.A2 >= 0 ? '' : '−'}${Math.abs(sol.A2).toFixed(2)} e^(${sol.s2.toFixed(0)} t) V`;
}

// One slider of this figure; its value is stored in od[key].
function expSlider(key, label, min, max, step, format) {
  slider($('expSliders'), { label, min, max, step, value: od[key], format }, (v) => {
    od[key] = v;
    if (expReady) drawExponentials();
  });
}
expSlider('R', 'R', 50, 225, 1, (v) => v.toFixed(0) + ' Ω');
expSlider('V0', 'v(0⁺)', -10, 10, 0.5, (v) => v.toFixed(1) + ' V');
expSlider('I0', 'I<sub>0</sub>', -30, 30, 1, (v) => v.toFixed(0) + ' mA');
expReady = true;
responsive(drawExponentials);

/* ───────── interactive: finding the constants, step by step ───────── */

const PRESETS = { over: { series: '680', parallel: '30' }, critical: { series: '200', parallel: '50' }, under: { series: '68', parallel: '330' } };
const stepper = { shown: 0, problem: null };

// A number for a TeX formula: four significant digits, powers of ten when very large or small.
function tex(v) {
  if (v === 0) return '0';
  const size = Math.abs(v);
  if (size >= 1e6 || size < 1e-3) {
    const [m, e] = v.toExponential(3).split('e');
    return `${m}\\times10^{${Number(e)}}`;
  }
  const text = String(Number(v.toPrecision(4)));
  const [whole, frac] = text.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '{\\,}');
  return frac ? `${grouped}.${frac}` : grouped;
}

// "+ 3" or "- 3" for the second term of a sum.
function signed(v) {
  return (v < 0 ? '- ' : '+ ') + tex(Math.abs(v));
}

// Read the fields. Returns the problem, or a message saying what is wrong.
function readProblem() {
  const series = $('stCircuit').value === 'series';
  const [R, L, C, V0, I0, Vs] = ['stR', 'stL', 'stC', 'stV0', 'stI0', 'stVs'].map((id) => parseEng($(id).value));
  if (![R, L, C].every((v) => v > 0)) return { error: 'R, L and C must be positive numbers.' };
  if (![V0, I0].every(isFinite) || (series && !isFinite(Vs))) return { error: 'Enter a number for each initial value.' };
  const alpha = neper(series, R, L, C);
  const w0 = 1 / Math.sqrt(L * C);
  const zeta = alpha / w0;
  if (zeta < 0.01 || zeta > 50) return { error: `ζ = ${zeta.toPrecision(3)} is outside 0.01 to 50, too extreme to plot on one time axis. Change a value.` };
  const xf = series ? Vs : 0;
  const dx0 = series ? I0 / C : -(V0 / R + I0) / C;
  return { series, R, L, C, V0, I0, Vs, xf, dx0, alpha, w0, zeta, sol: solve(alpha, w0, V0, dx0, xf) };
}

// The five written steps for a problem.
function stepTexts(p) {
  const s = p.sol;
  const name = p.series ? 'v_C' : 'v';
  const alphaForm = p.series ? 'R/2L' : '1/2RC';
  const relation = { over: '\\gt', critical: '=', under: '\\lt' }[s.kind];
  const head = p.series ? `${tex(p.xf)} + ` : '';
  const one = `<b>1. Case.</b> \\(\\alpha = ${alphaForm} = ${tex(p.alpha)}\\) Np/s, \\(\\omega_0 = 1/\\sqrt{LC} = ${tex(p.w0)}\\) rad/s. \\(\\alpha ${relation} \\omega_0\\), ζ = ${p.zeta.toPrecision(3)}: <b>${CASE_NAMES[s.kind]}</b>.`;
  let two, four, five;
  if (s.kind === 'over') {
    two = `\\(s_1 = ${tex(s.s1)}\\), \\(s_2 = ${tex(s.s2)}\\) (1/s), and \\(${name} = ${head}A_1e^{s_1t} + A_2e^{s_2t}\\).`;
    four = `\\[ \\begin{gathered} A_1 + A_2 = ${tex(p.V0 - p.xf)} \\\\ (${tex(s.s1)})A_1 + (${tex(s.s2)})A_2 = ${tex(p.dx0)} \\end{gathered} \\]`;
    five = `\\(A_1 = ${tex(s.A1)}\\) V, \\(A_2 = ${tex(s.A2)}\\) V.`;
  } else if (s.kind === 'critical') {
    two = `\\(${name} = ${head}(D_1t + D_2)e^{-\\alpha t}\\).`;
    four = `\\[ \\begin{gathered} D_2 = ${tex(p.V0 - p.xf)} \\\\ D_1 - (${tex(p.alpha)})D_2 = ${tex(p.dx0)} \\end{gathered} \\]`;
    five = `\\(D_1 = ${tex(s.D1)}\\) V/s, \\(D_2 = ${tex(s.D2)}\\) V.`;
  } else {
    two = `\\(\\omega_d = \\sqrt{\\omega_0^2 - \\alpha^2} = ${tex(s.wd)}\\) rad/s, and \\(${name} = ${head}e^{-\\alpha t}(B_1\\cos\\omega_dt + B_2\\sin\\omega_dt)\\).`;
    four = `\\[ \\begin{gathered} B_1 = ${tex(p.V0 - p.xf)} \\\\ -(${tex(p.alpha)})B_1 + (${tex(s.wd)})B_2 = ${tex(p.dx0)} \\end{gathered} \\]`;
    five = `\\(B_1 = ${tex(s.B1)}\\) V, \\(B_2 = ${tex(s.B2)}\\) V.`;
  }
  const slope = p.series
    ? `\\(dv_C/dt = I_0/C = ${tex(p.dx0)}\\) V/s`
    : `\\(dv/dt = -(V_0/R + I_0)/C = ${tex(p.dx0)}\\) V/s`;
  return [
    one,
    `<b>2. Form of the solution.</b> ${two}`,
    `<b>3. At \\(0^+\\).</b> \\(${name}(0^+) = ${tex(p.V0)}\\) V and ${slope}.`,
    `<b>4. Two equations.</b> The natural part starts at \\(${name}(0^+)${p.series ? ' - V_s' : ''}\\). ${four}`,
    `<b>5. Constants.</b> ${five}`,
  ];
}

// Integrate the circuit's two state equations with fourth-order Runge-Kutta steps.
function numerical(p, tMax) {
  // state: [capacitor voltage, current of the inductor]
  const rate = p.series
    ? ([v, i]) => [i / p.C, (p.Vs - p.R * i - v) / p.L]
    : ([v, i]) => [-(v / p.R + i) / p.C, v / p.L];
  const fastest = Math.max(p.w0, p.sol.kind === 'over' ? -p.sol.s2 : p.alpha);
  const perPoint = Math.ceil(tMax / 600 / (0.05 / fastest));
  const dt = tMax / 600 / perPoint;
  const add = (y, k, h) => [y[0] + h * k[0], y[1] + h * k[1]];
  let y = [p.V0, p.I0];
  const points = [[0, y[0]]];
  for (let n = 1; n <= 600; n++) {
    for (let m = 0; m < perPoint; m++) {
      const k1 = rate(y), k2 = rate(add(y, k1, dt / 2)), k3 = rate(add(y, k2, dt / 2)), k4 = rate(add(y, k3, dt));
      y = [0, 1].map((j) => y[j] + dt / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    }
    points.push([tMax * n / 600, y[0]]);
  }
  return points;
}

// Time window that shows the whole transient.
function windowFor(p) {
  if (p.sol.kind === 'over') return 5 / -p.sol.s1;
  if (p.sol.kind === 'critical') return 7 / p.alpha;
  return Math.min(5 / p.alpha, 8 * 2 * Math.PI / p.sol.wd);
}

// The last step: formula against the numerical solution.
function drawStepperPlot(p) {
  const svg = $('stPlot');
  fit(svg, 300);
  const tMax = windowFor(p);
  const exact = sample(p.sol.x, 0, tMax, 600);
  const num = numerical(p, tMax);
  const values = num.map((pt) => pt[1]).concat(p.xf, 0);
  let lo = Math.min(...values), hi = Math.max(...values);
  const pad = 0.1 * (hi - lo) || 1;
  lo -= pad; hi += pad;
  plot(svg, {
    x: { min: 0, max: tMax, label: 'time (s)' },
    y: { min: lo, max: hi, label: p.series ? 'capacitor voltage (V)' : 'voltage (V)' },
    series: [
      { points: exact, color: '#7fb2ee', width: 5, label: 'formula' },
      { points: num, color: INK, width: 1.6, dash: '6 4', label: 'numerical' },
    ],
    hlines: [{ y: p.xf, color: GREY }],
    legend: p.xf > p.V0 ? 'br' : 'tr',
  });
  const gap = Math.max(...num.map(([t, v]) => Math.abs(v - p.sol.x(t))));
  const size = Math.max(...values.map(Math.abs)) || 1;
  return `<b>6. Check.</b> Largest difference between formula and numerical solution over the plot: ${(100 * gap / size).toFixed(3)} % of the largest voltage.`;
}

// Redraw the shown steps from the current fields.
function drawStepper() {
  const p = readProblem();
  const box = $('stSteps');
  $('stVsWrap').hidden = $('stCircuit').value !== 'series';
  $('stPlot').style.display = 'none';
  if (p.error) {
    box.innerHTML = `<div><span class="no">${p.error}</span></div>`;
    return;
  }
  const texts = stepTexts(p).slice(0, stepper.shown);
  box.innerHTML = texts.map((t) => `<div>${t}</div>`).join('') || '<div class="dim">Work out α, ω₀ and the case, then press Next step.</div>';
  if (stepper.shown >= 6) {
    $('stPlot').style.display = '';
    const check = document.createElement('div');
    box.appendChild(check);
    check.innerHTML = drawStepperPlot(p);
  }
  renderMath(box);
}

// Fill the fields with a set of values of one case.
function loadPreset(name) {
  const circuit = $('stCircuit').value;
  $('stR').value = PRESETS[name][circuit];
  $('stL').value = '10m';
  $('stC').value = '1u';
  $('stV0').value = '5';
  $('stI0').value = '0';
  $('stVs').value = '8';
  stepper.preset = name;
  stepper.shown = 0;
  drawStepper();
}

document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => loadPreset(b.dataset.preset)));
$('stCircuit').addEventListener('change', () => loadPreset(stepper.preset));
['stR', 'stL', 'stC', 'stV0', 'stI0', 'stVs'].forEach((id) => $(id).addEventListener('input', () => { stepper.shown = 0; drawStepper(); }));
$('stNext').addEventListener('click', () => { stepper.shown = Math.min(6, stepper.shown + 1); drawStepper(); });
$('stAll').addEventListener('click', () => { stepper.shown = 6; drawStepper(); });
$('stReset').addEventListener('click', () => { stepper.shown = 0; drawStepper(); });
redraws.push(drawStepper);
loadPreset('under');

/* ───────── interactive: reading a ringing response with two markers ───────── */

const RD_L = 22e-3, RD_C = 0.1e-6, RD_STEP = 2, RD_TMAX = 1.5e-3;
const reading = { R: 220, tA: 120e-6, tB: 480e-6, toX: null };
const markers = {};

// The response being read, for the present resistance.
function readingSolution() {
  const alpha = neper(true, reading.R, RD_L, RD_C);
  const w0 = 1 / Math.sqrt(RD_L * RD_C);
  return { alpha, w0, sol: solve(alpha, w0, 0, 0, RD_STEP) };
}

function drawReading() {
  const svg = $('rdPlot');
  fit(svg, 320);
  const { alpha, w0, sol } = readingSolution();
  const envelope = (sign) => sample((t) => RD_STEP * (1 + sign * Math.exp(-alpha * t)), 0, RD_TMAX, 200);
  const { toX, toY } = plot(svg, {
    x: { min: 0, max: RD_TMAX, label: 'time (s)' },
    y: { min: 0, max: 4.4, label: 'capacitor voltage (V)' },
    series: [
      { points: envelope(1), color: GREY, dash: '6 4', width: 1.5 },
      { points: envelope(-1), color: GREY, dash: '6 4', width: 1.5 },
      { points: sample(sol.x, 0, RD_TMAX, 600), color: BLUE },
    ],
    hlines: [{ y: RD_STEP, color: '#6a6975' }],
  });
  reading.toX = toX;
  const text = { 'font-size': 14, 'font-weight': 700, 'font-family': '"Source Sans 3", sans-serif' };
  [['A', reading.tA, ROSE], ['B', reading.tB, GREEN]].forEach(([name, t, color]) => {
    const x = toX(t), y = toY(sol.x(t));
    svgEl('line', { x1: x, y1: toY(4.4), x2: x, y2: toY(0), stroke: color, 'stroke-width': 1, 'stroke-dasharray': '2 3' }, svg);
    svgEl('line', { x1: x, y1: y, x2: x, y2: toY(RD_STEP), stroke: color, 'stroke-width': 2.5 }, svg);
    svgEl('circle', { cx: x, cy: y, r: 7, fill: color, stroke: '#fff', 'stroke-width': 2, class: 'dragmark' }, svg);
    svgEl('text', { ...text, fill: color, x: x + 5, y: toY(0) - 8 }, svg, name);
  });

  const periods = Number($('rdN').value);
  const dt = reading.tB - reading.tA;
  const a1 = sol.x(reading.tA) - RD_STEP, a2 = sol.x(reading.tB) - RD_STEP;
  const rows = [
    ['Marker A', `${(a1 + RD_STEP).toFixed(3)} V, A₁ = ${a1.toFixed(3)} V`],
    ['Marker B', `${(a2 + RD_STEP).toFixed(3)} V, A₂ = ${a2.toFixed(3)} V`],
    ['B − A', formatEng(dt, 's', 4)],
  ];
  if (dt <= 0 || a1 <= 0 || a2 <= 0) {
    rows.push(['Result', 'put A before B, both above the final value']);
  } else {
    const aRead = Math.log(a1 / a2) / dt;
    const wdRead = 2 * Math.PI * periods / dt;
    const off = (read, truth) => `${((read - truth) / truth * 100).toFixed(1)} %`;
    rows.push(
      ['α = ln(A₁/A₂)/(B − A)', `${formatEng(aRead, 'Np/s')} (components: ${formatEng(alpha, 'Np/s')}, error ${off(aRead, alpha)})`],
      ['ω<sub>d</sub> = 2πn/(B − A)', `${formatEng(wdRead, 'rad/s')} (components: ${formatEng(sol.wd, 'rad/s')}, error ${off(wdRead, sol.wd)})`],
      ['ζ from readings', (aRead / Math.hypot(aRead, wdRead)).toFixed(3) + ` (components: ${(alpha / w0).toFixed(3)})`],
    );
  }
  rows.push(['Overshoot', (100 * Math.exp(-alpha * Math.PI / sol.wd)).toFixed(1) + ' %']);
  $('rdOut').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

// The time of the maximum nearest to t.
function nearestPeak(t) {
  const { sol } = readingSolution();
  const odd = Math.max(1, 2 * Math.round((t * sol.wd / Math.PI - 1) / 2) + 1);
  return odd * Math.PI / sol.wd;
}

// Move a marker to time t and show it in its slider.
function setMarker(key, t) {
  markers[key].set(Math.max(0, Math.min(RD_TMAX, t)));
  reading[key] = Math.max(0, Math.min(RD_TMAX, t)); // exact, not rounded to the slider step
  drawReading();
}

let readingReady = false;
slider($('rdSliders'), { label: 'R', min: 47, max: 600, value: reading.R, step: 1, format: (v) => v.toFixed(0) + ' Ω' },
  (v) => { reading.R = v; if (readingReady) drawReading(); });
for (const [key, name] of [['tA', 'Marker A'], ['tB', 'Marker B']]) {
  markers[key] = slider($('rdMarks'), { label: name, min: 0, max: RD_TMAX, value: reading[key], step: 1e-6, format: (v) => formatEng(v, 's') },
    (v) => { reading[key] = v; if (readingReady) drawReading(); });
}
readingReady = true;
responsive(drawReading);
$('rdN').addEventListener('change', drawReading);
$('rdSnap').addEventListener('click', () => {
  for (const key of ['tA', 'tB']) setMarker(key, nearestPeak(reading[key]));
});

// Dragging on the plot moves the marker that was nearer when the pointer went down.
let dragged = null;

// Time under the pointer.
function pointerTime(event) {
  const svg = $('rdPlot');
  const box = svg.getBoundingClientRect();
  const x = (event.clientX - box.left) * svg.viewBox.baseVal.width / box.width;
  return (x - reading.toX(0)) / (reading.toX(RD_TMAX) - reading.toX(0)) * RD_TMAX;
}

$('rdPlot').style.touchAction = 'pan-y';
$('rdPlot').style.cursor = 'ew-resize';
$('rdPlot').addEventListener('pointerdown', (event) => {
  const t = pointerTime(event);
  dragged = Math.abs(t - reading.tA) <= Math.abs(t - reading.tB) ? 'tA' : 'tB';
  $('rdPlot').setPointerCapture(event.pointerId);
  setMarker(dragged, t);
});
$('rdPlot').addEventListener('pointermove', (event) => {
  if (dragged) setMarker(dragged, pointerTime(event));
});
for (const name of ['pointerup', 'pointercancel']) $('rdPlot').addEventListener(name, () => { dragged = null; });

/* ───────── figure: worked example from two peak readings ───────── */

function drawExampleTrace() {
  const svg = $('ex5Plot');
  fit(svg, 260);
  const period = 250e-6, wd = 2 * Math.PI / period;
  const alpha = Math.log(1.71 / 0.56) / period;
  const sol = solve(alpha, Math.hypot(wd, alpha), 0, 0, 3);
  const { toX, toY } = plot(svg, {
    x: { min: 0, max: 800e-6, label: 'time (s)' },
    y: { min: 0, max: 5.6, label: 'voltage (V)' },
    series: [{ points: sample(sol.x, 0, 800e-6, 400), color: BLUE }],
    hlines: [{ y: 3, color: '#6a6975' }],
  });
  const text = { 'font-size': 13, 'font-weight': 700, fill: ROSE, 'font-family': '"Source Sans 3", sans-serif' };
  const peaks = [[period / 2, '4.71 V'], [1.5 * period, '3.56 V']];
  peaks.forEach(([t, label]) => {
    svgEl('circle', { cx: toX(t), cy: toY(sol.x(t)), r: 4.5, fill: ROSE }, svg);
    svgEl('text', { ...text, x: toX(t), y: toY(sol.x(t)) - 9, 'text-anchor': 'middle' }, svg, label);
  });
  const y = toY(5.35);
  svgEl('path', { d: `M${toX(peaks[0][0])},${y - 5} v10 M${toX(peaks[0][0])},${y} H${toX(peaks[1][0])} M${toX(peaks[1][0])},${y - 5} v10`, stroke: ROSE, fill: 'none' }, svg);
  svgEl('text', { ...text, x: (toX(peaks[0][0]) + toX(peaks[1][0])) / 2, y: y - 6, 'text-anchor': 'middle' }, svg, '250 µs');
}
responsive(drawExampleTrace);

/* ───────── interactive: energy in a discharging series circuit ───────── */

const EN_L = 10e-3, EN_C = 1e-6, EN_V0 = 10, EN_TMAX = 2e-3, EN_N = 2000;
const energy = { R: 20, t: 0.4e-3 };

// Capacitor, inductor and dissipated energy in joules at EN_N + 1 instants.
function energyTable() {
  const sol = solve(energy.R / (2 * EN_L), 1 / Math.sqrt(EN_L * EN_C), EN_V0, 0);
  const rows = [];
  let lost = 0, last = 0;
  for (let n = 0; n <= EN_N; n++) {
    const t = EN_TMAX * n / EN_N;
    const v = sol.x(t), i = EN_C * sol.dx(t);
    const power = energy.R * i * i;
    if (n > 0) lost += (last + power) / 2 * (EN_TMAX / EN_N); // trapezoidal integration of R i^2
    last = power;
    rows.push({ t, wc: 0.5 * EN_C * v * v, wl: 0.5 * EN_L * i * i, lost });
  }
  return rows;
}

function drawEnergy() {
  const svg = $('enPlot');
  fit(svg, 300);
  const table = energyTable();
  const micro = (key) => table.map((r) => [r.t, 1e6 * (key === 'total' ? r.wc + r.wl : r[key])]);
  plot(svg, {
    x: { min: 0, max: EN_TMAX, label: 'time (s)' },
    y: { min: 0, max: 72, label: 'energy (µJ)' },
    series: [
      { points: micro('total'), color: INK, width: 2, label: 'stored total' },
      { points: micro('wc'), color: BLUE, label: 'capacitor' },
      { points: micro('wl'), color: ORANGE, label: 'inductor' },
    ],
    vlines: [{ x: energy.t, color: GREY }],
  });
  const r = table[Math.round(energy.t / EN_TMAX * EN_N)];
  const show = (joules) => (1e6 * joules).toFixed(2) + ' µJ';
  const zeta = energy.R / 2 * Math.sqrt(EN_C / EN_L);
  const rows = [
    ['ζ', zeta.toFixed(2)],
    ['Capacitor', show(r.wc)],
    ['Inductor', show(r.wl)],
    ['Dissipated in R', show(r.lost)],
    ['Stored + dissipated', show(r.wc + r.wl + r.lost)],
  ];
  $('enOut').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

let energyReady = false;
slider($('enSliders'), { label: 'R', min: 0, max: 400, value: energy.R, step: 1, format: (v) => v.toFixed(0) + ' Ω' },
  (v) => { energy.R = v; if (energyReady) drawEnergy(); });
slider($('enSliders'), { label: 'time', min: 0, max: EN_TMAX, value: energy.t, step: 1e-5, format: (v) => formatEng(v, 's') },
  (v) => { energy.t = v; if (energyReady) drawEnergy(); });
energyReady = true;
responsive(drawEnergy);

/* ───────── interactive: mass, spring and damper beside the circuit ───────── */

const MASS = 0.5, SPRING = 200, X0 = 0.05, MS_TMAX = 1.5;
const motion = { b: 4, t: 0, playing: false, last: 0 };
let timeSlider = null;

// Displacement (m), which is also the capacitor charge (C), as a solution object.
function motionSolution() {
  return solve(motion.b / (2 * MASS), Math.sqrt(SPRING / MASS), X0, 0);
}

// toFixed without a sign on a value that rounds to zero.
function fixed(value, places) {
  return (Math.abs(value) < 0.5 * Math.pow(10, -places) ? 0 : value).toFixed(places);
}

// Wall, spring, damper and mass with the mass displaced x meters from rest.
function drawMechanical(x) {
  const svg = $('msMech');
  svg.textContent = '';
  const rest = 200, left = rest + x * 1400; // 14 pixels per centimeter
  const line = { stroke: INK, 'stroke-width': 2, fill: 'none', 'stroke-linejoin': 'round' };
  const text = { 'font-size': 13, fill: '#6a6975', 'font-family': '"Source Sans 3", sans-serif' };
  svgEl('path', { ...line, d: 'M20,20 V120' }, svg);
  for (let y = 25; y <= 120; y += 12) svgEl('path', { ...line, 'stroke-width': 1, d: `M20,${y} l-10,8` }, svg);
  const step = (left - 40) / 12;
  let spring = 'M20,45 h10';
  for (let i = 0; i < 12; i++) spring += ` L${30 + step * (i + 0.5)},${i % 2 ? 55 : 35}`;
  svgEl('path', { ...line, d: spring + ` L${left - 10},45 H${left}` }, svg);
  svgEl('path', { ...line, d: `M20,95 H55 M55,83 H100 M55,107 H100 M55,83 V107 M80,87 V103 M80,95 H${left}` }, svg);
  svgEl('rect', { x: left, y: 30, width: 44, height: 80, rx: 5, fill: '#cfe2f8', stroke: INK, 'stroke-width': 2 }, svg);
  svgEl('text', { ...text, fill: INK, x: left + 22, y: 75, 'text-anchor': 'middle' }, svg, 'm');
  svgEl('path', { stroke: ROSE, 'stroke-dasharray': '4 3', d: `M${rest},18 V128` }, svg);
  svgEl('text', { ...text, x: rest, y: 143, 'text-anchor': 'middle' }, svg, 'rest position of the left face');
  svgEl('text', { ...text, x: 70, y: 27, 'text-anchor': 'middle' }, svg, 'k');
  svgEl('text', { ...text, x: 70, y: 124, 'text-anchor': 'middle' }, svg, 'b');
}

// The matched circuit; its charge and current are written below it.
function drawMatched() {
  $('msElec').textContent = '';
  drawSeries('msElec', { source: null, R: formatEng(motion.b, 'Ω'), L: '0.5 H', C: '5 mF' });
}

function drawMotion() {
  const sol = motionSolution();
  const x = sol.x(motion.t), v = sol.dx(motion.t);
  drawMechanical(x);
  drawMatched();
  $('msMechOut').textContent = `x = ${fixed(100 * x, 2)} cm, velocity ${fixed(v, 3)} m/s`;
  $('msElecOut').innerHTML = `q = ${fixed(1000 * x, 1)} mC, v<sub>C</sub> = ${fixed(SPRING * x, 2)} V, i = ${fixed(v, 3)} A`;
  const svg = $('msPlot');
  fit(svg, 260);
  plot(svg, {
    x: { min: 0, max: MS_TMAX, label: 'time (s)', eng: false },
    y: { min: -6, max: 6, label: 'x (cm) or q (0.01 C)' },
    series: [{ points: sample((t) => 100 * sol.x(t), 0, MS_TMAX, 400), color: BLUE }],
    hlines: [{ y: 0, color: GREY }],
    marks: [{ x: motion.t, y: 100 * x, color: ROSE, label: CASE_NAMES[sol.kind] }],
  });
}

let motionReady = false;
slider($('msSliders'), { label: 'b (= R)', min: 0, max: 40, value: motion.b, step: 0.5, format: (v) => v.toFixed(1) },
  (v) => { motion.b = v; if (motionReady) drawMotion(); });
timeSlider = slider($('msSliders'), { label: 'time', min: 0, max: MS_TMAX, value: motion.t, step: 0.005, format: (v) => v.toFixed(3) + ' s' },
  (v) => { motion.t = v; if (motionReady) drawMotion(); });
motionReady = true;
responsive(drawMotion);

// Advance the animation by the real time since the last frame, slowed five times.
function animate(now) {
  if (!motion.playing) return;
  const elapsed = motion.last ? Math.max(0, now - motion.last) / 1000 : 0;
  motion.last = now;
  timeSlider.set((motion.t + elapsed / 5) % MS_TMAX);
  requestAnimationFrame(animate);
}

$('msPlay').addEventListener('click', () => {
  motion.playing = !motion.playing;
  motion.last = 0;
  $('msPlay').textContent = motion.playing ? 'Pause' : 'Play (one fifth speed)';
  if (motion.playing) requestAnimationFrame(animate);
});

initChapter('second-order-circuits');

// Plots are sized to the page, so redraw them when the width changes.
let pageWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === pageWidth) return;
  pageWidth = window.innerWidth;
  redraws.forEach((draw) => draw());
});
