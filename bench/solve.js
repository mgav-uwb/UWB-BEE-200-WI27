// B EE 200 virtual bench: the instrument models and the simulation. No DOM code.
//
// buildCircuit(netlist, panels) -> circuit
//     netlist  editor.netlist(): { parts, probes }
//     panels   { psu: { channels, links }, gen: outputs, probes: [1|10, 1|10], dmm: input }
//     adds the instruments to the drawn parts (ids below) and joins the posts of a tracking supply
// simulate(circuit) -> sim
//     { ok, error, op: { v, i, flags } | null, wave: record | null, notes: [] }
//     record = { period, n, v: { node: Float64Array(n) }, i: { partId: Float64Array(n) }, flags }
//     one period of the periodic steady state, sample k at time k * period / n
// sampleAt(values, period, t), stats(sim, node), phasor(record, node)
//
// Ids of the added parts: PS_psu1..3 (supply), VS_gen1, VS_gen2 (generator), ROFF_gen (output off),
// RP_scope1, CP_scope1, ... (probes), RM_dmm / IM_dmm (meter), RL_red, RL_black (meter leads),
// RG_ref (a 1 Gohm reference for a drawing without ground).

import { operatingPoint, transient } from './sim.js';

export const LEAD_OHMS = 0.15;                       // each multimeter test lead
export const PROBE_LOAD = { 1: { r: 1e6, c: 1e-10 }, 10: { r: 1e7, c: 1.5e-11 } };
const GEN_OHMS = 50;
const STEP_BUDGET = 12000;                           // time steps of one update, for a small circuit
const MIN_PER_PERIOD = 200;
const MAX_PER_PERIOD = 4000;
const SETTLE_TAUS = 6;

const PINS = ['a', 'b', 'p', 'n', 'inp', 'inn', 'out', 'vp', 'vn'];
const POSTS = { 'CH1+': 'psu1p', 'CH1-': 'psu1n', 'CH2+': 'psu2p', 'CH2-': 'psu2n' };

// The node map that joins the posts the supply connects internally. Ground wins.
function joinPosts(posts, links) {
  const alias = new Map();
  const find = (name) => (alias.has(name) ? find(alias.get(name)) : name);
  for (const [a, b] of links) {
    const x = find(posts[POSTS[a]]), y = find(posts[POSTS[b]]);
    if (x === y) continue;
    if (x === '0') alias.set(y, x);
    else alias.set(x, y);
  }
  return find;
}

// Does the generator output produce something that changes with time?
function varies(output) {
  return output.on && output.wave.kind !== 'dc';
}

// The netlist of the drawing with the instruments connected to it.
export function buildCircuit(netlist, panels) {
  const { probes } = netlist;
  // every supply post has a node, drawn or not, so that series tracking works with any two posts
  const posts = {};
  for (const key of ['psu1p', 'psu1n', 'psu2p', 'psu2n', 'psu3p', 'psu3n']) posts[key] = probes[key] ?? 'open_' + key;
  const node = joinPosts(posts, panels.psu.links);
  const renamed = (name) => (name === null || name === undefined ? name : node(name));

  const parts = netlist.parts.map((part) => {
    const copy = { ...part };
    for (const pin of PINS) if (copy[pin] !== undefined) copy[pin] = node(copy[pin]);
    return copy;
  });
  const tips = [renamed(probes.scope1), renamed(probes.scope2)];
  const gens = [renamed(probes.gen1), renamed(probes.gen2)];
  const supplies = [];

  panels.psu.channels.forEach((channel, k) => {
    const p = node(posts[`psu${k + 1}p`]), n = node(posts[`psu${k + 1}n`]);
    const placed = probes[`psu${k + 1}p`] !== null || probes[`psu${k + 1}n`] !== null;
    // a channel with no post in the drawing still matters when tracking joins it to one that is
    const tracked = k < 2 && panels.psu.links.length > 0 && (probes.psu1p !== null || probes.psu1n !== null ||
      probes.psu2p !== null || probes.psu2n !== null);
    supplies.push({ p, n, used: channel.on && (placed || tracked) });
    if (supplies[k].used) parts.push({ id: 'PS_psu' + (k + 1), type: 'PSU', p, n, v: channel.vset, ilimit: channel.ilimit });
  });

  panels.gen.forEach((output, k) => {
    if (gens[k] === null) return;
    if (!output.on) {
      // the output relay is open; the huge resistor only keeps the ground reference
      parts.push({ id: 'ROFF_gen' + (k + 1), type: 'R', a: gens[k], b: '0', value: 1e12 });
      return;
    }
    const double = output.load === '50' ? 2 : 1;
    const wave = { ...output.wave, vpp: output.wave.vpp * double, offset: output.wave.offset * double };
    parts.push({ id: 'VS_gen' + (k + 1), type: 'V', p: gens[k], n: '0', rs: GEN_OHMS, wave });
  });

  tips.forEach((tip, k) => {
    if (tip === null || tip === '0') return;
    const load = PROBE_LOAD[panels.probes[k]];
    parts.push({ id: 'RP_scope' + (k + 1), type: 'R', a: tip, b: '0', value: load.r });
    parts.push({ id: 'CP_scope' + (k + 1), type: 'C', a: tip, b: '0', value: load.c });
  });

  const red = renamed(probes.dmmRed), black = renamed(probes.dmmBlack);
  const input = panels.dmm;
  const meter = red !== null && black !== null;
  if (meter) {
    parts.push({ id: 'RL_red', type: 'R', a: red, b: 'meter_red', value: LEAD_OHMS });
    parts.push({ id: 'RL_black', type: 'R', a: black, b: 'meter_black', value: LEAD_OHMS });
    if (input.kind === 'ohm' || input.kind === 'cont') {
      parts.push({ id: 'IM_dmm', type: 'I', p: 'meter_red', n: 'meter_black', value: input.itest });
    } else {
      parts.push({ id: 'RM_dmm', type: 'R', a: 'meter_red', b: 'meter_black', value: input.r });
    }
  }

  // a floating circuit is fine on a bench; the solver needs some reference
  const grounded = parts.some((p) => PINS.some((pin) => p[pin] === '0'));
  if (!grounded && parts.length) {
    const first = parts.find((p) => p.a !== undefined || p.p !== undefined);
    if (first) parts.push({ id: 'RG_ref', type: 'R', a: first.a ?? first.p, b: '0', value: 1e9 });
  }

  const timed = panels.gen.filter((output, k) => gens[k] !== null && varies(output));
  return { parts, node, tips, supplies, meter, input, freqs: timed.map((o) => o.wave.freq) };
}

/* ───────── choosing the time span ───────── */

// The same circuit with every generator held at zero, for finding resistances.
function quiet(parts) {
  return parts.map((p) => {
    if (p.type === 'V') return { ...p, wave: { kind: 'dc', offset: 0 } };
    if (p.type === 'I') return { ...p, value: 0 };
    return p;
  });
}

// The Thevenin resistance between the two ends of `part`, with the part taken out.
function resistanceAt(parts, part) {
  const rest = parts.filter((p) => p !== part);
  const test = 1e-6;
  const without = operatingPoint({ parts: rest });
  const withSource = operatingPoint({ parts: rest.concat({ id: 'IT_test', type: 'I', p: part.a, n: part.b, value: test }) });
  if (!without.v || !withSource.v) return Infinity;
  const across = (r) => (r.v[part.a] ?? 0) - (r.v[part.b] ?? 0);
  return Math.abs(across(withSource) - across(without)) / test;
}

// The slowest time constant of the circuit, and the fastest LC resonance frequency.
function timing(circuit) {
  const parts = quiet(circuit.parts);
  const inductors = parts.filter((p) => p.type === 'L');
  const capacitors = parts.filter((p) => p.type === 'C');
  let tau = 0;
  for (const c of capacitors) {
    const r = resistanceAt(parts, c);
    // no DC path: the capacitor's voltage does not relax
    if (r < 5e8) tau = Math.max(tau, r * c.value);
  }
  const shorted = parts.map((p) => (p.type === 'C' ? { id: p.id, type: 'R', a: p.a, b: p.b, value: 1e-3 } : p));
  for (const l of inductors) {
    const r = resistanceAt(shorted, shorted.find((p) => p.id === l.id)) + (l.rs || 0);
    // an underdamped ringing decays with 2L/R
    if (r > 0 && r < 5e8) tau = Math.max(tau, (2 * l.value) / r);
  }
  let resonance = 0;
  for (const l of inductors) {
    for (const c of capacitors) {
      // the probe and stray capacitances are too small to set the step size
      if (!c.id.startsWith('CP_')) resonance = Math.max(resonance, 1 / (2 * Math.PI * Math.sqrt(l.value * c.value)));
    }
  }
  return { tau, resonance };
}

// The shortest time in which every generator repeats: a whole number of the slowest periods.
function commonPeriod(freqs) {
  const slow = Math.min(...freqs);
  for (let m = 1; m <= 20; m++) {
    const fits = freqs.every((f) => Math.abs((f / slow) * m - Math.round((f / slow) * m)) < 1e-6 * (f / slow) * m);
    if (fits) return { period: m / slow, related: true };
  }
  return { period: 10 / slow, related: false };
}

// How many periods to let pass, how many samples a period gets, and what had to be given up.
function plan(circuit) {
  const { period, related } = commonPeriod(circuit.freqs);
  const { tau, resonance } = timing(circuit);
  const budget = Math.round(STEP_BUDGET * Math.min(1, 12 / circuit.parts.length));
  const notes = [];
  if (!related) notes.push('The two generator frequencies are not simple multiples, so the traces have a seam.');
  // three periods are recorded after the settling ones
  const wanted = Math.max(1, Math.ceil((SETTLE_TAUS * tau) / period));
  const most = Math.max(1, Math.floor(budget / MIN_PER_PERIOD) - 3);
  const settle = Math.min(wanted, most);
  if (settle < wanted) notes.push('The circuit settles slowly compared with the signal: the average level is estimated.');
  const n = Math.max(MIN_PER_PERIOD, Math.min(MAX_PER_PERIOD, Math.floor(budget / (settle + 3))));
  const fastest = Math.max(resonance, ...circuit.freqs);
  if (n / (fastest * period) < 20) notes.push('The fastest part of this circuit is coarsely drawn: the frequencies are very far apart.');
  return { period, n, settle, notes };
}

/* ───────── simulating ───────── */

// The mean of `values` from index `from` to `to` (excluded).
function mean(values, from = 0, to = values.length) {
  let sum = 0;
  for (let k = from; k < to; k++) sum += values[k];
  return sum / (to - from);
}

// The last of three recorded periods, with a slow drift of the average removed: if the period
// averages approach a limit geometrically (one slow time constant), the limit is used.
function settledPeriod(values, n) {
  const m1 = mean(values, 0, n), m2 = mean(values, n, 2 * n), m3 = mean(values, 2 * n, 3 * n);
  const last = values.slice(2 * n, 3 * n);
  const d1 = m2 - m1, d2 = m3 - m2;
  const ratio = d1 === 0 ? 0 : d2 / d1;
  if (Math.abs(d2) > 1e-9 && ratio > 0 && ratio < 0.999) {
    const shift = (d2 * ratio) / (1 - ratio);
    for (let k = 0; k < n; k++) last[k] += shift;
  }
  return last;
}

// One period of the periodic steady state.
function record(circuit) {
  const { period, n, settle, notes } = plan(circuit);
  const dt = period / n;
  const result = transient({ parts: circuit.parts }, { tStop: (settle + 3) * period, dt, tRecord: settle * period });
  if (!result.v) return { error: result.error, notes };
  const v = {}, i = {};
  for (const name in result.v) v[name] = settledPeriod(result.v[name], n);
  for (const id in result.i) i[id] = settledPeriod(result.i[id], n);
  return { wave: { period, n, settle, v, i, flags: result.flags }, error: result.ok ? null : result.error, notes };
}

// The DC operating point and, when a generator varies in time, one period of the steady state.
export function simulate(circuit) {
  if (!circuit.parts.length) return { ok: false, error: 'The drawing is empty: load an example or place parts.', op: null, wave: null, notes: [] };
  const op = operatingPoint({ parts: circuit.parts });
  if (!op.v) return { ok: false, error: op.error, op: null, wave: null, notes: [] };
  let wave = null, notes = [], error = op.ok ? null : op.error;
  if (circuit.freqs.length) {
    const run = record(circuit);
    wave = run.wave || null;
    notes = run.notes;
    error = error || run.error;
  }
  return { ok: !error, error, op, wave, notes };
}

/* ───────── limiting parts ───────── */

// Which rail or limit an op amp reaches: 'current limit', 'clipping' or null. The rail test is made
// ahead of the 75 ohm output resistance, so that a loaded output still counts.
export function opampLimit(sim, part) {
  const pick = (table, name) => (sim.wave && table === 'v' ? sim.wave.v[name] : sim.wave ? sim.wave.i[name] : [sim.op[table][name] ?? 0]);
  const out = pick('v', part.out), up = pick('v', part.vp), down = pick('v', part.vn), current = pick('i', part.id);
  let clipped = false;
  for (let k = 0; k < out.length; k++) {
    const high = up[k] - 1.5, low = down[k] + 1.5;
    if (high <= low) return null;                  // no supply: nothing to report here
    if (Math.abs(current[k]) > 0.0249) return 'current limit';
    const inner = out[k] + 75 * current[k];
    if (inner > high - 0.002 || inner < low + 0.002) clipped = true;
  }
  return clipped ? 'clipping' : null;
}

/* ───────── reading the results ───────── */

// The value of a periodic record at time t, linear between samples.
export function sampleAt(values, period, t) {
  const n = values.length;
  let x = (t / period) % 1;
  if (x < 0) x += 1;
  x *= n;
  const k = Math.floor(x) % n;
  return values[k] + (values[(k + 1) % n] - values[k]) * (x - Math.floor(x));
}

// Mean, minimum, maximum and root mean square of one node or part quantity.
export function summarize(values) {
  let min = Infinity, max = -Infinity, sum = 0, square = 0;
  for (const x of values) {
    if (x < min) min = x;
    if (x > max) max = x;
    sum += x;
    square += x * x;
  }
  return { mean: sum / values.length, min, max, vpp: max - min, rms: Math.sqrt(square / values.length) };
}

// The figures of a node voltage: from the steady state, or from the DC point when nothing varies.
export function stats(sim, node) {
  if (sim.wave && sim.wave.v[node]) return summarize(sim.wave.v[node]);
  return summarize([sim.op && sim.op.v[node] !== undefined ? sim.op.v[node] : 0]);
}

// The figures of a part current, likewise.
export function currentStats(sim, id) {
  if (sim.wave && sim.wave.i[id]) return summarize(sim.wave.i[id]);
  return summarize([sim.op && sim.op.i[id] !== undefined ? sim.op.i[id] : 0]);
}

// Amplitude and phase (degrees, as a sine) of the component of a node voltage at `freq`.
export function phasor(wave, node, freq) {
  const values = wave.v[node];
  let re = 0, im = 0;
  for (let k = 0; k < wave.n; k++) {
    const angle = 2 * Math.PI * freq * (k * wave.period) / wave.n;
    re += values[k] * Math.sin(angle);
    im += values[k] * Math.cos(angle);
  }
  return { amplitude: (2 / wave.n) * Math.hypot(re, im), phase: (Math.atan2(im, re) * 180) / Math.PI };
}
