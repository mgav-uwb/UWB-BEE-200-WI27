// B EE 200 course text, chapter "Bridge Circuits and Delta-Wye Transformations": figures.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { formatOhms } from '../lib/eseries.js';
import { schematic } from '../lib/schematic.js';
import { plot, sample } from '../lib/plot.js';
import { initChapter } from '../lib/book.js';

const INK = '#26252e', BLUE = '#2a62a8', ORANGE = '#b8521c', GREEN = '#217a4e', ROSE = '#b33366';

// The bridge of the first example, reused by several figures (ohms).
const EX = { Vs: 5, R1: 1200, R2: 2700, R3: 1800, R4: 3300 };

/* ───────── circuit formulas ───────── */

// Resistance of two resistors in parallel.
function par(a, b) {
  return a * b / (a + b);
}

// Open-circuit node voltages and bridge voltage of a bridge.
function bridge({ Vs, R1, R2, R3, R4 }) {
  const VA = Vs * R3 / (R1 + R3);
  const VB = Vs * R4 / (R2 + R4);
  return { VA, VB, Vo: VA - VB };
}

// Delta (Ra, Rb, Rc) to wye (R1, R2, R3).
function deltaToWye(Ra, Rb, Rc) {
  const S = Ra + Rb + Rc;
  return [Rb * Rc / S, Rc * Ra / S, Ra * Rb / S];
}

/* ───────── drawing helpers ───────── */

// Text in a schematic, with an optional color and weight.
function label(svg, x, y, str, anchor = 'middle', color = INK, weight = 400) {
  return svgEl('text', { x, y, 'text-anchor': anchor, fill: color, 'font-size': 14, 'font-weight': weight }, svg, str);
}

// A bridge in a 420 by 280 box: source on the left, node A at x = 180, node B at x = 300.
// `names` gives the text lines beside R1 to R4 and the source; `detector` is a resistor or a voltmeter.
function drawBridge(svg, names, detector) {
  svg.textContent = '';
  const s = schematic(svg);
  s.vsource(76, 250, 76, 30);
  s.wire([[76, 30], [300, 30]]);
  s.wire([[76, 250], [300, 250]]);
  s.resistor(180, 30, 180, 140);
  s.resistor(300, 30, 300, 140);
  s.resistor(180, 140, 180, 250);
  s.resistor(300, 140, 300, 250);
  if (detector === 'resistor') s.resistor(180, 140, 300, 140);
  else if (detector === 'meter') s.meter(180, 140, 300, 140, 'V');
  else { s.wire([[180, 140], [206, 140]]); s.wire([[274, 140], [300, 140]]); s.terminal(210, 140); s.terminal(270, 140); }
  for (const [x, y] of [[180, 30], [180, 140], [300, 140], [180, 250]]) s.dot(x, y);
  s.ground(180, 250);
  const lines = (x, y, list, anchor) => list.forEach((t, i) => label(svg, x, y + i * 17, t, anchor));
  lines(164, 78, names.R1, 'end');
  lines(316, 78, names.R2, 'start');
  lines(164, 190, names.R3, 'end');
  lines(316, 190, names.R4, 'start');
  label(svg, 50, 145, names.Vs, 'end');
  label(svg, 171, 134, 'A', 'end', INK, 700);
  label(svg, 309, 134, 'B', 'start', INK, 700);
  if (names.mid) label(svg, 240, names.midY || (detector ? 172 : 145), names.mid, 'middle', BLUE, 700);
  return s;
}

// The drawings that do not change.
function drawStaticFigures() {
  drawBridge($('figBasic'), { Vs: 'Vs', R1: ['R1'], R2: ['R2'], R3: ['R3'], R4: ['R4'], mid: '+ Vo −' });
  drawBridge($('figNull'), { Vs: '5.00 V', R1: ['R1', '1.00 kΩ'], R2: ['R2', '10.0 kΩ'], R3: ['R3', 'decade box'], R4: ['Rx', 'unknown'] }, 'meter');
  drawBridge($('figUnbal'), { Vs: '6.00 V', R1: ['1.00 kΩ'], R2: ['1.00 kΩ'], R3: ['1.02 kΩ'], R4: ['1.00 kΩ'], mid: '+ Vo −' });
  drawBridge($('figRtd'), { Vs: '2.50 V', R1: ['1.00 kΩ'], R2: ['1.00 kΩ'], R3: ['Pt1000', 'at 60 °C'], R4: ['1.00 kΩ'], mid: '+ Vo −' });
  drawBridge($('figGauge'), { Vs: '5.00 V', R1: ['R1 (−)'], R2: ['R2 (+)'], R3: ['R3 (+)'], R4: ['R4 (−)'], mid: '+ Vo −' });
  drawBridge($('figLoadEx'), { Vs: '5.00 V', R1: ['1.20 kΩ'], R2: ['2.70 kΩ'], R3: ['1.80 kΩ'], R4: ['3.30 kΩ'], mid: '4.70 kΩ' }, 'resistor');
  drawThevenin($('figThev'));
  drawReduction($('figReduce'));
}

// Left: the bridge with its source shorted. Right: the Thevenin equivalent with the detector.
function drawThevenin(svg) {
  svg.textContent = '';
  const s = schematic(svg);
  s.wire([[40, 30], [200, 30]]);
  s.wire([[40, 210], [200, 210]]);
  s.wire([[40, 30], [40, 210]]);
  s.resistor(110, 30, 110, 120, { label: 'R1', side: -1 });
  s.resistor(200, 30, 200, 120, { label: 'R2' });
  s.resistor(110, 120, 110, 210, { label: 'R3', side: -1 });
  s.resistor(200, 120, 200, 210, { label: 'R4' });
  s.wire([[110, 120], [132, 120]]);
  s.wire([[178, 120], [200, 120]]);
  s.terminal(136, 120);
  s.terminal(174, 120);
  for (const [x, y] of [[110, 30], [110, 120], [200, 120], [110, 210]]) s.dot(x, y);
  label(svg, 136, 142, 'A', 'middle', INK, 700);
  label(svg, 174, 142, 'B', 'middle', INK, 700);
  s.vsource(330, 210, 330, 60, { label: 'VTh', side: -1 });
  s.resistor(330, 60, 440, 60, { label: 'RTh' });
  s.resistor(440, 60, 440, 210, { label: 'Rm' });
  s.wire([[440, 210], [330, 210]]);
  s.dot(440, 60);
  s.dot(440, 210);
  label(svg, 448, 55, 'A', 'start', INK, 700);
  label(svg, 448, 225, 'B', 'start', INK, 700);
  s.arrow(362, 190, 420, 190, { label: 'Im' });
}

// The delta-wye reduction example: the bridge, then the same circuit with the wye (values in kΩ).
function drawReduction(svg) {
  svg.textContent = '';
  const s = schematic(svg);
  // original bridge
  s.vsource(45, 250, 45, 30);
  s.wire([[45, 30], [210, 30]]);
  s.wire([[45, 250], [210, 250]]);
  s.resistor(120, 30, 120, 140, { label: '2.20', side: -1 });
  s.resistor(210, 30, 210, 140, { label: '3.30' });
  s.resistor(120, 140, 120, 250, { label: '1.20', side: -1 });
  s.resistor(210, 140, 210, 250, { label: '5.60' });
  s.resistor(120, 140, 210, 140, { label: '4.70' });
  for (const [x, y] of [[120, 30], [120, 140], [210, 140], [120, 250]]) s.dot(x, y);
  label(svg, 45, 268, '10.0 V');
  label(svg, 110, 155, 'A', 'end', INK, 700);
  label(svg, 220, 155, 'B', 'start', INK, 700);
  // with the wye
  s.vsource(315, 250, 315, 30);
  s.wire([[315, 30], [440, 30]]);
  s.wire([[315, 250], [500, 250]]);
  s.resistor(440, 30, 440, 100, { label: '0.712' });
  s.wire([[380, 100], [500, 100]]);
  s.resistor(380, 100, 380, 175, { label: '1.01', side: -1 });
  s.resistor(500, 100, 500, 175, { label: '1.52' });
  s.resistor(380, 175, 380, 250, { label: '1.20', side: -1 });
  s.resistor(500, 175, 500, 250, { label: '5.60' });
  for (const [x, y] of [[440, 100], [380, 175], [500, 175], [440, 250]]) s.dot(x, y);
  label(svg, 315, 268, '10.0 V');
  label(svg, 448, 93, 'n', 'start', INK, 700);
  label(svg, 390, 180, 'A', 'start', INK, 700);
  label(svg, 490, 180, 'B', 'end', INK, 700);
}

/* ───────── interactive: two dividers ───────── */

const div = { Vs: EX.Vs, R3: EX.R3 };

// Redraw the schematic, the plot of node voltages against R3, and the readout.
function updateDividers() {
  const values = { ...EX, ...div };
  const r = bridge(values);
  const V = (x) => x.toFixed(3) + ' V';
  const source = div.Vs.toFixed(1) + ' V';
  drawBridge($('divSch'), {
    Vs: source, R1: ['1.20 kΩ'], R2: ['2.70 kΩ'], R3: ['R3', formatOhms(div.R3, 3, true)], R4: ['3.30 kΩ'],
    mid: 'Vo = ' + V(r.Vo), midY: 118,
  });
  label($('divSch'), 190, 162, V(r.VA), 'start', BLUE, 700);
  label($('divSch'), 290, 162, V(r.VB), 'end', ORANGE, 700);

  const at = (R3) => bridge({ ...values, R3 });
  const balance = EX.R1 * EX.R4 / EX.R2;
  plot($('divPlot'), {
    x: { min: 100, max: 10000, log: true, label: 'R3, Ω' },
    y: { min: -div.Vs * 0.6, max: div.Vs * 1.05, label: 'voltage, V' },
    legend: 'tl',
    series: [
      { points: sample((R) => at(R).VA, 100, 10000, 200, true), label: 'VA', color: BLUE },
      { points: sample((R) => at(R).VB, 100, 10000, 200, true), label: 'VB', color: ORANGE, dash: '7 4' },
      { points: sample((R) => at(R).Vo, 100, 10000, 200, true), label: 'Vo', color: GREEN, width: 3 },
    ],
    vlines: [{ x: balance, color: '#6a6975', label: 'balance' }],
    hlines: [{ y: 0, color: '#6a6975' }],
    marks: [{ x: div.R3, y: r.VA, color: BLUE }, { x: div.R3, y: r.Vo, color: GREEN }],
  });
  $('divOut').innerHTML = `<dt>Balance at R3 = R1 R4 / R2</dt><dd>${formatOhms(balance, 4, true)}</dd>` +
    `<dt>R2 R3 − R1 R4</dt><dd>${((EX.R2 * div.R3 - EX.R1 * EX.R4) / 1e6).toFixed(3)} kΩ²</dd>` +
    `<dt>V<sub>o</sub> / V<sub>s</sub></dt><dd>${(r.Vo / div.Vs).toFixed(4)}</dd>`;
}

// Make the sliders of the two-divider figure.
function setupDividers() {
  logSlider($('divSliders'), { label: 'R<sub>3</sub>', min: 100, max: 10000, value: div.R3, format: (v) => formatOhms(v, 3, true) },
    (v) => { div.R3 = v; updateDividers(); });
  slider($('divSliders'), { label: 'V<sub>s</sub>', min: 1, max: 12, value: div.Vs, step: 0.1, format: (v) => v.toFixed(1) + ' V' },
    (v) => { div.Vs = v; updateDividers(); });
}

/* ───────── sliders ───────── */

// A slider that moves in decades and holds its starting value exactly, so the figure first shows
// the same numbers as the text.
function logSlider(container, options, onInput) {
  const knob = slider(container, { ...options, log: true }, onInput);
  knob.input.step = 'any';
  knob.set(options.value);
  return knob;
}

/* ───────── a row of exclusive buttons ───────── */

// Add one button per item to `box`; the chosen one is highlighted and passed to `onPick`.
function choiceButtons(box, items, text, selected, onPick) {
  const buttons = [];
  items.forEach((item) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text(item);
    b.className = item === selected ? 'on' : '';
    b.setAttribute('aria-pressed', String(item === selected));
    b.addEventListener('click', () => {
      for (const other of buttons) { other.className = ''; other.setAttribute('aria-pressed', 'false'); }
      b.className = 'on';
      b.setAttribute('aria-pressed', 'true');
      onPick(item);
    });
    buttons.push(b);
    box.appendChild(b);
  });
}

/* ───────── interactive: sensitivity against arm ratio ───────── */

const MODES = [
  { name: 'source, 5.00 V', source: () => 5 },
  { name: 'sensor voltage, 2.50 V', source: (r) => 2.5 * (1 + r) },
];
const sen = { x: 0.1, r: 1, mode: MODES[0] };

// Exact and linear output of a bridge with one active arm.
function oneArm(Vs, r, x) {
  return { exact: Vs * r * x / ((1 + r) * (1 + r + x)), linear: Vs * r * x / ((1 + r) * (1 + r)) };
}

// Redraw the sensitivity plot and readout.
function updateSensitivity() {
  const { x, r, mode } = sen;
  const at = (ratio) => oneArm(mode.source(ratio), ratio, x);
  const exact = sample((q) => at(q).exact * 1000, 0.1, 10, 200, true);
  const linear = sample((q) => at(q).linear * 1000, 0.1, 10, 200, true);
  const all = [...exact, ...linear].map((p) => p[1]);
  const top = 1.25 * Math.max(0, ...all), bottom = 1.25 * Math.min(0, ...all);
  const flat = top - bottom < 1e-9;
  const now = at(r);
  plot($('senPlot'), {
    x: { min: 0.1, max: 10, log: true, label: 'arm ratio r = R1 / R3', eng: false },
    y: { min: flat ? -1 : bottom, max: flat ? 1 : top, label: 'output Vo, mV' },
    legend: x < 0 ? 'bl' : 'tl',
    series: [
      { points: exact, label: 'exact', color: BLUE },
      { points: linear, label: 'linear', color: ORANGE, dash: '7 4' },
    ],
    vlines: [{ x: 1, color: '#6a6975', label: 'r = 1' }],
    marks: [{ x: r, y: now.exact * 1000, color: BLUE }, { x: r, y: now.linear * 1000, color: ORANGE }],
  });
  const volts = (v) => formatEng(v, 'V', 4);
  $('senOut').innerHTML = `<dt>Source voltage needed</dt><dd>${volts(mode.source(r))}</dd>` +
    `<dt>Exact V<sub>o</sub></dt><dd>${volts(now.exact)}</dd>` +
    `<dt>Linear V<sub>o</sub></dt><dd>${volts(now.linear)}</dd>` +
    `<dt>Error, x / (1 + r)</dt><dd>${(x / (1 + r) * 100).toFixed(2)} %</dd>` +
    `<dt>r / (1 + r)²</dt><dd>${(r / (1 + r) ** 2).toFixed(4)}</dd>`;
}

// Make the sliders and buttons of the sensitivity figure.
function setupSensitivity() {
  slider($('senSliders'), { label: 'x = ΔR/R', min: -0.5, max: 0.5, value: sen.x, step: 0.005, format: (v) => (v * 100).toFixed(1) + ' %' },
    (v) => { sen.x = v; updateSensitivity(); });
  logSlider($('senSliders'), { label: 'arm ratio r', min: 0.1, max: 10, value: sen.r, format: (v) => v.toFixed(2) },
    (v) => { sen.r = v; updateSensitivity(); });
  choiceButtons($('senModes'), MODES, (m) => m.name, sen.mode, (m) => { sen.mode = m; updateSensitivity(); });
}

/* ───────── interactive: sensor bridge ───────── */

const SENSOR_VS = 2.5;

// Each sensor: its resistance law, the fixed arm value, the range of the quantity, and the balance point q0.
const SENSORS = [
  {
    name: 'strain gauge', quantity: 'strain, µε', symbol: 'strain', arm: 350, min: -5000, max: 5000, start: 2000, step: 50,
    law: (q) => 350 * (1 + 2.1 * q * 1e-6), q0: () => 0, show: (q) => q.toFixed(0) + ' µε',
  },
  {
    name: 'Pt1000 RTD', quantity: 'temperature, °C', symbol: 'T', arm: 1000, min: -50, max: 200, start: 100, step: 1,
    law: (q) => 1000 * (1 + 0.00385 * q), q0: () => 0, show: (q) => q.toFixed(0) + ' °C',
  },
  {
    name: 'NTC thermistor', quantity: 'temperature, °C', symbol: 'T', arm: 10000, min: -10, max: 80, start: 45, step: 0.5,
    law: (q) => 10000 * Math.exp(3950 * (1 / (q + 273.15) - 1 / 298.15)), q0: () => 25, show: (q) => q.toFixed(1) + ' °C',
  },
  {
    name: 'photoresistor', quantity: 'illuminance, lx', symbol: 'E', arm: 4020, min: 10, max: 1000, start: 300, step: 5,
    law: (q) => 20000 * Math.pow(q / 10, -0.7), q0: () => 10 * Math.pow(20000 / 4020, 1 / 0.7), show: (q) => q.toFixed(0) + ' lx',
  },
];
let sensor = SENSORS[0];
let sensorValue = sensor.start;

// Output of the quarter bridge whose sensor is R3 and whose fixed arms equal the sensor's arm value.
function sensorOutput(s, q) {
  return bridge({ Vs: SENSOR_VS, R1: s.arm, R2: s.arm, R3: s.law(q), R4: s.arm }).Vo;
}

// The straight line tangent to the output at the balance point.
function sensorLine(s, q) {
  const q0 = s.q0(), h = (s.max - s.min) * 1e-5;
  const slope = (sensorOutput(s, q0 + h) - sensorOutput(s, q0 - h)) / (2 * h);
  return sensorOutput(s, q0) + slope * (q - q0);
}

// Redraw the sensor plot and readout.
function updateSensor() {
  const s = sensor, q = sensorValue;
  const exact = sample((v) => sensorOutput(s, v) * 1000, s.min, s.max, 200);
  const ys = exact.map((p) => p[1]);
  const pad = (Math.max(...ys) - Math.min(...ys)) * 0.15;
  const vo = sensorOutput(s, q), line = sensorLine(s, q);
  plot($('snsPlot'), {
    x: { min: s.min, max: s.max, label: s.quantity, eng: false },
    y: { min: Math.min(...ys) - pad, max: Math.max(...ys) + pad, label: 'output Vo, mV' },
    legend: sensorOutput(s, s.max) > 0 ? 'br' : 'tr',
    series: [
      { points: exact, label: 'exact', color: BLUE },
      { points: sample((v) => sensorLine(s, v) * 1000, s.min, s.max, 100), label: 'linear', color: ORANGE, dash: '7 4' },
    ],
    vlines: [{ x: s.q0(), color: '#6a6975', label: 'balance' }],
    hlines: [{ y: 0, color: '#6a6975' }],
    marks: [{ x: q, y: vo * 1000, color: BLUE }],
  });
  const x = s.law(q) / s.arm - 1;
  $('snsOut').innerHTML = `<dt>Fixed arms</dt><dd>${formatOhms(s.arm, 3, true)}</dd>` +
    `<dt>Sensor resistance R<sub>3</sub></dt><dd>${formatOhms(s.law(q), 4, true)}</dd>` +
    `<dt>x = R<sub>3</sub>/R − 1</dt><dd>${(x * 100).toFixed(3)} %</dd>` +
    `<dt>Exact V<sub>o</sub></dt><dd>${formatEng(vo, 'V', 4)}</dd>` +
    `<dt>Linear V<sub>o</sub></dt><dd>${formatEng(line, 'V', 4)}</dd>` +
    `<dt>Linear minus exact</dt><dd>${formatEng(line - vo, 'V', 3)}</dd>`;
}

// Rebuild the quantity slider when the sensor changes.
function buildSensorSlider() {
  $('snsSliders').textContent = '';
  sensorValue = sensor.start;
  slider($('snsSliders'), { label: sensor.symbol, min: sensor.min, max: sensor.max, value: sensor.start, step: sensor.step, format: sensor.show },
    (v) => { sensorValue = v; updateSensor(); });
}

// Make the sensor buttons and the first slider.
function setupSensors() {
  choiceButtons($('snsKinds'), SENSORS, (s) => s.name, sensor, (s) => { sensor = s; buildSensorSlider(); });
  buildSensorSlider();
}

/* ───────── interactive: quarter, half and full bridges ───────── */

const GAUGE = { R: 350, GF: 2.1, Vs: 5, tempco: 20e-6 };
const qhf = { strain: 1000, dT: 20 };

// Each arrangement gives the strain sign (+1, −1, or 0) and whether the arm is a gauge (and so warms).
const ARRANGEMENTS = [
  { name: 'quarter', color: ROSE, dash: '2 3', arms: { R3: 1 }, ideal: 4 },
  { name: 'quarter + dummy', color: BLUE, dash: '', arms: { R1: 0, R3: 1 }, ideal: 4 },
  { name: 'half', color: ORANGE, dash: '7 4', arms: { R1: -1, R3: 1 }, ideal: 2 },
  { name: 'full', color: GREEN, dash: '', arms: { R1: -1, R2: 1, R3: 1, R4: -1 }, ideal: 1 },
];

// Output of one arrangement at a strain in microstrain and a temperature rise in °C.
function arrangementOutput(a, strain, dT) {
  const x = GAUGE.GF * strain * 1e-6;
  const values = { Vs: GAUGE.Vs };
  for (const arm of ['R1', 'R2', 'R3', 'R4']) {
    const isGauge = arm in a.arms;
    values[arm] = isGauge ? GAUGE.R * (1 + a.arms[arm] * x) * (1 + GAUGE.tempco * dT) : GAUGE.R;
  }
  return bridge(values).Vo;
}

// Redraw the comparison plot and table.
function updateArrangements() {
  const { strain, dT } = qhf;
  const series = ARRANGEMENTS.map((a) => ({
    points: sample((e) => arrangementOutput(a, e, dT) * 1000, -2000, 2000, 80), label: a.name, color: a.color, dash: a.dash,
  }));
  const top = 1.15 * Math.max(...series.flatMap((s) => s.points.map((p) => Math.abs(p[1]))));
  plot($('qhfPlot'), {
    x: { min: -2000, max: 2000, label: 'strain, µε', eng: false },
    y: { min: -top, max: top, label: 'output Vo, mV' },
    legend: 'tl',
    series,
    vlines: [{ x: strain, color: '#6a6975' }],
    hlines: [{ y: 0, color: '#6a6975' }],
  });
  const rows = ARRANGEMENTS.map((a) => {
    const vo = arrangementOutput(a, strain, dT);
    const reported = vo * a.ideal / (GAUGE.Vs * GAUGE.GF) * 1e6;
    return `<tr><td>${a.name}</td><td class="num">${(vo * 1000).toFixed(3)} mV</td><td class="num">${reported.toFixed(1)} µε</td><td class="num">${(Math.round((reported - strain) * 10) / 10 + 0).toFixed(1)} µε</td></tr>`;
  }).join('');
  $('qhfTable').innerHTML = '<tr><th>Arrangement</th><th>V<sub>o</sub></th><th>Reported strain</th><th>Error</th></tr>' + rows;
}

// Make the sliders of the comparison figure.
function setupArrangements() {
  slider($('qhfSliders'), { label: 'strain', min: -2000, max: 2000, value: qhf.strain, step: 20, format: (v) => v.toFixed(0) + ' µε' },
    (v) => { qhf.strain = v; updateArrangements(); });
  slider($('qhfSliders'), { label: 'warming', min: 0, max: 40, value: qhf.dT, step: 1, format: (v) => v.toFixed(0) + ' °C' },
    (v) => { qhf.dT = v; updateArrangements(); });
}

/* ───────── interactive: detector loading ───────── */

// Redraw the loading plot for a detector resistance Rm.
function updateLoading(Rm) {
  const Vth = bridge(EX).Vo;
  const Rth = par(EX.R1, EX.R3) + par(EX.R2, EX.R4);
  const vFrac = (R) => R / (Rth + R);
  const iFrac = (R) => Rth / (Rth + R);
  plot($('loadPlot'), {
    x: { min: 10, max: 1e7, log: true, label: 'detector resistance Rm, Ω' },
    y: { min: 0, max: 1.45, label: 'fraction of largest value' },
    legend: 'tl',
    series: [
      { points: sample(vFrac, 10, 1e7, 200, true), label: 'Vm / VTh', color: BLUE },
      { points: sample(iFrac, 10, 1e7, 200, true), label: 'Im / (VTh/RTh)', color: ORANGE, dash: '7 4' },
    ],
    vlines: [{ x: Rth, color: '#6a6975', label: 'Rm = RTh' }],
    marks: [{ x: Rm, y: vFrac(Rm), color: BLUE }, { x: Rm, y: iFrac(Rm), color: ORANGE }],
  });
  const Im = Vth / (Rth + Rm);
  $('loadOut').innerHTML = `<dt>V<sub>Th</sub>, R<sub>Th</sub></dt><dd>${formatEng(Vth, 'V', 4)}, ${formatOhms(Rth, 4, true)}</dd>` +
    `<dt>V<sub>m</sub></dt><dd>${formatEng(Im * Rm, 'V', 4)}</dd>` +
    `<dt>I<sub>m</sub></dt><dd>${formatEng(Im, 'A', 4)}</dd>` +
    `<dt>Loading, 1 − V<sub>m</sub>/V<sub>Th</sub></dt><dd>${(iFrac(Rm) * 100).toFixed(2)} %</dd>`;
}

// Make the detector slider.
function setupLoading() {
  logSlider($('loadSliders'), { label: 'R<sub>m</sub>', min: 10, max: 1e7, value: 4700, format: (v) => formatOhms(v, 3, true) },
    updateLoading);
}

/* ───────── interactive: delta to wye ───────── */

const dy = { Ra: 4700, Rb: 3300, Rc: 2200, shape: 0 };

// Terminal points of the morphing figure, and the common center of the wye.
const NODE = { a: [40, 50], b: [320, 50], c: [180, 270], n: [180, 125] };

// The point a fraction t of the way from p to q.
function between(p, q, t) {
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
}

// Draw the three resistors. At shape 0 they form the delta, at shape 1 the wye.
function drawMorph(wye) {
  const svg = $('dySch');
  svg.textContent = '';
  const s = schematic(svg);
  const t = dy.shape;
  const isWye = t >= 0.5;
  // each resistor keeps its first end and moves its second end to the center
  const moves = [
    { from: 'a', to: 'b', delta: ['Rc', dy.Rc], wye: ['R1', wye[0]] },
    { from: 'b', to: 'c', delta: ['Ra', dy.Ra], wye: ['R2', wye[1]] },
    { from: 'c', to: 'a', delta: ['Rb', dy.Rb], wye: ['R3', wye[2]] },
  ];
  moves.forEach((m) => {
    const start = NODE[m.from];
    const end = between(NODE[m.to], NODE.n, t);
    s.resistor(start[0], start[1], end[0], end[1]);
    if (t > 0 && t < 1) s.dot(end[0], end[1]);
    // the label sits beside the middle of its resistor, on the left of the direction of travel
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const normal = [(end[1] - start[1]) / length, -(end[0] - start[0]) / length];
    const [mx, my] = between(start, end, 0.5);
    const x = mx + 30 * normal[0], y = my + 30 * normal[1];
    const anchor = Math.abs(normal[0]) < 0.3 ? 'middle' : normal[0] > 0 ? 'start' : 'end';
    const [name, value] = isWye ? m.wye : m.delta;
    label(svg, x, y - 4, name, anchor, isWye ? GREEN : INK, 700);
    label(svg, x, y + 12, formatOhms(value, 3, true), anchor, isWye ? GREEN : INK);
  });
  if (t === 1) s.dot(...NODE.n);
  for (const [k, dx, dyy] of [['a', -18, 5], ['b', 18, 5], ['c', 0, 24]]) {
    const [x, y] = NODE[k];
    s.terminal(x, y);
    label(svg, x + dx, y + dyy, k, 'middle', INK, 700);
  }
}

// Redraw the figure and the table of terminal resistances computed from both networks.
function updateMorph() {
  const { Ra, Rb, Rc } = dy;
  const wye = deltaToWye(Ra, Rb, Rc);
  const [R1, R2, R3] = wye;
  drawMorph(wye);
  const pairs = [
    ['a–b', par(Rc, Ra + Rb), R1 + R2],
    ['b–c', par(Ra, Rb + Rc), R2 + R3],
    ['c–a', par(Rb, Rc + Ra), R3 + R1],
  ];
  $('dyTable').innerHTML = '<tr><th>Terminals</th><th>Delta</th><th>Wye</th></tr>' + pairs.map(([name, d, w]) =>
    `<tr><td>${name}</td><td class="num">${formatOhms(d, 5, true)}</td><td class="num">${formatOhms(w, 5, true)}</td></tr>`).join('');
}

// Make the sliders of the delta-wye figure.
function setupMorph() {
  for (const key of ['Ra', 'Rb', 'Rc']) {
    logSlider($('dySliders'), { label: `R<sub>${key[1]}</sub>`, min: 100, max: 100000, value: dy[key], format: (v) => formatOhms(v, 3, true) },
      (v) => { dy[key] = v; updateMorph(); });
  }
  slider($('dySliders'), { label: 'delta → wye', min: 0, max: 1, value: 0, step: 0.01, format: (v) => (v * 100).toFixed(0) + ' %' },
    (v) => { dy.shape = v; updateMorph(); });
}

drawStaticFigures();
setupDividers();
setupSensitivity();
setupSensors();
setupArrangements();
setupLoading();
setupMorph();
initChapter('bridges-and-delta-wye');
