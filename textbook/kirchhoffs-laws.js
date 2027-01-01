// B EE 200 course text, chapter "Kirchhoff's Laws and Simple Resistive Circuits": figures.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';
import { plot, sample } from '../lib/plot.js';
import { parallel, cx } from '../lib/complex.js';
import { nearestE96 } from '../lib/eseries.js';
import { initChapter } from '../lib/book.js';

const INK = '#26252e', BLUE = '#2a62a8', ORANGE = '#b8521c', ROSE = '#b33366';

// Clear an svg, give it a viewBox, and return a schematic drawing on it.
function sheet(id, viewBox) {
  const svg = $(id);
  svg.textContent = '';
  svg.setAttribute('viewBox', viewBox);
  return schematic(svg);
}

// Turn "R_L" or "v_out" in the svg's labels into a letter with a lowered subscript.
function subscripts(id) {
  for (const text of $(id).querySelectorAll('text')) {
    const parts = text.textContent.match(/^(.*?)([Rv])_([a-z]+|L)(.*)$/);
    if (!parts) continue;
    const [, before, letter, sub, after] = parts;
    text.textContent = before + letter;
    svgEl('tspan', { dy: 3, 'font-size': '75%' }, text, sub);
    if (after) svgEl('tspan', { dy: -3 }, text, after);
  }
}

// Resistance in parallel of any number of resistors, in ohms.
function par(...rs) {
  return parallel(...rs.map((r) => cx(r))).re;
}

// A number with a true minus sign, to `places` decimals.
function signed(x, places) {
  const text = Math.abs(x).toFixed(places);
  return (x < 0 && Number(text) !== 0 ? '−' : '') + text;
}

// Rows of a readout list from [name, value] pairs.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

// Resistance as text, "4.70 kΩ".
function ohms(r) {
  return formatEng(r, 'Ω');
}

// A node name beside a dot.
function node(s, x, y, name, dx = 0, dy = -10) {
  s.dot(x, y);
  s.text(x + dx, y + dy, name, 'middle', BLUE);
}

/* ───────── static figures ───────── */

// The three-node circuit that the definitions are illustrated on.
function drawTopology() {
  const s = sheet('figTopo', '0 0 400 210');
  s.vsource(60, 170, 60, 50, { label: 'V', side: -1 });
  s.resistor(60, 50, 210, 50, { label: 'R₁' });
  s.resistor(210, 50, 210, 170, { label: 'R₂' });
  s.wire([[210, 50], [320, 50]]);
  s.resistor(320, 50, 320, 170, { label: 'R₃' });
  s.wire([[60, 170], [320, 170]]);
  s.ground(140, 170);
  node(s, 60, 50, 's');
  node(s, 210, 50, 'a');
  s.dot(210, 170);
  s.text(260, 190, 'ground node', 'middle', BLUE);
}

// Example 1: three nodes, two current sources, three unknown currents.
function drawEx1() {
  const s = sheet('figEx1', '-20 0 490 220');
  s.isource(40, 170, 40, 60, { label: '12 mA', side: -1 });
  s.wire([[40, 60], [110, 60]]);
  s.resistor(110, 60, 110, 170, {});
  s.resistor(110, 60, 220, 60, {});
  s.resistor(220, 60, 220, 170, {});
  s.resistor(220, 60, 330, 60, {});
  s.resistor(330, 60, 330, 170, {});
  s.wire([[330, 60], [400, 60]]);
  s.isource(400, 170, 400, 60, { label: '1.5 mA' });
  s.wire([[40, 170], [400, 170]]);
  s.ground(165, 170);
  node(s, 110, 60, 'a');
  node(s, 220, 60, 'b');
  node(s, 330, 60, 'c');
  s.arrow(92, 70, 92, 94, {});
  s.text(86, 86, '5.0 mA', 'end', ORANGE);
  s.arrow(150, 40, 184, 40, { label: 'i₁' });
  s.arrow(260, 40, 294, 40, { label: '2.5 mA' });
  s.arrow(202, 70, 202, 94, {});
  s.text(196, 86, 'i₂', 'end', ORANGE);
  s.arrow(312, 70, 312, 94, {});
  s.text(306, 86, 'i₃', 'end', ORANGE);
}

// Example 2: one loop with two opposing sources.
function drawEx2() {
  const s = sheet('figEx2', '-20 0 420 210');
  s.vsource(70, 170, 70, 40, { label: '24 V', side: -1 });
  s.resistor(70, 40, 290, 40, { label: '1.8 kΩ' });
  s.vsource(290, 150, 290, 40, { label: '6 V' });
  s.wire([[290, 150], [290, 170]]);
  s.resistor(290, 170, 70, 170, { label: '2.7 kΩ', side: -1 });
  s.arrow(145, 70, 215, 70, { label: 'i', side: -1 });
}

// Three series resistors beside their single equivalent.
function drawSeries() {
  const s = sheet('figSeries', '0 0 420 180');
  s.resistor(40, 30, 140, 30, { label: 'R₁' });
  s.resistor(140, 30, 240, 30, { label: 'R₂' });
  s.resistor(240, 30, 240, 140, { label: 'R₃' });
  s.wire([[240, 140], [40, 140]]);
  s.terminal(40, 30);
  s.terminal(40, 140);
  s.dot(140, 30);
  s.vlabel(40, 60, 40, 110, 'v');
  s.arrow(50, 45, 80, 45, { label: 'i', side: -1 });
  s.text(300, 90, '≡', 'middle');
  s.resistor(360, 30, 360, 140, { label: 'R_eq', side: -1 });
  s.wire([[330, 30], [360, 30]]);
  s.wire([[330, 140], [360, 140]]);
  s.terminal(330, 30);
  s.terminal(330, 140);
  subscripts('figSeries');
}

// Three resistors between the same two nodes.
function drawParallel() {
  const s = sheet('figParallel', '0 0 380 190');
  s.terminal(40, 40);
  s.terminal(40, 150);
  s.wire([[44, 40], [320, 40]]);
  s.wire([[44, 150], [320, 150]]);
  [[130, 'R₁', 'i₁'], [225, 'R₂', 'i₂'], [320, 'R₃', 'i₃']].forEach(([x, name, current]) => {
    s.resistor(x, 40, x, 150, { label: name });
    s.arrow(x - 14, 50, x - 14, 70, {});
    s.text(x - 20, 66, current, 'end', ORANGE);
  });
  s.dot(130, 40); s.dot(225, 40); s.dot(130, 150); s.dot(225, 150);
  s.vlabel(40, 70, 40, 125, 'v');
  s.arrow(55, 25, 90, 25, { label: 'i' });
}

// Example 3: a two-rung ladder.
function drawEx3() {
  const s = sheet('figEx3', '-20 0 420 210');
  s.vsource(50, 170, 50, 40, { label: '20 V', side: -1 });
  s.resistor(50, 40, 180, 40, { label: 'R₁ 820 Ω' });
  s.resistor(180, 40, 180, 170, { label: 'R₂', value: '3.9 kΩ' });
  s.resistor(180, 40, 310, 40, { label: 'R₃ 1.8 kΩ' });
  s.resistor(310, 40, 310, 170, { label: 'R₄', value: '2.7 kΩ' });
  s.wire([[50, 170], [310, 170]]);
  s.ground(115, 170);
  node(s, 180, 40, 'a', 0, -12);
  s.arrow(60, 55, 90, 55, { label: 'i₁', side: -1 });
}

// The two-resistor voltage divider.
function drawVdiv() {
  const s = sheet('figVdiv', '-20 0 360 220');
  s.vsource(60, 190, 60, 30, { label: 'v_in', side: -1 });
  s.wire([[60, 30], [170, 30]]);
  s.resistor(170, 30, 170, 110, { label: 'R₁' });
  s.resistor(170, 110, 170, 190, { label: 'R₂' });
  s.wire([[60, 190], [260, 190]]);
  s.wire([[170, 110], [256, 110]]);
  s.dot(170, 110);
  s.terminal(260, 110);
  s.terminal(260, 190);
  s.vlabel(260, 128, 260, 172, 'v_out');
  s.ground(115, 190);
  subscripts('figVdiv');
}

// Example 4: a current source feeding three branches.
function drawEx4() {
  const s = sheet('figEx4', '-30 0 450 190');
  s.isource(40, 150, 40, 40, { label: '9 mA', side: -1 });
  s.wire([[40, 40], [310, 40]]);
  s.wire([[40, 150], [310, 150]]);
  [[120, '1.2 kΩ', 'i₁'], [215, '1.8 kΩ', 'i₂'], [310, '3.6 kΩ', 'i₃']].forEach(([x, value, current]) => {
    s.resistor(x, 40, x, 150, { label: value });
    s.arrow(x - 14, 50, x - 14, 70, {});
    s.text(x - 20, 66, current, 'end', ORANGE);
  });
  s.dot(120, 40); s.dot(215, 40); s.dot(120, 150); s.dot(215, 150);
}

// Example 5: a divider with a fixed load.
function drawEx5() {
  const s = sheet('figEx5', '-20 0 420 220');
  s.vsource(50, 190, 50, 30, { label: '12 V', side: -1 });
  s.wire([[50, 30], [170, 30]]);
  s.resistor(170, 30, 170, 110, { label: 'R₁' });
  s.resistor(170, 110, 170, 190, { label: 'R₂' });
  s.wire([[170, 110], [290, 110]]);
  s.resistor(290, 110, 290, 190, { label: '47 kΩ' });
  s.wire([[50, 190], [290, 190]]);
  s.ground(110, 190);
  s.dot(170, 110);
  s.text(240, 100, 'v_out', 'middle', BLUE);
  subscripts('figEx5');
}

// The two-source circuit, shared by the loop walker and the counting example.
function drawTwoSource(s, v1Text, v2Text) {
  s.vsource(50, 170, 50, 50, { label: v1Text, side: -1 });
  s.resistor(50, 50, 200, 50, { label: 'R₁ 1.2 kΩ' });
  s.resistor(200, 50, 200, 170, { label: 'R₂', value: '4.7 kΩ' });
  s.resistor(200, 50, 350, 50, { label: 'R₃ 2.2 kΩ' });
  s.vsource(350, 170, 350, 50, { label: v2Text });
  s.wire([[50, 170], [350, 170]]);
  s.ground(120, 170);
  node(s, 200, 50, 'a', 0, -10);
  s.dot(200, 170);
}

// Example 6: the two-source circuit with its branch currents.
function drawEx6() {
  const s = sheet('figEx6', '-30 0 450 200');
  drawTwoSource(s, '12 V', '5 V');
  s.arrow(70, 68, 110, 68, { label: 'i₁', side: -1 });
  s.arrow(182, 62, 182, 86, {});
  s.text(176, 78, 'i₂', 'end', ORANGE);
  s.arrow(240, 68, 280, 68, { label: 'i₃', side: -1 });
}

// Exercise 1: four nodes with one element between every pair.
function drawEx1x() {
  const s = sheet('figEx1x', '-20 0 430 240');
  s.vsource(50, 190, 50, 80, { label: 'V', side: -1 });
  s.resistor(50, 80, 190, 80, { label: 'R₁' });
  s.resistor(190, 80, 190, 190, { label: 'R₂' });
  s.resistor(190, 80, 330, 80, { label: 'R₃' });
  s.resistor(330, 80, 330, 190, { label: 'R₄' });
  s.wire([[50, 80], [50, 30]]);
  s.resistor(50, 30, 330, 30, { label: 'R₅' });
  s.wire([[330, 30], [330, 80]]);
  s.wire([[50, 190], [330, 190]]);
  s.ground(120, 190);
  node(s, 50, 80, 's', -12, 4);
  node(s, 190, 80, 'a');
  node(s, 330, 80, 'b', 12, 4);
  s.dot(190, 190);
}

/* ───────── interactive: Kirchhoff's current law at a node ───────── */

const kcl = { i1: 4, i2: -1.5, i3: 2 };

// Draw one of the four branches: the wire, its name, and an arrow in the actual direction.
function kclBranch(s, k, current) {
  const CX = 180, CY = 140;
  const [ux, uy] = [[-1, 0], [0, -1], [1, 0], [0, 1]][k]; // left, up, right, down
  const end = [CX + 120 * ux, CY + 110 * uy];
  const color = current > 0 ? BLUE : ORANGE;
  s.wire([[CX, CY], end]);
  s.terminal(...end);
  const at = (r) => [CX + r * ux, CY + r * uy];
  if (Math.abs(current) > 1e-9) {
    const [x1, y1] = current > 0 ? at(78) : at(36);
    const [x2, y2] = current > 0 ? at(36) : at(78);
    const a = s.arrow(x1, y1, x2, y2, { color });
    a.firstChild.setAttribute('stroke-width', (1.5 + Math.abs(current) / 3).toFixed(1));
  }
  const label = `i${'₁₂₃₄'[k]} = ${signed(current, 1)} mA`;
  if (uy === 0) s.text(CX + 92 * ux, CY - 16, label, 'middle', color);
  else s.text(CX + 12, CY + (uy < 0 ? -92 : 98), label, 'start', color);
}

// Redraw the node from the three chosen currents; the fourth follows from KCL.
function updateKcl() {
  const i4 = -(kcl.i1 + kcl.i2 + kcl.i3);
  const all = [kcl.i1, kcl.i2, kcl.i3, i4];
  const s = sheet('kclSvg', '0 0 360 280');
  all.forEach((current, k) => kclBranch(s, k, current));
  s.dot(180, 140);
  const enter = all.filter((c) => c > 0).reduce((a, b) => a + b, 0);
  const leave = -all.filter((c) => c < 0).reduce((a, b) => a + b, 0);
  readout('kclOut', [
    ['i<sub>4</sub> = −(i<sub>1</sub> + i<sub>2</sub> + i<sub>3</sub>)', `${signed(i4, 1)} mA`],
    ['actually entering (blue)', `${enter.toFixed(1)} mA`],
    ['actually leaving (orange)', `${leave.toFixed(1)} mA`],
  ]);
}

// Make the three current sliders.
function setUpKcl() {
  ['i1', 'i2', 'i3'].forEach((key, k) => {
    slider($('kclSliders'), {
      label: `i<sub>${k + 1}</sub> (into node)`, min: -10, max: 10, step: 0.5, value: kcl[key],
      format: (v) => `${signed(v, 1)} mA`,
    }, (v) => { kcl[key] = v; updateKcl(); });
  });
}

/* ───────── interactive: walking a loop (Kirchhoff's voltage law) ───────── */

const walk = { v1: 12, v2: 5, step: 0 };
const R = { r1: 1200, r2: 4700, r3: 2200 };

// Each element of the circuit: the two nodes it joins, its name and its path on the drawing.
const ELEMENTS = {
  V1: { ends: ['g', 's'], name: 'V₁ source', path: [[200, 170], [50, 170], [50, 50]] },
  R1: { ends: ['s', 'a'], name: 'R₁', path: [[50, 50], [200, 50]] },
  R2: { ends: ['a', 'g'], name: 'R₂', path: [[200, 50], [200, 170]] },
  R3: { ends: ['a', 't'], name: 'R₃', path: [[200, 50], [350, 50]] },
  V2: { ends: ['t', 'g'], name: 'V₂ source', path: [[350, 50], [350, 170], [200, 170]] },
};
// Clockwise order of the elements of each loop, starting at the ground node.
const LOOPS = { left: ['V1', 'R1', 'R2'], right: ['R2', 'R3', 'V2'], outer: ['V1', 'R1', 'R3', 'V2'] };

// Node voltages of the two-source circuit, from KCL at node a.
function nodeVoltages() {
  const a = (walk.v1 / R.r1 + walk.v2 / R.r3) / (1 / R.r1 + 1 / R.r2 + 1 / R.r3);
  return { g: 0, s: walk.v1, a, t: walk.v2 };
}

// The chosen loop as a list of moves { element, from, to }, in walking order.
function walkMoves() {
  const order = LOOPS[$('walkLoop').value].slice();
  const moves = [];
  let here = 'g';
  if ($('walkDir').value === 'ccw') order.reverse();
  for (const key of order) {
    const [p, q] = ELEMENTS[key].ends;
    const to = here === p ? q : p;
    moves.push({ key, from: here, to });
    here = to;
  }
  return moves;
}

// Redraw the circuit, the list of rises and drops and the running-sum graph.
function updateWalk() {
  const v = nodeVoltages();
  const moves = walkMoves();
  walk.step = Math.min(walk.step, moves.length);
  const done = moves.slice(0, walk.step);

  const s = sheet('walkSvg', '-30 0 450 200');
  moves.forEach((m, k) => {
    const band = s.wire(ELEMENTS[m.key].path);
    band.setAttribute('stroke', k < walk.step ? '#f2c14e' : '#e4e0d6');
    band.setAttribute('stroke-width', k === walk.step - 1 ? 16 : 11);
  });
  drawTwoSource(s, `${signed(walk.v1, 1)} V`, `${signed(walk.v2, 1)} V`);
  const POS = { g: [200, 170], s: [50, 50], a: [200, 50], t: [350, 50] };
  const [hx, hy] = POS[walk.step ? done[walk.step - 1].to : 'g'];
  svgEl('circle', { cx: hx, cy: hy, r: 7, fill: ROSE, stroke: '#fff', 'stroke-width': 2 }, $('walkSvg'));

  let sum = 0;
  const points = [[0, 0]];
  const lines = moves.map((m, k) => {
    if (k >= walk.step) return `<li class="next">${ELEMENTS[m.key].name}</li>`;
    const change = v[m.to] - v[m.from];
    points.push([k, sum]);
    sum += change;
    points.push([k + 1, sum]);
    const word = change >= 0 ? 'rise' : 'drop';
    return `<li>${ELEMENTS[m.key].name}: ${word} of ${Math.abs(change).toFixed(3)} V, running sum ${signed(sum, 3)} V</li>`;
  });
  if (walk.step === moves.length) {
    lines[lines.length - 1] = lines[lines.length - 1].replace('</li>', ' <span class="ok">(back at the start: the sum is zero)</span></li>');
  }
  $('walkList').innerHTML = lines.join('');
  $('walkStep').disabled = walk.step === moves.length;

  plot($('walkPlot'), {
    x: { min: 0, max: 4, label: 'elements walked', eng: false },
    y: { min: -15, max: 20, label: 'running sum (V)' },
    series: [{ points, color: BLUE }],
    marks: [{ x: walk.step, y: sum, color: ROSE }],
    hlines: [{ y: 0, color: '#9a9aa5' }],
  });
}

// Wire up the loop walker's controls.
function setUpWalk() {
  const restart = () => { walk.step = 0; updateWalk(); };
  $('walkLoop').addEventListener('change', restart);
  $('walkDir').addEventListener('change', restart);
  $('walkReset').addEventListener('click', restart);
  $('walkStep').addEventListener('click', () => { walk.step += 1; updateWalk(); });
  slider($('walkSliders'), { label: 'V<sub>1</sub>', min: 0, max: 15, step: 0.5, value: walk.v1, format: (x) => `${signed(x, 1)} V` },
    (x) => { walk.v1 = x; updateWalk(); });
  slider($('walkSliders'), { label: 'V<sub>2</sub>', min: -10, max: 15, step: 0.5, value: walk.v2, format: (x) => `${signed(x, 1)} V` },
    (x) => { walk.v2 = x; updateWalk(); });
}

/* ───────── interactive: reducing a ladder ───────── */

const LAD_V = 12;
const ladder = { r1: 1200, r2: 5600, r3: 1800, r4: 8200, r5: 2200, r6: 3300, stage: 0 };

// The five reductions, in order: each combines two resistances into a new one.
function reductions() {
  const r56 = ladder.r5 + ladder.r6;
  const r456 = par(ladder.r4, r56);
  const r3456 = ladder.r3 + r456;
  const r23456 = par(ladder.r2, r3456);
  const req = ladder.r1 + r23456;
  return { r56, r456, r3456, r23456, req };
}

// Draw the ladder as it looks after `stage` reductions.
function drawLadder(q) {
  const s = sheet('ladSvg', '-30 0 450 215');
  const n = ladder.stage;
  const TOP = 40, BOT = 180;
  const vertical = (x, label, value, isNew) => {
    const g = s.resistor(x, TOP, x, BOT, { label, value: ohms(value) });
    if (isNew) g.querySelectorAll('path').forEach((p) => p.setAttribute('stroke', ROSE));
  };
  const top = (x1, x2, label, value) => s.resistor(x1, TOP, x2, TOP, { label: `${label} ${ohms(value)}` });
  s.vsource(40, BOT, 40, TOP, { label: `${LAD_V} V`, side: -1 });
  let right = 40; // rightmost x that the bottom wire has to reach
  if (n === 5) {
    s.wire([[40, TOP], [140, TOP]]);
    vertical(140, 'R_eq', q.req, true);
    right = 140;
  } else {
    top(40, 140, 'R₁', ladder.r1);
    if (n === 4) { vertical(140, 'R₂₃₄₅₆', q.r23456, true); right = 140; }
    else {
      vertical(140, 'R₂', ladder.r2, false);
      if (n === 3) { s.wire([[140, TOP], [240, TOP]]); vertical(240, 'R₃₄₅₆', q.r3456, true); right = 240; }
      else {
        top(140, 240, 'R₃', ladder.r3);
        if (n === 2) { vertical(240, 'R₄₅₆', q.r456, true); right = 240; }
        else {
          vertical(240, 'R₄', ladder.r4, false);
          right = 340;
          if (n === 1) { s.wire([[240, TOP], [340, TOP]]); vertical(340, 'R₅₆', q.r56, true); }
          else {
            top(240, 340, 'R₅', ladder.r5);
            vertical(340, 'R₆', ladder.r6, false);
          }
          s.dot(240, TOP); s.dot(240, BOT);
        }
      }
      if (n < 4) { s.dot(140, TOP); s.dot(140, BOT); }
    }
  }
  s.wire([[40, BOT], [right, BOT]]);
  s.ground(90, BOT);
  subscripts('ladSvg');
}

// The sentence that describes the reduction just made.
function ladderSentence(q) {
  return [
    'The original ladder. At the far end, R₅ and R₆ are in series.',
    `Series: R₅₆ = R₅ + R₆ = ${ohms(ladder.r5)} + ${ohms(ladder.r6)} = ${ohms(q.r56)}. It is now in parallel with R₄.`,
    `Parallel: R₄₅₆ = R₄ ∥ R₅₆ = ${ohms(q.r456)}, below both. It is now in series with R₃.`,
    `Series: R₃₄₅₆ = R₃ + R₄₅₆ = ${ohms(q.r3456)}. It is now in parallel with R₂.`,
    `Parallel: R₂₃₄₅₆ = R₂ ∥ R₃₄₅₆ = ${ohms(q.r23456)}. It is now in series with R₁.`,
    `Series: Req = R₁ + R₂₃₄₅₆ = ${ohms(q.req)}. The source delivers ${LAD_V} V / Req = ${formatEng(LAD_V / q.req, 'A', 4)}.`,
  ][ladder.stage];
}

// Table of the voltage and current of every resistor, worked outward from the source.
function ladderTable(q) {
  const i1 = LAD_V / q.req;
  const va = LAD_V - i1 * ladder.r1;
  const i2 = va / ladder.r2;
  const i3 = va / q.r3456;
  const vb = i3 * q.r456;
  const i4 = vb / ladder.r4;
  const i5 = vb / q.r56;
  const rows = [
    ['R₁', i1 * ladder.r1, i1], ['R₂', va, i2], ['R₃', i3 * ladder.r3, i3],
    ['R₄', vb, i4], ['R₅', i5 * ladder.r5, i5], ['R₆', i5 * ladder.r6, i5],
  ];
  return '<table><tr><th>Resistor</th><th>Voltage</th><th>Current</th></tr>' +
    rows.map(([name, volts, amps]) => `<tr><td>${name}</td><td>${formatEng(volts, 'V', 4)}</td><td>${formatEng(amps, 'A', 4)}</td></tr>`).join('') +
    '</table>';
}

// Redraw the ladder figure for the current stage.
function updateLadder() {
  const q = reductions();
  drawLadder(q);
  $('ladText').textContent = ladderSentence(q);
  $('ladTable').innerHTML = ladder.stage === 5 ? ladderTable(q) : '';
  $('ladBack').disabled = ladder.stage === 0;
  $('ladNext').disabled = ladder.stage === 5;
}

// Wire up the ladder's buttons and the slider for the last resistor.
function setUpLadder() {
  $('ladNext').addEventListener('click', () => { ladder.stage += 1; updateLadder(); });
  $('ladBack').addEventListener('click', () => { ladder.stage -= 1; updateLadder(); });
  $('ladReset').addEventListener('click', () => { ladder.stage = 0; updateLadder(); });
  const r6 = slider($('ladSliders'), { label: 'R<sub>6</sub>', min: 10, max: 1e6, value: ladder.r6, log: true, step: 'any', format: ohms },
    (v) => { ladder.r6 = v; updateLadder(); });
  $('ladNew').addEventListener('click', () => {
    const pick = () => nearestE96(470 * Math.pow(20, Math.random())); // 470 Ω to 9.4 kΩ
    for (const key of ['r1', 'r2', 'r3', 'r4', 'r5']) ladder[key] = pick();
    ladder.stage = 0;
    r6.set(pick());
  });
}

/* ───────── interactive: current divider ───────── */

const idiv = { is: 0.006, r1: 2200, r2: 6800 };

// Draw a branch arrow whose thickness follows its share of the source current.
function flow(s, x, share, name) {
  const a = s.arrow(x - 16, 48, x - 16, 78, {});
  a.firstChild.setAttribute('stroke-width', (1 + 7 * share).toFixed(1));
  s.text(x - 26, 70, name, 'end', ORANGE);
}

// Redraw the current divider and its numbers.
function updateIdiv() {
  const { is, r1, r2 } = idiv;
  const req = par(r1, r2);
  const v = is * req;
  const s = sheet('idivSvg', '-30 0 400 190');
  s.isource(50, 150, 50, 40, { label: formatEng(is, 'A'), side: -1 });
  s.wire([[50, 40], [270, 40]]);
  s.wire([[50, 150], [270, 150]]);
  s.resistor(160, 40, 160, 150, { label: 'R₁', value: ohms(r1) });
  s.resistor(270, 40, 270, 150, { label: 'R₂', value: ohms(r2) });
  s.dot(160, 40); s.dot(160, 150);
  flow(s, 160, v / r1 / is, 'i₁');
  flow(s, 270, v / r2 / is, 'i₂');
  readout('idivOut', [
    ['R<sub>1</sub> ∥ R<sub>2</sub>', formatEng(req, 'Ω', 4)],
    ['v = i<sub>s</sub> (R<sub>1</sub> ∥ R<sub>2</sub>)', formatEng(v, 'V', 4)],
    ['i<sub>1</sub>', `${formatEng(v / r1, 'A', 4)} (${(100 * v / r1 / is).toFixed(1)}%)`],
    ['i<sub>2</sub>', `${formatEng(v / r2, 'A', 4)} (${(100 * v / r2 / is).toFixed(1)}%)`],
  ]);
}

// Make the current divider's sliders.
function setUpIdiv() {
  const box = $('idivSliders');
  slider(box, { label: 'i<sub>s</sub>', min: 0.001, max: 0.02, step: 0.0005, value: idiv.is, format: (x) => formatEng(x, 'A') },
    (x) => { idiv.is = x; updateIdiv(); });
  for (const [key, label] of [['r1', 'R<sub>1</sub>'], ['r2', 'R<sub>2</sub>']]) {
    slider(box, { label, min: 100, max: 100e3, value: idiv[key], log: true, step: 'any', format: ohms },
      (x) => { idiv[key] = x; updateIdiv(); });
  }
}

/* ───────── interactive: loaded divider ───────── */

const LOAD_VIN = 15;
const load = { r2: 10e3, rl: 47e3 };

// Output of the divider (R1 = 2 R2) with a load resistance rl.
function loadedOutput(r2, rl) {
  const lower = par(r2, rl);
  return LOAD_VIN * lower / (2 * r2 + lower);
}

// Redraw the loaded divider, its curve and its numbers.
function updateLoad() {
  const { r2, rl } = load;
  const r1 = 2 * r2;
  const open = LOAD_VIN * r2 / (r1 + r2);
  const vout = loadedOutput(r2, rl);
  const s = sheet('loadSvg', '-40 0 390 230');
  s.vsource(30, 200, 30, 30, { label: `${LOAD_VIN} V`, side: -1 });
  s.wire([[30, 30], [120, 30]]);
  s.resistor(120, 30, 120, 115, { label: 'R₁', value: ohms(r1) });
  s.resistor(120, 115, 120, 200, { label: 'R₂', value: ohms(r2) });
  s.wire([[120, 115], [250, 115]]);
  s.resistor(250, 115, 250, 200, { label: 'R_L', value: ohms(rl) });
  s.wire([[30, 200], [250, 200]]);
  s.ground(75, 200);
  s.dot(120, 115);
  s.text(250, 103, formatEng(vout, 'V', 4), 'middle', BLUE);

  plot($('loadPlot'), {
    x: { min: 100, max: 10e6, log: true, label: 'load resistance R_L (Ω)' },
    y: { min: 0, max: 6, label: 'output (V)' },
    series: [{ points: sample((x) => loadedOutput(r2, x), 100, 10e6, 200, true), color: BLUE }],
    hlines: [{ y: open, color: '#6a6975', label: 'no load' }],
    // no label near the right edge, where it would be cut off
    vlines: [{ x: 10 * r2, color: ORANGE, label: 10 * r2 < 2e6 ? '10 R₂' : '' }],
    marks: [{ x: rl, y: vout }],
  });
  subscripts('loadSvg');
  subscripts('loadPlot');
  readout('loadOut', [
    ['Unloaded output', formatEng(open, 'V', 4)],
    ['Loaded output', formatEng(vout, 'V', 4)],
    ['Drop from unloaded', `${(100 * (open - vout) / open).toFixed(2)}%`],
    ['R<sub>1</sub> ∥ R<sub>2</sub>', formatEng(par(r1, r2), 'Ω', 4)],
    ['Current from the supply', formatEng(LOAD_VIN / (r1 + par(r2, rl)), 'A', 4)],
  ]);
}

// Make the loaded divider's sliders.
function setUpLoad() {
  const box = $('loadSliders');
  slider(box, { label: 'R<sub>L</sub>', min: 100, max: 10e6, value: load.rl, log: true, step: 'any', format: ohms },
    (x) => { load.rl = x; updateLoad(); });
  slider(box, { label: 'R<sub>2</sub> (R<sub>1</sub> = 2R<sub>2</sub>)', min: 100, max: 1e6, value: load.r2, log: true, step: 'any', format: ohms },
    (x) => { load.r2 = x; updateLoad(); });
}

/* ───────── interactive: potentiometer ───────── */

const POT_V = 15, POT_R = 10e3;
const pot = { alpha: 0.5 };

// Wiper voltage at position alpha with a load of `ratio` times the pot resistance (Infinity: none).
function potOutput(alpha, ratio) {
  return POT_V * alpha / (1 + alpha * (1 - alpha) / ratio);
}

// Redraw the potentiometer, its curves and its numbers.
function updatePot() {
  const choice = $('potLoad').value;
  const ratio = choice === 'inf' ? Infinity : Number(choice);
  const a = pot.alpha;
  const out = potOutput(a, ratio);
  const s = sheet('potSvg', '-40 0 360 230');
  s.vsource(40, 200, 40, 30, { label: `${POT_V} V`, side: -1 });
  s.wire([[40, 30], [130, 30], [130, 60]]);
  s.resistor(130, 60, 130, 170, {});
  s.wire([[130, 170], [130, 200]]);
  s.wire([[40, 200], [230, 200]]);
  s.ground(85, 200);
  s.text(112, 66, '10 kΩ', 'end');
  // the wiper arrow slides along the 48-unit zigzag, which runs from y = 91 to y = 139
  const y = 139 - 48 * a;
  s.arrow(170, y, 140, y, { color: INK });
  s.wire([[170, y], [200, y], [200, 115]]);
  s.text(200, 106, formatEng(out, 'V', 4), 'middle', BLUE);
  if (ratio === Infinity) {
    s.terminal(200, 111);
  } else {
    s.wire([[200, 115], [230, 115]]);
    s.resistor(230, 115, 230, 200, { label: 'R_L', value: ohms(ratio * POT_R) });
  }

  const series = [{ points: sample((x) => potOutput(x, Infinity), 0, 1, 100), color: '#6a6975', dash: '6 4', label: 'no load' }];
  if (ratio !== Infinity) series.push({ points: sample((x) => potOutput(x, ratio), 0, 1, 100), color: BLUE, label: 'loaded' });
  plot($('potPlot'), {
    x: { min: 0, max: 1, label: 'wiper position α', eng: false },
    y: { min: 0, max: POT_V, label: 'output (V)' },
    legend: 'tl', series, marks: [{ x: a, y: out }],
  });
  subscripts('potSvg');
  readout('potOut', [
    ['Unloaded, α V', formatEng(potOutput(a, Infinity), 'V', 4)],
    ['With the load', formatEng(out, 'V', 4)],
    ['Error, volts', formatEng(potOutput(a, Infinity) - out, 'V', 3)],
    ['Wiper Thevenin resistance', formatEng(a * (1 - a) * POT_R, 'Ω', 4)],
  ]);
}

// Make the potentiometer's controls.
function setUpPot() {
  $('potLoad').addEventListener('change', updatePot);
  slider($('potSliders'), { label: 'Wiper α', min: 0, max: 1, step: 0.01, value: pot.alpha, format: (x) => x.toFixed(2) },
    (x) => { pot.alpha = x; updatePot(); });
}

/* ───────── build ───────── */

drawTopology();
drawEx1();
drawEx2();
drawSeries();
drawParallel();
drawEx3();
drawVdiv();
drawEx4();
drawEx5();
drawEx6();
drawEx1x();
setUpKcl();
setUpWalk();
updateWalk();
setUpLadder();
setUpIdiv();
setUpLoad();
setUpPot();
initChapter('kirchhoffs-laws');
