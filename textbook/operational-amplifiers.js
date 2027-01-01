// B EE 200 course text, operational amplifier chapter: circuit drawings and interactive figures.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { plot, sample } from '../lib/plot.js';
import { drawScope, steps125 } from '../lib/scope.js';
import { schematic } from '../lib/schematic.js';
import { formatOhms } from '../lib/eseries.js';
import { initChapter } from '../lib/book.js';

const VCC = 12;        // supply voltage of the simulated amplifiers, volts (plus and minus)
const HEADROOM = 1.5;  // how far short of each supply the model output stops, volts
const VSAT = VCC - HEADROOM;
const IMAX = 0.02;     // output current limit of the model part, amperes

/* ───────── helpers ───────── */

// Keep x inside [-limit, limit].
function clip(x, limit) {
  return Math.min(Math.max(x, -limit), limit);
}

// "1.23 V", with tiny rounding residue shown as 0 V.
function volts(v) {
  return formatEng(Math.abs(v) < 1e-9 ? 0 : v, 'V');
}

// Fill a definition list with [name, value] rows.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
}

// Turn "R_f" style names in the text of a drawing into real subscripts.
function subscripts(svg) {
  svg.querySelectorAll('text').forEach((node) => {
    const text = node.textContent;
    if (!text.includes('_')) return;
    const pieces = text.split(/_([A-Za-z0-9]+)/); // odd entries are subscripts
    node.textContent = '';
    let lowered = false;
    pieces.forEach((piece, i) => {
      if (!piece) return;
      const sub = i % 2 === 1;
      const dy = sub === lowered ? 0 : (sub ? 4 : -4);
      svgEl('tspan', { dy, 'font-size': sub ? '75%' : '100%' }, node, piece);
      lowered = sub;
    });
  });
}

// Clear a drawing and return a schematic pen for it.
function pen(id) {
  const svg = $(id);
  svg.textContent = '';
  return schematic(svg);
}

/* ───────── circuit drawings ───────── */

// Inverting amplifier. `t` holds the text of each part and node; `load` adds a load resistor.
function drawInverting(id, t) {
  const s = pen(id);
  s.vsource(45, 190, 45, 100, { label: t.vs });
  s.wire([[45, 100], [70, 100]]);
  s.resistor(70, 100, 180, 100, { label: t.rs });
  s.opamp(320, 115);
  s.wire([[180, 100], [256, 100]]);
  s.dot(205, 100);
  s.wire([[205, 100], [205, 40]]);
  s.resistor(205, 40, 350, 40, { label: t.rf });
  s.wire([[350, 40], [350, 115]]);
  s.wire([[320, 115], [390, 115]]);
  s.dot(350, 115);
  s.terminal(394, 115);
  s.wire([[256, 130], [236, 130], [236, 165]]);
  s.ground(236, 165);
  s.ground(45, 190);
  if (t.load) {
    s.resistor(380, 115, 380, 185, { label: t.load, side: -1 });
    s.dot(380, 115);
    s.ground(380, 185);
  }
  s.text(200, 120, t.vn || 'v_n', 'end');
  s.text(390, 104, t.vo || 'v_o', 'middle');
  subscripts($(id));
}

// Noninverting amplifier; `t.source` adds a series source resistance.
function drawNoninverting(id, t) {
  const s = pen(id);
  s.vsource(45, 190, 45, 85, { label: t.vs });
  if (t.source) {
    s.wire([[45, 85], [70, 85]]);
    s.resistor(70, 85, 190, 85, { label: t.source });
    s.wire([[190, 85], [256, 85]]);
  } else {
    s.wire([[45, 85], [256, 85]]);
  }
  s.opamp(320, 100, { minusTop: false });
  s.wire([[256, 115], [230, 115], [230, 155]]);
  s.dot(230, 155);
  s.resistor(230, 155, 230, 220, { label: t.rs, side: -1 });
  s.resistor(230, 155, 350, 155, { label: t.rf });
  s.wire([[350, 155], [350, 100]]);
  s.wire([[320, 100], [390, 100]]);
  s.dot(350, 100);
  s.terminal(394, 100);
  s.ground(230, 220);
  s.ground(45, 190);
  s.text(222, 145, t.vn || 'v_n', 'end');
  s.text(240, 76, t.vp || 'v_p', 'end');
  s.text(390, 89, t.vo || 'v_o', 'middle');
  subscripts($(id));
}

// Inverting summing amplifier with two inputs.
function drawSumming(id, t) {
  const s = pen(id);
  s.terminal(40, 70);
  s.terminal(40, 120);
  s.text(32, 75, 'v_a', 'end');
  s.text(32, 125, 'v_b', 'end');
  s.wire([[44, 70], [60, 70]]);
  s.wire([[44, 120], [60, 120]]);
  s.resistor(60, 70, 180, 70, { label: t.ra });
  s.resistor(60, 120, 180, 120, { label: t.rb });
  s.wire([[180, 70], [220, 70], [220, 120]]);
  s.wire([[180, 120], [276, 120]]);
  s.dot(220, 120);
  s.dot(220, 70);
  s.wire([[220, 70], [220, 30]]);
  s.resistor(220, 30, 370, 30, { label: t.rf });
  s.wire([[370, 30], [370, 135]]);
  s.opamp(340, 135);
  s.wire([[340, 135], [400, 135]]);
  s.dot(370, 135);
  s.terminal(404, 135);
  s.text(404, 124, 'v_o', 'middle');
  s.wire([[276, 150], [250, 150], [250, 155]]);
  s.ground(250, 155);
  subscripts($(id));
}

// Difference amplifier.
function drawDifference(id, t) {
  const s = pen(id);
  s.terminal(40, 90);
  s.terminal(40, 150);
  s.text(32, 95, 'v_a', 'end');
  s.text(32, 155, 'v_b', 'end');
  s.wire([[44, 90], [60, 90]]);
  s.wire([[44, 150], [60, 150]]);
  s.resistor(60, 90, 180, 90, { label: t.ra });
  s.resistor(60, 150, 180, 150, { label: t.rc });
  s.opamp(340, 105);
  s.wire([[180, 90], [276, 90]]);
  s.dot(220, 90);
  s.wire([[220, 90], [220, 40]]);
  s.resistor(220, 40, 370, 40, { label: t.rb });
  s.wire([[370, 40], [370, 105]]);
  s.wire([[340, 105], [400, 105]]);
  s.dot(370, 105);
  s.terminal(404, 105);
  s.text(404, 94, 'v_o', 'middle');
  s.wire([[180, 150], [240, 150], [240, 120], [276, 120]]);
  s.dot(240, 150);
  s.resistor(240, 150, 240, 210, { label: t.rd });
  s.ground(240, 210);
  s.text(214, 110, 'v_n', 'end');
  s.text(258, 141, 'v_p');
  subscripts($(id));
}

// Voltage divider feeding a load, directly or through a follower.
function drawDivider(id, t, buffered) {
  const s = pen(id);
  s.vsource(40, 185, 40, 40, { label: t.vs });
  s.wire([[40, 40], [150, 40]]);
  s.resistor(150, 40, 150, 110, { label: t.r1, side: -1 });
  s.resistor(150, 110, 150, 185, { label: t.r2, side: -1 });
  s.dot(150, 110);
  if (buffered) {
    s.wire([[150, 110], [226, 110]]);
    s.opamp(290, 125, { minusTop: false });
    s.wire([[226, 140], [210, 140], [210, 170], [320, 170], [320, 125]]);
    s.wire([[290, 125], [370, 125]]);
    s.dot(320, 125);
    s.resistor(370, 125, 370, 185, { label: t.rl });
    s.text(360, 112, t.vo, 'middle');
  } else {
    s.wire([[150, 110], [370, 110]]);
    s.resistor(370, 110, 370, 185, { label: t.rl });
    s.text(300, 98, t.vo, 'middle');
  }
  s.wire([[40, 185], [370, 185]]);
  s.ground(150, 185);
  s.dot(150, 185);
  subscripts($(id));
}

// The five terminals of the part and the reference directions of its currents.
function drawTerminals() {
  const s = pen('figTerminals');
  s.opamp(260, 110);
  s.wire([[120, 95], [196, 95]]);
  s.wire([[120, 125], [196, 125]]);
  s.wire([[260, 110], [340, 110]]);
  s.wire([[228, 95], [228, 45]]);
  s.wire([[228, 125], [228, 175]]);
  [[116, 95], [116, 125], [344, 110], [228, 41], [228, 179]].forEach(([x, y]) => s.terminal(x, y));
  s.arrow(140, 95, 170, 95, { label: 'i_n' });
  s.arrow(140, 125, 170, 125, { label: 'i_p', side: -1 });
  s.arrow(292, 110, 322, 110, { label: 'i_o' });
  s.text(108, 90, 'inverting input', 'end');
  s.text(108, 106, 'v_n', 'end');
  s.text(108, 130, 'noninverting input', 'end');
  s.text(108, 146, 'v_p', 'end');
  s.text(352, 108, 'output');
  s.text(352, 124, 'v_o');
  s.text(228, 28, 'positive supply +V_CC', 'middle');
  s.text(228, 202, 'negative supply −V_CC', 'middle');
  subscripts($('figTerminals'));
}

// Op amp with one source on each input and no feedback.
function drawOpenLoop() {
  const s = pen('exOpen');
  s.opamp(290, 80);
  s.vsource(100, 140, 100, 65, { label: '0.80000 V', side: -1 });
  s.vsource(180, 165, 180, 95, { label: '0.80010 V' });
  s.wire([[100, 65], [226, 65]]);
  s.wire([[180, 95], [226, 95]]);
  s.wire([[290, 80], [350, 80]]);
  s.terminal(354, 80);
  s.text(354, 70, 'v_o', 'middle');
  s.ground(100, 140);
  s.ground(180, 165);
  subscripts($('exOpen'));
}

// The follower by itself.
function drawFollower() {
  const s = pen('figFollower');
  s.vsource(60, 150, 60, 60, { label: 'v_s' });
  s.wire([[60, 60], [216, 60]]);
  s.opamp(280, 75, { minusTop: false });
  s.wire([[216, 90], [196, 90], [196, 135], [310, 135], [310, 75]]);
  s.wire([[280, 75], [340, 75]]);
  s.dot(310, 75);
  s.terminal(344, 75);
  s.text(344, 65, 'v_o', 'middle');
  s.ground(60, 150);
  subscripts($('figFollower'));
}

// Two supply channels in series, grounded at the junction, with decoupling capacitors.
function drawSupply() {
  const s = pen('figSupply');
  s.vsource(60, 150, 60, 60, { label: 'CH1', value: '12 V', side: -1, clear: 16 });
  s.vsource(60, 240, 60, 150, { label: 'CH2', value: '12 V', side: -1, clear: 16 });
  s.opamp(340, 150);
  s.wire([[60, 60], [60, 40], [308, 40], [308, 135]]);
  s.wire([[60, 240], [60, 270], [308, 270], [308, 165]]);
  s.wire([[60, 150], [190, 150]]);
  s.dot(60, 150);
  s.capacitor(190, 40, 190, 150, { label: '0.1 µF' });
  s.capacitor(190, 150, 190, 270, { label: '0.1 µF' });
  s.dot(190, 40);
  s.dot(190, 150);
  s.dot(190, 270);
  s.ground(125, 150);
  s.dot(125, 150);
  s.wire([[250, 135], [276, 135]]);
  s.wire([[250, 165], [276, 165]]);
  s.wire([[340, 150], [390, 150]]);
  s.terminal(246, 135);
  s.terminal(246, 165);
  s.terminal(394, 150);
  s.text(318, 70, '+V_CC');
  s.text(318, 250, '−V_CC');
  s.text(394, 140, 'v_o', 'middle');
  subscripts($('figSupply'));
}

// The fixed drawings of the text and the worked examples.
function drawFigures() {
  drawTerminals();
  drawOpenLoop();
  drawFollower();
  drawSupply();
  drawDivider('exBuffer', { vs: '12 V', r1: '15.0 kΩ', r2: '10.0 kΩ', rl: '2.00 kΩ', vo: 'v_L' }, true);
  drawInverting('exInv', { vs: '0.450 V', rs: '4.99 kΩ', rf: '33.2 kΩ', load: '2.21 kΩ' });
  drawNoninverting('exNon', { vs: 'v_s', source: '22.1 kΩ', rs: '1.00 kΩ', rf: '24.3 kΩ' });
  drawSumming('exSum', { ra: '24.9 kΩ', rb: '10.0 kΩ', rf: '49.9 kΩ' });
  drawDifference('figDiff', { ra: 'R_a', rb: 'R_b', rc: 'R_c', rd: 'R_d' });
  drawDifference('exDiff', { ra: '10.0 kΩ', rb: '47.5 kΩ', rc: '10.0 kΩ', rd: '47.5 kΩ' });
  drawNoninverting('exGain', { vs: 'v_s', rs: '1.00 kΩ', rf: '100 kΩ' });
  drawNoninverting('exLimits', { vs: 'v_s', rs: '1.00 kΩ', rf: '20.0 kΩ' });
}

/* ───────── interactive: transfer curve ───────── */

const transfer = { vcc: 12, A: 100, amp: 0.15 };

// Draw the transfer curve and the output for a sine wave between the inputs.
function drawTransfer() {
  const { vcc, A, amp } = transfer;
  const sat = vcc - HEADROOM;
  const out = (vd) => clip(A * vd, sat);
  const span = 1.25 * Math.max(amp, 1.6 * sat / A);
  const yAxis = { min: -17, max: 17, label: 'v_o (V)' };
  // the corners are listed explicitly so a steep curve stays sharp
  const corner = Math.min(sat / A, span);
  plot($('tcCurve'), {
    x: { min: -span, max: span, label: 'differential input v_d (V)' },
    y: yAxis, legend: 'tl',
    series: [
      { points: [[-span, out(-span)], [-corner, out(-corner)], [corner, out(corner)], [span, out(span)]], label: 'transfer curve' },
      { points: sample((vd) => out(vd), -amp, amp, 400), color: '#b33366', width: 5, label: 'range used by the input' },
    ],
    hlines: [{ y: vcc, color: '#9a9aa5', label: '+V_CC' }, { y: -vcc, color: '#9a9aa5', label: '−V_CC' }],
  });
  plot($('tcWave'), {
    x: { min: 0, max: 2, label: 'time (periods)' },
    y: { ...yAxis, min: -27 }, legend: 'bl',
    series: [
      { points: sample((t) => A * amp * Math.sin(2 * Math.PI * t), 0, 2, 400), color: '#9a9aa5', dash: '4 4', label: 'A·v_d, no limit' },
      { points: sample((t) => out(amp * Math.sin(2 * Math.PI * t)), 0, 2, 800), color: '#b33366', label: 'v_o' },
    ],
  });
  subscripts($('tcCurve'));
  subscripts($('tcWave'));
  const flat = A * amp > sat ? 1 - 2 * Math.asin(sat / (A * amp)) / Math.PI : 0;
  readout('tcOut', [
    ['Saturation levels', `±${volts(sat)}`],
    ['Linear while |v<sub>d</sub>| is below', formatEng(sat / A, 'V')],
    ['Peak of A·v<sub>d</sub>', volts(A * amp)],
    ['Output', flat > 0 ? `<span class="no">clipped</span>, flat for ${(100 * flat).toFixed(1)} % of the time` : '<span class="ok">linear</span> over the whole cycle'],
  ]);
}

// Sliders of the transfer-curve figure.
function setupTransfer() {
  const box = $('tcSliders');
  const add = (key, label, opts) => slider(box, { label, value: transfer[key], ...opts }, (v) => { transfer[key] = v; drawTransfer(); });
  add('vcc', 'supply ±V<sub>CC</sub>', { min: 5, max: 15, step: 0.5, format: (v) => volts(v) });
  add('A', 'open-loop gain A', { min: 10, max: 2e5, log: true, step: 'any', format: (v) => v.toPrecision(3).includes('e') ? Math.round(Number(v.toPrecision(3))).toLocaleString('en-US') : v.toPrecision(3) });
  add('amp', 'amplitude of v<sub>d</sub>', { min: 1e-5, max: 2, log: true, step: 'any', format: (v) => formatEng(v, 'V') });
}

/* ───────── interactive: buffer ───────── */

const buffer = { Vs: 8, R1: 18e3, R2: 12e3, RL: 1.5e3, on: false };

// Load voltage and currents with the load on the divider or behind the buffer.
function solveBuffer() {
  const { Vs, R1, R2, RL } = buffer;
  const open = Vs * R2 / (R1 + R2);
  const pair = R2 * RL / (R2 + RL);
  const direct = Vs * pair / (R1 + pair);
  const buffered = Math.min(open, IMAX * RL);
  return { open, direct, buffered };
}

// Redraw the schematic and the readouts of the buffer figure.
function drawBuffer() {
  const r = solveBuffer();
  const v = buffer.on ? r.buffered : r.direct;
  drawDivider('bufSch', {
    vs: volts(buffer.Vs), r1: formatOhms(buffer.R1), r2: formatOhms(buffer.R2), rl: formatOhms(buffer.RL), vo: `v_L = ${volts(v)}`,
  }, buffer.on);
  $('bufOn').classList.toggle('on', buffer.on);
  $('bufOff').classList.toggle('on', !buffer.on);
  const tap = buffer.on ? r.open : r.direct;
  const limited = r.buffered < r.open - 1e-9;
  readout('bufOut', [
    ['Divider with nothing connected', volts(r.open)],
    ['Divider tap in this circuit', volts(tap)],
    ['Load voltage, direct', `${volts(r.direct)} (${((1 - r.direct / r.open) * 100).toFixed(1)} % low)`],
    ['Load voltage, buffered', volts(r.buffered) + (limited ? ' <span class="no">current limit</span>' : '')],
    ['Load current now', formatEng(v / buffer.RL, 'A')],
    ['Current through R<sub>1</sub>', formatEng((buffer.Vs - tap) / buffer.R1, 'A')],
  ]);
}

// Controls of the buffer figure.
function setupBuffer() {
  const box = $('bufSliders');
  const add = (key, label, min, max, log, format) => slider(box, { label, min, max, value: buffer[key], log, step: log ? 'any' : 0.5, format },
    (v) => { buffer[key] = v; drawBuffer(); });
  add('Vs', 'source V<sub>s</sub>', 1, 10, false, volts);
  add('R1', 'R<sub>1</sub> (top)', 1e3, 100e3, true, (v) => formatOhms(v));
  add('R2', 'R<sub>2</sub> (bottom)', 1e3, 100e3, true, (v) => formatOhms(v));
  add('RL', 'load R<sub>L</sub>', 100, 1e6, true, (v) => formatOhms(v));
  $('bufOn').addEventListener('click', () => { buffer.on = true; drawBuffer(); });
  $('bufOff').addEventListener('click', () => { buffer.on = false; drawBuffer(); });
}

/* ───────── interactive: inverting and noninverting ───────── */

const inv = { vs: 0.8, Rs: 10e3, Rf: 47e3 };
const non = { vs: 0.8, Rs: 10e3, Rf: 47e3 };

// Node voltages of the inverting amplifier, including saturation.
function solveInverting({ vs, Rs, Rf }) {
  const ideal = -Rf / Rs * vs;
  const vo = clip(ideal, VSAT);
  const saturated = Math.abs(ideal) > VSAT;
  // saturated: no input current, so Rs and Rf divide between the source and the output
  const vn = saturated ? (vs * Rf + vo * Rs) / (Rs + Rf) : 0;
  return { ideal, vo, vn, vp: 0, saturated, iRs: (vs - vn) / Rs, iRf: (vn - vo) / Rf };
}

// Node voltages of the noninverting amplifier, including saturation.
function solveNoninverting({ vs, Rs, Rf }) {
  const ideal = (1 + Rf / Rs) * vs;
  const vo = clip(ideal, VSAT);
  const saturated = Math.abs(ideal) > VSAT;
  const vn = vo * Rs / (Rs + Rf);
  return { ideal, vo, vn, vp: vs, saturated, iRs: vn / Rs, iRf: (vo - vn) / Rf };
}

// The table of node voltages with the rule that sets each one.
function nodeTable(id, rows) {
  $(id).innerHTML = '<tr><th>Node</th><th>Voltage</th><th>Set by</th></tr>' +
    rows.map(([a, b, c]) => `<tr><td>${a}</td><td class="num">${b}</td><td>${c}</td></tr>`).join('');
}

// Text saying whether the second ideal rule holds.
function ruleState(r) {
  return r.saturated
    ? `<span class="no">Saturated:</span> the ideal output would be ${volts(r.ideal)}; v<sub>p</sub> ≠ v<sub>n</sub>`
    : '<span class="ok">Linear:</span> both ideal rules hold';
}

// Redraw the inverting figure.
function drawInvLive() {
  const r = solveInverting(inv);
  drawInverting('invSch', {
    vs: volts(inv.vs), rs: formatOhms(inv.Rs), rf: formatOhms(inv.Rf), vn: volts(r.vn), vo: volts(r.vo),
  });
  nodeTable('invTable', [
    ['v<sub>p</sub>', volts(r.vp), 'wired to ground'],
    ['v<sub>n</sub>', volts(r.vn), r.saturated ? 'divider between v<sub>s</sub> and v<sub>o</sub> (i<sub>n</sub> = 0)' : 'second rule: v<sub>n</sub> = v<sub>p</sub>'],
    ['v<sub>o</sub>', volts(r.vo), r.saturated ? 'saturation level' : 'KCL at the inverting node'],
  ]);
  readout('invOut', [
    ['Gain −R<sub>f</sub>/R<sub>s</sub>', (-inv.Rf / inv.Rs).toPrecision(3)],
    ['Current in R<sub>s</sub> (toward v<sub>n</sub>)', formatEng(r.iRs, 'A')],
    ['Current in R<sub>f</sub> (away from v<sub>n</sub>)', formatEng(r.iRf, 'A')],
    ['State', ruleState(r)],
  ]);
}

// Redraw the noninverting figure.
function drawNonLive() {
  const r = solveNoninverting(non);
  drawNoninverting('nonSch', {
    vs: volts(non.vs), rs: formatOhms(non.Rs), rf: formatOhms(non.Rf), vn: volts(r.vn), vp: volts(r.vp), vo: volts(r.vo),
  });
  nodeTable('nonTable', [
    ['v<sub>p</sub>', volts(r.vp), 'the source (i<sub>p</sub> = 0)'],
    ['v<sub>n</sub>', volts(r.vn), r.saturated ? 'divider from the saturated output' : 'second rule: v<sub>n</sub> = v<sub>p</sub>'],
    ['v<sub>o</sub>', volts(r.vo), r.saturated ? 'saturation level' : 'whatever puts v<sub>n</sub> at v<sub>p</sub>'],
  ]);
  readout('nonOut', [
    ['Gain 1 + R<sub>f</sub>/R<sub>s</sub>', (1 + non.Rf / non.Rs).toPrecision(3)],
    ['Current in R<sub>f</sub> and R<sub>s</sub>', formatEng(r.iRf, 'A')],
    ['State', ruleState(r)],
  ]);
}

// Sliders shared by the two amplifier figures.
function setupAmp(boxId, state, draw) {
  const box = $(boxId);
  const add = (key, label, opts) => slider(box, { label, value: state[key], ...opts }, (v) => { state[key] = v; draw(); });
  add('vs', 'source v<sub>s</sub>', { min: -3, max: 3, step: 0.05, format: volts });
  add('Rs', 'R<sub>s</sub>', { min: 1e3, max: 100e3, log: true, step: 'any', format: (v) => formatOhms(v) });
  add('Rf', 'R<sub>f</sub>', { min: 1e3, max: 1e6, log: true, step: 'any', format: (v) => formatOhms(v) });
}

/* ───────── interactive: summing amplifier ───────── */

const sum = { ampA: 1, ampB: 0.4, offB: 0.5, Ra: 20e3, Rb: 20e3, Rf: 40e3 };
const FA = 500, FB = 2000; // input frequencies, hertz

// Redraw the schematic, the screen and the readouts of the mixer.
function drawSum() {
  const va = (t) => sum.ampA * Math.sin(2 * Math.PI * FA * t);
  const vb = (t) => sum.offB + sum.ampB * Math.sin(2 * Math.PI * FB * t);
  const wa = sum.Rf / sum.Ra, wb = sum.Rf / sum.Rb;
  const ideal = (t) => -(wa * va(t) + wb * vb(t));
  const vo = (t) => clip(ideal(t), VSAT);
  drawSumming('sumSch', { ra: formatOhms(sum.Ra), rb: formatOhms(sum.Rb), rf: formatOhms(sum.Rf) });

  // one period of the slower input holds every combination of the two
  let high = -Infinity, low = Infinity;
  for (let i = 0; i < 2000; i++) {
    const v = ideal(i / 2000 / FA);
    high = Math.max(high, v);
    low = Math.min(low, v);
  }
  const fit = (peak, divisions) => steps125(0.05, 10).find((d) => d * divisions >= peak) || 10;
  const inDiv = fit(Math.max(sum.ampA, Math.abs(sum.offB) + sum.ampB), 1.8);
  const outDiv = fit(Math.min(VSAT, Math.max(high, -low)), 2.8);
  drawScope($('sumScope'), {
    tdiv: 5e-4, t0: 0,
    channels: [
      { fn: va, vdiv: inDiv, pos: 2, label: 'va' },
      { fn: vb, vdiv: inDiv, pos: 2, label: 'vb' },
      { fn: vo, vdiv: outDiv, pos: -1, label: 'vo' },
    ],
  });
  const clipped = high > VSAT || low < -VSAT;
  readout('sumOut', [
    ['Output', `v<sub>o</sub> = −(${wa.toPrecision(3)} v<sub>a</sub> + ${wb.toPrecision(3)} v<sub>b</sub>)`],
    ['Highest and lowest output', `${volts(Math.min(high, VSAT))} and ${volts(Math.max(low, -VSAT))}`],
    ['Average (DC part) of the ideal sum', volts(-wb * sum.offB)],
    ['State', clipped ? '<span class="no">clipping</span>: the sum exceeds ±10.5 V' : '<span class="ok">linear</span>'],
  ]);
}

// Sliders of the mixer.
function setupSum() {
  const box = $('sumSliders');
  const add = (key, label, opts) => slider(box, { label, value: sum[key], ...opts }, (v) => { sum[key] = v; drawSum(); });
  const ohms = (v) => formatOhms(v);
  add('ampA', 'amplitude of v<sub>a</sub>', { min: 0, max: 2, step: 0.05, format: volts });
  add('ampB', 'amplitude of v<sub>b</sub>', { min: 0, max: 2, step: 0.05, format: volts });
  add('offB', 'offset of v<sub>b</sub>', { min: -2, max: 2, step: 0.05, format: volts });
  add('Ra', 'R<sub>a</sub>', { min: 5e3, max: 100e3, log: true, step: 'any', format: ohms });
  add('Rb', 'R<sub>b</sub>', { min: 5e3, max: 100e3, log: true, step: 'any', format: ohms });
  add('Rf', 'R<sub>f</sub>', { min: 5e3, max: 200e3, log: true, step: 'any', format: ohms });
}

/* ───────── interactive: finite gain ───────── */

const finite = { Rs: 1e3, Rf: 99e3, A: 1e4 };

// Closed-loop gain of the noninverting amplifier with open-loop gain A.
function closedGain(A, beta) {
  return A / (1 + A * beta);
}

// Plot gain against A and list the error.
function drawFinite() {
  const beta = finite.Rs / (finite.Rs + finite.Rf);
  const ideal = 1 / beta;
  const g = closedGain(finite.A, beta);
  plot($('fgPlot'), {
    x: { min: 10, max: 1e7, log: true, label: 'open-loop gain A' },
    y: { min: 0, max: ideal * 1.2, label: 'closed-loop gain' },
    legend: 'br',
    series: [{ points: sample((A) => closedGain(A, beta), 10, 1e7, 300, true), label: 'A / (1 + Aβ)' }],
    hlines: [{ y: ideal, label: `1/β = ${ideal.toPrecision(3)}` }],
    marks: [{ x: finite.A, y: g }],
  });
  const error = 1 / (1 + finite.A * beta);
  readout('fgOut', [
    ['Feedback fraction β', beta.toPrecision(3)],
    ['Loop gain Aβ', (finite.A * beta).toPrecision(3)],
    ['Closed-loop gain', g.toPrecision(4)],
    ['Gain error', `−${(100 * error).toPrecision(3)} %`],
    ['v<sub>d</sub> when v<sub>s</sub> = 100 mV', formatEng(0.1 * error, 'V')],
  ]);
}

// Sliders of the finite-gain figure.
function setupFinite() {
  const box = $('fgSliders');
  const add = (key, label, opts) => slider(box, { label, value: finite[key], log: true, step: 'any', ...opts }, (v) => { finite[key] = v; drawFinite(); });
  add('Rs', 'R<sub>s</sub>', { min: 100, max: 100e3, format: (v) => formatOhms(v) });
  add('Rf', 'R<sub>f</sub>', { min: 1e3, max: 1e6, format: (v) => formatOhms(v) });
  add('A', 'open-loop gain A', { min: 10, max: 1e7, format: (v) => formatEng(v, '') });
}

/* ───────── interactive: gain and bandwidth ───────── */

const gbw = { G: 10, ft: 1e6 };
const A0 = 1e5; // open-loop gain at DC of the model part

// Magnitude of the closed-loop gain when the open-loop gain has one pole: A(f) = A0 / (1 + j f/f0).
function closedMagnitude(f, G) {
  const f0 = gbw.ft / A0;
  const beta = 1 / G;
  return A0 / Math.hypot(1 + A0 * beta, f / f0);
}

// Plot open-loop and closed-loop gain against frequency.
function drawGbw() {
  const f0 = gbw.ft / A0;
  const dc = closedGain(A0, 1 / gbw.G);
  const fc = f0 * (1 + A0 / gbw.G);
  plot($('gbwPlot'), {
    x: { min: 1, max: 1e7, log: true, label: 'frequency (Hz)' },
    y: { min: 0.1, max: 3e5, log: true, label: 'gain magnitude' },
    legend: 'tr',
    series: [
      { points: sample((f) => A0 / Math.hypot(1, f / f0), 1, 1e7, 300, true), color: '#9a9aa5', dash: '5 4', label: 'open loop' },
      { points: sample((f) => closedMagnitude(f, gbw.G), 1, 1e7, 300, true), color: '#2a62a8', label: 'closed loop' },
    ],
    marks: [{ x: fc, y: dc / Math.SQRT2 }],
    vlines: [{ x: fc, label: 'f_c' }],
  });
  subscripts($('gbwPlot'));
  readout('gbwOut', [
    ['Gain at low frequency', dc.toPrecision(4)],
    ['Cutoff frequency f<sub>c</sub>', formatEng(fc, 'Hz')],
    ['Gain at f<sub>c</sub>', (dc / Math.SQRT2).toPrecision(3)],
    ['Gain × f<sub>c</sub>', formatEng(dc * fc, 'Hz')],
  ]);
}

// Sliders of the bandwidth figure.
function setupGbw() {
  const box = $('gbwSliders');
  const add = (key, label, opts) => slider(box, { label, value: gbw[key], log: true, step: 'any', ...opts }, (v) => { gbw[key] = v; drawGbw(); });
  add('G', 'ideal gain 1 + R<sub>f</sub>/R<sub>s</sub>', { min: 1, max: 1000, format: (v) => v.toPrecision(3).replace('1.00e+3', '1000') });
  add('ft', 'GBW f<sub>t</sub>', { min: 1e5, max: 1e7, format: (v) => formatEng(v, 'Hz') });
}

/* ───────── scope screens ───────── */

// A follower with a slew limit, stepped through time until it repeats; returns v_o(t).
function slewLimited(vin, period, rate) {
  const n = 4000, dt = period / n;
  const wave = new Array(n);
  let v = 0;
  for (let cycle = 0; cycle < 6; cycle++) {
    for (let i = 0; i < n; i++) {
      v += clip(vin(i * dt) - v, rate * dt);
      wave[i] = v;
    }
  }
  return (t) => wave[((Math.round(t / dt) % n) + n) % n];
}

// The slew-rate and saturation screens.
function drawScreens() {
  const f = 50e3;
  const fast = (t) => 5 * Math.sin(2 * Math.PI * f * t);
  drawScope($('figSlew'), {
    tdiv: 5e-6, t0: 0,
    channels: [
      { fn: fast, vdiv: 2, label: 'in' },
      { fn: slewLimited(fast, 1 / f, 0.5e6), vdiv: 2, label: 'out' },
    ],
  });
  const slow = (t) => 1.5 * Math.sin(2 * Math.PI * 1000 * t);
  drawScope($('figClip'), {
    tdiv: 2e-4, t0: 0,
    channels: [
      { fn: slow, vdiv: 5, label: 'in' },
      { fn: (t) => clip(11 * slow(t), VSAT), vdiv: 5, label: 'out' },
    ],
  });
}

/* ───────── start ───────── */

drawFigures();
setupTransfer();
setupBuffer();
setupAmp('invSliders', inv, drawInvLive);
setupAmp('nonSliders', non, drawNonLive);
setupSum();
setupFinite();
setupGbw();
drawScreens();
initChapter('operational-amplifiers');
