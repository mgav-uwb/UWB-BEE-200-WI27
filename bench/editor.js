// B EE 200 virtual bench: schematic capture component. Styles are in editor.css.
//
//   const editor = createEditor(element, { onChange });
//   editor.netlist()        -> { parts, probes, errors }   (shapes in netlist.js)
//   editor.save()           -> { version, parts, wires }   plain JSON
//   editor.load(json)       -> { ok: true } or { ok: false, error }; a rejected input changes nothing
//   editor.setOverlay({ v: { node: volts }, i: { partId: amps } } or null)
//   editor.fit(), editor.clear()
// onChange() runs after every change to the drawing (including moves, undo and load). The overlay is
// cleared before it runs, so a host may set a new one from inside it.
//
// Pointer: drag a part or wire to move it, drag the background to pan, click a pin to start a wire
// (or drag pin to pin), double-click or double-tap a part to edit it.
// Keys: arrows move the selection (Shift: 5 squares) or the place/wire cursor; Enter edits, places or adds
// a wire point; . and , jump the cursor between pins; R rotate, F flip, W wire, V select, Delete,
// Backspace (while wiring: remove a corner), Ctrl/Cmd+Z and Shift+Z, + - zoom, 0 fit, Escape cancel.

import { formatEng, svgEl } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';
import {
  TYPES, clone, emptyDrawing, makePart, pinsOf, rotateVec, onWire, findMarks, connectivity, linkSignature,
  buildNetlist, nameFor, parseValue, labelProblem, idProblem, parseDrawing, normalizeWires, reattach, shiftWire, elbow,
} from './netlist.js';

const G = 20;                                   // grid spacing in drawing units
const INK = '#26252e';
const LINE = { stroke: INK, 'stroke-width': 2, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
const FONT = { 'font-size': 13, 'font-family': '"Source Sans 3", sans-serif', fill: INK };

const PALETTE = [
  ['Parts', [['R', 'Resistor'], ['C', 'Capacitor'], ['L', 'Inductor'], ['POT', 'Potentiometer'], ['OPAMP', 'Op amp'], ['GND', 'Ground'], ['LABEL', 'Net label']]],
  ['Instruments', [['PSU1', 'PSU CH1'], ['PSU2', 'PSU CH2'], ['PSU3', 'PSU CH3'], ['GEN1', 'Gen CH1'], ['GEN2', 'Gen CH2'],
    ['SCOPE1', 'CH1 probe'], ['CLIP1', 'CH1 clip'], ['SCOPE2', 'CH2 probe'], ['CLIP2', 'CH2 clip'], ['DMMRED', 'DMM red'], ['DMMBLK', 'DMM black']]],
];

// Text and fill of the one-pin flags.
const TAGS = {
  SCOPE1: ['CH1', '#fbe9a6'], SCOPE2: ['CH2', '#cbeeea'], CLIP1: ['CH1 GND', '#fbe9a6'], CLIP2: ['CH2 GND', '#cbeeea'],
  DMMRED: ['DMM +', '#f9d3e2'], DMMBLK: ['DMM COM', '#d9d7de'], LABEL: ['', '#ffffff'],
};

// Create the editor inside `host`.
export function createEditor(host, { onChange } = {}) {
  let drawing = emptyDrawing();
  let tool = 'select';                          // 'select' | 'wire' | 'place'
  let placing = null;                           // the part being placed, not yet in the drawing
  let wiring = null;                            // { points, dir }
  let cursor = [0, 0];                          // place and wire cursor, grid units
  let selection = null;                         // { kind: 'part' | 'wire', key }
  let drag = null;
  let overlay = null;
  let messages = [];
  let lastTap = null;
  let wireKey = 0;
  let potEditing = false;
  let fitted = false;
  const undoStack = [], redoStack = [];
  const view = { s: 1, x: 40, y: 40 };
  const pointers = new Map();

  // ---------- page elements ----------

  // A child element with a class and optional text.
  function make(tag, cls, parent, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  const root = make('div', 'bed', host);
  const toolbar = make('div', 'bed-toolbar', root);
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Drawing actions');
  const buttons = {};
  for (const [name, label, title, action] of [
    ['select', 'Select', 'Select and move (V)', () => setTool('select')],
    ['wire', 'Wire', 'Draw wires (W)', () => { setTool('wire'); focusCanvas(); }],
    ['rotate', 'Rotate', 'Rotate (R)', () => rotate()],
    ['flip', 'Flip', 'Flip: swap ends, or op amp inputs (F)', () => flip()],
    ['edit', 'Edit value', 'Edit name and value (Enter)', () => openForm()],
    ['delete', 'Delete', 'Delete (Delete key)', () => remove()],
    ['undo', 'Undo', 'Undo (Ctrl or Cmd Z)', () => undo()],
    ['redo', 'Redo', 'Redo (Ctrl or Cmd Shift Z)', () => redo()],
    ['zoomin', 'Zoom +', 'Zoom in (+)', () => zoomBy(1.25)],
    ['zoomout', 'Zoom −', 'Zoom out (−)', () => zoomBy(0.8)],
    ['fit', 'Fit', 'Zoom to fit (0)', () => fit()],
    ['clear', 'Clear', 'Remove everything (Undo restores it)', () => clear()],
  ]) {
    const button = make('button', '', toolbar, label);
    button.type = 'button';
    button.title = title;
    button.dataset.action = name;
    button.addEventListener('click', action);
    buttons[name] = button;
  }

  const palette = make('div', 'bed-palette', root);
  const paletteButtons = {};
  for (const [groupName, items] of PALETTE) {
    const group = make('div', 'bed-group', palette);
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', groupName);
    make('span', 'bed-group-name', group, groupName);
    for (const [type, label] of items) {
      const button = make('button', '', group, label);
      button.type = 'button';
      button.dataset.type = type;
      button.title = 'Place: ' + TYPES[type].name;
      button.addEventListener('click', () => startPlacing(type));
      paletteButtons[type] = button;
    }
  }

  const stage = make('div', 'bed-stage', root);
  const svg = svgEl('svg', { class: 'bed-svg', tabindex: 0, role: 'application', 'aria-label': 'Schematic drawing. Arrow keys move, Enter acts, Tab visits parts and wires.' }, stage);
  const world = svgEl('g', {}, svg);
  const defs = svgEl('defs', {}, svg);
  const gridId = 'bedgrid' + Math.random().toString(36).slice(2, 8);
  const pattern = svgEl('pattern', { id: gridId, x: -G / 2, y: -G / 2, width: G, height: G, patternUnits: 'userSpaceOnUse' }, defs);
  svgEl('circle', { cx: G / 2, cy: G / 2, r: 1.1, fill: '#c9c3b4' }, pattern);
  svgEl('rect', { x: -20000, y: -20000, width: 40000, height: 40000, fill: `url(#${gridId})` }, world);
  const content = svgEl('g', {}, world);
  const wireLayer = svgEl('g', {}, content);
  const partLayer = svgEl('g', {}, content);
  const markLayer = svgEl('g', { 'pointer-events': 'none' }, content);
  const overlayLayer = svgEl('g', { class: 'bed-overlay', 'pointer-events': 'none' }, world);
  const toolLayer = svgEl('g', { 'pointer-events': 'none' }, world);

  const potBox = make('div', 'bed-pot', stage);
  potBox.hidden = true;
  const potLabel = make('label', '', potBox);
  const potName = make('span', '', potLabel);
  const potRange = make('input', '', potLabel);
  Object.assign(potRange, { type: 'range', min: 0, max: 100, step: 1 });
  const potOut = make('output', '', potBox);

  const form = make('form', 'bed-form', stage);
  form.hidden = true;
  form.noValidate = true;
  form.setAttribute('role', 'dialog');
  const status = make('div', 'bed-status', root);
  status.setAttribute('role', 'status');

  // Show a short message under the drawing.
  function say(text) {
    status.textContent = text;
  }

  // ---------- drawing the symbols ----------

  // A drawing-unit offset from the part origin, turned by its rotation.
  function place(part, dx, dy) {
    const [x, y] = rotateVec(dx, dy, part.rot);
    return [part.x * G + x, part.y * G + y];
  }

  // The flag text of a one-pin terminal or net label.
  function tagText(part) {
    return part.type === 'LABEL' ? part.name : TAGS[part.type][0];
  }

  // The box of a flag, which sits one square from its pin.
  function tagBox(part) {
    const w = Math.max(30, tagText(part).length * 7.6 + 12), h = 20;
    const [dx, dy] = rotateVec(0, -1, part.rot);
    const cx = part.x * G + dx * (G * 0.8 + w / 2), cy = part.y * G + dy * (G * 0.8 + h / 2);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  // The box a part's symbol occupies, for selecting it and outlining it.
  function symbolBox(part) {
    if (TAGS[part.type]) {
      const b = tagBox(part);
      const x = Math.min(b.x, part.x * G), y = Math.min(b.y, part.y * G);
      return { x, y, w: Math.max(b.x + b.w, part.x * G) - x, h: Math.max(b.y + b.h, part.y * G) - y };
    }
    let local = [-40, -13, 40, 13];
    if (part.type === 'POT') local = [-40, -40, 40, 10];
    else if (part.type === 'OPAMP') local = [-40, -36, 36, 36];
    else if (part.type === 'GND') local = [-13, 0, 13, 19];
    else if (part.type.startsWith('PSU')) local = [-19, -40, 19, 40];
    else if (part.type.startsWith('GEN')) local = [-19, 0, 19, 75];
    const a = place(part, local[0], local[1]), b = place(part, local[2], local[3]);
    return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
  }

  // Draw a part's symbol into `g`, using the shapes of lib/schematic.js where it has them.
  function drawSymbol(g, part) {
    if (TAGS[part.type]) return drawTag(g, part);
    const mirror = part.flip && part.type !== 'OPAMP' ? ' scale(-1,1)' : '';
    const sym = svgEl('g', { transform: `translate(${part.x * G},${part.y * G}) rotate(${part.rot})${mirror}` }, g);
    const s = schematic(sym);
    if (part.type === 'R') s.resistor(-40, 0, 40, 0);
    else if (part.type === 'C') s.capacitor(-40, 0, 40, 0);
    else if (part.type === 'L') s.inductor(-40, 0, 40, 0);
    else if (part.type === 'POT') {
      s.resistor(-40, 0, 40, 0);
      svgEl('path', { ...LINE, d: 'M0,-40 L0,-9 M-5,-17 L0,-9 L5,-17' }, sym);
    } else if (part.type === 'GND') s.ground(0, 0);
    else if (part.type.startsWith('PSU')) s.vsource(0, 40, 0, -40);
    else if (part.type.startsWith('GEN')) {
      s.acsource(0, 56, 0, 0);
      s.ground(0, 56);
    } else if (part.type === 'OPAMP') drawOpamp(g, sym, part);
  }

  // Op amp triangle, leads and pin marks; the marks stay upright at any rotation.
  function drawOpamp(g, sym, part) {
    svgEl('path', { ...LINE, d: 'M-60,-20 L-36,-20 M-60,20 L-36,20 M32,0 L60,0 M0,-60 L0,-16 M0,60 L0,16' }, sym);
    svgEl('path', { ...LINE, fill: '#fff', d: 'M-36,-34 L32,0 L-36,34 Z' }, sym);
    const minusY = part.flip ? 20 : -20;
    for (const [text, dx, dy, size] of [['−', -27, minusY, 16], ['+', -27, -minusY, 16], ['V+', -12, -40, 11], ['V−', -12, 40, 11]]) {
      const [x, y] = place(part, dx, dy);
      svgEl('text', { ...FONT, class: 'bed-label', 'font-size': size, x, y: y + size / 3, 'text-anchor': 'middle' }, g, text);
    }
  }

  // A one-pin flag: a lead and a named box.
  function drawTag(g, part) {
    const b = tagBox(part);
    const [dx, dy] = rotateVec(0, -1, part.rot);
    const x = part.x * G, y = part.y * G;
    const fill = TAGS[part.type][1];
    svgEl('path', { ...LINE, d: `M${x},${y} L${x + dx * G * 0.8},${y + dy * G * 0.8}` }, g);
    svgEl('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: part.type === 'LABEL' ? 2 : 9, fill, stroke: INK, 'stroke-width': 1.5 }, g);
    svgEl('text', { ...FONT, 'font-weight': 600, x: b.x + b.w / 2, y: b.y + 14.5, 'text-anchor': 'middle' }, g, tagText(part));
  }

  // The value shown beside a part.
  function valueText(part) {
    if (part.type === 'POT') return `${formatEng(part.value, 'Ω')}, ${part.pos}%`;
    if (part.type === 'L' && part.rs) return `${formatEng(part.value, 'H')} (${formatEng(part.rs, 'Ω')})`;
    return TYPES[part.type].unit ? formatEng(part.value, TYPES[part.type].unit) : '';
  }

  // Draw the designator and value where they clear the symbol.
  function drawLabels(g, part) {
    const x = part.x * G, y = part.y * G;
    const vertical = part.rot === 90 || part.rot === 270;
    // text lines beside the point (x, y), on the side (dx, dy)
    function lines(texts, dx, dy, clear) {
      texts.forEach((t, i) => {
        const pos = dx
          ? { x: x + dx * (clear + 5), y: y + 4.5 + (i - (texts.length - 1) / 2) * 15, 'text-anchor': dx > 0 ? 'start' : 'end' }
          : { x, y: dy < 0 ? y - clear - 4 - (texts.length - 1 - i) * 15 : y + clear + 13 + i * 15, 'text-anchor': 'middle' };
        svgEl('text', { ...FONT, class: 'bed-label', ...pos }, g, t);
      });
    }
    const two = [part.id, valueText(part)];
    if (part.type === 'R' || part.type === 'L' || part.type === 'C') {
      lines(two, vertical ? 1 : 0, vertical ? 0 : -1, part.type === 'C' ? 16 : 15);
    } else if (part.type === 'POT') {
      const [dx, dy] = rotateVec(0, -1, part.rot);
      lines(two, dx ? -dx : 0, dy ? -dy : 0, 15);
    } else if (part.type === 'OPAMP') {
      const [lx, ly] = place(part, 24, -30);
      svgEl('text', { ...FONT, class: 'bed-label', x: lx, y: ly, 'text-anchor': 'middle' }, g, part.id);
    } else if (part.type.startsWith('PSU')) {
      lines([TYPES[part.type].name], vertical ? 0 : 1, vertical ? -1 : 0, 19);
    } else if (part.type.startsWith('GEN')) {
      const [cx, cy] = place(part, 0, 28);
      const pos = vertical ? { x: cx, y: cy - 23, 'text-anchor': 'middle' } : { x: cx - 23, y: cy + 4.5, 'text-anchor': 'end' };
      svgEl('text', { ...FONT, class: 'bed-label', ...pos }, g, TYPES[part.type].name.toUpperCase());
    }
  }

  // ---------- rendering ----------

  // SVG path data through grid points.
  function pathData(points) {
    return 'M' + points.map((p) => `${p[0] * G},${p[1] * G}`).join(' L');
  }

  // The accessible name of a part.
  function describe(part) {
    const value = TYPES[part.type].unit ? ', ' + valueText(part) : '';
    const text = nameFor(part);
    const notes = messages.filter((m) => m.ids.includes(part.id)).map((m) => ' ' + m.severity + ': ' + m.message).join('');
    return (TYPES[part.type].prefix && TYPES[part.type].unit ? TYPES[part.type].name + ' ' + text : text) + value + '.' + notes;
  }

  // Redraw the whole drawing, keeping keyboard focus on the same part or wire.
  function render() {
    const active = document.activeElement;
    const focusKey = active && svg.contains(active) ? active.getAttribute('data-key') : null;
    messages = buildNetlist(drawing).errors;
    wireLayer.replaceChildren();
    partLayer.replaceChildren();
    markLayer.replaceChildren();

    drawing.wires.forEach((wire, i) => {
      const g = svgEl('g', { class: 'bed-el bed-wire', tabindex: 0, role: 'button', 'data-key': 'wire:' + wire.k, 'aria-label': `Wire ${i + 1}` }, wireLayer);
      svgEl('path', { class: 'bed-ring', d: pathData(wire.points) }, g);
      svgEl('path', { ...LINE, class: 'bed-line', d: pathData(wire.points) }, g);
    });

    for (const part of drawing.parts) {
      const mine = messages.filter((m) => m.ids.includes(part.id));
      const level = mine.some((m) => m.severity === 'error') ? ' has-error' : mine.length ? ' has-warning' : '';
      const g = svgEl('g', { class: 'bed-el bed-part' + level, tabindex: 0, role: 'button', 'data-key': 'part:' + part.id, 'aria-label': describe(part) }, partLayer);
      const b = symbolBox(part);
      svgEl('rect', { class: 'bed-ring', x: b.x - 4, y: b.y - 4, width: b.w + 8, height: b.h + 8, rx: 6 }, g);
      drawSymbol(g, part);
      drawLabels(g, part);
      if (level) {
        const badge = svgEl('g', { class: 'bed-badge' }, g);
        svgEl('title', {}, badge, mine.map((m) => m.message).join('\n'));
        svgEl('circle', { cx: b.x - 4, cy: b.y - 4, r: 6.5 }, badge);
        svgEl('text', { x: b.x - 4, y: b.y - 0.5, 'text-anchor': 'middle' }, badge, '!');
      }
    }

    const marks = findMarks(drawing.parts, drawing.wires);
    const s = schematic(markLayer);
    for (const [x, y] of marks.junctions) s.dot(x * G, y * G).setAttribute('class', 'bed-junction');
    for (const [x, y] of marks.openEnds) s.terminal(x * G, y * G).setAttribute('class', 'bed-open');
    const conn = connectivity(drawing);
    const size = new Map();
    for (const pin of conn.pins) size.set(pin.group, (size.get(pin.group) || 0) + 1);
    for (const pin of conn.pins) {
      if (size.get(pin.group) === 1) svgEl('circle', { class: 'bed-pin', cx: pin.x * G, cy: pin.y * G, r: 3 }, markLayer);
    }

    if (focusKey) {
      const again = svg.querySelector(`[data-key="${focusKey}"]`);
      (again || svg).focus({ preventScroll: true });
    }
    renderOverlay(conn);
    paintSelection();
    renderTool();
    for (const type in paletteButtons) {
      const used = TYPES[type].fixedId && drawing.parts.some((p) => p.type === type);
      paletteButtons[type].disabled = Boolean(used);
      paletteButtons[type].classList.toggle('placed', Boolean(used));
      paletteButtons[type].setAttribute('aria-label', paletteButtons[type].textContent + (used ? ', already placed' : ''));
      paletteButtons[type].title = used ? TYPES[type].name + ' is already placed' : 'Place: ' + TYPES[type].name;
    }
  }

  // The selected part or wire, or null.
  function selected() {
    if (!selection) return null;
    const list = selection.kind === 'part' ? drawing.parts : drawing.wires;
    return list.find((item) => (selection.kind === 'part' ? item.id : item.k) === selection.key) || null;
  }

  // Mark the selection, update the toolbar and the potentiometer slider.
  function paintSelection() {
    const item = selected();
    if (!item) selection = null;
    for (const el of svg.querySelectorAll('.bed-el')) {
      el.classList.toggle('selected', Boolean(selection) && el.getAttribute('data-key') === selection.kind + ':' + selection.key);
    }
    const isPart = selection && selection.kind === 'part';
    buttons.select.setAttribute('aria-pressed', tool === 'select');
    buttons.wire.setAttribute('aria-pressed', tool === 'wire');
    buttons.delete.disabled = !selection;
    buttons.rotate.disabled = !isPart && !placing;
    buttons.flip.disabled = !isPart && !placing;
    buttons.edit.disabled = !isPart;
    buttons.undo.disabled = !undoStack.length;
    buttons.redo.disabled = !redoStack.length;
    for (const type in paletteButtons) paletteButtons[type].classList.toggle('on', Boolean(placing) && placing.type === type);

    const pot = isPart && item.type === 'POT' && tool === 'select' && form.hidden && !(drag && drag.moved);
    potBox.hidden = !pot;
    if (pot) {
      potName.textContent = item.id + ' wiper';
      if (!potEditing) potRange.value = item.pos;
      potOut.textContent = item.pos + '%';
      // clear the symbol and the two lines of text that may sit under it
      const b = symbolBox(item);
      floatNear(potBox, { ...b, h: b.h + 34 });
    }
  }

  // Position a floating box under (or above) a symbol, inside the stage.
  function floatNear(box, b) {
    const width = stage.clientWidth, height = stage.clientHeight;
    const left = view.x + (b.x + b.w / 2) * view.s - box.offsetWidth / 2;
    let top = view.y + (b.y + b.h) * view.s + 10;
    if (top + box.offsetHeight > height - 4) top = view.y + (b.y - 34) * view.s - box.offsetHeight - 10;
    box.style.left = Math.max(4, Math.min(left, width - box.offsetWidth - 4)) + 'px';
    box.style.top = Math.max(4, Math.min(top, height - box.offsetHeight - 4)) + 'px';
  }

  // Draw the ghost part, the wire being drawn and the keyboard cursor.
  function renderTool() {
    toolLayer.replaceChildren();
    if (tool === 'place') {
      const ghost = { ...placing, x: cursor[0], y: cursor[1] };
      const g = svgEl('g', { class: 'bed-ghost' }, toolLayer);
      drawSymbol(g, ghost);
      for (const pin of pinsOf(ghost)) svgEl('circle', { class: 'bed-pin', cx: pin.x * G, cy: pin.y * G, r: 3 }, g);
    }
    if (wiring) {
      const points = wiring.points.concat(route(cursor).slice(1));
      svgEl('path', { ...LINE, class: 'bed-preview', d: pathData(points) }, toolLayer);
    }
    if (tool !== 'select' || wiring) {
      const x = cursor[0] * G, y = cursor[1] * G;
      svgEl('path', { class: 'bed-cursor', d: `M${x - 9},${y} L${x + 9},${y} M${x},${y - 9} L${x},${y + 9}` }, toolLayer);
    }
  }

  // Node voltage tags and current arrows, placed clear of symbols and text.
  function renderOverlay(conn) {
    overlayLayer.replaceChildren();
    if (!overlay) return;
    const taken = drawing.parts.map(symbolBox);
    for (const text of partLayer.querySelectorAll('.bed-label')) {
      const b = text.getBBox();
      taken.push({ x: b.x, y: b.y, w: b.width, h: b.height });
    }
    const hits = (a) => taken.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);

    for (const part of drawing.parts) {
      const amps = overlay.i && overlay.i[part.id];
      if (!Number.isFinite(amps) || !['R', 'C', 'L', 'PSU1', 'PSU2', 'PSU3'].includes(part.type)) continue;
      const pins = pinsOf(part);
      // positive current runs a to b through a part, and out of the + terminal of a supply
      const [from, to] = part.type.startsWith('PSU') ? [pins[1], pins[0]] : [pins[0], pins[1]];
      const sign = amps < 0 ? -1 : 1;
      const dx = Math.sign(to.x - from.x) * sign, dy = Math.sign(to.y - from.y) * sign;
      const half = part.type.startsWith('PSU') ? 19 : part.type === 'C' ? 14 : 9;
      const cx = part.x * G + (dy ? -(half + 8) : 0), cy = part.y * G + (dx ? half + 8 : 0);
      const s = schematic(overlayLayer);
      const ax = dx ? cx - 24 : cx;               // on a horizontal part the value sits beside the arrow
      s.arrow(ax - dx * 11, cy - dy * 11, ax + dx * 11, cy + dy * 11);
      const text = formatEng(Math.abs(amps), 'A');
      const pos = dy ? { x: cx - 8, y: cy + 4, 'text-anchor': 'end' } : { x: cx - 8, y: cy + 5 };
      const label = svgEl('text', { ...FONT, class: 'bed-current', ...pos }, overlayLayer, text);
      const b = label.getBBox();
      taken.push({ x: b.x, y: b.y, w: b.width, h: b.height });
    }

    for (const [name, net] of conn.nets) {
      const volts = overlay.v && overlay.v[name];
      if (name === '0' || !Number.isFinite(volts)) continue;
      const text = formatEng(volts, 'V');
      const w = text.length * 7 + 10, h = 17;
      const spots = [];
      const segments = net.wires.flatMap((i) => drawing.wires[i].points.slice(1).map((b, k) => [drawing.wires[i].points[k], b]))
        .sort((p, q) => Math.abs(q[1][0] - q[0][0]) + Math.abs(q[1][1] - q[0][1]) - Math.abs(p[1][0] - p[0][0]) - Math.abs(p[1][1] - p[0][1]));
      for (const t of [0.5, 0.25, 0.75]) {
        for (const [a, b] of segments) {
          const x = (a[0] + (b[0] - a[0]) * t) * G, y = (a[1] + (b[1] - a[1]) * t) * G;
          if (a[1] === b[1]) spots.push([x - w / 2, y - h - 4], [x - w / 2, y + 4]);
          else spots.push([x + 5, y - h / 2], [x - w - 5, y - h / 2]);
        }
      }
      for (const pin of net.pins) {
        const x = pin.x * G, y = pin.y * G;
        for (const gap of [5, 28]) spots.push([x + gap, y - h - 3], [x - w - gap, y - h - 3], [x + gap, y + 3], [x - w - gap, y + 3]);
      }
      if (!spots.length) continue;
      const free = spots.find(([x, y]) => !hits({ x, y, w, h })) || spots[0];
      taken.push({ x: free[0], y: free[1], w, h });
      const g = svgEl('g', { class: 'bed-volt', 'data-node': name }, overlayLayer);
      svgEl('rect', { x: free[0], y: free[1], width: w, height: h, rx: 5 }, g);
      svgEl('text', { ...FONT, x: free[0] + w / 2, y: free[1] + 13, 'text-anchor': 'middle' }, g, text);
    }
  }

  // ---------- view ----------

  // Apply pan and zoom.
  function applyView() {
    world.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.s})`);
    if (!potBox.hidden) paintSelection();
  }

  // Zoom by `factor`, holding the screen point (sx, sy) still; the middle by default.
  function zoomBy(factor, sx = stage.clientWidth / 2, sy = stage.clientHeight / 2) {
    const s = Math.max(0.25, Math.min(4, view.s * factor));
    view.x = sx - (sx - view.x) * (s / view.s);
    view.y = sy - (sy - view.y) * (s / view.s);
    view.s = s;
    applyView();
  }

  // Zoom and pan so that the whole drawing shows.
  function fit() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const b = content.getBBox();
    // room at the sides for the current labels a host's overlay adds beside vertical parts and supplies
    if (b.width || b.height) Object.assign(b, { x: b.x - 55, width: b.width + 55 });
    if (!b.width && !b.height) {
      Object.assign(view, { s: width < 500 ? 0.9 : 1.1, x: width / 2, y: height / 2 });
    } else {
      view.s = Math.max(0.25, Math.min(1.5, (width - 24) / (b.width + 8), (height - 24) / (b.height + 8)));
      view.x = width / 2 - (b.x + b.width / 2) * view.s;
      view.y = height / 2 - (b.y + b.height / 2) * view.s;
    }
    fitted = true;
    applyView();
  }

  // Pan just enough to show the point (x, y) in drawing units.
  function reveal(x, y) {
    const margin = 30;
    const sx = view.x + x * view.s, sy = view.y + y * view.s;
    const width = stage.clientWidth, height = stage.clientHeight;
    if (sx < margin) view.x += margin - sx;
    else if (sx > width - margin) view.x -= sx - width + margin;
    if (sy < margin) view.y += margin - sy;
    else if (sy > height - margin) view.y -= sy - height + margin;
    applyView();
  }

  // The grid point in the middle of the visible drawing.
  function middle() {
    return [Math.round((stage.clientWidth / 2 - view.x) / view.s / G), Math.round((stage.clientHeight / 2 - view.y) / view.s / G)];
  }

  // Keyboard focus to the drawing surface.
  function focusCanvas() {
    svg.focus({ preventScroll: true });
  }

  // ---------- changes and history ----------

  // Give each wire a runtime key, used for selection and focus.
  function keyWires(wires) {
    const used = new Set();
    return wires.map((w) => {
      const k = w.k && !used.has(w.k) ? w.k : ++wireKey;
      used.add(k);
      return { ...w, k };
    });
  }

  // A drawing ready to keep: wires tidied and keyed.
  function tidy(next) {
    return { version: 1, parts: next.parts, wires: keyWires(normalizeWires(next.parts, next.wires)) };
  }

  // Wires without their runtime keys.
  function bare(d) {
    return { version: 1, parts: d.parts, wires: d.wires.map((w) => ({ points: w.points })) };
  }

  // Record the present drawing for undo, and drop the redo list.
  function remember() {
    undoStack.push(clone(drawing));
    if (undoStack.length > 200) undoStack.shift();
    redoStack.length = 0;
  }

  // Show a changed drawing and tell the host.
  function changed() {
    overlay = null;
    render();
    if (onChange) onChange();
  }

  // Make `next` the drawing as one undoable step.
  function commit(next) {
    const done = tidy(next);
    if (JSON.stringify(bare(done)) === JSON.stringify(bare(drawing))) {
      render();
      return;
    }
    remember();
    drawing = done;
    changed();
  }

  // Step back or forward through the history.
  function step(from, to, word) {
    if (!from.length) return say('Nothing to ' + word + '.');
    cancel();
    to.push(clone(drawing));
    drawing = from.pop();
    say(word === 'undo' ? 'Undone.' : 'Redone.');
    changed();
  }

  // Undo one step.
  function undo() {
    step(undoStack, redoStack, 'undo');
  }

  // Redo one step.
  function redo() {
    step(redoStack, undoStack, 'redo');
  }

  // The drawing with one part changed and its wires still attached.
  function altered(base, id, changes) {
    const old = base.parts.find((p) => p.id === id);
    const part = { ...old, ...changes };
    return { parts: base.parts.map((p) => (p === old ? part : p)), wires: reattach(base.parts, base.wires, old, part) };
  }

  // Warn when a move or rotation joined or separated pins.
  function checkLinks(before) {
    if (linkSignature(drawing) !== before) say('That move changed which pins are connected. Undo if that was not intended.');
  }

  // Move the selected part or wire by whole grid squares.
  function moveSelection(dx, dy) {
    const item = selected();
    if (!item) return;
    const before = linkSignature(drawing);
    if (selection.kind === 'part') {
      commit(altered(drawing, item.id, { x: item.x + dx, y: item.y + dy }));
      const now = selected();
      if (now) reveal(now.x * G, now.y * G);
    } else {
      const index = drawing.wires.indexOf(item);
      commit({ parts: drawing.parts, wires: shiftWire(drawing.parts, drawing.wires, index, dx, dy) });
    }
    checkLinks(before);
  }

  // Rotate the part being placed, or the selected part, a quarter turn.
  function rotate() {
    if (placing) {
      placing.rot = (placing.rot + 90) % 360;
      return renderTool();
    }
    const item = selected();
    if (!item || selection.kind !== 'part') return say('Select a part to rotate.');
    const before = linkSignature(drawing);
    commit(altered(drawing, item.id, { rot: (item.rot + 90) % 360 }));
    checkLinks(before);
  }

  // Swap a part's ends (on an op amp, its inputs). Wires stay where they are.
  function flip() {
    if (placing) {
      placing.flip = !placing.flip;
      return renderTool();
    }
    const item = selected();
    if (!item || selection.kind !== 'part') return say('Select a part to flip.');
    commit({ parts: drawing.parts.map((p) => (p === item ? { ...p, flip: !p.flip } : p)), wires: drawing.wires });
  }

  // Delete the selected part or wire.
  function remove() {
    const item = selected();
    if (!item) return say('Select a part or a wire to delete.');
    const kind = selection.kind;
    selection = null;
    focusCanvas();
    commit({ parts: drawing.parts.filter((p) => p !== item), wires: drawing.wires.filter((w) => w !== item) });
    say(kind === 'part' ? nameFor(item) + ' deleted.' : 'Wire deleted.');
  }

  // Remove everything.
  function clear() {
    cancel();
    selection = null;
    commit(emptyDrawing());
    say('Cleared. Undo restores the drawing.');
  }

  // ---------- tools ----------

  // Abandon a wire, a placement or an open form.
  function cancel() {
    closeForm();
    wiring = null;
    placing = null;
    tool = 'select';
    drag = null;
    renderTool();
  }

  // Switch to the select or wire tool.
  function setTool(name) {
    cancel();
    tool = name;
    if (name === 'wire') {
      selection = null;
      cursor = middle();
      say('Wire: click a pin or a wire to start, click to add corners, click a pin or a wire to finish.');
    } else say('');
    paintSelection();
    renderTool();
  }

  // Start placing a part from the palette.
  function startPlacing(type) {
    const again = placing && placing.type === type;
    cancel();
    if (again) return paintSelection();
    tool = 'place';
    placing = makePart(type, 0, 0, drawing.parts);
    selection = null;
    cursor = middle();
    say(`Placing ${TYPES[type].name}: click the drawing, or move with arrow keys and press Enter. Escape cancels.`);
    focusCanvas();
    paintSelection();
    renderTool();
  }

  // Put the part being placed at the cursor.
  function drop() {
    const part = { ...placing, x: cursor[0], y: cursor[1] };
    if (drawing.parts.some((p) => p.type === part.type && p.x === part.x && p.y === part.y && p.rot === part.rot)) {
      return say('There is already one exactly there. Move the cursor.');
    }
    tool = 'select';
    placing = null;
    selection = { kind: 'part', key: part.id };
    commit({ parts: drawing.parts.concat(part), wires: drawing.wires });
    say(nameFor(part) + ' placed.');
    focusCanvas();
  }

  // The pin at a grid point, or null.
  function pinAt(x, y) {
    for (const part of drawing.parts) {
      const pin = pinsOf(part).find((p) => p.x === x && p.y === y);
      if (pin) return { ...pin, part };
    }
    return null;
  }

  // Is there a wire through the grid point?
  function wireAt(point) {
    return drawing.wires.some((w) => onWire(point, w.points));
  }

  // The right-angle path from the last wire point to `target`.
  function route(target) {
    const points = wiring.points, last = points[points.length - 1];
    const pin = pinAt(target[0], target[1]);
    let horizontal = Math.abs(target[0] - last[0]) >= Math.abs(target[1] - last[1]);
    if (points.length === 1 && wiring.dir) horizontal = wiring.dir[0] !== 0;
    else if (points.length > 1) horizontal = points[points.length - 2][0] === last[0];
    else if (pin) horizontal = pin.dir[0] === 0;
    return elbow(last, target, horizontal);
  }

  // Start a wire at a pin or on a wire.
  function startWire(point) {
    const pin = pinAt(point[0], point[1]);
    if (!pin && !wireAt(point)) return say('Start a wire on a pin or on a wire.');
    wiring = { points: [point], dir: pin ? pin.dir : null };
    cursor = point;
    say('Click to add a corner; click a pin or a wire to finish. Escape cancels.');
    renderTool();
  }

  // Add a corner at `point`, finishing the wire there if it is a pin or a wire, or if asked to.
  function addWirePoint(point, finish = false) {
    const last = wiring.points[wiring.points.length - 1];
    if (point[0] === last[0] && point[1] === last[1]) return endWire();
    const done = finish || pinAt(point[0], point[1]) || wireAt(point);
    wiring.points = wiring.points.concat(route(point).slice(1));
    cursor = point;
    if (done) endWire();
    else renderTool();
  }

  // Keep the wire drawn so far.
  function endWire() {
    const points = wiring.points;
    wiring = null;
    if (points.length < 2) {
      say('Wire cancelled.');
      return renderTool();
    }
    commit({ parts: drawing.parts, wires: drawing.wires.concat({ points }) });
    say('Wire added.');
  }

  // Keyboard or click action at the cursor.
  function act() {
    if (tool === 'place') drop();
    else if (wiring) addWirePoint(cursor);
    else startWire(cursor);
  }

  // Move the place and wire cursor.
  function moveCursor(x, y) {
    cursor = [x, y];
    reveal(x * G, y * G);
    const pin = pinAt(x, y);
    const names = { a: 'end a', b: 'end b', w: 'wiper', inp: '+ input', inn: '− input', out: 'output', vp: 'V+', vn: 'V−', p: '+ terminal', n: '− terminal' };
    if (pin) say(`On ${nameFor(pin.part)} ${names[pin.name] || 'pin'}.`);
    else say(wireAt(cursor) ? 'On a wire.' : `Cursor at ${x}, ${y}.`);
    renderTool();
  }

  // Jump the cursor to the next or previous pin, top to bottom.
  function jumpPin(direction) {
    const order = (p, q) => p[1] - q[1] || p[0] - q[0];
    const points = drawing.parts.flatMap((part) => pinsOf(part).map((p) => [p.x, p.y])).sort(order);
    if (!points.length) return;
    const after = direction > 0 ? points.find((p) => order(p, cursor) > 0) : [...points].reverse().find((p) => order(p, cursor) < 0);
    const next = after || points[direction > 0 ? 0 : points.length - 1];
    moveCursor(next[0], next[1]);
  }

  // ---------- value form ----------

  // A value as the student might type it: 4700 -> "4.7k".
  function typed(value) {
    return formatEng(value, '', 6).replace(/(\.\d*?)0+ /, '$1 ').replace('. ', ' ').replace(' ', '');
  }

  // Open the inline form for the selected part.
  function openForm() {
    const part = selected();
    if (!part || selection.kind !== 'part') return say('Select a part to edit.');
    const fields = [];
    if (part.type === 'LABEL') fields.push(['name', 'Net name', part.name]);
    else if (TYPES[part.type].prefix && part.type !== 'GND') {
      fields.push(['id', 'Name', part.id]);
      if (part.type === 'POT') fields.push(['value', 'Total resistance (Ω)', typed(part.value)], ['pos', 'Wiper (0 to 100 %)', String(part.pos)]);
      else if (TYPES[part.type].unit) fields.push(['value', `Value (${TYPES[part.type].unit})`, typed(part.value)]);
      if (part.type === 'L') fields.push(['rs', 'Winding resistance (Ω)', typed(part.rs)]);
    } else {
      return say(`${nameFor(part)} has nothing to edit here${TYPES[part.type].fixedId ? '; its settings are on the instrument panel' : ''}.`);
    }

    form.replaceChildren();
    form.setAttribute('aria-label', 'Edit ' + nameFor(part));
    const inputs = {};
    for (const [name, label, value] of fields) {
      const row = make('label', '', form, label);
      const input = make('input', '', row);
      Object.assign(input, { type: 'text', name, value, autocomplete: 'off', spellcheck: false });
      input.setAttribute('autocapitalize', 'off');
      inputs[name] = input;
    }
    const error = make('div', 'bed-form-error', form);
    error.setAttribute('role', 'alert');
    const row = make('div', 'bed-form-buttons', form);
    make('button', '', row, 'OK').type = 'submit';
    const no = make('button', '', row, 'Cancel');
    no.type = 'button';
    no.addEventListener('click', () => { closeForm(); focusCanvas(); });
    form.onsubmit = (event) => {
      event.preventDefault();
      const result = readForm(part, inputs);
      if (result.error) {
        error.textContent = result.error;
        const bad = inputs[result.field];
        bad.setAttribute('aria-invalid', 'true');
        bad.focus();
        bad.select();
        return;
      }
      closeForm();
      selection = { kind: 'part', key: result.part.id };
      focusCanvas();
      commit({ parts: drawing.parts.map((p) => (p.id === part.id ? result.part : p)), wires: drawing.wires });
    };
    form.hidden = false;
    potBox.hidden = true;
    floatNear(form, symbolBox(part));
    const first = inputs.value || inputs.name || inputs.id;
    first.focus();
    first.select();
  }

  // The edited part from the form fields, or { error, field }.
  function readForm(part, inputs) {
    const next = { ...part };
    if (inputs.id) {
      const id = inputs.id.value.trim();
      const problem = idProblem(id, part, drawing.parts);
      if (problem) return { error: problem, field: 'id' };
      next.id = id;
    }
    if (inputs.name) {
      const name = inputs.name.value.trim().replace(/−/g, '-');
      const problem = labelProblem(name);
      if (problem) return { error: problem, field: 'name' };
      next.name = name;
    }
    for (const field of ['value', 'rs']) {
      if (!inputs[field]) continue;
      const result = parseValue(inputs[field].value, field === 'rs');
      if (!result.ok) return { error: result.error, field };
      next[field] = result.value;
    }
    if (inputs.pos) {
      const text = inputs.pos.value.trim().replace(/%$/, '');
      const pos = Number(text);
      if (!text || !(pos >= 0 && pos <= 100)) return { error: 'The wiper position is a number from 0 to 100.', field: 'pos' };
      next.pos = pos;
    }
    return { part: next };
  }

  // Hide the form.
  function closeForm() {
    if (form.hidden) return;
    form.hidden = true;
    paintSelection();
  }

  // ---------- pointer ----------

  // Pointer position relative to the drawing surface, in screen pixels and in drawing units.
  function locate(event) {
    const box = svg.getBoundingClientRect();
    const sx = event.clientX - box.left, sy = event.clientY - box.top;
    return { sx, sy, x: (sx - view.x) / view.s, y: (sy - view.y) / view.s };
  }

  // Distance from a point to a horizontal or vertical segment, and the nearest grid point on it.
  function nearSegment(p, a, b) {
    const clamp = (v, i) => Math.max(Math.min(a[i], b[i]) * G, Math.min(v, Math.max(a[i], b[i]) * G));
    const x = clamp(p.x, 0), y = clamp(p.y, 1);
    return { d: Math.hypot(p.x - x, p.y - y), grid: [Math.round(x / G), Math.round(y / G)] };
  }

  // What is under the pointer: a pin, then a part, then a wire. `grid` is the snapped grid point.
  function hit(p, coarse) {
    const grid = [Math.round(p.x / G), Math.round(p.y / G)];
    let best = null;
    let reach = Math.min((coarse ? 18 : 9) / view.s, G * 0.75);
    for (const part of drawing.parts) {
      for (const pin of pinsOf(part)) {
        const d = Math.hypot(p.x - pin.x * G, p.y - pin.y * G);
        if (d <= reach) { reach = d; best = { kind: 'pin', part, grid: [pin.x, pin.y] }; }
      }
    }
    if (best) return best;
    for (let i = drawing.parts.length - 1; i >= 0; i--) {
      const part = drawing.parts[i], b = symbolBox(part);
      if (p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 4 && p.y <= b.y + b.h + 4) return { kind: 'part', part, grid };
    }
    let near = (coarse ? 14 : 7) / view.s;
    for (const wire of drawing.wires) {
      for (let s = 1; s < wire.points.length; s++) {
        const result = nearSegment(p, wire.points[s - 1], wire.points[s]);
        if (result.d <= near) { near = result.d; best = { kind: 'wire', wire, grid: result.grid }; }
      }
    }
    return best || { kind: 'empty', grid };
  }

  // Start of a click, tap or drag.
  function onDown(event) {
    if (event.button > 0) return;
    event.preventDefault();
    svg.setPointerCapture(event.pointerId);
    const p = locate(event);
    pointers.set(event.pointerId, p);
    if (pointers.size === 2) {
      if (drag && drag.base) { drawing = drag.base; render(); }
      if (drag && drag.type === 'wire') { wiring = null; renderTool(); }   // the first finger was only panning
      drag = { type: 'pinch', moved: true };
      return;
    }
    if (pointers.size > 2) return;
    if (!form.hidden) closeForm();
    const coarse = event.pointerType !== 'mouse';
    const target = hit(p, coarse);
    drag = { type: 'tap', start: p, view: { ...view }, target, moved: false, coarse };

    if (tool === 'place') return;
    if (wiring) return;
    if (target.kind === 'pin') {
      startWire(target.grid);
      drag.type = 'wire';
      focusCanvas();
    } else if (tool === 'wire') {
      if (target.kind === 'wire') {
        startWire(target.grid);
        drag.type = 'wire';
      }
      focusCanvas();
    } else if (target.kind === 'part') {
      select('part', target.part.id);
      drag.type = 'part';
      drag.base = drawing;
    } else if (target.kind === 'wire') {
      select('wire', target.wire.k);
      drag.type = 'shift';
      drag.base = drawing;
    }
  }

  // Select a part or wire and give it the focus.
  function select(kind, id) {
    selection = { kind, key: id };
    const el = svg.querySelector(`[data-key="${kind}:${id}"]`);
    if (el) el.focus({ preventScroll: true });
    paintSelection();
    const notes = kind === 'part' ? messages.filter((m) => m.ids.includes(id)).map((m) => m.message) : [];
    say(notes.join(' '));
  }

  // Pointer motion: pinch, pan, drag a part or wire, or move the cursor.
  function onMove(event) {
    const p = locate(event);
    const before = pointers.get(event.pointerId);
    if (before) pointers.set(event.pointerId, p);
    if (pointers.size === 2 && before) {
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)[1];
      const was = Math.hypot(before.sx - other.sx, before.sy - other.sy);
      const now = Math.hypot(p.sx - other.sx, p.sy - other.sy);
      view.x += (p.sx - before.sx) / 2;
      view.y += (p.sy - before.sy) / 2;
      if (was > 10 && now > 10) zoomBy(now / was, (p.sx + other.sx) / 2, (p.sy + other.sy) / 2);
      else applyView();
      return;
    }
    if (!drag || !before) {
      if (tool !== 'select' || wiring) {
        cursor = hit(p, false).grid;
        renderTool();
      }
      return;
    }
    if (drag.type === 'pinch') return;
    if (!drag.moved && Math.hypot(p.sx - drag.start.sx, p.sy - drag.start.sy) < (drag.coarse ? 10 : 5)) return;
    drag.moved = true;
    const dx = Math.round((p.x - drag.start.x) / G), dy = Math.round((p.y - drag.start.y) / G);
    if (drag.type === 'wire') {
      cursor = hit(p, drag.coarse).grid;
      renderTool();
    } else if (drag.type === 'part') {
      const old = drag.target.part;
      const next = altered(drag.base, old.id, { x: old.x + dx, y: old.y + dy });
      drawing = { version: 1, parts: next.parts, wires: keyWires(next.wires) };
      render();
    } else if (drag.type === 'shift') {
      const index = drag.base.wires.indexOf(drag.target.wire);
      drawing = { version: 1, parts: drag.base.parts, wires: shiftWire(drag.base.parts, drag.base.wires, index, dx, dy) };
      render();
    } else {
      view.x = drag.view.x + p.sx - drag.start.sx;
      view.y = drag.view.y + p.sy - drag.start.sy;
      applyView();
    }
  }

  // End of a click, tap or drag.
  function onUp(event) {
    if (!pointers.delete(event.pointerId) || !drag) return;
    if (drag.type === 'pinch') {
      if (!pointers.size) drag = null;
      return;
    }
    const done = drag;
    drag = null;
    if (event.type === 'pointercancel') {
      if (done.base) { drawing = done.base; render(); }
      return;
    }
    const p = locate(event);
    const target = hit(p, done.coarse);

    if (done.type === 'wire') {
      if (done.moved && wiring && (target.kind === 'pin' || target.kind === 'wire')) addWirePoint(target.grid);
    } else if (done.moved) {
      if (done.base) {
        const result = drawing;
        const before = linkSignature(done.base);
        drawing = done.base;
        commit(result);
        checkLinks(before);
      }
    } else if (tool === 'place') {
      cursor = [Math.round(p.x / G), Math.round(p.y / G)];
      drop();
    } else if (wiring) {
      // a second tap on the same spot ends the wire in empty space
      const twice = lastTap && lastTap.key === 'point:' + target.grid && event.timeStamp - lastTap.time < 400;
      const last = wiring.points[wiring.points.length - 1];
      if (twice && target.grid[0] === last[0] && target.grid[1] === last[1]) endWire();
      else addWirePoint(target.grid);
      lastTap = { key: 'point:' + target.grid, time: event.timeStamp };
    } else if (done.type === 'part') {
      const id = done.target.part.id;
      const twice = lastTap && lastTap.key === 'part:' + id && event.timeStamp - lastTap.time < 400;
      lastTap = { key: 'part:' + id, time: event.timeStamp };
      if (twice) openForm();
      else paintSelection();
    } else if (done.type === 'tap' && tool === 'select') {
      selection = null;
      focusCanvas();
      paintSelection();
    }
  }

  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onUp);

  // Mouse wheel and trackpad pinch zoom; a two-finger trackpad scroll pans.
  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    const p = locate(event);
    const trackpad = event.deltaMode === 0 && (event.deltaX !== 0 || Math.abs(event.deltaY) < 40);
    if (!event.ctrlKey && trackpad) {
      view.x -= event.deltaX;
      view.y -= event.deltaY;
      applyView();
    } else {
      const delta = event.deltaY * (event.deltaMode === 1 ? 30 : 1);
      zoomBy(Math.exp(-Math.max(-60, Math.min(60, delta)) * (event.ctrlKey ? 0.01 : 0.003)), p.sx, p.sy);
    }
  }, { passive: false });

  // Tab to a part or wire selects it.
  svg.addEventListener('focusin', (event) => {
    const data = event.target.getAttribute('data-key');
    if (!data || tool !== 'select' || drag) return;
    const [kind, id] = data.split(':');
    const value = kind === 'wire' ? Number(id) : id;
    if (selection && selection.kind === kind && selection.key === value) return;
    selection = { kind, key: value };
    paintSelection();
    const item = selected();
    if (item && event.target.matches(':focus-visible')) {
      if (kind === 'part') reveal(item.x * G, item.y * G);
      else reveal(item.points[0][0] * G, item.points[0][1] * G);
    }
  });

  // ---------- keyboard ----------

  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  root.addEventListener('keydown', (event) => {
    const { key } = event;
    if (key === 'Escape') {
      event.preventDefault();
      if (!form.hidden) closeForm();
      else if (wiring || tool !== 'select') { cancel(); say('Cancelled.'); } else { selection = null; say(''); }
      focusCanvas();
      return paintSelection();
    }
    if (form.contains(event.target)) return;
    const command = event.ctrlKey || event.metaKey;
    const letter = key.toLowerCase();
    if (command && (letter === 'z' || letter === 'y')) {
      event.preventDefault();
      return letter === 'y' || event.shiftKey ? redo() : undo();
    }
    if (command || event.altKey || event.target === potRange) return;
    const onCanvas = svg.contains(event.target);
    const usingCursor = tool !== 'select' || wiring;

    if (letter === 'r') rotate();
    else if (letter === 'f') flip();
    else if (letter === 'w') { setTool('wire'); focusCanvas(); }
    else if (letter === 'v') setTool('select');
    else if (key === '+' || key === '=') zoomBy(1.25);
    else if (key === '-' || key === '_') zoomBy(0.8);
    else if (key === '0') fit();
    else if (key === 'Delete' || key === 'Backspace') {
      if (wiring && wiring.points.length > 1) { wiring.points = wiring.points.slice(0, -1); renderTool(); } else if (!wiring) remove();
    } else if (!onCanvas) return;
    else if (ARROWS[key]) {
      const size = event.shiftKey ? 5 : 1;
      const [dx, dy] = [ARROWS[key][0] * size, ARROWS[key][1] * size];
      if (usingCursor) moveCursor(cursor[0] + dx, cursor[1] + dy);
      else if (selected()) moveSelection(dx, dy);
      else { view.x -= dx * G; view.y -= dy * G; applyView(); }
    } else if (key === 'Enter' || key === ' ') {
      if (usingCursor) act();
      else openForm();
    } else if (usingCursor && (key === '.' || key === ',')) jumpPin(key === '.' ? 1 : -1);
    else return;
    event.preventDefault();
  });

  // ---------- potentiometer slider ----------

  potRange.addEventListener('input', () => {
    const part = selected();
    if (!part || part.type !== 'POT') return;
    const pos = Number(potRange.value);
    if (pos === part.pos) return;
    if (!potEditing) remember();                  // one undo step for a whole drag of the slider
    potEditing = true;
    drawing = { version: 1, parts: drawing.parts.map((p) => (p === part ? { ...p, pos } : p)), wires: drawing.wires };
    changed();
  });
  potRange.addEventListener('change', () => { potEditing = false; });

  // ---------- public ----------

  // The netlist of the drawing as it stands.
  function netlist() {
    return buildNetlist(drawing);
  }

  // The drawing as plain JSON.
  function save() {
    return clone(bare(drawing));
  }

  // Replace the drawing with saved JSON, if it is well formed.
  function load(json) {
    const result = parseDrawing(json);
    if (!result.ok) {
      say(result.error);
      return { ok: false, error: result.error };
    }
    cancel();
    selection = null;
    commit(result.drawing);
    say('Drawing loaded.');
    fit();
    return { ok: true };
  }

  // Show node voltages and part currents, or remove them with null.
  function setOverlay(values) {
    overlay = values || null;
    renderOverlay(connectivity(drawing));
  }

  new ResizeObserver(() => {
    if (!fitted) fit();
  }).observe(stage);
  render();
  fit();

  return { netlist, save, load, setOverlay, fit, clear };
}
