// B EE 200 virtual bench: example circuits.
//
// CIRCUITS is a list of { key, title, group, note, drawing, gen?, scope?, show, hidden? }.
//   drawing  the editor's saved format (see netlist.js)
//   gen      argument of siggen.configure(), applied after siggen.reset()
//   scope    argument of scope.configure(), applied after scope.reset()
//   show     the instrument panels to bring forward: 'scope', 'siggen', 'dmm', 'psu'
//   hidden   starting circuits of the guides, left out of the examples menu
// Supply settings are not part of an example: the student sets them on the panel.
// circuitByKey(key) returns one entry.

import { SAMPLES } from './samples.js';

// One part of a drawing.
function part(id, type, x, y, extra = {}) {
  return { id, type, x, y, rot: 0, flip: false, ...extra };
}

// A complete saved drawing from parts and wires (each wire given as its points).
function drawing(parts, paths) {
  return { version: 1, parts, wires: paths.map((points) => ({ points })) };
}

// A copy of one of the editor's sample drawings, with some part values replaced.
function sample(key, values = {}) {
  const copy = JSON.parse(JSON.stringify(SAMPLES.find((s) => s.key === key).drawing));
  for (const p of copy.parts) if (values[p.id] !== undefined) p.value = values[p.id];
  const renamed = { '+12V': '+VCC', '-12V': '-VEE' };
  for (const p of copy.parts) if (renamed[p.name]) p.name = renamed[p.name];
  return copy;
}

// Supply CH1 on a series pair of resistors from the + terminal to ground.
function dividerDrawing(r1, r2, { leads = true, load = null } = {}) {
  const parts = [
    part('psu1', 'PSU1', 0, 4),
    part('R1', 'R', 8, 2, { rot: 90, value: r1 }),
    part('R2', 'R', 8, 6, { rot: 90, value: r2 }),
    part('GND1', 'GND', 4, 8),
  ];
  const paths = [[[0, 2], [0, 0], [8, 0]], [[0, 6], [0, 8], [8, 8]]];
  const leadX = load ? 20 : 13;
  if (load) {
    parts.push(part('R3', 'R', 15, 6, { rot: 90, value: load }));
    paths.push([[8, 4], [15, 4]], [[8, 8], [15, 8]]);
  }
  if (leads) {
    parts.push(part('dmmRed', 'DMMRED', leadX, 4, { rot: 90 }), part('dmmBlack', 'DMMBLK', leadX, 8, { rot: 90 }));
    paths.push([[load ? 15 : 8, 4], [leadX, 4]], [[load ? 15 : 8, 8], [leadX, 8]]);
  }
  return drawing(parts, paths);
}

// A supply and two resistors in one loop; the top wire is the one to break for a current reading.
const LOOP = drawing([
  part('psu1', 'PSU1', 0, 4),
  part('R1', 'R', 5, 0, { value: 470 }),
  part('R2', 'R', 13, 3, { rot: 90, value: 680 }),
  part('GND1', 'GND', 4, 8),
], [
  [[0, 2], [0, 0], [3, 0]],
  [[7, 0], [13, 0], [13, 1]],
  [[0, 6], [0, 8], [13, 8], [13, 5]],
]);

const BRIDGE = drawing([
  part('psu1', 'PSU1', 0, 4),
  part('R1', 'R', 7, 2, { rot: 90, value: 1200 }),
  part('R2', 'R', 7, 6, { rot: 90, value: 1800 }),
  part('R3', 'R', 17, 2, { rot: 90, value: 2700 }),
  part('R4', 'R', 17, 6, { rot: 90, value: 3900 }),
  part('GND1', 'GND', 3, 8),
  part('dmmRed', 'DMMRED', 10, 4, { rot: 90 }),
  part('dmmBlack', 'DMMBLK', 14, 4, { rot: 270 }),
], [
  [[0, 2], [0, 0], [17, 0]],
  [[0, 6], [0, 8], [17, 8]],
  [[7, 4], [10, 4]],
  [[14, 4], [17, 4]],
]);

const HIGHPASS = drawing([
  part('gen1', 'GEN1', 0, 2),
  part('C1', 'C', 5, 0, { value: 1.5e-8 }),
  part('R1', 'R', 10, 2, { rot: 90, value: 5600 }),
  part('GND1', 'GND', 10, 4),
  part('scope1', 'SCOPE1', 1, 0),
  part('scope2', 'SCOPE2', 13, 0),
], [
  [[0, 2], [0, 0], [3, 0]],
  [[7, 0], [13, 0]],
]);

// The two supply channels in series with the middle grounded, as in the amplifier samples.
const DUAL_PARTS = [
  part('psu1', 'PSU1', 2, 10), part('psu2', 'PSU2', 11, 10),
  part('LBL1', 'LABEL', 2, 8, { name: '+VCC' }), part('LBL2', 'LABEL', 11, 12, { name: '-VEE', rot: 180 }),
  part('GND2', 'GND', 7, 12),
];
const DUAL_WIRES = [[[2, 12], [7, 12]], [[7, 12], [7, 8], [11, 8]]];
const OPAMP_LABELS = [
  part('LBL3', 'LABEL', 12, -3, { name: '+VCC' }), part('LBL4', 'LABEL', 12, 3, { name: '-VEE', rot: 180 }),
];

const NONINVERTING = drawing([
  part('U1', 'OPAMP', 12, 0),
  part('R1', 'R', 6, -1, { value: 10000 }),
  part('R2', 'R', 12, -7, { value: 22000 }),
  part('gen1', 'GEN1', 5, 3), part('scope1', 'SCOPE1', 7, 1), part('scope2', 'SCOPE2', 18, 0),
  part('GND1', 'GND', 2, 1),
  ...OPAMP_LABELS, ...DUAL_PARTS,
], [
  [[2, 1], [2, -1], [4, -1]],
  [[8, -1], [9, -1]],
  [[5, 3], [5, 1], [9, 1]],
  [[9, -1], [9, -7], [10, -7]],
  [[14, -7], [16, -7], [16, 0]],
  [[15, 0], [18, 0]],
  ...DUAL_WIRES,
]);

const FOLLOWER = drawing([
  part('U1', 'OPAMP', 12, 0),
  part('R1', 'R', 17, 2, { rot: 90, value: 330 }),
  part('gen1', 'GEN1', 5, 3), part('scope1', 'SCOPE1', 7, 1), part('scope2', 'SCOPE2', 20, 0),
  part('GND1', 'GND', 17, 4),
  ...OPAMP_LABELS, ...DUAL_PARTS,
], [
  [[5, 3], [5, 1], [9, 1]],
  [[9, -1], [9, -5], [16, -5], [16, 0]],
  [[15, 0], [20, 0]],
  ...DUAL_WIRES,
]);

const CLIP_DIVIDER = drawing([
  part('gen1', 'GEN1', 0, 2),
  part('R1', 'R', 7, 2, { rot: 90, value: 4700 }),
  part('R2', 'R', 7, 6, { rot: 90, value: 2700 }),
  part('GND1', 'GND', 7, 8),
], [
  [[0, 2], [0, 0], [7, 0]],
  // a stub from the middle node, so that a probe has a clear place
  [[7, 4], [11, 4]],
]);

// A generator preset: CH1 on with the given waveform.
function gen(kind, freq, vpp) {
  return { ch: [{ on: true, kind, freq, vpp }] };
}

// A scope preset: time base, volts per division of the two channels, both on.
function view(tdiv, v1, v2) {
  return { tdiv, ch: [{ on: true, vdiv: v1, pos: 0 }, { on: true, vdiv: v2, pos: 0 }] };
}

export const CIRCUITS = [
  {
    key: 'divider', group: 'Direct current (DC)', title: 'Voltage divider', show: ['psu', 'dmm'],
    note: 'Set supply CH1, turn the output on, and read the voltage across R2.',
    drawing: dividerDrawing(3300, 6800),
  },
  {
    key: 'loaded', group: 'Direct current (DC)', title: 'Loaded voltage divider', show: ['psu', 'dmm'],
    note: 'R3 draws current from the divider. Delete R3 and compare the readings.',
    drawing: dividerDrawing(3300, 6800, { load: 4700 }),
  },
  {
    key: 'highdivider', group: 'Direct current (DC)', title: 'High-resistance divider', show: ['psu', 'dmm'],
    note: 'Megohm resistors: the meter input resistance of 10 MΩ changes the reading.',
    drawing: dividerDrawing(2.2e6, 3.3e6),
  },
  {
    key: 'loop', group: 'Direct current (DC)', title: 'Series loop', show: ['psu', 'dmm'],
    note: 'To measure current, delete the top wire and put the meter in its place, red lead in the mA jack.',
    drawing: LOOP,
  },
  {
    key: 'bridge', group: 'Direct current (DC)', title: 'Wheatstone bridge', show: ['psu', 'dmm'],
    note: 'The meter reads the difference between the midpoints. Find the R4 that makes it zero.',
    drawing: BRIDGE,
  },
  {
    key: 'rc', group: 'Alternating current and transients', title: 'RC low-pass', show: ['scope', 'siggen'],
    note: 'CH1 is the input, CH2 the capacitor. The cutoff frequency is near 1.88 kHz.',
    drawing: sample('rc', { R1: 1800, C1: 4.7e-8 }),
    gen: gen('sine', 1880, 2), scope: view(1e-4, 0.5, 0.5),
  },
  {
    key: 'highpass', group: 'Alternating current and transients', title: 'RC high-pass', show: ['scope', 'siggen'],
    note: 'CH2 is the resistor. The cutoff frequency is near 1.89 kHz.',
    drawing: HIGHPASS,
    gen: gen('sine', 1900, 2), scope: view(1e-4, 0.5, 0.5),
  },
  {
    key: 'step', group: 'Alternating current and transients', title: 'RC step response', show: ['scope', 'siggen'],
    note: 'A square wave charges and discharges the capacitor with the time constant RC.',
    drawing: sample('rc', { R1: 6800, C1: 2.2e-8 }),
    gen: gen('square', 300, 2), scope: view(1e-4, 0.5, 0.5),
  },
  {
    key: 'rlc', group: 'Alternating current and transients', title: 'Series RLC ringing', show: ['scope', 'siggen'],
    note: 'Each edge of the square wave starts a damped oscillation on the capacitor.',
    drawing: sample('rlc', { R1: 150, L1: 0.022, C1: 3.3e-8 }),
    gen: gen('square', 150, 2), scope: view(1e-4, 1, 1),
  },
  {
    key: 'inverting', group: 'Op amps', title: 'Inverting amplifier', show: ['psu', 'scope'],
    note: 'Set supply series tracking to 8 V and turn the output on before looking at the signal.',
    drawing: sample('inverting', { R1: 6800, R2: 33000 }),
    gen: gen('sine', 750, 0.6), scope: view(2e-4, 0.2, 1),
  },
  {
    key: 'noninverting', group: 'Op amps', title: 'Noninverting amplifier', show: ['psu', 'scope'],
    note: 'Gain 1 + R2/R1. Both supply channels are needed: use series tracking.',
    drawing: NONINVERTING,
    gen: gen('sine', 750, 0.6), scope: view(2e-4, 0.2, 0.5),
  },
  {
    key: 'follower', group: 'Op amps', title: 'Follower driving a load', show: ['psu', 'scope'],
    note: 'The output follows the input until the op amp reaches its 25 mA current limit.',
    drawing: FOLLOWER,
    gen: gen('sine', 750, 4), scope: view(2e-4, 1, 1),
  },
  {
    key: 'integrator', group: 'Op amps', title: 'Integrator', show: ['psu', 'scope'],
    note: 'A square wave in gives a triangle wave out. R2 keeps the output from drifting to a rail.',
    drawing: sample('integrator'),
    gen: gen('square', 1500, 2), scope: view(2e-4, 1, 1),
  },
  {
    key: 'clipdivider', group: 'Alternating current and transients', title: 'Two resistors and a generator',
    show: ['scope', 'siggen'], note: 'Try measuring the voltage across R1 with one probe and its ground clip.',
    drawing: CLIP_DIVIDER, gen: gen('sine', 600, 4),
  },
  {
    key: 'divider-bare', hidden: true, group: '', title: 'Divider for the guide', show: ['psu', 'dmm'],
    note: '', drawing: dividerDrawing(3300, 6800, { leads: false }),
  },
  {
    key: 'highdivider-bare', hidden: true, group: '', title: 'High-resistance divider for the guide', show: ['psu', 'dmm'],
    note: '', drawing: dividerDrawing(2.2e6, 3.3e6, { leads: false }),
  },
];

// The circuit with this key, or undefined.
export function circuitByKey(key) {
  return CIRCUITS.find((c) => c.key === key);
}
