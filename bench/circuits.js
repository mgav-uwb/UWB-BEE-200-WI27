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

// Layout of every op amp example: the two supply channels stacked at the far left with the ground at
// their middle and the rails named by net labels; the signal runs left to right, from the generator and
// the CH1 probe to the CH2 probe; the feedback path goes over the top of the op amp.
// dualParts(x) and dualWires(x) put the stack at column x (the input side of some circuits needs more room).
function dualParts(x) {
  return [
    part('psu1', 'PSU1', x, -2), part('psu2', 'PSU2', x, 2),
    part('LBL1', 'LABEL', x, -6, { name: '+VCC' }), part('LBL2', 'LABEL', x, 6, { name: '-VEE', rot: 180 }),
    part('GND2', 'GND', x - 3, 0),
  ];
}
function dualWires(x) {
  return [[[x, -4], [x, -6]], [[x, 4], [x, 6]], [[x, 0], [x - 3, 0]]];
}
const DUAL_PARTS = dualParts(-3);
const DUAL_WIRES = dualWires(-3);
const DUAL_PARTS_WIDE = dualParts(-8);
const DUAL_WIRES_WIDE = dualWires(-8);

// The op amp at (12, 0) with its supply pins on short stubs to the rail labels, and the CH2 probe on the output.
const OPAMP_PARTS = [
  part('U1', 'OPAMP', 12, 0),
  part('LBL3', 'LABEL', 12, -4, { name: '+VCC' }), part('LBL4', 'LABEL', 12, 4, { name: '-VEE', rot: 180 }),
  part('scope2', 'SCOPE2', 20, 0),
];
const OPAMP_WIRES = [[[12, -3], [12, -4]], [[12, 3], [12, 4]], [[15, 0], [20, 0]]];

// The generator and the CH1 probe on the noninverting input.
const PLUS_INPUT_PARTS = [part('gen1', 'GEN1', 7, 3), part('scope1', 'SCOPE1', 5, 1)];
const PLUS_INPUT_WIRES = [[[5, 1], [7, 1]], [[7, 1], [9, 1]], [[7, 3], [7, 1]]];

// The generator and the CH1 probe feeding R1 into the inverting input, with the noninverting input grounded.
function minusInputParts(r1) {
  return [
    part('gen1', 'GEN1', 3, 1), part('scope1', 'SCOPE1', 1, -1),
    part('R1', 'R', 6, -1, { value: r1 }),
    part('GND1', 'GND', 9, 3),
  ];
}
const MINUS_INPUT_WIRES = [[[1, -1], [3, -1]], [[3, -1], [4, -1]], [[3, 1], [3, -1]], [[8, -1], [9, -1]], [[9, 1], [9, 3]]];

const INVERTING = drawing([
  ...OPAMP_PARTS, ...minusInputParts(6800),
  part('R2', 'R', 12, -7, { value: 33000 }),
  ...DUAL_PARTS_WIDE,
], [
  ...OPAMP_WIRES, ...MINUS_INPUT_WIRES,
  [[9, -1], [9, -7], [10, -7]],
  [[14, -7], [17, -7], [17, 0]],
  ...DUAL_WIRES_WIDE,
]);

const INTEGRATOR = drawing([
  ...OPAMP_PARTS, ...minusInputParts(10000),
  part('C1', 'C', 12, -8, { value: 1e-8 }),
  part('R2', 'R', 12, -12, { value: 1000000 }),
  ...DUAL_PARTS_WIDE,
], [
  ...OPAMP_WIRES, ...MINUS_INPUT_WIRES,
  [[9, -1], [9, -8], [10, -8]],
  [[9, -8], [9, -12], [10, -12]],
  [[14, -8], [17, -8], [17, 0]],
  [[14, -12], [17, -12], [17, -8]],
  ...DUAL_WIRES_WIDE,
]);

const NONINVERTING = drawing([
  ...OPAMP_PARTS, ...PLUS_INPUT_PARTS,
  part('R1', 'R', 5, -7, { value: 10000 }),
  part('R2', 'R', 12, -7, { value: 22000 }),
  part('GND1', 'GND', 2, -6),
  ...DUAL_PARTS,
], [
  ...OPAMP_WIRES, ...PLUS_INPUT_WIRES,
  [[9, -1], [8, -1], [8, -7]],
  [[7, -7], [8, -7]],
  [[8, -7], [10, -7]],
  [[3, -7], [2, -7], [2, -6]],
  [[14, -7], [17, -7], [17, 0]],
  ...DUAL_WIRES,
]);

const FOLLOWER = drawing([
  ...OPAMP_PARTS, ...PLUS_INPUT_PARTS,
  part('R1', 'R', 17, 2, { rot: 90, value: 330 }),
  part('GND1', 'GND', 17, 4),
  ...DUAL_PARTS,
], [
  ...OPAMP_WIRES, ...PLUS_INPUT_WIRES,
  [[9, -1], [7, -1], [7, -6], [17, -6], [17, 0]],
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
    drawing: INVERTING,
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
    drawing: INTEGRATOR,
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
