// B EE 200 course text, chapter "Voltage, Current, Power and Resistance": static and interactive figures.

import { $, svgEl, formatEng, parseEng, slider } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';
import { plot, sample } from '../lib/plot.js';
import { E96, formatOhms } from '../lib/eseries.js';
import { initChapter } from '../lib/book.js';

const ELEMENTARY_CHARGE = 1.602176634e-19;
const BLUE = '#2a62a8', ORANGE = '#b8521c', GREEN = '#217a4e', ROSE = '#b33366', INK = '#26252e';

// ---------- small helpers ----------

// Fill a <dl class="readout"> from [label, value] pairs.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
}

// A value in scientific notation as HTML: 6.24 × 10^15.
function sci(value, digits = 3) {
  if (value === 0) return '0';
  const [mantissa, exponent] = value.toExponential(digits - 1).split('e');
  return `${mantissa} × 10<sup>${Number(exponent)}</sup>`;
}

// An SVG text element in the figure font.
function label(svg, x, y, text, anchor = 'middle', color = INK, size = 13) {
  return svgEl('text', { x, y, 'text-anchor': anchor, fill: color, 'font-size': size, 'font-family': '"Source Sans 3", sans-serif' }, svg, text);
}

// A generic two-terminal element: a box with leads from (x1, y1) to (x2, y2), horizontal or vertical.
function box(svg, s, x1, y1, x2, y2, name) {
  const vertical = x1 === x2;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const w = vertical ? 34 : 56, h = vertical ? 56 : 34;
  s.wire([[x1, y1], [x2, y2]]);
  svgEl('rect', { x: mx - w / 2, y: my - h / 2, width: w, height: h, rx: 5, fill: '#f6f2ea', stroke: INK, 'stroke-width': 2 }, svg);
  label(svg, mx, my + 5, name, 'middle', INK, 14);
}

// A loop with a source on the left and one load on the right; `drawLoad` places the load.
function simpleLoop(id, sourceValue, currentText, drawLoad) {
  const svg = $(id);
  const s = schematic(svg);
  s.vsource(80, 140, 80, 30, { value: sourceValue, side: -1 });
  s.wire([[80, 30], [250, 30]]);
  s.wire([[250, 140], [80, 140]]);
  drawLoad(svg, s);
  s.arrow(135, 18, 195, 18);
  label(svg, 202, 22, currentText, 'start', ORANGE);
}

// Turn "R_w" inside a figure's labels into R with a subscript w.
function subscripts(svg) {
  for (const node of svg.querySelectorAll('text')) {
    const parts = node.textContent.split(/_([a-z0-9]+)/);
    if (parts.length === 1) continue;
    node.textContent = '';
    // odd entries are subscripts; the text after one moves back up to the baseline
    parts.forEach((part, n) => {
      if (part === '') return;
      const attrs = n % 2 ? { dy: 3, 'font-size': '75%' } : { dy: n ? -3 : 0 };
      svgEl('tspan', attrs, node, part);
    });
  }
}

// ---------- static figures ----------

// A wire cross-section with electrons drifting one way and conventional current the other.
function drawChargeFigure() {
  const svg = $('figCharge');
  const s = schematic(svg);
  svgEl('rect', { x: 20, y: 45, width: 320, height: 50, rx: 10, fill: '#fbead9', stroke: ORANGE }, svg);
  svgEl('ellipse', { cx: 180, cy: 70, rx: 10, ry: 25, fill: 'none', stroke: INK, 'stroke-width': 2, 'stroke-dasharray': '4 3' }, svg);
  for (const x of [60, 115, 235, 290]) {
    svgEl('circle', { cx: x, cy: 70, r: 9, fill: '#cfe2f8', stroke: BLUE }, svg);
    label(svg, x, 74, '−', 'middle', BLUE, 15);
    s.arrow(x - 11, 70, x - 32, 70, { color: BLUE });
  }
  label(svg, 180, 38, 'cross-section');
  s.arrow(130, 18, 230, 18);
  label(svg, 238, 22, 'current i', 'start', ORANGE);
  label(svg, 180, 118, 'electrons drift this way ←', 'middle', BLUE);
}

// Node potentials measured from ground, and the difference between two of them.
function drawNodeFigure() {
  const svg = $('figNodes');
  const s = schematic(svg);
  box(svg, s, 70, 40, 250, 40, 'X');
  box(svg, s, 250, 40, 250, 150, 'Y');
  s.wire([[250, 150], [70, 150]]);
  s.vsource(70, 150, 70, 40, {});
  s.terminal(100, 40); s.terminal(225, 40); s.ground(160, 150); s.dot(160, 150);
  label(svg, 100, 25, 'a: 7 V');
  label(svg, 235, 25, 'b: 3 V');
  s.vlabel(115, 66, 210, 66, 'v_ab = 4 V');
  label(svg, 160, 186, '0 V');
}

// The two combinations of current arrow and voltage marks.
function drawPscFigure() {
  const svg = $('figPsc');
  const s = schematic(svg);
  [[90, true, 'p = +vi'], [270, false, 'p = −vi']].forEach(([x, entersPlus, formula]) => {
    box(svg, s, x, 10, x, 130, '');
    s.vlabel(x + 30, 48, x + 30, 92, 'v');
    if (!entersPlus) {
      // arrow enters the bottom (minus) terminal
      s.arrow(x - 14, 132, x - 14, 100);
      label(svg, x - 24, 121, 'i', 'end', ORANGE);
    } else {
      s.arrow(x - 14, 8, x - 14, 40);
      label(svg, x - 24, 29, 'i', 'end', ORANGE);
    }
    label(svg, x, 154, formula, 'middle', INK, 15);
  });
}

// The symbols of the two independent sources.
function drawSourcesFigure() {
  const s = schematic($('figSources'));
  s.vsource(90, 120, 90, 20, { label: 'voltage', value: 'v = V_s' });
  s.isource(240, 120, 240, 20, { label: 'current', value: 'i = I_s' });
  for (const x of [90, 240]) { s.terminal(x, 20); s.terminal(x, 120); }
}

// An open switch across a source, and a wire shorting two terminals.
function drawOpenShortFigure() {
  const svg = $('figOpenShort');
  const s = schematic(svg);
  s.vsource(40, 110, 40, 30, {});
  s.wire([[40, 30], [120, 30]]);
  s.wire([[40, 110], [120, 110]]);
  s.terminal(120, 30); s.terminal(120, 110);
  s.vlabel(140, 45, 140, 95, 'v');
  label(svg, 80, 140, 'open: i = 0');
  s.wire([[210, 30], [300, 30], [300, 110], [210, 110]]);
  s.terminal(210, 30); s.terminal(210, 110);
  s.arrow(240, 18, 280, 18, { label: 'i' });
  label(svg, 260, 140, 'short: v = 0');
}

// The circuit figures of the worked examples.
function drawExampleFigures() {
  simpleLoop('exCharge', '5.0 V', '12.0 mA', (svg, s) => box(svg, s, 250, 30, 250, 140, 'load'));
  simpleLoop('exFan', '12.0 V', '0.250 A', (svg, s) => {
    s.meter(250, 30, 250, 140, 'M', { value: 'fan', fill: '#cbebd9' });
  });
  simpleLoop('exRating', '18.0 V', 'i', (svg, s) => s.resistor(250, 30, 250, 140, { value: '680 Ω' }));
  simpleLoop('exE96', '12.0 V', 'i', (svg, s) => s.resistor(250, 30, 250, 140, { value: '2.43 kΩ' }));

  // loop with mixed references
  const loop = $('exLoop');
  const a = schematic(loop);
  a.vsource(70, 180, 70, 50, { label: 'v_s', side: -1 });
  box(loop, a, 70, 50, 270, 50, 'A');
  box(loop, a, 270, 50, 270, 180, 'B');
  a.wire([[270, 180], [70, 180]]);
  a.vlabel(212, 20, 128, 20, 'v_a');
  a.vlabel(308, 88, 308, 144, 'v_b');
  a.arrow(82, 38, 122, 38, { label: 'i_1' });
  a.arrow(238, 178, 238, 146);
  label(loop, 228, 168, 'i_b', 'end', ORANGE);

  // internal resistance
  const inner = $('exInternal');
  const b = schematic(inner);
  svgEl('rect', { x: 30, y: 15, width: 190, height: 160, rx: 8, fill: 'none', stroke: '#6a6975', 'stroke-dasharray': '6 5' }, inner);
  b.vsource(100, 150, 100, 50, { value: '5.00 V', side: -1 });
  b.resistor(100, 50, 200, 50, { label: 'r' });
  b.wire([[200, 50], [280, 50]]);
  b.resistor(280, 50, 280, 150, { value: '12.0 Ω', side: -1 });
  b.wire([[280, 150], [100, 150]]);
  b.terminal(220, 50); b.terminal(220, 150);
  b.vlabel(310, 70, 310, 130, '');
  label(inner, 310, 104, '4.80 V', 'middle', BLUE);

  // sensor cable
  const cable = $('exCable');
  const c = schematic(cable);
  c.vsource(60, 160, 60, 40, { value: '12.0 V', side: -1 });
  c.resistor(60, 40, 260, 40, { label: 'R_w (15 m)' });
  c.resistor(260, 160, 60, 160, { label: 'R_w (15 m)', side: -1 });
  box(cable, c, 260, 40, 260, 160, 'S');
  label(cable, 285, 105, 'sensor', 'start');
  c.arrow(78, 28, 110, 28, { label: '0.200 A' });
}

// ---------- prefix converter and drill ----------

// Show the typed value in engineering, scientific and plain notation.
function updateConverter() {
  const text = $('convIn').value;
  const value = parseEng(text);
  if (!isFinite(value)) {
    readout('convOut', [['Value', 'not a number']]);
    return;
  }
  // whatever follows the number and prefix is the unit
  const unit = (text.trim().match(/(Ω|ohms?|Hz|[AVFHWJCsS])$/) || [''])[0];
  readout('convOut', [
    ['Engineering', formatEng(value, unit, 4)],
    ['Scientific', `${sci(value, 4)} ${unit}`],
    ['Plain', `${value.toLocaleString('en-US', { maximumSignificantDigits: 10, maximumFractionDigits: 20 })} ${unit}`],
  ]);
}

const DRILL_PREFIXES = [['p', 1e-12], ['n', 1e-9], ['µ', 1e-6], ['m', 1e-3], ['', 1], ['k', 1e3], ['M', 1e6]];
const DRILL_UNITS = [
  { unit: 'A', prefixes: ['µ', 'm', ''] },
  { unit: 'V', prefixes: ['µ', 'm', '', 'k'] },
  { unit: 'Ω', prefixes: ['', 'k', 'M'] },
  { unit: 'W', prefixes: ['µ', 'm', ''] },
  { unit: 'F', prefixes: ['p', 'n', 'µ'] },
];
const drill = { answer: 0, unit: '', right: 0, asked: 0, done: false };

// A random element of a list.
function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// The size of a prefix letter.
function scaleOf(prefix) {
  return DRILL_PREFIXES.find(([name]) => name === prefix)[1];
}

// Make a new question: a value in one prefix, to be rewritten in a neighboring one.
function newDrill() {
  const group = pick(DRILL_UNITS);
  const from = pick(group.prefixes);
  const to = pick(group.prefixes.filter((p) => p !== from));
  const shown = Number((pick([1, 2.2, 4.7, 6.8]) * pick([1, 10, 100])).toPrecision(3));
  drill.answer = Number((shown * scaleOf(from) / scaleOf(to)).toPrecision(6));
  drill.unit = to + group.unit;
  drill.done = false;
  $('drillQ').textContent = `Write ${shown} ${from}${group.unit} in ${drill.unit}.`;
  $('drillA').value = '';
  $('drillMsg').textContent = '';
}

// Compare the typed number with the answer.
function checkDrill() {
  const typed = Number($('drillA').value.replace(/[,\s]/g, ''));
  if ($('drillA').value.trim() === '' || !isFinite(typed)) {
    $('drillMsg').textContent = 'Enter a number.';
    return;
  }
  const right = Math.abs(typed - drill.answer) <= 1e-6 * Math.abs(drill.answer);
  // only the first attempt at a question counts toward the score
  if (!drill.done) { drill.asked += 1; if (right) drill.right += 1; drill.done = true; }
  $('drillMsg').innerHTML = (right ? '<span class="ok">Correct.</span>' : '<span class="no">Not yet.</span> Count the factors of 1000 between the two prefixes.') +
    ` <span class="dim">First tries: ${drill.right} of ${drill.asked}.</span>`;
}

// Reveal the answer; a revealed question counts as missed.
function showDrill() {
  if (!drill.done) { drill.asked += 1; drill.done = true; }
  const plain = drill.answer.toLocaleString('en-US', { maximumSignificantDigits: 6, maximumFractionDigits: 20 });
  $('drillMsg').textContent = `${plain} ${drill.unit}`;
}

function setupPrefixes() {
  $('convIn').addEventListener('input', updateConverter);
  $('drillCheck').addEventListener('click', checkDrill);
  $('drillShow').addEventListener('click', showDrill);
  $('drillNew').addEventListener('click', newDrill);
  $('drillA').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') checkDrill(); });
  updateConverter();
  newDrill();
}

// ---------- passive sign convention explorer ----------

// volts: top terminal relative to bottom; amps: actual current downward through the element
const psc = { volts: 6, amps: 0.01, flipI: false, flipV: false };

// Draw the element with the chosen references and list v, i, the formula and p.
function drawPsc() {
  const svg = $('pscFig');
  svg.textContent = '';
  const s = schematic(svg);
  box(svg, s, 180, 20, 180, 180, '');
  s.terminal(180, 20); s.terminal(180, 180);
  const plusY = psc.flipV ? 130 : 70, minusY = psc.flipV ? 70 : 130;
  s.vlabel(225, plusY, 225, minusY, 'v');
  // the reference arrow sits on the lead it enters through
  if (psc.flipI) s.arrow(160, 172, 160, 134); else s.arrow(160, 28, 160, 66);
  label(svg, 148, psc.flipI ? 158 : 52, 'i', 'end', ORANGE, 15);
  label(svg, 195, 20, 'top', 'start');
  label(svg, 195, 185, 'bottom', 'start');

  const v = psc.flipV ? -psc.volts : psc.volts;
  const i = psc.flipI ? -psc.amps : psc.amps;
  // the arrow enters the top terminal unless flipped; the + mark is on top unless flipped
  const entersPlus = psc.flipI === psc.flipV;
  const p = (entersPlus ? 1 : -1) * v * i;
  const verdict = p > 0 ? '<span class="ok">absorbs power</span>' : p < 0 ? '<span class="no">delivers power</span>' : 'no power transferred';
  readout('pscOut', [
    ['v', `${v.toFixed(1)} V`],
    ['i', `${(i * 1000).toFixed(1)} mA`],
    ['Arrow enters', entersPlus ? 'the + terminal' : 'the − terminal'],
    ['Formula', entersPlus ? 'p = +vi' : 'p = −vi'],
    ['p', `${(p * 1000 || 0).toFixed(1)} mW, ${verdict}`],
  ]);
}

function setupPsc() {
  slider($('pscSliders'), { label: 'Top above bottom', min: -12, max: 12, value: 6, step: 0.5, format: (v) => `${v.toFixed(1)} V` },
    (v) => { psc.volts = v; drawPsc(); });
  slider($('pscSliders'), { label: 'Flow, top to bottom', min: -20, max: 20, value: 10, step: 0.5, format: (v) => `${v.toFixed(1)} mA` },
    (v) => { psc.amps = v / 1000; drawPsc(); });
  for (const [id, key] of [['pscFlipI', 'flipI'], ['pscFlipV', 'flipV']]) {
    $(id).addEventListener('click', () => {
      psc[key] = !psc[key];
      $(id).classList.toggle('on', psc[key]);
      $(id).setAttribute('aria-pressed', String(psc[key]));
      drawPsc();
    });
  }
}

// ---------- source with internal resistance ----------

const SOURCE_VOLTS = 5;
const src = { r: 2, load: 10, mode: 'load' };

// Operating point { v, i } for the present load; i is Infinity for a shorted ideal source.
function operatingPoint() {
  if (src.mode === 'open') return { v: SOURCE_VOLTS, i: 0 };
  if (src.mode === 'short') return { v: 0, i: src.r > 0 ? SOURCE_VOLTS / src.r : Infinity };
  const i = SOURCE_VOLTS / (src.r + src.load);
  return { v: i * src.load, i };
}

// Plot the source line, the load line and the operating point.
function drawSource() {
  const point = operatingPoint();
  const shortAmps = SOURCE_VOLTS / Math.max(src.r, 0.5);
  const xMax = Math.ceil(1.15 * Math.max(shortAmps, isFinite(point.i) ? point.i : 0));
  const series = [
    { points: [[0, SOURCE_VOLTS], [xMax, SOURCE_VOLTS]], color: '#9a97a8', dash: '6 4', label: 'ideal' },
    { points: sample((i) => SOURCE_VOLTS - src.r * i, 0, src.r > 0 ? Math.min(xMax, SOURCE_VOLTS / src.r) : xMax, 50), color: BLUE, label: 'with r' },
  ];
  if (src.mode === 'load') series.push({ points: [[0, 0], [xMax, src.load * xMax]], color: ORANGE, label: 'load' });
  plot($('srcPlot'), {
    x: { min: 0, max: xMax, label: 'current i (A)', eng: false },
    y: { min: 0, max: 6, label: 'terminal voltage v (V)' },
    legend: 'br',
    series,
    marks: isFinite(point.i) ? [{ x: point.i, y: point.v, color: ROSE }] : [],
  });
  const rows = [
    ['Load', src.mode === 'open' ? 'open circuit' : src.mode === 'short' ? 'short circuit' : formatOhms(src.load, 3)],
    ['Terminal voltage', `${point.v.toFixed(3)} V`],
  ];
  if (isFinite(point.i)) {
    rows.push(['Current', formatEng(point.i, 'A', 3)]);
    rows.push(['Power to the load', formatEng(point.v * point.i, 'W', 3)]);
    rows.push(['Power lost in r', formatEng(src.r * point.i * point.i, 'W', 3)]);
  } else {
    rows.push(['Current', '<span class="no">no finite value: the ideal model contradicts itself</span>']);
  }
  readout('srcOut', rows);
}

// Select open, short or resistive load.
function setLoadMode(mode) {
  src.mode = mode;
  $('srcOpen').classList.toggle('on', mode === 'open');
  $('srcShort').classList.toggle('on', mode === 'short');
  $('srcLoad').classList.toggle('on', mode === 'load');
  drawSource();
}

function setupSource() {
  slider($('srcSliders'), { label: 'Internal r', min: 0, max: 10, value: 2, step: 0.5, format: (v) => `${v.toFixed(1)} Ω` },
    (v) => { src.r = v; drawSource(); });
  let ready = false;
  slider($('srcSliders'), { label: 'Load R', min: 0.5, max: 10000, value: 10, log: true, step: 'any', format: (v) => formatOhms(v, 3) },
    (v) => { src.load = v; if (ready) setLoadMode('load'); });
  ready = true;
  $('srcOpen').addEventListener('click', () => setLoadMode('open'));
  $('srcShort').addEventListener('click', () => setLoadMode('short'));
  $('srcLoad').addEventListener('click', () => setLoadMode('load'));
  setLoadMode('load');
}

// ---------- wire resistance ----------

const MATERIALS = [
  { name: 'Silver', rho: 1.59e-8, use: 'contacts, plating', color: '#c9ccd3' },
  { name: 'Copper', rho: 1.68e-8, use: 'wire, circuit board traces', color: '#d98a4e' },
  { name: 'Gold', rho: 2.44e-8, use: 'connector plating', color: '#e0bd45' },
  { name: 'Aluminum', rho: 2.65e-8, use: 'power lines', color: '#aeb6bf' },
  { name: 'Nichrome', rho: 1.10e-6, use: 'heating elements', color: '#7f7a86' },
];
const wire = { material: 1, length: 10, gauge: 22 };

// Diameter in meters of an American Wire Gauge number.
function gaugeDiameter(gauge) {
  return 0.127e-3 * Math.pow(92, (36 - gauge) / 39);
}

// The wire sketch and its numbers.
function drawWire() {
  const material = MATERIALS[wire.material];
  const d = gaugeDiameter(wire.gauge);
  const area = Math.PI * d * d / 4;
  const ohms = material.rho * wire.length / area;
  const svg = $('wireFig');
  svg.textContent = '';
  const s = schematic(svg);
  // drawn thickness follows the diameter, drawn length follows log(length); neither is to scale
  const thick = 6 + 24 * d / gaugeDiameter(10);
  const span = 100 + 200 * (Math.log10(wire.length) + 2) / 5;
  const x0 = 180 - span / 2, y = 70;
  svgEl('rect', { x: x0, y: y - thick, width: span, height: 2 * thick, fill: material.color, stroke: INK }, svg);
  svgEl('ellipse', { cx: x0 + span, cy: y, rx: thick / 2, ry: thick, fill: material.color, stroke: INK }, svg);
  s.arrow(180, 120, x0, 120, { color: INK });
  s.arrow(180, 120, x0 + span, 120, { color: INK });
  label(svg, 180, 138, `L = ${formatEng(wire.length, 'm', 3)}`);
  label(svg, 180, 22, `${material.name}, ${wire.gauge} AWG, d = ${(d * 1000).toFixed(3)} mm`);
  readout('wireOut', [
    ['Area A', `${(area * 1e6).toPrecision(3)} mm²`],
    ['Resistance R', formatEng(ohms, 'Ω', 3)],
    ['Conductance G', formatEng(1 / ohms, 'S', 3)],
    ['Drop at 1 A', formatEng(ohms, 'V', 3)],
  ]);
}

function setupWire() {
  MATERIALS.forEach((m, n) => {
    $('wireMat').add(new Option(m.name, n, n === wire.material, n === wire.material));
    const row = $('rhoTable').insertRow();
    row.innerHTML = `<td>${m.name}</td><td>${sci(m.rho)}</td><td>${m.use}</td>`;
  });
  $('wireMat').addEventListener('change', () => { wire.material = Number($('wireMat').value); drawWire(); });
  slider($('wireSliders'), { label: 'Length L', min: 0.01, max: 1000, value: 10, log: true, step: 'any', format: (v) => formatEng(v, 'm', 3) },
    (v) => { wire.length = v; drawWire(); });
  slider($('wireSliders'), { label: 'Gauge', min: 10, max: 36, value: 22, step: 1, format: (v) => `${v} AWG` },
    (v) => { wire.gauge = v; drawWire(); });
}

// ---------- power balance of a source and a resistor ----------

const balance = { volts: 12, ohms: 470 };

// The circuit, two bars and the numbers.
function drawBalance() {
  const i = balance.volts / balance.ohms;
  const pResistor = i * i * balance.ohms;
  // the current leaves the source's + terminal, so the passive sign convention gives -vi
  const pSource = -balance.volts * i;

  const svg = $('balFig');
  svg.textContent = '';
  const s = schematic(svg);
  s.vsource(90, 150, 90, 40, { value: `${balance.volts.toFixed(1)} V`, side: -1 });
  s.wire([[90, 40], [260, 40]]);
  s.resistor(260, 40, 260, 150, { value: formatOhms(balance.ohms, 3), side: -1 });
  s.wire([[260, 150], [90, 150]]);
  s.arrow(145, 26, 205, 26, { label: 'i' });
  s.vlabel(285, 60, 285, 130, 'v');

  const bars = $('balBars');
  bars.textContent = '';
  // bar length on a scale of the largest power the sliders can reach at this resistance
  const full = 24 * 24 / balance.ohms;
  const length = 190 * pResistor / full;
  [['delivered by source', -pSource, GREEN, 14], ['absorbed by resistor', pResistor, ORANGE, 54]].forEach(([name, watts, color, y]) => {
    label(bars, 150, y + 17, name, 'end', INK, 13);
    svgEl('rect', { x: 158, y, width: 190, height: 24, fill: '#f6f2ea' }, bars);
    svgEl('rect', { x: 158, y, width: Math.abs(watts) > 0 ? length : 0, height: 24, fill: color }, bars);
  });

  readout('balOut', [
    ['Current i', formatEng(i, 'A', 3)],
    ['Source power', `${formatEng(pSource, 'W', 3)} (p = −vi)`],
    ['Resistor power', `${formatEng(pResistor, 'W', 3)} (p = +vi)`],
    ['Sum', formatEng(pSource + pResistor, 'W', 3)],
    ['Energy in 1 hour', formatEng(pResistor * 3600, 'J', 3)],
  ]);
}

function setupBalance() {
  slider($('balSliders'), { label: 'Source V', min: 0, max: 24, value: 12, step: 0.5, format: (v) => `${v.toFixed(1)} V` },
    (v) => { balance.volts = v; drawBalance(); });
  slider($('balSliders'), { label: 'Resistor R', min: 10, max: 100000, value: 470, log: true, step: 'any', format: (v) => formatOhms(v, 3) },
    (v) => { balance.ohms = v; drawBalance(); });
}

// ---------- power rating ----------

const rating = { ohms: 470, volts: 8, watts: 0.25 };
const RATE_V_MAX = 30, RATE_MA_MAX = 100;

// Resistor line, rating hyperbola, safe region and the operating point.
function drawRating() {
  const i = rating.volts / rating.ohms;
  const p = rating.volts * i;
  const vLimit = Math.sqrt(rating.watts * rating.ohms);
  const svg = $('ratePlot');
  const { toX, toY } = plot(svg, {
    x: { min: 0, max: RATE_V_MAX, label: 'voltage v (V)', eng: false },
    y: { min: 0, max: RATE_MA_MAX, label: 'current i (mA)' },
    series: [
      { points: sample((v) => 1000 * v / rating.ohms, 0, RATE_V_MAX), color: BLUE, label: 'i = v / R' },
      { points: sample((v) => 1000 * rating.watts / v, 1000 * rating.watts / RATE_MA_MAX, RATE_V_MAX), color: ROSE, dash: '6 4', label: 'v i = rating' },
    ],
    marks: 1000 * i <= RATE_MA_MAX ? [{ x: rating.volts, y: 1000 * i, color: p > rating.watts ? ROSE : GREEN }] : [],
  });
  // shade the area under both the resistor line and the hyperbola
  const edge = sample((v) => Math.min(1000 * v / rating.ohms, v > 0 ? 1000 * rating.watts / v : 0, RATE_MA_MAX), 0, RATE_V_MAX, 300);
  const corners = [...edge, [RATE_V_MAX, 0], [0, 0]].map(([v, ma]) => `${toX(v).toFixed(1)},${toY(ma).toFixed(1)}`);
  svgEl('polygon', { points: corners.join(' '), fill: '#217a4e', opacity: 0.14 }, svg);

  const share = 100 * p / rating.watts;
  const verdict = share > 100 ? '<span class="no">over the rating</span>'
    : share > 50 ? 'within the rating, over the half-rating rule' : '<span class="ok">within half the rating</span>';
  readout('rateOut', [
    ['Current', formatEng(i, 'A', 3) + (1000 * i > RATE_MA_MAX ? ' (above the plot)' : '')],
    ['Power', `${formatEng(p, 'W', 3)}, ${share.toFixed(0)}% of rating`],
    ['Verdict', verdict],
    ['Largest voltage', `${vLimit.toFixed(1)} V`],
    ['Largest current', formatEng(Math.sqrt(rating.watts / rating.ohms), 'A', 3)],
  ]);
}

function setupRating() {
  $('rateW').addEventListener('change', () => { rating.watts = Number($('rateW').value); drawRating(); });
  slider($('rateSliders'), { label: 'Resistor R', min: 47, max: 10000, value: 470, log: true, step: 'any', format: (v) => formatOhms(v, 3) },
    (v) => { rating.ohms = v; drawRating(); });
  slider($('rateSliders'), { label: 'Applied v', min: 0, max: RATE_V_MAX, value: 8, step: 0.5, format: (v) => `${v.toFixed(1)} V` },
    (v) => { rating.volts = v; drawRating(); });
}

// ---------- standard values ----------

const E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
const SERIES = {
  E12: { values: E24.filter((_, n) => n % 2 === 0).map((v) => v / 10), tol: 0.10 },
  E24: { values: E24.map((v) => v / 10), tol: 0.05 },
  E96: { values: E96.map((v) => v / 100), tol: 0.01 },
};
const standard = { series: 'E12', target: 300 };

// All values of a series from 10 Ω up to 10 kΩ.
function valuesOfSeries(name) {
  const all = [];
  for (const decade of [10, 100, 1000]) {
    for (const v of SERIES[name].values) all.push(Number((v * decade).toPrecision(3)));
  }
  return all;
}

// Tolerance bars around the wanted value.
function drawSeries() {
  const { tol, values } = SERIES[standard.series];
  const all = valuesOfSeries(standard.series);
  const target = standard.target;
  const nearest = all.reduce((best, v) => (Math.abs(Math.log(v / target)) < Math.abs(Math.log(best / target)) ? v : best));
  // half-width of the window: about three steps of the series on each side
  const half = Math.pow(10, 3 / values.length);
  const low = target / half, high = target * half;
  const xOf = (v) => 10 + 340 * Math.log(v / low) / Math.log(high / low);

  const svg = $('eFig');
  svg.textContent = '';
  svgEl('line', { x1: 10, y1: 112, x2: 350, y2: 112, stroke: INK }, svg);
  all.forEach((v, n) => {
    if (v * (1 + tol) < low || v * (1 - tol) > high) return;
    const y = n % 2 ? 72 : 44;
    const x1 = Math.max(10, xOf(v * (1 - tol))), x2 = Math.min(350, xOf(v * (1 + tol)));
    svgEl('rect', { x: x1, y, width: x2 - x1, height: 14, rx: 3, fill: v === nearest ? '#62b58a' : '#cfe2f8', stroke: BLUE }, svg);
    if (v >= low && v <= high) {
      svgEl('line', { x1: xOf(v), y1: y, x2: xOf(v), y2: y + 14, stroke: INK }, svg);
      const x = Math.min(336, Math.max(24, xOf(v)));
      label(svg, x, y - 4, formatOhms(v, 3).replace(' Ω', '').replace(' kΩ', 'k'), 'middle', INK, 12);
    }
  });
  svgEl('line', { x1: xOf(target), y1: 18, x2: xOf(target), y2: 112, stroke: ORANGE, 'stroke-width': 2, 'stroke-dasharray': '5 4' }, svg);
  label(svg, xOf(target), 13, `want ${formatOhms(target, 3)}`, 'middle', ORANGE, 12);
  label(svg, 10, 126, formatOhms(low, 3), 'start');
  label(svg, 350, 126, formatOhms(high, 3), 'end');

  const lowPart = nearest * (1 - tol), highPart = nearest * (1 + tol);
  const worst = 100 * Math.max(Math.abs(lowPart - target), Math.abs(highPart - target)) / target;
  readout('eOut', [
    ['Nearest value', formatOhms(nearest, 3)],
    ['Marked value is off by', `${(100 * (nearest - target) / target).toFixed(2)}%`],
    ['The part may be', `${formatOhms(lowPart, 4)} to ${formatOhms(highPart, 4)}`],
    ['Worst case from wanted', `${worst.toFixed(2)}%`],
  ]);
}

function setupSeries() {
  $('eSeries').addEventListener('change', () => { standard.series = $('eSeries').value; drawSeries(); });
  slider($('eSliders'), { label: 'Wanted R', min: 100, max: 1000, value: 300, log: true, step: 'any', format: (v) => formatOhms(v, 3) },
    (v) => { standard.target = v; drawSeries(); });
}

// ---------- start ----------

drawChargeFigure();
drawNodeFigure();
drawPscFigure();
drawSourcesFigure();
drawOpenShortFigure();
drawExampleFigures();
for (const id of ['figNodes', 'figSources', 'exLoop', 'exCable']) subscripts($(id));
setupPrefixes();
setupPsc();
setupSource();
setupWire();
setupBalance();
setupRating();
setupSeries();
initChapter('circuit-variables');
