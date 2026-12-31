// B EE 200, Lab 6 page: filter explorer, Bode plotter, sweep bench, cascade and self-check.

import { $, svgEl, formatEng, parseEng, selfCheck, slider, percentError } from '../../lib/ui.js';
import { cx, add, mul, div, abs, angle, parallel, zR, zC, zL } from '../../lib/complex.js';
import { plot, sample } from '../../lib/plot.js';
import { drawScope, triggerTime, steps125 } from '../../lib/scope.js';
import { schematic } from '../../lib/schematic.js';

/* ───────── circuit model ───────── */

// Every first-order filter here is a series element followed by a shunt element to ground.
const TOPOLOGIES = {
  rclp: { name: 'RC low-pass', series: 'R', shunt: 'C', low: true },
  rchp: { name: 'RC high-pass', series: 'C', shunt: 'R', low: false },
  rllp: { name: 'RL low-pass', series: 'L', shunt: 'R', low: true },
  rlhp: { name: 'RL high-pass', series: 'R', shunt: 'L', low: false },
};

// Impedance of one element ('R', 'C' or 'L') at frequency f. An inductor carries its winding resistance.
function elementZ(kind, parts, f) {
  if (kind === 'R') return zR(parts.R);
  if (kind === 'C') return zC(parts.C, f);
  return add(zR(parts.Rw || 0), zL(parts.L, f));
}

// Vout / Vin of a filter at frequency f, with Vin taken at the filter's own input.
function transfer(topo, parts, f) {
  const t = TOPOLOGIES[topo];
  const zs = elementZ(t.series, parts, f), zp = elementZ(t.shunt, parts, f);
  return div(zp, add(zs, zp));
}

// Cutoff frequency: half power relative to the passband gain. NaN when the gain never falls that far.
function cutoff(topo, parts) {
  const Rw = parts.Rw || 0;
  if (topo === 'rclp' || topo === 'rchp') return 1 / (2 * Math.PI * parts.R * parts.C);
  if (topo === 'rllp') return (parts.R + Rw) / (2 * Math.PI * parts.L);
  // RL high-pass, H = (Rw + jwL) / (R + Rw + jwL): |H|^2 = 1/2 gives (wL)^2 = (R + Rw)^2 - 2 Rw^2
  const square = Math.pow(parts.R + Rw, 2) - 2 * Rw * Rw;
  return square > 0 ? Math.sqrt(square) / (2 * Math.PI * parts.L) : NaN;
}

// Gain in the passband (the limit at the end of the frequency axis that is passed).
function passGain(topo, parts) {
  const Rw = parts.Rw || 0;
  return topo === 'rllp' ? parts.R / (parts.R + Rw) : 1;
}

function toDb(gain) {
  return 20 * Math.log10(gain);
}

/* ───────── helpers ───────── */

// parseEng, also accepting the Greek letter mu as the micro prefix.
function readEng(input) {
  return parseEng(input.value.replace('\u03bc', 'µ'));
}

// Read a part value that must be positive (or zero when allowZero); NaN marks a bad entry.
function readPart(id, allowZero = false) {
  const v = readEng($(id));
  const good = isFinite(v) && (allowZero ? v >= 0 : v > 0);
  $(id).setAttribute('aria-invalid', good ? 'false' : 'true');
  return good ? v : NaN;
}

// Give an SVG a viewBox as wide as it is drawn, so that its text keeps its size on a phone.
function fitViewBox(svg, ratio, minHeight, minWidth = 290) {
  const width = Math.max(minWidth, Math.round(svg.clientWidth || 480));
  svg.setAttribute('viewBox', `0 0 ${width} ${Math.max(minHeight, Math.round(width * ratio))}`);
}

// Smallest 1-2-5 step that is at least `value`.
function stepAtLeast(value) {
  return steps125(value / 1.0001, value * 10)[0];
}

// A sinusoid of the given peak amplitude, frequency and phase in degrees.
function sine(amplitude, f, degrees) {
  return (t) => amplitude * Math.sin(2 * Math.PI * f * t + degrees * Math.PI / 180);
}

// Draw input and output on a scope, triggered on the input's rising zero crossing at mid-screen.
function showOnScope(svg, input, output, f, vdiv1, vdiv2) {
  // narrower than 380 the scope's footer text would overlap
  fitViewBox(svg, 0.7, 266, 380);
  const tdiv = stepAtLeast(2 / f / 10);
  const cross = triggerTime(input, 0, 1 / f) || 1 / f;
  drawScope(svg, {
    tdiv,
    t0: cross - 5 * tdiv,
    channels: [{ fn: input, vdiv: vdiv1, label: 'CH1' }, { fn: output, vdiv: vdiv2, label: 'CH2' }],
  });
}

// Time shift of the output against the input, from the phase in degrees.
function timeShift(degrees, f) {
  return -degrees / 360 / f;
}

// Schematic of the series and shunt elements, starting at the filter input node (x0, 40).
function drawDivider(s, topo, x0, labels) {
  const t = TOPOLOGIES[topo];
  const draw = { R: s.resistor, C: s.capacitor, L: s.inductor };
  const x1 = x0 + 140, x2 = x1 + 70;
  draw[t.series](x0, 40, x1, 40, { label: t.series, value: labels[t.series] });
  draw[t.shunt](x1, 40, x1, 150, { label: t.shunt, value: labels[t.shunt] });
  s.wire([[x1, 40], [x2, 40]]);
  s.wire([[x1, 150], [x2, 150]]);
  s.dot(x1, 40);
  s.dot(x1, 150);
  s.terminal(x2, 40);
  s.terminal(x2, 150);
  s.text(x2, 96, 'Vout', 'middle');
}

/* ───────── 1 · ideal filter shapes ───────── */

// One small gain-against-frequency sketch per ideal filter type.
function drawShapes() {
  const shapes = [
    { name: 'Low-pass', pass: [[0, 0.5]] },
    { name: 'High-pass', pass: [[0.5, 1]] },
    { name: 'Band-pass', pass: [[0.33, 0.67]] },
    { name: 'Band-stop', pass: [[0, 0.33], [0.67, 1]] },
  ];
  for (const shape of shapes) {
    const fig = document.createElement('figure');
    const svg = svgEl('svg', { viewBox: '0 0 200 120', role: 'img', 'aria-label': `Ideal ${shape.name} gain against frequency` }, fig);
    const x = (u) => 30 + u * 155, top = 30, base = 92;
    const text = { 'font-size': 12, fill: '#6a6975' };
    for (const [a, b] of shape.pass) {
      svgEl('rect', { x: x(a), y: top, width: x(b) - x(a), height: base - top, fill: '#cbebd9' }, svg);
      svgEl('text', { ...text, x: (x(a) + x(b)) / 2, y: 65, 'text-anchor': 'middle', fill: '#217a4e' }, svg, 'pass');
    }
    const inPass = (u) => shape.pass.some(([a, b]) => u > a && u < b);
    const edges = [...new Set([0, 1, ...shape.pass.flat()])].sort((p, q) => p - q);
    const points = [];
    for (let i = 0; i + 1 < edges.length; i++) {
      const y = inPass((edges[i] + edges[i + 1]) / 2) ? top : base;
      points.push(`${x(edges[i])},${y}`, `${x(edges[i + 1])},${y}`);
    }
    svgEl('path', { d: `M30,14 L30,${base} L192,${base}`, fill: 'none', stroke: '#26252e' }, svg);
    svgEl('polyline', { points: points.join(' '), fill: 'none', stroke: '#2a62a8', 'stroke-width': 2.5 }, svg);
    svgEl('text', { ...text, x: 24, y: top + 4, 'text-anchor': 'end' }, svg, '1');
    svgEl('text', { ...text, x: 24, y: base + 4, 'text-anchor': 'end' }, svg, '0');
    svgEl('text', { ...text, x: 36, y: 18 }, svg, '|H|');
    svgEl('text', { ...text, x: 192, y: 111, 'text-anchor': 'end' }, svg, 'frequency');
    const caption = document.createElement('figcaption');
    caption.textContent = shape.name;
    fig.appendChild(caption);
    $('shapes').appendChild(fig);
  }
}

/* ───────── 2 · filter explorer ───────── */

let freqSlider = null;

// The explorer's current filter, or null while an entry is not a positive number.
function explorerState() {
  const topo = $('topo').value;
  const uses = TOPOLOGIES[topo].series + TOPOLOGIES[topo].shunt;
  $('lblL').hidden = !uses.includes('L');
  $('lblC').hidden = !uses.includes('C');
  $('lblRw').hidden = !uses.includes('L');
  const parts = { R: readPart('valR') };
  if (uses.includes('L')) parts.L = readPart('valL');
  if (uses.includes('C')) parts.C = readPart('valC');
  return Object.values(parts).some(Number.isNaN) ? null : { topo, parts };
}

// Schematic, readouts and scope of the explorer.
function drawExplorer() {
  const state = explorerState();
  $('exErr').textContent = state ? '' : 'Enter a positive number for each part, for example 1k, 4.7m or 100n.';
  if (!state || !freqSlider) return;
  const { topo, parts } = state;
  const f = freqSlider.value;
  const H = transfer(topo, parts, f);
  const gain = abs(H), phase = angle(H), fc = cutoff(topo, parts);

  const svg = $('exSch');
  svg.textContent = '';
  const s = schematic(svg);
  s.acsource(40, 150, 40, 40, { label: 'Vin', side: 1 });
  s.wire([[40, 40], [90, 40]]);
  s.wire([[40, 150], [230, 150]]);
  drawDivider(s, topo, 90, { R: formatEng(parts.R, 'Ω'), L: formatEng(parts.L, 'H'), C: formatEng(parts.C, 'F') });
  s.ground(40, 150);

  $('exRead').innerHTML =
    `<dt>cutoff f<sub>c</sub></dt><dd>${formatEng(fc, 'Hz', 4)}</dd>` +
    `<dt>f / f<sub>c</sub></dt><dd>${(f / fc).toPrecision(3)}</dd>` +
    `<dt>gain |H|</dt><dd>${gain.toPrecision(4)}</dd>` +
    `<dt>in decibels</dt><dd>${toDb(gain).toFixed(2)} dB</dd>` +
    `<dt>phase φ</dt><dd>${phase.toFixed(1)}°</dd>` +
    `<dt>time shift Δt</dt><dd>${formatEng(timeShift(phase, f), 's')}</dd>`;

  showOnScope($('exScope'), sine(1, f, 0), sine(gain, f, phase), f, 0.5, 0.5);
}

/* ───────── 3 · Bode plotter and data table ───────── */

const COLUMNS = ['f', 'vin', 'vout', 'dt'];
const COLUMN_NAMES = ['frequency in hertz', 'Vin in volts', 'Vout in volts', 'time shift in microseconds'];

// Append an empty measurement row.
function addRow() {
  const tr = document.createElement('tr');
  const n = $('rows').children.length + 1;
  tr.innerHTML = COLUMNS.map((c, i) =>
    `<td><input type="text" inputmode="decimal" data-col="${c}" aria-label="row ${n} ${COLUMN_NAMES[i]}"></td>`).join('') +
    '<td class="out"></td><td class="out"></td><td class="out"></td>';
  $('rows').appendChild(tr);
}

// One row of the table as numbers, with the derived gain, decibels and phase. NaN where not available.
function readRow(tr) {
  const [f, vin, vout, dt] = COLUMNS.map((c) => readEng(tr.querySelector(`[data-col="${c}"]`)));
  const valid = f > 0 && vin > 0 && vout > 0;
  const gain = valid ? vout / vin : NaN;
  let phase = f > 0 ? -360 * f * dt * 1e-6 : NaN;
  if (isFinite(phase)) phase -= 360 * Math.round(phase / 360);
  return { f, vin, vout, dt, gain, db: toDb(gain), phase };
}

// Fill the derived cells and return the rows that can be plotted.
function updateTable() {
  const data = [];
  for (const tr of $('rows').children) {
    const row = readRow(tr);
    const [g, d, p] = tr.querySelectorAll('.out');
    g.textContent = isFinite(row.gain) ? row.gain.toPrecision(4) : '';
    d.textContent = isFinite(row.db) ? row.db.toFixed(2) : '';
    p.textContent = isFinite(row.phase) ? row.phase.toFixed(1) : '';
    if (row.f > 0) data.push(row);
  }
  return data;
}

// Bode magnitude and phase of the explorer's filter, with asymptotes and the measured points.
function drawBode() {
  const data = updateTable();
  const state = explorerState();
  if (!state) return;
  const { topo } = state;
  const Rw = $('lblRw').hidden ? 0 : readPart('valRw', true);
  if (Number.isNaN(Rw)) {
    $('exErr').textContent = 'The winding resistance must be zero or a positive number.';
    return;
  }
  const parts = { ...state.parts, Rw };
  const low = TOPOLOGIES[topo].low;
  const fc = cutoff(topo, parts);
  if (!(fc > 0)) return;
  $('bodeFilter').textContent = `${TOPOLOGIES[topo].name}, fc = ${formatEng(fc, 'Hz', 4)}`;

  const freqs = data.map((r) => r.f);
  const xMin = Math.min(fc / 100, ...freqs.map((f) => f / 1.5));
  const xMax = Math.max(fc * 100, ...freqs.map((f) => f * 1.5));
  const dbs = data.map((r) => r.db).filter(isFinite);
  const yMin = Math.min(-45, ...dbs.map((v) => 10 * Math.floor((v - 3) / 10)));
  const yMax = Math.max(5, ...dbs.map((v) => 5 * Math.ceil((v + 3) / 5)));
  const pass = toDb(passGain(topo, parts));
  const slopeEnd = low ? xMax : xMin;
  const asymptote = [
    [low ? xMin : xMax, pass],
    [fc, pass],
    [slopeEnd, pass - 20 * Math.abs(Math.log10(slopeEnd / fc))],
  ];
  const dash = { color: '#b8521c', dash: '6 4', width: 1.6 };

  fitViewBox($('magPlot'), 0.65, 260);
  plot($('magPlot'), {
    x: { min: xMin, max: xMax, log: true, label: 'frequency (Hz)' },
    y: { min: yMin, max: yMax, label: 'magnitude (dB)' },
    legend: low ? 'bl' : 'br',
    series: [
      { points: sample((f) => toDb(abs(transfer(topo, parts, f))), xMin, xMax, 400, true), label: 'theory' },
      { points: asymptote, ...dash, label: 'asymptotes' },
    ],
    marks: data.filter((r) => isFinite(r.db)).map((r) => ({ x: r.f, y: r.db })),
    vlines: [{ x: fc, label: 'fc', color: '#6446b9' }],
  });

  // Straight-line phase approximation: the whole 90 degrees spread over one decade each side of fc.
  const startDeg = low ? 0 : 90;
  const phaseLine = [[xMin, startDeg], [fc / 10, startDeg], [fc * 10, startDeg - 90], [xMax, startDeg - 90]];
  const wide = data.some((r) => Math.abs(r.phase) > 100);
  fitViewBox($('phPlot'), 0.65, 260);
  plot($('phPlot'), {
    x: { min: xMin, max: xMax, log: true, label: 'frequency (Hz)' },
    y: { min: wide ? -180 : -100, max: wide ? 180 : 100, label: 'phase (degrees)' },
    legend: 'bl',
    series: [
      { points: sample((f) => angle(transfer(topo, parts, f)), xMin, xMax, 400, true), label: 'theory' },
      { points: phaseLine, ...dash, label: 'straight lines' },
    ],
    marks: data.filter((r) => isFinite(r.phase)).map((r) => ({ x: r.f, y: r.phase })),
    vlines: [{ x: fc, label: 'fc', color: '#6446b9' }],
  });
}

// The table as tab-separated text, with a header line. Rows without a frequency are left out.
function tableAsTsv() {
  const lines = [['f (Hz)', 'Vin (V)', 'Vout (V)', 'dt (us)', 'Vout/Vin', 'gain (dB)', 'phase (deg)'].join('\t')];
  const show = (v, fixed) => (isFinite(v) ? (fixed === undefined ? String(v) : v.toFixed(fixed)) : '');
  for (const r of updateTable()) {
    lines.push([show(r.f), show(r.vin), show(r.vout), show(r.dt), show(r.gain, 4), show(r.db, 2), show(r.phase, 1)].join('\t'));
  }
  return lines.join('\n');
}

// Put the table on the clipboard; if the browser refuses, leave it selected for copying by hand.
async function copyTsv() {
  const box = $('tsv');
  box.value = tableAsTsv();
  box.hidden = false;
  const count = box.value.split('\n').length - 1;
  try {
    await navigator.clipboard.writeText(box.value);
    $('copyMsg').textContent = `Copied ${count} data rows. Paste into a spreadsheet.`;
  } catch (e) {
    box.select();
    $('copyMsg').textContent = 'The browser blocked the clipboard. The text below is selected: copy it by hand.';
  }
}

/* ───────── 4 · sweep bench ───────── */

const SOURCE_R = 50, SOURCE_PEAK = 0.5;
const NOMINAL = { rllp: { R: 100, L: 4.7e-3 }, rchp: { R: 1000, C: 100e-9 } };
let benchParts = null;
let benchSlider = null;

// A value within `percent` of nominal, uniformly distributed.
function tolerance(nominal, percent) {
  return nominal * (1 + (Math.random() * 2 - 1) * percent / 100);
}

// Pick new parts: a 1% resistor, a 10% reactive part, and the winding resistance of the inductor.
function newParts() {
  const topo = $('bTopo').value;
  const nom = NOMINAL[topo];
  benchParts = { R: tolerance(nom.R, 1) };
  if (topo === 'rllp') {
    benchParts.L = tolerance(nom.L, 10);
    benchParts.Rw = 8 + 8 * Math.random();
  } else {
    benchParts.C = tolerance(nom.C, 10);
  }
  $('bResult').textContent = '';
  $('bGuess').value = '';
  drawBench();
}

// Phasor peak voltages at the filter input and output, with the generator's resistance in the loop.
function benchVoltages(topo, parts, f) {
  const t = TOPOLOGIES[topo];
  const zFilter = add(elementZ(t.series, parts, f), elementZ(t.shunt, parts, f));
  const vin = mul(cx(SOURCE_PEAK), div(zFilter, add(zR(SOURCE_R), zFilter)));
  const vout = mul(vin, transfer(topo, parts, f));
  return { vin, vout };
}

// Generator, its output resistance, and the filter with the inductor's winding resistance.
function drawBenchSchematic(topo) {
  const svg = $('bSch');
  svg.textContent = '';
  const s = schematic(svg);
  svgEl('rect', { x: 6, y: 8, width: 150, height: 180, rx: 8, fill: 'none', stroke: '#9a96a8', 'stroke-dasharray': '5 4' }, svg);
  s.text(14, 182, 'generator', 'start', '#6a6975');
  s.acsource(36, 150, 36, 40, {});
  s.resistor(36, 40, 150, 40, { label: '50 Ω' });
  s.wire([[150, 40], [170, 40]]);
  s.wire([[36, 150], [310, 150]]);
  s.ground(150, 150);
  drawDivider(s, topo, 170, { R: topo === 'rllp' ? '100 Ω' : '1 kΩ', L: '4.7 mH + Rw', C: '0.1 µF' });
  s.terminal(170, 40);
  s.text(170, 66, 'CH1', 'middle');
  s.text(380, 66, 'CH2', 'middle');
}

// Scope and measurements of the bench at the present frequency.
function drawBench() {
  if (!benchParts || !benchSlider) return;
  const topo = $('bTopo').value;
  const f = benchSlider.value;
  const { vin, vout } = benchVoltages(topo, benchParts, f);
  const inPeak = abs(vin), outPeak = abs(vout);
  let shift = angle(vout) - angle(vin);
  shift -= 360 * Math.round(shift / 360);

  drawBenchSchematic(topo);
  $('bParts').textContent = topo === 'rllp'
    ? `Nominal parts 100 Ω (1%) and 4.7 mH (10%). The ohmmeter reads the inductor's winding resistance Rw as ${benchParts.Rw.toPrecision(3)} Ω.`
    : 'Nominal parts 1 kΩ (1%) and 0.1 µF (10%).';
  $('bRead').innerHTML =
    `<dt>frequency</dt><dd>${formatEng(f, 'Hz', 4)}</dd>` +
    `<dt>CH1 peak to peak</dt><dd>${formatEng(2 * inPeak, 'V', 4)}</dd>` +
    `<dt>CH2 peak to peak</dt><dd>${formatEng(2 * outPeak, 'V', 4)}</dd>` +
    `<dt>Δt, CH2 from CH1</dt><dd>${formatEng(timeShift(shift, f), 's', 3)}</dd>`;

  const input = sine(inPeak, f, 0), output = sine(outPeak, f, shift);
  showOnScope($('bScope'), input, output, f, stepAtLeast(2 * inPeak / 6), stepAtLeast(2 * outPeak / 6));
}

// Set the bench frequency from a number, keeping it within the generator's range here.
function setBenchFreq(f) {
  const ok = f >= 10 && f <= 1e6;
  $('bErr').textContent = ok ? '' : 'Enter a frequency from 10 Hz to 1 MHz.';
  if (ok) benchSlider.set(f);
}

// Compare the reported cutoff with the cutoff of the parts on the bench.
function checkCutoff() {
  const guess = readEng($('bGuess'));
  if (!(guess > 0)) {
    $('bResult').innerHTML = '<span class="no">Enter your cutoff frequency as a positive number, such as 3400 or 3.4k.</span>';
    return;
  }
  const topo = $('bTopo').value;
  const truth = cutoff(topo, benchParts);
  const err = percentError(guess, truth);
  if (Math.abs(err) <= 5) {
    const used = topo === 'rllp'
      ? `L = ${formatEng(benchParts.L, 'H')}, R = ${formatEng(benchParts.R, 'Ω')}, Rw = ${formatEng(benchParts.Rw, 'Ω')}`
      : `C = ${formatEng(benchParts.C, 'F')}, R = ${formatEng(benchParts.R, 'Ω')}`;
    $('bResult').innerHTML = `<span class="ok">✓ Within 5%.</span> This bench has f<sub>c</sub> = ${formatEng(truth, 'Hz', 4)} (your error ${err.toFixed(1)}%), with ${used}.`;
  } else {
    $('bResult').innerHTML = `<span class="no">✗ Not within 5%: your value is too ${err > 0 ? 'high' : 'low'}.</span> ` +
      'Find the passband gain first (far from the cutoff, on the side that passes), then the frequency where V<sub>out</sub>/V<sub>in</sub> is 0.707 times it.';
  }
}

/* ───────── 5 · cascade ───────── */

let kSlider = null;

// One RC low-pass stage, two buffered stages, and two stages connected directly, at frequency f.
function cascadeGains(R, C, k, f) {
  const stage1 = transfer('rclp', { R, C }, f);
  const stage2 = transfer('rclp', { R: k * R, C: C / k }, f);
  // unbuffered: stage 2's series R and C load the first capacitor
  const node = parallel(zC(C, f), add(zR(k * R), zC(C / k, f)));
  const loaded = mul(div(node, add(zR(R), node)), stage2);
  return { one: abs(stage1), buffered: abs(mul(stage1, stage2)), unbuffered: abs(loaded) };
}

// Frequency at which a falling gain curve crosses 1/sqrt(2), by bisection on a log axis.
function halfPowerFrequency(gainAt, low, high) {
  for (let i = 0; i < 60; i++) {
    const mid = Math.sqrt(low * high);
    if (gainAt(mid) > Math.SQRT1_2) low = mid;
    else high = mid;
  }
  return Math.sqrt(low * high);
}

// Plot and table of the three cascade cases.
function drawCascade() {
  const R = readPart('cR'), C = readPart('cC');
  const bad = Number.isNaN(R) || Number.isNaN(C);
  $('cErr').textContent = bad ? 'Enter a positive number for R and C.' : '';
  if (bad || !kSlider) return;
  const k = kSlider.value;
  const fc = cutoff('rclp', { R, C });
  const cases = [
    { key: 'one', label: 'one stage', color: '#2a62a8' },
    { key: 'buffered', label: 'two, buffered', color: '#217a4e', dash: '7 4' },
    { key: 'unbuffered', label: 'two, unbuffered', color: '#b33366' },
  ];
  const dbAt = (key, f) => toDb(cascadeGains(R, C, k, f)[key]);

  fitViewBox($('cPlot'), 0.375, 300);
  plot($('cPlot'), {
    x: { min: fc / 100, max: fc * 100, log: true, label: 'frequency (Hz)' },
    y: { min: -80, max: 5, label: 'magnitude (dB)' },
    legend: 'bl',
    series: cases.map((c) => ({ ...c, points: sample((f) => dbAt(c.key, f), fc / 100, fc * 100, 300, true) })),
    hlines: [{ y: toDb(Math.SQRT1_2), label: '−3 dB', color: '#6a6975' }],
  });

  $('cTable').innerHTML = '<tr><th>Case</th><th>−3 dB frequency</th><th>Gain at stage f<sub>c</sub></th><th>Slope, 10 f<sub>c</sub> to 100 f<sub>c</sub></th></tr>' +
    cases.map((c) => {
      const f3 = halfPowerFrequency((f) => cascadeGains(R, C, k, f)[c.key], fc / 1000, fc * 10);
      const slope = dbAt(c.key, 100 * fc) - dbAt(c.key, 10 * fc);
      return `<tr><td>${c.label}</td><td class="num">${formatEng(f3, 'Hz', 4)}</td><td class="num">${dbAt(c.key, fc).toFixed(2)} dB</td><td class="num">${slope.toFixed(1)} dB/decade</td></tr>`;
    }).join('');
}

/* ───────── 6 · self-check ───────── */

const QUESTIONS = [
  { q: 'In a series inductor, shunt resistor divider with the output across the resistor, which frequencies reach the output best?',
    opts: ['Low frequencies', 'High frequencies', 'All frequencies equally'], a: 0,
    why: 'At low frequency the inductor is nearly a short circuit, so nearly all of the input appears across the resistor. At high frequency it is nearly open.' },
  { q: 'A filter has a passband gain of 0.90. What gain marks its cutoff frequency?',
    opts: ['0.707', '0.636', '0.450'], a: 1,
    why: 'The cutoff is 1/√2 of the passband gain: 0.90 × 0.707 = 0.636.' },
  { q: 'You read V<sub>in</sub> = 2.00 V and V<sub>out</sub> = 0.200 V, both peak to peak. What is the gain in decibels?',
    opts: ['−10 dB', '−20 dB', '−40 dB'], a: 1,
    why: '20 log<sub>10</sub>(0.200 / 2.00) = 20 log<sub>10</sub>(0.1) = −20 dB.' },
  { q: 'Deep in its stopband a first-order low-pass filter has a gain of −32 dB at 50 kHz. About what is the gain at 500 kHz?',
    opts: ['−35 dB', '−42 dB', '−52 dB'], a: 2,
    why: '500 kHz is one decade above 50 kHz, and the slope is −20 dB per decade.' },
  { q: 'In an RC low-pass filter the capacitance is made ten times larger. The cutoff frequency',
    opts: ['is ten times higher', 'is ten times lower', 'does not change'], a: 1,
    why: 'f<sub>c</sub> = 1/(2πRC) is inversely proportional to C.' },
  { q: 'At 2.00 kHz the output crosses zero 50 µs after the input does. What is the phase of the output relative to the input?',
    opts: ['+36°', '−36°', '−18°'], a: 1,
    why: 'φ = −360° × 2000 Hz × 50 × 10<sup>−6</sup> s = −36°. The output is later, so it lags.' },
  { q: 'The CH1 amplitude at the filter input drops as you change frequency, with the generator setting untouched. Why?',
    opts: ['The oscilloscope is out of calibration', 'The filter\u2019s input impedance changed, so the drop across the 50 Ω output resistance changed', 'The generator loses power at high frequency'], a: 1,
    why: 'The generator\u2019s output resistance and the filter form a divider. That is why V<sub>in</sub> is read at every frequency.' },
  { q: 'Why does connecting a second filter directly to the output of a first one change the response of the first?',
    opts: ['The second stage draws current from the first, changing its divider', 'Sinusoids of different frequencies interfere', 'The source changes frequency'], a: 0,
    why: 'The second stage is an impedance in parallel with the first stage\u2019s output. A buffer prevents this.' },
];

/* ───────── wiring ───────── */

// Redraw the explorer and the Bode plots, which share one filter.
function drawFilter() {
  drawExplorer();
  drawBode();
}

// Redraw everything that is sized to the window.
function drawAll() {
  drawFilter();
  drawBench();
  drawCascade();
}

function start() {
  drawShapes();
  const hz = (v) => formatEng(v, 'Hz');
  freqSlider = slider($('freq'), { label: 'frequency f', min: 10, max: 1e6, value: 1000, step: 'any', log: true, format: hz }, drawExplorer);
  for (const id of ['topo', 'valR', 'valL', 'valC', 'valRw']) $(id).addEventListener('input', drawFilter);
  $('toFc').addEventListener('click', () => {
    const state = explorerState();
    if (state) freqSlider.set(cutoff(state.topo, state.parts));
  });

  for (let i = 0; i < 8; i++) addRow();
  $('rows').addEventListener('input', drawBode);
  $('addRow').addEventListener('click', addRow);
  $('clearRows').addEventListener('click', () => {
    if (!window.confirm('Clear all measurements?')) return;
    for (const input of $('rows').querySelectorAll('input')) input.value = '';
    $('tsv').hidden = true;
    $('copyMsg').textContent = '';
    drawBode();
  });
  $('copyTsv').addEventListener('click', copyTsv);

  benchSlider = slider($('bSlider'), { label: 'sweep', min: 10, max: 1e6, value: 100, step: 'any', log: true, format: hz }, () => {
    if (!benchSlider) return;
    $('bFreq').value = String(Number(benchSlider.value.toPrecision(4)));
    $('bErr').textContent = '';
    drawBench();
  });
  $('bFreq').addEventListener('change', () => setBenchFreq(readEng($('bFreq'))));
  for (const button of document.querySelectorAll('[data-mult]')) {
    button.addEventListener('click', () => {
      benchSlider.set(Math.min(1e6, Math.max(10, benchSlider.value * Number(button.dataset.mult))));
    });
  }
  $('bTopo').addEventListener('change', newParts);
  $('newParts').addEventListener('click', newParts);
  $('bCheck').addEventListener('click', checkCutoff);
  newParts();

  kSlider = slider($('kSlider'), { label: 'impedance ratio k', min: 0.1, max: 100, value: 1, step: 'any', log: true, format: (v) => v.toPrecision(3) }, drawCascade);
  for (const id of ['cR', 'cC']) $(id).addEventListener('input', drawCascade);

  selfCheck($('quiz'), QUESTIONS);
  drawAll();

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(drawAll, 150);
  });
}

start();
