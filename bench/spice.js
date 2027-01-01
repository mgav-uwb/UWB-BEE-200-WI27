// B EE 200 virtual bench: export of the bench circuit as an LTspice netlist. No DOM code.
//
// toSpice(circuit, probes, { title, notes }) -> text of a .cir file
//     circuit  buildCircuit() of solve.js: the drawn parts with the instruments connected
//     probes   editor.netlist().probes, to say in comments where each instrument is connected
//     title    first line of the file
//     notes    extra comment lines (for example, an output that was off on the bench)
//
// What each bench part becomes:
//   R, C          the same element
//   L             the inductor with its winding resistance as Rser (LTspice syntax)
//   OPAMP         LTspice's UniversalOpAmp2 model (subcircuit level2) with the bench's gain, gain-bandwidth
//                 product, input resistance, current limit and headroom, followed by a resistor for the
//                 bench's output resistance. Its slew rate stays at the model's default; the bench has none.
//   PSU           a constant-voltage, constant-current supply: a current source of the current limit
//                 whose voltage an ideal diode clamps to the set voltage
//   V             the generator: a source with Rser=50. A sine is SINE(), a square or pulse that rises
//                 at t = 0 is PULSE(), and every other periodic shape is one period of PWL, repeated
//   I             the multimeter's test current on the resistance ranges
// Node names keep the bench's, without the characters a netlist cannot carry (+VCC becomes VCC).

import { OPAMP_GAIN, OPAMP_GBW, OPAMP_RIN, OPAMP_ROUT, OPAMP_IMAX, OPAMP_HEADROOM } from './sim.js';
import { waveValue, waveDc, waveEdges, dutyFraction } from './waves.js';

// Rise and fall time of a jump, as a fraction of the period. A much faster edge makes LTspice's
// integration ring at the probe capacitance: a spike that is not in the circuit.
const EDGE_FRACTION = 1e-3;
const PERIODS_SHOWN = 10;        // length of the transient run, in periods of the slowest generator
const STEPS_PER_PERIOD = 500;    // largest time step, as a fraction of the fastest generator's period
const PIN_NAMES = ['a', 'b', 'p', 'n', 'inp', 'inn', 'out', 'vp', 'vn'];

// A number as a netlist carries it: at most six significant digits, no unit suffix.
function num(value) {
  // rounding noise of the waveform arithmetic is not a value
  if (Math.abs(value) < 1e-15) return '0';
  return String(Number(value.toPrecision(6)));
}

// The map from bench node names to netlist node names, with no two alike.
export function nodeNames(parts) {
  const names = new Set();
  for (const part of parts) {
    for (const pin of PIN_NAMES) if (part[pin] !== undefined) names.add(part[pin]);
  }
  const map = new Map([['0', '0']]);
  const used = new Set(['0']);
  // names that begin with + come before their - twins, so that +12V keeps the plain name
  const sorted = [...names].filter((name) => name !== '0').sort();
  for (const name of sorted) {
    const negative = name.startsWith('-');
    let clean = name.replace(/^[+-]/, '').replace(/[^A-Za-z0-9_]/g, '_') || 'node';
    if (used.has(clean) && negative) clean = 'neg_' + clean;
    let candidate = clean;
    for (let k = 2; used.has(candidate); k++) candidate = clean + '_' + k;
    used.add(candidate);
    map.set(name, candidate);
  }
  return map;
}

// The element name for a bench part: its id, starting with the letter the netlist needs.
function elementName(letter, id) {
  const clean = id.replace(/[^A-Za-z0-9_]/g, '_');
  if (letter === 'X') return 'X' + clean;                         // a subcircuit: XU1
  return clean[0].toUpperCase() === letter ? clean : letter + '_' + clean;
}

// The rise and fall time given to a jump of a wave with this period.
function edgeTime(period) {
  return period * EDGE_FRACTION;
}

// One period of a wave as PWL points [time, volts], starting at t = 0. A jump becomes a short ramp.
function pwlPeriod(wave) {
  const period = 1 / wave.freq;
  const edge = edgeTime(period);
  const tiny = period * 1e-9;
  const start = (wave.phaseDeg || 0) / 360;
  const inCycle = (u) => u - Math.floor(u);
  // cycle positions where the slope changes or the value jumps
  const jumps = waveEdges(wave);
  const corners = [];
  if (wave.kind === 'triangle') corners.push(0.25, 0.75);
  if (wave.kind === 'ramp') {
    const s = dutyFraction(wave);
    if (s > 0 && s < 1) corners.push(inCycle(s / 2), inCycle(-s / 2));
  }
  const events = [];
  for (const u of jumps) events.push({ t: inCycle(u - start) * period, jump: true });
  for (const u of corners) events.push({ t: inCycle(u - start) * period, jump: false });
  events.sort((x, y) => x.t - y.t);

  const jumpAtStart = events.some((event) => event.jump && (event.t < tiny || event.t > period - tiny));
  // after a jump at t = 0 the wave holds the value it jumped to
  const points = [[0, waveValue(wave, jumpAtStart ? tiny : 0)]];
  for (const event of events) {
    if (event.t < tiny || event.t > period - tiny) continue;      // at t = 0: handled at the end of the period
    if (event.jump) {
      points.push([event.t, waveValue(wave, event.t - tiny)]);
      points.push([event.t + edge, waveValue(wave, event.t + tiny)]);
    } else {
      points.push([event.t, waveValue(wave, event.t)]);
    }
  }
  if (jumpAtStart) points.push([period - edge, waveValue(wave, period - tiny)]);
  points.push([period, points[0][1]]);
  return points;
}

// The source function of a generator wave.
function sourceFunction(wave) {
  const offset = waveDc(wave);
  const amplitude = (wave.vpp || 0) / 2;
  if (wave.kind === 'dc' || !(wave.freq > 0) || !amplitude) return num(offset);
  const phase = ((wave.phaseDeg || 0) % 360 + 360) % 360;
  if (wave.kind === 'sine') {
    return `SINE(${num(offset)} ${num(amplitude)} ${num(wave.freq)}${phase ? ' 0 0 ' + num(phase) : ''})`;
  }
  const period = 1 / wave.freq;
  const duty = dutyFraction(wave);
  if ((wave.kind === 'square' || wave.kind === 'pulse') && phase === 0 && duty > 0 && duty < 1) {
    const edge = edgeTime(period);
    return `PULSE(${num(offset - amplitude)} ${num(offset + amplitude)} 0 ${num(edge)} ${num(edge)} ` +
      `${num(duty * period - edge)} ${num(period)})`;
  }
  const points = pwlPeriod(wave).map(([t, v]) => `${num(t)} ${num(v)}`).join(' ');
  return `PWL REPEAT FOREVER (${points}) ENDREPEAT`;
}

// The analysis line: a transient run when a generator varies, else the operating point.
function analysis(circuit) {
  if (!circuit.freqs.length) return ['.op'];
  const slow = Math.min(...circuit.freqs);
  const fast = Math.max(...circuit.freqs);
  return [
    `* ${PERIODS_SHOWN} periods of the slowest generator. Lengthen the run if the circuit has not settled.`,
    `.tran 0 ${num(PERIODS_SHOWN / slow)} 0 ${num(1 / (fast * STEPS_PER_PERIOD))}`,
  ];
}

// Comment lines that say which node each instrument is on.
function instrumentLines(circuit, probes, node) {
  const where = (key) => (probes[key] === null || probes[key] === undefined ? null : node.get(circuit.node(probes[key])));
  const labels = [
    ['gen1', 'Generator CH1 output'], ['gen2', 'Generator CH2 output'],
    ['scope1', 'Scope CH1 probe'], ['scope2', 'Scope CH2 probe'],
    ['dmmRed', 'Multimeter red lead'], ['dmmBlack', 'Multimeter black lead'],
  ];
  const lines = [];
  for (const [key, label] of labels) {
    const name = where(key);
    if (name !== null && name !== undefined) lines.push(`* ${label}: node ${name}${name === '0' ? ' (ground)' : `, plot V(${name})`}`);
  }
  return lines;
}

// The netlist text of the bench circuit.
export function toSpice(circuit, probes, { title = 'Bench circuit', notes = [] } = {}) {
  const node = nodeNames(circuit.parts);
  const at = (name) => node.get(name);
  const lines = [
    `* ${title.replace(/[\r\n]+/g, ' ')}`,
    '* Exported from the B EE 200 virtual bench. Open this file in LTspice and choose Run.',
    ...instrumentLines(circuit, probes, node),
    ...notes.map((note) => '* ' + note),
    '',
  ];
  let opamps = false;
  let supplies = false;
  for (const part of circuit.parts) {
    if (part.type === 'R' || part.type === 'C') {
      lines.push(`${elementName(part.type, part.id)} ${at(part.a)} ${at(part.b)} ${num(part.value)}`);
    } else if (part.type === 'L') {
      lines.push(`${elementName('L', part.id)} ${at(part.a)} ${at(part.b)} ${num(part.value)} Rser=${num(part.rs || 0)}`);
    } else if (part.type === 'OPAMP') {
      opamps = true;
      const inner = part.id.replace(/[^A-Za-z0-9_]/g, '_') + '_out';
      lines.push(`* Op amp ${part.id}: pins +in, -in, V+, V-, out; then its output resistance`);
      lines.push(`R_${inner} ${inner} ${at(part.out)} ${num(OPAMP_ROUT)}`);
      lines.push(`${elementName('X', part.id)} ${at(part.inp)} ${at(part.inn)} ${at(part.vp)} ${at(part.vn)} ${inner} level2 ` +
        `Avol=${num(OPAMP_GAIN)} GBW=${num(OPAMP_GBW)} Rin=${num(OPAMP_RIN)} ilimit=${num(OPAMP_IMAX)} rail=${num(OPAMP_HEADROOM)}`);
    } else if (part.type === 'PSU') {
      supplies = true;
      const tag = part.id.replace(/^PS_/, '');
      const inner = tag + '_set';
      const unset = part.v === 0 ? `. Set the voltage on the bench before exporting, or edit the last number of V_${tag}` : '';
      lines.push(`* Supply ${tag}: ${num(part.v)} V, current limit ${num(part.ilimit)} A${unset}`);
      lines.push(`I_${tag} ${at(part.n)} ${at(part.p)} ${num(part.ilimit)}`);
      lines.push(`D_${tag} ${at(part.p)} ${inner} SUPPLY_CLAMP`);
      lines.push(`V_${tag} ${inner} ${at(part.n)} ${num(part.v)}`);
    } else if (part.type === 'V') {
      lines.push(`${elementName('V', part.id)} ${at(part.p)} ${at(part.n)} ${sourceFunction(part.wave)} Rser=${num(part.rs || 0)}`);
    } else if (part.type === 'I') {
      // the bench source pushes its current into node p
      lines.push(`${elementName('I', part.id)} ${at(part.n)} ${at(part.p)} ${num(part.value)}`);
    }
  }
  lines.push('');
  if (supplies) lines.push('.model SUPPLY_CLAMP D(Ron=10u Roff=1G Vfwd=0)');
  if (opamps) lines.push('.lib UniversalOpAmp2.lib');
  lines.push(...analysis(circuit), '.backanno', '.end', '');
  return lines.join('\n');
}
