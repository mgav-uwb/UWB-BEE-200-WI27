// B EE 200 course text: figures and interactive tools of the node and mesh analysis chapter.
// With resistances in kΩ, sources in V and mA, every current below is in mA and every power in mW.

import { initChapter, renderMath } from '../lib/book.js';
import { $, svgEl, slider } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';

const E12_BASE = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
// E12 resistances from 100 Ω to 100 kΩ, in kΩ.
const E12 = [0.1, 1, 10].flatMap((decade) => E12_BASE.map((b) => Number((b * decade).toPrecision(2)))).concat([100]);

/* ───────── formatting and small helpers ───────── */

// Four significant digits; values that are zero up to rounding print as 0.
function num(x) {
  if (Math.abs(x) < 5e-7) return '0';
  const text = x.toPrecision(4);
  return text.includes('e') ? String(Number(text)) : text;
}

// A source value or another number without padded zeros: 5, 0.5, -3.
function plain(x) {
  return String(Number(x.toPrecision(4)));
}

// "470 Ω" or "2.2 kΩ" from a value in kΩ.
function ohms(k) {
  return k < 1 ? plain(k * 1000) + ' Ω' : plain(k) + ' kΩ';
}

// A number inside an equation, in parentheses when it is negative.
function inEq(x) {
  return x < 0 ? `(${plain(x)})` : plain(x);
}

// " + 3.000" or " - 3.000" for appending a term to an equation.
function signed(x) {
  return (x < 0 ? ' - ' : ' + ') + num(Math.abs(x));
}

// Solve [[a, b], [c, d]] [x, y] = [e, f] by Cramer's rule.
function solve2(a, b, c, d, e, f) {
  const det = a * d - b * c;
  return [(e * d - b * f) / det, (a * f - e * c) / det, det];
}

// Replace "X_y" in every text element of the drawing by X with a subscript y.
function subscripts(svg) {
  svg.querySelectorAll('text').forEach((node) => {
    const raw = node.textContent;
    if (!raw.includes('_')) return;
    const pieces = raw.split(/_([A-Za-z0-9φ]+)/);
    node.textContent = '';
    let lowered = false;
    pieces.forEach((piece, i) => {
      if (piece === '') return;
      const isSub = i % 2 === 1;
      const attrs = isSub ? { dy: 4, 'font-size': '75%' } : (lowered ? { dy: -4 } : {});
      svgEl('tspan', attrs, node, piece);
      lowered = isSub;
    });
  });
}

// Start a drawing in the svg with the given id.
function draw(id) {
  const svg = $(id);
  svg.textContent = '';
  return { svg, s: schematic(svg), done: () => subscripts(svg) };
}

// A clockwise circulating arrow with the name of a mesh current inside it.
function meshArrow(d, cx, cy, name) {
  const color = '#6446b9';
  svgEl('path', { d: `M${cx - 17},${cy + 10} A20,20 0 1 1 ${cx + 17},${cy + 10}`, fill: 'none', stroke: color, 'stroke-width': 1.8 }, d.svg);
  svgEl('path', { d: `M${cx + 17},${cy + 10} l0,-9 M${cx + 17},${cy + 10} l8,-4`, fill: 'none', stroke: color, 'stroke-width': 1.8 }, d.svg);
  d.s.text(cx, cy + 5, name, 'middle', color);
}

// A node name in blue with an optional value.
function nodeName(d, x, y, str, anchor = 'middle') {
  d.s.text(x, y, str, anchor, '#2a62a8');
}

// A slider over the E12 resistor values; calls set(value in kΩ).
function resistorSlider(box, label, start, set) {
  slider(box, { label, min: 0, max: E12.length - 1, step: 1, value: E12.indexOf(start), format: (i) => ohms(E12[Math.round(i)]) },
    (i) => set(E12[Math.round(i)]));
}

// A linear slider for a source value with its unit.
function sourceSlider(box, label, min, max, step, value, unit, set) {
  slider(box, { label, min, max, step, value, format: (v) => plain(v) + ' ' + unit }, set);
}

/* ───────── the two-node circuit ───────── */

const TWO = { Is: 3, Vs: 5, R1: 2.2, R2: 3.3, R3: 4.7, R4: 1.8 };

// Node voltages of the two-node circuit.
function solveTwo(p) {
  const g11 = 1 / p.R1 + 1 / p.R2, g12 = -1 / p.R2, g22 = 1 / p.R2 + 1 / p.R3 + 1 / p.R4;
  const [v1, v2, det] = solve2(g11, g12, g12, g22, p.Is, p.Vs / p.R4);
  return { v1, v2, det, g11, g12, g22 };
}

// Draw the two-node circuit. `on.I` and `on.V` false replace a source by a gap or a wire.
function drawTwo(id, p, sol, on = { I: true, V: true }) {
  const d = draw(id);
  const s = d.s;
  if (on.I) {
    s.isource(70, 180, 70, 60, { label: 'I_s', value: plain(p.Is) + ' mA', side: -1 });
  } else {
    s.wire([[70, 180], [70, 145]]);
    s.wire([[70, 60], [70, 95]]);
    s.terminal(70, 95);
    s.terminal(70, 145);
    s.text(58, 124, 'open', 'end', '#b8521c');
  }
  s.wire([[70, 60], [150, 60]]);
  s.resistor(150, 60, 150, 180, { label: 'R_1', value: ohms(p.R1) });
  s.resistor(150, 60, 290, 60, { label: 'R_2', value: ohms(p.R2) });
  s.resistor(290, 60, 290, 180, { label: 'R_3', value: ohms(p.R3) });
  s.resistor(290, 60, 385, 60, { label: 'R_4', value: ohms(p.R4) });
  if (on.V) {
    s.vsource(385, 180, 385, 60, { label: 'V_s', value: plain(p.Vs) + ' V' });
  } else {
    s.wire([[385, 60], [385, 180]]);
    s.text(392, 124, 'wire', 'start', '#b8521c');
  }
  s.wire([[70, 180], [385, 180]]);
  s.ground(220, 180);
  s.dot(220, 180);
  s.dot(150, 60);
  s.dot(290, 60);
  s.dot(150, 180);
  s.dot(290, 180);
  nodeName(d, 150, 18, sol ? `v_1 = ${num(sol.v1)} V` : 'v_1');
  nodeName(d, 290, 18, sol ? `v_2 = ${num(sol.v2)} V` : 'v_2');
  d.done();
}

// Static figure of section 1: the same circuit with node names only.
drawTwo('figCount', TWO, null);

// Interactive node equations.
function setupNode() {
  const p = { ...TWO };
  let ready = false;
  function update() {
    if (!ready) return;
    const sol = solveTwo(p);
    drawTwo('figNode', p, sol);
    const node1 = `\\text{node 1:}\\quad ${p.Is === 0 ? '' : `-${plain(p.Is)} + `}\\frac{v_1}{${plain(p.R1)}} + \\frac{v_1 - v_2}{${plain(p.R2)}} = 0`;
    const node2 = `\\text{node 2:}\\quad \\frac{v_2 - v_1}{${plain(p.R2)}} + \\frac{v_2}{${plain(p.R3)}} + \\frac{v_2 - ${inEq(p.Vs)}}{${plain(p.R4)}} = 0`;
    const matrix = `\\begin{bmatrix} ${num(sol.g11)} & ${num(sol.g12)} \\\\ ${num(sol.g12)} & ${num(sol.g22)} \\end{bmatrix}` +
      `\\begin{bmatrix} v_1 \\\\ v_2 \\end{bmatrix} = \\begin{bmatrix} ${num(p.Is)} \\\\ ${num(p.Vs / p.R4)} \\end{bmatrix}`;
    const result = `v_1 = ${num(sol.v1)}\\,\\text{V}, \\quad v_2 = ${num(sol.v2)}\\,\\text{V}`;
    $('nodeEqs').innerHTML = `\\[${node1}\\]\\[${node2}\\]\\[${matrix}\\]\\[${result}\\]`;
    renderMath($('nodeEqs'));
  }
  const box = $('nodeSliders');
  sourceSlider(box, 'I<sub>s</sub>', 0, 10, 0.5, p.Is, 'mA', (v) => { p.Is = v; update(); });
  sourceSlider(box, 'V<sub>s</sub>', -12, 12, 0.5, p.Vs, 'V', (v) => { p.Vs = v; update(); });
  ['R1', 'R2', 'R3', 'R4'].forEach((key, i) => resistorSlider(box, `R<sub>${i + 1}</sub>`, p[key], (v) => { p[key] = v; update(); }));
  ready = true;
  update();
}

/* ───────── equation builder ───────── */

const BUILD = { Vs: 6, R1: 1.2, R2: 3.3, Ix: 2, R3: 2.2, R4: 4.7, Iy: 1 };

// The four branches at node a: the right term first, then wrong terms with the reason.
const BRANCHES = [
  { name: 'Branch through R1', right: '(va − Vs) / R1', wrong: [
    ['(Vs − va) / R1', 'That is the current entering node a. Every term must be a current leaving.'],
    ['va / R1', 'The far end of R1 is at Vs, not at the reference.'],
    ['(va + Vs) / R1', 'The voltage across R1 is the difference of its two end voltages.']] },
  { name: 'Branch through R2', right: 'va / R2', wrong: [
    ['(va − vb) / R2', 'R2 ends at the reference, not at node b.'],
    ['−va / R2', 'With va positive the current leaves node a downward, so the leaving term is positive.'],
    ['va · R2', 'Current is voltage divided by resistance.']] },
  { name: 'Current source Ix', right: '+Ix', wrong: [
    ['−Ix', 'The arrow points out of node a, so the source current is a leaving current.'],
    ['Ix / R2', 'A current source term is the current itself. Dividing by a resistance changes the unit.'],
    ['0', 'The source carries Ix whatever its voltage is; it cannot be left out.']] },
  { name: 'Branch through R3', right: '(va − vb) / R3', wrong: [
    ['(vb − va) / R3', 'That is the current entering node a from node b.'],
    ['va / R3', 'R3 ends at node b, which is not at 0 V.'],
    ['va / (R3 + R4)', 'R3 and R4 are not in series: the source Iy also connects at node b.']] },
];

// Draw the builder circuit, with node voltages when the equation is right.
function drawBuild(sol) {
  const d = draw('figBuild');
  const s = d.s;
  s.vsource(60, 180, 60, 60, { label: 'V_s', value: BUILD.Vs + ' V', side: -1 });
  s.resistor(60, 60, 160, 60, { label: 'R_1', value: ohms(BUILD.R1) });
  s.resistor(160, 60, 160, 180, { label: 'R_2', value: ohms(BUILD.R2), side: -1 });
  s.wire([[160, 60], [252, 60]]);
  s.isource(252, 60, 252, 180, { label: 'I_x', value: BUILD.Ix + ' mA', side: -1 });
  s.resistor(252, 60, 350, 60, { label: 'R_3', value: ohms(BUILD.R3) });
  s.resistor(350, 60, 350, 180, { label: 'R_4', value: ohms(BUILD.R4), side: -1 });
  s.wire([[350, 60], [415, 60]]);
  s.isource(415, 180, 415, 60, { label: 'I_y', value: BUILD.Iy + ' mA' });
  s.wire([[60, 180], [415, 180]]);
  s.ground(205, 180);
  [[205, 180], [160, 60], [252, 60], [350, 60], [160, 180], [252, 180], [350, 180]].forEach(([x, y]) => s.dot(x, y));
  nodeName(d, 207, 17, sol ? `a: ${num(sol[0])} V` : 'node a');
  nodeName(d, 350, 17, sol ? `b: ${num(sol[1])} V` : 'node b');
  d.done();
}

// Menus for the four terms, with feedback and the assembled equation.
function setupBuilder() {
  const box = $('builder');
  const selects = BRANCHES.map((branch, n) => {
    const label = document.createElement('label');
    label.textContent = branch.name;
    label.htmlFor = 'term' + n;
    const select = document.createElement('select');
    select.id = 'term' + n;
    const terms = [branch.right, ...branch.wrong.map((w) => w[0])];
    // a fixed rotation, so the right term is not always first
    const order = terms.map((_, i) => terms[(i + n + 1) % terms.length]);
    select.innerHTML = '<option value="">choose a term</option>' + order.map((t) => `<option>${t}</option>`).join('');
    const feedback = document.createElement('p');
    feedback.className = 'fb';
    box.append(label, select, feedback);
    select.addEventListener('change', update);
    return { branch, select, feedback };
  });

  // Mark every chosen term and show the solution when all four are right.
  function update() {
    let good = 0;
    selects.forEach(({ branch, select, feedback }) => {
      const chosen = select.value;
      if (chosen === '') {
        feedback.textContent = '';
      } else if (chosen === branch.right) {
        good += 1;
        feedback.innerHTML = '<span class="ok">Right.</span>';
      } else {
        feedback.innerHTML = '<span class="no">Wrong term.</span> ' + branch.wrong.find((w) => w[0] === chosen)[1];
      }
    });
    const out = $('buildOut');
    if (good < BRANCHES.length) {
      drawBuild(null);
      out.innerHTML = `<p class="dim">${good} of ${BRANCHES.length} terms right.</p>`;
      return;
    }
    const b = BUILD;
    // node a: (1/R1 + 1/R2 + 1/R3) va - vb/R3 = Vs/R1 - Ix; node b: -va/R3 + (1/R3 + 1/R4) vb = Iy
    const sol = solve2(1 / b.R1 + 1 / b.R2 + 1 / b.R3, -1 / b.R3, -1 / b.R3, 1 / b.R3 + 1 / b.R4, b.Vs / b.R1 - b.Ix, b.Iy);
    drawBuild(sol);
    out.innerHTML = `\\[\\frac{v_a - ${b.Vs}}{${b.R1}} + \\frac{v_a}{${b.R2}} + ${b.Ix} + \\frac{v_a - v_b}{${b.R3}} = 0\\]` +
      `<p>With node b written the same way, \\(\\frac{v_b - v_a}{${b.R3}} + \\frac{v_b}{${b.R4}} - ${b.Iy} = 0\\), the solution is ` +
      `\\(v_a = ${num(sol[0])}\\,\\text{V}\\) and \\(v_b = ${num(sol[1])}\\,\\text{V}\\).</p>`;
    renderMath(out);
  }
  update();
}

/* ───────── supernode, mesh, supermesh, dependent and three-node figures ───────── */

function drawSuper() {
  const d = draw('figSuper');
  const s = d.s;
  svgEl('ellipse', { cx: 220, cy: 66, rx: 92, ry: 46, fill: 'none', stroke: '#b8521c', 'stroke-width': 1.5, 'stroke-dasharray': '6 5' }, d.svg);
  s.vsource(50, 195, 50, 75, { label: 'V_s', value: '10 V', side: -1 });
  s.resistor(50, 75, 165, 75, { label: 'R_1', value: '2.2 kΩ' });
  s.resistor(165, 75, 165, 195, { label: 'R_2', value: '6.8 kΩ', side: -1 });
  s.vsource(165, 75, 280, 75, { label: 'V_f', value: '3 V' });
  s.resistor(280, 75, 280, 195, { label: 'R_3', value: '3.3 kΩ', side: -1 });
  s.wire([[280, 75], [370, 75]]);
  s.isource(370, 195, 370, 75, { label: 'I_s', value: '1 mA' });
  s.wire([[50, 195], [370, 195]]);
  s.ground(220, 195);
  [[220, 195], [165, 75], [280, 75], [165, 195], [280, 195]].forEach(([x, y]) => s.dot(x, y));
  nodeName(d, 157, 63, 'a', 'end');
  nodeName(d, 288, 63, 'b', 'start');
  s.text(322, 25, 'supernode', 'start', '#b8521c');
  d.done();
}

// The two-mesh circuit; `p` holds V1, V2, R1, R2, R3 and `currents` the optional branch values.
function drawMesh(id, p, currents) {
  const d = draw(id);
  const s = d.s;
  s.vsource(70, 180, 70, 60, { label: 'V_1', value: plain(p.V1) + ' V', side: -1 });
  s.resistor(70, 60, 220, 60, { label: 'R_1', value: ohms(p.R1) });
  s.resistor(220, 60, 220, 180, { label: 'R_3', value: ohms(p.R3) });
  s.resistor(220, 60, 370, 60, { label: 'R_2', value: ohms(p.R2) });
  s.vsource(370, 180, 370, 60, { label: 'V_2', value: plain(p.V2) + ' V' });
  s.wire([[70, 180], [370, 180]]);
  s.dot(220, 60);
  s.dot(220, 180);
  meshArrow(d, 137, 125, 'i_a');
  meshArrow(d, 316, 125, 'i_b');
  if (currents) {
    s.text(145, 200, `i_a = ${num(currents[0])} mA`, 'middle', '#6446b9');
    s.text(300, 200, `i_b = ${num(currents[1])} mA`, 'middle', '#6446b9');
  }
  d.done();
}

// Interactive mesh equations.
function setupMesh() {
  const p = { V1: 10, V2: 6, R1: 0.47, R2: 0.82, R3: 1.2 };
  let ready = false;
  function update() {
    if (!ready) return;
    const [ia, ib] = solve2(p.R1 + p.R3, -p.R3, -p.R3, p.R2 + p.R3, p.V1, -p.V2);
    drawMesh('figMesh', p, [ia, ib]);
    const meshA = `\\text{mesh a:}\\quad -${inEq(p.V1)} + ${plain(p.R1)}\\,i_a + ${plain(p.R3)}\\,(i_a - i_b) = 0`;
    const meshB = `\\text{mesh b:}\\quad ${plain(p.R3)}\\,(i_b - i_a) + ${plain(p.R2)}\\,i_b + ${inEq(p.V2)} = 0`;
    const matrix = `\\begin{bmatrix} ${num(p.R1 + p.R3)} & ${num(-p.R3)} \\\\ ${num(-p.R3)} & ${num(p.R2 + p.R3)} \\end{bmatrix}` +
      `\\begin{bmatrix} i_a \\\\ i_b \\end{bmatrix} = \\begin{bmatrix} ${num(p.V1)} \\\\ ${num(-p.V2)} \\end{bmatrix}`;
    const result = `\\begin{gathered} i_a = ${num(ia)}\\,\\text{mA}, \\quad i_b = ${num(ib)}\\,\\text{mA} \\\\ i_a - i_b = ${num(ia - ib)}\\,\\text{mA} \\end{gathered}`;
    $('meshEqs').innerHTML = `\\[${meshA}\\]\\[${meshB}\\]\\[${matrix}\\]\\[${result}\\]`;
    renderMath($('meshEqs'));
  }
  const box = $('meshSliders');
  sourceSlider(box, 'V<sub>1</sub>', -12, 12, 0.5, p.V1, 'V', (v) => { p.V1 = v; update(); });
  sourceSlider(box, 'V<sub>2</sub>', -12, 12, 0.5, p.V2, 'V', (v) => { p.V2 = v; update(); });
  ['R1', 'R2', 'R3'].forEach((key, i) => resistorSlider(box, `R<sub>${i + 1}</sub>`, p[key], (v) => { p[key] = v; update(); }));
  ready = true;
  update();
  drawMesh('figMeshEx', { V1: 10, V2: 6, R1: 0.47, R2: 0.82, R3: 1.2 }, null);
}

function drawSuperMesh() {
  const d = draw('figSuperMesh');
  const s = d.s;
  s.vsource(70, 180, 70, 60, { label: 'V_1', value: '12 V', side: -1 });
  s.resistor(70, 60, 220, 60, { label: 'R_1', value: '1.8 kΩ' });
  s.isource(220, 180, 220, 60, { label: 'I_s', value: '2 mA' });
  s.resistor(220, 60, 370, 60, { label: 'R_2', value: '2.7 kΩ' });
  s.resistor(370, 60, 370, 180, { label: 'R_3', value: '3.9 kΩ' });
  s.wire([[70, 180], [370, 180]]);
  s.dot(220, 60);
  s.dot(220, 180);
  svgEl('path', { d: 'M88,76 L352,76 L352,164 L88,164 Z', fill: 'none', stroke: '#b8521c', 'stroke-width': 1.5, 'stroke-dasharray': '6 5' }, d.svg);
  meshArrow(d, 140, 118, 'i_a');
  meshArrow(d, 312, 118, 'i_b');
  s.text(220, 203, 'dashed: supermesh path', 'middle', '#b8521c');
  d.done();
}

function drawDependent() {
  const d = draw('figDep');
  const s = d.s;
  s.vsource(70, 180, 70, 60, { label: 'V_1', value: '8 V', side: -1 });
  s.resistor(70, 60, 220, 60, { label: 'R_1', value: '680 Ω' });
  s.resistor(220, 60, 220, 180, { label: 'R_3', value: '2.2 kΩ', side: -1 });
  s.resistor(220, 60, 370, 60, { label: 'R_2', value: '560 Ω' });
  s.vdep(370, 180, 370, 60, { label: 'r i_φ' });
  s.wire([[70, 180], [370, 180]]);
  s.ground(295, 180);
  s.dot(220, 60);
  s.dot(220, 180);
  s.dot(295, 180);
  s.arrow(236, 72, 236, 112, {});
  s.text(244, 97, 'i_φ', 'start', '#b8521c');
  nodeName(d, 220, 22, 'x');
  meshArrow(d, 128, 125, 'i_a');
  meshArrow(d, 312, 125, 'i_b');
  d.done();
}

function drawThree() {
  const d = draw('figThree');
  const s = d.s;
  s.isource(50, 200, 50, 90, { label: 'I_a', value: '2 mA', side: -1 });
  s.wire([[50, 90], [110, 90]]);
  s.resistor(110, 90, 110, 200, { label: 'R_1', value: '2.2 kΩ' });
  s.resistor(110, 90, 240, 90, { label: 'R_2', value: '3.3 kΩ' });
  s.resistor(240, 90, 240, 200, { label: 'R_3', value: '5.6 kΩ' });
  s.resistor(240, 90, 370, 90, { label: 'R_4', value: '1.2 kΩ' });
  s.resistor(370, 90, 370, 200, { label: 'R_5', value: '4.7 kΩ', side: -1 });
  s.wire([[110, 90], [110, 44]]);
  s.resistor(110, 44, 370, 44, { label: 'R_6  8.2 kΩ' });
  s.wire([[370, 44], [370, 90]]);
  s.wire([[370, 90], [420, 90]]);
  s.isource(420, 90, 420, 200, { label: 'I_c', value: '1 mA' });
  s.wire([[50, 200], [420, 200]]);
  s.ground(175, 200);
  [[175, 200], [110, 90], [240, 90], [370, 90], [110, 200], [240, 200], [370, 200]].forEach(([x, y]) => s.dot(x, y));
  nodeName(d, 101, 82, '1', 'end');
  nodeName(d, 231, 110, '2', 'end');
  nodeName(d, 379, 112, '3', 'start');
  d.done();
}

/* ───────── superposition ───────── */

function setupSuperposition() {
  const p = { ...TWO };
  let ready = false;
  function update() {
    if (!ready) return;
    const on = { I: $('onI').checked, V: $('onV').checked };
    const fromI = solveTwo({ ...p, Vs: 0 });
    const fromV = solveTwo({ ...p, Is: 0 });
    const shown = solveTwo({ ...p, Is: on.I ? p.Is : 0, Vs: on.V ? p.Vs : 0 });
    const full = solveTwo(p);
    drawTwo('figSup', p, shown, on);
    const names = [on.I ? 'I_s' : null, on.V ? 'V_s' : null].filter(Boolean).join(' and ').replaceAll('_s', 's');
    $('supState').textContent = names ? `Shown: ${names} on.` : 'Shown: both sources off, every voltage and current is zero.';
    // quantities as functions of a solution and the source voltage that goes with it
    const rows = [
      ['v<sub>1</sub> (V)', (s) => s.v1],
      ['v<sub>2</sub> (V)', (s) => s.v2],
      ['current in R<sub>2</sub>, 1 to 2 (mA)', (s) => (s.v1 - s.v2) / p.R2],
      ['current in R<sub>3</sub> (mA)', (s) => s.v2 / p.R3],
      ['power in R<sub>3</sub> (mW)', (s) => s.v2 * s.v2 / p.R3],
    ];
    const body = rows.map(([name, value], i) => {
      const sum = value(fromI) + value(fromV);
      const isPower = i === rows.length - 1;
      const sumCell = isPower && Math.abs(sum - value(full)) > 1e-9 ? `<span class="no">${num(sum)} (not the power)</span>` : num(sum);
      return `<tr><td>${name}</td><td>${num(value(fromI))}</td><td>${num(value(fromV))}</td><td>${sumCell}</td><td>${num(value(full))}</td></tr>`;
    }).join('');
    $('supTable').innerHTML = '<tr><th>Quantity</th><th>I<sub>s</sub> alone</th><th>V<sub>s</sub> alone</th><th>Sum of the two</th><th>Both on</th></tr>' + body;
  }
  const box = $('supSliders');
  sourceSlider(box, 'I<sub>s</sub>', 0, 10, 0.5, p.Is, 'mA', (v) => { p.Is = v; update(); });
  sourceSlider(box, 'V<sub>s</sub>', -12, 12, 0.5, p.Vs, 'V', (v) => { p.Vs = v; update(); });
  $('onI').addEventListener('change', update);
  $('onV').addEventListener('change', update);
  ready = true;
  update();
}

/* ───────── power balance ───────── */

function setupPower() {
  const p = { ...TWO };
  let error = 0;
  let ready = false;
  function update() {
    if (!ready) return;
    const sol = solveTwo(p);
    const v1 = sol.v1 + error, v2 = sol.v2;
    // each row: element, voltage, current entering the + terminal
    const rows = [
      ['I<sub>s</sub> (+ at node 1)', v1, -p.Is],
      ['R<sub>1</sub>', v1, v1 / p.R1],
      ['R<sub>2</sub> (+ at node 1)', v1 - v2, (v1 - v2) / p.R2],
      ['R<sub>3</sub>', v2, v2 / p.R3],
      ['R<sub>4</sub> (+ at node 2)', v2 - p.Vs, (v2 - p.Vs) / p.R4],
      ['V<sub>s</sub>', p.Vs, (v2 - p.Vs) / p.R4],
    ];
    const total = rows.reduce((sum, [, v, i]) => sum + v * i, 0);
    $('powTable').innerHTML = '<tr><th>Element</th><th>v (V)</th><th>i (mA)</th><th>p = vi (mW)</th></tr>' +
      rows.map(([name, v, i]) => `<tr><td>${name}</td><td>${num(v)}</td><td>${num(i)}</td><td>${num(v * i)}</td></tr>`).join('') +
      `<tr><th colspan="3">Sum of all powers</th><th>${num(Math.abs(total) < 1e-9 ? 0 : total)}</th></tr>`;
    $('powNote').innerHTML = Math.abs(total) < 1e-9
      ? `<span class="ok">Balanced.</span> v<sub>1</sub> = ${num(v1)} V, v<sub>2</sub> = ${num(v2)} V.`
      : `<span class="no">Not balanced.</span> v<sub>1</sub> = ${num(v1)} V is off by ${num(error)} V; the powers do not add to zero.`;
  }
  const box = $('powSliders');
  sourceSlider(box, 'I<sub>s</sub>', 0, 10, 0.5, p.Is, 'mA', (v) => { p.Is = v; update(); });
  sourceSlider(box, 'V<sub>s</sub>', -12, 12, 0.5, p.Vs, 'V', (v) => { p.Vs = v; update(); });
  sourceSlider(box, 'error in v<sub>1</sub>', -1, 1, 0.05, 0, 'V', (v) => { error = Math.abs(v) < 1e-9 ? 0 : v; update(); });
  ready = true;
  update();
}

/* ───────── exercise circuits ───────── */

function drawExercises() {
  let d = draw('exTwo');
  let s = d.s;
  s.isource(60, 180, 60, 60, { label: '4 mA', side: -1 });
  s.wire([[60, 60], [130, 60]]);
  s.resistor(130, 60, 130, 180, { label: '1.8 kΩ' });
  s.resistor(130, 60, 270, 60, { label: '2.7 kΩ' });
  s.resistor(270, 60, 270, 180, { label: '3.9 kΩ', side: -1 });
  s.wire([[270, 60], [340, 60]]);
  s.isource(340, 180, 340, 60, { label: '1 mA' });
  s.wire([[60, 180], [340, 180]]);
  s.ground(200, 180);
  [[200, 180], [130, 60], [270, 60]].forEach(([x, y]) => s.dot(x, y));
  nodeName(d, 130, 40, '1');
  nodeName(d, 270, 40, '2');
  d.done();

  d = draw('exAmp');
  s = d.s;
  s.vsource(50, 180, 50, 60, { label: '2 V', side: -1 });
  s.resistor(50, 60, 150, 60, { label: '820 Ω' });
  s.resistor(150, 60, 150, 180, { label: '3.9 kΩ' });
  s.resistor(150, 60, 260, 60, { label: '22 kΩ' });
  s.idep(260, 60, 260, 180, { label: 'g v_1' });
  s.wire([[260, 60], [380, 60]]);
  s.resistor(380, 60, 380, 180, { label: '4.7 kΩ' });
  s.wire([[50, 180], [380, 180]]);
  s.ground(200, 180);
  [[200, 180], [150, 60], [260, 60], [150, 180], [260, 180]].forEach(([x, y]) => s.dot(x, y));
  nodeName(d, 150, 25, 'v_1');
  nodeName(d, 260, 25, 'v_2');
  d.done();

  d = draw('exSum');
  s = d.s;
  s.vsource(60, 180, 60, 60, { label: '8 V', side: -1 });
  s.resistor(60, 60, 210, 60, { label: '1.8 kΩ' });
  s.resistor(210, 60, 210, 180, { label: '3.9 kΩ' });
  s.resistor(210, 60, 360, 60, { label: '2.7 kΩ' });
  s.vsource(360, 180, 360, 60, { label: '5 V' });
  s.wire([[60, 180], [360, 180]]);
  s.ground(280, 180);
  [[280, 180], [210, 60], [210, 180]].forEach(([x, y]) => s.dot(x, y));
  nodeName(d, 210, 25, 'v_x');
  d.done();
}

setupNode();
setupBuilder();
drawSuper();
setupMesh();
drawSuperMesh();
drawDependent();
drawThree();
setupSuperposition();
setupPower();
drawExercises();
initChapter('node-and-mesh-analysis');
