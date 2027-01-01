// Circuit solver of the virtual bench. No DOM code.
//
// operatingPoint(netlist)            DC solution, sources at their offset
// transient(netlist, options)        { tStop, dt, tRecord = 0, zeroState = false }
// acPoint(netlist, freq)             phasors at one frequency, op amps linear
//
// The netlist format is in README.md. Errors are returned as { ok: false, error }, never
// thrown. An op amp without a supply returns ok: false together with the full solution,
// its output held at 0 V.
//
// Method: modified nodal analysis, A u = b. The unknowns u are the node voltages, then one
// branch current for each V, PSU and L part, then one internal voltage x for each op amp.
// Time steps are trapezoidal. The first step and the step after each jump of a source are
// two backward Euler half steps (they need no history, and they damp ringing); so is the
// step after a part changes mode, and a step that changes a mode is redone with backward
// Euler. The op amp pole uses backward Euler when dt is longer than 160 ns. Nonlinear
// parts have modes (PSU: constant voltage or constant current; op amp: linear, at a rail,
// at its current limit); a step is re-solved until every mode agrees with its solution.
//
// Signs: i of R, C, L is from a to b; of V, PSU, I out of terminal p; of an op amp out of
// its output pin. flags: 'cc' (PSU), 'sat+', 'sat-', 'ilim' (op amp).

import { waveValue, waveDc, waveEdges } from './waves.js';

const GMIN = 1e-13;              // siemens from every node to ground
const R_MIN = 1e-6;              // ohms in series with every PSU and inductor, so a short is solvable
const PIVOT_MIN = 1e-15;         // a smaller pivot means the matrix is singular
export const OPAMP_GAIN = 2e5;          // open-loop DC gain
export const OPAMP_GBW = 1e6;           // gain-bandwidth product, hertz
export const OPAMP_RIN = 2e6;           // differential input resistance, ohms
export const OPAMP_ROUT = 75;           // output resistance, ohms
export const OPAMP_IMAX = 0.025;        // output current limit, amperes
export const OPAMP_HEADROOM = 1.5;      // volts between the output limit and each supply
const OPAMP_TAU = OPAMP_GAIN / (2 * Math.PI * OPAMP_GBW);   // time constant of the pole
const OPAMP_TAU_UNITY = 1 / (2 * Math.PI * OPAMP_GBW);      // fastest closed-loop time constant
const MAX_MODE_PASSES = 40;      // re-solves of one step before the modes are accepted as they are
const MAX_STEPS = 5e6;
const V_TOL = 1e-9;              // volts of hysteresis on mode changes
const I_TOL = 1e-9;              // amperes of hysteresis on mode changes

const TERMINALS = {
  R: ['a', 'b'], C: ['a', 'b'], L: ['a', 'b'],
  V: ['p', 'n'], PSU: ['p', 'n'], I: ['p', 'n'],
  OPAMP: ['inp', 'inn', 'out', 'vp', 'vn'],
};

// ---------------------------------------------------------------- netlist checking

// Returns an error message for a number that must be finite and positive, or null.
function checkPositive(value, what) {
  if (!Number.isFinite(value) || value <= 0) return `${what} must be a number greater than zero`;
  return null;
}

// Returns an error message for a number that must be finite and not negative, or null.
function checkNotNegative(value, what) {
  if (!Number.isFinite(value) || value < 0) return `${what} must be zero or a positive number`;
  return null;
}

// Returns an error message for a bad generator wave, or null.
function checkWave(wave, id) {
  if (!wave || !['dc', 'sine', 'square', 'triangle', 'ramp', 'pulse'].includes(wave.kind)) {
    return `Source ${id} has no valid waveform`;
  }
  for (const key of ['offset', 'vpp', 'phaseDeg', 'duty', 'freq']) {
    if (wave[key] !== undefined && !Number.isFinite(wave[key])) return `Source ${id}: ${key} is not a number`;
  }
  if (wave.kind === 'dc') return null;
  return checkPositive(wave.freq, `Source ${id}: frequency`) ||
    checkNotNegative(wave.vpp === undefined ? 0 : wave.vpp, `Source ${id}: amplitude`);
}

// Returns an error message for the values of one part, or null.
function checkValues(part) {
  const rs = part.rs === undefined ? 0 : part.rs;
  switch (part.type) {
    case 'R': return checkPositive(part.value, `Resistor ${part.id}: resistance`);
    case 'C': return checkPositive(part.value, `Capacitor ${part.id}: capacitance`);
    case 'L':
      return checkPositive(part.value, `Inductor ${part.id}: inductance`) ||
        checkNotNegative(rs, `Inductor ${part.id}: winding resistance`);
    case 'V':
      return checkNotNegative(rs, `Source ${part.id}: series resistance`) || checkWave(part.wave, part.id);
    case 'PSU':
      return checkNotNegative(part.v, `Supply ${part.id}: voltage`) ||
        checkNotNegative(part.ilimit, `Supply ${part.id}: current limit`);
    case 'I':
      return Number.isFinite(part.value) ? null : `Current source ${part.id}: current is not a number`;
    default: return null;
  }
}

// Returns an error message for a netlist that cannot be compiled, or null.
function checkNetlist(netlist) {
  const parts = netlist && netlist.parts;
  if (!Array.isArray(parts) || parts.length === 0) return 'The circuit is empty: add parts first';
  const ids = new Set();
  let grounded = false;
  for (const part of parts) {
    if (!part || !part.id) return 'A part has no name';
    if (!Object.hasOwn(TERMINALS, part.type)) return `Part ${part.id} has an unknown type "${part.type}"`;
    if (ids.has(part.id)) return `Two parts are named ${part.id}`;
    ids.add(part.id);
    for (const pin of TERMINALS[part.type]) {
      const node = part[pin];
      const supplyPin = pin === 'vp' || pin === 'vn';
      if (node === undefined || node === null || node === '') {
        if (!supplyPin) return `Part ${part.id}: pin ${pin} is not connected`;
      } else if (typeof node !== 'string') {
        return `Part ${part.id}: pin ${pin} has an invalid node name`;
      }
      if (node === '0') grounded = true;
    }
    const problem = checkValues(part);
    if (problem) return problem;
  }
  if (!grounded) return 'No ground: connect the circuit to a ground symbol';
  return null;
}

// ---------------------------------------------------------------- compiling

// Returns the representative of a node in a union-find forest.
function findRoot(forest, node) {
  let root = node;
  while (forest.has(root) && forest.get(root) !== root) root = forest.get(root);
  return root;
}

// Joins the groups of two nodes in a union-find forest.
function joinNodes(forest, a, b) {
  forest.set(findRoot(forest, a), findRoot(forest, b));
}

// Returns an error message if voltage sources without series resistance form a loop, or null.
function checkSourceLoops(parts) {
  const forest = new Map();
  const ideal = [];
  for (const part of parts) {
    if (part.type !== 'V' || (part.rs || 0) > 0) continue;
    if (part.p === part.n) return `Source ${part.id} is short-circuited`;
    if (findRoot(forest, part.p) === findRoot(forest, part.n)) {
      return `Two voltage sources in parallel (or a loop of voltage sources): ${[...ideal, part.id].join(', ')}`;
    }
    joinNodes(forest, part.p, part.n);
    ideal.push(part.id);
  }
  return null;
}

// Returns a function telling whether an op amp supply node is fed: it is ground, or it is
// joined (through R, L, V or PSU parts, not through ground) to a terminal of a source.
function supplyTest(parts) {
  const forest = new Map();
  const conducting = ['R', 'L', 'V', 'PSU'];
  for (const part of parts) {
    if (!conducting.includes(part.type)) continue;
    const pins = TERMINALS[part.type];
    const a = part[pins[0]];
    const b = part[pins[1]];
    if (a !== '0' && b !== '0') joinNodes(forest, a, b);
  }
  const fed = new Set();
  for (const part of parts) {
    if (part.type !== 'V' && part.type !== 'PSU') continue;
    for (const node of [part.p, part.n]) {
      if (node !== '0') fed.add(findRoot(forest, node));
    }
  }
  return function isFed(node) {
    if (node === undefined || node === null || node === '') return false;
    return node === '0' || fed.has(findRoot(forest, node));
  };
}

// Returns the solver's record of one part, with node numbers in place of names. Every part
// gets the same fields in the same order, which keeps property access fast in the step loop.
function createElement(part, nodeIndex) {
  // Returns the number of the node on a pin, or -1 for ground and unused pins.
  function node(pin) {
    return TERMINALS[part.type].includes(pin) && part[pin] ? nodeIndex.get(part[pin]) : -1;
  }
  return {
    id: part.id, type: part.type,
    a: node('a'), b: node('b'), p: node('p'), n: node('n'),
    inp: node('inp'), inn: node('inn'), out: node('out'), vp: node('vp'), vn: node('vn'),
    value: part.value, rs: part.rs || 0, wave: part.wave, v: part.v, ilimit: part.ilimit,
    k: -1,                       // its own unknown: a branch current, or x of an op amp
    powered: false,
    mode: null,
    supply: -1,
    clamped: false,
    vPrev: 0, iPrev: 0, xPrev: 0, vdPrev: 0,
  };
}

// Turns a checked netlist into numbered unknowns. Returns the circuit object, whose
// "warning" names an op amp without a supply.
function compile(netlist) {
  const parts = netlist.parts;
  const nodeIndex = new Map([['0', -1]]);
  const nodeNames = [];
  for (const part of parts) {
    for (const pin of TERMINALS[part.type]) {
      const node = part[pin];
      if (node && !nodeIndex.has(node)) {
        nodeIndex.set(node, nodeNames.length);
        nodeNames.push(node);
      }
    }
  }
  const isFed = supplyTest(parts);
  const circuit = { nodeNames, elements: [], size: nodeNames.length, warning: null };
  for (const part of parts) {
    const element = createElement(part, nodeIndex);
    if (['V', 'PSU', 'L', 'OPAMP'].includes(part.type)) element.k = circuit.size++;
    if (part.type === 'OPAMP') {
      element.powered = isFed(part.vp) && isFed(part.vn);
      if (!element.powered && !circuit.warning) {
        circuit.warning = `Op amp ${part.id} has no supply: connect both supply pins to a power supply that is on`;
      }
    }
    circuit.elements.push(element);
  }
  resetState(circuit);
  return circuit;
}

// Puts every part in its initial mode with no stored voltage or current.
function resetState(circuit) {
  for (const e of circuit.elements) {
    e.vPrev = 0;
    e.iPrev = 0;
    e.xPrev = 0;
    e.vdPrev = 0;
    e.clamped = false;
    e.mode = null;
    if (e.type === 'PSU') e.mode = e.p === e.n && e.v > 0 ? 'cc' : 'cv';
    if (e.type === 'OPAMP') {
      e.mode = e.powered ? 'lin' : 'off';
      e.supply = e.vp;           // the supply node that the output current comes from
    }
  }
}

// ---------------------------------------------------------------- dense linear algebra

// Factors the n by n row-major matrix A in place into L and U with partial pivoting.
// Returns { n, order, lower, upper, diagonal } or { singular: column }. Circuit matrices
// are mostly zeros, so only the nonzero entries of each row of L and U are kept.
function factorLU(n, A) {
  const order = new Int32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row * n + col]) > Math.abs(A[pivot * n + col])) pivot = row;
    }
    if (!(Math.abs(A[pivot * n + col]) > PIVOT_MIN)) return { singular: col };
    if (pivot !== col) {
      for (let j = 0; j < n; j++) {
        const held = A[col * n + j];
        A[col * n + j] = A[pivot * n + j];
        A[pivot * n + j] = held;
      }
      const held = order[col];
      order[col] = order[pivot];
      order[pivot] = held;
    }
    for (let row = col + 1; row < n; row++) {
      const factor = A[row * n + col] / A[col * n + col];
      if (factor === 0) continue;
      A[row * n + col] = factor;
      for (let j = col + 1; j < n; j++) A[row * n + j] -= factor * A[col * n + j];
    }
  }
  const lower = [];
  const upper = [];
  const diagonal = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    lower.push(sparseRow(A, i * n, 0, i));
    upper.push(sparseRow(A, i * n, i + 1, n));
    diagonal[i] = A[i * n + i];
  }
  return { n, order, lower, upper, diagonal };
}

// Returns the nonzero entries in columns "from" to "to" (excluded) of the row at "start".
function sparseRow(A, start, from, to) {
  const columns = [];
  const values = [];
  for (let col = from; col < to; col++) {
    if (A[start + col] !== 0) {
      columns.push(col);
      values.push(A[start + col]);
    }
  }
  return { columns: Int32Array.from(columns), values: Float64Array.from(values) };
}

// Solves A x = b with the factors of A, writing the result into x.
function solveLU(lu, b, x) {
  const { n, order, lower, upper, diagonal } = lu;
  for (let i = 0; i < n; i++) {
    const { columns, values } = lower[i];
    let sum = b[order[i]];
    for (let j = 0; j < columns.length; j++) sum -= values[j] * x[columns[j]];
    x[i] = sum;
  }
  for (let i = n - 1; i >= 0; i--) {
    const { columns, values } = upper[i];
    let sum = x[i];
    for (let j = 0; j < columns.length; j++) sum -= values[j] * x[columns[j]];
    x[i] = sum / diagonal[i];
  }
}

// ---------------------------------------------------------------- stamping

// Adds value to A[row][col]; row or column -1 is ground and is skipped.
function add(A, n, row, col, value) {
  if (row >= 0 && col >= 0) A[row * n + col] += value;
}

// Stamps a conductance g between nodes a and b.
function stampConductance(A, n, a, b, g) {
  add(A, n, a, a, g);
  add(A, n, b, b, g);
  add(A, n, a, b, -g);
  add(A, n, b, a, -g);
}

// Adds a current into node a and out of node b to the right-hand side.
function injectCurrent(b, into, outOf, current) {
  if (into >= 0) b[into] += current;
  if (outOf >= 0) b[outOf] -= current;
}

// Tells whether the op amp pole is integrated with the trapezoidal rule. It rings when the
// step is longer than the closed-loop time constant, so long steps use backward Euler.
function opampTrapezoidal(method, h) {
  return method === 'trap' && h <= OPAMP_TAU_UNITY;
}

// Returns the weight of the op amp pole in one step: h / tau (backward Euler) or
// h / (2 tau) (trapezoidal).
function opampWeight(method, h) {
  return opampTrapezoidal(method, h) ? h / (2 * OPAMP_TAU) : h / OPAMP_TAU;
}

// Returns the gain from (vinp - vinn) to the internal voltage x in the equation of one step.
function opampGain(method, h) {
  if (method === 'dc') return OPAMP_GAIN;
  const a = opampWeight(method, h);
  return (OPAMP_GAIN * a) / (1 + a);
}

// Stamps the output stage, input resistance and mode equation of an op amp.
function stampOpamp(A, n, e, method, h) {
  const go = 1 / OPAMP_ROUT;
  const k = e.k;
  stampConductance(A, n, e.inp, e.inn, 1 / OPAMP_RIN);
  // Current (x - vout) / Rout flows into the output node.
  add(A, n, e.out, e.out, go);
  add(A, n, e.out, k, -go);
  if (e.mode !== 'off') {
    // The same current leaves the supply node it comes from.
    add(A, n, e.supply, k, go);
    add(A, n, e.supply, e.out, -go);
  }
  add(A, n, k, k, 1);
  if (e.mode === 'lin') {
    const gain = opampGain(method, h);
    add(A, n, k, e.inp, -gain);
    add(A, n, k, e.inn, gain);
  } else if (e.mode === 'hi') {
    add(A, n, k, e.vp, -1);
  } else if (e.mode === 'lo') {
    add(A, n, k, e.vn, -1);
  } else if (e.mode === 'ip' || e.mode === 'in') {
    add(A, n, k, e.out, -1);
  }
}

// Builds the matrix for one method ('dc', 'be', 'trap'), step h and the present modes.
function buildMatrix(circuit, method, h) {
  const n = circuit.size;
  const A = new Float64Array(n * n);
  for (let i = 0; i < circuit.nodeNames.length; i++) add(A, n, i, i, GMIN);
  const factor = method === 'trap' ? 2 : 1;
  for (const e of circuit.elements) {
    if (e.type === 'R') {
      stampConductance(A, n, e.a, e.b, 1 / e.value);
    } else if (e.type === 'C') {
      if (method !== 'dc') stampConductance(A, n, e.a, e.b, (factor * e.value) / h);
    } else if (e.type === 'L') {
      const step = method === 'dc' ? 0 : (factor * e.value) / h;
      add(A, n, e.a, e.k, 1);
      add(A, n, e.b, e.k, -1);
      add(A, n, e.k, e.a, 1);
      add(A, n, e.k, e.b, -1);
      add(A, n, e.k, e.k, -(Math.max(e.rs, R_MIN) + step));
    } else if (e.type === 'V' || e.type === 'PSU') {
      add(A, n, e.p, e.k, -1);
      add(A, n, e.n, e.k, 1);
      if (e.mode === 'cc') {
        add(A, n, e.k, e.k, 1);
      } else {
        add(A, n, e.k, e.p, 1);
        add(A, n, e.k, e.n, -1);
        add(A, n, e.k, e.k, e.type === 'PSU' ? R_MIN : e.rs);
      }
    } else if (e.type === 'OPAMP') {
      stampOpamp(A, n, e, method, h);
    }
  }
  return A;
}

// Returns the history term of the op amp pole: the part of x that does not depend on the
// present inputs.
function opampHistory(e, method, h) {
  if (method === 'dc') return 0;
  const a = opampWeight(method, h);
  // Backward Euler needs no previous slope, and a clamped output was not moving.
  if (!opampTrapezoidal(method, h) || e.clamped) return e.xPrev / (1 + a);
  return (e.xPrev * (1 - a) + a * OPAMP_GAIN * e.vdPrev) / (1 + a);
}

// Fills the right-hand side b for one step. sourceValue(e) gives the voltage of a V part.
function buildRhs(circuit, method, h, sourceValue, b) {
  b.fill(0);
  for (const e of circuit.elements) {
    if (e.type === 'C') {
      if (method === 'dc') continue;
      const current = method === 'trap' ? ((2 * e.value) / h) * e.vPrev + e.iPrev : (e.value / h) * e.vPrev;
      injectCurrent(b, e.a, e.b, current);
    } else if (e.type === 'L') {
      if (method === 'trap') b[e.k] = -((2 * e.value) / h) * e.iPrev - e.vPrev;
      if (method === 'be') b[e.k] = -(e.value / h) * e.iPrev;
    } else if (e.type === 'V') {
      b[e.k] = sourceValue(e);
    } else if (e.type === 'PSU') {
      b[e.k] = e.mode === 'cc' ? e.ilimit : e.v;
    } else if (e.type === 'I') {
      injectCurrent(b, e.p, e.n, e.value);
    } else if (e.type === 'OPAMP') {
      if (e.mode === 'lin') b[e.k] = opampHistory(e, method, h);
      else if (e.mode === 'hi') b[e.k] = -OPAMP_HEADROOM;
      else if (e.mode === 'lo') b[e.k] = OPAMP_HEADROOM;
      else if (e.mode === 'ip') b[e.k] = OPAMP_IMAX * OPAMP_ROUT;
      else if (e.mode === 'in') b[e.k] = -OPAMP_IMAX * OPAMP_ROUT;
    }
  }
}

// ---------------------------------------------------------------- solving one step

// Returns the factored matrix for a method, step and the present modes, reusing earlier
// factorizations. Returns { singular: column } when it cannot be factored.
function factorization(solver, method, h) {
  // Building the key is the costly part, so the usual case (nothing changed) skips it.
  if (!solver.stale && solver.lastMethod === method && solver.lastH === h) return solver.lastLu;
  let key = method + h;
  for (const e of solver.switching) key += e.mode + (e.supply === e.vp ? '+' : '-');
  let lu = solver.cache.get(key);
  const circuit = solver.circuit;
  const isNew = !lu;
  if (isNew) lu = factorLU(circuit.size, buildMatrix(circuit, method, h));
  if (isNew && lu.singular === undefined) {
    // An op amp in its linear mode with positive feedback too strong for this step has no
    // stable linear solution: x then moves against its history term.
    lu.unstable = new Set();
    for (const e of solver.switching) {
      if (e.type !== 'OPAMP' || e.mode !== 'lin') continue;
      const unit = new Float64Array(circuit.size);
      const response = new Float64Array(circuit.size);
      unit[e.k] = 1;
      solveLU(lu, unit, response);
      if (response[e.k] < 0) lu.unstable.add(e.id);
    }
  }
  if (solver.cache.size > 64) solver.cache.clear();
  solver.cache.set(key, lu);
  solver.stale = false;
  solver.lastMethod = method;
  solver.lastH = h;
  solver.lastLu = lu;
  return lu;
}

// Returns the voltage of a node in a solution; ground is 0.
function nodeVoltage(u, node) {
  return node < 0 ? 0 : u[node];
}

// Returns the mode a PSU should be in, given a solution of its present mode.
function nextPsuMode(e, u) {
  if (e.mode === 'cv') return u[e.k] > e.ilimit + I_TOL ? 'cc' : 'cv';
  if (e.p === e.n && e.v > 0) return 'cc';
  return nodeVoltage(u, e.p) - nodeVoltage(u, e.n) > e.v + V_TOL ? 'cv' : 'cc';
}

// Returns the mode an op amp should be in, given a solution of its present mode.
function nextOpampMode(e, u, method, h, lu) {
  if (!e.powered) return 'off';
  const vp = nodeVoltage(u, e.vp);
  const vn = nodeVoltage(u, e.vn);
  const high = vp - OPAMP_HEADROOM;
  const low = vn + OPAMP_HEADROOM;
  if (e.mode === 'off') return high < low ? 'off' : 'lin';
  const x = u[e.k];
  const current = (x - nodeVoltage(u, e.out)) / OPAMP_ROUT;
  // Supplies too close together: the output is dead until they recover. A supply in current
  // limit can also be dragged down by the output itself, so a driving output is first held
  // at its rail, which settles how far the supply sags.
  if (high < low) {
    if (e.mode !== 'hi' && current > I_TOL) return 'hi';
    if (e.mode !== 'lo' && current < -I_TOL) return 'lo';
    return 'off';
  }
  // Where the pole would put x with the present inputs, if nothing limited it.
  const vd = nodeVoltage(u, e.inp) - nodeVoltage(u, e.inn);
  const free = opampHistory(e, method, h) + opampGain(method, h) * vd;
  switch (e.mode) {
    case 'lin':
      if (lu.unstable.has(e.id)) return e.xPrev >= x ? 'hi' : 'lo';
      if (current > OPAMP_IMAX + I_TOL) return 'ip';
      if (current < -OPAMP_IMAX - I_TOL) return 'in';
      if (x > high + V_TOL) return 'hi';
      if (x < low - V_TOL) return 'lo';
      return 'lin';
    case 'hi':
      if (current > OPAMP_IMAX + I_TOL) return 'ip';
      if (current < -OPAMP_IMAX - I_TOL) return 'in';
      return free < high - V_TOL ? 'lin' : 'hi';
    case 'lo':
      if (current > OPAMP_IMAX + I_TOL) return 'ip';
      if (current < -OPAMP_IMAX - I_TOL) return 'in';
      return free > low + V_TOL ? 'lin' : 'lo';
    case 'ip':
      if (x > high + V_TOL) return 'hi';
      if (x < low - V_TOL) return 'lo';
      return free < x - V_TOL ? 'lin' : 'ip';
    default:
      if (x > high + V_TOL) return 'hi';
      if (x < low - V_TOL) return 'lo';
      return free > x + V_TOL ? 'lin' : 'in';
  }
}

// Switches the modes that disagree with a solution. With onlyOne, switches just the first,
// which breaks cycles between parts. Returns true if anything changed.
function updateModes(solver, u, method, h, lu, onlyOne) {
  let changed = false;
  for (const e of solver.switching) {
    if (e.type === 'PSU') {
      const mode = nextPsuMode(e, u);
      if (mode !== e.mode) {
        e.mode = mode;
        changed = solver.switched = true;
      }
    } else {
      const mode = nextOpampMode(e, u, method, h, lu);
      if (mode !== e.mode) {
        e.mode = mode;
        changed = solver.switched = true;
      }
      if (e.mode !== 'off') {
        const current = (u[e.k] - nodeVoltage(u, e.out)) / OPAMP_ROUT;
        const wanted = current > I_TOL ? e.vp : current < -I_TOL ? e.vn : e.supply;
        if (wanted !== e.supply) {
          e.supply = wanted;
          changed = true;
        }
      }
    }
    if (changed && onlyOne) break;
  }
  if (changed) solver.stale = true;
  return changed;
}

// Creates the working storage for solving a circuit.
function createSolver(circuit) {
  const solver = {
    circuit,
    switching: circuit.elements.filter((e) => e.type === 'PSU' || e.type === 'OPAMP'),
    cache: new Map(),
    switched: false,             // a part changed mode since this was last cleared
    method: 'dc',                // the method of the last committed step
    stale: true,                 // the modes changed since the last factorization was fetched
    lastMethod: '',
    lastH: 0,
    lastLu: null,
    b: new Float64Array(circuit.size),
    u: new Float64Array(circuit.size),
    end: 0,                      // the time at which the step being solved ends
    sourceValue: null,           // the voltage of a V part for that step
  };
  // Returns the voltage of a V part just before the end of the step.
  solver.sourceValue = function sourceValue(e) {
    const back = e.wave.freq > 0 ? 1e-9 / e.wave.freq : 0;
    return waveValue(e.wave, solver.end - back);
  };
  return solver;
}

// Returns a plain-words message for a matrix that cannot be factored at the given column.
function singularMessage(circuit, column) {
  let where = '';
  if (column < circuit.nodeNames.length) {
    where = ` near node ${circuit.nodeNames[column]}`;
  } else {
    const part = circuit.elements.find((e) => e.k === column);
    if (part) where = ` at part ${part.id}`;
  }
  return `The circuit cannot be solved${where}: look for two voltage sources in parallel ` +
    '(or a loop of sources), or a node with no DC path to ground';
}

// Solves one step into solver.u, switching modes until they agree. Returns an error
// message or null.
function solveStep(solver, method, h, sourceValue) {
  for (let pass = 0; pass < MAX_MODE_PASSES; pass++) {
    const lu = factorization(solver, method, h);
    if (lu.singular !== undefined) return singularMessage(solver.circuit, lu.singular);
    buildRhs(solver.circuit, method, h, sourceValue, solver.b);
    solveLU(lu, solver.b, solver.u);
    if (pass === MAX_MODE_PASSES - 1) break;
    if (!updateModes(solver, solver.u, method, h, lu, pass > 8)) break;
  }
  for (let i = 0; i < solver.u.length; i++) {
    if (!Number.isFinite(solver.u[i])) return 'The circuit cannot be solved: the result is not a finite number';
  }
  return null;
}

// Returns the current of one part in a solution of the given step.
function partCurrent(e, u, method, h) {
  switch (e.type) {
    case 'R': return (nodeVoltage(u, e.a) - nodeVoltage(u, e.b)) / e.value;
    case 'C': {
      if (method === 'dc') return 0;
      const dv = nodeVoltage(u, e.a) - nodeVoltage(u, e.b) - e.vPrev;
      return method === 'trap' ? ((2 * e.value) / h) * dv - e.iPrev : (e.value / h) * dv;
    }
    case 'I': return e.value;
    case 'OPAMP': return (u[e.k] - nodeVoltage(u, e.out)) / OPAMP_ROUT;
    default: return u[e.k];
  }
}

// Stores the solution of a finished step as the history for the next one.
function commitStep(solver, method, h) {
  const u = solver.u;
  for (const e of solver.circuit.elements) {
    if (e.type === 'C') {
      const current = partCurrent(e, u, method, h);
      e.vPrev = nodeVoltage(u, e.a) - nodeVoltage(u, e.b);
      e.iPrev = current;
    } else if (e.type === 'L') {
      e.iPrev = u[e.k];
      e.vPrev = nodeVoltage(u, e.a) - nodeVoltage(u, e.b) - Math.max(e.rs, R_MIN) * u[e.k];
    } else if (e.type === 'OPAMP') {
      e.xPrev = u[e.k];
      e.vdPrev = nodeVoltage(u, e.inp) - nodeVoltage(u, e.inn);
      e.clamped = e.mode !== 'lin';
    }
  }
}

// Returns the flags of the parts that are in a limiting mode.
function readFlags(circuit) {
  const names = { cc: 'cc', hi: 'sat+', lo: 'sat-', ip: 'ilim', in: 'ilim' };
  const flags = {};
  for (const e of circuit.elements) {
    if (names[e.mode]) flags[e.id] = names[e.mode];
  }
  return flags;
}

// Checks and compiles a netlist. Returns { error } or { circuit }.
function prepare(netlist) {
  const problem = checkNetlist(netlist) || checkSourceLoops(netlist.parts);
  if (problem) return { error: problem };
  return { circuit: compile(netlist) };
}

// Adds ok, and the missing-supply message when there is one, to a finished result.
function finish(circuit, result) {
  if (circuit.warning) return { ok: false, error: circuit.warning, ...result };
  return { ok: true, ...result };
}

// ---------------------------------------------------------------- public API

// Solves the DC operating point: sources at their offset, capacitors open, inductors short.
export function operatingPoint(netlist) {
  const { circuit, error } = prepare(netlist);
  if (error) return { ok: false, error };
  const solver = createSolver(circuit);
  const problem = solveStep(solver, 'dc', 0, (e) => waveDc(e.wave));
  if (problem) return { ok: false, error: problem };
  const v = { 0: 0 };
  circuit.nodeNames.forEach((name, index) => { v[name] = solver.u[index]; });
  const i = {};
  for (const e of circuit.elements) i[e.id] = partCurrent(e, solver.u, 'dc', 0);
  return finish(circuit, { v, i, flags: readFlags(circuit) });
}

// Returns the V parts whose jumps the time steps must land on. Waves with fewer than four
// steps per period are left out: they are only sampled.
function edgeSources(circuit, dt) {
  const sources = [];
  for (const e of circuit.elements) {
    if (e.type !== 'V') continue;
    const edges = waveEdges(e.wave);
    if (edges.length && e.wave.freq * dt <= 0.25) sources.push({ wave: e.wave, edges });
  }
  return sources;
}

// Returns the times of the source jumps in the interval (from, to], in order.
function jumpTimes(sources, from, to, tolerance) {
  const times = [];
  for (const source of sources) {
    const { freq, phaseDeg = 0 } = source.wave;
    const shift = phaseDeg / 360;
    for (const edge of source.edges) {
      let cycle = Math.floor(freq * (from + tolerance) + shift - edge) + 1;
      let t = (cycle + edge - shift) / freq;
      while (t <= to + tolerance) {
        times.push(t);
        cycle++;
        t = (cycle + edge - shift) / freq;
      }
    }
  }
  return times.sort((x, y) => x - y);
}

// Returns the time of the first source jump after "from", or Infinity.
function nextJump(sources, from, tolerance) {
  let first = Infinity;
  for (const source of sources) {
    const { freq, phaseDeg = 0 } = source.wave;
    const shift = phaseDeg / 360;
    for (const edge of source.edges) {
      const cycle = Math.floor(freq * (from + tolerance) + shift - edge) + 1;
      first = Math.min(first, (cycle + edge - shift) / freq);
    }
  }
  return first;
}

// Returns an error message for bad transient options, or null.
function checkOptions(tStop, dt, tRecord) {
  const problem = checkPositive(tStop, 'tStop') || checkPositive(dt, 'dt') || checkNotNegative(tRecord, 'tRecord');
  if (problem) return problem;
  if (tRecord > tStop) return 'tRecord must not be later than tStop';
  if (tStop / dt > MAX_STEPS) return 'Too many time steps: use a longer dt or a shorter tStop';
  return null;
}

// Computes the state at t = 0 into solver.u and the part histories. Returns
// { error } or { method, h } describing how solver.u was obtained.
function initialState(solver, dt, zeroState) {
  if (zeroState) {
    // A very short backward Euler step from empty capacitors and inductors.
    const h = dt * 1e-3;
    const error = solveStep(solver, 'be', h, (e) => waveValue(e.wave, 0));
    return { error, method: 'be', h };
  }
  const error = solveStep(solver, 'dc', 0, (e) => waveValue(e.wave, 0));
  if (!error) commitStep(solver, 'dc', 0);
  return { error, method: 'dc', h: 0 };
}

// Advances the circuit by one step of length h that ends at time "end". Source values are
// taken just before the end time, so a step that ends on a jump sees the value before it.
// A trapezoidal step in which a part changes mode (a supply reaching its current limit, an
// output reaching a rail) is redone with backward Euler, because the stored currents no
// longer predict the step and the trapezoidal rule would oscillate. Returns an error
// message or null.
function advance(solver, method, h, end) {
  solver.end = end;
  const before = solver.switched;
  solver.switched = false;
  let used = method;
  let error = solveStep(solver, used, h, solver.sourceValue);
  if (!error && used === 'trap' && solver.switched) {
    used = 'be';
    error = solveStep(solver, used, h, solver.sourceValue);
  }
  if (!error) {
    commitStep(solver, used, h);
    solver.method = used;
  }
  solver.switched = solver.switched || before;
  return error;
}

// Creates the sample arrays of a transient result.
function createRecord(circuit, count) {
  const record = { t: new Float64Array(count), v: {}, i: {}, nodes: [], parts: [] };
  record.v[0] = new Float64Array(count);
  for (const name of circuit.nodeNames) {
    record.v[name] = new Float64Array(count);
    record.nodes.push(record.v[name]);
  }
  for (const e of circuit.elements) {
    record.i[e.id] = new Float64Array(count);
    record.parts.push(record.i[e.id]);
  }
  return record;
}

// Writes one sample. The part currents are those stored by the last step.
function writeSample(record, sample, t, u, currents) {
  record.t[sample] = t;
  for (let n = 0; n < record.nodes.length; n++) record.nodes[n][sample] = u[n];
  for (let p = 0; p < record.parts.length; p++) record.parts[p][sample] = currents[p];
}

// Reads the part currents of the solution just found.
function readCurrents(solver, method, h, currents) {
  const elements = solver.circuit.elements;
  for (let p = 0; p < elements.length; p++) {
    const e = elements[p];
    // After commitStep a capacitor's current is its stored history.
    currents[p] = e.type === 'C' && method !== 'dc' ? e.iPrev : partCurrent(e, solver.u, method, h);
  }
}

// Simulates from t = 0 to tStop with time step dt, and returns the samples from tRecord on.
export function transient(netlist, options) {
  const { circuit, error } = prepare(netlist);
  if (error) return { ok: false, error };
  const { tStop, dt, tRecord = 0, zeroState = false } = options || {};
  const badOptions = checkOptions(tStop, dt, tRecord);
  if (badOptions) return { ok: false, error: badOptions };

  const steps = Math.max(1, Math.ceil(tStop / dt - 1e-6));
  const first = Math.max(0, Math.ceil(tRecord / dt - 1e-6));
  const record = createRecord(circuit, steps - first + 1);
  const currents = new Float64Array(circuit.elements.length);
  const solver = createSolver(circuit);
  const sources = edgeSources(circuit, dt);
  const tolerance = dt * 1e-6;

  const start = initialState(solver, dt, zeroState);
  if (start.error) return { ok: false, error: start.error };
  if (first === 0) {
    // With zeroState the start solution is not committed, so compute its currents directly.
    for (let p = 0; p < circuit.elements.length; p++) {
      currents[p] = partCurrent(circuit.elements[p], solver.u, start.method, start.h);
    }
    writeSample(record, 0, 0, solver.u, currents);
  }

  let restart = true;        // the next step has no usable history: use backward Euler
  let h = dt;
  let upcoming = nextJump(sources, 0, tolerance);
  const none = [];
  for (let k = 1; k <= steps; k++) {
    const end = k * dt;
    let from = (k - 1) * dt;
    let jumps = none;
    if (upcoming <= end + tolerance) {
      jumps = jumpTimes(sources, from, end, tolerance);
      upcoming = nextJump(sources, end, tolerance);
    }
    let next = 0;
    while (from < end) {
      // The step ends at the next jump, or at the grid point.
      let to = end;
      let onJump = false;
      if (next < jumps.length) {
        const jump = jumps[next++];
        onJump = true;
        if (jump < end - tolerance) to = jump;
        if (to - from <= tolerance) continue;
      }
      // Use exactly dt for a whole grid step, so that one factorization serves them all.
      const whole = to === end && from === (k - 1) * dt;
      h = whole ? dt : to - from;
      let problem;
      solver.switched = false;
      if (restart) {
        h /= 2;
        problem = advance(solver, 'be', h, from + h) || advance(solver, 'be', h, to);
      } else {
        problem = advance(solver, 'trap', h, to);
      }
      if (problem) return { ok: false, error: problem };
      // After a jump or a change of mode the stored currents are not a usable history.
      restart = onJump || solver.switched;
      from = to;
    }
    if (k >= first) {
      readCurrents(solver, solver.method, h, currents);
      writeSample(record, k - first, end, solver.u, currents);
    }
  }
  return finish(circuit, { t: record.t, v: record.v, i: record.i, flags: readFlags(circuit) });
}

// ---------------------------------------------------------------- single frequency

// Builds the real and imaginary parts of the AC matrix and right-hand side at omega.
function buildAc(circuit, omega) {
  const n = circuit.size;
  for (const e of circuit.elements) {
    if (e.type === 'PSU') e.mode = 'cv';
    if (e.type === 'OPAMP') {
      e.mode = e.powered ? 'lin' : 'off';
      e.supply = -1;             // supply current is not modelled here
    }
  }
  // The DC matrix has every resistive term. Then add the reactive ones.
  const real = buildMatrix(circuit, 'dc', 0);
  const imag = new Float64Array(n * n);
  const bReal = new Float64Array(n);
  const bImag = new Float64Array(n);
  for (const e of circuit.elements) {
    if (e.type === 'C') {
      stampConductance(imag, n, e.a, e.b, omega * e.value);
    } else if (e.type === 'L') {
      add(imag, n, e.k, e.k, -omega * e.value);
    } else if (e.type === 'OPAMP' && e.mode === 'lin') {
      // x (1 + j omega tau) = A0 (vinp - vinn)
      add(imag, n, e.k, e.k, omega * OPAMP_TAU);
    } else if (e.type === 'V' && e.wave.kind !== 'dc') {
      const amplitude = (e.wave.vpp || 0) / 2;
      const phase = ((e.wave.phaseDeg || 0) * Math.PI) / 180;
      bReal[e.k] = amplitude * Math.cos(phase);
      bImag[e.k] = amplitude * Math.sin(phase);
    }
  }
  return { real, imag, bReal, bImag };
}

// Returns the phasor difference between two nodes of an AC solution.
function phasorAcross(x, n, a, b) {
  return {
    re: nodeVoltage(x, a) - nodeVoltage(x, b),
    im: (a < 0 ? 0 : x[n + a]) - (b < 0 ? 0 : x[n + b]),
  };
}

// Solves the linear circuit at one frequency in hertz. Every V source that is not 'dc'
// drives with its peak amplitude and phase, whatever its own frequency; supplies and DC
// sources are shorts, current sources open. Phasors { re, im } are peak values referred
// to a sine: v(t) = |V| sin(2 pi f t + arg V).
export function acPoint(netlist, freq) {
  const { circuit, error } = prepare(netlist);
  if (error) return { ok: false, error };
  const badFreq = checkPositive(freq, 'Frequency');
  if (badFreq) return { ok: false, error: badFreq };
  const omega = 2 * Math.PI * freq;
  const n = circuit.size;
  const { real, imag, bReal, bImag } = buildAc(circuit, omega);

  // The complex system (G + jB)(xr + j xi) = br + j bi as a real system of twice the size.
  const size = 2 * n;
  const A = new Float64Array(size * size);
  const b = new Float64Array(size);
  for (let row = 0; row < n; row++) {
    b[row] = bReal[row];
    b[n + row] = bImag[row];
    for (let col = 0; col < n; col++) {
      A[row * size + col] = real[row * n + col];
      A[row * size + n + col] = -imag[row * n + col];
      A[(n + row) * size + col] = imag[row * n + col];
      A[(n + row) * size + n + col] = real[row * n + col];
    }
  }
  const lu = factorLU(size, A);
  if (lu.singular !== undefined) return { ok: false, error: singularMessage(circuit, lu.singular % n) };
  const x = new Float64Array(size);
  solveLU(lu, b, x);

  const v = { 0: { re: 0, im: 0 } };
  circuit.nodeNames.forEach((name, index) => { v[name] = phasorAcross(x, n, index, -1); });
  const i = {};
  for (const e of circuit.elements) {
    if (e.type === 'R') {
      const across = phasorAcross(x, n, e.a, e.b);
      i[e.id] = { re: across.re / e.value, im: across.im / e.value };
    } else if (e.type === 'C') {
      const across = phasorAcross(x, n, e.a, e.b);
      i[e.id] = { re: -omega * e.value * across.im, im: omega * e.value * across.re };
    } else if (e.type === 'I') {
      i[e.id] = { re: 0, im: 0 };
    } else if (e.type === 'OPAMP') {
      const out = phasorAcross(x, n, e.out, -1);
      i[e.id] = { re: (x[e.k] - out.re) / OPAMP_ROUT, im: (x[n + e.k] - out.im) / OPAMP_ROUT };
    } else {
      i[e.id] = { re: x[e.k], im: x[n + e.k] };
    }
  }
  return finish(circuit, { v, i });
}
