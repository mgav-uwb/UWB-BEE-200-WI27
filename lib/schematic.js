// B EE 200: circuit symbols drawn in SVG. Every two-terminal part is drawn from (x1, y1) to (x2, y2);
// its body sits in the middle and plain leads fill the rest, so parts of any length line up on a grid.
//
//   const s = schematic(svg);
//   s.wire([[60, 40], [220, 40]]);
//   s.resistor(220, 40, 220, 140, { label: 'R1', value: '3.01 kΩ' });
//   s.vsource(60, 190, 60, 40, { label: 'V', value: '9 V' });     plus terminal at the second point
// Options of a part: label, value (a second line), side (1 or -1: which side the text goes).
//   s.ground(60, 190);  s.dot(220, 40);  s.text(100, 30, 'I →');
//
// Parts: resistor, pot (resistor with a wiper arrow), capacitor, inductor, vsource (DC),
// acsource (sine), squaresource, isource (arrow toward the second point), vdep and idep (dependent
// sources, diamonds), sw (switch, { closed }), meter (a circle with a letter: 'V', 'A', 'Ω'), opamp.
// Annotations: arrow(x1, y1, x2, y2, { label, color }) for a current or a pointer,
//   vlabel(x1, y1, x2, y2, 'v') for a voltage polarity: + at the first point, − at the second.

import { svgEl } from './ui.js';

const INK = '#26252e';

export function schematic(svg) {
  const line = { stroke: INK, 'stroke-width': 2, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  const font = { 'font-size': 13, 'font-family': '"Source Sans 3", sans-serif', fill: INK };

  // Draw a part of body length `body` between two points. `draw(g)` draws the body along the x axis
  // from 0 to `body`, centred on y = 0; the group is rotated and moved into place.
  function part(x1, y1, x2, y2, body, draw, opts = {}) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    const lead = (len - body) / 2;
    const g = svgEl('g', { transform: `translate(${x1},${y1}) rotate(${ang})` }, svg);
    svgEl('path', { ...line, d: `M0,0 L${lead},0 M${lead + body},0 L${len},0` }, g);
    const inner = svgEl('g', { transform: `translate(${lead},0)` }, g);
    draw(inner);
    // label beside the body: to the right of a vertical part, above a horizontal one
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const vertical = Math.abs(x2 - x1) < Math.abs(y2 - y1);
    const side = opts.side || 1;
    const clear = opts.clear || 12;
    const lines = [opts.label, opts.value].filter(Boolean);
    lines.forEach((t, i) => {
      if (vertical) {
        svgEl('text', { ...font, x: mx + side * (clear + 6), y: my + 4 + (i - (lines.length - 1) / 2) * 16, 'text-anchor': side > 0 ? 'start' : 'end' }, svg, t);
      } else {
        svgEl('text', { ...font, x: mx, y: side > 0 ? my - clear - 5 - (lines.length - 1 - i) * 16 : my + clear + 16 + i * 16, 'text-anchor': 'middle' }, svg, t);
      }
    });
    return g;
  }

  const api = {
    wire(points) {
      return svgEl('path', { ...line, d: 'M' + points.map((p) => p.join(',')).join(' L') }, svg);
    },
    dot(x, y) {
      return svgEl('circle', { cx: x, cy: y, r: 3.5, fill: INK }, svg);
    },
    // An open terminal: a small hollow circle, for nodes such as Vout.
    terminal(x, y) {
      return svgEl('circle', { cx: x, cy: y, r: 4, fill: '#fff', stroke: INK, 'stroke-width': 2 }, svg);
    },
    text(x, y, str, anchor = 'start', color = INK) {
      return svgEl('text', { ...font, fill: color, x, y, 'text-anchor': anchor }, svg, str);
    },
    ground(x, y) {
      return svgEl('path', { ...line, d: `M${x},${y} L${x},${y + 8} M${x - 12},${y + 8} L${x + 12},${y + 8} M${x - 7},${y + 13} L${x + 7},${y + 13} M${x - 3},${y + 18} L${x + 3},${y + 18}` }, svg);
    },
    resistor(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 48, (g) => {
        svgEl('path', { ...line, d: 'M0,0 L4,-7 L12,7 L20,-7 L28,7 L36,-7 L44,7 L48,0' }, g);
      }, { clear: 10, ...opts });
    },
    pot(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 48, (g) => {
        svgEl('path', { ...line, d: 'M0,0 L4,-7 L12,7 L20,-7 L28,7 L36,-7 L44,7 L48,0' }, g);
        svgEl('path', { ...line, d: 'M8,16 L40,-16 M40,-16 L32,-14 M40,-16 L38,-8' }, g);
      }, { clear: 18, ...opts });
    },
    capacitor(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 10, (g) => {
        svgEl('path', { ...line, 'stroke-width': 2.5, d: 'M0,-13 L0,13 M10,-13 L10,13' }, g);
      }, { clear: 15, ...opts });
    },
    inductor(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 48, (g) => {
        svgEl('path', { ...line, d: 'M0,0 A6,6 0 0 1 12,0 A6,6 0 0 1 24,0 A6,6 0 0 1 36,0 A6,6 0 0 1 48,0' }, g);
      }, { clear: 10, ...opts });
    },
    // DC source: a circle with + at the (x2, y2) end.
    vsource(x1, y1, x2, y2, opts) {
      // the minus sign is turned back by the part's angle so it stays horizontal on the page
      const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
      return part(x1, y1, x2, y2, 36, (g) => {
        svgEl('circle', { ...line, cx: 18, cy: 0, r: 18, fill: '#fff' }, g);
        svgEl('path', { ...line, 'stroke-width': 1.8, d: 'M24,0 L32,0 M28,-4 L28,4' }, g);
        svgEl('path', { ...line, 'stroke-width': 1.8, d: 'M3,0 L11,0', transform: `rotate(${-ang} 7 0)` }, g);
      }, { clear: 20, ...opts });
    },
    // Sinusoidal source (the function generator).
    acsource(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 36, (g) => {
        svgEl('circle', { ...line, cx: 18, cy: 0, r: 18, fill: '#fff' }, g);
        svgEl('path', { ...line, 'stroke-width': 1.8, d: 'M18,-10 C12,-10 12,0 18,0 C24,0 24,10 18,10', transform: '' }, g);
      }, { clear: 20, ...opts });
    },
    // Square-wave source (the function generator set to a square wave).
    squaresource(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 36, (g) => {
        svgEl('circle', { ...line, cx: 18, cy: 0, r: 18, fill: '#fff' }, g);
        svgEl('path', { ...line, 'stroke-width': 1.8, d: 'M18,-11 L18,-6 L12,-6 L12,0 L24,0 L24,6 L18,6 L18,11' }, g);
      }, { clear: 20, ...opts });
    },
    // Independent current source: the arrow points toward (x2, y2).
    isource(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 36, (g) => {
        svgEl('circle', { ...line, cx: 18, cy: 0, r: 18, fill: '#fff' }, g);
        svgEl('path', { ...line, 'stroke-width': 1.8, d: 'M7,0 L29,0 M29,0 L23,-5 M29,0 L23,5' }, g);
      }, { clear: 20, ...opts });
    },
    // Dependent voltage source: a diamond with + at the (x2, y2) end.
    vdep(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 40, (g) => {
        svgEl('path', { ...line, fill: '#fff', d: 'M0,0 L20,-18 L40,0 L20,18 Z' }, g);
        svgEl('path', { ...line, 'stroke-width': 1.8, d: 'M25,0 L33,0 M29,-4 L29,4' }, g);
        svgEl('path', { ...line, 'stroke-width': 1.8, d: 'M6,0 L13,0', transform: `rotate(${-Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI} 9.5 0)` }, g);
      }, { clear: 20, ...opts });
    },
    // Dependent current source: a diamond with an arrow toward (x2, y2).
    idep(x1, y1, x2, y2, opts) {
      return part(x1, y1, x2, y2, 40, (g) => {
        svgEl('path', { ...line, fill: '#fff', d: 'M0,0 L20,-18 L40,0 L20,18 Z' }, g);
        svgEl('path', { ...line, 'stroke-width': 1.8, d: 'M9,0 L31,0 M31,0 L25,-5 M31,0 L25,5' }, g);
      }, { clear: 20, ...opts });
    },
    // Switch between two points. opts.closed draws the blade down on its contact.
    sw(x1, y1, x2, y2, opts = {}) {
      return part(x1, y1, x2, y2, 32, (g) => {
        svgEl('path', { ...line, d: opts.closed ? 'M0,0 L32,0' : 'M0,0 L29,-14' }, g);
        svgEl('circle', { cx: 0, cy: 0, r: 3, fill: '#fff', stroke: INK, 'stroke-width': 2 }, g);
        svgEl('circle', { cx: 32, cy: 0, r: 3, fill: '#fff', stroke: INK, 'stroke-width': 2 }, g);
      }, { clear: 18, ...opts });
    },
    // An arrow from (x1, y1) to (x2, y2) with an optional label at its middle, for a current or a pointer.
    arrow(x1, y1, x2, y2, opts = {}) {
      const color = opts.color || '#b8521c';
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const hx = (a) => x2 - 8 * Math.cos(ang + a), hy = (a) => y2 - 8 * Math.sin(ang + a);
      const g = svgEl('g', {}, svg);
      svgEl('path', { stroke: color, 'stroke-width': 1.8, fill: 'none', 'stroke-linecap': 'round',
        d: `M${x1},${y1} L${x2},${y2} M${x2},${y2} L${hx(0.45)},${hy(0.45)} M${x2},${y2} L${hx(-0.45)},${hy(-0.45)}` }, g);
      if (opts.label) {
        const side = opts.side || 1;
        svgEl('text', { ...font, fill: color, x: (x1 + x2) / 2 + side * 10 * Math.sin(ang), y: (y1 + y2) / 2 - side * 10 * Math.cos(ang) + 4, 'text-anchor': 'middle' }, g, opts.label);
      }
      return g;
    },
    // Voltage polarity marks: + at (x1, y1), − at (x2, y2), the name between them.
    vlabel(x1, y1, x2, y2, name, color = '#2a62a8') {
      const g = svgEl('g', {}, svg);
      svgEl('text', { ...font, fill: color, 'font-size': 15, x: x1, y: y1 + 5, 'text-anchor': 'middle' }, g, '+');
      svgEl('text', { ...font, fill: color, 'font-size': 15, x: x2, y: y2 + 5, 'text-anchor': 'middle' }, g, '−');
      if (name) svgEl('text', { ...font, fill: color, x: (x1 + x2) / 2, y: (y1 + y2) / 2 + 5, 'text-anchor': 'middle' }, g, name);
      return g;
    },
    // A meter: 'V', 'A' or 'Ω' in a circle.
    meter(x1, y1, x2, y2, letter, opts = {}) {
      const g = part(x1, y1, x2, y2, 32, (inner) => {
        svgEl('circle', { ...line, cx: 16, cy: 0, r: 16, fill: opts.fill || '#cfe2f8' }, inner);
      }, { clear: 18, ...opts });
      svgEl('text', { ...font, 'font-weight': 700, 'font-size': 15, x: (x1 + x2) / 2, y: (y1 + y2) / 2 + 5, 'text-anchor': 'middle' }, svg, letter);
      return g;
    },
    // Op-amp triangle with its output at (x, y). Returns the pin positions.
    opamp(x, y, opts = {}) {
      const w = 64, h = 60;
      svgEl('path', { ...line, fill: '#fff', d: `M${x - w},${y - h / 2} L${x},${y} L${x - w},${y + h / 2} Z` }, svg);
      const minusTop = opts.minusTop !== false;
      const yTop = y - 15, yBot = y + 15;
      svgEl('text', { ...font, 'font-size': 16, x: x - w + 6, y: yTop + 5 }, svg, minusTop ? '−' : '+');
      svgEl('text', { ...font, 'font-size': 16, x: x - w + 6, y: yBot + 5 }, svg, minusTop ? '+' : '−');
      return {
        out: [x, y],
        minus: [x - w, minusTop ? yTop : yBot],
        plus: [x - w, minusTop ? yBot : yTop],
      };
    },
  };
  return api;
}
