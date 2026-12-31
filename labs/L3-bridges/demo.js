// B EE 200 Lab 3 companion page: bridge solver, delta-wye converter, Wheatstone bench, self-check.

import { $, svgEl, formatEng, parseEng, markPrediction, selfCheck, slider } from '../../lib/ui.js';
import { parseOhms, formatOhms } from '../../lib/eseries.js';
import { schematic } from '../../lib/schematic.js';
import { plot, sample } from '../../lib/plot.js';

const INK = '#26252e', FLOW = '#b33366', MESH = '#2a62a8';

/* ───────── circuit formulas ───────── */

// Solve the square linear system A x = b by Gaussian elimination with partial pivoting.
function solveLinear(A, b) {
  const M = A.map((row, i) => [...row, b[i]]);
  const n = b.length;
  for (let col = 0; col < n; col++) {
    let best = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[best][col])) best = r;
    [M[col], M[best]] = [M[best], M[col]];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) sum -= M[r][c] * x[c];
    x[r] = sum / M[r][r];
  }
  return x;
}

// Mesh analysis of the bridge. Meshes: 1 (source, R1, R3), 2 (R1, R2, Rm), 3 (R3, Rm, R4), all clockwise.
// Branch currents are positive downward, and A to B for the bridge resistor.
function solveBridge({ V, R1, R2, R3, R4, Rm }) {
  const [i1, i2, i3] = solveLinear([
    [R1 + R3, -R1, -R3],
    [-R1, R1 + R2 + Rm, -Rm],
    [-R3, -Rm, R3 + R4 + Rm],
  ], [V, 0, 0]);
  // differences of nearly equal mesh currents leave rounding residue: call it zero
  const clean = (x) => (Math.abs(x) <= 1e-12 * Math.abs(i1) ? 0 : x);
  const I1 = clean(i1 - i2), I2 = clean(i2), I3 = clean(i1 - i3), I4 = clean(i3), Im = clean(i3 - i2);
  return { i1, i2, i3, I1, I2, I3, I4, Im, Is: i1, VA: I3 * R3, VB: I4 * R4, VAB: Im * Rm };
}

// Delta (Ra, Rb, Rc) to wye (R1, R2, R3).
function deltaToWye(Ra, Rb, Rc) {
  const S = Ra + Rb + Rc;
  return [Rb * Rc / S, Rc * Ra / S, Ra * Rb / S];
}

// Wye (R1, R2, R3) to delta (Ra, Rb, Rc).
function wyeToDelta(R1, R2, R3) {
  const P = R1 * R2 + R2 * R3 + R3 * R1;
  return [P / R1, P / R2, P / R3];
}

// Resistance of two resistors in parallel.
function par(a, b) {
  return a * b / (a + b);
}

/* ───────── drawing ───────── */

// Text in a schematic, with an optional color and weight.
function label(svg, x, y, str, anchor = 'start', color = INK, weight = 400) {
  return svgEl('text', { x, y, 'text-anchor': anchor, fill: color, 'font-size': 14, 'font-weight': weight }, svg, str);
}

// A current arrowhead on a wire at (x, y), pointing 'up', 'down', 'left' or 'right'.
function arrow(svg, x, y, dir) {
  const turn = { right: 0, down: 90, left: 180, up: 270 }[dir];
  svgEl('path', { d: 'M7,0 L-5,-7 L-5,7 Z', fill: FLOW, transform: `translate(${x},${y}) rotate(${turn})` }, svg);
}

// The bridge: source at x = 60, node A at x = 190, node B at x = 330. `parts` draws R3 as a pot
// and the bridge element as a meter when asked.
function drawBridge(svg, { pot = false, meter = false } = {}) {
  svg.textContent = '';
  const s = schematic(svg);
  s.vsource(60, 320, 60, 40);
  s.wire([[60, 40], [330, 40]]);
  s.wire([[60, 320], [330, 320]]);
  s.resistor(190, 40, 190, 180);
  s.resistor(330, 40, 330, 180);
  if (pot) s.pot(190, 180, 190, 320); else s.resistor(190, 180, 190, 320);
  s.resistor(330, 180, 330, 320);
  if (meter) s.meter(190, 180, 330, 180, 'A'); else s.resistor(190, 180, 330, 180);
  for (const [x, y] of [[190, 40], [190, 180], [330, 180], [190, 320]]) s.dot(x, y);
  s.ground(190, 320);
  return s;
}

// Names (and optional values) beside the five bridge elements and the source.
function nameBridge(svg, t) {
  const left = (y, lines) => lines.forEach((l, i) => label(svg, 170, y + i * 17, l, 'end'));
  const right = (y, lines) => lines.forEach((l, i) => label(svg, 350, y + i * 17, l));
  left(100, t.R1); left(240, t.R3);
  right(100, t.R2); right(240, t.R4);
  label(svg, 260, 160, t.Rm, 'middle');
  label(svg, 36, 208, t.V, 'middle');
  label(svg, 182, 175, 'A', 'end', INK, 700);
  label(svg, 339, 175, 'B', 'start', INK, 700);
}

// A circular arrow for a clockwise mesh current.
function meshLoop(svg, x, y, name) {
  svgEl('path', { d: `M${x - 24},${y} A24,24 0 1 1 ${x},${y + 24}`, fill: 'none', stroke: MESH, 'stroke-width': 2 }, svg);
  svgEl('path', { d: 'M-8,0 L3,-6 L3,6 Z', fill: MESH, transform: `translate(${x},${y + 24})` }, svg);
  label(svg, x, y + 5, name, 'middle', MESH, 700);
}

/* ───────── 1 · the worked example ───────── */

const EXAMPLE = { V: 12, R1: 1000, R2: 2000, R3: 3010, R4: 1000, Rm: 2000 };

// Draw the mesh figure and fill in the example's numbers.
function showExample() {
  const svg = $('meshSvg');
  drawBridge(svg);
  nameBridge(svg, { V: 'V', R1: ['R1'], R2: ['R2'], R3: ['R3'], R4: ['R4'], Rm: 'Rm' });
  meshLoop(svg, 122, 180, 'i1');
  meshLoop(svg, 260, 100, 'i2');
  meshLoop(svg, 260, 250, 'i3');

  const r = solveBridge(EXAMPLE);
  const mA = (x) => formatEng(x, 'A', 4);
  $('exMesh').textContent = `i1 = ${mA(r.i1)}, i2 = ${mA(r.i2)}, i3 = ${mA(r.i3)}`;
  $('exIm').textContent = mA(r.Im);
  $('exVab').textContent = formatEng(r.VAB, 'V', 4);
  $('exI3').textContent = mA(r.I3);

  // The same circuit by transformation: Rc = R1 (top to A), Ra = Rm (A to B), Rb = R2 (B to top).
  const [wTop, wA, wB] = deltaToWye(EXAMPLE.Rm, EXAMPLE.R2, EXAMPLE.R1);
  const Req = wTop + par(wA + EXAMPLE.R3, wB + EXAMPLE.R4);
  const f = (x) => formatOhms(x, 4, true);
  $('exDy').innerHTML = `Top to center ${f(wTop)}, center to A ${f(wA)}, center to B ${f(wB)}.<br>` +
    `R seen by the source = ${f(wTop)} + (${f(wA)} + ${f(EXAMPLE.R3)}) ∥ (${f(wB)} + ${f(EXAMPLE.R4)}) = ${f(Req)}<br>` +
    `Source current = 12 V / ${f(Req)} = ${mA(EXAMPLE.V / Req)}`;
}

/* ───────── 2 · bridge solver ───────── */

const FIELDS = [
  { key: 'V', name: 'V (source)', unit: 'V', start: '12' },
  { key: 'R1', name: 'R1', unit: 'Ω', start: '1.00k' },
  { key: 'R2', name: 'R2', unit: 'Ω', start: '2.00k' },
  { key: 'R3', name: 'R3', unit: 'Ω', start: '3.01k' },
  { key: 'R4', name: 'R4', unit: 'Ω', start: '1.00k' },
  { key: 'Rm', name: 'Rm (bridge)', unit: 'Ω', start: '2.00k' },
];
const ASKED = [
  { key: 'VA', label: 'V<sub>A</sub>', unit: 'V', scale: 1 },
  { key: 'VB', label: 'V<sub>B</sub>', unit: 'V', scale: 1 },
  { key: 'VAB', label: 'V<sub>AB</sub>', unit: 'V', scale: 1 },
  { key: 'Im', label: 'I<sub>m</sub>', unit: 'mA', scale: 1000 },
  { key: 'I3', label: 'I<sub>3</sub>', unit: 'mA', scale: 1000 },
  { key: 'Is', label: 'I<sub>source</sub>', unit: 'mA', scale: 1000 },
];

let factors = null; // part-to-nominal ratios after "Randomize", or null for nominal parts

// Read the six input fields. Returns the circuit values, or an error message.
function readInputs() {
  const values = {};
  for (const f of FIELDS) {
    const text = $('in_' + f.key).value;
    const v = f.key === 'V' ? parseEng(text) : parseOhms(text);
    if (!isFinite(v)) return { error: `${f.name}: enter a number, for example ${f.start}.` };
    if (f.key === 'V' && Math.abs(v) > 1000) return { error: 'V: keep the source within 1000 V.' };
    if (f.key !== 'V' && f.key !== 'Rm' && !(v >= 0.1)) return { error: `${f.name}: R1 to R4 must be at least 0.1 Ω.` };
    if (f.key !== 'V' && v > 1e8) return { error: `${f.name}: keep resistances at 100 MΩ or less.` };
    values[f.key] = v * (factors ? factors[f.key] : 1);
  }
  return { values };
}

// Redraw the solver schematic and clear the old marks.
function drawSolver() {
  const { values, error } = readInputs();
  $('solverErr').textContent = error || '';
  $('checkBtn').disabled = Boolean(error);
  const svg = $('solveSvg');
  if (error) { svg.textContent = ''; $('actual').textContent = ''; return; }
  const show = $('showVals').checked;
  const r = solveBridge(values);
  drawBridge(svg);
  const res = (k) => formatOhms(values[k], factors ? 4 : 3, true);
  const amps = (x) => (show ? formatEng(Math.abs(x), 'A', 4) : '? A');
  const volts = (x) => (show ? formatEng(x, 'V', 4) : '? V');
  nameBridge(svg, {
    V: formatEng(values.V, 'V', 3),
    R1: ['R1 ' + res('R1'), amps(r.I1)], R2: ['R2 ' + res('R2'), amps(r.I2)],
    R3: ['R3 ' + res('R3'), amps(r.I3)], R4: ['R4 ' + res('R4'), amps(r.I4)],
    Rm: 'Rm ' + res('Rm'),
  });
  label(svg, 260, 205, amps(r.Im), 'middle');
  label(svg, 182, 200, volts(r.VA), 'end', MESH, 700);
  label(svg, 339, 200, volts(r.VB), 'start', MESH, 700);
  label(svg, 125, 24, 'source ' + amps(r.Is), 'middle');
  if (show) {
    const vertical = (x, y, i) => { if (i !== 0) arrow(svg, x, y, i > 0 ? 'down' : 'up'); };
    vertical(190, 66, r.I1); vertical(330, 66, r.I2); vertical(190, 294, r.I3); vertical(330, 294, r.I4);
    if (r.Im !== 0) arrow(svg, 214, 180, r.Im > 0 ? 'right' : 'left');
    if (r.Is !== 0) arrow(svg, 120, 40, r.Is > 0 ? 'right' : 'left');
  }
  $('actual').textContent = factors
    ? 'Parts as they would measure: ' + ['R1', 'R2', 'R3', 'R4', 'Rm'].map((k) => `${k} ${res(k)}`).join(', ') +
      `, V ${formatEng(values.V, 'V', 4)}. Use these in your prediction.`
    : '';
}

// Empty the check-mark column.
function clearMarks() {
  for (const a of ASKED) $('res_' + a.key).textContent = '';
}

// Mark each prediction against the solution and show the values on the schematic.
function checkSolver() {
  const { values, error } = readInputs();
  if (error) return;
  const r = solveBridge(values);
  for (const a of ASKED) {
    const guess = parseFloat($('p_' + a.key).value);
    const truth = r[a.key] * a.scale;
    const cell = $('res_' + a.key);
    if (truth === 0) {
      cell.innerHTML = isNaN(guess) ? '<span class="dim">no prediction</span>'
        : guess === 0 ? '<span class="ok">✓</span>' : '<span class="no">✗ it is zero</span>';
    } else {
      markPrediction(cell, guess, truth, 1);
    }
  }
  $('showVals').checked = true;
  drawSolver();
}

// Build the inputs and the prediction table, and wire the buttons.
function setupSolver() {
  $('fields').innerHTML = FIELDS.map((f) =>
    `<label>${f.name}, ${f.unit}<input type="text" id="in_${f.key}" value="${f.start}"></label>`).join('');
  $('pred').innerHTML = '<tr><th>Quantity</th><th>Predicted</th><th></th></tr>' + ASKED.map((a) =>
    `<tr><td>${a.label}</td><td><input type="text" inputmode="decimal" id="p_${a.key}" aria-label="predicted ${a.key} in ${a.unit}"> ${a.unit}</td><td id="res_${a.key}"></td></tr>`).join('');
  for (const f of FIELDS) $('in_' + f.key).addEventListener('input', () => { clearMarks(); drawSolver(); });
  $('rnd').addEventListener('click', () => {
    const off = () => 1 + (Math.random() * 2 - 1) * 0.01;
    factors = {};
    for (const f of FIELDS) factors[f.key] = off();
    clearMarks();
    $('showVals').checked = false;
    drawSolver();
  });
  $('nominal').addEventListener('click', () => { factors = null; clearMarks(); drawSolver(); });
  $('showVals').addEventListener('change', drawSolver);
  $('checkBtn').addEventListener('click', checkSolver);
  drawSolver();
}

/* ───────── 3, 4 · delta and wye ───────── */

const NODES = { a: [40, 40], b: [240, 40], c: [140, 200], n: [140, 95] };

// Terminals and their letters.
function terminals(s, svg) {
  for (const [k, dx, dy] of [['a', -14, 5], ['b', 14, 5], ['c', 0, 24]]) {
    const [x, y] = NODES[k];
    s.terminal(x, y);
    label(svg, x + dx, y + dy, k, 'middle', INK, 700);
  }
}

// A resistor between two named nodes.
function edge(s, from, to) {
  s.resistor(...NODES[from], ...NODES[to]);
}

// Draw the delta with the given text for Ra, Rb, Rc.
function drawDelta(svg, [ta, tb, tc]) {
  svg.textContent = '';
  const s = schematic(svg);
  edge(s, 'a', 'b'); edge(s, 'b', 'c'); edge(s, 'c', 'a');
  terminals(s, svg);
  label(svg, 140, 22, tc, 'middle');
  label(svg, 203, 140, ta);
  label(svg, 77, 140, tb, 'end');
}

// Draw the wye with the given text for R1, R2, R3.
function drawWye(svg, [t1, t2, t3]) {
  svg.textContent = '';
  const s = schematic(svg);
  edge(s, 'a', 'n'); edge(s, 'b', 'n'); edge(s, 'c', 'n');
  s.dot(...NODES.n);
  terminals(s, svg);
  // name over value, below the slanted arms so the two never meet
  const lines = (x, y, t, anchor) => t.split(' = ').forEach((l, i) => label(svg, x, y + i * 17, l, anchor));
  lines(82, 92, t1, 'end');
  lines(198, 92, t2, 'start');
  lines(154, 146, t3, 'start');
}

let toWye = true;
const CONV_START = { delta: ['3.01k', '4.99k', '2.00k'], wye: ['1.00k', '1.50k', '499'] };
const CONV_NAMES = { delta: ['Ra', 'Rb', 'Rc'], wye: ['R1', 'R2', 'R3'] };

// Rebuild the three input fields for the current direction.
function buildConverterFields() {
  const from = toWye ? 'delta' : 'wye';
  $('convFields').innerHTML = CONV_NAMES[from].map((n, i) =>
    `<label>${n}, Ω<input type="text" id="c${i}" value="${CONV_START[from][i]}"></label>`).join('');
  for (let i = 0; i < 3; i++) $('c' + i).addEventListener('input', convert);
}

// Convert the three inputs, redraw both networks and list the results.
function convert() {
  const given = [0, 1, 2].map((i) => parseOhms($('c' + i).value));
  const bad = given.some((v) => !(v >= 0.001 && v <= 1e9));
  $('convErr').textContent = bad ? 'Enter three resistances between 1 mΩ and 1 GΩ, for example 3.01k.' : '';
  if (bad) {
    drawDelta($('convDelta'), CONV_NAMES.delta);
    drawWye($('convWye'), CONV_NAMES.wye);
    $('convOut').textContent = '';
    return;
  }
  const out = toWye ? deltaToWye(...given) : wyeToDelta(...given);
  const delta = toWye ? given : out, wye = toWye ? out : given;
  const f = (x) => formatEng(x, 'Ω', 4);
  const text = (names, vals) => names.map((n, i) => n + ' ' + f(vals[i]));
  drawDelta($('convDelta'), text(CONV_NAMES.delta, delta));
  drawWye($('convWye'), text(CONV_NAMES.wye, wye).map((t) => t.replace(' ', ' = ')));
  const names = toWye ? CONV_NAMES.wye : CONV_NAMES.delta;
  const [Ra, Rb, Rc] = delta, [R1, R2] = wye;
  $('convOut').innerHTML = names.map((n, i) => `<dt>${n}</dt><dd>${f(out[i])}</dd>`).join('') +
    `<dt>a to b, delta</dt><dd>Rc ∥ (Ra + Rb) = ${f(par(Rc, Ra + Rb))}</dd>` +
    `<dt>a to b, wye</dt><dd>R1 + R2 = ${f(R1 + R2)}</dd>`;
}

// Switch the conversion direction.
function setDirection(next) {
  toWye = next;
  $('toWye').className = toWye ? 'on' : '';
  $('toDelta').className = toWye ? '' : 'on';
  buildConverterFields();
  convert();
}

function setupConverter() {
  drawDelta($('figDelta'), CONV_NAMES.delta);
  drawWye($('figWye'), CONV_NAMES.wye);
  $('toWye').addEventListener('click', () => setDirection(true));
  $('toDelta').addEventListener('click', () => setDirection(false));
  setDirection(true);
}

/* ───────── 6 · Wheatstone bench ───────── */

const ARMS = { R1: 1500, R2: 4990, pot: 1000 };
const SUPPLIES = [9, 5, 3];
const PATHS = [
  { name: 'ammeter, 100 Ω', R: 100 },
  { name: 'ammeter, 1 Ω', R: 1 },
  { name: 'ammeter + 3.01 kΩ', R: 3110 },
];
const RESOLUTION = 0.1e-6; // A, the meter's last digit

let bench = null, supply = SUPPLIES[0], path = PATHS[0], potPos = 0.5, potKnob = null;

// A new set of parts: fixed arms within 1%, the pot's total within 5%, and a new hidden unknown.
function newBench() {
  const off = (pct) => 1 + (Math.random() * 2 - 1) * pct / 100;
  bench = {
    R1: ARMS.R1 * off(1), R2: ARMS.R2 * off(1), pot: ARMS.pot * off(5),
    Rx: 500 + Math.random() * 2300,
  };
}

// Potentiometer resistance at its present setting (never quite zero: end resistance).
function potOhms() {
  return Math.max(0.5, potPos * bench.pot);
}

// Current through the bridge path, A to B, in amperes.
function benchCurrent() {
  return solveBridge({ V: supply, R1: bench.R1, R2: bench.R2, R3: potOhms(), R4: bench.Rx, Rm: path.R }).Im;
}

// The meter's reading: rounded to its resolution, four significant digits at most.
function meterText(I) {
  const counts = Math.round(I / RESOLUTION);
  if (counts === 0) return '0.0 µA';
  const shown = counts * RESOLUTION;
  return Math.abs(shown) >= 1e-3 ? (shown * 1e3).toFixed(3) + ' mA' : (shown * 1e6).toFixed(1) + ' µA';
}

// Center-zero needle whose full scale steps down as the current falls.
function drawNeedle(I) {
  const svg = $('needle');
  svg.textContent = '';
  const ranges = [2e-6, 20e-6, 200e-6, 2e-3, 20e-3];
  const full = ranges.find((r) => Math.abs(I) <= r) || ranges[ranges.length - 1];
  const at = (frac, radius) => {
    const a = frac * 55 * Math.PI / 180;
    return [150 + radius * Math.sin(a), 135 - radius * Math.cos(a)];
  };
  svgEl('rect', { x: 2, y: 2, width: 296, height: 146, rx: 10, fill: '#fbf7ee', stroke: '#cfc9bc' }, svg);
  for (let k = -10; k <= 10; k++) {
    const [x1, y1] = at(k / 10, k % 5 ? 102 : 96), [x2, y2] = at(k / 10, 110);
    svgEl('line', { x1, y1, x2, y2, stroke: INK, 'stroke-width': k === 0 ? 2.5 : 1 }, svg);
  }
  for (const k of [-1, 0, 1]) {
    const [x, y] = at(k, k ? 116 : 120);
    svgEl('text', { x, y, 'text-anchor': k < 0 ? 'end' : k > 0 ? 'start' : 'middle', 'font-size': 13, fill: INK }, svg, k === 0 ? '0' : formatEng(k * full, 'A', 1));
  }
  const shown = Math.round(I / RESOLUTION) * RESOLUTION;
  const [x, y] = at(Math.max(-1, Math.min(1, shown / full)), 100);
  svgEl('line', { x1: 150, y1: 135, x2: x, y2: y, stroke: FLOW, 'stroke-width': 3, 'stroke-linecap': 'round' }, svg);
  svgEl('circle', { cx: 150, cy: 135, r: 6, fill: INK }, svg);
}

function drawBenchSchematic() {
  const svg = $('wheatSvg');
  drawBridge(svg, { pot: true, meter: true });
  nameBridge(svg, {
    V: supply + ' V', R1: ['R1', '1.50 kΩ'], R2: ['R2', '4.99 kΩ'],
    R3: ['R3', '1 kΩ pot'], R4: ['R4 = Rx', 'unknown'], Rm: '',
  });
  if (path.R > 1000) label(svg, 260, 210, 'with 3.01 kΩ in series', 'middle');
}

// Update the meter after any change to the circuit.
function readMeter() {
  const I = benchCurrent();
  $('reading').textContent = meterText(I);
  drawNeedle(I);
}

// A row of exclusive buttons.
function choiceButtons(box, items, text, selected, onPick) {
  items.forEach((item) => {
    const b = document.createElement('button');
    b.textContent = text(item);
    b.className = item === selected ? 'on' : '';
    b.addEventListener('click', () => {
      for (const other of box.children) other.className = '';
      b.className = 'on';
      onPick(item);
    });
    box.append(b, ' ');
  });
}

// Compare the entered unknown with the hidden one; a correct answer reveals the balance condition.
function checkUnknown() {
  const guess = parseOhms($('rxIn').value);
  const out = $('rxOut');
  if (!(guess > 0)) { out.innerHTML = '<span class="no">Enter a resistance, for example 1.234k.</span>'; return; }
  const err = (guess - bench.Rx) / bench.Rx * 100;
  const nulled = Math.abs(benchCurrent()) < 5 * RESOLUTION;
  if (Math.abs(err) <= 1) {
    out.innerHTML = `<span class="ok">✓ Within 1%.</span> R<sub>x</sub> was ${formatOhms(bench.Rx, 4, true)}; your error is ${err.toFixed(2)}%.`;
    $('reveal').hidden = false;
  } else {
    out.innerHTML = `<span class="no">✗ ${err > 0 ? 'Too high' : 'Too low'} by ${Math.abs(err).toFixed(1)}%.</span> ` +
      (nulled ? 'The bridge is at its null: check your relation between the four arms, and use the measured values.'
        : 'The meter is not at zero yet.');
  }
}

function setupBench() {
  newBench();
  choiceButtons($('supplyBtns'), SUPPLIES, (v) => v + ' V', supply, (v) => { supply = v; drawBenchSchematic(); readMeter(); });
  choiceButtons($('meterBtns'), PATHS, (p) => p.name, path, (p) => { path = p; drawBenchSchematic(); readMeter(); });
  potKnob = slider($('potBox'), {
    label: 'Potentiometer', min: 0, max: 1, value: potPos, step: 0.0002,
    format: (v) => (v * 100).toFixed(2) + ' %',
  }, (v) => { potPos = v; $('potRead').textContent = '· · ·'; readMeter(); });
  potKnob.input.setAttribute('aria-label', 'potentiometer position');
  for (const [text, step] of [['−1%', -0.01], ['−0.1%', -0.001], ['−0.02%', -0.0002], ['+0.02%', 0.0002], ['+0.1%', 0.001], ['+1%', 0.01]]) {
    const b = document.createElement('button');
    b.textContent = text;
    b.setAttribute('aria-label', 'turn potentiometer ' + text);
    b.addEventListener('click', () => potKnob.set(Math.min(1, Math.max(0, potKnob.value + step))));
    $('potSteps').appendChild(b);
  }
  $('ohm').addEventListener('click', () => { $('potRead').textContent = formatOhms(potOhms(), 4, true); });
  $('rxCheck').addEventListener('click', checkUnknown);
  $('rxIn').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') checkUnknown(); });
  $('newRx').addEventListener('click', () => {
    newBench();
    $('rxIn').value = '';
    $('rxOut').textContent = '';
    showArms();
    potKnob.set(0.5);
  });
  showArms();
  drawBenchSchematic();
}

// Ohmmeter readings of the two fixed arms.
function showArms() {
  $('m1').textContent = formatOhms(bench.R1, 4, true);
  $('m2').textContent = formatOhms(bench.R2, 4, true);
}

/* ───────── 7 · sensitivity ───────── */

const SENS_RX = 1500;

// Plot current against pot error for two supplies, and tabulate the smallest visible error.
function showSensitivity() {
  const { R1, R2 } = ARMS;
  const R3 = R1 * SENS_RX / R2; // setting at balance
  const current = (V, errPct, Rm) => solveBridge({ V, R1, R2, R3: R3 * (1 + errPct / 100), R4: SENS_RX, Rm }).Im;
  const line = (V) => sample((e) => current(V, e, 100) * 1e6, -2, 2, 80);
  plot($('slope'), {
    x: { min: -2, max: 2, label: 'potentiometer error from balance, %', eng: false },
    y: { min: -25, max: 25, label: 'bridge current, µA' },
    series: [
      { points: line(9), label: '9 V supply', color: '#2a62a8' },
      { points: line(3), label: '3 V supply', color: '#b8521c', dash: '7 4' },
    ],
    legend: 'tl',
    hlines: [{ y: 0, color: '#6a6975' }],
  });

  const rows = [];
  for (const V of [9, 3]) {
    for (const Rm of [100, 3110]) {
      const Rth = par(R1, R3) + par(R2, SENS_RX);
      const dR = RESOLUTION * (Rth + Rm) * (R1 + R3) ** 2 / (V * R1);
      rows.push(`<tr><td>${V} V</td><td>${formatOhms(Rm)}</td><td>${formatEng(dR, 'Ω', 3)}</td><td>${(dR / R3 * 100).toFixed(3)}%</td></tr>`);
    }
  }
  $('resTable').innerHTML = '<tr><th>Supply</th><th>Path</th><th>Smallest ΔR3</th><th>ΔR3 / R3</th></tr>' + rows.join('');
}

/* ───────── 8 · self-check ───────── */

const QUESTIONS = [
  { q: 'Why can the five-resistor bridge not be reduced by series and parallel combinations alone?',
    opts: ['It has a voltage source', 'No two of its resistors are in series or in parallel', 'The resistor values are all different'], a: 1,
    why: 'Each midpoint joins three resistors, so no pair shares one current alone, and no pair connects the same two nodes. Equal values would not change the topology.' },
  { q: 'Mesh currents i<sub>2</sub> (upper mesh) and i<sub>3</sub> (lower mesh) are both clockwise. What is the current through the bridge resistor from A to B?',
    opts: ['i<sub>2</sub> + i<sub>3</sub>', 'i<sub>3</sub> − i<sub>2</sub>', 'i<sub>2</sub>'], a: 1,
    why: 'The lower mesh crosses the shared resistor from A to B, the upper mesh from B to A, so the currents subtract.' },
  { q: 'A calculation gives I<sub>m</sub> = −0.4 mA, with A to B taken as positive. What does it mean?',
    opts: ['The equations are wrong', '0.4 mA flows from B to A', 'The resistor supplies power'], a: 1,
    why: 'The sign gives the direction relative to the reference you chose. The resistor absorbs power either way.' },
  { q: 'A delta has three 3.00 kΩ resistors. What is each resistor of the equivalent wye?',
    opts: ['1.00 kΩ', '3.00 kΩ', '9.00 kΩ'], a: 0,
    why: '3.00 × 3.00 / (3.00 + 3.00 + 3.00) = 1.00 kΩ.' },
  { q: 'A bridge has been balanced with a 9 V supply. The supply is changed to 6 V. What happens?',
    opts: ['The bridge must be adjusted again', 'It stays balanced', 'The bridge current becomes two thirds of its old, nonzero value'], a: 1,
    why: 'Both midpoint voltages scale with the supply, so two that were equal stay equal.' },
  { q: 'Which change lets you locate the null more precisely?',
    opts: ['A lower supply voltage', 'A meter that resolves a smaller current', 'A potentiometer with a much larger total resistance'], a: 1,
    why: 'A smaller δI shows a smaller imbalance. A lower supply gives less current per ohm of error, and a larger potentiometer changes more resistance for the same turn.' },
  { q: 'Why switch the supply off and disconnect the potentiometer before measuring it with the ohmmeter?',
    opts: ['To stop the wiper from moving', 'The ohmmeter applies its own test current, and other sources or parallel paths corrupt the reading', 'The potentiometer changes value under power'], a: 1,
    why: 'An ohmmeter infers resistance from its own current and voltage. Anything else connected changes what it sees.' },
  { q: 'The null is located to 0.05%, but the two fixed resistors are used at their color-band values (1% tolerance). How accurate is the computed unknown?',
    opts: ['About 0.05%', 'It may be off by up to about 2%', 'Exact, since the meter reads zero'], a: 1,
    why: 'The unknown is computed from the known arms, so their errors carry into it, and two 1% errors can add.' },
];

showExample();
setupSolver();
setupConverter();
setupBench();
showSensitivity();
selfCheck($('quiz'), QUESTIONS);
