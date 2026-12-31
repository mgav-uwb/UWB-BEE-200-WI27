// B EE 200: a small SVG line plot with linear or logarithmic axes.
//
//   plot(svg, {
//     x: { min, max, log, label, eng },  y: { min, max, log, label, eng },
//                                 eng: tick labels with SI prefixes (default on for x, off for y)
//     legend: 'tr' | 'tl' | 'br' | 'bl',         corner for the legend (default 'tr')
//     series: [{ points: [[x, y], ...], color, width, dash, label }],
//     marks:  [{ x, y, color, label }],          measured or highlighted points
//     vlines: [{ x, color, label }], hlines: [{ y, color, label }]
//   })
//
// The svg needs a viewBox; the plot fills it. Returns { toX, toY } for the caller to add its own marks.

import { svgEl } from './ui.js';

function niceTicks(min, max, count = 5) {
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count + 1);
  const ticks = [];
  for (let t = Math.ceil(min / step - 1e-9) * step; t <= max + step * 1e-9; t += step) ticks.push(Number(t.toPrecision(12)));
  return ticks;
}

function decadeTicks(min, max) {
  const ticks = [];
  for (let e = Math.ceil(Math.log10(min) - 1e-9); e <= Math.floor(Math.log10(max) + 1e-9); e++) ticks.push(Math.pow(10, e));
  return ticks;
}

// Tick label. With `eng`, SI prefixes (2k, 5m, 10µ); otherwise a plain number.
function tickText(v, eng) {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6) return Number((v / 1e6).toPrecision(3)) + 'M';
  if (a >= 1e4 || (eng && a >= 1e3)) return Number((v / 1e3).toPrecision(3)) + 'k';
  if (eng && a < 1e-3) return Number((v * 1e6).toPrecision(3)) + 'µ';
  if (eng && a < 1) return Number((v * 1e3).toPrecision(3)) + 'm';
  return String(Number(v.toPrecision(3)));
}

export function plot(svg, opts) {
  svg.textContent = '';
  const [, , W, H] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const m = { left: 58, right: 16, top: 12, bottom: 40 };
  const scale = (axis, a, b) => (v) => {
    const f = axis.log
      ? (Math.log10(v) - Math.log10(axis.min)) / (Math.log10(axis.max) - Math.log10(axis.min))
      : (v - axis.min) / (axis.max - axis.min);
    return a + f * (b - a);
  };
  const toX = scale(opts.x, m.left, W - m.right);
  const toY = scale(opts.y, H - m.bottom, m.top);
  const text = { 'font-size': 12, fill: '#6a6975', 'font-family': '"Source Sans 3", sans-serif' };

  svgEl('rect', { x: m.left, y: m.top, width: W - m.left - m.right, height: H - m.top - m.bottom, fill: '#fff', stroke: '#cfc9bc' }, svg);
  for (const t of (opts.x.log ? decadeTicks(opts.x.min, opts.x.max) : niceTicks(opts.x.min, opts.x.max, 6))) {
    svgEl('line', { x1: toX(t), y1: m.top, x2: toX(t), y2: H - m.bottom, stroke: '#ece7dc' }, svg);
    svgEl('text', { ...text, x: toX(t), y: H - m.bottom + 15, 'text-anchor': 'middle' }, svg, tickText(t, opts.x.eng !== false));
  }
  for (const t of (opts.y.log ? decadeTicks(opts.y.min, opts.y.max) : niceTicks(opts.y.min, opts.y.max, 5))) {
    svgEl('line', { x1: m.left, y1: toY(t), x2: W - m.right, y2: toY(t), stroke: '#ece7dc' }, svg);
    svgEl('text', { ...text, x: m.left - 6, y: toY(t) + 4, 'text-anchor': 'end' }, svg, tickText(t, opts.y.eng));
  }
  if (opts.x.label) svgEl('text', { ...text, fill: '#26252e', x: (m.left + W - m.right) / 2, y: H - 6, 'text-anchor': 'middle' }, svg, opts.x.label);
  if (opts.y.label) {
    svgEl('text', { ...text, fill: '#26252e', x: 14, y: (m.top + H - m.bottom) / 2, 'text-anchor': 'middle',
      transform: `rotate(-90 14 ${(m.top + H - m.bottom) / 2})` }, svg, opts.y.label);
  }

  const clipId = 'clip' + Math.random().toString(36).slice(2);
  const clip = svgEl('clipPath', { id: clipId }, svg);
  svgEl('rect', { x: m.left, y: m.top, width: W - m.left - m.right, height: H - m.top - m.bottom }, clip);
  const inside = svgEl('g', { 'clip-path': `url(#${clipId})` }, svg);

  for (const line of opts.vlines || []) {
    svgEl('line', { x1: toX(line.x), y1: m.top, x2: toX(line.x), y2: H - m.bottom, stroke: line.color || '#b8521c', 'stroke-dasharray': '5 4' }, inside);
    if (line.label) svgEl('text', { ...text, fill: line.color || '#b8521c', x: toX(line.x) + 4, y: m.top + 14 }, svg, line.label);
  }
  for (const line of opts.hlines || []) {
    svgEl('line', { x1: m.left, y1: toY(line.y), x2: W - m.right, y2: toY(line.y), stroke: line.color || '#b8521c', 'stroke-dasharray': '5 4' }, inside);
    if (line.label) svgEl('text', { ...text, fill: line.color || '#b8521c', x: W - m.right - 4, y: toY(line.y) - 4, 'text-anchor': 'end' }, svg, line.label);
  }
  for (const s of opts.series || []) {
    const pts = s.points.filter(([x, y]) => isFinite(x) && isFinite(y) && (!opts.x.log || x > 0) && (!opts.y.log || y > 0));
    svgEl('polyline', { points: pts.map(([x, y]) => toX(x).toFixed(1) + ',' + toY(y).toFixed(1)).join(' '), fill: 'none',
      stroke: s.color || '#2a62a8', 'stroke-width': s.width || 2.2, 'stroke-dasharray': s.dash || '', 'stroke-linejoin': 'round' }, inside);
  }
  const named = (opts.series || []).filter((s) => s.label);
  if (named.length) {
    const corner = opts.legend || 'tr';
    const boxW = 30 + 7 * Math.max(...named.map((s) => s.label.length)) + 10, boxH = 16 * named.length + 8;
    const lx = corner[1] === 'r' ? W - m.right - boxW - 6 : m.left + 6;
    const ly = corner[0] === 't' ? m.top + 6 : H - m.bottom - boxH - 6;
    svgEl('rect', { x: lx, y: ly, width: boxW, height: boxH, rx: 5, fill: '#ffffffd9', stroke: '#e3ded4' }, svg);
    named.forEach((s, i) => {
      svgEl('line', { x1: lx + 6, y1: ly + 12 + 16 * i, x2: lx + 26, y2: ly + 12 + 16 * i, stroke: s.color || '#2a62a8',
        'stroke-width': 2.5, 'stroke-dasharray': s.dash || '' }, svg);
      svgEl('text', { ...text, fill: '#26252e', x: lx + 32, y: ly + 16 + 16 * i }, svg, s.label);
    });
  }
  for (const p of opts.marks || []) {
    svgEl('circle', { cx: toX(p.x), cy: toY(p.y), r: 4.5, fill: p.color || '#b33366', stroke: '#fff', 'stroke-width': 1.5 }, inside);
    if (p.label) svgEl('text', { ...text, fill: p.color || '#b33366', x: toX(p.x) + 8, y: toY(p.y) - 6 }, svg, p.label);
  }
  return { toX, toY };
}

// n points of fn over [min, max], evenly spaced, or evenly spaced in log(x) with `log`.
export function sample(fn, min, max, n = 300, log = false) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = log ? min * Math.pow(max / min, i / n) : min + (max - min) * i / n;
    pts.push([x, fn(x)]);
  }
  return pts;
}
