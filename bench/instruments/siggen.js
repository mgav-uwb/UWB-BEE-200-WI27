// B EE 200 virtual bench: two-channel function generator front panel.
//
//   createSiggen(element, { onChange }) -> {
//     outputs()  -> [{ on, wave: { kind, freq, vpp, offset, phaseDeg, duty }, load: 'hiz' | '50' }]
//     state(), configure(partial), reset()
//   }
//   openCircuitVoltage(output, t)   // volts behind the 50 ohm output resistance; 0 when the output is off
//
// vpp and offset are the values on the display. The open-circuit voltage is the displayed one for
// 'hiz' and twice it for '50'. Changing the load setting keeps the displayed values (and so changes
// what the source produces), reducing them only where the new limits require it.

import { formatEng, svgEl } from '../../lib/ui.js';
import { waveValue } from '../waves.js';
import { el, createKey, createKnob } from './scope.js';

const COLORS = ['#f5d547', '#52b8ff'];
const KINDS = [['sine', 'Sine'], ['square', 'Square'], ['ramp', 'Ramp'], ['pulse', 'Pulse'], ['dc', 'DC']];
const FREQ_MIN = 1e-6;
const FREQ_MAX = { sine: 25e6, square: 10e6, pulse: 10e6, ramp: 500e3, dc: 25e6 };
const VPP_MIN = 0.002;
const NAMES = { freq: 'Freq', vpp: 'Ampl', offset: 'Offset', phaseDeg: 'Phase', duty: 'Duty' };

// Volts behind the generator's 50 ohm resistor at time t.
export function openCircuitVoltage(output, t) {
  if (!output.on) return 0;
  return waveValue(output.wave, t) * (output.load === '50' ? 2 : 1);
}

// Largest voltage magnitude the displayed signal may reach with this load setting.
function peakLimit(load) {
  return load === '50' ? 5 : 10;
}

// Factory settings of one channel.
function channelDefaults() {
  return { on: false, kind: 'sine', freq: 1000, vpp: 1, offset: 0, phaseDeg: 0, square: 50, pulse: 20, symmetry: 100, load: 'hiz' };
}

// The parameters a waveform has, in soft-key order.
function paramsOf(kind) {
  if (kind === 'dc') return ['offset'];
  const list = ['freq', 'vpp', 'offset', 'phaseDeg'];
  if (kind !== 'sine') list.push('duty');
  return list;
}

// The field of a channel that the 'duty' parameter means for its waveform.
function dutyField(kind) {
  return kind === 'ramp' ? 'symmetry' : kind === 'pulse' ? 'pulse' : 'square';
}

// The unit a value is displayed in: its name, its power of ten and the decimals shown.
function unitOf(param, value) {
  const size = Math.abs(value);
  if (param === 'freq') {
    if (size >= 1e6) return { name: 'MHz', power: 6, decimals: 6 };
    if (size >= 1e3) return { name: 'kHz', power: 3, decimals: 6 };
    return { name: 'Hz', power: 0, decimals: 6 };
  }
  if (param === 'vpp') return size < 1 ? { name: 'mVpp', power: -3, decimals: 1 } : { name: 'Vpp', power: 0, decimals: 3 };
  if (param === 'offset') return size < 1 && size > 0 ? { name: 'mV', power: -3, decimals: 1 } : { name: 'V', power: 0, decimals: 3 };
  if (param === 'phaseDeg') return { name: '°', power: 0, decimals: 1 };
  return { name: '%', power: 0, decimals: 1 };
}

// The unit soft keys offered while a number is being typed: [label, multiplier].
const ENTRY_UNITS = {
  freq: [['mHz', 1e-3], ['Hz', 1], ['kHz', 1e3], ['MHz', 1e6]],
  vpp: [['mVpp', 1e-3], ['Vpp', 1]],
  offset: [['mV', 1e-3], ['V', 1]],
  phaseDeg: [['°', 1]],
  duty: [['%', 1]],
};

export function createSiggen(element, { onChange } = {}) {
  let s = fresh();

  // Factory settings of the whole instrument.
  function fresh() {
    return { ch: [channelDefaults(), channelDefaults()], sel: 0, param: 'freq', entry: null, menu: null, cursor: null, message: '', lastSource: null, refused: null };
  }

  /* ── values and limits ── */

  // The present value of a parameter of channel c.
  function valueOf(c, param) {
    if (param === 'duty') return c[dutyField(c.kind)];
    return c[param];
  }

  // Why `value` cannot be used for `param`, or null when it can.
  function refusal(c, param, value) {
    const peak = peakLimit(c.load), where = c.load === '50' ? '50 Ω' : 'High-Z';
    const tiny = 1e-9;
    if (!isFinite(value)) return 'Not a number';
    if (param === 'freq') {
      if (value < FREQ_MIN - 1e-12) return 'Below the 1 µHz limit';
      if (value > FREQ_MAX[c.kind] * (1 + tiny)) return `Above the ${formatEng(FREQ_MAX[c.kind], 'Hz', 3)} ${c.kind} limit`;
    } else if (param === 'vpp') {
      if (value < VPP_MIN - tiny) return 'Below the 2 mVpp limit';
      if (value / 2 + Math.abs(c.offset) > peak + tiny) return `Peak would exceed ±${peak} V (${where})`;
    } else if (param === 'offset') {
      const swing = c.kind === 'dc' ? 0 : c.vpp / 2;
      if (Math.abs(value) + swing > peak + tiny) return `Peak would exceed ±${peak} V (${where})`;
    } else if (param === 'phaseDeg') {
      if (Math.abs(value) > 360) return 'Phase is limited to ±360°';
    } else if (c.kind === 'ramp') {
      if (value < 0 || value > 100) return 'Symmetry is limited to 0 to 100%';
    } else if (value < 1 || value > 99) {
      return 'Duty cycle is limited to 1 to 99%';
    }
    return null;
  }

  // Set a parameter of the selected channel; an out-of-range value keeps the old one and says why.
  function apply(param, value, source) {
    const c = s.ch[s.sel];
    const clean = Number(value.toPrecision(12));
    const why = refusal(c, param, clean);
    if (why) {
      s.message = `${why}: value kept`;
      s.refused = { param, value: clean };
      return false;
    }
    if (param === 'duty') c[dutyField(c.kind)] = clean;
    else c[param] = clean;
    s.message = '';
    s.lastSource = source;
    return true;
  }

  // Reduce a channel's settings to the limits of its waveform and load, and say what was reduced.
  function fit(c) {
    const peak = peakLimit(c.load);
    const notes = [];
    if (c.freq > FREQ_MAX[c.kind]) {
      c.freq = FREQ_MAX[c.kind];
      notes.push('frequency');
    }
    if (c.vpp > 2 * peak) {
      c.vpp = 2 * peak;
      notes.push('amplitude');
    }
    const room = peak - (c.kind === 'dc' ? 0 : c.vpp / 2);
    if (Math.abs(c.offset) > room) {
      c.offset = Math.sign(c.offset) * room + 0;
      notes.push('offset');
    }
    return notes.length ? `Reduced to the limit: ${notes.join(', ')}` : '';
  }

  /* ── actions ── */

  // Redraw and notify the host.
  function update() {
    render();
    if (onChange) onChange();
  }

  // Choose the waveform of the selected channel.
  function setKind(kind) {
    const c = s.ch[s.sel];
    c.kind = kind;
    if (!paramsOf(kind).includes(s.param)) s.param = paramsOf(kind)[0];
    s.entry = null;
    s.menu = null;
    s.cursor = null;
    s.message = fit(c);
    update();
  }

  // Set the load the selected channel assumes.
  function setLoad(load) {
    const c = s.ch[s.sel];
    c.load = load;
    s.message = fit(c);
    update();
  }

  // Highlight a parameter for entry or digit editing.
  function selectParam(param) {
    s.param = param;
    s.entry = null;
    s.menu = null;
    s.cursor = null;
    s.message = '';
    update();
  }

  // Choose which channel the display and keys refer to.
  function selectChannel(k) {
    s.sel = k;
    s.entry = null;
    s.cursor = null;
    s.message = '';
    if (!paramsOf(s.ch[k].kind).includes(s.param)) s.param = paramsOf(s.ch[k].kind)[0];
    update();
  }

  // One key of the numeric keypad: a digit, '.', '±', 'back', 'enter' or 'cancel'.
  function keypad(key) {
    s.menu = null;
    if (key === 'enter') {
      finishEntry(1);
      return;
    }
    if (key === 'cancel') {
      s.entry = null;
    } else if (key === 'back') {
      s.entry = s.entry && s.entry.length > 1 ? s.entry.slice(0, -1) : null;
    } else {
      const text = s.entry || '';
      if (key === '±') s.entry = text.startsWith('-') ? text.slice(1) : '-' + text;
      else if (key === '.') s.entry = text.includes('.') ? text : text + '.';
      else if (text.length < 12) s.entry = text + key;
      s.message = '';
    }
    update();
  }

  // Apply the typed number in a unit (given as its multiplier).
  function finishEntry(multiplier) {
    if (s.entry === null) return;
    const value = Number(s.entry) * multiplier;
    s.entry = null;
    s.cursor = null;
    apply(s.param, value, 'keypad');
    update();
  }

  // The power of ten of the digit the knob changes, kept among the digits on the display.
  function cursorPower() {
    const value = valueOf(s.ch[s.sel], s.param);
    const unit = unitOf(s.param, value);
    const size = Math.abs(value) / 10 ** unit.power;
    const leading = size >= 1 ? Math.floor(Math.log10(size) + 1e-9) : 0;
    const wanted = s.cursor === null ? unit.power + leading : s.cursor;
    return Math.min(unit.power + leading + 1, Math.max(unit.power - unit.decimals, wanted));
  }

  // Move the digit cursor left (towards larger digits) or right.
  function moveCursor(direction) {
    s.entry = null;
    s.cursor = cursorPower() + direction;
    s.cursor = cursorPower();
    update();
  }

  // Turn the knob: change the digit under the cursor by n.
  function turn(n) {
    s.entry = null;
    const power = cursorPower();
    s.cursor = power;
    apply(s.param, valueOf(s.ch[s.sel], s.param) + n * 10 ** power, 'knob');
    update();
  }

  // Switch a channel's output.
  function toggleOutput(k) {
    s.ch[k].on = !s.ch[k].on;
    update();
  }

  /* ── building the panel ── */

  element.textContent = '';
  const root = el('div', { class: 'pk-case sg-case', role: 'group', 'aria-label': 'Function generator front panel' }, element);
  el('div', { class: 'pk-brand' }, root, 'Arbitrary Function Generator · 2 channels · 25 MHz');
  const body = el('div', { class: 'sg-body' }, root);
  const left = el('div', { class: 'sg-left' }, body);
  const scroller = el('div', { class: 'sg-scroll' }, left);
  const bezel = el('div', { class: 'pk-bezel sg-bezel' }, scroller);
  const svg = svgEl('svg', { viewBox: '0 0 500 300', class: 'pk-display', role: 'img' }, bezel);
  const softRow = el('div', { class: 'pk-softrow', 'data-control': 'softkeys' }, bezel);
  const softKeys = [0, 1, 2, 3, 4].map((i) => createKey(softRow, {
    label: '▲', cls: 'pk-soft',
    onPress: () => {
      const item = softItems()[i];
      if (item) item.press();
    },
  }));
  softKeys.forEach((key, i) => key.setAttribute('data-control', `soft-${i + 1}`));
  const live = el('div', { class: 'pk-sr', role: 'status' }, root);

  const controls = el('div', { class: 'sg-controls' }, body);
  const waveRow = el('div', { class: 'pk-block sg-waves', role: 'group', 'aria-label': 'Waveform' }, controls);
  el('div', { class: 'pk-label' }, waveRow, 'Waveform');
  const waveKeys = {};
  const waveGrid = el('div', { class: 'sg-wavegrid' }, waveRow);
  for (const [kind, label] of KINDS) waveKeys[kind] = createKey(waveGrid, { label, onPress: () => setKind(kind) });
  for (const [kind] of KINDS) waveKeys[kind].setAttribute('data-control', `wave-${kind}`);

  const pad = el('div', { class: 'pk-block sg-pad', role: 'group', 'aria-label': 'Numeric keypad', 'data-control': 'keypad' }, controls);
  el('div', { class: 'pk-label' }, pad, 'Number');
  const padGrid = el('div', { class: 'sg-padgrid' }, pad);
  for (const key of ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '±']) {
    const name = key === '±' ? 'sign' : key === '.' ? 'point' : key;
    createKey(padGrid, { label: key, title: key === '±' ? 'Change sign' : key === '.' ? 'Decimal point' : 'Digit ' + key, onPress: () => keypad(key) })
      .setAttribute('data-control', `pad-${name}`);
  }
  createKey(padGrid, { label: '⌫', title: 'Backspace', onPress: () => keypad('back') }).setAttribute('data-control', 'pad-back');
  createKey(padGrid, { label: 'Enter', cls: 'sg-enter', title: 'Enter', onPress: () => keypad('enter') }).setAttribute('data-control', 'pad-enter');

  const adjust = el('div', { class: 'pk-block sg-adjust', role: 'group', 'aria-label': 'Adjust' }, controls);
  el('div', { class: 'pk-label' }, adjust, 'Adjust');
  const dial = createKnob(adjust, {
    label: 'Adjust knob', size: 'pk-knob--lg', onStep: turn,
    valueText: () => `${NAMES[s.param]} ${paramText(s.ch[s.sel], s.param)}`,
  });
  adjust.querySelector('.pk-knob').setAttribute('data-control', 'knob');
  const arrows = el('div', { class: 'sg-arrows' }, adjust);
  createKey(arrows, { label: '◀', title: 'Digit cursor left', onPress: () => moveCursor(1) }).setAttribute('data-control', 'cursor-left');
  createKey(arrows, { label: '▶', title: 'Digit cursor right', onPress: () => moveCursor(-1) }).setAttribute('data-control', 'cursor-right');
  const utilityKey = createKey(adjust, {
    label: 'Utility', title: 'Utility menu: output load',
    onPress: () => {
      s.menu = s.menu ? null : 'utility';
      s.entry = null;
      update();
    },
  });

  utilityKey.setAttribute('data-control', 'utility');

  const outputRow = el('div', { class: 'sg-outputs' }, controls);
  const selectKeys = [], outputKeys = [];
  for (let k = 0; k < 2; k++) {
    const box = el('div', { class: 'pk-block sg-output', role: 'group', 'aria-label': `Channel ${k + 1} output`, style: `--lit:${COLORS[k]}` }, outputRow);
    selectKeys.push(createKey(box, { label: 'CH' + (k + 1), title: `Select channel ${k + 1}`, onPress: () => selectChannel(k) }));
    outputKeys.push(createKey(box, { label: 'Output', cls: 'sg-outkey', title: `Channel ${k + 1} output on or off`, onPress: () => toggleOutput(k) }));
    selectKeys[k].setAttribute('data-control', `select-${k + 1}`);
    outputKeys[k].setAttribute('data-control', `output-${k + 1}`);
    el('span', { class: 'pk-bnc', 'aria-hidden': 'true' }, box);
    el('span', { class: 'pk-caption' }, box, `CH${k + 1} · 50 Ω`);
  }

  // typing on the computer keyboard while the panel has focus works like the keypad
  root.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (/^[0-9.]$/.test(ev.key)) keypad(ev.key);
    else if (ev.key === '-') keypad('±');
    else if (ev.key === 'Backspace') keypad('back');
    else if (ev.key === 'Escape') keypad('cancel');
    else if (ev.key === 'Enter' && ev.target.tagName !== 'BUTTON') keypad('enter');
    else return;
    ev.preventDefault();
  });

  /* ── soft keys ── */

  // The five soft keys: units while typing, the load menu, otherwise the parameters.
  function softItems() {
    const items = [null, null, null, null, null];
    const c = s.ch[s.sel];
    if (s.menu === 'utility') {
      items[0] = { label: 'High-Z', on: c.load === 'hiz', press: () => setLoad('hiz') };
      items[1] = { label: '50 Ω', on: c.load === '50', press: () => setLoad('50') };
      items[4] = { label: 'Done', press: () => { s.menu = null; update(); } };
    } else if (s.entry !== null) {
      ENTRY_UNITS[s.param].forEach(([label, multiplier], i) => {
        items[i] = { label, press: () => finishEntry(multiplier) };
      });
      items[4] = { label: 'Cancel', press: () => keypad('cancel') };
    } else {
      paramsOf(c.kind).forEach((param, i) => {
        const label = param === 'duty' && c.kind === 'ramp' ? 'Symm' : NAMES[param];
        items[i] = { label, on: s.param === param, press: () => selectParam(param) };
      });
    }
    return items;
  }

  /* ── drawing the screen ── */

  // "1.000000 kHz": a parameter as the display shows it.
  function paramText(c, param) {
    const value = valueOf(c, param);
    const unit = unitOf(param, value);
    return `${(value / 10 ** unit.power).toFixed(unit.decimals)} ${unit.name}`;
  }

  // The selected parameter's digits, and the index of the one under the cursor.
  function digitText() {
    const value = valueOf(s.ch[s.sel], s.param);
    const unit = unitOf(s.param, value);
    const place = cursorPower() - unit.power;                 // 0 is the units digit
    let [whole, fraction = ''] = (Math.abs(value) / 10 ** unit.power).toFixed(unit.decimals).split('.');
    whole = whole.padStart(place + 1, '0');
    const digits = whole + (fraction ? '.' + fraction : '');
    const index = place >= 0 ? whole.length - 1 - place : whole.length - place;
    const sign = value < 0 ? '-' : '';
    return { text: sign + digits, index: index + sign.length, unit: unit.name };
  }

  // Text on the screen.
  function text(x, y, content, fill = '#e8eaee', extra = {}) {
    return svgEl('text', { x, y, fill, 'font-family': 'ui-monospace, Menlo, monospace', 'font-size': 14, ...extra }, svg, content);
  }

  // Two cycles of the waveform, drawn to show its shape, with the zero line.
  function drawShape(c, color) {
    const x0 = 14, y0 = 44, w = 250, h = 150;
    svgEl('rect', { x: x0, y: y0, width: w, height: h, fill: '#06090d', stroke: '#374151' }, svg);
    // the picture has a fixed height, so only the ratio of offset to amplitude shows
    const swing = c.kind === 'dc' ? 0 : c.vpp / 2;
    const reach = Math.max(Math.abs(c.offset) + swing, 1e-3) * 1.15;
    const yOf = (v) => y0 + h / 2 - v / reach * h / 2;
    const wave = { kind: c.kind, freq: 1, vpp: c.vpp, offset: c.offset, phaseDeg: c.phaseDeg, duty: c[dutyField(c.kind)] };
    let d = '';
    for (let i = 0; i <= 500; i++) d += (i ? 'L' : 'M') + (x0 + i / 500 * w).toFixed(1) + ' ' + yOf(waveValue(wave, i / 250)).toFixed(1);
    svgEl('line', { x1: x0, x2: x0 + w, y1: yOf(0), y2: yOf(0), stroke: '#6b7280', 'stroke-dasharray': '4 4' }, svg);
    text(x0 + 4, yOf(0) + 12, '0 V', '#9ca3af', { 'font-size': 11 });
    if (c.offset) {
      svgEl('line', { x1: x0, x2: x0 + w, y1: yOf(c.offset), y2: yOf(c.offset), stroke: '#a78bfa', 'stroke-dasharray': '2 3' }, svg);
    }
    svgEl('path', { d, fill: 'none', stroke: color, 'stroke-width': 2 }, svg);
  }

  // The parameter list, with the digit cursor on the selected one.
  function drawParams(c, color) {
    paramsOf(c.kind).forEach((param, i) => {
      const y = 44 + i * 31;
      const chosen = s.param === param;
      const name = param === 'duty' && c.kind === 'ramp' ? 'Symmetry' : { freq: 'Frequency', vpp: 'Amplitude', offset: c.kind === 'dc' ? 'DC level' : 'Offset', phaseDeg: 'Phase', duty: 'Duty cycle' }[param];
      svgEl('rect', { x: 274, y, width: 214, height: 29, rx: 4, fill: chosen ? '#1e293b' : 'none', stroke: chosen ? color : '#374151' }, svg);
      text(280, y + 11, name, '#b8bfca', { 'font-size': 11 });
      if (!chosen) {
        text(482, y + 24, paramText(c, param), '#e8eaee', { 'text-anchor': 'end' });
      } else if (s.entry !== null) {
        text(482, y + 24, s.entry + '_', '#fbbf24', { 'text-anchor': 'end', 'font-size': 16 });
      } else {
        const d = digitText();
        const node = text(482, y + 24, '', '#fff', { 'text-anchor': 'end', 'font-size': 16 });
        svgEl('tspan', {}, node, d.text.slice(0, d.index));
        svgEl('tspan', { fill: '#06090d', class: 'sg-digit' }, node, d.text[d.index]);
        svgEl('tspan', {}, node, d.text.slice(d.index + 1) + ' ' + d.unit);
        // a block behind the cursor digit
        const box = node.querySelector('.sg-digit');
        if (box.getNumberOfChars && box.getBoundingClientRect().width) {
          const first = d.index;
          const r = node.getExtentOfChar(first);
          svgEl('rect', { x: r.x, y: y + 10, width: r.width, height: 17, fill: color }, svg);
          svg.appendChild(node);
        } else {
          box.setAttribute('fill', color);
          box.setAttribute('text-decoration', 'underline');
        }
      }
    });
  }

  // Redraw the display and the key lights.
  function render() {
    svg.textContent = '';
    const c = s.ch[s.sel], color = COLORS[s.sel];
    svgEl('rect', { x: 0, y: 0, width: 500, height: 300, fill: '#11151b' }, svg);
    s.ch.forEach((ch, k) => {
      const x = 14 + k * 240;
      const chosen = k === s.sel;
      svgEl('rect', { x, y: 8, width: 234, height: 26, rx: 5, fill: chosen ? COLORS[k] : '#1f2937' }, svg);
      const kind = KINDS.find(([id]) => id === ch.kind)[1];
      text(x + 8, 26, `CH${k + 1} ${kind}`, chosen ? '#06090d' : COLORS[k], { 'font-weight': 700 });
      text(x + 226, 26, `${ch.on ? 'ON' : 'OFF'} · ${ch.load === '50' ? '50 Ω' : 'High-Z'}`, chosen ? '#06090d' : '#b8bfca', { 'text-anchor': 'end' });
    });
    drawShape(c, color);
    drawParams(c, color);
    if (s.menu === 'utility') text(14, 216, `CH${s.sel + 1} output load setting`, '#fbbf24');
    else if (s.message) text(14, 216, s.message, '#fbbf24', { 'data-message': '1' });
    else if (s.entry !== null) text(14, 216, 'Choose a unit', '#b8bfca');
    const items = softItems();
    items.forEach((item, i) => {
      const x = 100 * i + 4;
      svgEl('rect', { x, y: 258, width: 92, height: 36, rx: 5, fill: item?.on ? '#1d4ed8' : '#1e293b', stroke: '#475569' }, svg);
      if (item) text(x + 46, 281, item.label, '#fff', { 'text-anchor': 'middle' });
      softKeys[i].disabled = !item;
      softKeys[i].setAttribute('aria-label', item ? `Soft key ${i + 1}: ${item.label}` : `Soft key ${i + 1}: unused`);
    });
    for (const [kind] of KINDS) {
      waveKeys[kind].classList.toggle('is-lit', c.kind === kind);
      waveKeys[kind].setAttribute('aria-pressed', String(c.kind === kind));
    }
    for (let k = 0; k < 2; k++) {
      selectKeys[k].classList.toggle('is-lit', s.sel === k);
      selectKeys[k].setAttribute('aria-pressed', String(s.sel === k));
      outputKeys[k].classList.toggle('is-lit', s.ch[k].on);
      outputKeys[k].setAttribute('aria-pressed', String(s.ch[k].on));
    }
    utilityKey.classList.toggle('is-open', s.menu === 'utility');
    dial.refresh();
    const summary = `Channel ${s.sel + 1} ${c.kind}, ` + paramsOf(c.kind).map((p) => `${NAMES[p]} ${paramText(c, p)}`).join(', ') +
      `, load ${c.load === '50' ? '50 ohm' : 'High-Z'}, output ${c.on ? 'on' : 'off'}`;
    svg.setAttribute('aria-label', 'Generator display: ' + summary);
    // the power of ten of the digit the knob changes, for lessons and tests
    svg.setAttribute('data-cursor', String(cursorPower()));
    const spoken = s.message || (s.entry !== null ? 'Typing ' + s.entry : `${NAMES[s.param]} ${paramText(c, s.param)}`);
    if (live.textContent !== spoken) live.textContent = spoken;
  }

  /* ── interface for the host ── */

  // Both outputs as the host needs them.
  function outputs() {
    return s.ch.map((c) => ({
      on: c.on,
      load: c.load,
      wave: {
        kind: c.kind, freq: c.freq, vpp: c.vpp, offset: c.offset, phaseDeg: c.phaseDeg,
        duty: c.kind === 'ramp' || c.kind === 'pulse' || c.kind === 'square' ? c[dutyField(c.kind)] : 50,
      },
    }));
  }

  // A snapshot of the settings, for tutorials and tests.
  function state() {
    return {
      ch: s.ch.map((c) => ({ ...c })), selected: s.sel, param: s.param, entry: s.entry, menu: s.menu,
      message: s.message, lastSource: s.lastSource, refused: s.refused,
    };
  }

  // Change settings from a host or a tutorial: { ch: [partial, partial], selected, param }.
  function configure({ ch, selected, param } = {}) {
    (ch || []).forEach((c, k) => { if (c) Object.assign(s.ch[k], c); });
    s.ch.forEach(fit);
    if (selected !== undefined) s.sel = selected;
    if (param) s.param = param;
    if (!paramsOf(s.ch[s.sel].kind).includes(s.param)) s.param = paramsOf(s.ch[s.sel].kind)[0];
    Object.assign(s, { entry: null, menu: null, cursor: null, message: '', refused: null, lastSource: null });
    update();
  }

  // Back to factory settings.
  function reset() {
    s = fresh();
    update();
  }

  render();
  return { outputs, state, configure, reset };
}
