// B EE 200 virtual bench: the bench page (bench.html). The editor, the four instrument panels, the
// simulation loop (models and solver calls are in solve.js), the example circuits and the guides.
//
// Loop: every change of the drawing or of a panel calls schedule(). update() rebuilds the circuit
// from the drawing and the panel settings; it is solved again only when that netlist changed. The
// readouts (supply, meter, overlay, status) are then refreshed, and the scope is fed from the
// stored period on a 250 ms timer and after each change.
//
// window.bench exposes the parts for tests and for the console.

import { createEditor } from './editor.js';
import { createScope } from './instruments/scope.js';
import { createSiggen } from './instruments/siggen.js';
import { createDmm } from './instruments/dmm.js';
import { createPsu } from './instruments/psu.js';
import { CIRCUITS, circuitByKey } from './circuits.js';
import { createGuidePanel } from './guides.js';
import { toSpice } from './spice.js';
import { buildCircuit, simulate, sampleAt, stats, currentStats, summarize, phasor, opampLimit } from './solve.js';
import { formatEng, svgEl, $ } from '../lib/ui.js';

const DRAWING_KEY = 'bee200.bench.drawing';
const NAME_KEY = 'bee200.bench.name';                  // the name shown above the drawing
const CLEAN_KEY = 'bee200.bench.clean';                // the drawing as last loaded or saved to a file
const PANELS = ['scope', 'siggen', 'dmm', 'psu'];
const PANEL_NAMES = { scope: 'Oscilloscope', siggen: 'Function generator', dmm: 'Multimeter', psu: 'Power supply' };
const NATURAL_WIDTH = { psu: 790, dmm: 710 };        // the meter and supply panels do not reflow
const DELAY = 40;                                    // ms between a change and its solution
const TICK = 250;                                    // ms between scope records
const FUSE_AMPS = 0.4;

let editor, scope, siggen, dmm, psu;
let circuit = null;              // the drawing with the instruments, as last built
let sim = null;                  // its solution
let signature = '';
let pending = null;
let solveTime = 0;
let cleanDrawing = '';           // the drawing as last loaded or exported
let shown = [];                  // the panels brought forward, oldest first

/* ───────── the loop ───────── */

// Ask for an update soon; many changes in a row cost one solution.
function schedule() {
  if (pending === null) pending = setTimeout(update, DELAY);
}

// The settings of the instruments, as the circuit builder needs them.
function panelSettings() {
  return {
    psu: { channels: psu.channels(), links: psu.links() },
    gen: siggen.outputs(),
    probes: scope.channels().map((c) => c.physical),
    dmm: dmm.input(),
  };
}

// Rebuild, solve if the circuit changed, and refresh everything that shows a result.
function update() {
  clearTimeout(pending);
  pending = null;
  const netlist = editor.netlist();
  const next = buildCircuit(netlist, panelSettings());
  const key = JSON.stringify(next.parts) + JSON.stringify(next.tips);
  circuit = next;
  if (key !== signature) {
    signature = key;
    const start = performance.now();
    sim = simulate(circuit);
    solveTime = performance.now() - start;
    showOverlay(netlist);
  }
  readouts();
  feedScope();
  showStatus(netlist);
  showBadges();
}

// Run a waiting update now, so that a check reads up-to-date results.
function flush() {
  if (pending !== null) update();
}

/* ───────── instruments ───────── */

// Is any sample of supply k at its current limit?
function limiting(k) {
  const id = 'PS_psu' + (k + 1);
  const limit = circuit.parts.find((p) => p.id === id).ilimit;
  if (sim.op.flags[id] === 'cc') return true;
  return !!sim.wave && sim.wave.i[id].some((i) => i >= limit * (1 - 1e-6) - 1e-9);
}

// Voltage, current and mode on the supply's meters.
function supplyReadback() {
  const channels = psu.channels();
  channels.forEach((channel, k) => {
    const supply = circuit.supplies[k];
    if (!channel.on) {
      psu.setReadback(k, { v: 0, i: 0, mode: 'off' });
    } else if (!supply.used || !sim.op) {
      psu.setReadback(k, { v: channel.vset, i: 0, mode: 'cv' });
    } else {
      const id = 'PS_psu' + (k + 1);
      const v = stats(sim, supply.p).mean - stats(sim, supply.n).mean;
      psu.setReadback(k, { v, i: currentStats(sim, id).mean, mode: limiting(k) ? 'cc' : 'cv' });
    }
  });
}

// `count` periods of a recorded quantity, thinned to at most `most` points a period.
function repeated(values, count, most) {
  const step = Math.max(1, Math.floor(values.length / most));
  const one = values.filter((unused, k) => k % step === 0);
  const out = new Float64Array(one.length * count);
  for (let c = 0; c < count; c++) out.set(one, c * one.length);
  return { samples: out, step };
}

// Give the meter what its jacks see, and blow its fuse if the mA jack carries too much.
function meterReading() {
  const input = circuit.input;
  if (!circuit.meter || !sim.op) {
    // leads that are not both on the circuit: nothing at a voltage or current input, open for ohms
    dmm.show(input.kind === 'ohm' || input.kind === 'cont' ? { r: Infinity } : { dc: 0 });
    return;
  }
  if (input.kind === 'ohm' || input.kind === 'cont') {
    const volts = stats(sim, 'meter_red').mean - stats(sim, 'meter_black').mean;
    dmm.show({ r: volts / input.itest });
    return;
  }
  const current = input.kind === 'amp';
  if (current && input.jack === 'mA' && !input.blown) {
    const amps = currentStats(sim, 'RM_dmm');
    if (amps.rms > FUSE_AMPS || Math.abs(amps.mean) > FUSE_AMPS) {
      dmm.blow();
      return;
    }
  }
  if (!sim.wave) {
    dmm.show({ dc: current ? sim.op.i.RM_dmm : sim.op.v.meter_red - sim.op.v.meter_black });
    return;
  }
  const values = current ? sim.wave.i.RM_dmm : sim.wave.v.meter_red.map((x, k) => x - sim.wave.v.meter_black[k]);
  if (dmm.needs().ac) {
    const { samples, step } = repeated(values, 6, 1000);
    dmm.show({ samples, dt: (sim.wave.period * step) / sim.wave.n });
  } else {
    dmm.show({ dc: summarize(values).mean });
  }
}

// Everything the supply and the meter show.
function readouts() {
  supplyReadback();
  meterReading();
}

// The time of the first crossing of `level` in the recorded period, or null.
function crossing(values, period, level, rising) {
  const n = values.length, sign = rising ? 1 : -1;
  for (let k = 0; k < n; k++) {
    const a = sign * (values[k] - level), b = sign * (values[(k + 1) % n] - level);
    if (a < 0 && b >= 0) return ((k + a / (a - b)) * period) / n;
  }
  return null;
}

// Make the record the scope asks for, from the stored period or from the DC values.
function feedScope() {
  if (!circuit || !sim) return;
  const need = scope.needs();
  const wave = sim.wave;
  const count = Math.round(need.span / need.dt) + 1;
  const tips = circuit.tips;
  const figures = tips.map((tip) => (tip === null || !sim.op ? null : stats(sim, tip)));

  // start the record so that the trigger crossing falls where the scope wants it
  let start = 0;
  const trigger = need.trigger;
  if (wave && trigger && figures[trigger.channel] && wave.v[tips[trigger.channel]]) {
    const level = trigger.level + (trigger.ac ? figures[trigger.channel].mean : 0);
    const at = crossing(wave.v[tips[trigger.channel]], wave.period, level, trigger.rising);
    start = at === null ? Math.random() * wave.period : at - need.pre;
  }
  const t = new Float64Array(count);
  for (let k = 0; k < count; k++) t[k] = start + k * need.dt;
  const ch = tips.map((tip, n) => {
    if (figures[n] === null) return new Float64Array(count);
    const values = wave && wave.v[tip];
    return values ? t.map((time) => sampleAt(values, wave.period, time)) : new Float64Array(count).fill(figures[n].mean);
  });
  scope.feed({ t, ch, mean: figures.map((f) => (f ? f.mean : 0)) });
}

/* ───────── what the drawing shows ───────── */

// DC node voltages and branch currents on the drawing.
function showOverlay(netlist) {
  if (!$('overlay').checked || !sim.op) {
    editor.setOverlay(null);
    return;
  }
  const v = {}, i = {};
  for (const part of netlist.parts) {
    for (const pin of ['a', 'b', 'inp', 'inn', 'out', 'vp', 'vn']) {
      const name = part[pin];
      if (name !== undefined) v[name] = sim.op.v[circuit.node(name)];
    }
    if (part.type !== 'OPAMP') i[part.id] = sim.op.i[part.id];
  }
  for (const name of Object.values(netlist.probes)) {
    if (name !== null && sim.op.v[circuit.node(name)] !== undefined) v[name] = sim.op.v[circuit.node(name)];
  }
  for (let k = 1; k <= 3; k++) if (sim.op.i['PS_psu' + k] !== undefined) i['psu' + k] = sim.op.i['PS_psu' + k];
  editor.setOverlay({ v, i });
}

// The clipping and current-limit flags: { drawingPartId: text }.
function flags() {
  const out = {};
  if (!sim || !sim.op) return out;
  circuit.supplies.forEach((supply, k) => {
    if (supply.used && limiting(k)) out['psu' + (k + 1)] = 'CC limit';
  });
  for (const part of circuit.parts) {
    const limit = part.type === 'OPAMP' ? opampLimit(sim, part) : null;
    if (limit) out[part.id] = limit;
  }
  return out;
}

// Small labels beside the parts that are limiting.
function showBadges() {
  const svg = $('editor').querySelector('.bed-svg');
  for (const old of svg.querySelectorAll('.app-badge')) old.remove();
  for (const [id, text] of Object.entries(flags())) {
    const group = svg.querySelector(`[data-key="part:${id}"]`);
    if (!group) continue;
    const ring = group.querySelector('.bed-ring');
    const x = Number(ring.getAttribute('x')), y = Number(ring.getAttribute('y')) + Number(ring.getAttribute('height'));
    const badge = svgEl('g', { class: 'app-badge', 'data-flag': id }, group);
    svgEl('rect', { x, y: y - 4, width: text.length * 6.6 + 12, height: 17, rx: 8 }, badge);
    svgEl('text', { x: x + 6, y: y + 8.5 }, badge, text);
  }
}

// The solver's words with the instrument ids and node numbers replaced by names on the screen.
function plainError(message, netlist) {
  return message
    .replace(/PS_psu(\d)/g, 'supply CH$1').replace(/VS_gen(\d)/g, 'generator CH$1')
    .replace(/RM_dmm|IM_dmm/g, 'the multimeter').replace(/[RC]P_scope(\d)/g, 'scope probe CH$1')
    .replace(/near node (\S+?):/g, (whole, node) => {
      const ids = netlist.parts.filter((p) => [p.a, p.b, p.inp, p.inn, p.out].includes(node)).map((p) => p.id);
      return ids.length ? `near ${ids.join(', ')}:` : whole;
    });
}

// One plain sentence about the signal being simulated.
function describeRun() {
  if (!sim.wave) return 'Direct current only: no generator output is on.';
  const names = siggen.outputs().map((o, k) => (o.on && o.wave.kind !== 'dc' && editor.netlist().probes['gen' + (k + 1)] !== null
    ? `CH${k + 1} ${o.wave.kind} ${formatEng(o.wave.freq, 'Hz', 3)}` : null)).filter(Boolean);
  return `Simulating generator ${names.join(' and ')}.`;
}

// The first thing that stops the simulation or needs attention.
function showStatus(netlist) {
  const blocking = netlist.errors.find((e) => e.severity === 'error');
  const warning = netlist.errors.find((e) => e.severity === 'warning');
  let level = 'ok', text = '';
  if (blocking) {
    level = 'error';
    text = blocking.message;
  } else if (sim.error) {
    level = 'error';
    text = plainError(sim.error, netlist);
  } else {
    const notes = [describeRun(), ...sim.notes];
    for (const [id, flag] of Object.entries(flags())) {
      const name = id.startsWith('psu') ? 'Supply CH' + id.slice(3) : 'Op amp ' + id;
      notes.push(flag === 'clipping' ? `${name} is clipping.` : `${name} is at its current limit.`);
    }
    if (dmm.fuse().blown) notes.push('The multimeter fuse is blown.');
    if (warning) {
      level = 'warn';
      notes.push(warning.message);
    }
    text = notes.join(' ');
  }
  const box = $('status');
  box.dataset.level = level;
  if (box.textContent !== text) box.textContent = text;
  $('fuse').hidden = !dmm.fuse().blown;
}

/* ───────── the drawing: autosave, examples, files ───────── */

// Show a name above the drawing and keep it in this browser.
function setName(name) {
  $('name').value = name;
  try { localStorage.setItem(NAME_KEY, name); } catch { /* private window */ }
}

// The name above the drawing as a file name: lower case, words joined by hyphens.
function fileName() {
  const slug = $('name').value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return (slug || 'bench-drawing') + '.json';
}

// The drawing as text, to compare and to store.
function drawingText() {
  return JSON.stringify(editor.save());
}

// Keep the drawing in this browser; a browser that refuses storage keeps it for this visit only.
function autosave() {
  try { localStorage.setItem(DRAWING_KEY, drawingText()); } catch { /* private window */ }
}

// The present drawing is now one that need not be asked about before it is replaced.
function markClean() {
  cleanDrawing = drawingText();
  try { localStorage.setItem(CLEAN_KEY, cleanDrawing); } catch { /* private window */ }
}

// May the present drawing be replaced? Asks when it has changes that are not saved to a file.
function mayReplace() {
  const now = editor.save();
  if (!now.parts.length || drawingText() === cleanDrawing) return true;
  return window.confirm('Replace the present drawing? Its changes are not saved to a file.');
}

// Load an example, with its generator and scope settings unless `bare` (the guides leave those to the
// student). Returns false if the student said no.
function loadCircuit(key, { ask = true, bare = false } = {}) {
  const entry = circuitByKey(key);
  if (!entry || (ask && !mayReplace())) return false;
  siggen.reset();
  scope.reset();
  editor.load(entry.drawing);
  setName(entry.title);
  markClean();
  autosave();
  if (entry.gen && !bare) siggen.configure(entry.gen);
  if (entry.scope && !bare) scope.configure(entry.scope);
  showPanels(entry.show);
  $('note').textContent = entry.note;
  schedule();
  return true;
}

// Download the drawing as a file.
function exportDrawing() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ title: $('name').value, ...editor.save() }, null, 1)], { type: 'application/json' }));
  link.download = fileName();
  link.click();
  URL.revokeObjectURL(link.href);
  markClean();
}

// Download the circuit, with the instruments as they are set, as an LTspice netlist. An output that is
// off on the bench is exported switched on, at its settings: a netlist has no output key.
function exportSpice() {
  const netlist = editor.netlist();
  if (!netlist.parts.length) {
    $('note').textContent = 'Nothing to export: the drawing has no components.';
    return;
  }
  const panels = panelSettings();
  const notes = [];
  if (panels.psu.channels.some((channel) => !channel.on) && ['psu1p', 'psu1n', 'psu2p', 'psu2n', 'psu3p', 'psu3n'].some((key) => netlist.probes[key] !== null)) {
    notes.push('The supply output was off on the bench. It is exported on, at its set voltages.');
  }
  // parallel tracking reports CH2 as off on purpose: CH1 carries both
  const parallel = panels.psu.links.length === 2;
  panels.psu.channels.forEach((channel, k) => { if (!(parallel && k === 1)) channel.on = true; });
  panels.gen.forEach((output, k) => {
    if (!output.on && netlist.probes['gen' + (k + 1)] !== null) {
      notes.push(`Generator CH${k + 1} output was off on the bench. It is exported on, at its settings.`);
    }
    output.on = true;
  });
  const problems = netlist.errors.filter((e) => e.severity === 'error');
  if (problems.length) notes.push('The bench reported a problem with this drawing: ' + problems[0].message);
  const text = toSpice(buildCircuit(netlist, panels), netlist.probes, { title: $('name').value || 'Bench circuit', notes });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  link.download = fileName().replace(/\.json$/, '.cir');
  link.click();
  URL.revokeObjectURL(link.href);
  $('note').textContent = `Saved ${link.download}. Open it in LTspice and choose Run.`;
}

// Read a drawing file chosen by the student.
async function importDrawing(file) {
  if (!file || !mayReplace()) return;
  const text = await file.text();
  const result = editor.load(text);
  $('note').textContent = result.ok ? `Opened ${file.name}.` : `${file.name} was not opened. ${result.error}`;
  if (result.ok) {
    // the name saved in the file, or the file's own name
    let title = '';
    try { title = JSON.parse(text).title || ''; } catch { title = ''; }
    setName(String(title || file.name.replace(/\.json$/i, '')).slice(0, 80));
    markClean();
  }
  schedule();
}

/* ───────── layout ───────── */

// Bring one or two panels forward.
function showPanels(names) {
  shown = names.slice(-2);
  for (const name of PANELS) {
    $('slot-' + name).hidden = !shown.includes(name);
    $('tab-' + name).setAttribute('aria-pressed', String(shown.includes(name)));
  }
  // the order on screen follows the fixed order of the tabs
  fitPanels();
}

// A tab was pressed: add its panel (dropping the oldest of two), or put it away.
function togglePanel(name) {
  if (!shown.includes(name)) showPanels([...shown, name]);
  else if (shown.length > 1) showPanels(shown.filter((n) => n !== name));
}

// Shrink the meter and supply panels to the width of their column on a wide enough screen.
function fitPanels() {
  for (const name in NATURAL_WIDTH) {
    const slot = $('slot-' + name);
    if (slot.hidden) continue;
    const scale = window.innerWidth >= 900 ? Math.min(1, slot.clientWidth / NATURAL_WIDTH[name]) : 1;
    slot.firstElementChild.style.zoom = scale < 1 ? String(scale) : '';
  }
}

// Switch between instruments beside the drawing and instruments below it.
function toggleArrangement() {
  const stacked = document.body.classList.toggle('stacked');
  $('arrange').textContent = stacked ? 'Instruments beside the drawing' : 'Stack instruments below';
  fitPanels();
  editor.fit();
}

/* ───────── what the guides can read ───────── */

const context = {
  netlist: () => editor.netlist(),
  drawing: () => editor.save(),
  get scope() { return scope.state(); },
  get gen() { return siggen.outputs(); },
  get dmm() { return dmm.state(); },
  get psu() { return { channels: psu.channels(), tracking: psu.tracking(), ...psu.state() }; },
  get sim() { flush(); return sim; },
  get flags() { flush(); return flags(); },
  // the node a drawing node is on after the supply's internal links
  node: (name) => (name === null ? null : circuit.node(name)),
  stats: (name) => { flush(); return stats(sim, circuit.node(name)); },
  current: (id) => { flush(); return currentStats(sim, id); },
  // peak-to-peak voltage between two drawing nodes
  vppBetween: (a, b) => {
    flush();
    if (!sim.wave) return 0;
    const first = sim.wave.v[circuit.node(a)], second = sim.wave.v[circuit.node(b)];
    return summarize(first.map((x, k) => x - second[k])).vpp;
  },
  phasor: (name, freq) => { flush(); return phasor(sim.wave, circuit.node(name), freq); },
  flush,
  load: (key, options) => loadCircuit(key, options),
};

/* ───────── start ───────── */

// Fill the examples menu, grouped.
function buildMenu() {
  const menu = $('examples');
  const groups = {};
  for (const entry of CIRCUITS.filter((c) => !c.hidden)) {
    if (!groups[entry.group]) {
      groups[entry.group] = document.createElement('optgroup');
      groups[entry.group].label = entry.group;
      menu.appendChild(groups[entry.group]);
    }
    groups[entry.group].appendChild(new Option(entry.title, entry.key));
  }
  menu.addEventListener('change', () => {
    if (menu.value) loadCircuit(menu.value);
    menu.value = '';
  });
}

// The 1x and 10x switches on the two probes.
function buildProbes() {
  const box = $('probes');
  for (let k = 0; k < 2; k++) {
    const group = document.createElement('span');
    group.className = 'probe';
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', `Switch on the CH${k + 1} probe`);
    group.append(`CH${k + 1} probe switch `);
    for (const factor of [1, 10]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(factor === 1));
      button.dataset.probe = `${k}-${factor}`;
      button.textContent = factor + '×';
      button.addEventListener('click', () => {
        for (const other of group.querySelectorAll('button')) other.setAttribute('aria-checked', String(other === button));
        scope.setPhysicalProbe(k, factor);
      });
      group.appendChild(button);
    }
    box.appendChild(group);
    scope.setPhysicalProbe(k, 1);
  }
}

// Build the page and start the loop.
function start() {
  // the panels exist before the editor can report its first change
  scope = createScope($('scope'), { onChange: schedule });
  siggen = createSiggen($('siggen'), { onChange: schedule });
  dmm = createDmm($('dmm'), { onChange: schedule });
  psu = createPsu($('psu'), { onChange: schedule });
  editor = createEditor($('editor'), { onChange: () => { autosave(); schedule(); } });

  buildMenu();
  buildProbes();
  for (const name of PANELS) {
    $('tab-' + name).textContent = PANEL_NAMES[name];
    $('tab-' + name).addEventListener('click', () => togglePanel(name));
  }
  $('overlay').addEventListener('change', () => { signature = ''; schedule(); });
  $('export').addEventListener('click', exportDrawing);
  $('spice').addEventListener('click', exportSpice);
  $('import').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', () => {
    importDrawing($('file').files[0]);
    $('file').value = '';
  });
  $('arrange').addEventListener('click', toggleArrangement);
  $('fuse').addEventListener('click', () => dmm.replaceFuse());
  window.addEventListener('resize', fitPanels);

  $('name').addEventListener('input', () => setName($('name').value));
  const query = new URLSearchParams(location.search);
  let saved = null;
  try {
    saved = localStorage.getItem(DRAWING_KEY);
    cleanDrawing = localStorage.getItem(CLEAN_KEY) || '';
  } catch { saved = null; }
  const wanted = query.get('circuit');
  if (saved && editor.load(saved).ok && editor.save().parts.length) {
    // work from an earlier visit: keep it, and replace it only with the student's consent
    showPanels(['psu', 'dmm']);
    $('note').textContent = 'Your drawing from last time.';
    try { $('name').value = localStorage.getItem(NAME_KEY) || ''; } catch { /* private window */ }
    if (wanted && circuitByKey(wanted)) loadCircuit(wanted);
  } else {
    loadCircuit(circuitByKey(wanted) ? wanted : 'divider', { ask: false });
  }
  createGuidePanel($('guide'), context, query.get('guide'));

  setInterval(() => {
    if (pending !== null) return;
    feedScope();
    showBadges();
  }, TICK);
  update();
  window.bench = { editor, scope, siggen, dmm, psu, context, loadCircuit, sim: () => sim, circuit: () => circuit, solveTime: () => solveTime };
}

start();
