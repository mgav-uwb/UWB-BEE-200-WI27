// B EE 200: an oscilloscope screen drawn in SVG.
//
//   drawScope(svg, {
//     tdiv,                       seconds per horizontal division (10 divisions across)
//     t0,                         time at the left edge of the screen
//     channels: [{ fn, vdiv, pos, color, label, coupling }],
//                                 fn(t) in volts; vdiv volts per division; pos in divisions above centre;
//                                 coupling 'DC' (default), 'AC' (mean removed) or 'GND'
//     cursorsT: [t1, t2], cursorsV: [v1, v2 on channel 0],   optional dashed cursors
//     trigger: { level, channel }                            optional level marker at the right edge
//   })
//
// triggerTime(fn, level, period, rising) gives the t0 that puts the trigger crossing at mid-screen
// when it is passed as t0 = crossing - 5 * tdiv.

import { svgEl, formatEng } from './ui.js';

export const SCOPE_COLORS = ['#f5d547', '#4fd1e8', '#f58bd0', '#7be07b'];
const DIVS_X = 10, DIVS_Y = 8;

// Mean of fn over a window, for AC coupling.
function meanOf(fn, t0, span) {
  let sum = 0;
  const n = 400;
  for (let i = 0; i < n; i++) sum += fn(t0 + span * i / n);
  return sum / n;
}

// First time in [0, period) at which fn crosses `level` in the given direction; 0 when it never does.
export function triggerTime(fn, level, period, rising = true) {
  const n = 2000;
  let prev = fn(0) - level;
  for (let i = 1; i <= n; i++) {
    const t = period * i / n;
    const cur = fn(t) - level;
    if (rising ? (prev <= 0 && cur > 0) : (prev >= 0 && cur < 0)) {
      return t - (period / n) * cur / (cur - prev);
    }
    prev = cur;
  }
  return 0;
}

export function drawScope(svg, opts) {
  svg.textContent = '';
  const [, , W, H] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const pad = 8, foot = 26;
  const sw = W - 2 * pad, sh = H - 2 * pad - foot;
  const dx = sw / DIVS_X, dy = sh / DIVS_Y;
  const span = opts.tdiv * DIVS_X;
  const xOf = (t) => pad + (t - opts.t0) / span * sw;
  const yOf = (v, ch) => pad + sh / 2 - (v / ch.vdiv + (ch.pos || 0)) * dy;

  svgEl('rect', { x: 0, y: 0, width: W, height: H, rx: 10, fill: '#22252b' }, svg);
  svgEl('rect', { x: pad, y: pad, width: sw, height: sh, fill: '#0c1014', stroke: '#565c66' }, svg);
  for (let i = 1; i < DIVS_X; i++) {
    svgEl('line', { x1: pad + i * dx, y1: pad, x2: pad + i * dx, y2: pad + sh, stroke: i === DIVS_X / 2 ? '#6b7280' : '#2c333c' }, svg);
  }
  for (let j = 1; j < DIVS_Y; j++) {
    svgEl('line', { x1: pad, y1: pad + j * dy, x2: pad + sw, y2: pad + j * dy, stroke: j === DIVS_Y / 2 ? '#6b7280' : '#2c333c' }, svg);
  }

  const clipId = 'scope' + Math.random().toString(36).slice(2);
  const clip = svgEl('clipPath', { id: clipId }, svg);
  svgEl('rect', { x: pad, y: pad, width: sw, height: sh }, clip);
  const screen = svgEl('g', { 'clip-path': `url(#${clipId})` }, svg);

  const footText = [];
  opts.channels.forEach((ch, k) => {
    const color = ch.color || SCOPE_COLORS[k];
    const coupling = ch.coupling || 'DC';
    const mean = coupling === 'AC' ? meanOf(ch.fn, opts.t0, span) : 0;
    const n = 800, pts = [];
    for (let i = 0; i <= n; i++) {
      const t = opts.t0 + span * i / n;
      const v = coupling === 'GND' ? 0 : ch.fn(t) - mean;
      pts.push(xOf(t).toFixed(1) + ',' + yOf(v, ch).toFixed(1));
    }
    svgEl('polyline', { points: pts.join(' '), fill: 'none', stroke: color, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }, screen);
    // ground marker at the left edge
    const gy = Math.min(pad + sh - 5, Math.max(pad + 5, yOf(0, ch)));
    svgEl('path', { d: `M${pad - 7},${gy - 5} L${pad},${gy} L${pad - 7},${gy + 5} Z`, fill: color }, svg);
    footText.push({ color, text: `${ch.label || 'CH' + (k + 1)} ${formatEng(ch.vdiv, 'V')}/div${coupling === 'DC' ? '' : ' ' + coupling}` });
  });

  const dash = { stroke: '#e8e8e8', 'stroke-dasharray': '6 4', 'stroke-width': 1 };
  for (const t of opts.cursorsT || []) svgEl('line', { ...dash, x1: xOf(t), y1: pad, x2: xOf(t), y2: pad + sh }, screen);
  for (const v of opts.cursorsV || []) {
    svgEl('line', { ...dash, x1: pad, y1: yOf(v, opts.channels[0]), x2: pad + sw, y2: yOf(v, opts.channels[0]) }, screen);
  }
  if (opts.trigger) {
    const ch = opts.channels[opts.trigger.channel || 0];
    const ty = Math.min(pad + sh - 5, Math.max(pad + 5, yOf(opts.trigger.level, ch)));
    svgEl('path', { d: `M${pad + sw + 7},${ty - 5} L${pad + sw},${ty} L${pad + sw + 7},${ty + 5} Z`, fill: '#f5a04a' }, svg);
  }

  let fx = pad + 4;
  const font = { 'font-size': 13, 'font-family': 'ui-monospace, Menlo, monospace' };
  for (const item of footText) {
    const node = svgEl('text', { ...font, x: fx, y: H - 12, fill: item.color }, svg, item.text);
    fx += item.text.length * 7.9 + 18;
    node.setAttribute('data-foot', '1');
  }
  svgEl('text', { ...font, x: W - pad - 4, y: H - 12, fill: '#e8e8e8', 'text-anchor': 'end' }, svg, `${formatEng(opts.tdiv, 's')}/div`);
  return { xOf, yOf };
}

// The 1-2-5 sequence of scope settings between min and max, e.g. volts per division.
export function steps125(min, max) {
  const out = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
    for (const m of [1, 2, 5]) {
      const v = Number((m * Math.pow(10, e)).toPrecision(1));
      if (v >= min * 0.999 && v <= max * 1.001) out.push(v);
    }
  }
  return out;
}
