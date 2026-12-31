// Lab 2 page: drawings and tools.
import { $, svgEl, formatEng, markPrediction, selfCheck, slider } from '../../lib/ui.js';
import { formatOhms, parseOhms } from '../../lib/eseries.js';
import { schematic } from '../../lib/schematic.js';
import { plot } from '../../lib/plot.js';
import { solveBridge, bridgeThevenin, solveExample, loadedReading } from './circuit.js';

const BLUE = '#2a62a8', RED = '#b33366';

// A random factor within ±pct percent of 1.
function around(pct) {
  return 1 + (Math.random() * 2 - 1) * pct / 100;
}

// Four significant digits with a unit prefix; rounding residue shows as zero.
function show(value, unit) {
  return formatEng(Math.abs(value) < 1e-9 ? 0 : value, unit, 4);
}

function ohms(value) {
  return formatOhms(value, 4, true);
}

// A current written with an arrow in its real direction: `forward` and `back` are the two arrows.
function arrowCurrent(amps, forward, back) {
  return (amps < -1e-9 ? back : forward) + ' ' + show(Math.abs(amps), 'A');
}

/* ───────── drawings ───────── */

// A vertical DC source between yTop and yBottom; the plus end follows the sign of `volts`.
function supply(s, x, yTop, yBottom, volts, label, side) {
  const opts = { label, value: show(Math.abs(volts), 'V'), side };
  // the part helper puts side 1 text on the right for a vertical part
  if (volts >= 0) s.vsource(x, yBottom, x, yTop, opts);
  else s.vsource(x, yTop, x, yBottom, opts);
}

// A DC current source with its arrow pointing from (x, y1) up to (x, y2). The library has no symbol for it.
function currentSource(svg, s, x, y1, y2) {
  const mid = (y1 + y2) / 2;
  s.wire([[x, y1], [x, mid + 18]]);
  s.wire([[x, mid - 18], [x, y2]]);
  svgEl('circle', { cx: x, cy: mid, r: 18, fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, svg);
  svgEl('path', { d: `M${x},${mid + 11} L${x},${mid - 10} M${x - 5},${mid - 3} L${x},${mid - 11} L${x + 5},${mid - 3}`,
    fill: 'none', stroke: '#26252e', 'stroke-width': 2 }, svg);
}

// The lab's bridge. `values` (node voltages and currents) may be null to hide them; `RL` adds the load.
function drawBridge(svg, p, values, RL) {
  svg.textContent = '';
  const s = schematic(svg);
  const q = '?';
  // top branch
  s.wire([[85, 150], [85, 65]]);
  s.resistor(85, 65, 365, 65, { label: 'R5', value: ohms(p.R5) });
  s.wire([[365, 65], [365, 150]]);
  // middle
  s.resistor(85, 150, 225, 150, { label: 'R1', value: ohms(p.R1) });
  s.resistor(225, 150, 365, 150, { label: 'R3', value: ohms(p.R3) });
  s.dot(85, 150); s.dot(225, 150); s.dot(365, 150);
  // left source
  s.wire([[85, 150], [85, 180]]);
  supply(s, 85, 180, 270, p.V1, 'V1', -1);
  s.ground(85, 270);
  // R2
  s.resistor(225, 150, 225, 280, { label: 'R2', value: ohms(p.R2) });
  s.ground(225, 280);
  // R4 and source 2
  s.resistor(365, 150, 365, 255, { label: 'R4', value: ohms(p.R4) });
  supply(s, 365, 255, 335, p.V2, 'V2', 1);
  s.ground(365, 335);

  s.text(218, 140 + 48, 'A', 'end');
  s.text(373, 143, 'B');
  const va = values ? show(values.VA, 'V') : q, vb = values ? show(values.VB, 'V') : q;
  s.text(209, 205, va, 'end', BLUE);
  s.text(349, 188, vb, 'end', BLUE);

  const cur = (x, y, amps, forward, back, anchor) =>
    s.text(x, y, values ? arrowCurrent(amps, forward, back) : forward + ' ' + q, anchor, RED);
  const v = values || {};
  cur(225, 88, v.I5, '→', '←', 'middle');
  cur(155, 172, v.I1, '→', '←', 'middle');
  cur(295, 172, v.I3, '→', '←', 'middle');
  cur(241, 245, v.I2, '↓', '↑', 'start');
  cur(381, 232, v.I4, '↓', '↑', 'start');

  if (RL !== undefined) {
    s.wire([[365, 150], [465, 150]]);
    s.resistor(465, 150, 465, 280, { label: 'RL', value: ohms(RL) });
    s.ground(465, 280);
  }
}

// V_Th in series with R_Th, feeding R_L.
function drawEquivalent(svg, th, RL) {
  svg.textContent = '';
  const s = schematic(svg);
  s.wire([[85, 90], [85, 60]]);
  supply(s, 85, 90, 180, th.Voc, 'VTh', -1);
  s.ground(85, 180);
  s.resistor(85, 60, 255, 60, { label: 'RTh', value: ohms(th.Rth) });
  s.resistor(255, 60, 255, 180, { label: 'RL', value: ohms(RL) });
  s.ground(255, 180);
  s.dot(255, 60);
  s.text(263, 52, 'B');
}

function drawExample(svg, p) {
  const s = schematic(svg);
  s.wire([[75, 70], [75, 100]]);
  supply(s, 75, 100, 190, p.V, 'V', -1);
  s.ground(75, 190);
  s.resistor(75, 70, 195, 70, { label: 'Ra', value: formatOhms(p.Ra) });
  s.resistor(195, 70, 315, 70, { label: 'Rc', value: formatOhms(p.Rc) });
  s.resistor(195, 70, 195, 200, { label: 'Rb', value: formatOhms(p.Rb) });
  s.resistor(315, 70, 315, 200, { label: 'Rd', value: formatOhms(p.Rd) });
  s.ground(195, 200); s.ground(315, 200);
  s.wire([[315, 70], [405, 70]]);
  currentSource(svg, s, 405, 200, 70);
  s.ground(405, 200);
  s.text(430, 139, formatEng(p.I, 'A', 2));
  s.dot(195, 70); s.dot(315, 70);
  s.text(195, 60, 'X', 'middle');
  s.text(315, 60, 'Y', 'middle');
}

// Source and resistance inside a dashed box, shared by the two meter figures.
function drawMeterSource(svg, s) {
  s.wire([[70, 90], [70, 60]]);
  s.vsource(70, 180, 70, 90, { label: 'VTh', side: -1 });
  s.ground(70, 180);
  s.resistor(70, 60, 180, 60, { label: 'RTh' });
  s.terminal(180, 60);
}

// A dashed outline with a caption, for "this is all inside the meter".
function meterBox(svg, s, x, y, w, h, caption) {
  svgEl('rect', { x, y, width: w, height: h, rx: 8, fill: 'none', stroke: '#6a6975', 'stroke-dasharray': '5 4' }, svg);
  s.text(x + w / 2, y - 6, caption, 'middle', '#6a6975');
}

function drawMeterFigures() {
  const a = schematic($('ammSvg'));
  drawMeterSource($('ammSvg'), a);
  a.resistor(180, 60, 270, 60, { label: 'RA' });
  a.wire([[270, 60], [270, 90]]);
  a.meter(270, 90, 270, 160, 'A');
  a.wire([[270, 160], [270, 180]]);
  a.ground(270, 180);
  meterBox($('ammSvg'), a, 188, 30, 128, 140, 'real ammeter');

  const v = schematic($('vmSvg'));
  drawMeterSource($('vmSvg'), v);
  v.wire([[180, 60], [290, 60]]);
  v.resistor(215, 60, 215, 180, { label: 'Rin' });
  v.meter(290, 60, 290, 180, 'V');
  v.ground(215, 180); v.ground(290, 180);
  v.dot(215, 60);
  meterBox($('vmSvg'), v, 193, 30, 130, 165, 'real voltmeter');
}

/* ───────── 1, 3, 5 · worked example ───────── */

const EX = { V: 12, I: 0.002, Ra: 2200, Rb: 4700, Rc: 1500, Rd: 3300 };

function fillExample() {
  const sol = solveExample(EX);
  const k = (r) => r / 1000;
  drawExample($('exSvg'), EX);
  const gxx = 1 / k(EX.Ra) + 1 / k(EX.Rb) + 1 / k(EX.Rc);
  const gyy = 1 / k(EX.Rc) + 1 / k(EX.Rd);
  const gxy = 1 / k(EX.Rc);
  const drive = EX.V / k(EX.Ra);
  $('exMatrix').innerHTML =
    `${gxx.toFixed(4)} V<sub>X</sub> − ${gxy.toFixed(4)} V<sub>Y</sub> = ${drive.toFixed(3)}<br>` +
    `−${gxy.toFixed(4)} V<sub>X</sub> + ${gyy.toFixed(4)} V<sub>Y</sub> = ${(EX.I * 1000).toFixed(3)}`;
  const iab = (sol.VX - sol.VY) / EX.Rc;
  $('exAnswer').innerHTML =
    `Solving, V<sub>X</sub> = <strong>${show(sol.VX, 'V')}</strong> and V<sub>Y</sub> = <strong>${show(sol.VY, 'V')}</strong>. ` +
    `The current through R<sub>c</sub> from X to Y is (V<sub>X</sub> − V<sub>Y</sub>) / R<sub>c</sub> = ${show(iab, 'A')}` +
    (iab < 0 ? ': negative, so it really flows from Y to X.' : '.');

  $('exVoc').innerHTML = `Open circuit: nothing changes from the analysis above, so V<sub>oc</sub> = V<sub>Y</sub> = <strong>${show(sol.VY, 'V')}</strong>.`;
  $('exIsc').innerHTML = `Short circuit: V<sub>Y</sub> = 0, so R<sub>d</sub> carries nothing. Node X alone gives V<sub>X</sub> = ${show(sol.VXsc, 'V')}, ` +
    `and I<sub>sc</sub> = V<sub>X</sub> / R<sub>c</sub> + ${formatEng(EX.I, 'A', 2)} = <strong>${show(sol.Isc, 'A')}</strong>.`;
  $('exRth').innerHTML = `R<sub>Th</sub> = V<sub>oc</sub> / I<sub>sc</sub> = <strong>${ohms(sol.VY / sol.Isc)}</strong>.`;
  $('exOff').innerHTML = `Sources off: the 12 V source becomes a wire and the current source is removed. From Y to ground, ` +
    `R<sub>d</sub> ∥ (R<sub>c</sub> + R<sub>a</sub> ∥ R<sub>b</sub>) = <strong>${ohms(sol.Rth)}</strong>, the same value (∥ means "in parallel with").`;

  const RA = 5, Rin = 10e6;
  const iRead = sol.VY / (sol.Rth + RA);
  const vRead = loadedReading(sol.VY, sol.Rth, Rin);
  $('exMeters').innerHTML =
    `On the example's output (R<sub>Th</sub> = ${ohms(sol.Rth)}), an ammeter with R<sub>A</sub> = ${RA} Ω reads ${show(iRead, 'A')} ` +
    `instead of ${show(sol.Isc, 'A')} (${((iRead / sol.Isc - 1) * 100).toFixed(2)}%). A ${formatOhms(Rin)} voltmeter reads ` +
    `${show(vRead, 'V')} instead of ${show(sol.VY, 'V')} (${((vRead / sol.VY - 1) * 100).toFixed(3)}%).`;
}

/* ───────── 2 · bridge solver ───────── */

const NOMINAL = { V1: 9, V2: -3.3, R1: 2000, R2: 4640, R3: 1000, R4: 1500, R5: 6810 };
const PARTS = [['V1', 'V'], ['V2', 'V'], ['R1', 'Ω'], ['R2', 'Ω'], ['R3', 'Ω'], ['R4', 'Ω'], ['R5', 'Ω']];
const NODE_TARGETS = [
  { key: 'VA', label: 'V<sub>A</sub>', unit: 'V', scale: 1 },
  { key: 'VB', label: 'V<sub>B</sub>', unit: 'V', scale: 1 },
  { key: 'I3', label: 'I<sub>R3</sub>', unit: 'mA', scale: 1000 },
];
const TH_TARGETS = [
  { key: 'Voc', label: 'V<sub>oc</sub> = V<sub>Th</sub>', unit: 'V', scale: 1 },
  { key: 'Isc', label: 'I<sub>sc</sub>', unit: 'mA', scale: 1000 },
  { key: 'Rth', label: 'R<sub>Th</sub>', unit: 'kΩ', scale: 0.001 },
];

let parts = null;       // the values in the boxes, or null while one is invalid
let nodesShown = false; // have the solver's answers been revealed?
let thShown = false;    // has the equivalent been revealed?
let RL = 2200;

function buildInputs() {
  $('parts').innerHTML = PARTS.map(([key, unit]) =>
    `<label><span>${key[0]}<sub>${key.slice(1)}</sub></span><input type="text" id="in_${key}" aria-label="${key} in ${unit === 'V' ? 'volts' : 'ohms'}">${unit}</label>`).join('');
  for (const [key] of PARTS) $('in_' + key).addEventListener('input', readParts);
}

// A new set of 1% resistors and nominal supplies, written into the boxes.
function randomizeParts() {
  for (const [key, unit] of PARTS) {
    const value = unit === 'V' ? NOMINAL[key] : NOMINAL[key] * around(1);
    $('in_' + key).value = unit === 'V' ? String(value) : formatOhms(value, 4, true).replace(/[ Ω]/g, '');
  }
  readParts();
}

// Parse the boxes. Sources may be any number; resistors must be positive.
function readParts() {
  const next = {};
  let bad = false;
  for (const [key, unit] of PARTS) {
    const box = $('in_' + key);
    const text = box.value.trim();
    const value = unit === 'V' ? Number(text === '' ? NaN : text) : parseOhms(text);
    const good = unit === 'V' ? Number.isFinite(value) && Math.abs(value) <= 1000 : value >= 0.1 && value <= 1e9;
    box.classList.toggle('bad', !good);
    if (!good) bad = true;
    next[key] = value;
  }
  parts = bad ? null : next;
  $('partErr').textContent = bad ? 'Check the marked values: supplies are numbers of volts up to ±1000, resistors 0.1 Ω to 1 GΩ (for example 4.64k).' : '';
  nodesShown = false;
  thShown = false;
  refresh();
}

// A table of predictions: quantity, input box, revealed value, mark.
function buildPredictTable(table, targets, prefix) {
  table.innerHTML = '<tr><th>Quantity</th><th>Predicted</th><th>Solved</th><th></th></tr>' + targets.map((t) =>
    `<tr><td>${t.label}</td><td style="white-space:nowrap"><input type="text" inputmode="decimal" id="${prefix}p_${t.key}" aria-label="predicted ${t.key} in ${t.unit}"> ${t.unit}</td>` +
    `<td id="${prefix}v_${t.key}"></td><td id="${prefix}m_${t.key}"></td></tr>`).join('');
}

// Show the answers and mark the predictions. A true value near zero is marked by absolute error.
function markTable(targets, prefix, truth) {
  for (const t of targets) {
    const value = truth[t.key] * t.scale;
    const guess = Number($(prefix + 'p_' + t.key).value.trim() || NaN);
    $(prefix + 'v_' + t.key).textContent = (Math.abs(value) < 1e-9 ? 0 : value).toPrecision(4) + ' ' + t.unit;
    const cell = $(prefix + 'm_' + t.key);
    if (Math.abs(value) < 1e-3 && Number.isFinite(guess)) {
      cell.innerHTML = Math.abs(guess - value) < 1e-3 ? '<span class="ok">✓</span>' : '<span class="no">✗</span>';
    } else {
      markPrediction(cell, guess, value, 1);
    }
  }
}

function clearTable(targets, prefix) {
  for (const t of targets) {
    $(prefix + 'v_' + t.key).textContent = '';
    $(prefix + 'm_' + t.key).textContent = '';
  }
}

// True when every prediction box holds a number; answers stay hidden until then.
function allPredicted(targets, prefix) {
  return targets.every((t) => Number.isFinite(Number($(prefix + 'p_' + t.key).value.trim() || NaN)));
}

// Redraw both bridge tools from the present parts.
function refresh() {
  $('nodeCheck').disabled = !parts;
  $('thCheck').disabled = !parts;
  if (!nodesShown) {
    clearTable(NODE_TARGETS, 'n');
    $('nodeNote').textContent = 'Currents are positive from A to B.';
  }
  if (!thShown) {
    clearTable(TH_TARGETS, 't');
    $('thNote').textContent = '';
    $('compare').hidden = true;
  }
  if (!parts) {
    $('bridgeSvg').textContent = '';
    return;
  }
  drawBridge($('bridgeSvg'), parts, nodesShown ? solveBridge(parts) : null);
  if (thShown) drawComparison();
}

function checkNodes() {
  if (!allPredicted(NODE_TARGETS, 'n')) {
    $('nodeNote').textContent = 'Enter all three predictions as numbers first (currents are positive from A to B).';
    return;
  }
  const sol = solveBridge(parts);
  nodesShown = true;
  markTable(NODE_TARGETS, 'n', sol);
  drawBridge($('bridgeSvg'), parts, sol);
  $('nodeNote').textContent = `Currents are positive from A to B. Source currents: V1 delivers ${show(sol.I1 + sol.I5, 'A')} out of its top terminal; ` +
    `V2 carries the current of R4, ${show(sol.I4, 'A')}, from B toward the source.`;
}

/* ───────── 4 · load comparison ───────── */

function checkThevenin() {
  if (!allPredicted(TH_TARGETS, 't')) {
    $('thNote').textContent = 'Enter all three predictions as numbers first.';
    return;
  }
  const th = bridgeThevenin(parts);
  thShown = true;
  markTable(TH_TARGETS, 't', th);
  const RA = 5;
  $('thNote').textContent = `Sources turned off, the resistance from B to ground is ${ohms(th.Rth)}. ` +
    `A real ammeter with 5 Ω of its own used as the short would read ${show(th.Voc / (th.Rth + RA), 'A')}, not ${show(th.Isc, 'A')}.`;
  $('compare').hidden = false;
  drawComparison();
}

function readout(list, VL, IL) {
  list.innerHTML = `<dt>Load voltage V<sub>L</sub></dt><dd>${show(VL, 'V')}</dd>` +
    `<dt>Load current I<sub>L</sub></dt><dd>${show(IL, 'A')}</dd>`;
}

// The two circuits and the load line at the present R_L. Each side is computed from its own circuit.
function drawComparison() {
  const th = bridgeThevenin(parts);
  const full = solveBridge(parts, RL);
  const eqVL = loadedReading(th.Voc, th.Rth, RL);
  drawBridge($('origSvg'), parts, solveBridge(parts, RL), RL);
  readout($('origOut'), full.VB, full.IL);
  drawEquivalent($('eqSvg'), th, RL);
  readout($('eqOut'), eqVL, eqVL / RL);
  drawLoadLine(th, full.VB, full.IL);
}

// Load line in V and mA, the resistor's own line I = V / R_L, and where they cross.
function drawLoadLine(th, VL, IL) {
  const Imax = Math.abs(th.Isc) * 1000 || 1;
  const Vmax = Math.abs(th.Voc) || 1;
  const sign = th.Voc < 0 ? -1 : 1;
  // a narrower drawing on small screens keeps the tick labels readable
  $('loadPlot').setAttribute('viewBox', window.innerWidth < 700 ? '0 0 340 270' : '0 0 520 300');
  // magnitudes are plotted, so a negative output draws the same picture
  const vAt = sign * VL, iAt = sign * IL * 1000;
  plot($('loadPlot'), {
    x: { min: 0, max: Imax * 1.1, label: (sign < 0 ? 'magnitude of ' : '') + 'load current (mA)', eng: false },
    y: { min: 0, max: Vmax * 1.15, label: (sign < 0 ? 'magnitude of ' : '') + 'load voltage (V)' },
    series: [
      { points: [[0, Vmax], [Imax, 0]], color: BLUE, label: 'load line of the source' },
      { points: [[0, 0], [Imax * 1.1, Imax * 1.1 / 1000 * RL]], color: '#217a4e', dash: '6 4', label: 'resistor: V = I R' },
    ],
    marks: [{ x: iAt, y: vAt, color: RED }],
  });
}

/* ───────── 7 · meter resistance bench ───────── */

const PAIRS = [['1 kΩ pair', 1000], ['100 kΩ pair', 100e3], ['10 MΩ pair', 10e6]];
const RIN_TARGETS = [['Vth', 'V<sub>Th</sub>', 'V'], ['Rth', 'R<sub>Th</sub>', 'Ω'], ['Rin', 'R<sub>in</sub>', 'Ω']];
let bench = null, pair = 0;

// Round to the four digits an instrument shows.
function digits4(value) {
  return Number(value.toPrecision(4));
}

// Draw a new supply, meter and three resistor pairs.
function newBench() {
  bench = {
    Vin: 9 * around(0.3),
    Rin: 10e6 * around(8),
    pairs: PAIRS.map(([, r]) => [r * around(1), r * around(1)]),
  };
  showBench();
}

// The divider's true Thevenin values and the meter's displayed reading for the selected pair.
function benchState() {
  const [R1, R2] = bench.pairs[pair];
  const Vth = bench.Vin * R2 / (R1 + R2);
  const Rth = R1 * R2 / (R1 + R2);
  return { R1, R2, Vth, Rth, reading: digits4(loadedReading(Vth, Rth, bench.Rin)) };
}

function drawRinSchematic(nominal) {
  const svg = $('rinSvg');
  svg.textContent = '';
  const s = schematic(svg);
  const value = formatOhms(nominal);
  s.wire([[75, 90], [75, 30], [165, 30]]);
  s.vsource(75, 190, 75, 90, { label: 'Vin', value: '9 V', side: -1 });
  s.ground(75, 190);
  s.resistor(165, 30, 165, 130, { label: 'R1', value, side: -1 });
  s.resistor(165, 130, 165, 230, { label: 'R2', value, side: -1 });
  s.ground(165, 230);
  s.dot(165, 130);
  s.wire([[165, 130], [330, 130]]);
  s.resistor(245, 130, 245, 230, { label: 'Rin', value: '?' });
  s.meter(330, 130, 330, 230, 'V');
  s.ground(245, 230); s.ground(330, 230);
  s.dot(245, 130);
  meterBox(svg, s, 215, 106, 145, 150, 'real voltmeter');
}

// Redraw the bench for the selected pair and clear the student's work.
function showBench() {
  const [name, nominal] = PAIRS[pair];
  const st = benchState();
  [...$('pairs').children].forEach((button, i) => {
    button.className = i === pair ? 'on' : '';
    button.setAttribute('aria-pressed', i === pair);
  });
  drawRinSchematic(nominal);
  $('rinReading').textContent = st.reading.toPrecision(4) + ' V';
  $('rinGiven').innerHTML =
    `<tr><td>V<sub>in</sub>, voltmeter on the supply</td><td class="num">${bench.Vin.toPrecision(4)} V</td></tr>` +
    `<tr><td>R<sub>1</sub>, ohmmeter, out of circuit</td><td class="num">${ohms(st.R1)}</td></tr>` +
    `<tr><td>R<sub>2</sub>, ohmmeter, out of circuit</td><td class="num">${ohms(st.R2)}</td></tr>`;
  $('rinTable').innerHTML = RIN_TARGETS.map(([key, label, unit]) =>
    `<tr><td>${label}</td><td style="white-space:nowrap"><input type="text" id="rp_${key}" aria-label="your ${key} in ${unit}" placeholder="${unit === 'Ω' ? 'as 4.7M' : ''}"> ${unit}</td><td id="rm_${key}"></td></tr>`).join('');
  $('rinNote').textContent = '';
}

// The range of R_in that would produce this reading, allowing half a count of rounding.
function rinRange(st) {
  const solve = (v) => (v < st.Vth ? st.Rth * v / (st.Vth - v) : Infinity);
  const half = Math.pow(10, Math.floor(Math.log10(st.reading)) - 3) / 2;
  return [solve(st.reading - half), solve(st.reading + half)];
}

function checkRin() {
  const st = benchState();
  // the V_Th and R_Th a careful student gets from the displayed readings
  const [R1, R2] = [digits4(st.R1), digits4(st.R2)];
  const Vth = digits4(bench.Vin) * R2 / (R1 + R2);
  const Rth = R1 * R2 / (R1 + R2);
  markPrediction($('rm_Vth'), Number($('rp_Vth').value.trim() || NaN), Vth, 0.2);
  markPrediction($('rm_Rth'), parseOhms($('rp_Rth').value), Rth, 0.5);

  const guess = parseOhms($('rp_Rin').value);
  if (!(guess > 0)) {
    $('rm_Rin').innerHTML = '<span class="dim">no value</span>';
    $('rinNote').textContent = 'Enter R_in as a resistance, for example 4.7M.';
    return;
  }
  // judged by the reading your R_in predicts, within two counts
  const predicted = loadedReading(Vth, Rth, guess);
  const count = Math.pow(10, Math.floor(Math.log10(st.reading)) - 3);
  const good = Math.abs(predicted - st.reading) <= 2 * count;
  $('rm_Rin').innerHTML = good ? '<span class="ok">✓ fits</span>' : '<span class="no">✗</span>';
  const [lo, hi] = rinRange(st);
  let range;
  if (!isFinite(lo)) range = 'no finite value: the displayed reading cannot be told apart from V<sub>Th</sub>';
  else if (!isFinite(hi)) range = `anything above ${formatOhms(lo)}, with no upper limit`;
  else range = `${formatOhms(lo, 4, true)} to ${formatOhms(hi, 4, true)}`;
  $('rinNote').innerHTML = `Your R<sub>in</sub> predicts a reading of ${predicted.toPrecision(4)} V; the meter shows ${st.reading.toPrecision(4)} V.<br>` +
    `This meter's R<sub>in</sub> is ${formatOhms(bench.Rin, 4, true)}. With this pair, the last digit of the reading alone allows ${range}.`;
}

/* ───────── 8 · self-check ───────── */

const QUESTIONS = [
  { q: 'A node connects through resistors to three other nodes. How many KCL equations does that node contribute, if no source fixes its voltage?',
    opts: ['One', 'Two', 'Three'], a: 0,
    why: 'One unknown voltage, one equation: the three resistor currents leaving the node add to the current pushed in.' },
  { q: 'Node P is joined to the positive terminal of a supply whose negative terminal is grounded. Another supply has its positive terminal grounded, and its negative terminal at node Q. Both are set to 5 V. What are V<sub>P</sub> and V<sub>Q</sub>?',
    opts: ['+5 V and +5 V', '+5 V and −5 V', '−5 V and +5 V'], a: 1,
    why: 'A source fixes the difference between its terminals. With the plus end at ground, the other end is 5 V below ground.' },
  { q: 'A two-terminal circuit has V<sub>oc</sub> = 6 V and I<sub>sc</sub> = 4 mA. What is R<sub>Th</sub>?',
    opts: ['24 Ω', '667 Ω', '1.5 kΩ'], a: 2,
    why: 'R<sub>Th</sub> = V<sub>oc</sub> / I<sub>sc</sub> = 6 V / 0.004 A = 1500 Ω.' },
  { q: 'To find R<sub>Th</sub> by turning off the sources, you replace',
    opts: ['voltage sources by wires and current sources by open circuits', 'voltage sources by open circuits and current sources by wires', 'all sources by wires'], a: 0,
    why: 'A voltage source set to 0 V is a wire. A current source set to 0 A passes no current, an open circuit.' },
  { q: 'The same 3 kΩ load is put on a circuit and then on its Thevenin equivalent. The load current is',
    opts: ['larger on the original, which has more sources', 'the same on both', 'the same only when the load equals R<sub>Th</sub>'], a: 1,
    why: 'The equivalent has the same voltage and current relation at the terminals, so every load sees the same values.' },
  { q: 'An ammeter is used to short a circuit whose R<sub>Th</sub> is 20 Ω, and the ammeter has 5 Ω of its own. The reading is',
    opts: ['equal to I<sub>sc</sub>', '80% of I<sub>sc</sub>', '25% of I<sub>sc</sub>'], a: 1,
    why: 'I<sub>read</sub> / I<sub>sc</sub> = R<sub>Th</sub> / (R<sub>Th</sub> + R<sub>A</sub>) = 20 / 25.' },
  { q: 'A source with V<sub>Th</sub> = 10 V and R<sub>Th</sub> = 1 MΩ is measured with a voltmeter of input resistance 4 MΩ. It reads',
    opts: ['10 V', '8 V', '2 V'], a: 1,
    why: 'The meter is the lower leg of a divider: 10 V × 4 / (1 + 4) = 8 V.' },
];

/* ───────── start ───────── */

fillExample();
drawMeterFigures();

buildInputs();
buildPredictTable($('nodeTable'), NODE_TARGETS, 'n');
buildPredictTable($('thTable'), TH_TARGETS, 't');
randomizeParts();
$('randomize').addEventListener('click', randomizeParts);
$('nodeCheck').addEventListener('click', checkNodes);
$('thCheck').addEventListener('click', checkThevenin);
slider($('loadSlider'), { label: 'Load R<sub>L</sub>', min: 100, max: 100e3, value: RL, log: true, format: ohms }, (value) => {
  RL = value;
  if (thShown && parts) drawComparison();
});

PAIRS.forEach(([name], i) => {
  const button = document.createElement('button');
  button.textContent = name;
  button.addEventListener('click', () => { pair = i; showBench(); });
  $('pairs').appendChild(button);
});
newBench();
$('newMeter').addEventListener('click', newBench);
$('rinCheck').addEventListener('click', checkRin);

selfCheck($('quiz'), QUESTIONS);
