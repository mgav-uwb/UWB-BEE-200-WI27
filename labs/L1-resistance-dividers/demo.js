// B EE 200, Lab 1 page: the figures, tools and self-check.

import { $, svgEl, formatEng, markPrediction, selfCheck, slider } from '../../lib/ui.js';
import { formatOhms, parseOhms, nearestE96 } from '../../lib/eseries.js';
import { schematic } from '../../lib/schematic.js';
import { plot, sample } from '../../lib/plot.js';
import * as model from './model.js';

const INK = '#26252e';

// A dashed outline around the parts that live inside an instrument, with its name.
function meterBox(svg, x, y, w, h, name, nameY) {
  svgEl('rect', { x, y, width: w, height: h, rx: 10, fill: 'none', stroke: '#2a62a8', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, svg);
  svgEl('text', { x: x + w / 2, y: nameY, 'text-anchor': 'middle', fill: '#2a62a8' }, svg, name);
}

// A percent difference with its sign.
function signedPercent(x) {
  const digits = Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 1 ? 2 : 3;
  const size = Math.abs(x).toFixed(digits);
  return (Number(size) === 0 ? '' : x > 0 ? '+' : '−') + size + '%';
}

/* ───────── 2 · meter loading explorer ───────── */

const load = { method: 'volt', nominal: 10000, ref: 1000, vdc: 9, leads: 0.2, part: 1.004, noise: null };

// Draw new noise fractions, one for each reading.
function drawNoise() {
  const one = () => Math.random() * 2 - 1;
  load.noise = { supply: one(), across: one(), ref: one() };
}

// The text a meter display shows for a reading, with as many decimals as its range resolves.
function meterText(reading, unit) {
  const [scale, prefix] = reading.full >= 1e6 ? [1e6, 'M'] : reading.full >= 1e3 ? [1e3, 'k'] : reading.full < 1 ? [1e-3, 'm'] : [1, ''];
  const decimals = Math.max(0, Math.round(-Math.log10(reading.count / scale)));
  return `<span class="meter">${(reading.value / scale).toFixed(decimals)} ${prefix}${unit}</span>`;
}

// The circuit of the chosen method, with the meter's internal resistance drawn inside its box.
function drawLoadSchematic(result) {
  const svg = $('loadSch');
  svg.textContent = '';
  const s = schematic(svg);
  const unknown = formatOhms(load.nominal);
  if (load.method === 'volt') {
    s.vsource(70, 250, 70, 40, { label: 'V DC', value: load.vdc.toFixed(1) + ' V', side: -1, clear: 16 });
    s.wire([[70, 40], [200, 40]]);
    s.resistor(200, 40, 200, 145, { label: 'R unknown', value: unknown, side: -1 });
    s.resistor(200, 145, 200, 250, { label: 'R ref', value: formatOhms(load.ref), side: -1 });
    s.wire([[200, 250], [70, 250]]);
    s.wire([[200, 145], [372, 145]]);
    s.wire([[200, 250], [372, 250]]);
    s.meter(295, 145, 295, 250, 'V');
    s.resistor(372, 145, 372, 250, { label: '10 MΩ' });
    s.dot(200, 145); s.dot(200, 250); s.dot(295, 145); s.dot(295, 250);
    meterBox(svg, 262, 132, 184, 134, 'real voltmeter', 122);
    s.ground(70, 250);
  } else if (load.method === 'amp') {
    s.vsource(70, 240, 70, 60, { label: 'V DC', value: load.vdc.toFixed(1) + ' V', side: -1, clear: 16 });
    s.wire([[70, 60], [130, 60]]);
    s.meter(130, 60, 200, 60, 'A');
    s.resistor(200, 60, 300, 60, { label: 'burden', value: result.burden + ' Ω' });
    s.wire([[300, 60], [350, 60]]);
    s.resistor(350, 60, 350, 240, { label: 'R unknown', value: unknown, side: -1 });
    s.wire([[350, 240], [70, 240]]);
    meterBox(svg, 128, 14, 184, 70, 'real ammeter', 101);
    s.ground(70, 240);
  } else {
    s.meter(70, 50, 70, 250, 'Ω');
    s.wire([[70, 50], [150, 50]]);
    s.wire([[70, 250], [150, 250]]);
    const half = formatEng(load.leads / 2, 'Ω', 3);
    s.resistor(150, 50, 270, 50, { label: 'lead', value: half });
    s.resistor(150, 250, 270, 250, { label: 'lead', value: half });
    s.wire([[270, 50], [350, 50]]);
    s.wire([[270, 250], [350, 250]]);
    s.resistor(350, 50, 350, 250, { label: 'R unknown', value: unknown, side: -1 });
    s.terminal(150, 50); s.terminal(150, 250);
    meterBox(svg, 30, 26, 120, 248, 'ohmmeter', 286);
  }
}

// Run the chosen method and write the readings, the computed value and its error.
function updateLoading() {
  const unknown = load.nominal * load.part;
  const noise = $('noise').checked ? load.noise : { supply: 0, across: 0, ref: 0 };
  const inputs = { vdc: load.vdc, unknown, ref: load.ref, leads: load.leads };
  const rows = [['True value of this part', formatOhms(unknown, 4, true)]];
  let result;
  if (load.method === 'volt') {
    result = model.voltmeterMethod(inputs, noise);
    rows.push(['Voltmeter on the supply', meterText(result.supply, 'V')],
      ['Voltmeter across R<sub>ref</sub>', meterText(result.across, 'V')],
      ['Ohmmeter on R<sub>ref</sub>', meterText(result.refRead, 'Ω')]);
  } else if (load.method === 'amp') {
    result = model.ammeterMethod(inputs, noise);
    rows.push(['Voltmeter on the supply', meterText(result.supply, 'V')],
      ['Ammeter', result.over ? '<span class="meter">O.L.</span> overload: over 3 A' : meterText(result.current, 'A')]);
  } else {
    result = model.ohmmeterMethod(inputs, noise);
    rows.push(['Ohmmeter', meterText(result.reading, 'Ω')]);
  }
  if (isNaN(result.computed)) {
    rows.push(['Computed resistance', 'no usable value from these readings'], ['Error', '–']);
  } else {
    rows.push(['Computed resistance', formatOhms(result.computed, 4, true)],
      ['Error', signedPercent((result.computed - unknown) / unknown * 100)]);
  }
  $('loadOut').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('refRow').style.display = load.method === 'volt' ? '' : 'none';
  drawLoadSchematic(result);
}

// Create the sliders and buttons of the explorer.
function setUpLoading() {
  drawNoise();
  const unknownSlider = slider($('loadSliders'), { label: 'Unknown resistor', min: 1, max: 10e6, value: load.nominal, log: true, step: 0.001,
    format: (v) => formatOhms(nearestE96(v)) }, (v) => { load.nominal = nearestE96(v); if ($('loadOut').childElementCount) updateLoading(); });
  slider($('loadSliders'), { label: 'Supply V<sub>DC</sub>', min: 1, max: 12, value: load.vdc, step: 0.1,
    format: (v) => v.toFixed(1) + ' V' }, (v) => { load.vdc = v; if ($('loadOut').childElementCount) updateLoading(); });
  slider($('loadSliders'), { label: 'Leads, total', min: 0, max: 1, value: load.leads, step: 0.01,
    format: (v) => v.toFixed(2) + ' Ω' }, (v) => { load.leads = v; if ($('loadOut').childElementCount) updateLoading(); });
  for (const button of document.querySelectorAll('[data-method]')) {
    button.addEventListener('click', () => {
      load.method = button.dataset.method;
      for (const b of document.querySelectorAll('[data-method]')) b.className = b === button ? 'on' : '';
      updateLoading();
    });
  }
  for (const button of document.querySelectorAll('[data-preset]')) {
    button.addEventListener('click', () => unknownSlider.set(Number(button.dataset.preset)));
  }
  for (const radio of document.querySelectorAll('input[name=ref]')) {
    radio.addEventListener('change', () => { load.ref = Number(radio.value); updateLoading(); });
  }
  $('noise').addEventListener('change', updateLoading);
  $('newPart').addEventListener('click', () => {
    load.part = 1 + (Math.random() * 2 - 1) * 0.009;
    drawNoise();
    updateLoading();
  });
  updateLoading();
}

/* ───────── 3 · four-wire ───────── */

// The static four-wire figure.
function drawKelvin() {
  const svg = $('kelvinFig');
  const s = schematic(svg);
  s.meter(60, 40, 60, 230, '↓');
  s.text(46, 139, 'I', 'end');
  s.wire([[60, 40], [180, 40]]);
  s.wire([[60, 230], [180, 230]]);
  s.meter(130, 105, 130, 165, 'V');
  s.wire([[130, 105], [180, 105]]);
  s.wire([[130, 165], [180, 165]]);
  for (const [y, name] of [[40, 'Input HI'], [105, 'Sense HI'], [165, 'Sense LO'], [230, 'Input LO']]) {
    s.resistor(180, y, 340, y, { label: 'lead' });
    s.terminal(180, y);
    s.text(186, y + 17, name);
  }
  s.wire([[340, 40], [400, 40], [400, 105]]);
  s.wire([[340, 105], [400, 105]]);
  s.wire([[340, 165], [400, 165]]);
  s.wire([[340, 230], [400, 230], [400, 165]]);
  s.resistor(400, 105, 400, 165, { label: 'R' });
  s.dot(400, 105); s.dot(400, 165);
  meterBox(svg, 20, 14, 160, 240, 'multimeter', 268);
}

// Small resistances in milliohms or ohms.
function smallOhms(r) {
  return formatEng(r, 'Ω', 4);
}

const small = { r: 1, lead: 0.1 };

// Fill the table comparing the two connections.
function updateKelvin() {
  const k = model.kelvin(small.r, small.lead);
  const row = (name, volts, reading) => `<tr><td>${name}</td><td class="num">${formatEng(volts, 'V', 4)}</td>` +
    `<td><span class="meter">${smallOhms(reading)}</span></td><td class="num">${signedPercent((reading - small.r) / small.r * 100)}</td></tr>`;
  $('kTable').innerHTML = '<tr><th>Connection</th><th>Voltage sensed</th><th>Reading</th><th>Error</th></tr>' +
    row('Two-wire', k.twoVolts, k.two) + row('Four-wire', k.fourVolts, k.four);
}

// Create the two sliders of the comparison.
function setUpKelvin() {
  drawKelvin();
  slider($('kSliders'), { label: 'Resistor R', min: 0.01, max: 100, value: small.r, log: true,
    format: smallOhms }, (v) => { small.r = v; updateKelvin(); });
  slider($('kSliders'), { label: 'Each lead', min: 0.001, max: 1, value: small.lead, log: true,
    format: smallOhms }, (v) => { small.lead = v; updateKelvin(); });
}

/* ───────── 5 · divider designer ───────── */

// Schematic of a two-resistor divider with its values.
function drawDivider(svg, vin, r1Text, r2Text) {
  svg.textContent = '';
  const s = schematic(svg);
  s.vsource(70, 220, 70, 30, { label: 'V in', value: vin, side: -1, clear: 16 });
  s.wire([[70, 30], [180, 30]]);
  s.resistor(180, 30, 180, 125, { label: 'R1', value: r1Text });
  s.resistor(180, 125, 180, 220, { label: 'R2', value: r2Text });
  s.wire([[180, 220], [70, 220]]);
  s.wire([[180, 125], [260, 125]]);
  s.dot(180, 125);
  s.terminal(264, 125);
  s.text(272, 129, 'V out');
  s.ground(70, 220);
}

// A number line: the target window of ±1% above, the range the parts allow below.
function drawBand(target, b) {
  const svg = $('dBand');
  svg.textContent = '';
  const lo = Math.min(target * 0.99, b.min), hi = Math.max(target * 1.01, b.max);
  const pad = (hi - lo) * 0.14;
  const x = (v) => 10 + (v - lo + pad) / (hi - lo + 2 * pad) * 440;
  const text = (v, y, str, anchor = 'middle') => svgEl('text', { x: Math.max(36, Math.min(424, x(v))), y, 'text-anchor': anchor, 'font-size': 13, fill: INK }, svg, str);
  svgEl('rect', { x: x(target * 0.99), y: 24, width: x(target * 1.01) - x(target * 0.99), height: 20, fill: '#cbebd9', stroke: '#217a4e' }, svg);
  svgEl('rect', { x: x(b.min), y: 52, width: x(b.max) - x(b.min), height: 20, fill: '#cfe2f8', stroke: '#2a62a8' }, svg);
  svgEl('line', { x1: x(target), y1: 20, x2: x(target), y2: 48, stroke: '#217a4e', 'stroke-width': 2 }, svg);
  svgEl('line', { x1: x(b.nominal), y1: 48, x2: x(b.nominal), y2: 76, stroke: '#2a62a8', 'stroke-width': 3 }, svg);
  text(target, 16, 'target ± 1%');
  text(b.nominal, 94, `parts: ${b.min.toPrecision(4)} to ${b.max.toPrecision(4)} V`);
}

// Read the designer's inputs and show the bounds of the resistors entered.
function updateDesign() {
  const vin = parseFloat($('dVin').value), target = parseFloat($('dVout').value);
  const r1 = parseOhms($('dR1').value), r2 = parseOhms($('dR2').value);
  const ok = vin > 0 && target > 0 && target < vin && r1 > 0 && r2 > 0;
  if (!ok) {
    $('dVerdict').innerHTML = '<span class="no">Enter a target between 0 V and the input voltage, and two resistances.</span>';
    $('dBand').textContent = '';
    $('dOut').innerHTML = '';
    return;
  }
  const b = model.dividerBounds(vin, r1, r2);
  const inside = b.min >= target * 0.99 && b.max <= target * 1.01;
  const nominalInside = Math.abs(b.nominal - target) <= target * 0.01;
  $('dVerdict').innerHTML = inside
    ? '<span class="ok">✓ Every pair of 1% parts meets the target within ±1%.</span>'
    : nominalInside
      ? '<span class="no">✗ The nominal output is within ±1%, but the worst-case parts fall outside.</span>'
      : '<span class="no">✗ The nominal output misses the target by more than 1%.</span>';
  drawBand(target, b);
  const volts = (v) => `${v.toPrecision(4)} V (${signedPercent((v - target) / target * 100)})`;
  const metered = model.divider(vin, r1, model.parallelR(r2, model.VOLTMETER_OHMS));
  $('dOut').innerHTML = [
    ['Nominal V<sub>out</sub>', volts(b.nominal)],
    ['Lowest V<sub>out</sub>', volts(b.min)],
    ['Highest V<sub>out</sub>', volts(b.max)],
    ['Current drawn', formatEng(vin / (r1 + r2), 'A', 3)],
    ['Read by a 10 MΩ voltmeter', volts(metered)],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  drawDivider($('divSch'), vin + ' V', formatOhms(r1, 3, true), formatOhms(r2, 3, true));
}

// Choose E96 values for the specification and show them.
function pickValues() {
  const vin = parseFloat($('dVin').value), target = parseFloat($('dVout').value), current = parseFloat($('dI').value) / 1000;
  if (!(vin > 0 && target > 0 && target < vin && current > 0)) {
    $('dR1').value = '';
    $('dR2').value = '';
  } else {
    const { r1, r2 } = model.pickDivider(vin, target, current);
    $('dR1').value = formatOhms(r1, 3, true);
    $('dR2').value = formatOhms(r2, 3, true);
  }
  updateDesign();
}

// Connect the designer's controls.
function setUpDesign() {
  $('dPick').addEventListener('click', pickValues);
  for (const id of ['dVin', 'dVout', 'dI']) $(id).addEventListener('input', pickValues);
  for (const id of ['dR1', 'dR2']) $(id).addEventListener('input', updateDesign);
  pickValues();
}

/* ───────── 7 · potentiometer and load ───────── */

const POT = { vin: 12, top: 4990, pot: 2000, bottom: 4990 };
const wiper = { pos: 0.5, load: 100000 };

// Schematic with the wiper drawn where the slider puts it.
function drawPot() {
  const svg = $('potSch');
  svg.textContent = '';
  const s = schematic(svg);
  s.vsource(70, 290, 70, 30, { label: 'V in', value: POT.vin + ' V', side: -1, clear: 16 });
  s.wire([[70, 30], [160, 30]]);
  s.resistor(160, 30, 160, 110, { label: '4.99 kΩ', side: -1 });
  s.resistor(160, 110, 160, 210);
  s.text(144, 156, 'pot', 'end');
  s.text(144, 172, '2.00 kΩ', 'end');
  s.resistor(160, 210, 160, 290, { label: '4.99 kΩ', side: -1 });
  s.wire([[160, 290], [70, 290]]);
  // the wiper moves along the zigzag of the pot, which runs from y = 136 to y = 184
  const y = 184 - 48 * wiper.pos;
  s.wire([[196, y], [170, y]]);
  svgEl('path', { d: `M168,${y} l10,-6 l0,12 Z`, fill: INK }, svg);
  s.wire([[196, y], [196, 160], [300, 160]]);
  s.text(222, 150, 'V out');
  s.dot(160, 110); s.dot(160, 210);
  if (!$('noLoad').checked) {
    s.resistor(300, 160, 300, 290, { label: 'R L', value: formatOhms(wiper.load) });
    s.wire([[300, 290], [160, 290]]);
    s.dot(160, 290);
  } else {
    s.terminal(304, 160);
  }
  s.ground(70, 290);
}

// Recompute the outputs, redraw the schematic and the plot.
function updatePot() {
  const attached = !$('noLoad').checked;
  const free = model.potDivider(POT, wiper.pos);
  const loaded = model.potDivider(POT, wiper.pos, attached ? wiper.load : Infinity);
  const droop = free.vout - loaded.vout;
  $('potOut').innerHTML = [
    ['Above the wiper', formatOhms(free.upper, 4, true)],
    ['Below the wiper', formatOhms(free.lower, 4, true)],
    ['V<sub>out</sub>, no load', free.vout.toPrecision(4) + ' V'],
    ['V<sub>out</sub>, as wired', loaded.vout.toPrecision(4) + ' V'],
    ['Droop', `${formatEng(droop, 'V', 3)} (${(droop / free.vout * 100).toFixed(2)}%)`],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  drawPot();
  const series = [{ points: sample((p) => model.potDivider(POT, p / 100).vout, 0, 100, 100), color: '#6a6975', dash: '6 4', label: 'no load' }];
  if (attached) series.push({ points: sample((p) => model.potDivider(POT, p / 100, wiper.load).vout, 0, 100, 100), color: '#2a62a8', label: 'loaded' });
  plot($('potPlot'), {
    x: { min: 0, max: 100, label: 'wiper position (%)', eng: false }, y: { min: 0, max: 8, label: 'V out (V)' }, legend: 'br',
    series, marks: [{ x: wiper.pos * 100, y: loaded.vout }],
  });
}

// Create the wiper and load sliders.
function setUpPot() {
  let ready = false;
  slider($('potSliders'), { label: 'Wiper position', min: 0, max: 100, value: 50, step: 1,
    format: (v) => v.toFixed(0) + '%' }, (v) => { wiper.pos = v / 100; if (ready) updatePot(); });
  slider($('potSliders'), { label: 'Load R<sub>L</sub>', min: 100, max: 10e6, value: wiper.load, log: true,
    format: (v) => formatOhms(v) }, (v) => { wiper.load = Number(v.toPrecision(3)); if (ready) updatePot(); });
  ready = true;
  $('noLoad').addEventListener('change', updatePot);
  updatePot();
}

/* ───────── 8 · practice bench ───────── */

let benchMode = 'volt';
let kit = null;

// A value within `pct` percent of nominal.
function near(nominal, pct) {
  return nominal * (1 + (Math.random() * 2 - 1) * pct / 100);
}

// A random entry of a list.
function choose(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Draw a new set of parts for the current exercise.
function newKit() {
  const vNom = choose([5, 8, 10, 12]);
  if (benchMode === 'divider') {
    const [n1, n2] = choose([[4990, 4990], [10000, 4990], [2000, 4990], [6040, 3010], [1500, 2210], [8060, 2000]]);
    kit = { vNom, n1, n2, r1: near(n1, 0.9), r2: near(n2, 0.9), v: near(vNom, 0.3) };
  } else {
    const ref = choose([1000, 2210, 4990]);
    const unknown = choose([1500, 2740, 4750, 8250, 12100, 18200]);
    kit = { v: near(vNom, 0.3), ref: near(ref, 0.9), unknown: near(unknown, 0.9) };
  }
}

// Given values and wanted quantities of the current exercise. `shown` converts the truth to its unit.
function exercise() {
  const volts = (v) => v.toPrecision(4) + ' V';
  if (benchMode === 'volt') {
    return {
      given: [['R<sub>ref</sub> (ohmmeter)', formatOhms(kit.ref, 4, true)], ['V<sub>DC</sub>', volts(kit.v)],
        ['V across R<sub>ref</sub>', volts(kit.v * kit.ref / (kit.ref + kit.unknown))]],
      want: [{ key: 'rx', label: 'R<sub>unknown</sub>', unit: 'kΩ', value: kit.unknown / 1000, within: 0.3 }],
      note: 'A difference of a few hundredths of a percent comes from rounding the readings to four digits.',
    };
  }
  if (benchMode === 'amp') {
    return {
      given: [['V<sub>DC</sub>', volts(kit.v)], ['Ammeter in series', (kit.v / kit.unknown * 1000).toPrecision(4) + ' mA']],
      want: [{ key: 'rx', label: 'R<sub>unknown</sub>', unit: 'kΩ', value: kit.unknown / 1000, within: 0.3 }],
      note: 'The ammeter here has no burden. The explorer in section 2 shows what one does.',
    };
  }
  const bounds = model.dividerBounds(kit.v, kit.n1, kit.n2);
  return {
    given: [['R<sub>1</sub> nominal, 1%', formatOhms(kit.n1, 3, true)], ['R<sub>2</sub> nominal, 1%', formatOhms(kit.n2, 3, true)],
      ['R<sub>1</sub> (ohmmeter)', formatOhms(kit.r1, 4, true)], ['R<sub>2</sub> (ohmmeter)', formatOhms(kit.r2, 4, true)],
      ['V<sub>in</sub> (voltmeter)', volts(kit.v)]],
    want: [
      { key: 'lo', label: 'Lowest V<sub>out</sub> allowed', unit: 'V', value: bounds.min, within: 0.2 },
      { key: 'hi', label: 'Highest V<sub>out</sub> allowed', unit: 'V', value: bounds.max, within: 0.2 },
      { key: 'out', label: 'V<sub>out</sub> of these parts', unit: 'V', value: model.divider(kit.v, kit.r1, kit.r2), within: 0.2 },
      { key: 'i', label: 'Current I', unit: 'mA', value: kit.v / (kit.r1 + kit.r2) * 1000, within: 0.3 },
    ],
    note: 'Take the bounds from the nominal values and the measured V in; take the output and current from the measured resistances.',
  };
}

// The circuit of the current exercise.
function drawBenchSchematic() {
  const svg = $('benchSch');
  if (benchMode === 'divider') {
    drawDivider(svg, kit.vNom + ' V', formatOhms(kit.n1, 3, true), formatOhms(kit.n2, 3, true));
    return;
  }
  svg.textContent = '';
  const s = schematic(svg);
  s.vsource(70, 220, 70, 30, { label: 'V DC', side: -1, clear: 16 });
  if (benchMode === 'volt') {
    s.wire([[70, 30], [180, 30]]);
    s.resistor(180, 30, 180, 125, { label: 'R unknown', side: -1 });
    s.resistor(180, 125, 180, 220, { label: 'R ref', side: -1 });
    s.wire([[180, 220], [70, 220]]);
    s.wire([[180, 125], [260, 125]]);
    s.wire([[180, 220], [260, 220]]);
    s.meter(260, 125, 260, 220, 'V');
    s.dot(180, 125); s.dot(180, 220);
  } else {
    s.wire([[70, 30], [110, 30]]);
    s.meter(110, 30, 200, 30, 'A');
    s.wire([[200, 30], [240, 30]]);
    s.resistor(240, 30, 240, 220, { label: 'R unknown', side: -1 });
    s.wire([[240, 220], [70, 220]]);
  }
  s.ground(70, 220);
}

// Show the exercise with empty prediction boxes.
function drawBench() {
  const ex = exercise();
  drawBenchSchematic();
  $('given').innerHTML = ex.given.map(([k, v]) => `<tr><td>${k}</td><td><span class="meter">${v}</span></td></tr>`).join('');
  $('pred').innerHTML = '<tr><th>Quantity</th><th>Predicted</th><th>True</th><th></th></tr>' + ex.want.map((t) =>
    `<tr><td>${t.label}</td><td><input type="number" step="any" id="p_${t.key}" aria-label="predicted ${t.key} in ${t.unit}"> <span class="unit">${t.unit}</span></td>` +
    `<td id="m_${t.key}" class="num">· · ·</td><td id="r_${t.key}"></td></tr>`).join('');
  $('benchNote').textContent = ex.note;
}

// Connect the bench buttons.
function setUpBench() {
  for (const button of document.querySelectorAll('[data-bench]')) {
    button.addEventListener('click', () => {
      benchMode = button.dataset.bench;
      for (const b of document.querySelectorAll('[data-bench]')) b.className = b === button ? 'on' : '';
      newKit();
      drawBench();
    });
  }
  $('newKit').addEventListener('click', () => { newKit(); drawBench(); });
  $('checkBtn').addEventListener('click', () => {
    for (const t of exercise().want) {
      $('m_' + t.key).textContent = t.value.toPrecision(4) + ' ' + t.unit;
      markPrediction($('r_' + t.key), parseFloat($('p_' + t.key).value), t.value, t.within);
    }
  });
  newKit();
  drawBench();
}

/* ───────── 9 · self-check ───────── */

const QUESTIONS = [
  { q: 'Before you touch an ohmmeter to a resistor on your breadboard, you should',
    opts: ['leave the supply on so a current flows through the resistor', 'switch off the supply and lift the resistor out of the circuit', 'connect the ammeter in series first'], a: 1,
    why: 'The ohmmeter drives its own current. Other voltages disturb the reading and can damage the meter, and other parts left connected change the resistance it sees.' },
  { q: 'A voltmeter with 10 MΩ input resistance is connected across a 2.00 MΩ resistor. What resistance does the circuit now see between those two nodes?',
    opts: ['2.00 MΩ', '1.67 MΩ', '12.0 MΩ'], a: 1,
    why: 'The meter is in parallel with the resistor: (2 × 10) / (2 + 10) = 1.67 MΩ.' },
  { q: 'In a four-wire measurement, where do the two sense leads go?',
    opts: ['Onto the terminals of the resistor, inside the force clips', 'Onto the input jacks of the meter, next to the force leads', 'In series with the force leads'], a: 0,
    why: 'The voltmeter then sees only what is between its own clips: the resistor. Joined at the jacks, it would again include the force leads.' },
  { q: 'A 12 V supply feeds R1 = 2.00 kΩ (top) and R2 = 1.00 kΩ (to ground). What is the voltage across R2?',
    opts: ['4 V', '6 V', '8 V'], a: 0,
    why: '12 V × 1.00 / (2.00 + 1.00) = 4 V.' },
  { q: 'Which pair of real values gives the highest output from that divider, with 1% parts?',
    opts: ['R1 high and R2 high', 'R1 low and R2 high', 'R1 high and R2 low'], a: 1,
    why: 'The output rises with R2 and falls with R1. If both move up by the same percentage, the output does not change.' },
  { q: 'Two dividers have the same unloaded output: one is built from two 1 kΩ resistors, the other from two 100 kΩ resistors. The same 100 kΩ load is attached to each. Which output changes less?',
    opts: ['The 1 kΩ divider', 'The 100 kΩ divider', 'Both change equally'], a: 0,
    why: 'Its Thevenin resistance is much smaller than the load. The price is 100 times more current drawn from the supply.' },
  { q: 'A resistor marked 2.00 kΩ, 1% measures 2.030 kΩ. Which statement is right?',
    opts: ['It is within tolerance', 'It is 1.5% above nominal, outside tolerance', 'It is 1.5% below nominal'], a: 1,
    why: '(2.030 − 2.00) / 2.00 = +1.5%. The 1% range is 1.980 kΩ to 2.020 kΩ.' },
];

setUpLoading();
setUpKelvin();
setUpDesign();
setUpPot();
setUpBench();
selfCheck($('quiz'), QUESTIONS);
