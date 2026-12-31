// Lab 2 page: DC circuit math. No page access, so it can be checked on its own.
// A circuit is a list of resistors {a, b, r} between named nodes, a set of nodes whose voltage a
// source fixes (ground included), and currents injected into nodes.

// Solve M x = y by Gaussian elimination with partial pivoting. Returns x.
export function solveLinear(matrix, rhs) {
  const n = rhs.length;
  const m = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    }
    if (m[pivot][col] === 0) throw new Error('singular circuit');
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let row = col + 1; row < n; row++) {
      const factor = m[row][col] / m[col][col];
      for (let k = col; k <= n; k++) m[row][k] -= factor * m[col][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = m[row][n];
    for (let k = row + 1; k < n; k++) sum -= m[row][k] * x[k];
    x[row] = sum / m[row][row];
  }
  return x;
}

// Node-voltage method: one KCL equation (currents leaving = current injected) per unknown node.
// Returns the voltage of every node by name.
export function solveNodes(resistors, fixed, injected = {}) {
  const unknown = [];
  for (const { a, b } of resistors) {
    for (const node of [a, b]) {
      if (!(node in fixed) && !unknown.includes(node)) unknown.push(node);
    }
  }
  const G = unknown.map(() => new Array(unknown.length).fill(0));
  const I = unknown.map((node) => injected[node] || 0);
  for (const { a, b, r } of resistors) {
    const g = 1 / r;
    for (const [here, there] of [[a, b], [b, a]]) {
      const i = unknown.indexOf(here);
      if (i < 0) continue;
      G[i][i] += g;
      const j = unknown.indexOf(there);
      if (j >= 0) G[i][j] -= g;
      else I[i] += g * fixed[there];
    }
  }
  const x = solveLinear(G, I);
  const volts = { ...fixed };
  unknown.forEach((node, i) => { volts[node] = x[i]; });
  return volts;
}

// The lab's two-source bridge. S is the top of source 1, N the node source 2 drives, B the output.
function bridgeResistors(p) {
  return [
    { a: 'S', b: 'A', r: p.R1 },
    { a: 'A', b: 'G', r: p.R2 },
    { a: 'A', b: 'B', r: p.R3 },
    { a: 'B', b: 'N', r: p.R4 },
    { a: 'S', b: 'B', r: p.R5 },
  ];
}

// Node voltages and branch currents, with a load resistor RL from B to ground if given.
// Current directions: I1 S to A, I2 A to ground, I3 A to B, I4 B to N, I5 S to B, IL B to ground.
export function solveBridge(p, RL) {
  const resistors = bridgeResistors(p);
  if (RL !== undefined) resistors.push({ a: 'B', b: 'G', r: RL });
  const v = solveNodes(resistors, { G: 0, S: p.V1, N: p.V2 });
  return {
    VA: v.A,
    VB: v.B,
    I1: (v.S - v.A) / p.R1,
    I2: v.A / p.R2,
    I3: (v.A - v.B) / p.R3,
    I4: (v.B - v.N) / p.R4,
    I5: (v.S - v.B) / p.R5,
    IL: RL === undefined ? 0 : v.B / RL,
  };
}

// Thevenin equivalent seen from B to ground.
export function bridgeThevenin(p) {
  const open = solveBridge(p);
  // Short circuit: B is held at 0 V, and the current is what the three branches deliver into B.
  const short = solveNodes(bridgeResistors(p), { G: 0, S: p.V1, N: p.V2, B: 0 });
  const Isc = short.A / p.R3 + short.S / p.R5 + short.N / p.R4;
  // Sources off (both set to 0 V), 1 A pushed into B: the voltage at B is numerically R_Th.
  const off = solveNodes(bridgeResistors(p), { G: 0, S: 0, N: 0 }, { B: 1 });
  return { Voc: open.VB, Isc, Rth: off.B };
}

// The tutorial's example: V through Ra to X, Rb and Rc from X, Rd and a current source I at Y.
function exampleResistors(p) {
  return [
    { a: 'S', b: 'X', r: p.Ra },
    { a: 'X', b: 'G', r: p.Rb },
    { a: 'X', b: 'Y', r: p.Rc },
    { a: 'Y', b: 'G', r: p.Rd },
  ];
}

// Node voltages of the example, and its Thevenin equivalent at Y.
export function solveExample(p) {
  const open = solveNodes(exampleResistors(p), { G: 0, S: p.V }, { Y: p.I });
  const short = solveNodes(exampleResistors(p), { G: 0, S: p.V, Y: 0 });
  const Isc = short.X / p.Rc + p.I;
  const off = solveNodes(exampleResistors(p), { G: 0, S: 0 }, { Y: 1 });
  return { VX: open.X, VY: open.Y, VXsc: short.X, Isc, Rth: off.Y };
}

// Voltage a meter with input resistance Rin shows on a source Vth with series resistance Rth.
export function loadedReading(Vth, Rth, Rin) {
  return Vth * Rin / (Rth + Rin);
}
