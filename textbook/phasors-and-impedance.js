// B EE 200 course text, chapter "Phasors and Impedance": circuit figures and interactive figures.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { cx, add, sub, mul, div, abs, angle, polar, zR, zC, zL } from '../lib/complex.js';
import { plot, sample } from '../lib/plot.js';
import { drawScope, steps125 } from '../lib/scope.js';
import { schematic } from '../lib/schematic.js';
import { initChapter } from '../lib/book.js';

const BLUE = '#2a62a8', ORANGE = '#b8521c', RED = '#b33366', GREEN = '#217a4e', GRAY = '#6a6975';

/* ───────── text helpers ───────── */

// A number with `digits` significant digits, without exponent notation or a negative zero.
function num(x, digits = 4) {
  if (Math.abs(x) < 1e-9) return '0';
  return String(Number(x.toPrecision(digits))).replace('-', '−');
}

// An angle in degrees with one decimal.
function deg(a) {
  return (Math.abs(a) < 0.05 ? 0 : a).toFixed(1).replace('-', '−') + '°';
}

// Rectangular form "a + jb" of a complex number.
function rect(z) {
  const im = Math.abs(z.im) < 1e-9 ? 0 : z.im;
  return `${num(z.re)} ${im < 0 ? '−' : '+'} j${num(Math.abs(im))}`;
}

// Polar form "M ∠θ".
function pol(z) {
  return `${num(abs(z))} ∠${deg(abs(z) < 1e-9 ? 0 : angle(z))}`;
}

// Fill a <dl> from [term, value] pairs.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join('');
}

// Set the viewBox width of a plot to its width on screen, so its text keeps a readable size.
function fitWidth(svg, height, max) {
  const width = Math.round(Math.min(max, Math.max(280, svg.clientWidth || max)));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
}

// Mark one button of a group as the chosen one.
function choose(buttons, chosen) {
  buttons.forEach((b) => {
    b.className = b === chosen ? 'on' : '';
    b.setAttribute('aria-pressed', b === chosen);
  });
}

/* ───────── drawing vectors in a complex plane ───────── */

// Draw axes and arrows in `svg`, scaled so every arrow fits, with equal units on both axes.
// arrows: [{ from (complex, default 0), to, color, width, dash, label, mid, dx, dy }]
//   mid: write the label beside the middle of the arrow instead of past its tip; dy: dx, dy: shift it right, down (pixels)
// opts: { circle: radius, reach: minimum half-size of the plane, axes: [reName, imName] }
// Returns toXY(z) for the caller's own marks.
function drawPlane(svg, arrows, opts = {}) {
  svg.textContent = '';
  const [, , W, H] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const pad = 34;
  const points = [cx(0), ...arrows.flatMap((a) => [a.from || cx(0), a.to])];
  if (opts.reach) points.push(cx(opts.reach, opts.reach), cx(-opts.reach, -opts.reach));
  const res = points.map((p) => p.re), ims = points.map((p) => p.im);
  const minRe = Math.min(...res), maxRe = Math.max(...res), minIm = Math.min(...ims), maxIm = Math.max(...ims);
  const scale = Math.min((W - 2 * pad) / (maxRe - minRe || 1), (H - 2 * pad) / (maxIm - minIm || 1));
  const midRe = (minRe + maxRe) / 2, midIm = (minIm + maxIm) / 2;
  const toXY = (z) => [W / 2 + (z.re - midRe) * scale, H / 2 - (z.im - midIm) * scale];
  const text = { 'font-size': 13, 'font-family': '"Source Sans 3", sans-serif' };

  const [ox, oy] = toXY(cx(0));
  svgEl('line', { x1: 4, y1: oy, x2: W - 4, y2: oy, stroke: '#aaa59a' }, svg);
  svgEl('line', { x1: ox, y1: 4, x2: ox, y2: H - 4, stroke: '#aaa59a' }, svg);
  const [reName, imName] = opts.axes || ['Re', 'Im'];
  svgEl('text', { ...text, fill: GRAY, x: W - 4, y: oy + 15, 'text-anchor': 'end' }, svg, reName);
  svgEl('text', { ...text, fill: GRAY, x: ox + 6, y: 14 }, svg, imName);
  if (opts.circle) svgEl('circle', { cx: ox, cy: oy, r: opts.circle * scale, fill: 'none', stroke: '#e3ded4' }, svg);

  // boxes of labels already written (starting with the axis names), so the next one can move out of the way
  const placed = [{ x: W - 14, y: oy + 15, width: 22 }, { x: ox + 16, y: 14, width: 22 }];
  const labels = [];
  for (const a of arrows) {
    const [x1, y1] = toXY(a.from || cx(0));
    const [x2, y2] = toXY(a.to);
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1) continue;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    svgEl('line', { x1, y1, x2, y2, stroke: a.color, 'stroke-width': a.width || 2.5, 'stroke-dasharray': a.dash || '' }, svg);
    const head = Math.min(10, len);
    const corner = (da) => `${x2 - head * Math.cos(ang + da)},${y2 - head * Math.sin(ang + da)}`;
    svgEl('path', { d: `M${x2},${y2} L${corner(0.42)} L${corner(-0.42)} Z`, fill: a.color }, svg);
    const dx = a.dx || 0, dy = a.dy || 0;
    if (a.label && a.mid) labels.push({ a, x: (x1 + x2) / 2 - 16 * Math.sin(ang), y: (y1 + y2) / 2 + 16 * Math.cos(ang) + 4 + dy });
    else if (a.label) labels.push({ a, x: x2 + 13 * Math.cos(ang) + dx, y: y2 + 13 * Math.sin(ang) + 4 + dy });
  }
  for (const { a, x, y } of labels) {
    const width = 7.5 * a.label.length;
    const lx = Math.min(W - width / 2 - 2, Math.max(width / 2 + 2, x));
    let ly = Math.min(H - 5, Math.max(13, y));
    const clash = (yy) => placed.some((p) => Math.abs(p.x - lx) < (p.width + width) / 2 && Math.abs(p.y - yy) < 14);
    for (let step = 14; clash(ly) && step < 80; step += 14) {
      const up = ly - step, down = ly + step;
      if (up >= 13 && !clash(up)) ly = up;
      else if (down <= H - 5 && !clash(down)) ly = down;
    }
    placed.push({ x: lx, y: ly, width });
    svgEl('text', { ...text, 'font-weight': 700, fill: a.color, x: lx, y: ly, 'text-anchor': 'middle',
      stroke: '#fff', 'stroke-width': 3.5, 'paint-order': 'stroke' }, svg, a.label);
  }
  return toXY;
}

/* ───────── circuit figures ───────── */

// A series loop: source on the left, R along the top, C down the right side to ground.
function drawSeries(id, { source, rValue, cValue, voltages }) {
  const s = schematic($(id));
  s.acsource(100, 160, 100, 40, { label: source, side: -1 });
  s.resistor(100, 40, 260, 40, { label: 'R', value: rValue });
  s.capacitor(260, 40, 260, 160, { label: cValue[0], value: cValue[1] });
  s.wire([[260, 160], [100, 160]]);
  s.ground(180, 160);
  s.dot(180, 160);
  if (voltages) s.vlabel(236, 70, 236, 132, 'vC');
}
drawSeries('rcSch', { source: 'vs', rValue: '', cValue: ['C', ''], voltages: true });
drawSeries('ex5Sch', { source: '3∠0° V', rValue: '1500 Ω', cValue: ['ZC', '−j1300 Ω'] });

// The three elements of the element-impedance example, all across one source.
function drawThree() {
  const s = schematic($('threeSch'));
  s.acsource(70, 135, 70, 30, { label: '2∠0° V', side: -1 });
  s.wire([[70, 30], [350, 30]]);
  s.wire([[70, 135], [350, 135]]);
  s.resistor(150, 30, 150, 135, { label: '330 Ω' });
  s.inductor(250, 30, 250, 135, { label: '22 mH' });
  s.capacitor(350, 30, 350, 135, { label: '0.47 µF' });
  for (const x of [150, 250]) { s.dot(x, 30); s.dot(x, 135); }
  s.ground(200, 135);
}
drawThree();

// Current source into R and L in parallel.
function drawParallelRL() {
  const s = schematic($('rlSch'));
  s.isource(100, 155, 100, 35, { label: '6∠0° mA', side: -1 });
  s.wire([[100, 35], [290, 35]]);
  s.wire([[100, 155], [290, 155]]);
  s.resistor(190, 35, 190, 155, { label: 'R', value: '820 Ω', side: -1 });
  s.inductor(290, 35, 290, 155, { label: 'L', value: '33 mH' });
  s.dot(190, 35);
  s.dot(190, 155);
  s.ground(145, 155);
  s.vlabel(220, 55, 220, 135, 'V');
}
drawParallelRL();

// Source, series R1, shunt C, series L to terminal a, load to terminal b.
function drawThevenin() {
  const s = schematic($('thSch'));
  s.acsource(70, 155, 70, 45, { label: 'Vs', side: -1 });
  s.resistor(70, 45, 170, 45, { label: 'R1' });
  s.capacitor(170, 45, 170, 155, { label: 'C' });
  s.inductor(170, 45, 290, 45, { label: 'L' });
  s.wire([[290, 45], [370, 45]]);
  s.resistor(370, 45, 370, 155, { label: 'RL' });
  s.wire([[370, 155], [70, 155]]);
  s.dot(170, 45);
  s.dot(170, 155);
  s.ground(120, 155);
  s.terminal(315, 45);
  s.terminal(315, 155);
  s.text(315, 33, 'a', 'middle');
  s.text(315, 175, 'b', 'middle');
}
drawThevenin();

// The voltage and current phasors of R, L and C, drawn from the impedances themselves.
function drawElementDiagrams() {
  const v = cx(1, 0);
  const items = [['pdR', zR(1)], ['pdL', zL(1, 1)], ['pdC', zC(1, 1)]];
  for (const [id, z] of items) {
    // only the angle matters here: draw the current at a fixed length of 0.65
    const i = polar(0.65, angle(div(v, z)));
    const inPhase = Math.abs(angle(z)) < 1;
    drawPlane($(id), [
      { to: v, color: BLUE, width: inPhase ? 5 : 3, label: 'V' },
      { to: i, color: RED, label: 'I', dx: inPhase ? 0 : 10, dy: inPhase ? -15 : 0 },
    ], { reach: 1.05 });
    const name = { pdR: 'Resistor', pdL: 'Inductor', pdC: 'Capacitor' }[id];
    svgEl('text', { x: 4, y: 14, 'font-size': 13, 'font-weight': 700, fill: '#26252e' }, $(id), name);
  }
}
drawElementDiagrams();

/* ───────── interactive: complex arithmetic ───────── */

const calc = { op: 'mul', a: polar(2, 30), b: polar(1.5, 60) };
const calcSliders = {};
let calcSyncing = false; // true while the sliders are being moved to match typed values

// Show the rectangular parts of A or B in its two entry boxes.
function fillBoxes(which) {
  $(which + 'Re').value = Number(calc[which].re.toFixed(3));
  $(which + 'Im').value = Number(calc[which].im.toFixed(3));
}

// Redraw the plane and readouts for the current A, B and operation.
function drawCalc() {
  const { a, b, op } = calc;
  const result = { mul: () => mul(a, b), div: () => div(a, b), add: () => add(a, b), conj: () => cx(a.re, -a.im) }[op]();
  const name = { mul: 'A×B', div: 'A÷B', add: 'A+B', conj: 'A*' }[op];
  const arrows = [{ to: a, color: BLUE, label: 'A' }];
  if (op !== 'conj') arrows.push({ to: b, color: ORANGE, label: 'B' });
  if (op === 'add') arrows.push({ from: a, to: result, color: ORANGE, dash: '5 4', width: 1.5 });
  arrows.push({ to: result, color: RED, label: name });
  drawPlane($('cxPlane'), arrows, { circle: 1 });

  const rows = [['A', `${rect(a)} = ${pol(a)}`]];
  if (op !== 'conj') rows.push(['B', `${rect(b)} = ${pol(b)}`]);
  rows.push([name, `${rect(result)} = ${pol(result)}`]);
  if (op === 'mul') rows.push(['Rule', `${num(abs(a))} × ${num(abs(b))} = ${num(abs(result))}; ${deg(angle(a))} + ${deg(angle(b))} = ${deg(angle(a) + angle(b))}`]);
  if (op === 'div') rows.push(['Rule', `${num(abs(a))} ÷ ${num(abs(b))} = ${num(abs(result))}; ${deg(angle(a))} − (${deg(angle(b))}) = ${deg(angle(a) - angle(b))}`]);
  if (op === 'conj') rows.push(['A × A*', `${num(mul(a, result).re)} = |A|²`]);
  readout('cxOut', rows);
}

// Magnitude and angle sliders for one of the two numbers.
function calcPair(which, label) {
  let mag = abs(calc[which]), ang = angle(calc[which]);
  const store = () => {
    if (calcSyncing || !calcSliders[which]) return;
    calc[which] = polar(mag, ang);
    fillBoxes(which);
    drawCalc();
  };
  const m = slider($('cxSliders'), { label: `|${label}|`, min: 0.1, max: 5, value: mag, step: 0.05, format: (v) => v.toFixed(2) }, (v) => { mag = v; store(); });
  const t = slider($('cxSliders'), { label: `∠${label}`, min: -180, max: 180, value: ang, step: 1, format: (v) => deg(v) }, (v) => { ang = v; store(); });
  calcSliders[which] = { m, t };
}

// Take typed rectangular parts, and move that number's sliders to match.
function typed(which) {
  const re = parseFloat($(which + 'Re').value), im = parseFloat($(which + 'Im').value);
  if (!isFinite(re) || !isFinite(im) || (re === 0 && im === 0)) return;
  // keep within the range the plane and sliders are made for
  const clipped = Math.min(1, 5 / Math.hypot(re, im));
  const z = cx(re * clipped, im * clipped);
  calcSyncing = true;
  calcSliders[which].m.set(abs(z));
  calcSliders[which].t.set(angle(z));
  calcSyncing = false;
  calc[which] = z;
  drawCalc();
}

calcPair('a', 'A');
calcPair('b', 'B');
for (const which of ['a', 'b']) {
  fillBoxes(which);
  for (const part of ['Re', 'Im']) $(which + part).addEventListener('change', () => { typed(which); fillBoxes(which); });
}
const opButtons = [...document.querySelectorAll('[data-op]')];
opButtons.forEach((button) => button.addEventListener('click', () => {
  calc.op = button.dataset.op;
  choose(opButtons, button);
  drawCalc();
}));
choose(opButtons, opButtons[0]);
drawCalc();

/* ───────── interactive: rotating phasor ───────── */

const rot = { Vm: 3, phi: 30, wt: 60, playing: false, last: 0, ready: false };

// Draw the rotating arrow and the cosine it casts.
function drawRotating() {
  if (!rot.ready) return;
  const phasor = polar(rot.Vm, rot.phi);
  const turning = polar(rot.Vm, rot.phi + rot.wt);
  const toXY = drawPlane($('rotPlane'), [
    { to: phasor, color: GRAY, dash: '5 4', width: 1.8, label: 'V' },
    { to: turning, color: BLUE },
  ], { circle: rot.Vm, reach: 5.2 });
  const [x, y] = toXY(turning);
  const [sx, sy] = toXY(cx(turning.re, 0));
  svgEl('line', { x1: x, y1: y, x2: sx, y2: sy, stroke: BLUE, 'stroke-dasharray': '3 3' }, $('rotPlane'));
  svgEl('circle', { cx: sx, cy: sy, r: 5, fill: RED }, $('rotPlane'));

  const v = (a) => rot.Vm * Math.cos((a + rot.phi) * Math.PI / 180);
  fitWidth($('rotWave'), 250, 440);
  plot($('rotWave'), {
    x: { min: 0, max: 720, label: 'ωt (degrees)', eng: false },
    y: { min: -5.5, max: 5.5, label: 'v (V)' },
    series: [{ points: sample(v, 0, 720), color: BLUE }],
    vlines: [{ x: rot.wt, color: GRAY }],
    marks: [{ x: rot.wt, y: v(rot.wt), color: RED }],
  });
  readout('rotOut', [
    ['Phasor V', `${pol(phasor)} V`],
    ['V e<sup>jωt</sup>', `${rect(turning)} V`],
    ['v = real part', `${num(turning.re, 3)} V`],
  ]);
}

const rotAngle = (() => {
  slider($('rotSliders'), { label: 'Amplitude V<sub>m</sub>', min: 0.5, max: 5, value: rot.Vm, step: 0.1, format: (v) => v.toFixed(1) + ' V' }, (v) => { rot.Vm = v; drawRotating(); });
  slider($('rotSliders'), { label: 'Phase φ', min: -180, max: 180, value: rot.phi, step: 5, format: (v) => deg(v) }, (v) => { rot.phi = v; drawRotating(); });
  return slider($('rotSliders'), { label: 'Angle ωt', min: 0, max: 720, value: rot.wt, step: 1, format: (v) => v.toFixed(0) + '°' }, (v) => { rot.wt = v; drawRotating(); });
})();
rot.ready = true;
drawRotating();

// Advance the angle while playing: one period in 6 s of screen time.
function animate(stamp) {
  if (!rot.playing) return;
  if (rot.last) rotAngle.set((rot.wt + (stamp - rot.last) * 360 / 6000) % 720);
  rot.last = stamp;
  requestAnimationFrame(animate);
}
$('playBtn').addEventListener('click', () => {
  rot.playing = !rot.playing;
  rot.last = 0;
  $('playBtn').textContent = rot.playing ? 'Pause' : 'Play';
  $('playBtn').setAttribute('aria-pressed', rot.playing);
  if (rot.playing) requestAnimationFrame(animate);
});

/* ───────── interactive: adding two sinusoids ───────── */

const sum = { v1: 3, p1: 0, v2: 2, p2: 90, ready: false };

// Draw the two phasors tip to tail and the three waveforms.
function drawSum() {
  if (!sum.ready) return;
  const a = polar(sum.v1, sum.p1), b = polar(sum.v2, sum.p2), s = add(a, b);
  drawPlane($('addPlane'), [
    { to: a, color: BLUE, label: 'V1' },
    { from: a, to: s, color: ORANGE, label: 'V2', mid: true },
    { to: s, color: RED, label: 'V1+V2' },
  ], { reach: 2 });

  const wave = (amp, phase) => (wt) => amp * Math.cos((wt + phase) * Math.PI / 180);
  const f1 = wave(sum.v1, sum.p1), f2 = wave(sum.v2, sum.p2);
  const fromPhasor = wave(abs(s), abs(s) < 1e-9 ? 0 : angle(s));
  const top = Math.max(4, Math.ceil(sum.v1 + sum.v2));
  fitWidth($('addWave'), 260, 440);
  plot($('addWave'), {
    x: { min: 0, max: 720, label: 'ωt (degrees)', eng: false },
    y: { min: -top * 1.15, max: top * 1.15, label: 'volts' },
    series: [
      { points: sample(f1, 0, 720), color: BLUE, width: 1.6 },
      { points: sample(f2, 0, 720), color: ORANGE, width: 1.6 },
      { points: sample((x) => f1(x) + f2(x), 0, 720), color: '#f3c3d6', width: 6 },
      { points: sample(fromPhasor, 0, 720), color: RED, width: 1.8 },
    ],
  });
  readout('addOut', [
    ['V1', `${pol(a)} V = ${rect(a)} V`],
    ['V2', `${pol(b)} V = ${rect(b)} V`],
    ['V1 + V2', `${rect(s)} V = ${pol(s)} V`],
    ['Amplitudes added', `${num(sum.v1 + sum.v2, 3)} V`],
  ]);
}

// Amplitude and phase sliders for one term of the sum.
function sumSliders(box, n) {
  slider($(box), { label: `Amplitude V${n}`, min: 0, max: 5, value: sum['v' + n], step: 0.1, format: (v) => v.toFixed(1) + ' V' }, (v) => { sum['v' + n] = v; drawSum(); });
  slider($(box), { label: `Phase φ${n}`, min: -180, max: 180, value: sum['p' + n], step: 5, format: (v) => deg(v) }, (v) => { sum['p' + n] = v; drawSum(); });
}
sumSliders('addSliders1', 1);
sumSliders('addSliders2', 2);
sum.ready = true;
drawSum();

/* ───────── interactive: long way against phasor ───────── */

const VS = 3;          // source amplitude of the series RC circuit, volts
const C1 = 68e-9;      // its capacitor, farads
const R1 = 1500;       // its resistor, ohms
const rc = { R: R1, f: 1800, ready: false };

// Solve the series RC both ways and plot three periods.
function drawLongWay() {
  if (!rc.ready) return;
  const w = 2 * Math.PI * rc.f, x = w * rc.R * C1, tau = rc.R * C1, T = 1 / rc.f;
  // from the differential equation: v = A cos wt + B sin wt
  const A = VS / (1 + x * x), B = x * A;
  const long = (t) => A * Math.cos(w * t) + B * Math.sin(w * t);
  // from phasors
  const vc = div(cx(VS), cx(1, x));
  const phasor = (t) => abs(vc) * Math.cos(w * t + angle(vc) * Math.PI / 180);
  // natural response that makes the capacitor start uncharged
  const full = (t) => long(t) - A * Math.exp(-t / tau);

  const series = [
    { points: sample((t) => VS * Math.cos(w * t), 0, 3 * T, 400), color: '#9a9aa5', width: 1.6, label: 'source' },
    { points: sample(long, 0, 3 * T, 400), color: '#a9c6ee', width: 6, label: 'long way' },
    { points: sample(phasor, 0, 3 * T, 400), color: BLUE, dash: '7 5', label: 'phasor' },
  ];
  if ($('rcRest').checked) series.push({ points: sample(full, 0, 3 * T, 600), color: RED, label: 'from rest' });
  fitWidth($('rcPlot'), 300, 700);
  plot($('rcPlot'), {
    x: { min: 0, max: 3 * T, label: 'time (s)' },
    y: { min: -6.2, max: 3.4, label: 'volts' },
    legend: 'bl',
    series,
  });
  readout('rcOut', [
    ['ωRC', num(x)],
    ['Long way', `A = ${num(A)} V, B = ${num(B)} V, so ${num(Math.hypot(A, B))} V ∠${deg(-Math.atan2(B, A) * 180 / Math.PI)}`],
    ['Phasor', `${num(VS)} / (1 + j${num(x)}) = ${pol(vc)} V`],
    ['Time constant RC', formatEng(tau, 's')],
    ['Period 1/f', formatEng(T, 's')],
  ]);
}

slider($('rcSliders'), { label: 'Frequency f', min: 100, max: 20000, value: rc.f, log: true, step: 'any', format: (v) => formatEng(v, 'Hz') }, (v) => { rc.f = v; drawLongWay(); });
slider($('rcSliders'), { label: 'Resistance R', min: 100, max: 20000, value: rc.R, log: true, step: 'any', format: (v) => formatEng(v, 'Ω') }, (v) => { rc.R = v; drawLongWay(); });
$('rcRest').addEventListener('change', drawLongWay);
rc.ready = true;
drawLongWay();

/* ───────── interactive: series RLC ───────── */

const L2 = 22e-3, C2 = 0.22e-6, VS2 = 2; // inductor, capacitor and source amplitude
const rlc = { R: 220, f: 1500, ready: false };

// Draw the impedance plane and the voltage phasors of the series RLC circuit.
function drawRlc() {
  if (!rlc.ready) return;
  const r = zR(rlc.R), xl = zL(L2, rlc.f), xc = zC(C2, rlc.f);
  const z = add(add(r, xl), xc);
  const i = div(cx(VS2), z);
  const vr = mul(i, r), vl = mul(i, xl), vc = mul(i, xc);
  const net = add(xl, xc);

  // R along the real axis, then the two reactances drawn side by side from its tip, then Z
  const off = cx(Math.max(abs(z), abs(xl), abs(xc)) * 0.03, 0);
  drawPlane($('zPlane'), [
    { to: r, color: GREEN, label: 'R' },
    { from: sub(r, off), to: add(sub(r, off), xl), color: ORANGE, width: 1.8, label: 'jXL' },
    { from: add(r, off), to: add(add(r, off), xc), color: '#6446b9', width: 1.8, label: 'jXC' },
    { from: r, to: z, color: GRAY, dash: '5 4', label: 'jX', mid: true },
    { to: z, color: RED, label: 'Z' },
  ], { reach: 200 });

  const vOff = cx(Math.max(abs(vl), abs(vc), VS2) * 0.015, 0);
  const u = polar(1, angle(i) + 90); // sideways, at right angles to the current
  const shift = mul(cx(abs(vOff)), u);
  const afterL = add(vr, vl);
  drawPlane($('vPlane'), [
    { to: vr, color: GREEN, label: 'VR' },
    { from: add(vr, shift), to: add(afterL, shift), color: ORANGE, label: 'VL' },
    { from: sub(afterL, shift), to: sub(add(afterL, vc), shift), color: '#6446b9', label: 'VC' },
    { to: cx(VS2), color: RED, label: 'Vs' },
  ], { reach: 1.5 });

  let kind = 'resistive: current in phase with the source';
  if (net.im > 0.5) kind = 'inductive: current lags the source';
  if (net.im < -0.5) kind = 'capacitive: current leads the source';
  readout('rlcOut', [
    ['X<sub>L</sub>, X<sub>C</sub>', `${num(xl.im)} Ω, ${num(xc.im)} Ω`],
    ['Z', `${rect(z)} Ω = ${pol(z)} Ω`],
    ['I', `${formatEng(abs(i), 'A', 4)} ∠${deg(angle(i))}`],
    ['V<sub>R</sub>', `${pol(vr)} V`],
    ['V<sub>L</sub>', `${pol(vl)} V`],
    ['V<sub>C</sub>', `${pol(vc)} V`],
    ['KVL sum', `${pol(add(add(vr, vl), vc))} V`],
    ['Behavior', kind],
  ]);
}

slider($('rlcSliders'), { label: 'Frequency f', min: 500, max: 10000, value: rlc.f, log: true, step: 'any', format: (v) => formatEng(v, 'Hz') }, (v) => { rlc.f = v; drawRlc(); });
slider($('rlcSliders'), { label: 'Resistance R', min: 47, max: 1000, value: rlc.R, log: true, step: 'any', format: (v) => formatEng(v, 'Ω') }, (v) => { rlc.R = v; drawRlc(); });
rlc.ready = true;
drawRlc();

/* ───────── interactive: response against frequency and on the scope ───────── */

const fr = { f: 1800, out: 'C', ready: false };
const F_MIN = 50, F_MAX = 50000;

// The transfer function of the series RC at frequency f, output across C or R.
function transfer(f, out) {
  const zc = zC(C1, f), r = zR(R1);
  return div(out === 'C' ? zc : r, add(r, zc));
}

// The smallest 1-2-5 volts per division that shows a sinusoid of this amplitude within 3 divisions.
function voltsPerDiv(amplitude) {
  return steps125(0.001, 100).find((v) => 3 * v >= amplitude);
}

// A 10-division screen of a source and an output that is `h` times it.
function scopePair(svg, f, sourceAmp, h, labels) {
  const w = 2 * Math.PI * f;
  const source = (t) => sourceAmp * Math.cos(w * t);
  const output = (t) => sourceAmp * abs(h) * Math.cos(w * t + angle(h) * Math.PI / 180);
  const tdiv = steps125(1e-7, 1).find((d) => 10 * d >= 2 / f);
  const vdiv = voltsPerDiv(sourceAmp); // both channels alike, so heights compare by eye
  drawScope(svg, {
    tdiv, t0: -0.5 / f,
    channels: [
      { fn: source, vdiv, label: labels[0] },
      { fn: output, vdiv, label: labels[1] },
    ],
  });
}

// Redraw the two response curves, the scope and the readouts.
function drawResponse() {
  if (!fr.ready) return;
  const h = transfer(fr.f, fr.out);
  const fc = 1 / (2 * Math.PI * R1 * C1);
  const x = { min: F_MIN, max: F_MAX, log: true, label: 'frequency (Hz)' };
  fitWidth($('magPlot'), 240, 440);
  fitWidth($('phPlot'), 240, 440);
  plot($('magPlot'), {
    x, y: { min: 0, max: 1.1, label: `|V${fr.out} / Vs|` },
    series: [{ points: sample((f) => abs(transfer(f, fr.out)), F_MIN, F_MAX, 300, true), color: BLUE }],
    vlines: [{ x: fc, color: '#9a9aa5' }],
    marks: [{ x: fr.f, y: abs(h), color: RED }],
  });
  plot($('phPlot'), {
    x, y: { min: -95, max: 95, label: 'angle (degrees)' },
    series: [{ points: sample((f) => angle(transfer(f, fr.out)), F_MIN, F_MAX, 300, true), color: BLUE }],
    vlines: [{ x: fc, color: '#9a9aa5' }],
    marks: [{ x: fr.f, y: angle(h), color: RED }],
  });
  scopePair($('frScope'), fr.f, VS, h, ['CH1', 'CH2']);
  const dt = angle(h) / 360 / fr.f;
  readout('frOut', [
    ['H = V<sub>out</sub> / V<sub>s</sub>', pol(h)],
    ['CH1 peak-to-peak', `${num(2 * VS)} V`],
    ['CH2 peak-to-peak', `${formatEng(2 * VS * abs(h), 'V', 4)}`],
    ['Time shift', `CH2 ${dt >= 0 ? 'leads' : 'lags'} by ${formatEng(Math.abs(dt), 's', 4)}`],
    ['1/(2πRC)', formatEng(fc, 'Hz', 4)],
  ]);
}

slider($('frSliders'), { label: 'Frequency f', min: F_MIN, max: F_MAX, value: fr.f, log: true, step: 'any', format: (v) => formatEng(v, 'Hz') }, (v) => { fr.f = v; drawResponse(); });
const outButtons = [...document.querySelectorAll('[data-out]')];
outButtons.forEach((button) => button.addEventListener('click', () => {
  fr.out = button.dataset.out;
  choose(outButtons, button);
  drawResponse();
}));
choose(outButtons, outButtons[0]);
fr.ready = true;
drawResponse();

// The predicted screen of the worked example: 2.2 kΩ and 33 nF at 2.5 kHz, 4 V peak-to-peak.
function drawExampleScope() {
  const h = div(cx(1), cx(1, 2 * Math.PI * 2500 * 2200 * 33e-9));
  scopePair($('ex8Scope'), 2500, 2, h, ['CH1', 'CH2']);
}
drawExampleScope();

// Plots are sized to their boxes, so redraw them when the window width changes.
window.addEventListener('resize', () => {
  drawRotating();
  drawSum();
  drawLongWay();
  drawResponse();
});

initChapter('phasors-and-impedance');
