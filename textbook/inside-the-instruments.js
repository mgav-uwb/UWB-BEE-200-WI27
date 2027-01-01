// B EE 200 course text, "Inside the Instruments": schematics, block diagrams and interactive figures.

import { $, svgEl, formatEng, slider } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';
import { plot, sample } from '../lib/plot.js';
import { drawScope, steps125 } from '../lib/scope.js';
import { initChapter } from '../lib/book.js';

const INK = '#26252e', BLUE = '#2a62a8', RED = '#b33366', GREY = '#9a9aa5', GREEN = '#217a4e';
const CH1 = '#f5d547', CH2 = '#4fd1e8';
const FONT = { 'font-size': 13, 'font-family': '"Source Sans 3", sans-serif', fill: INK };

/* ───────── small drawing helpers ───────── */

// A rectangle with one or two lines of centred text, for block diagrams.
function block(svg, x, y, w, h, lines, fill = '#eef4fc') {
  svgEl('rect', { x, y, width: w, height: h, rx: 7, fill, stroke: INK, 'stroke-width': 1.5 }, svg);
  lines.forEach((line, i) => {
    svgEl('text', { ...FONT, x: x + w / 2, y: y + h / 2 + 4 + (i - (lines.length - 1) / 2) * 16, 'text-anchor': 'middle' }, svg, line);
  });
}

// A dashed outline around a group of parts, with its name above the top left corner.
function outline(svg, x, y, w, h, name) {
  svgEl('rect', { x, y, width: w, height: h, rx: 8, fill: 'none', stroke: GREY, 'stroke-dasharray': '6 4' }, svg);
  svgEl('text', { ...FONT, fill: '#6a6975', x: x + 6, y: y - 5 }, svg, name);
}

// Write a list of [name, value] rows into a <dl class="readout">.
function readout(id, rows) {
  $(id).innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join('');
}

// Turn every "X_sub" in a drawing's labels into X with a lowered subscript.
function subscripts(svg) {
  for (const node of svg.querySelectorAll('text')) {
    const match = node.textContent.match(/^(.*?)_([A-Za-z0-9]+)(.*)$/);
    if (!match) continue;
    const [, head, sub, tail] = match;
    node.textContent = head;
    svgEl('tspan', { dy: 4, 'font-size': '75%' }, node, sub);
    if (tail) svgEl('tspan', { dy: -4 }, node, tail);
  }
}

/* ───────── schematics ───────── */

// Dual-slope converter: switch, integrator, comparator and counter.
function drawDualSchematic() {
  const svg = $('schDual');
  const s = schematic(svg);
  s.text(10, 64, 'V_in');
  s.wire([[48, 60], [70, 60]]);
  s.text(10, 134, '−V_ref');
  s.wire([[56, 130], [70, 130]]);
  s.terminal(74, 60);
  s.terminal(74, 130);
  s.terminal(106, 95);
  s.wire([[103, 92], [78, 63]]);
  s.text(112, 122, 'switch', 'middle');
  s.resistor(110, 95, 190, 95, { label: 'R', side: -1 });
  const a = s.opamp(284, 110);
  s.wire([[190, 95], a.minus]);
  s.wire([a.plus, [206, 125], [206, 150]]);
  s.ground(206, 150);
  s.wire([[196, 95], [196, 35], [200, 35]]);
  s.dot(196, 95);
  s.capacitor(200, 35, 296, 35, { label: 'C' });
  s.wire([[296, 35], [296, 110], [284, 110]]);
  s.dot(296, 110);
  s.wire([[296, 110], [310, 110]]);
  block(svg, 310, 88, 74, 44, ['zero', 'detector']);
  s.arrow(384, 110, 402, 110, { color: INK });
  block(svg, 404, 88, 60, 44, ['counter']);
  block(svg, 404, 170, 60, 34, ['clock']);
  s.arrow(434, 170, 434, 134, { color: INK });
  s.text(240, 178, 'integrator', 'middle', '#6a6975');
}

// The 10 megohm range divider with a tap selector.
function drawRangeSchematic() {
  const s = schematic($('schRange'));
  const values = ['9 MΩ', '900 kΩ', '90 kΩ', '9 kΩ', '1 kΩ'];
  const ranges = ['2000 V', '200 V', '20 V', '2 V', '200 mV'];
  s.terminal(90, 20);
  s.text(80, 24, 'V', 'end');
  s.wire([[94, 20], [120, 20]]);
  values.forEach((value, i) => {
    const top = 20 + 58 * i;
    s.resistor(120, top, 120, top + 58, { value, side: -1 });
    // the tap at the top of each resistor is one range
    s.dot(120, top);
    s.wire([[120, top], [175, top]]);
    s.terminal(179, top);
    s.text(190, top + 4, ranges[i]);
  });
  s.wire([[120, 310], [60, 310]]);
  s.ground(120, 310);
  s.terminal(56, 310);
  s.text(46, 314, 'COM', 'end');
  // the selector is shown on the 20 V range
  s.arrow(296, 136, 232, 136, { color: '#b8521c' });
  s.text(264, 124, 'selector', 'middle', '#b8521c');
  block($('schRange'), 296, 114, 80, 44, ['to ADC']);
}

// Ammeter in series with a source and a load.
function drawAmpsSchematic() {
  const svg = $('schAmps');
  const s = schematic(svg);
  s.vsource(40, 170, 40, 50, { label: 'source', side: -1 });
  svg.lastChild.setAttribute('x', 8);
  svg.lastChild.setAttribute('y', 190);
  svg.lastChild.setAttribute('text-anchor', 'start');
  s.wire([[40, 50], [100, 50]]);
  s.terminal(104, 50);
  s.wire([[108, 50], [120, 50]]);
  block(svg, 120, 38, 54, 24, ['fuse'], '#fff6ea');
  s.wire([[174, 50], [190, 50]]);
  s.resistor(190, 50, 290, 50, { label: 'shunt', side: -1 });
  s.wire([[290, 50], [316, 50]]);
  s.terminal(320, 50);
  s.wire([[324, 50], [390, 50]]);
  s.resistor(390, 50, 390, 170, { label: 'load', side: -1 });
  s.wire([[390, 170], [40, 170]]);
  s.wire([[190, 50], [190, 110], [224, 110]]);
  s.meter(224, 110, 256, 110, 'V');
  s.wire([[256, 110], [290, 110], [290, 50]]);
  s.dot(190, 50);
  s.dot(290, 50);
  outline(svg, 104, 26, 216, 110, 'meter on a current range');
}

// The burden example: source, ammeter, load.
function drawBurdenSchematic() {
  const s = schematic($('schBurden'));
  s.vsource(70, 140, 70, 40, { label: '3.3 V', side: -1 });
  s.wire([[70, 40], [90, 40]]);
  s.resistor(90, 40, 190, 40, { label: 'meter 5 Ω' });
  s.wire([[190, 40], [240, 40]]);
  s.resistor(240, 40, 240, 140, { label: '150 Ω' });
  s.wire([[240, 140], [70, 140]]);
}

// Ohmmeter: current source and voltmeter on the same two jacks.
function drawOhmsSchematic() {
  const svg = $('schOhms');
  const s = schematic(svg);
  s.isource(50, 140, 50, 40, { label: 'I_t', side: -1 });
  s.wire([[50, 40], [270, 40]]);
  s.meter(150, 40, 150, 140, 'V');
  s.resistor(270, 40, 270, 140, { label: 'R' });
  s.wire([[270, 140], [50, 140]]);
  s.dot(150, 40);
  s.dot(150, 140);
  s.terminal(210, 40);
  s.terminal(210, 140);
  outline(svg, 8, 24, 202, 132, 'meter');
}

// Linear regulator with its feedback divider and error amplifier.
function drawRegulatorSchematic() {
  const svg = $('schReg');
  const s = schematic(svg);
  s.terminal(24, 40);
  s.text(16, 24, 'unregulated input');
  s.wire([[28, 40], [150, 40]]);
  block(svg, 150, 20, 90, 40, ['pass', 'transistor'], '#fff6ea');
  s.wire([[240, 40], [420, 40]]);
  s.terminal(424, 40);
  s.text(424, 25, 'V_o', 'middle');
  s.resistor(350, 40, 350, 130, { label: 'R_a' });
  s.resistor(350, 130, 350, 220, { label: 'R_b' });
  s.ground(350, 220);
  s.dot(350, 40);
  s.dot(350, 130);
  // error amplifier, drawn facing left toward the pass element
  const tri = { stroke: INK, 'stroke-width': 2, fill: '#fff' };
  svgEl('path', { ...tri, d: 'M250,115 L195,145 L250,175 Z' }, svg);
  s.text(238, 134, '−', 'middle');
  s.text(238, 166, '+', 'middle');
  s.wire([[350, 130], [250, 130]]);
  s.wire([[250, 160], [290, 160], [290, 180]]);
  s.vsource(290, 220, 290, 180, {});
  s.text(266, 205, 'V_ref', 'end');
  s.ground(290, 220);
  s.wire([[195, 145], [195, 60]]);
  s.arrow(195, 90, 195, 64, { color: '#b8521c' });
  s.text(185, 102, 'control', 'end', '#b8521c');
  s.text(222, 196, 'error amplifier', 'end', '#6a6975');
  s.terminal(424, 220);
  s.wire([[350, 220], [420, 220]]);
}

// Two channels stacked to give +12 V and -12 V.
function drawDualSupply() {
  const s = schematic($('schDualPs'));
  s.vsource(90, 110, 90, 30, { label: 'CH1', value: '12 V', side: -1 });
  s.vsource(90, 190, 90, 110, { label: 'CH2', value: '12 V', side: -1 });
  s.wire([[90, 30], [220, 30]]);
  s.terminal(224, 30);
  s.text(236, 34, '+12 V');
  s.dot(90, 110);
  s.wire([[90, 110], [220, 110]]);
  s.terminal(224, 110);
  s.text(236, 105, 'common (0 V)');
  s.ground(180, 110);
  s.dot(180, 110);
  s.wire([[90, 190], [220, 190]]);
  s.terminal(224, 190);
  s.text(236, 194, '−12 V');
}

// Direct digital synthesis block diagram.
function drawDdsBlocks() {
  const svg = $('blkDds');
  const s = schematic(svg);
  block(svg, 10, 30, 130, 50, ['phase', 'accumulator']);
  block(svg, 180, 30, 110, 50, ['lookup table']);
  block(svg, 330, 30, 120, 50, ['DAC']);
  block(svg, 330, 125, 120, 50, ['low-pass filter']);
  block(svg, 180, 125, 110, 50, ['amplifier']);
  s.arrow(140, 55, 178, 55, { color: INK });
  s.arrow(290, 55, 328, 55, { color: INK });
  s.arrow(390, 80, 390, 123, { color: INK });
  s.arrow(330, 150, 292, 150, { color: INK });
  s.wire([[180, 150], [150, 150]]);
  s.resistor(150, 150, 60, 150, { label: '50 Ω', side: -1 });
  s.wire([[60, 150], [40, 150]]);
  s.terminal(36, 150);
  s.text(36, 172, 'output', 'middle');
  s.arrow(75, 8, 75, 28, { color: INK });
  s.text(85, 18, 'tuning word M, clock f_c');
}

// Oscilloscope block diagram.
function drawScopeBlocks() {
  const svg = $('blkScope');
  const s = schematic(svg);
  block(svg, 10, 30, 110, 50, ['attenuator']);
  block(svg, 160, 30, 110, 50, ['amplifier']);
  block(svg, 310, 30, 140, 50, ['sampling ADC']);
  block(svg, 310, 130, 140, 50, ['memory']);
  block(svg, 160, 130, 110, 50, ['trigger'], '#fff6ea');
  block(svg, 10, 130, 110, 50, ['display']);
  s.text(12, 16, 'input');
  s.arrow(55, 6, 55, 28, { color: INK });
  s.arrow(120, 55, 158, 55, { color: INK });
  s.arrow(270, 55, 308, 55, { color: INK });
  s.arrow(380, 80, 380, 128, { color: INK });
  s.dot(290, 55);
  s.wire([[290, 55], [290, 105], [215, 105]]);
  s.arrow(215, 105, 215, 128, { color: INK });
  s.arrow(270, 155, 308, 155, { color: '#b8521c' });
  // the stored record goes to the display underneath the trigger block
  s.wire([[380, 180], [380, 192], [65, 192]]);
  s.arrow(65, 192, 65, 182, { color: INK });
}

// Equivalent circuit of a 10x probe on the scope input.
function drawProbeSchematic() {
  const svg = $('schProbe10');
  const s = schematic(svg);
  s.terminal(30, 50);
  s.text(30, 32, 'tip', 'middle');
  s.wire([[34, 50], [80, 50]]);
  s.resistor(80, 50, 180, 50, { label: 'R_1 = 9 MΩ', side: -1 });
  s.wire([[80, 50], [80, 20]]);
  s.capacitor(80, 20, 180, 20, {});
  s.text(192, 24, 'C_1');
  s.wire([[180, 20], [180, 50]]);
  s.dot(80, 50);
  s.dot(180, 50);
  s.wire([[180, 50], [350, 50]]);
  s.resistor(240, 50, 240, 170, { label: 'R_2', value: '1 MΩ', side: -1 });
  s.capacitor(310, 50, 310, 170, { label: 'C_2' });
  s.dot(240, 50);
  s.dot(310, 50);
  s.terminal(354, 50);
  s.text(354, 32, 'to amplifier', 'middle');
  s.wire([[34, 170], [350, 170]]);
  s.terminal(30, 170);
  s.text(30, 192, 'ground clip', 'middle');
  s.ground(240, 170);
  s.dot(240, 170);
}

// A Thevenin source loaded by a probe.
function drawProbeLoadSchematic() {
  const s = schematic($('schLoad'));
  s.acsource(70, 150, 70, 40, { label: 'V_Th', side: -1 });
  s.resistor(70, 40, 175, 40, { label: '47 kΩ' });
  s.wire([[175, 40], [290, 40]]);
  s.resistor(210, 40, 210, 150, { label: 'R_probe', side: -1 });
  s.capacitor(280, 40, 280, 150, { label: 'C' });
  s.dot(210, 40);
  s.dot(280, 40);
  s.wire([[70, 150], [280, 150]]);
  s.dot(210, 150);
  s.ground(210, 150);
}

// The generator example.
function drawGeneratorSchematic() {
  const s = schematic($('schGen'));
  s.acsource(76, 140, 76, 40, { label: '4 Vpp', side: -1 });
  svgEl('rect', { x: 2, y: 14, width: 184, height: 150, rx: 8, fill: 'none', stroke: GREY, 'stroke-dasharray': '6 4' }, $('schGen'));
  s.wire([[76, 40], [84, 40]]);
  s.resistor(84, 40, 170, 40, { label: '50 Ω' });
  s.wire([[170, 40], [250, 40]]);
  s.resistor(250, 40, 250, 140, { label: '1 kΩ' });
  s.wire([[250, 140], [76, 140]]);
  s.ground(150, 140);
}

// The ground clip that shorts R2.
function drawGroundSchematic() {
  const svg = $('schGnd');
  const s = schematic(svg);
  s.acsource(60, 170, 60, 50, {});
  s.text(10, 44, 'generator');
  s.wire([[60, 50], [120, 50]]);
  s.resistor(120, 50, 220, 50, { label: 'R_1', side: -1 });
  s.wire([[220, 50], [250, 50]]);
  s.resistor(250, 50, 250, 170, { label: 'R_2', side: -1 });
  s.wire([[250, 170], [60, 170]]);
  s.ground(150, 170);
  s.dot(150, 170);
  s.dot(250, 50);
  s.dot(120, 50);
  block(svg, 360, 78, 90, 56, ['scope', 'channel 1']);
  // probe tip to the left end of R1, over the top
  s.wire([[120, 50], [120, 20], [405, 20], [405, 78]]);
  s.text(300, 14, 'tip', 'middle');
  // ground clip on the junction of R1 and R2
  s.wire([[250, 50], [320, 50], [320, 106], [360, 106]]);
  s.text(328, 44, 'ground clip');
  s.wire([[405, 134], [405, 170]]);
  s.ground(405, 170);
  s.text(405, 214, 'earth (power cord)', 'middle');
  // the unintended path: junction, clip, scope chassis, earth, generator ground
  svgEl('path', { d: 'M257,57 L313,57 L313,113 L397,113 L397,196 L157,196 L157,177 L242,177', fill: 'none', stroke: RED, 'stroke-width': 2.2, 'stroke-dasharray': '6 4' }, svg);
}

/* ───────── dual-slope converter ───────── */

const DS = { vref: 5, t1: 0.1, clock: 1e6, tau: 0.1, vin: 3.2, rcErr: 0, progress: 1, frame: 0 };

// Counts, times and peak height of one conversion at the present settings.
function dualSlope() {
  const n1 = Math.round(DS.t1 * DS.clock);
  const n2 = Math.round(n1 * DS.vin / DS.vref);
  const t2 = n2 / DS.clock;
  const tau = DS.tau * (1 + DS.rcErr / 100);
  return { n1, n2, t2, tau, peak: DS.vin * DS.t1 / tau };
}

// Draw the two ramps up to the animated fraction DS.progress of the conversion.
function drawDual() {
  const d = dualSlope();
  const total = DS.t1 + d.t2;
  const tNow = DS.progress * total;
  const ramp = (t) => (t <= DS.t1 ? DS.vin * t / d.tau : Math.max(0, d.peak - DS.vref * (t - DS.t1) / d.tau));
  const points = [[0, 0]];
  if (tNow > DS.t1) points.push([DS.t1 * 1000, d.peak]);
  points.push([tNow * 1000, ramp(tNow)]);
  plot($('dsPlot'), {
    x: { min: 0, max: 220, label: 'time (ms)', eng: false },
    y: { min: 0, max: 7, label: '−(integrator output) (V)' },
    series: [{ points, color: BLUE, width: 2.6 }],
    vlines: [{ x: DS.t1 * 1000, color: GREY, label: 'T1' }, { x: total * 1000, color: '#b8521c', label: 'end' }],
    marks: [{ x: tNow * 1000, y: ramp(tNow) }],
  });
  const counted = tNow > DS.t1 ? Math.round((tNow - DS.t1) * DS.clock) : 0;
  readout('dsOut', [
    ['Phase', DS.progress >= 1 ? 'done' : tNow <= DS.t1 ? 'charging from the input' : 'discharging with the reference'],
    ['N₁ (fixed)', d.n1.toLocaleString('en-US')],
    ['Counter, discharge', Math.min(counted, d.n2).toLocaleString('en-US')],
    ['T₂ = N₂ / clock', (d.t2 * 1000).toFixed(3) + ' ms'],
    ['Reading V<sub>ref</sub> N₂ / N₁', DS.progress >= 1 ? (DS.vref * d.n2 / d.n1).toFixed(4) + ' V' : '...'],
  ]);
}

// Play one conversion over a few seconds of screen time.
function runDual() {
  cancelAnimationFrame(DS.frame);
  const duration = 3000;
  let start = null;
  function tick(now) {
    if (start === null) start = now;
    DS.progress = Math.min(1, (now - start) / duration);
    drawDual();
    if (DS.progress < 1) DS.frame = requestAnimationFrame(tick);
  }
  DS.frame = requestAnimationFrame(tick);
}

// Stop any animation and show the complete conversion.
function showWholeDual() {
  cancelAnimationFrame(DS.frame);
  DS.progress = 1;
  drawDual();
}

function buildDual() {
  slider($('dsSliders'), { label: 'Input V<sub>in</sub>', min: 0, max: 5, value: DS.vin, step: 0.01, format: (v) => v.toFixed(2) + ' V' },
    (v) => { DS.vin = v; showWholeDual(); });
  slider($('dsSliders'), { label: 'Error in RC', min: -20, max: 20, value: 0, step: 1, format: (v) => v.toFixed(0) + ' %' },
    (v) => { DS.rcErr = v; showWholeDual(); });
  $('dsRun').addEventListener('click', runDual);
}

/* ───────── line-noise rejection ───────── */

const NR = { t1: 0.1, f: 60, amp: 0.1 };

// Largest fraction of a sinusoid of frequency f that survives an average over t1.
function survives(f, t1) {
  const x = Math.PI * f * t1;
  return x === 0 ? 1 : Math.abs(Math.sin(x) / x);
}

function drawRejection() {
  const left = survives(NR.f, NR.t1);
  plot($('nrPlot'), {
    x: { min: 0, max: 200, label: 'interference frequency (Hz)', eng: false },
    y: { min: 0, max: 1, label: 'fraction in the reading' },
    series: [{ points: sample((f) => survives(f, NR.t1), 0, 200, 2000), color: BLUE }],
    vlines: [{ x: NR.f, color: '#b8521c', label: NR.f.toFixed(0) + ' Hz' }],
    marks: [{ x: NR.f, y: left }],
  });
  const error = NR.amp * left;
  readout('nrOut', [
    ['Cycles in T₁', (NR.f * NR.t1).toFixed(2)],
    ['Largest error from 100 mV', error < 5e-7 ? 'zero' : formatEng(error, 'V')],
  ]);
}

function buildRejection() {
  const holder = $('nrSliders');
  slider(holder, { label: 'Integration T<sub>1</sub>', min: 1, max: 200, value: 100, step: 0.1, format: (v) => v.toFixed(1) + ' ms' },
    (v) => { NR.t1 = v / 1000; drawRejection(); });
  slider(holder, { label: 'Interference f', min: 10, max: 200, value: 60, step: 1, format: (v) => v.toFixed(0) + ' Hz' },
    (v) => { NR.f = v; drawRejection(); });
}

/* ───────── AC converters ───────── */

const AC = { peak: 2, offset: 0 };
const SHAPE_FACTOR = Math.PI / (2 * Math.SQRT2);
const DUTY = 0.1;

// One period (phase p in [0, 1)) of each waveform, before offset, with peak value 1.
const SHAPES = {
  sine: (p) => Math.sin(2 * Math.PI * p),
  square: (p) => (p < 0.5 ? 1 : -1),
  triangle: (p) => (p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4),
  pulse: (p) => (p < DUTY ? 1 : 0),
};

// Mean, AC RMS and rectified average of the selected waveform, computed from samples of one period.
function acValues(name) {
  const n = 20000;
  const values = [];
  for (let i = 0; i < n; i++) values.push(AC.peak * SHAPES[name]((i + 0.5) / n));
  const shapeMean = values.reduce((a, v) => a + v, 0) / n;
  let square = 0, rectified = 0;
  for (const v of values) {
    square += (v - shapeMean) ** 2 / n;
    rectified += Math.abs(v - shapeMean) / n;
  }
  const dc = shapeMean + AC.offset;
  return { shapeMean, dc, rms: Math.sqrt(square), average: SHAPE_FACTOR * rectified, rectified };
}

function drawAc() {
  const name = $('acShape').value;
  const r = acValues(name);
  const input = (x) => AC.peak * SHAPES[name](x % 1) + AC.offset;
  const rectified = (x) => Math.abs(AC.peak * SHAPES[name](x % 1) - r.shapeMean);
  plot($('acPlot'), {
    x: { min: 0, max: 2, label: 'time (periods)', eng: false },
    y: { min: -6, max: 8, label: 'voltage (V)' },
    legend: 'tr',
    series: [
      { points: sample(input, 0, 1.9999, 800), color: BLUE, label: 'input' },
      { points: sample(rectified, 0, 1.9999, 800), color: '#b8521c', dash: '5 3', width: 1.8, label: '|AC part|' },
      { points: [[0, r.rectified], [2, r.rectified]], color: GREEN, width: 1.8, label: 'average of |AC part|' },
    ],
  });
  readout('acOut', [
    ['True RMS meter (AC)', r.rms.toFixed(3) + ' V'],
    ['Average-responding meter', r.average.toFixed(3) + ' V'],
    ['Its error', ((r.average - r.rms) / r.rms * 100).toFixed(1) + ' %'],
    ['DC value (DC range)', r.dc.toFixed(3) + ' V'],
    ['RMS of the whole signal', Math.hypot(r.dc, r.rms).toFixed(3) + ' V'],
  ]);
}

function buildAc() {
  slider($('acSliders'), { label: 'Peak', min: 0.5, max: 4, value: 2, step: 0.1, format: (v) => v.toFixed(1) + ' V' },
    (v) => { AC.peak = v; drawAc(); });
  slider($('acSliders'), { label: 'DC offset', min: -2, max: 2, value: 0, step: 0.1, format: (v) => v.toFixed(1) + ' V' },
    (v) => { AC.offset = v; drawAc(); });
  $('acShape').addEventListener('change', drawAc);
}

/* ───────── constant voltage and constant current ───────── */

const CV = { vs: 12, is: 0.1, rl: 470 };

function drawSupply() {
  const cross = CV.vs / CV.is;
  const constantVoltage = CV.rl >= cross;
  const v = constantVoltage ? CV.vs : CV.is * CV.rl;
  const i = constantVoltage ? CV.vs / CV.rl : CV.is;
  const iMax = 1.3 * CV.is, vMax = 1.3 * CV.vs;
  plot($('cvPlot'), {
    x: { min: 0, max: iMax, label: 'output current (A)' },
    y: { min: 0, max: vMax, label: 'output voltage (V)' },
    legend: 'tr',
    series: [
      { points: [[0, CV.vs], [CV.is, CV.vs], [CV.is, 0]], color: BLUE, width: 3, label: 'supply limit' },
      { points: sample((x) => x * CV.rl, 0, iMax, 400), color: '#b8521c', dash: '6 4', label: 'load' },
    ],
    marks: [{ x: i, y: v }],
  });
  readout('cvOut', [
    ['Mode', constantVoltage ? 'CV (constant voltage)' : 'CC (constant current)'],
    ['Output voltage', formatEng(v, 'V', 3)],
    ['Output current', formatEng(i, 'A', 3)],
    ['Crossover R<sub>x</sub> = V<sub>s</sub> / I<sub>s</sub>', formatEng(cross, 'Ω', 3)],
    ['Power into the load', formatEng(v * i, 'W', 3)],
  ]);
}

function buildSupply() {
  const holder = $('cvSliders');
  slider(holder, { label: 'Voltage setting', min: 1, max: 24, value: CV.vs, step: 0.5, format: (v) => v.toFixed(1) + ' V' },
    (v) => { CV.vs = v; drawSupply(); });
  slider(holder, { label: 'Current limit', min: 0.01, max: 1, value: CV.is, step: 0.01, format: (v) => formatEng(v, 'A') },
    (v) => { CV.is = v; drawSupply(); });
  slider(holder, { label: 'Load R<sub>L</sub>', min: 1, max: 10000, value: CV.rl, log: true, step: 0.005, format: (v) => formatEng(v, 'Ω') },
    (v) => { CV.rl = v; drawSupply(); });
}

/* ───────── direct digital synthesis ───────── */

const DDS = { m: 12, ticks: 0, clock: 256000, bits: 8, addressBits: 4 };
const DDS_TABLE = Array.from({ length: 16 }, (_, a) => Math.round(127.5 + 127.5 * Math.sin(2 * Math.PI * a / 16)));
const DDS_SHOWN = 64;

// Accumulator value, table address and DAC code after n clock ticks.
function ddsState(n) {
  const size = 2 ** DDS.bits;
  const acc = (n * DDS.m) % size;
  const address = Math.floor(acc / 2 ** (DDS.bits - DDS.addressBits));
  return { acc, address, code: DDS_TABLE[address] };
}

function drawDds() {
  // the window holds 64 ticks and jumps forward when the stepper leaves it
  const first = Math.floor(DDS.ticks / DDS_SHOWN) * DDS_SHOWN;
  const last = DDS.ticks - first;
  const stair = [];
  for (let n = 0; n <= last; n++) {
    const code = ddsState(first + n).code;
    stair.push([first + n, code], [first + n + 1, code]);
  }
  const ideal = (x) => 127.5 + 127.5 * Math.sin(2 * Math.PI * DDS.m * x / 2 ** DDS.bits);
  const series = [{ points: stair, color: BLUE, label: 'DAC output' }];
  if ($('ddsFilter').checked) {
    series.push({ points: sample(ideal, first, first + DDS_SHOWN, 600), color: '#b8521c', dash: '5 3', width: 1.6, label: 'filtered (ideal)' });
  }
  const now = ddsState(DDS.ticks);
  plot($('ddsPlot'), {
    x: { min: first, max: first + DDS_SHOWN, label: 'clock tick', eng: false },
    y: { min: 0, max: 360, label: 'DAC code' },
    series,
    marks: [{ x: DDS.ticks + 0.5, y: now.code }],
  });
  readout('ddsOut', [
    ['Clock tick n', String(DDS.ticks)],
    ['Accumulator (n M mod 256)', `${now.acc} = ${now.acc.toString(2).padStart(8, '0')}`],
    ['Table address (top 4 bits)', String(now.address)],
    ['DAC code', String(now.code)],
    ['f<sub>out</sub> = M f<sub>c</sub> / 256', formatEng(DDS.m * DDS.clock / 2 ** DDS.bits, 'Hz', 4)],
  ]);
}

// Advance the synthesizer by n clock ticks.
function stepDds(n) {
  DDS.ticks += n;
  drawDds();
}

function buildDds() {
  slider($('ddsSliders'), { label: 'Tuning word M', min: 1, max: 64, value: DDS.m, step: 1, format: (v) => v.toFixed(0) },
    (v) => { DDS.m = Math.round(v); DDS.ticks = 31; drawDds(); });
  $('ddsStep').addEventListener('click', () => stepDds(1));
  $('ddsCycle').addEventListener('click', () => stepDds(16));
  $('ddsReset').addEventListener('click', () => { DDS.ticks = 0; drawDds(); });
  $('ddsFilter').addEventListener('change', drawDds);
}

/* ───────── aliasing ───────── */

const AL = { f: 9000, fs: 10000, phase: 0.6 };
const AL_SAMPLES = 24;

// The apparent frequency, signed: negative when the alias runs "backwards" in phase.
function aliasOf(f, fs) {
  return f - Math.round(f / fs) * fs;
}

function drawAlias() {
  const span = AL_SAMPLES / AL.fs;
  const fa = aliasOf(AL.f, AL.fs);
  const truth = (t) => Math.sin(2 * Math.PI * AL.f * t * 1e-3 + AL.phase);
  const apparent = (t) => Math.sin(2 * Math.PI * fa * t * 1e-3 + AL.phase);
  const marks = [];
  for (let n = 0; n <= AL_SAMPLES; n++) {
    const t = n / AL.fs * 1000;
    marks.push({ x: t, y: truth(t), color: INK });
  }
  const series = [{ points: sample(truth, 0, span * 1000, 4000), color: '#b4b3bd', width: 1.2 }];
  // exactly half the sample rate has no single apparent sine: the samples only alternate
  const atLimit = Math.abs(Math.abs(fa) - AL.fs / 2) < 0.5;
  if (!atLimit) series.push({ points: sample(apparent, 0, span * 1000, 1200), color: RED, dash: '6 4', width: 2 });
  plot($('alPlot'), {
    x: { min: 0, max: span * 1000, label: 'time (ms)', eng: false },
    y: { min: -1.4, max: 1.4, label: 'voltage (V)' },
    series, marks,
  });
  readout('alOut', [
    ['Signal f', formatEng(AL.f, 'Hz', 3)],
    ['Nyquist frequency f<sub>s</sub> / 2', formatEng(AL.fs / 2, 'Hz', 3)],
    ['Apparent frequency', formatEng(Math.abs(fa), 'Hz', 3)],
    ['Verdict', atLimit ? 'exactly half the sample rate: amplitude depends on phase' :
      AL.f < AL.fs / 2 ? '<span class="ok">represented correctly</span>' : '<span class="no">alias</span>'],
  ]);
}

function buildAlias() {
  const holder = $('alSliders');
  slider(holder, { label: 'Signal f', min: 500, max: 40000, value: AL.f, step: 100, format: (v) => formatEng(v, 'Hz') },
    (v) => { AL.f = v; drawAlias(); });
  slider(holder, { label: 'Sample rate f<sub>s</sub>', min: 5000, max: 50000, value: AL.fs, step: 500, format: (v) => formatEng(v, 'Sa/s') },
    (v) => { AL.fs = v; drawAlias(); });
}

/* ───────── 8-bit quantization ───────── */

const QZ = { vpp: 0.2 };

// The voltage an 8-bit converter spanning eight divisions reports for v, clipped at its ends.
function quantize(v, vdiv) {
  const step = 8 * vdiv / 256;
  const code = Math.max(-128, Math.min(127, Math.round(v / step)));
  return code * step;
}

function drawQuantized() {
  const vdiv = Number($('qzVdiv').value);
  const signal = (t) => QZ.vpp / 2 * Math.sin(2 * Math.PI * 1000 * t);
  drawScope($('qzScope'), {
    tdiv: 200e-6, t0: 0,
    channels: [{ fn: (t) => quantize(signal(t), vdiv), vdiv, color: CH2, label: 'CH1' }],
  });
  const step = 8 * vdiv / 256;
  const clipped = QZ.vpp > 8 * vdiv;
  const covered = Math.min(QZ.vpp / step, 255);
  readout('qzOut', [
    ['Step ΔV', formatEng(step, 'V', 4)],
    ['Steps across the signal', covered.toFixed(1)],
    ['One step, % of peak-to-peak', (100 * step / QZ.vpp).toFixed(1) + ' %'],
    ['Screen height used', Math.min(100, 100 * QZ.vpp / (8 * vdiv)).toFixed(0) + ' %' + (clipped ? ' <span class="no">clipped</span>' : '')],
  ]);
}

function buildQuantized() {
  for (const v of steps125(0.01, 2)) {
    const option = document.createElement('option');
    option.value = v;
    option.textContent = formatEng(v, 'V') + '/div';
    if (v === 1) option.selected = true;
    $('qzVdiv').appendChild(option);
  }
  $('qzVdiv').addEventListener('change', drawQuantized);
  slider($('qzSliders'), { label: 'Signal, peak-to-peak', min: 0.05, max: 4, value: QZ.vpp, log: true, step: 0.005, format: (v) => formatEng(v, 'V', 2) },
    (v) => { QZ.vpp = v; drawQuantized(); });
}

/* ───────── probe compensation ───────── */

const PROBE = { r1: 9e6, r2: 1e6, c2: 108e-12, c1: 18e-12, amp: 1.5, period: 1e-3 };

// Tip-to-scope response of the two RC pairs: gains just after an edge and long after it, and the time constant.
function probeModel() {
  const dc = PROBE.r2 / (PROBE.r1 + PROBE.r2);
  const fast = PROBE.c1 / (PROBE.c1 + PROBE.c2);
  const tau = PROBE.r1 * PROBE.r2 / (PROBE.r1 + PROBE.r2) * (PROBE.c1 + PROBE.c2);
  return { dc, fast, tau };
}

// The square wave at the probe tip: +amp in the first half of each period.
function tipVoltage(t) {
  const p = ((t % PROBE.period) + PROBE.period) % PROBE.period;
  return p < PROBE.period / 2 ? PROBE.amp : -PROBE.amp;
}

// Periodic steady state at the scope input, multiplied by 10 as the scope's probe setting does.
function displayed(t) {
  const m = probeModel();
  const half = PROBE.period / 2;
  const p = ((t % PROBE.period) + PROBE.period) % PROBE.period;
  const sign = p < half ? 1 : -1;
  const since = p % half;
  // the capacitor-resistor state x is a first-order low-pass of the input; x0 is its size at each edge
  const d = Math.exp(-half / m.tau);
  const x0 = PROBE.amp * (1 - d) / (1 + d);
  const x = PROBE.amp - (PROBE.amp + x0) * Math.exp(-since / m.tau);
  return 10 * sign * (m.fast * PROBE.amp + (m.dc - m.fast) * x);
}

function drawProbeScope() {
  const m = probeModel();
  drawScope($('cpScope'), {
    tdiv: 200e-6, t0: -400e-6,
    channels: [
      { fn: tipVoltage, vdiv: 1, color: CH1, label: 'tip' },
      { fn: displayed, vdiv: 1, color: CH2, label: 'through 10×' },
    ],
  });
  const ideal = PROBE.c2 * PROBE.r2 / PROBE.r1;
  const ratio = PROBE.c1 / ideal;
  const verdict = Math.abs(ratio - 1) < 0.015 ? '<span class="ok">compensated</span>' :
    ratio > 1 ? '<span class="no">over-compensated</span>' : '<span class="no">under-compensated</span>';
  readout('cpOut', [
    ['Just after a rising edge', displayed(1e-12).toFixed(2) + ' V'],
    ['End of the half period', displayed(PROBE.period / 2 - 1e-9).toFixed(2) + ' V'],
    ['τ = (R1‖R2)(C1 + C2)', formatEng(m.tau, 's', 3)],
    ['C1 that compensates', formatEng(ideal, 'F', 3)],
    ['State', verdict],
  ]);
}

function buildProbe() {
  slider($('cpSliders'), { label: 'Trimmer C1', min: 5, max: 24, value: PROBE.c1 * 1e12, step: 0.1, format: (v) => v.toFixed(1) + ' pF' },
    (v) => { PROBE.c1 = v * 1e-12; drawProbeScope(); });
}

/* ───────── trigger figure ───────── */

// Five acquisitions of one sine, triggered (aligned) and free running (shifted).
function drawTriggerFigure() {
  const level = 0.4;
  const crossing = Math.asin(level);
  const aligned = (x) => Math.sin(2 * Math.PI * x + crossing) + 2;
  const series = [];
  [0.13, 0.31, 0.52, 0.71, 0.9].forEach((shift) => {
    series.push({ points: sample((x) => Math.sin(2 * Math.PI * (x + shift)) - 0.8, 0, 2, 300), color: GREY, width: 1.2 });
  });
  for (let i = 0; i < 5; i++) series.push({ points: sample(aligned, 0, 2, 300), color: BLUE });
  plot($('figTrig'), {
    x: { min: 0, max: 2, label: 'time from start of acquisition (periods)', eng: false },
    y: { min: -2, max: 3.6, label: 'displayed traces (V)' },
    series,
    hlines: [{ y: level + 2, color: '#b8521c', label: 'trigger level' }],
    marks: [{ x: 0, y: level + 2 }],
  });
}

/* ───────── build the page ───────── */

// On a narrow screen the plots get a narrower drawing area, so their lettering is not shrunk as much.
if (window.matchMedia('(max-width:560px)').matches) {
  for (const svg of document.querySelectorAll('svg.graph')) {
    const height = svg.getAttribute('viewBox').split(' ')[3];
    svg.setAttribute('viewBox', `0 0 330 ${height}`);
  }
}

drawDualSchematic();
drawRangeSchematic();
drawAmpsSchematic();
drawBurdenSchematic();
drawOhmsSchematic();
drawRegulatorSchematic();
drawDualSupply();
drawDdsBlocks();
drawGeneratorSchematic();
drawScopeBlocks();
drawProbeSchematic();
drawProbeLoadSchematic();
drawGroundSchematic();
drawTriggerFigure();
document.querySelectorAll('svg.sch').forEach(subscripts);

buildDual();
buildRejection();
buildAc();
buildSupply();
buildDds();
buildAlias();
buildQuantized();
buildProbe();

initChapter('inside-the-instruments');
