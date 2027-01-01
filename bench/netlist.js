// B EE 200 virtual bench: drawing to netlist, connectivity, validation and drawing edits. No DOM.
//
// Drawing (the JSON that editor.save() returns), coordinates in whole grid units, y down:
//   { version: 1,
//     parts: [{ id, type, x, y, rot: 0|90|180|270, flip: bool,
//               value (R, C, L, POT), rs (L, ohms), pos (POT, 0..100 %), name (LABEL) }],
//     wires: [{ points: [[x, y], ...] }] }     every segment horizontal or vertical
//
// buildNetlist(drawing) -> { parts, probes, errors }
//   parts   netlist parts of the specification, for the drawn components only:
//           { id, type: 'R', a, b, value }, { id, type: 'C', a, b, value }, { id, type: 'L', a, b, value, rs },
//           { id, type: 'OPAMP', inp, inn, out, vp, vn }.
//           A potentiometer RV1 is two 'R' parts: 'RV1a' from end a to the wiper (value x pos/100) and
//           'RV1b' from the wiper to end b (the rest), each at least 0.01 ohm.
//           No source, meter or probe parts: the host adds them from `probes`.
//   probes  { psu1p, psu1n, psu2p, psu2n, psu3p, psu3n,   PSU output terminals (+ and -)
//             gen1, gen2,                                  generator outputs (return is node '0')
//             scope1, scope2,                              probe tips
//             scope1Gnd, scope2Gnd,                        ground clips ('0' whenever placed)
//             dmmRed, dmmBlack }
//           each is a node name, or null when that terminal is not in the drawing. A terminal that is
//           placed but not wired has a node name of its own.
//   errors  [{ severity: 'error'|'warning', code, message, ids: [drawing part ids] }]
//
// Node names: '0' for earth (every net with a ground symbol or a scope ground clip); otherwise the net
// label's name; otherwise n1, n2, ... ordered by the net's topmost, then leftmost, pin.
// The part ids of the host's instrument models must not collide with drawing ids: use ids that the editor
// never assigns and students are unlikely to type, such as 'VS_gen1' or 'PS_psu1'.

import { parseEng } from '../lib/ui.js';

export const VERSION = 1;

// Pin positions in grid units at rot 0, no flip.
const TWO = [['a', -2, 0], ['b', 2, 0]];
const ONE = (name) => [[name, 0, 0]];

// Every part type. `prefix` names numbered designators; `fixedId` marks a terminal that exists at most once.
export const TYPES = {
  R: { name: 'Resistor', prefix: 'R', unit: 'Ω', value: 1000, pins: TWO },
  C: { name: 'Capacitor', prefix: 'C', unit: 'F', value: 1e-7, pins: TWO },
  L: { name: 'Inductor', prefix: 'L', unit: 'H', value: 0.01, pins: TWO },
  POT: { name: 'Potentiometer', prefix: 'RV', unit: 'Ω', value: 10000, pins: [['a', -2, 0], ['w', 0, -2], ['b', 2, 0]] },
  OPAMP: { name: 'Op amp', prefix: 'U', pins: [['inn', -3, -1], ['inp', -3, 1], ['out', 3, 0], ['vp', 0, -3], ['vn', 0, 3]] },
  GND: { name: 'Ground', prefix: 'GND', pins: ONE('g') },
  LABEL: { name: 'Net label', prefix: 'LBL', pins: ONE('t') },
  PSU1: { name: 'PSU CH1', fixedId: 'psu1', pins: [['p', 0, -2], ['n', 0, 2]] },
  PSU2: { name: 'PSU CH2', fixedId: 'psu2', pins: [['p', 0, -2], ['n', 0, 2]] },
  PSU3: { name: 'PSU CH3', fixedId: 'psu3', pins: [['p', 0, -2], ['n', 0, 2]] },
  GEN1: { name: 'Gen CH1', fixedId: 'gen1', pins: ONE('t') },
  GEN2: { name: 'Gen CH2', fixedId: 'gen2', pins: ONE('t') },
  SCOPE1: { name: 'Scope CH1 probe', fixedId: 'scope1', pins: ONE('t') },
  CLIP1: { name: 'Scope CH1 ground clip', fixedId: 'scope1Gnd', pins: ONE('t') },
  SCOPE2: { name: 'Scope CH2 probe', fixedId: 'scope2', pins: ONE('t') },
  CLIP2: { name: 'Scope CH2 ground clip', fixedId: 'scope2Gnd', pins: ONE('t') },
  DMMRED: { name: 'DMM red lead', fixedId: 'dmmRed', pins: ONE('t') },
  DMMBLK: { name: 'DMM black lead', fixedId: 'dmmBlack', pins: ONE('t') },
};

const PROBE_KEYS = ['psu1p', 'psu1n', 'psu2p', 'psu2n', 'psu3p', 'psu3n', 'gen1', 'gen2',
  'scope1', 'scope2', 'scope1Gnd', 'scope2Gnd', 'dmmRed', 'dmmBlack'];

// A deep copy of plain JSON data.
export function clone(data) {
  return JSON.parse(JSON.stringify(data));
}

// A drawing with nothing on it.
export function emptyDrawing() {
  return { version: VERSION, parts: [], wires: [] };
}

// A new part of `type` at (x, y) with its default value and a designator unused in `parts`.
export function makePart(type, x, y, parts = [], extra = {}) {
  const info = TYPES[type];
  const part = { id: info.fixedId || nextId(info.prefix, parts), type, x, y, rot: 0, flip: false };
  if (info.value !== undefined) part.value = info.value;
  if (type === 'L') part.rs = 0;
  if (type === 'POT') part.pos = 50;
  if (type === 'LABEL') part.name = '+12V';
  return Object.assign(part, extra);
}

// The first designator prefix1, prefix2, ... that no part uses.
export function nextId(prefix, parts) {
  const used = new Set(parts.flatMap(netlistIds));
  let n = 1;
  while (used.has(prefix + n)) n++;
  return prefix + n;
}

// The ids a part occupies: its own, and the two halves of a potentiometer.
function netlistIds(part) {
  return part.type === 'POT' ? [part.id, part.id + 'a', part.id + 'b'] : [part.id];
}

// Turn a vector by the part's rotation (clockwise on screen).
export function rotateVec(x, y, rot) {
  if (rot === 90) return [-y || 0, x];
  if (rot === 180) return [-x || 0, -y || 0];
  if (rot === 270) return [y, -x || 0];
  return [x, y];
}

// World pin positions of a part: [{ name, x, y, dir: [dx, dy] }]. `dir` is the way the pin points.
// Flip mirrors the part left to right before rotation; on an op amp it only swaps the two inputs.
export function pinsOf(part) {
  return TYPES[part.type].pins.map(([name, px, py]) => {
    let x = px, y = py;
    if (part.flip) {
      if (part.type !== 'OPAMP') x = -x || 0;
      else if (name === 'inn' || name === 'inp') y = -y;
    }
    const inOut = part.type === 'OPAMP' && (name === 'inn' || name === 'inp' || name === 'out');
    const dir = rotateVec(Math.sign(x), inOut ? 0 : Math.sign(y), part.rot);
    const [rx, ry] = rotateVec(x, y, part.rot);
    return { name, x: part.x + rx, y: part.y + ry, dir };
  });
}

// ---------- geometry ----------

const key = (x, y) => x + ',' + y;
const samePoint = (p, q) => p[0] === q[0] && p[1] === q[1];

// Is point p on the horizontal or vertical segment from a to b, ends included?
export function onSegment(p, a, b) {
  if (a[0] === b[0]) return p[0] === a[0] && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]);
  return p[1] === a[1] && p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]);
}

// Is point p anywhere on the polyline?
export function onWire(p, points) {
  for (let s = 1; s < points.length; s++) if (onSegment(p, points[s - 1], points[s])) return true;
  return false;
}

// The two ends of a wire.
const ends = (wire) => [wire.points[0], wire.points[wire.points.length - 1]];

// Junction dots and dangling ends. A dot sits where three or more connections meet and at least one of
// them is a wire end or a pin, so two wires that only cross get none.
export function findMarks(parts, wires) {
  const at = new Map();
  const spot = (p) => {
    const k = key(p[0], p[1]);
    if (!at.has(k)) at.set(k, { p, pins: 0, ends: 0 });
    return at.get(k);
  };
  for (const part of parts) for (const pin of pinsOf(part)) spot([pin.x, pin.y]).pins++;
  for (const wire of wires) for (const end of ends(wire)) spot(end).ends++;
  const junctions = [], openEnds = [];
  for (const { p, pins, ends: n } of at.values()) {
    const through = wires.filter((w) => !ends(w).some((e) => samePoint(e, p)) && onWire(p, w.points)).length;
    const count = pins + n + 2 * through;
    if (count >= 3 && pins + n > 0) junctions.push(p);
    if (count === 1 && n === 1) openEnds.push(p);
  }
  return { junctions, openEnds };
}

// ---------- connectivity ----------

// Disjoint sets over the integers 0..n-1.
function unionFind(n) {
  const parent = Array.from({ length: n }, (_, i) => i);
  function find(i) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  return { find, union: (a, b) => { parent[find(a)] = find(b); } };
}

// Which pins and wires are one net.
// -> { pins: [{ part, pin, x, y, group, net }], wireNet: [name or null], nets: Map name -> { pins, wires, labels } }
// `group` is the copper the pin touches (wires and coinciding pins); `net` also joins labels and earth.
export function connectivity(drawing) {
  const { parts, wires } = drawing;
  const pins = [];
  for (const part of parts) {
    for (const pin of pinsOf(part)) pins.push({ part, pin: pin.name, x: pin.x, y: pin.y });
  }
  const n = pins.length;
  const copper = unionFind(n + wires.length);

  const first = new Map();
  pins.forEach((pin, i) => {
    const k = key(pin.x, pin.y);
    if (first.has(k)) copper.union(i, first.get(k));
    else first.set(k, i);
    wires.forEach((wire, w) => {
      if (onWire([pin.x, pin.y], wire.points)) copper.union(i, n + w);
    });
  });
  wires.forEach((wire, w) => {
    for (const end of ends(wire)) {
      wires.forEach((other, v) => {
        if (v !== w && onWire(end, other.points)) copper.union(n + w, n + v);
      });
    }
  });

  // join copper groups that share a label name, then all earthed groups
  const joined = unionFind(n + wires.length);
  for (let i = 0; i < n + wires.length; i++) joined.union(i, copper.find(i));
  const byName = new Map();
  let earth = -1;
  pins.forEach((pin, i) => {
    pin.group = copper.find(i);
    if (pin.part.type === 'LABEL') {
      if (byName.has(pin.part.name)) joined.union(i, byName.get(pin.part.name));
      else byName.set(pin.part.name, i);
    }
    if (pin.part.type === 'GND' || pin.part.type === 'CLIP1' || pin.part.type === 'CLIP2') {
      if (earth >= 0) joined.union(i, earth);
      else earth = i;
    }
  });

  // name the nets that have pins
  const groups = new Map();
  pins.forEach((pin, i) => {
    const root = joined.find(i);
    if (!groups.has(root)) groups.set(root, { pins: [], wires: [], labels: new Set() });
    const group = groups.get(root);
    group.pins.push(pin);
    if (pin.part.type === 'LABEL') group.labels.add(pin.part.name);
  });
  const earthRoot = earth >= 0 ? joined.find(earth) : -1;
  const topLeft = (group) => group.pins.reduce((best, p) => (p.y < best.y || (p.y === best.y && p.x < best.x) ? p : best));
  const order = [...groups.entries()]
    .map(([root, group]) => ({ root, group, corner: topLeft(group) }))
    .sort((a, b) => a.corner.y - b.corner.y || a.corner.x - b.corner.x);
  const nets = new Map();
  const nameOf = new Map();
  let count = 0;
  for (const { root, group } of order) {
    let name;
    if (root === earthRoot) name = '0';
    else if (group.labels.size) name = [...group.labels].sort()[0];
    else name = 'n' + (++count);
    nameOf.set(root, name);
    nets.set(name, group);
    for (const pin of group.pins) pin.net = name;
  }
  const wireNet = wires.map((wire, w) => {
    const name = nameOf.get(joined.find(n + w));
    if (name === undefined) return null;
    nets.get(name).wires.push(w);
    return name;
  });
  return { pins, wireNet, nets };
}

// A string that changes exactly when the copper connections between pins change.
export function linkSignature(drawing) {
  const groups = new Map();
  for (const pin of connectivity(drawing).pins) {
    if (!groups.has(pin.group)) groups.set(pin.group, []);
    groups.get(pin.group).push(pin.part.id + '.' + pin.pin);
  }
  return [...groups.values()].map((g) => g.sort().join(' ')).sort().join('|');
}

// ---------- netlist ----------

// Netlist, probe nodes and validation messages for a drawing (shapes in the header comment).
export function buildNetlist(drawing) {
  const conn = connectivity(drawing);
  const node = new Map();                                  // 'id.pin' -> node name
  for (const pin of conn.pins) node.set(pin.part.id + '.' + pin.pin, pin.net);
  const at = (part, pin) => node.get(part.id + '.' + pin);

  const parts = [];
  const probes = {};
  for (const k of PROBE_KEYS) probes[k] = null;
  for (const part of drawing.parts) {
    const { id, type } = part;
    if (type === 'R' || type === 'C') {
      parts.push({ id, type, a: at(part, 'a'), b: at(part, 'b'), value: part.value });
    } else if (type === 'L') {
      parts.push({ id, type, a: at(part, 'a'), b: at(part, 'b'), value: part.value, rs: part.rs || 0 });
    } else if (type === 'POT') {
      const upper = part.value * part.pos / 100;
      parts.push({ id: id + 'a', type: 'R', a: at(part, 'a'), b: at(part, 'w'), value: Math.max(upper, 0.01) });
      parts.push({ id: id + 'b', type: 'R', a: at(part, 'w'), b: at(part, 'b'), value: Math.max(part.value - upper, 0.01) });
    } else if (type === 'OPAMP') {
      parts.push({ id, type, inp: at(part, 'inp'), inn: at(part, 'inn'), out: at(part, 'out'), vp: at(part, 'vp'), vn: at(part, 'vn') });
    } else if (type.startsWith('PSU')) {
      probes[id + 'p'] = at(part, 'p');
      probes[id + 'n'] = at(part, 'n');
    } else if (TYPES[type].fixedId) {
      probes[id] = at(part, 't');
    }
  }
  return { parts, probes, errors: validate(drawing, conn) };
}

// Validation messages in words a student can act on.
function validate(drawing, conn) {
  const errors = [];
  const report = (severity, code, message, ids = []) => errors.push({ severity, code, message, ids });
  const pinsByPart = new Map();
  for (const pin of conn.pins) {
    if (!pinsByPart.has(pin.part.id)) pinsByPart.set(pin.part.id, {});
    pinsByPart.get(pin.part.id)[pin.pin] = pin;
  }
  const groupSize = new Map();                              // copper group -> number of pins
  for (const pin of conn.pins) groupSize.set(pin.group, (groupSize.get(pin.group) || 0) + 1);
  const marker = (type) => type === 'GND' || type === 'LABEL' || type.startsWith('CLIP');

  // is the pin wired to anything that counts?
  function connected(pin) {
    const type = pin.part.type;
    if (type === 'GND' || type === 'LABEL' || type.startsWith('CLIP')) return groupSize.get(pin.group) > 1;
    return conn.nets.get(pin.net).pins.filter((p) => p.part.type !== 'LABEL').length > 1;
  }

  const real = drawing.parts.filter((p) => !marker(p.type));
  const grounded = conn.pins.some((p) => p.net === '0' && !marker(p.part.type));
  if (real.length && !grounded) {
    const gen = real.some((p) => p.type.startsWith('GEN'));
    report('error', 'no-ground', 'Nothing is connected to ground. Add a ground symbol and wire it to your circuit; voltages are measured from it.' +
      (gen ? ' The generator returns its current through earth ground.' : ''));
  }

  const PIN_WORDS = { a: 'one end', b: 'one end', w: 'the wiper', inn: 'the − input', inp: 'the + input', out: 'the output', p: 'the + terminal', n: 'the − terminal' };
  for (const part of drawing.parts) {
    const pins = Object.values(pinsByPart.get(part.id));
    const loose = pins.filter((p) => !connected(p) && p.pin !== 'vp' && p.pin !== 'vn');
    if (!loose.length) continue;
    let message;
    if (part.type === 'LABEL') message = `Net label ${part.name} is not touching a wire or a pin.`;
    else if (part.type === 'GND') message = 'A ground symbol is not connected to anything.';
    else if (TYPES[part.type].fixedId && pins.length === 1) message = `The ${TYPES[part.type].name} is not connected to anything.`;
    else message = `${nameFor(part)}: ${loose.map((p) => PIN_WORDS[p.pin]).join(' and ')} ${loose.length > 1 ? 'are' : 'is'} not connected.`;
    report('warning', 'unconnected-pin', message, [part.id]);
  }

  // op amp supplies: each supply pin must reach ground or a PSU terminal through wires, resistors or inductors
  const conducts = new Map();
  const edge = (a, b) => {
    if (!conducts.has(a)) conducts.set(a, []);
    conducts.get(a).push(b);
  };
  for (const part of drawing.parts) {
    const pins = pinsByPart.get(part.id);
    const pairs = part.type === 'R' || part.type === 'L' ? [['a', 'b']] : part.type === 'POT' ? [['a', 'w'], ['w', 'b']] : [];
    for (const [a, b] of pairs) {
      edge(pins[a].net, pins[b].net);
      edge(pins[b].net, pins[a].net);
    }
  }
  const psuNets = new Set(conn.pins.filter((p) => p.part.type.startsWith('PSU')).map((p) => p.net));
  function reach(start) {
    const seen = new Set([start]);
    const queue = [start];
    let ground = false;
    while (queue.length) {
      const net = queue.shift();
      if (psuNets.has(net)) return 'psu';
      if (net === '0') { ground = true; continue; }
      for (const next of conducts.get(net) || []) {
        if (!seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    return ground ? 'ground' : null;
  }
  for (const part of drawing.parts) {
    if (part.type !== 'OPAMP') continue;
    const { vp, vn } = pinsByPart.get(part.id);
    const up = reach(vp.net), down = reach(vn.net);
    const missing = [!up && 'V+', !down && 'V−'].filter(Boolean);
    if (missing.length) {
      report('error', 'opamp-supply', `Op amp ${part.id} has no supply on ${missing.join(' and ')}. Wire both supply pins to the power supply (a single supply may use ground for one).`, [part.id]);
    } else if (vp.net === vn.net) {
      report('error', 'opamp-supply', `Op amp ${part.id} has V+ and V− on the same node, so it has no supply.`, [part.id]);
    } else if (up !== 'psu' && down !== 'psu') {
      report('error', 'opamp-supply', `Op amp ${part.id} has no supply: neither V+ nor V− reaches the power supply.`, [part.id]);
    }
  }

  // shorted sources; `bare` is the same drawing without ground clips, to say when a clip is the cause
  const clips = drawing.parts.filter((p) => p.type.startsWith('CLIP'));
  const bare = clips.length ? connectivity({ parts: drawing.parts.filter((p) => !p.type.startsWith('CLIP')), wires: drawing.wires }) : conn;
  const bareNet = (part, pin) => bare.pins.find((p) => p.part.id === part.id && p.pin === pin).net;
  for (const part of drawing.parts) {
    const pins = pinsByPart.get(part.id);
    let short = false, byClip = false, what = '';
    if (part.type.startsWith('PSU')) {
      short = pins.p.net === pins.n.net;
      byClip = short && bareNet(part, 'p') !== bareNet(part, 'n');
      what = `${TYPES[part.type].name} is shorted: its + and − terminals are the same node.`;
    } else if (part.type.startsWith('GEN')) {
      short = pins.t.net === '0';
      byClip = short && bareNet(part, 't') !== '0';
      what = `${TYPES[part.type].name} is shorted: its output is connected straight to ground.`;
    }
    if (!short) continue;
    const ids = byClip ? [part.id, ...clips.map((c) => c.id)] : [part.id];
    report('error', 'short-source', what + (byClip ? ' A scope ground clip causes this: every clip is earth ground.' : ''), ids);
  }

  for (const clip of clips) {
    const pin = pinsByPart.get(clip.id).t;
    if (!connected(pin)) continue;
    const partner = conn.pins.find((p) => p.group === pin.group && !p.part.type.startsWith('CLIP'));
    if (partner && bareNet(partner.part, partner.pin) === '0') continue;
    report('warning', 'clip-not-ground', `The ${TYPES[clip.type].name} is on a node that has no ground symbol. The clip is earth ground, so it pulls that node to 0 V, as on a real bench.`, [clip.id]);
  }

  const red = pinsByPart.get('dmmRed'), black = pinsByPart.get('dmmBlack');
  if (red && black && red.t.net === black.t.net && connected(red.t) && connected(black.t)) {
    report('warning', 'dmm-same-net', 'Both DMM leads are on the same node, so the meter reads zero.', ['dmmRed', 'dmmBlack']);
  }

  for (const group of conn.nets.values()) {
    if (group.labels.size < 2) continue;
    const ids = group.pins.filter((p) => p.part.type === 'LABEL').map((p) => p.part.id);
    report('error', 'labels-joined', `Net labels ${[...group.labels].sort().join(' and ')} are on the same node. Two different names mean two different nodes.`, ids);
  }

  if (grounded) reportFloating(drawing, conn, pinsByPart, report);
  return errors;
}

// Warn about each group of parts that has no path of any kind to ground.
function reportFloating(drawing, conn, pinsByPart, report) {
  const names = [...conn.nets.keys()];
  if (!names.includes('0')) return;
  const sets = unionFind(names.length);
  const index = (net) => names.indexOf(net);
  const joins = (part) => part.type === 'R' || part.type === 'C' || part.type === 'L' || part.type === 'POT' ||
    part.type === 'OPAMP' || part.type.startsWith('PSU');
  for (const part of drawing.parts) {
    const pins = Object.values(pinsByPart.get(part.id));
    if (joins(part)) for (const pin of pins) sets.union(index(pin.net), index(pins[0].net));
    if (part.type.startsWith('GEN')) sets.union(index(pins[0].net), index('0'));
  }
  const floating = new Map();
  for (const part of drawing.parts) {
    if (!joins(part)) continue;
    const root = sets.find(index(Object.values(pinsByPart.get(part.id))[0].net));
    if (root === sets.find(index('0'))) continue;
    if (!floating.has(root)) floating.set(root, []);
    floating.get(root).push(part.id);
  }
  for (const ids of floating.values()) {
    report('warning', 'floating', `${ids.join(', ')}: no connection to ground, so these voltages float and readings there mean nothing.`, ids);
  }
}

// "R1", or "PSU CH1" for a terminal.
export function nameFor(part) {
  if (TYPES[part.type].fixedId) return TYPES[part.type].name;
  if (part.type === 'LABEL') return 'Net label ' + part.name;
  if (part.type === 'GND') return 'Ground';
  return part.id;
}

// ---------- value entry ----------

// A value typed by a student ("4.7k", "100 nF", "10m") -> { ok, value } or { ok: false, error }.
// With `allowZero`, zero is accepted (winding resistance).
export function parseValue(text, allowZero = false) {
  const whole = /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*((meg|[GMkKmuµμnp])\d*)?\s*(Ω|ohms?|F|H|R)?\s*$/i;
  const value = whole.test(String(text)) ? parseEng(text) : NaN;
  if (!Number.isFinite(value)) return { ok: false, error: `Cannot read "${text}". Type a number such as 4.7k, 100n or 10m.` };
  if (value < 0 || (value === 0 && !allowZero)) return { ok: false, error: allowZero ? 'The value cannot be negative.' : 'The value must be greater than zero.' };
  return { ok: true, value };
}

// Why `name` cannot be a net label, or null if it can.
export function labelProblem(name) {
  if (!/^[A-Za-z+\-_][A-Za-z0-9+\-_.]{0,11}$/.test(name)) return 'Use 1 to 12 letters, digits, +, −, _ or ., starting with a letter or a sign.';
  if (/^(gnd|n\d+)$/i.test(name)) return 'That name is reserved. For ground, use the ground symbol.';
  return null;
}

// Why part `part` cannot be renamed to `id`, or null if it can.
export function idProblem(id, part, parts) {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,7}$/.test(id)) return 'A name is 1 to 8 letters or digits, starting with a letter.';
  const taken = new Set(parts.filter((p) => p !== part).flatMap(netlistIds));
  const reserved = Object.values(TYPES).map((t) => t.fixedId).filter(Boolean);
  if (netlistIds({ ...part, id }).some((i) => taken.has(i) || reserved.includes(i))) return `The name ${id} is already used.`;
  return null;
}

// ---------- loading ----------

// Check untrusted JSON (object or string) -> { ok, drawing } or { ok: false, error }.
export function parseDrawing(input) {
  try {
    const data = typeof input === 'string' ? JSON.parse(input) : input;
    return { ok: true, drawing: checkDrawing(data) };
  } catch (err) {
    return { ok: false, error: 'Not a bench drawing: ' + err.message };
  }
}

// Throw unless `condition`.
function need(condition, message) {
  if (!condition) throw new Error(message);
}

const isCoord = (v) => Number.isInteger(v) && Math.abs(v) <= 2000;

// A clean copy of a drawing, or an error naming what is wrong.
function checkDrawing(data) {
  need(data && typeof data === 'object', 'no data');
  need(data.version === VERSION, `version must be ${VERSION}`);
  need(Array.isArray(data.parts) && Array.isArray(data.wires), 'parts and wires must be lists');
  need(data.parts.length <= 300 && data.wires.length <= 1000, 'the drawing is too large');
  const parts = [];
  for (const p of data.parts) {
    need(p && typeof p === 'object' && Object.hasOwn(TYPES, p.type), 'unknown part type');
    need(typeof p.id === 'string', 'a part has no id');
    need(isCoord(p.x) && isCoord(p.y), `${p.id}: position must be whole grid units`);
    need([0, 90, 180, 270].includes(p.rot), `${p.id}: rotation must be 0, 90, 180 or 270`);
    const info = TYPES[p.type];
    const part = { id: p.id, type: p.type, x: p.x, y: p.y, rot: p.rot, flip: p.flip === true };
    if (info.fixedId) {
      need(p.id === info.fixedId && !parts.some((q) => q.id === p.id), `${info.name} may appear only once, with id ${info.fixedId}`);
    } else {
      need(!idProblem(p.id, part, parts), `bad or repeated name "${p.id}"`);
    }
    if (info.value !== undefined) {
      need(Number.isFinite(p.value) && p.value > 0, `${p.id}: value must be a positive number`);
      part.value = p.value;
    }
    if (p.type === 'L') {
      const rs = p.rs === undefined ? 0 : p.rs;
      need(Number.isFinite(rs) && rs >= 0, `${p.id}: winding resistance cannot be negative`);
      part.rs = rs;
    }
    if (p.type === 'POT') {
      need(Number.isFinite(p.pos) && p.pos >= 0 && p.pos <= 100, `${p.id}: wiper position must be 0 to 100`);
      part.pos = p.pos;
    }
    if (p.type === 'LABEL') {
      need(typeof p.name === 'string' && !labelProblem(p.name), 'bad net label name');
      part.name = p.name;
    }
    parts.push(part);
  }
  const wires = data.wires.map((w) => {
    need(w && Array.isArray(w.points) && w.points.length >= 2 && w.points.length <= 100, 'a wire needs 2 to 100 points');
    w.points.forEach((pt, i) => {
      need(Array.isArray(pt) && pt.length === 2 && isCoord(pt[0]) && isCoord(pt[1]), 'wire points must be whole grid units');
      if (i) need(pt[0] === w.points[i - 1][0] || pt[1] === w.points[i - 1][1], 'wire segments must be horizontal or vertical');
    });
    return { points: w.points.map((pt) => [pt[0], pt[1]]) };
  });
  return { version: VERSION, parts, wires };
}

// ---------- drawing edits ----------

// Remove repeated and needless points. `anchors` are points that something is attached to.
function simplify(points, anchors) {
  const out = points.map((p) => [p[0], p[1]]);
  for (let i = 1; i < out.length; i++) {
    if (samePoint(out[i], out[i - 1])) { out.splice(i, 1); i = 0; continue; }
    if (i < 2) continue;
    const a = out[i - 2], b = out[i - 1], c = out[i];
    if (!((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1]))) continue;
    if (!onSegment(b, a, c)) {
      // a spur that doubles back: keep it only if something is attached along it
      const near = onSegment(c, a, b) ? c : a;
      if (anchors.some((p) => !samePoint(p, near) && onSegment(p, near, b))) continue;
    }
    out.splice(i - 1, 1);
    i = 0;
  }
  return out;
}

// Tidy the wires after an edit without changing what is connected: simplify, split every wire where a pin
// or another wire's end touches its middle, join pieces that meet end to end, drop empty and repeated ones.
// Extra properties of a wire are kept on its first piece.
export function normalizeWires(parts, wires) {
  const pinPoints = parts.flatMap((part) => pinsOf(part).map((p) => [p.x, p.y]));
  const allEnds = wires.flatMap(ends);
  let list = wires.map((w) => ({ ...w, points: simplify(w.points, pinPoints.concat(allEnds.filter((e) => !ends(w).includes(e)))) }))
    .filter((w) => w.points.length > 1);

  const cuts = pinPoints.concat(list.flatMap(ends));
  list = list.flatMap((wire) => splitWire(wire, cuts));

  const pinned = new Set(pinPoints.map((p) => key(p[0], p[1])));
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < list.length && !merged; i++) {
      for (const end of ends(list[i])) {
        if (pinned.has(key(end[0], end[1]))) continue;
        const touching = list.filter((w) => onWire(end, w.points));
        const other = touching.find((w) => w !== list[i]);
        if (touching.length !== 2 || !other || !ends(other).some((e) => samePoint(e, end))) continue;
        const a = samePoint(list[i].points[0], end) ? [...list[i].points].reverse() : list[i].points;
        const b = samePoint(other.points[0], end) ? other.points : [...other.points].reverse();
        const joined = simplify(a.concat(b.slice(1)), pinPoints);
        list[i] = { ...other, ...list[i], points: joined };
        list = list.filter((w) => w !== other && w.points.length > 1);
        merged = true;
        break;
      }
    }
  }

  const seen = new Set();
  return list.filter((w) => {
    const forward = w.points.join(';'), back = [...w.points].reverse().join(';');
    const id = forward < back ? forward : back;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

// Break one wire at each of the `cuts` that lies in its interior.
function splitWire(wire, cuts) {
  const pieces = [];
  let current = [wire.points[0]];
  for (let s = 1; s < wire.points.length; s++) {
    const a = wire.points[s - 1], b = wire.points[s];
    const length = (p) => Math.abs(p[0] - a[0]) + Math.abs(p[1] - a[1]);
    const inside = cuts.filter((p) => onSegment(p, a, b) && !samePoint(p, a) && !samePoint(p, b))
      .sort((p, q) => length(p) - length(q));
    for (const p of inside) {
      if (samePoint(p, current[current.length - 1])) continue;
      current.push(p);
      pieces.push(current);
      current = [p];
    }
    current.push(b);
    const isCorner = s < wire.points.length - 1 && cuts.some((p) => samePoint(p, b));
    if (isCorner) {
      pieces.push(current);
      current = [b];
    }
  }
  pieces.push(current);
  return pieces.map((points, i) => (i === 0 ? { ...wire, points } : { points }));
}

// Right-angle path from `from` to `to`; `horizontalFirst` picks the leg order.
export function elbow(from, to, horizontalFirst) {
  if (from[0] === to[0] || from[1] === to[1]) return [from, to];
  return [from, horizontalFirst ? [to[0], from[1]] : [from[0], to[1]], to];
}

// Move the last point of a wire to `to`, keeping segments at right angles.
function moveEnd(points, to) {
  const p = points[points.length - 1], q = points[points.length - 2];
  const head = points.slice(0, -1);
  if (q[0] === to[0] || q[1] === to[1]) return head.concat([to]);
  const horizontal = p[1] === q[1];
  if (points.length === 2) {
    const mid = horizontal ? Math.round((q[0] + to[0]) / 2) : Math.round((q[1] + to[1]) / 2);
    return horizontal ? [q, [mid, q[1]], [mid, to[1]], to] : [q, [q[0], mid], [to[0], mid], to];
  }
  const before = points[points.length - 3];
  const slides = horizontal ? before[0] === q[0] : before[1] === q[1];
  if (!slides) return points.slice(0, -1).concat(elbow(q, to, horizontal).slice(1));
  return points.slice(0, -2).concat([horizontal ? [q[0], to[1]] : [to[0], q[1]], to]);
}

// Wires that stay attached when `oldPart` becomes `newPart` (moved or rotated). A pin with a single wire
// end drags that end along; a pin at a junction or touching another pin gets a new wire back to the old spot.
export function reattach(parts, wires, oldPart, newPart) {
  const from = pinsOf(oldPart), to = pinsOf(newPart);
  const others = parts.filter((p) => p.id !== oldPart.id).flatMap((p) => pinsOf(p).map((q) => [q.x, q.y]));
  const moves = [];
  const stubs = [];
  from.forEach((pin, i) => {
    const o = [pin.x, pin.y], n = [to[i].x, to[i].y];
    if (samePoint(o, n)) return;
    const attached = [];
    wires.forEach((wire, w) => {
      const [a, b] = ends(wire);
      if (samePoint(a, o)) attached.push({ w, atStart: true });
      if (samePoint(b, o)) attached.push({ w, atStart: false });
    });
    const shared = others.some((p) => samePoint(p, o)) || wires.some((wire) => !ends(wire).some((e) => samePoint(e, o)) && onWire(o, wire.points));
    if (attached.length === 1 && !shared) moves.push({ ...attached[0], n, dx: n[0] - o[0], dy: n[1] - o[1] });
    else if (attached.length || shared) stubs.push({ points: elbow(o, n, to[i].dir[0] === 0) });
  });
  const out = wires.map((wire, w) => {
    const mine = moves.filter((m) => m.w === w);
    if (!mine.length) return wire;
    if (mine.length === 2 && mine[0].dx === mine[1].dx && mine[0].dy === mine[1].dy) {
      return { ...wire, points: wire.points.map((p) => [p[0] + mine[0].dx, p[1] + mine[0].dy]) };
    }
    let points = wire.points;
    for (const m of mine) {
      points = m.atStart ? moveEnd([...points].reverse(), m.n).reverse() : moveEnd(points, m.n);
    }
    return { ...wire, points };
  });
  return out.concat(stubs);
}

// Shift wire number `index` by (dx, dy). Ends attached to a pin or another wire stay, with a jog added.
export function shiftWire(parts, wires, index, dx, dy) {
  const wire = wires[index];
  const anchored = (p) => parts.some((part) => pinsOf(part).some((q) => q.x === p[0] && q.y === p[1])) ||
    wires.some((w, i) => i !== index && onWire(p, w.points));
  let points = wire.points.map((p) => [p[0] + dx, p[1] + dy]);
  const [a, b] = ends(wire);
  if (anchored(a)) points = elbow(a, points[0], Math.abs(dx) > Math.abs(dy)).slice(0, -1).concat(points);
  if (anchored(b)) points = points.concat(elbow(points[points.length - 1], b, Math.abs(dy) > Math.abs(dx)).slice(1));
  return wires.map((w, i) => (i === index ? { ...w, points } : w));
}
