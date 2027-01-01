// B EE 200 virtual bench: sample drawings in the editor's saved format (see netlist.js).
// SAMPLES is a list of { key, title, drawing }. PSU voltages and generator settings are panel settings,
// not part of a drawing.

// One part of a drawing.
function part(id, type, x, y, extra = {}) {
  return { id, type, x, y, rot: 0, flip: false, ...extra };
}

// A list of wires, each given as its points.
function wires(...paths) {
  return paths.map((points) => ({ points }));
}

// A complete saved drawing.
function drawing(parts, paths) {
  return { version: 1, parts, wires: wires(...paths) };
}

// PSU CH1 and CH2 in series with the middle grounded, labelled +12V and -12V.
const DUAL_SUPPLY_PARTS = [
  part('psu1', 'PSU1', 2, 10), part('psu2', 'PSU2', 11, 10),
  part('LBL1', 'LABEL', 2, 8, { name: '+12V' }), part('LBL2', 'LABEL', 11, 12, { name: '-12V', rot: 180 }),
  part('GND2', 'GND', 7, 12),
];
const DUAL_SUPPLY_WIRES = [[[2, 12], [7, 12]], [[7, 12], [7, 8], [11, 8]]];

// An op amp with its supply labels, the generator and input resistor on the inverting input, and both probes.
const AMPLIFIER_PARTS = [
  part('U1', 'OPAMP', 12, 0),
  part('R1', 'R', 6, -1, { value: 10000 }),
  part('gen1', 'GEN1', 2, 1), part('scope1', 'SCOPE1', 3, -1), part('scope2', 'SCOPE2', 18, 0),
  part('GND1', 'GND', 9, 3),
  part('LBL3', 'LABEL', 12, -3, { name: '+12V' }), part('LBL4', 'LABEL', 12, 3, { name: '-12V', rot: 180 }),
];
const AMPLIFIER_WIRES = [
  [[2, 1], [2, -1], [4, -1]],
  [[8, -1], [9, -1]],
  [[9, 1], [9, 3]],
  [[15, 0], [18, 0]],
];

export const SAMPLES = [
  {
    key: 'divider',
    title: 'Voltage divider',
    drawing: drawing([
      part('psu1', 'PSU1', 0, 4),
      part('R1', 'R', 8, 2, { rot: 90, value: 1000 }),
      part('R2', 'R', 8, 6, { rot: 90, value: 2200 }),
      part('GND1', 'GND', 4, 8),
      part('dmmRed', 'DMMRED', 13, 4, { rot: 90 }),
      part('dmmBlack', 'DMMBLK', 13, 8, { rot: 90 }),
    ], [
      [[0, 2], [0, 0], [8, 0]],
      [[0, 6], [0, 8], [8, 8]],
      [[8, 4], [13, 4]],
      [[8, 8], [13, 8]],
    ]),
  },
  {
    key: 'rc',
    title: 'RC low-pass',
    drawing: drawing([
      part('gen1', 'GEN1', 0, 2),
      part('R1', 'R', 5, 0, { value: 1000 }),
      part('C1', 'C', 10, 2, { rot: 90, value: 1e-7 }),
      part('GND1', 'GND', 10, 4),
      part('scope1', 'SCOPE1', 1, 0),
      part('scope2', 'SCOPE2', 13, 0),
    ], [
      [[0, 2], [0, 0], [3, 0]],
      [[7, 0], [13, 0]],
    ]),
  },
  {
    key: 'rlc',
    title: 'Series RLC',
    drawing: drawing([
      part('gen1', 'GEN1', 0, 2),
      part('R1', 'R', 4, 0, { value: 100 }),
      part('L1', 'L', 10, 0, { value: 0.01, rs: 12 }),
      part('C1', 'C', 15, 2, { rot: 90, value: 1e-7 }),
      part('GND1', 'GND', 15, 4),
      part('scope1', 'SCOPE1', 1, 0),
      part('scope2', 'SCOPE2', 18, 0),
    ], [
      [[0, 2], [0, 0], [2, 0]],
      [[6, 0], [8, 0]],
      [[12, 0], [18, 0]],
    ]),
  },
  {
    key: 'inverting',
    title: 'Inverting amplifier',
    drawing: drawing(
      AMPLIFIER_PARTS.concat(DUAL_SUPPLY_PARTS, [part('R2', 'R', 12, -7, { value: 47000 })]),
      AMPLIFIER_WIRES.concat(DUAL_SUPPLY_WIRES, [
        [[9, -1], [9, -7], [10, -7]],
        [[14, -7], [16, -7], [16, 0]],
      ])),
  },
  {
    key: 'integrator',
    title: 'Integrator',
    drawing: drawing(
      AMPLIFIER_PARTS.concat(DUAL_SUPPLY_PARTS, [
        part('C1', 'C', 12, -7, { value: 1e-8 }),
        part('R2', 'R', 12, -11, { value: 1000000 }),
      ]),
      AMPLIFIER_WIRES.concat(DUAL_SUPPLY_WIRES, [
        [[9, -1], [9, -7], [10, -7]],
        [[9, -7], [9, -11], [10, -11]],
        [[14, -7], [16, -7], [16, 0]],
        [[14, -11], [16, -11], [16, -7]],
      ])),
  },
];
