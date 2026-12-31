// B EE 200 design project pages: input reading and figure helpers shared by P1, P2 and P3.

import { $, parseEng, svgEl } from '../lib/ui.js';

// A whole entry: a number, an optional SI prefix and an optional unit. "4k7" or "5 meg" are rejected.
const ENTRY = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*[GMkKmuµnp]?\s*(Ω|ohms?|F|H|V|W|Hz|s|A)?$/;

// Value of the text field `id`, or NaN when the text is not a number or is below `min`
// (at or below zero unless `zero` or a negative `min` is given). Marks a bad field.
export function readField(id, { zero = false, min = zero ? 0 : 1e-15 } = {}) {
  const input = $(id);
  const text = input.value.trim().replace(/μ/g, 'µ');
  const value = ENTRY.test(text) ? parseEng(text) : NaN;
  const good = isFinite(value) && value >= min;
  input.classList.toggle('bad', !good && text !== '');
  return good ? value : NaN;
}

// Run `update` now and whenever one of the fields changes.
export function watchFields(ids, update) {
  for (const id of ids) {
    $(id).addEventListener('input', update);
    $(id).addEventListener('change', update);
  }
  update();
}

// A pure number (gain, Q, a ratio) to three significant digits, without SI prefix or exponent form.
export function plain(value) {
  return String(Number(value.toPrecision(3)));
}

// A box standing for an impedance, centred on (x, y), with its name inside.
export function zBox(svg, x, y, name) {
  svgEl('rect', { x: x - 32, y: y - 14, width: 64, height: 28, rx: 3, fill: '#fff', stroke: '#26252e', 'stroke-width': 2 }, svg);
  svgEl('text', { x, y: y + 5, 'text-anchor': 'middle' }, svg, name);
}
