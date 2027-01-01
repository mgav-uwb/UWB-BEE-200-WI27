// B EE 200 course text, chapter "How a Circuit Simulator Works": a small circuit solver and the figures.
//
// The solver handles resistors, capacitors, inductors and independent sources. A circuit is a list of
// parts { type: 'R' | 'C' | 'L' | 'V' | 'I', name, a, b, value }, with node names as strings and '0' for
// ground. For a V source `a` is the plus terminal. For an I source the current leaves node `a` and
// enters node `b`, as in a netlist line "I1 a b value".

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';
import { plot, sample } from '../lib/plot.js';
import { cx, add, sub, mul, div, abs, angle, zR, zC, zL, inv } from '../lib/complex.js';
import { initChapter } from '../lib/book.js';

const BLUE = '#2a62a8', GREEN = '#217a4e', ORANGE = '#b8521c', PINK = '#b33366', GRAY = '#9a9aa5';

/* ───────── linear solvers ───────── */

// Gaussian elimination with partial pivoting, then back substitution. A is n by n, rhs has n entries.
// Returns { x } or, when a column has no usable pivot, { singular: column }.
function solveReal(A, rhs) {
  const n = rhs.length;
  const M = A.map((row, r) => [...row, rhs[r]]);
  const scale = Math.max(1e-300, ...A.map((row) => Math.max(...row.map(Math.abs))));
  for (let col = 0; col < n; col++) {
    let best = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[best][col])) best = r;
    if (Math.abs(M[best][col]) < 1e-12 * scale) return { singular: col };
    [M[col], M[best]] = [M[best], M[col]];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) sum -= M[r][c] * x[c];
    x[r] = sum / M[r][r];
  }
  return { x };
}

// The same elimination with complex entries, for AC analysis.
function solveComplex(A, rhs) {
  const n = rhs.length;
  const M = A.map((row, r) => [...row, rhs[r]]);
  for (let col = 0; col < n; col++) {
    let best = col;
    for (let r = col + 1; r < n; r++) if (abs(M[r][col]) > abs(M[best][col])) best = r;
    [M[col], M[best]] = [M[best], M[col]];
    for (let r = col + 1; r < n; r++) {
      const factor = div(M[r][col], M[col][col]);
      for (let c = col; c <= n; c++) M[r][c] = sub(M[r][c], mul(factor, M[col][c]));
    }
  }
  const x = new Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) sum = sub(sum, mul(M[r][c], x[c]));
    x[r] = div(sum, M[r][r]);
  }
  return x;
}

/* ───────── stamping ───────── */

// Add a conductance g between rows p and q of G. A row number of -1 is ground, which has no row.
function stampConductance(G, p, q, g) {
  if (p >= 0) G[p][p] += g;
  if (q >= 0) G[q][q] += g;
  if (p >= 0 && q >= 0) { G[p][q] -= g; G[q][p] -= g; }
}

// Add a current source that takes current I out of row p and pushes it into row q.
function stampCurrent(rhs, p, q, I) {
  if (p >= 0) rhs[p] -= I;
  if (q >= 0) rhs[q] += I;
}

// Add the extra row and column of voltage source number k (plus at row p, minus at row q).
function stampVoltage(G, rhs, k, p, q, V) {
  if (p >= 0) { G[p][k] += 1; G[k][p] += 1; }
  if (q >= 0) { G[q][k] -= 1; G[k][q] -= 1; }
  rhs[k] = V;
}

// Build the modified nodal analysis system for resistors and sources.
function buildSystem(parts, nodes) {
  const sources = parts.filter((p) => p.type === 'V');
  const n = nodes.length + sources.length;
  const G = Array.from({ length: n }, () => new Array(n).fill(0));
  const rhs = new Array(n).fill(0);
  const row = (name) => nodes.indexOf(name);
  for (const part of parts) {
    if (part.type === 'R') stampConductance(G, row(part.a), row(part.b), 1 / part.value);
    if (part.type === 'I') stampCurrent(rhs, row(part.a), row(part.b), part.value);
  }
  sources.forEach((part, i) => stampVoltage(G, rhs, nodes.length + i, row(part.a), row(part.b), part.value));
  return { G, rhs, sources };
}

// The node names of a circuit other than ground, in order of first appearance.
function nodeNames(parts) {
  const names = [];
  for (const part of parts) for (const n of [part.a, part.b]) if (n !== '0' && !names.includes(n)) names.push(n);
  return names;
}

// Solve a resistive circuit. Returns { v: { node: volts }, i: { source name: amperes } } or null.
function solveCircuit(parts) {
  const nodes = nodeNames(parts);
  const { G, rhs, sources } = buildSystem(parts, nodes);
  const result = solveReal(G, rhs);
  if (!result.x) return null;
  const v = { 0: 0 }, i = {};
  nodes.forEach((name, k) => { v[name] = result.x[k]; });
  sources.forEach((s, k) => { i[s.name] = result.x[nodes.length + k]; });
  return { v, i };
}

/* ───────── transient analysis ───────── */

// Currents and voltages of the capacitors and inductors just after the sources switch on at t = 0, for a
// circuit at rest: each capacitor is then a 0 V source and each inductor carries no current.
function initialState(parts) {
  const atZero = parts.map((p) => {
    if (p.type === 'C') return { ...p, type: 'V', value: 0 };
    if (p.type === 'L') return { ...p, type: 'I', value: 0 };
    return p;
  });
  const s = solveCircuit(atZero);
  const state = {};
  for (const p of parts) {
    if (p.type === 'C') state[p.name] = { v: 0, i: s.i[p.name] };
    if (p.type === 'L') state[p.name] = { v: s.v[p.a] - s.v[p.b], i: 0 };
  }
  return state;
}

// The conductance and current source that stand for one capacitor or inductor during one time step.
// The source current J is counted from node b to node a (into node a).
function companion(part, old, dt, method) {
  const trap = method === 'trap';
  if (part.type === 'C') {
    const g = (trap ? 2 : 1) * part.value / dt;
    return { g, J: g * old.v + (trap ? old.i : 0) };
  }
  const g = dt / ((trap ? 2 : 1) * part.value);
  // the inductor current flows from a to b, so its source is negative by the convention above
  return { g, J: -(old.i + (trap ? g * old.v : 0)) };
}

// Advance one time step: replace each C and L by its companion, solve, and update the stored values.
function step(parts, state, dt, method) {
  const resistive = [];
  const models = {};
  for (const p of parts) {
    if (p.type !== 'C' && p.type !== 'L') { resistive.push(p); continue; }
    const m = companion(p, state[p.name], dt, method);
    models[p.name] = m;
    resistive.push({ type: 'R', a: p.a, b: p.b, value: 1 / m.g });
    resistive.push({ type: 'I', a: p.b, b: p.a, value: m.J });
  }
  const s = solveCircuit(resistive);
  for (const p of parts) {
    if (p.type !== 'C' && p.type !== 'L') continue;
    const v = s.v[p.a] - s.v[p.b];
    state[p.name] = { v, i: models[p.name].g * v - models[p.name].J };
  }
  return s;
}

// Run `count` steps of size dt and return [[t, value(state)], ...] starting at t = 0.
function transient(parts, dt, count, method, value) {
  const state = initialState(parts);
  const points = [[0, value(state)]];
  for (let n = 1; n <= count; n++) {
    step(parts, state, dt, method);
    points.push([n * dt, value(state)]);
  }
  return points;
}

/* ───────── display helpers ───────── */

// A number for a matrix cell: up to four significant digits, plain "0" for zero.
function cell(x) {
  if (Math.abs(x) < 1e-12) return '0';
  return String(Number(x.toPrecision(4))).replace('-', '−');
}

// Fill a <dl class="readout"> from [term, value] pairs.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

// Draw a node name next to a dot.
function nodeMark(s, x, y, name, dx = 0, dy = -10) {
  s.dot(x, y);
  const t = s.text(x + dx, y + dy, name, 'middle', BLUE);
  t.setAttribute('font-weight', '700');
}

/* ───────── static circuit figures ───────── */

// Source, series resistor and two branches: the netlist example.
function drawNetlistCircuit() {
  const s = schematic($('figNetlist'));
  s.vsource(70, 170, 70, 50, { label: 'V1', value: '9 V', side: -1 });
  s.resistor(70, 50, 190, 50, { label: 'R1', value: '1.5 kΩ' });
  s.resistor(190, 50, 190, 170, { label: 'R2', value: '3.3 kΩ' });
  s.resistor(190, 50, 310, 50, { label: 'R3', value: '2.2 kΩ' });
  s.capacitor(310, 50, 310, 170, { label: 'C1', value: '330 nF' });
  s.wire([[70, 170], [310, 170]]);
  s.ground(130, 170);
  s.dot(130, 170);
  nodeMark(s, 70, 50, 'in');
  nodeMark(s, 190, 50, 'x');
  nodeMark(s, 310, 50, 'out');
  s.text(144, 192, '0');
}

// The three-node circuit. `present` says which parts are drawn solid; the others are faint.
const THREE = [
  { type: 'R', name: 'R1', a: 'a', b: '0', value: 2000, draw: (s) => s.resistor(125, 60, 125, 180, { label: 'R1', value: '2 kΩ' }) },
  { type: 'I', name: 'I1', a: '0', b: 'a', value: 0.003, draw: (s) => { s.isource(55, 180, 55, 60, { label: 'I1', value: '3 mA', side: -1 }); s.wire([[55, 60], [125, 60]]); } },
  { type: 'R', name: 'R2', a: 'a', b: 'b', value: 1000, draw: (s) => s.resistor(125, 60, 225, 60, { label: 'R2', value: '1 kΩ' }) },
  { type: 'R', name: 'R3', a: 'b', b: '0', value: 10000, draw: (s) => s.resistor(225, 60, 225, 180, { label: 'R3', value: '10 kΩ' }) },
  { type: 'R', name: 'R4', a: 'b', b: 'c', value: 2000, draw: (s) => s.resistor(225, 60, 325, 60, { label: 'R4', value: '2 kΩ' }) },
  { type: 'R', name: 'R5', a: 'c', b: '0', value: 1000, draw: (s) => s.resistor(325, 60, 325, 180, { label: 'R5', value: '1 kΩ' }) },
  { type: 'I', name: 'I2', a: '0', b: 'c', value: 0.001, draw: (s) => { s.isource(405, 180, 405, 60, { label: 'I2', value: '1 mA' }); s.wire([[325, 60], [405, 60]]); } },
];

function drawThree(svg, present) {
  svg.textContent = '';
  const s = schematic(svg);
  s.wire([[55, 180], [405, 180]]);
  s.ground(175, 180);
  s.dot(175, 180);
  THREE.forEach((part, k) => {
    const before = svg.childElementCount;
    part.draw(s);
    if (!present(k)) [...svg.children].slice(before).forEach((node) => node.setAttribute('opacity', '0.15'));
  });
  nodeMark(s, 125, 60, 'a', 0, -30);
  nodeMark(s, 225, 60, 'b', 0, -30);
  nodeMark(s, 325, 60, 'c', 0, -30);
}

// Voltage source, two resistors and a current source: the modified nodal analysis example.
function drawMnaCircuit() {
  const s = schematic($('figMna'));
  s.vsource(70, 170, 70, 50, { label: 'V1', value: '6 V', side: -1 });
  s.resistor(70, 50, 210, 50, { label: 'R1', value: '1 kΩ' });
  s.resistor(210, 50, 210, 170, { label: 'R2', value: '2 kΩ' });
  s.wire([[210, 50], [300, 50]]);
  s.isource(300, 170, 300, 50, { label: 'I1', value: '1.5 mA' });
  s.wire([[70, 170], [300, 170]]);
  s.ground(140, 170);
  s.dot(140, 170);
  nodeMark(s, 70, 50, '1');
  nodeMark(s, 210, 50, '2');
}

// RC low-pass with a source, used by the AC and transient examples.
function drawRc(id, source, vLabel, vValue, rValue, cValue) {
  const svg = $(id);
  svg.textContent = '';
  const s = schematic(svg);
  s[source](70, 160, 70, 50, { label: vLabel, value: vValue, side: -1 });
  s.resistor(70, 50, 220, 50, { label: 'R', value: rValue });
  s.capacitor(220, 50, 220, 160, { label: 'C', value: cValue });
  s.wire([[70, 160], [220, 160]]);
  s.ground(145, 160);
  s.dot(145, 160);
  nodeMark(s, 70, 50, 'in');
  nodeMark(s, 220, 50, 'out');
}

// Source, resistor and diode for the Newton example.
function drawDiodeCircuit() {
  const s = schematic($('figDiode'));
  s.vsource(70, 160, 70, 50, { label: 'Vs', value: '3 V', side: -1 });
  s.resistor(70, 50, 220, 50, { label: 'R', value: '680 Ω' });
  s.wire([[220, 50], [220, 85]]);
  const svg = $('figDiode');
  svgEl('path', { d: 'M208,88 L232,88 L220,110 Z M208,110 L232,110', fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, svg);
  s.wire([[220, 110], [220, 160], [70, 160]]);
  s.text(242, 103, 'D');
  s.vlabel(190, 82, 190, 122, 'vD');
  s.ground(145, 160);
  s.dot(145, 160);
  nodeMark(s, 220, 50, 'd');
}

// The divider of the measurement example, with the meter drawn across its lower resistor.
function drawDivider() {
  const s = schematic($('figDivider'));
  s.vsource(70, 180, 70, 40, { label: 'V', value: '5 V', side: -1 });
  s.wire([[70, 40], [180, 40]]);
  s.resistor(180, 40, 180, 110, { label: 'R1', value: '470 kΩ', side: -1 });
  s.resistor(180, 110, 180, 180, { label: 'R2', value: '470 kΩ', side: -1 });
  s.wire([[180, 110], [270, 110]]);
  s.meter(270, 110, 270, 180, 'V', { label: '10 MΩ' });
  s.wire([[270, 180], [70, 180]]);
  s.ground(125, 180);
  s.dot(125, 180);
  s.dot(180, 110);
  s.dot(180, 180);
}

/* ───────── interactive 1: stamping ───────── */

let stampCount = 0;

// The matrix G (in millisiemens), the unknowns and the source vector (in mA) as one table.
function matrixTable(G, rhs, changedG, changedI) {
  const names = ['a', 'b', 'c'];
  let html = '<table class="mat"><tr><th>node</th>' + names.map((n) => `<th>v<sub>${n}</sub></th>`).join('') + '<th class="bar">i (mA)</th></tr>';
  names.forEach((name, r) => {
    html += `<tr><th>${name}</th>` +
      G[r].map((g, c) => `<td class="${changedG[r][c] ? 'hit' : ''}">${cell(g * 1000)}</td>`).join('') +
      `<td class="bar ${changedI[r] ? 'hit' : ''}">${cell(rhs[r] * 1000)}</td></tr>`;
  });
  return html + '</table>';
}

// Build the three-node system from the first `count` parts.
function threeSystem(count) {
  return buildSystem(THREE.slice(0, count), ['a', 'b', 'c']);
}

function drawStamp() {
  drawThree($('figStamp'), (k) => k < stampCount);
  const now = threeSystem(stampCount);
  const before = threeSystem(Math.max(0, stampCount - 1));
  const changedG = now.G.map((row, r) => row.map((g, c) => g !== before.G[r][c]));
  const changedI = now.rhs.map((x, r) => x !== before.rhs[r]);
  $('stampMatrix').innerHTML = matrixTable(now.G, now.rhs, changedG, changedI);
  const part = THREE[stampCount - 1];
  let text = 'No parts yet: every entry is zero.';
  if (part && part.type === 'R') {
    const g = cell(1000 / part.value);
    const ends = [part.a, part.b].filter((n) => n !== '0');
    text = ends.length === 2
      ? `${part.name} is between nodes ${ends[0]} and ${ends[1]}: +${g} mS on both diagonal entries, −${g} mS on the two entries that link them.`
      : `${part.name} is between node ${ends[0]} and ground: +${g} mS on the diagonal entry of ${ends[0]} only.`;
  }
  if (part && part.type === 'I') text = `${part.name} pushes ${formatEng(part.value, 'A')} into node ${part.b}: +${cell(part.value * 1000)} mA in that row of i.`;
  $('stampText').textContent = text;
  const solved = solveReal(now.G, now.rhs);
  $('stampSolve').innerHTML = solved.x
    ? `Solution: v<sub>a</sub> = ${formatEng(solved.x[0], 'V', 4)}, v<sub>b</sub> = ${formatEng(solved.x[1], 'V', 4)}, v<sub>c</sub> = ${formatEng(solved.x[2], 'V', 4)}` +
      (stampCount < THREE.length ? ' (for the parts placed so far)' : '')
    : '<span class="no">Singular matrix:</span> some node has no resistive path to ground yet, so its voltage is not determined.';
  $('stampAdd').disabled = stampCount === THREE.length;
  $('stampBack').disabled = stampCount === 0;
  $('stampAdd').textContent = stampCount < THREE.length ? `Add ${THREE[stampCount].name}` : 'All parts placed';
}

function setupStamp() {
  $('stampAdd').addEventListener('click', () => { stampCount = Math.min(THREE.length, stampCount + 1); drawStamp(); });
  $('stampBack').addEventListener('click', () => { stampCount = Math.max(0, stampCount - 1); drawStamp(); });
  $('stampReset').addEventListener('click', () => { stampCount = 0; drawStamp(); });
  drawStamp();
}

/* ───────── interactive 2: Gaussian elimination stepper ───────── */

// The augmented matrices offered by the stepper. Conductances are in mS and currents in mA, so that
// the solution is in volts; source currents come out in mA.
function gaussCase(name) {
  const inMilli = (p) => (p.type === 'R' ? { ...p, value: p.value / 1000 } : p.type === 'I' ? { ...p, value: p.value * 1000 } : p);
  let parts = THREE;
  let unknowns = ['v<sub>a</sub>', 'v<sub>b</sub>', 'v<sub>c</sub>'];
  if (name === 'floating') parts = THREE.filter((p) => !['R2', 'R3', 'R5'].includes(p.name));
  if (name === 'loop') {
    parts = [...THREE, { type: 'V', name: 'V1', a: 'a', b: '0', value: 5 }, { type: 'V', name: 'V2', a: 'a', b: '0', value: 6 }];
    unknowns = [...unknowns, 'i<sub>V1</sub>', 'i<sub>V2</sub>'];
  }
  const { G, rhs } = buildSystem(parts.map(inMilli), ['a', 'b', 'c']);
  return { M: G.map((row, r) => [...row, rhs[r]]), unknowns };
}

// Record every stage of the elimination: { M, text, rows (highlighted), pivot }.
function gaussStages(name) {
  const { M, unknowns } = gaussCase(name);
  const n = unknowns.length;
  const stages = [];
  const keep = (text, hit = [], pivot = null) => stages.push({ M: M.map((r) => [...r]), text, hit, pivot });
  keep('The system as stamped: each row is one equation.');
  for (let col = 0; col < n; col++) {
    let best = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[best][col])) best = r;
    if (Math.abs(M[best][col]) < 1e-9) {
      keep(`Column ${col + 1} has no nonzero entry from row ${col + 1} down, so ${unknowns[col]} cannot be solved for: the matrix is singular.`, [col]);
      return { stages, unknowns };
    }
    if (best !== col) {
      [M[col], M[best]] = [M[best], M[col]];
      keep(`Swap rows ${col + 1} and ${best + 1} to bring the largest entry of column ${col + 1} into the pivot position.`, [col, best], [col, col]);
    }
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) < 1e-12) continue;
      const factor = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
      for (let c = 0; c <= n; c++) if (Math.abs(M[r][c]) < 1e-12) M[r][c] = 0;
      keep(`Row ${r + 1} = row ${r + 1} − (${cell(factor)}) × row ${col + 1}. This removes ${unknowns[col]} from row ${r + 1}.`, [r], [col, col]);
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) sum -= M[r][c] * x[c];
    x[r] = sum / M[r][r];
    const unit = unknowns[r][0] === 'v' ? 'V' : 'mA';
    keep(`Back substitution, row ${r + 1}: ${unknowns[r]} = ${cell(x[r])} ${unit}.`, [r], [r, r]);
  }
  return { stages, unknowns };
}

let gauss = null, gaussAt = 0;

function drawGauss() {
  const stage = gauss.stages[gaussAt];
  const n = gauss.unknowns.length;
  let html = '<table class="mat"><tr>' + gauss.unknowns.map((u) => `<th>${u}</th>`).join('') + '<th class="bar">right side</th></tr>';
  stage.M.forEach((row, r) => {
    html += `<tr class="${stage.hit.includes(r) ? 'hitrow' : ''}">` + row.map((x, c) => {
      const pivot = stage.pivot && stage.pivot[0] === r && stage.pivot[1] === c;
      return `<td class="${c === n ? 'bar' : ''} ${pivot ? 'pivot' : ''}">${cell(x)}</td>`;
    }).join('') + '</tr>';
  });
  $('gaussTable').innerHTML = html + '</table>';
  $('gaussText').innerHTML = `<b>Step ${gaussAt + 1} of ${gauss.stages.length}.</b> ${stage.text}`;
  $('gaussNext').disabled = gaussAt === gauss.stages.length - 1;
  $('gaussBack').disabled = gaussAt === 0;
}

function setupGauss() {
  const load = () => { gauss = gaussStages($('gaussCase').value); gaussAt = 0; drawGauss(); };
  $('gaussCase').addEventListener('change', load);
  $('gaussNext').addEventListener('click', () => { gaussAt = Math.min(gauss.stages.length - 1, gaussAt + 1); drawGauss(); });
  $('gaussBack').addEventListener('click', () => { gaussAt = Math.max(0, gaussAt - 1); drawGauss(); });
  load();
}

/* ───────── interactive 3: AC sweep ───────── */

const ac = { R: 150, amp: 1, f: 2000, L: 33e-3, C: 68e-9 };

// Stamp the series RLC at frequency f. Unknowns: v_in, v_x, v_out and the source current.
function acSystem(f) {
  const G = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => cx(0)));
  const rhs = [cx(0), cx(0), cx(0), cx(ac.amp)];
  const stampY = (p, q, y) => {
    if (p >= 0) G[p][p] = add(G[p][p], y);
    if (q >= 0) G[q][q] = add(G[q][q], y);
    if (p >= 0 && q >= 0) { G[p][q] = sub(G[p][q], y); G[q][p] = sub(G[q][p], y); }
  };
  stampY(0, 1, inv(zR(ac.R)));
  stampY(1, 2, inv(zL(ac.L, f)));
  stampY(2, -1, inv(zC(ac.C, f)));
  G[0][3] = cx(1);
  G[3][0] = cx(1);
  return { G, rhs };
}

// The output phasor at frequency f.
function acOut(f) {
  const { G, rhs } = acSystem(f);
  return solveComplex(G, rhs)[2];
}

// "0.667 − j2.41" in millisiemens for a matrix entry.
function cxText(z, k) {
  const re = z.re * k, im = z.im * k;
  if (Math.abs(re) < 1e-9 && Math.abs(im) < 1e-9) return '0';
  if (Math.abs(im) < 1e-9) return cell(re);
  const j = `j${cell(Math.abs(im))}`;
  if (Math.abs(re) < 1e-9) return (im < 0 ? '−' : '') + j;
  return `${cell(re)} ${im < 0 ? '−' : '+'} ${j}`;
}

function drawAc() {
  const fMin = 100, fMax = 100000;
  const out = acOut(ac.f);
  plot($('acPlot'), {
    x: { min: fMin, max: fMax, log: true, label: 'frequency (Hz)' },
    y: { min: 1e-4, max: 1e4, log: true, label: 'output amplitude (V)' },
    series: [{ points: sample((f) => abs(acOut(f)), fMin, fMax, 600, true), color: BLUE, label: 'Vout' }],
    hlines: [{ y: ac.amp, color: GRAY, label: 'source amplitude' }],
    marks: [{ x: ac.f, y: abs(out), color: PINK }],
  });
  const { G } = acSystem(ac.f);
  const names = ['v<sub>in</sub>', 'v<sub>x</sub>', 'v<sub>out</sub>', 'i<sub>V</sub>'];
  let html = '<table class="mat"><tr>' + names.map((n) => `<th>${n}</th>`).join('') + '<th class="bar">right side</th></tr>';
  G.forEach((row, r) => {
    // node rows and columns are admittances (shown in mS); the source row and column hold plain ones
    html += '<tr>' + row.map((z, c) => `<td>${cxText(z, r < 3 && c < 3 ? 1000 : 1)}</td>`).join('') +
      `<td class="bar">${r === 3 ? cell(ac.amp) : '0'}</td></tr>`;
  });
  $('acMatrix').innerHTML = html + '</table>';
  readout('acOut', [
    ['Output at ' + formatEng(ac.f, 'Hz'), `${formatEng(abs(out), 'V')} at ${angle(out).toFixed(1)}°`],
    ['Gain |V<sub>out</sub>/V<sub>in</sub>|', (abs(out) / ac.amp).toPrecision(3)],
    ['Resonant frequency 1/(2π√(LC))', formatEng(1 / (2 * Math.PI * Math.sqrt(ac.L * ac.C)), 'Hz')],
  ]);
}

function setupAc() {
  let ready = false;
  const make = (key, label, min, max, unit) => slider($('acSliders'), { label, min, max, value: ac[key], log: true, step: 'any', format: (v) => formatEng(v, unit) },
    (v) => { ac[key] = v; if (ready) drawAc(); });
  make('R', 'R', 10, 3000, 'Ω');
  make('amp', 'Source amplitude', 0.1, 100, 'V');
  make('f', 'Frequency of the mark', 100, 100000, 'Hz');
  ready = true;
  drawAc();
}

/* ───────── interactive 4: one time step of the companion model ───────── */

const co = { V: 5, R: 4700, C: 220e-9, dt: 0.5e-3, n: 1 };

// The RC circuit as a parts list, for the solver.
function rcParts(V, R, C) {
  return [
    { type: 'V', name: 'V1', a: 'in', b: '0', value: V },
    { type: 'R', name: 'R1', a: 'in', b: 'out', value: R },
    { type: 'C', name: 'C1', a: 'out', b: '0', value: C },
  ];
}

// The circuit of one time step: the capacitor replaced by a conductance and a current source.
function drawCompanionCircuit(svg, g, J) {
  svg.textContent = '';
  const s = schematic(svg);
  s.vsource(60, 180, 60, 60, { label: '5 V', side: -1 });
  s.resistor(60, 60, 190, 60, { label: 'R', value: '4.7 kΩ' });
  s.wire([[190, 60], [320, 60]]);
  s.resistor(190, 60, 190, 180, { label: 'G = C/Δt', value: formatEng(g, 'S') });
  s.isource(320, 180, 320, 60, { label: 'I', value: formatEng(J, 'A') });
  s.wire([[60, 180], [320, 180]]);
  s.ground(125, 180);
  s.dot(125, 180);
  nodeMark(s, 190, 60, 'out');
  const box = svgEl('rect', { x: 150, y: 30, width: 265, height: 165, rx: 10, fill: 'none', stroke: ORANGE, 'stroke-dasharray': '6 5' }, svg);
  svg.insertBefore(box, svg.firstChild);
  s.text(282, 214, 'stands in for C', 'middle', ORANGE);
}

function drawCompanion() {
  const parts = rcParts(co.V, co.R, co.C);
  const state = initialState(parts);
  for (let n = 1; n < co.n; n++) step(parts, state, co.dt, 'be');
  const vOld = state.C1.v;
  const model = companion(parts[2], state.C1, co.dt, 'be');
  const s = step(parts, state, co.dt, 'be');
  const t = co.n * co.dt;
  drawCompanionCircuit($('coSch'), model.g, model.J);
  readout('coOut', [
    ['Step n and time t = nΔt', `${co.n}, ${formatEng(t, 's')}`],
    ['Previous voltage v<sub>n−1</sub>', formatEng(vOld, 'V', 4)],
    ['Conductance G = C/Δt', formatEng(model.g, 'S', 4)],
    ['Source I = G v<sub>n−1</sub>', formatEng(model.J, 'A', 4)],
    ['Node equation', `v<sub>n</sub> = (${cell(co.V / co.R * 1000)} mA + ${cell(model.J * 1000)} mA) / (${cell(1000 / co.R)} mS + ${cell(model.g * 1000)} mS)`],
    ['New voltage v<sub>n</sub>', formatEng(s.v.out, 'V', 4)],
    ['Capacitor current G v<sub>n</sub> − I', formatEng(state.C1.i, 'A', 4)],
    ['Exact voltage at this time', formatEng(co.V * (1 - Math.exp(-t / (co.R * co.C))), 'V', 4)],
  ]);
}

function setupCompanion() {
  let ready = false;
  slider($('coSliders'), { label: 'Time step Δt', min: 0.05e-3, max: 3e-3, value: co.dt, log: true, step: 0.001, format: (v) => formatEng(v, 's') },
    (v) => { co.dt = v; if (ready) drawCompanion(); });
  slider($('coSliders'), { label: 'Step number n', min: 1, max: 20, value: co.n, step: 1, format: (v) => String(v) },
    (v) => { co.n = v; if (ready) drawCompanion(); });
  ready = true;
  drawCompanion();
}

/* ───────── interactive 5: backward Euler, trapezoidal and exact ───────── */

// Draw an RC step response computed three ways. `ratio` is Δt divided by the time constant.
function drawMethods(ratio) {
  const V = 5, R = 4700, C = 220e-9, tau = R * C;
  const dt = ratio * tau, tEnd = 6 * tau;
  const count = Math.max(1, Math.floor(tEnd / dt + 1e-9));
  const parts = rcParts(V, R, C);
  const be = transient(parts, dt, count, 'be', (s) => s.C1.v);
  const trap = transient(parts, dt, count, 'trap', (s) => s.C1.v);
  const exact = (t) => V * (1 - Math.exp(-t / tau));
  const few = count <= 60;
  plot($('mtPlot'), {
    x: { min: 0, max: tEnd, label: 'time (s)' },
    y: { min: 0, max: 8, label: 'capacitor voltage (V)' },
    legend: 'tr',
    series: [
      { points: sample(exact, 0, tEnd, 300), color: GRAY, width: 5, label: 'exact' },
      { points: be, color: ORANGE, label: 'backward Euler' },
      { points: trap, color: GREEN, dash: '7 4', label: 'trapezoidal' },
    ],
    marks: few ? [...be.map(([x, y]) => ({ x, y, color: ORANGE })), ...trap.map(([x, y]) => ({ x, y, color: GREEN }))] : [],
  });
  const worst = (points) => Math.max(...points.map(([t, v]) => Math.abs(v - exact(t))));
  readout('mtOut', [
    ['Time constant τ = RC', formatEng(tau, 's', 4)],
    ['Δt', formatEng(dt, 's', 4)],
    ['Largest error, backward Euler', formatEng(worst(be), 'V')],
    ['Largest error, trapezoidal', formatEng(worst(trap), 'V')],
    ['Factor on (v − 5 V) per step, backward Euler', cell(1 / (1 + ratio))],
    ['Factor on (v − 5 V) per step, trapezoidal', cell((1 - ratio / 2) / (1 + ratio / 2))],
  ]);
}

function setupMethods() {
  slider($('mtSliders'), { label: 'Δt / τ', min: 0.02, max: 3, value: 0.5, log: true, step: 'any', format: (v) => v.toPrecision(3) }, drawMethods);
}

/* ───────── interactive 6: ringing in an LC loop ───────── */

const ring = { R: 0, N: 50 };
const RING_L = 33e-3, RING_C = 68e-9, PERIODS = 5;

// Exact capacitor voltage of an underdamped series RLC loop for a 1 V step.
function ringExact(R, t) {
  const alpha = R / (2 * RING_L), w0 = 1 / Math.sqrt(RING_L * RING_C);
  const wd = Math.sqrt(w0 * w0 - alpha * alpha);
  return 1 - Math.exp(-alpha * t) * (Math.cos(wd * t) + alpha / wd * Math.sin(wd * t));
}

// The loop as a parts list; with R = 0 the inductor connects straight to the source.
function ringParts(R) {
  const parts = [{ type: 'V', name: 'V1', a: 'in', b: '0', value: 1 }];
  if (R > 0) parts.push({ type: 'R', name: 'R1', a: 'in', b: 'x', value: R });
  parts.push({ type: 'L', name: 'L1', a: R > 0 ? 'x' : 'in', b: 'out', value: RING_L });
  parts.push({ type: 'C', name: 'C1', a: 'out', b: '0', value: RING_C });
  return parts;
}

// Largest distance from the final 1 V among the points of the last period.
function lastSwing(points, T) {
  return Math.max(...points.filter(([t]) => t >= (PERIODS - 1) * T - 1e-12).map(([, v]) => Math.abs(v - 1)));
}

function drawRing() {
  const T = 2 * Math.PI * Math.sqrt(RING_L * RING_C);
  const N = Math.round(ring.N);
  const dt = T / N, count = PERIODS * N;
  const parts = ringParts(ring.R);
  const be = transient(parts, dt, count, 'be', (s) => s.C1.v);
  const trap = transient(parts, dt, count, 'trap', (s) => s.C1.v);
  const exact = sample((t) => ringExact(ring.R, t), 0, PERIODS * T, 1000);
  plot($('ringPlot'), {
    x: { min: 0, max: PERIODS * T, label: 'time (s)' },
    y: { min: -0.4, max: 2.8, label: 'capacitor voltage (V)' },
    series: [
      { points: exact, color: GRAY, width: 5, label: 'exact' },
      { points: be, color: ORANGE, label: 'backward Euler' },
      { points: trap, color: GREEN, dash: '7 4', label: 'trapezoidal' },
    ],
    hlines: [{ y: 1, color: GRAY }],
  });
  readout('ringOut', [
    ['Period of the ideal loop', formatEng(T, 's', 4)],
    ['Δt = period / ' + N, formatEng(dt, 's', 4)],
    ['Swing about 1 V in the fifth period, exact', formatEng(lastSwing(exact, T), 'V')],
    ['The same, backward Euler', formatEng(lastSwing(be, T), 'V')],
    ['The same, trapezoidal', formatEng(lastSwing(trap, T), 'V')],
  ]);
}

function setupRing() {
  let ready = false;
  slider($('ringSliders'), { label: 'Points per period', min: 8, max: 2000, value: ring.N, log: true, step: 'any', format: (v) => String(Math.round(v)) },
    (v) => { ring.N = v; if (ready) drawRing(); });
  slider($('ringSliders'), { label: 'Series resistance R', min: 0, max: 150, value: ring.R, step: 1, format: (v) => v + ' Ω' },
    (v) => { ring.R = v; if (ready) drawRing(); });
  ready = true;
  drawRing();
}

/* ───────── interactive 7: Newton's iteration on a diode ───────── */

const IS = 2.5e-9;             // saturation current, amperes
const NVT = 1.8 * 0.02585;     // ideality factor times thermal voltage at 300 K, volts
const newton = { V: 3, R: 680, start: 0.4, limit: true, history: [] };

// Diode current and its slope at a junction voltage v.
function diodeCurrent(v) { return IS * (Math.exp(v / NVT) - 1); }
function diodeSlope(v) { return IS / NVT * Math.exp(v / NVT); }

// Shorten a large step on the exponential: accept a change of about the logarithm of what was asked.
function limitJunction(vNew, vOld) {
  const vCrit = NVT * Math.log(NVT / (Math.SQRT2 * IS));
  if (vNew <= vCrit || Math.abs(vNew - vOld) <= 2 * NVT) return vNew;
  if (vOld <= 0) return NVT * Math.log(vNew / NVT);
  const arg = 1 + (vNew - vOld) / NVT;
  return arg > 0 ? vOld + NVT * Math.log(arg) : vCrit;
}

// One Newton iteration: linearize the diode at v, then solve the resistive circuit.
function newtonStep(v) {
  const g = diodeSlope(v);
  const Ieq = diodeCurrent(v) - g * v;
  const solved = (newton.V / newton.R - Ieq) / (1 / newton.R + g);
  const next = newton.limit ? limitJunction(solved, v) : solved;
  return { v, g, Ieq, solved, next };
}

// Iteration has converged when the voltage stops moving by more than a microvolt.
function converged(history) {
  const last = history[history.length - 1];
  return Boolean(last) && Math.abs(last.next - last.v) < 1e-6;
}

// The voltage the next iteration starts from.
function currentGuess() {
  const last = newton.history[newton.history.length - 1];
  return last ? last.next : newton.start;
}

function drawNewton() {
  const v = currentGuess();
  const vMax = 1.0, iMax = 1.25 * newton.V / newton.R * 1000;
  const tangent = newtonStep(v);
  const line = (x) => (newton.V - x) / newton.R * 1000;
  // after an overshoot the exponential is astronomically large; keep plot coordinates finite
  const onPlot = (y) => Math.max(-10 * iMax, Math.min(10 * iMax, y));
  const marks = v <= vMax ? [{ x: v, y: onPlot(diodeCurrent(v) * 1000), color: PINK }] : [];
  if (tangent.solved <= vMax && tangent.solved >= 0) marks.push({ x: tangent.solved, y: line(tangent.solved), color: GREEN });
  plot($('nwPlot'), {
    x: { min: 0, max: vMax, label: 'diode voltage (V)', eng: false },
    y: { min: 0, max: iMax, label: 'current (mA)' },
    legend: 'tr',
    series: [
      { points: sample((x) => onPlot(diodeCurrent(x) * 1000), 0, vMax, 500), color: BLUE, label: 'diode' },
      { points: [[0, line(0)], [vMax, line(vMax)]], color: GRAY, label: 'load line' },
      { points: sample((x) => onPlot((diodeCurrent(v) + diodeSlope(v) * (x - v)) * 1000), 0, vMax, 500), color: PINK, dash: '6 4', label: 'tangent' },
    ],
    marks,
  });
  const done = converged(newton.history);
  const rows = newton.history.map((h, k) =>
    `<tr><td>${k + 1}</td><td>${h.v.toFixed(6)}</td><td>${h.solved.toFixed(6)}</td><td>${h.next.toFixed(6)}</td></tr>`);
  const shown = rows.length > 8 ? [...rows.slice(0, 3), '<tr><td colspan="4">...</td></tr>', ...rows.slice(-4)] : rows;
  $('nwTable').innerHTML = rows.length === 0 ? '' : '<table><tr><th>k</th><th>guess (V)</th><th>linear solve (V)</th><th>accepted (V)</th></tr>' + shown.join('') + '</table>';
  $('nwStatus').innerHTML = done
    ? `<span class="ok">Converged in ${newton.history.length} iterations:</span> v<sub>D</sub> = ${v.toFixed(4)} V, current ${formatEng((newton.V - v) / newton.R, 'A')}.`
    : newton.history.length >= 100
      ? '<span class="no">Not converged after 100 iterations.</span>'
      : newton.history.length
        ? `${newton.history.length} iterations so far; v<sub>D</sub> is now ${v.toFixed(4)} V.`
        : `Starting guess ${v.toFixed(3)} V. The green point is where the tangent crosses the load line (off the plot when the solve overshoots).`;
  $('nwStep').disabled = done || newton.history.length >= 100;
  $('nwRun').disabled = $('nwStep').disabled;
}

// Forget the iterations and redraw from the starting guess.
function resetNewton() {
  newton.history = [];
  drawNewton();
}

function setupNewton() {
  let ready = false;
  const make = (key, label, min, max, opts) => slider($('nwSliders'), { label, min, max, value: newton[key], ...opts },
    (v) => { newton[key] = v; if (ready) resetNewton(); });
  make('V', 'Source V<sub>s</sub>', 1, 12, { step: 0.1, format: (v) => v.toFixed(1) + ' V' });
  make('R', 'Resistor R', 100, 10000, { log: true, step: 'any', format: (v) => formatEng(v, 'Ω') });
  make('start', 'Starting guess', 0, 0.9, { step: 0.01, format: (v) => v.toFixed(2) + ' V' });
  ready = true;
  $('nwLimit').addEventListener('change', () => { newton.limit = $('nwLimit').checked; resetNewton(); });
  $('nwStep').addEventListener('click', () => { newton.history.push(newtonStep(currentGuess())); drawNewton(); });
  $('nwRun').addEventListener('click', () => {
    while (!converged(newton.history) && newton.history.length < 100) newton.history.push(newtonStep(currentGuess()));
    drawNewton();
  });
  $('nwReset').addEventListener('click', resetNewton);
  drawNewton();
}

/* ───────── page ───────── */

drawNetlistCircuit();
drawThree($('figThree'), () => true);
drawMnaCircuit();
drawRc('figAcRc', 'acsource', 'V', '1 V∠0°', '2.7 kΩ', '22 nF');
drawRc('figBeRc', 'vsource', 'V', '5 V step', '4.7 kΩ', '220 nF');
drawDiodeCircuit();
drawDivider();
setupStamp();
setupGauss();
setupAc();
setupCompanion();
setupMethods();
setupRing();
setupNewton();
initChapter('how-a-simulator-works');
