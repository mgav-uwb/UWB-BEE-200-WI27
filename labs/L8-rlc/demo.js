// B EE 200 Lab 8 page: figures, explorer, simulated benches and self-check.

import { $, svgEl, formatEng, parseEng, percentError, selfCheck, slider } from '../../lib/ui.js';
import { drawScope, steps125 } from '../../lib/scope.js';
import { schematic } from '../../lib/schematic.js';
import { plot, sample } from '../../lib/plot.js';
import { rlc, vCap, voltages, viewTime } from './rlc.js';

const CH1 = '#f5d547', CH2 = '#4fd1e8';
const R_GEN = 50; // output resistance of the function generator, ohms

// A source that steps from 0 to V at t = 0.
function stepFn(V) {
  return (t) => (t < 0 ? 0 : V);
}

/* ───────── schematics ───────── */

const PARTS = {
  R: { draw: 'resistor', label: 'R' },
  L: { draw: 'inductor', label: 'L' },
  C: { draw: 'capacitor', label: 'C' },
};

// Append a subscript to an SVG text element.
function subscript(node, sub) {
  svgEl('tspan', { dy: 4, 'font-size': '75%' }, node, sub);
  return node;
}

// The series loop: step source on the left, two parts along the top, the third down the right side
// to ground. `bottom` names the part at the ground end; `probe` draws the probe across it.
function drawLoop(svg, bottom, probe) {
  svg.textContent = '';
  const s = schematic(svg);
  const top = ['R', 'L', 'C'].filter((k) => k !== bottom);
  s.vsource(55, 170, 55, 60, {});
  s.text(30, 120, 'step', 'end');
  s.wire([[55, 60], [70, 60]]);
  s[PARTS[top[0]].draw](70, 60, 155, 60, { label: PARTS[top[0]].label });
  s[PARTS[top[1]].draw](155, 60, 240, 60, { label: PARTS[top[1]].label });
  s.wire([[240, 60], [260, 60]]);
  s[PARTS[bottom].draw](260, 60, 260, 170, { label: PARTS[bottom].label, side: -1 });
  s.wire([[260, 170], [55, 170]]);
  s.ground(155, 170);
  s.dot(155, 170);
  if (probe) {
    s.dot(260, 60);
    s.wire([[260, 60], [305, 60]]);
    s.terminal(309, 60);
    s.text(309, 45, 'probe', 'middle');
    s.wire([[260, 170], [305, 170]]);
    s.terminal(309, 170);
    s.text(309, 190, 'ground clip', 'middle');
  } else {
    s.text(282, 80, '+');
    subscript(s.text(284, 119, 'v'), 'C');
    s.text(282, 162, '−');
  }
}
drawLoop($('schMain'), 'C', false);

/* ───────── 2 · step response explorer ───────── */

const ex = { R: 220, L: 22e-3, C: 47e-9, tdiv: 0 };
const sliders = {};

// The smallest 1-2-5 time per division that fits `time` into the nine divisions after the step.
function tdivFor(time) {
  return steps125(1e-7, 10).find((d) => 9 * d >= time) || 10;
}

// "−5.00k + j30.6k" style text for a pole, in 1/s.
function poleName(s) {
  const re = '−' + formatEng(-s.re).trim();
  if (s.im === 0) return re;
  return `${re} ${s.im > 0 ? '+' : '−'} j${formatEng(Math.abs(s.im)).trim()}`;
}

// Draw the s-plane: the circle of radius w0 that complex poles lie on, and the two poles.
function drawPoles(p) {
  const svg = $('poles');
  svg.textContent = '';
  const OX = 290, OY = 160;
  const maxRe = 1.08 * Math.max(p.w0, -p.s2.re);
  const k = Math.min(265 / maxRe, 125 / p.w0); // pixels per 1/s, the same on both axes
  const X = (re) => OX + k * re;
  const Y = (im) => OY - k * im;
  const text = { 'font-size': 13, fill: '#6a6975', 'font-family': '"Source Sans 3", sans-serif' };
  svgEl('rect', { x: 0, y: 0, width: 360, height: 320, fill: '#fff' }, svg);
  svgEl('line', { x1: 8, y1: OY, x2: 340, y2: OY, stroke: '#26252e' }, svg);
  svgEl('line', { x1: OX, y1: 14, x2: OX, y2: 306, stroke: '#26252e' }, svg);
  svgEl('text', { ...text, x: 352, y: OY + 4, 'text-anchor': 'end' }, svg, 'σ');
  svgEl('text', { ...text, x: OX + 8, y: 18 }, svg, 'jω');
  const r = k * p.w0;
  svgEl('path', { d: `M${OX},${OY - r} A${r},${r} 0 0 0 ${OX},${OY + r}`, fill: 'none', stroke: '#9a9aa5', 'stroke-dasharray': '4 4' }, svg);
  for (const sign of [1, -1]) {
    svgEl('line', { x1: OX - 4, y1: Y(sign * p.w0), x2: OX + 4, y2: Y(sign * p.w0), stroke: '#26252e' }, svg);
    // when w0 is tiny on this scale the two labels would land on top of each other
    if (r > 12) subscript(svgEl('text', { ...text, x: OX + 8, y: Y(sign * p.w0) + 4 }, svg, sign > 0 ? 'jω' : '−jω'), '0');
  }
  const poles = [p.s1, p.s2];
  poles.forEach((s) => {
    const x = X(s.re), y = Y(s.im);
    svgEl('path', { d: `M${x - 6},${y - 6} L${x + 6},${y + 6} M${x - 6},${y + 6} L${x + 6},${y - 6}`, stroke: '#b33366', 'stroke-width': 3, class: 'pole' }, svg);
  });
  const label = (s, str, above) => svgEl('text', { ...text, fill: '#b33366', 'font-weight': 700,
    x: Math.min(OX - 14, Math.max(16, X(s.re))), y: Y(s.im) + (above ? -11 : 21), 'text-anchor': 'middle' }, svg, str);
  if (p.kind === 'critical') {
    label(p.s1, 's₁ = s₂', true);
  } else {
    label(p.s1, 's₁', true);
    label(p.s2, 's₂', false);
  }
  $('poleText').innerHTML = p.kind === 'critical'
    ? `s₁ = s₂ = ${poleName(p.s1)} s⁻¹`
    : `s₁ = ${poleName(p.s1)} s⁻¹<br>s₂ = ${poleName(p.s2)} s⁻¹`;
}

const CASE_NAMES = { under: 'underdamped', critical: 'critically damped', over: 'overdamped' };

// Redraw the explorer's scope, pole plot and readouts from the current R, L and C.
function drawExplorer() {
  const p = rlc(ex.R, ex.L, ex.C);
  if (!$('exLock').checked || !ex.tdiv) ex.tdiv = tdivFor(viewTime(p));
  drawScope($('exScope'), {
    tdiv: ex.tdiv, t0: -ex.tdiv,
    channels: [
      { fn: stepFn(1), vdiv: 0.5, pos: -3, color: CH1, label: 'source' },
      { fn: (t) => vCap(p, t, 1), vdiv: 0.5, pos: -3, color: CH2, label: 'vC' },
    ],
  });
  // The screen has 800 sample points; fewer than about 10 per ringing period draws a false trace.
  $('exAlias').textContent = p.period < ex.tdiv / 8 ? 'The time base is too slow to draw this ringing: clear "hold the time base".' : '';
  drawPoles(p);
  const rows = [
    ['Case', CASE_NAMES[p.kind]],
    ['α = R / 2L', formatEng(p.alpha, 'Np/s', 4)],
    ['ω<sub>0</sub> = 1/√(LC)', formatEng(p.w0, 'rad/s', 4)],
    ['ζ = α / ω<sub>0</sub>', p.zeta.toPrecision(3)],
    ['ω<sub>d</sub>', p.kind === 'under' ? formatEng(p.wd, 'rad/s', 4) : 'none (no oscillation)'],
    ['Critical resistance 2√(L/C)', formatEng(p.rCrit, 'Ω', 4)],
    ['Overshoot', p.overshoot.toFixed(1) + ' %'],
    ['Ringing period 2π/ω<sub>d</sub>', p.kind === 'under' ? formatEng(p.period, 's', 4) : 'none'],
  ];
  $('exOut').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

// One log slider of the explorer; its value is stored in ex[key].
function exSlider(key, label, min, max, unit) {
  sliders[key] = slider($('exSliders'), {
    label, min, max, value: ex[key], log: true, step: 0.001, format: (v) => formatEng(v, unit),
  }, (v) => {
    ex[key] = v;
    if (sliders.C) drawExplorer();
  });
}
exSlider('R', 'R', 10, 30000, 'Ω');
exSlider('L', 'L', 1e-3, 100e-3, 'H');
exSlider('C', 'C', 1e-9, 1e-6, 'F');
drawExplorer();

$('exCrit').addEventListener('click', () => {
  const rc = rlc(ex.R, ex.L, ex.C).rCrit;
  sliders.R.set(rc);
  // the slider moves in steps, so restore the exact value after it has moved
  ex.R = rc;
  sliders.R.input.parentNode.querySelector('.sval').textContent = formatEng(rc, 'Ω');
  drawExplorer();
});
$('exLock').addEventListener('change', drawExplorer);

/* ───────── 3 · figure: reading an underdamped trace ───────── */

function drawTraceFigure() {
  const p = rlc(330, 22e-3, 47e-9);
  const tMax = 3.2 * p.period;
  const { toX, toY } = plot($('figTrace'), {
    x: { min: 0, max: tMax, label: 'time (s)' },
    y: { min: 0, max: 2, label: 'capacitor voltage (V)' },
    series: [{ points: sample((t) => vCap(p, t), 0, tMax, 400), color: '#2a62a8' }],
    hlines: [{ y: 1, color: '#6a6975' }],
  });
  const svg = $('figTrace');
  const t1 = p.period / 2, t2 = 1.5 * p.period;
  const text = { 'font-size': 13, 'font-weight': 700, fill: '#b33366', 'font-family': '"Source Sans 3", sans-serif' };
  const line = { stroke: '#b33366', 'stroke-width': 1.5 };
  [t1, t2].forEach((t, i) => {
    const x = toX(t), yPeak = toY(vCap(p, t));
    svgEl('line', { ...line, x1: x, y1: yPeak, x2: x, y2: toY(1) }, svg);
    for (const y of [yPeak, toY(1)]) svgEl('line', { ...line, x1: x - 5, y1: y, x2: x + 5, y2: y }, svg);
    // the second height is short, so its label goes under the final-value line, clear of the curve
    subscript(svgEl('text', { ...text, x: x - 5, y: i ? toY(1) + 18 : (yPeak + toY(1)) / 2 + 4, dx: i ? 0 : 13 }, svg, 'A'), i + 1);
  });
  const yT = toY(1.88);
  svgEl('line', { ...line, x1: toX(t1), y1: yT, x2: toX(t2), y2: yT }, svg);
  for (const t of [t1, t2]) svgEl('line', { ...line, 'stroke-dasharray': '3 3', x1: toX(t), y1: yT, x2: toX(t), y2: toY(vCap(p, t)) }, svg);
  subscript(svgEl('text', { ...text, x: (toX(t1) + toX(t2)) / 2, y: yT - 6, 'text-anchor': 'middle' }, svg, 'T'), 'd');
  svgEl('text', { ...text, fill: '#6a6975', x: toX(tMax) - 6, y: toY(1) + 16, 'text-anchor': 'end' }, svg, 'final value');
}
drawTraceFigure();

/* ───────── simulated parts ───────── */

// One of the listed values, moved by up to ±pct percent.
function draw(values, pct) {
  const nominal = values[Math.floor(Math.random() * values.length)];
  return nominal * (1 + (Math.random() * 2 - 1) * pct / 100);
}

// An unknown inductor (with its winding resistance) and capacitor.
function newParts() {
  const L = draw([10e-3, 15e-3, 22e-3, 33e-3], 10);
  const C = draw([4.7e-9, 6.8e-9, 15e-9], 5);
  const RL = L * 1000 * (2 + Math.random() * 0.8); // about 2 to 3 ohms per millihenry
  return { L, C, RL };
}

// The circuit on a simulated bench: the decade box plus the two resistances nobody added.
function benchCircuit(parts, Rbox) {
  return rlc(Rbox + R_GEN + parts.RL, parts.L, parts.C);
}

/* ───────── 4 · ringing bench ───────── */

const RB_BOX = 150, RB_STEP = 2;
let rbParts = newParts();
const cursors = {};

// A cursor control: a range input with its reading beside it.
function cursor(key, label, max, step, value, unit) {
  const row = document.createElement('label');
  row.className = 'cursor';
  row.innerHTML = `<span>${label}</span><input type="range" min="0" max="${max}" step="${step}"><span class="num"></span>`;
  const input = row.querySelector('input');
  input.value = value;
  input.id = 'cur_' + key;
  input.addEventListener('input', drawRinging);
  cursors[key] = { input, shown: row.querySelector('.num'), unit };
  $('rbCursors').appendChild(row);
}

// Match the range of the time cursors to the screen: nine divisions after the step.
function setTimeCursorRange() {
  const tdiv = Number($('rbTdiv').value);
  for (const key of ['tA', 'tB']) {
    const input = cursors[key].input;
    const old = Number(input.value);
    input.max = 9 * tdiv;
    input.step = tdiv / 100;
    input.value = Math.min(old, 9 * tdiv);
  }
}

function drawRinging() {
  const tdiv = Number($('rbTdiv').value);
  const p = benchCircuit(rbParts, RB_BOX);
  const val = {};
  for (const key in cursors) {
    val[key] = Number(cursors[key].input.value);
    cursors[key].shown.textContent = formatEng(val[key], cursors[key].unit, 4);
  }
  drawScope($('rbScope'), {
    tdiv, t0: -tdiv,
    channels: [{ fn: (t) => vCap(p, t, RB_STEP), vdiv: 0.5, pos: -4, color: CH2, label: 'CH2 vC' }],
    cursorsT: [val.tA, val.tB],
    cursorsV: [val.vA, val.vB],
  });
  $('rbOut').innerHTML =
    `<dt>B − A</dt><dd>${formatEng(val.tB - val.tA, 's', 4)}</dd>` +
    `<dt>Final value</dt><dd>${formatEng(RB_STEP, 'V', 4)}</dd>`;
}

cursor('tA', 'Time A', 4.5e-4, 5e-7, 5e-5, 's');
cursor('tB', 'Time B', 4.5e-4, 5e-7, 1.5e-4, 's');
cursor('vA', 'Volt a', 4, 0.002, 3, 'V');
cursor('vB', 'Volt b', 4, 0.002, 2.5, 'V');
setTimeCursorRange();
drawRinging();

$('rbTdiv').addEventListener('change', () => { setTimeCursorRange(); drawRinging(); });
$('rbNew').addEventListener('click', () => { rbParts = newParts(); $('rbResult').textContent = ''; drawRinging(); });

// Mark one typed answer against the true value, within 5 percent.
function judge(name, typed, truth) {
  const guess = parseEng(typed);
  if (isNaN(guess)) return { good: false, html: `${name}: <span class="dim">enter a number</span>` };
  const err = percentError(guess, truth);
  const good = Math.abs(err) <= 5;
  return { good, html: `${name}: <span class="${good ? 'ok' : 'no'}">${good ? '✓' : '✗'} ${err.toFixed(1)}%</span>` };
}

$('rbCheck').addEventListener('click', () => {
  const p = benchCircuit(rbParts, RB_BOX);
  const wd = judge('ω<sub>d</sub>', $('rbWd').value, p.wd);
  const al = judge('α', $('rbAlpha').value, p.alpha);
  let html = wd.html + ' &nbsp; ' + al.html;
  if (wd.good && al.good) {
    html += `<br>This bench: L = ${formatEng(rbParts.L, 'H')}, C = ${formatEng(rbParts.C, 'F')}, ` +
      `R<sub>L</sub> = ${formatEng(rbParts.RL, 'Ω')}, R<sub>total</sub> = ${RB_BOX} + ${R_GEN} + R<sub>L</sub> = ${formatEng(p.R, 'Ω')}. ` +
      'Compare 2αL with the 150 Ω on the box.';
  }
  $('rbResult').innerHTML = html;
});

/* ───────── 6 · find critical damping ───────── */

const CR_STEP = 2;
const DECADES = [1000, 100, 10, 1];
let crParts = newParts();
const digits = [0, 1, 0, 0];

// The resistance set on the decade box.
function boxOhms() {
  return DECADES.reduce((sum, d, i) => sum + d * digits[i], 0);
}

function buildDials() {
  DECADES.forEach((d, i) => {
    const dial = document.createElement('div');
    dial.className = 'dial';
    const name = d >= 1000 ? '×1 kΩ' : `×${d} Ω`;
    dial.innerHTML = `<span>${name}</span><button aria-label="increase ${name}">▲</button>` +
      `<output></output><button aria-label="decrease ${name}">▼</button>`;
    const [up, down] = dial.querySelectorAll('button');
    up.addEventListener('click', () => turn(i, 1));
    down.addEventListener('click', () => turn(i, -1));
    $('dials').appendChild(dial);
  });
}

// Turn one dial by one position; each dial wraps between 0 and 9, as on a decade box.
function turn(i, by) {
  digits[i] = (digits[i] + by + 10) % 10;
  $('crResult').textContent = '';
  drawCritical();
}

// Largest capacitor voltage in the displayed window, as the scope's "Max" measurement reports it.
function maxOnScreen(p, span) {
  let max = 0;
  for (let i = 0; i <= 4000; i++) max = Math.max(max, vCap(p, span * i / 4000, CR_STEP));
  return max;
}

function drawCritical() {
  const tdiv = Number($('crTdiv').value);
  const p = benchCircuit(crParts, boxOhms());
  const zoom = $('crZoom').checked;
  // magnified, 2 V sits on the centre line of the screen
  const vdiv = zoom ? 0.02 : 0.5;
  const pos = zoom ? -CR_STEP / vdiv : -4; // unmagnified, 0 to 4 V fills the screen
  $('dials').querySelectorAll('output').forEach((o, i) => { o.textContent = digits[i]; });
  $('crR').textContent = boxOhms() + ' Ω';
  drawScope($('crScope'), {
    tdiv, t0: -tdiv,
    channels: [
      { fn: stepFn(CR_STEP), vdiv, pos, color: CH1, label: 'source' },
      { fn: (t) => vCap(p, t, CR_STEP), vdiv, pos, color: CH2, label: 'vC' },
    ],
  });
  $('crMax').textContent = maxOnScreen(p, 9 * tdiv).toFixed(3) + ' V';
}

$('crReport').addEventListener('click', () => {
  const p = benchCircuit(crParts, boxOhms());
  const err = percentError(p.R, p.rCrit);
  if (Math.abs(err) <= 10) {
    $('crResult').innerHTML = `<span class="ok">✓ Critically damped within 10%.</span> ` +
      `R<sub>total</sub> = ${boxOhms()} + ${R_GEN} + ${formatEng(crParts.RL, 'Ω')} = ${formatEng(p.R, 'Ω', 4)} (ζ = ${p.zeta.toFixed(2)}). ` +
      `With L = ${formatEng(crParts.L, 'H')} and C = ${formatEng(crParts.C, 'F')}, 2√(L/C) = ${formatEng(p.rCrit, 'Ω', 4)}, ` +
      `so the box setting for exact critical damping is ${formatEng(p.rCrit - R_GEN - crParts.RL, 'Ω', 4)}.`;
  } else if (err < 0) {
    $('crResult').innerHTML = '<span class="no">✗ Still underdamped.</span> The response crosses its final value. Magnify around 2 V and raise R.';
  } else {
    $('crResult').innerHTML = '<span class="no">✗ Overdamped.</span> There is no overshoot, but a smaller R reaches the final value sooner without one.';
  }
});
$('crNew').addEventListener('click', () => { crParts = newParts(); $('crResult').textContent = ''; drawCritical(); });
$('crTdiv').addEventListener('change', drawCritical);
$('crZoom').addEventListener('change', drawCritical);
buildDials();
drawCritical();

/* ───────── 7 · which element to probe ───────── */

const ELEMENTS = {
  vC: { part: 'C', noun: 'capacitor', color: '#2a62a8', min: 0, max: 2,
    text: '<strong>Capacitor.</strong> Starts at 0, since a capacitor voltage cannot jump, and settles at the step voltage. It follows the slow part of the input and rounds off the fast edge: a low-pass shape.' },
  vR: { part: 'R', noun: 'resistor', color: '#2f7a55', min: -0.6, max: 1.2,
    text: '<strong>Resistor.</strong> v<sub>R</sub> = iR, so this trace is the shape of the loop current. It starts at 0, since the inductor current cannot jump, and returns to 0 once the capacitor has charged.' },
  vL: { part: 'L', noun: 'inductor', color: '#b8521c', min: -0.8, max: 1.2,
    text: '<strong>Inductor.</strong> v<sub>L</sub> = L di/dt. At the instant of the step no current flows yet, so the whole step voltage appears across the inductor. It then returns to 0.' },
};

function showElement(name) {
  const e = ELEMENTS[name];
  const p = rlc(330, 22e-3, 47e-9);
  const tMax = 6e-4;
  drawLoop($('schProbe'), e.part, true);
  plot($('prPlot'), {
    x: { min: -5e-5, max: tMax, label: 'time (s)' },
    y: { min: e.min, max: e.max, label: `${e.noun} voltage (V)` },
    series: [{ points: sample((t) => voltages(p, t)[name], -5e-5, tMax, 600), color: e.color }],
    hlines: [{ y: 0, color: '#9a9aa5' }],
  });
  $('prText').innerHTML = e.text;
  document.querySelectorAll('[data-el]').forEach((b) => {
    const on = b.dataset.el === name;
    b.className = on ? 'on' : '';
    b.setAttribute('aria-pressed', on);
  });
}
document.querySelectorAll('[data-el]').forEach((b) => b.addEventListener('click', () => showElement(b.dataset.el)));
showElement('vC');

/* ───────── 9 · self-check ───────── */

selfCheck($('quiz'), [
  { q: 'A series circuit has R = 400 Ω, L = 50 mH and C = 0.2 µF. What are α and ω₀, and which case is it?',
    opts: ['α = 4000 Np/s, ω₀ = 10 000 rad/s: underdamped', 'α = 8000 Np/s, ω₀ = 10 000 rad/s: underdamped', 'α = 4000 Np/s, ω₀ = 100 rad/s: overdamped'], a: 0,
    why: 'α = R/2L = 400 / 0.1 = 4000 Np/s. ω₀ = 1/√(0.05 × 0.2×10⁻⁶) = 10 000 rad/s. α is less than ω₀.' },
  { q: 'R is increased in an underdamped series circuit, and the circuit stays underdamped. What happens to the two poles?',
    opts: ['They move along the real axis', 'They move left along a circle of radius ω₀, toward the negative real axis', 'They move straight up and down'], a: 1,
    why: 'The pole is −α ± jω<sub>d</sub> with α² + ω<sub>d</sub>² = ω₀². Its distance from the origin stays ω₀ while α grows.' },
  { q: 'The ringing period on the screen is 200 µs. What is ω<sub>d</sub>?',
    opts: ['5.00 krad/s', '31.4 krad/s', '1.26 krad/s'], a: 1,
    why: 'ω<sub>d</sub> = 2π / T<sub>d</sub> = 2π / 200 µs = 31 416 rad/s. 1/T<sub>d</sub> = 5.00 kHz is the frequency in hertz.' },
  { q: 'A step of 4 V rings with a first peak of 6.0 V and a second peak of 4.5 V, 100 µs apart. What is α?',
    opts: ['ln(6.0 / 4.5) / 100 µs = 2.88 kNp/s', 'ln(2.0 / 0.5) / 100 µs = 13.9 kNp/s', '(2.0 − 0.5) / 100 µs = 15.0 kNp/s'], a: 1,
    why: 'The heights are measured from the 4 V final value: 2.0 V and 0.5 V. α = ln 4 / 100 µs = 13.9 kNp/s.' },
  { q: 'On the bench, critical damping appears at a smaller resistor setting than 2√(L/C). Why?',
    opts: ['The capacitor loses charge', 'The generator output resistance and the inductor winding resistance are also in series', 'The oscilloscope probe adds series resistance to the loop'], a: 1,
    why: 'The loop damping is set by R<sub>box</sub> + R<sub>g</sub> + R<sub>L</sub>. The box has to supply only what the other two do not.' },
  { q: 'The loop is wired generator, C, L, R, with R ending on the generator ground. You connect the probe tip between C and L and its ground clip between L and R. What happens?',
    opts: ['CH2 shows v<sub>L</sub> correctly', 'The resistor is shorted out, so the circuit changes', 'CH2 shows zero'], a: 1,
    why: 'The probe ground and the generator ground are the same node. The clip ties both ends of R to ground.' },
  { q: 'In a .tran simulation of a ringing circuit, the peaks look clipped and jagged. Which change helps?',
    opts: ['A smaller maximum time step', 'A longer stop time', 'A longer pulse rise time of 1 ms'], a: 0,
    why: 'With a large Δt there are few computed points per ringing period and the true peaks fall between them.' },
]);
