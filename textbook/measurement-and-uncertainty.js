// B EE 200 course text, chapter "Measurement and Uncertainty": figures and interactives.

import { $, svgEl, slider, formatEng } from '../lib/ui.js';
import { schematic } from '../lib/schematic.js';
import { plot, sample } from '../lib/plot.js';
import { formatOhms } from '../lib/eseries.js';
import { initChapter } from '../lib/book.js';

const TEXT = { 'font-size': 13, fill: '#26252e', 'font-family': '"Source Sans 3", sans-serif' };
const BLUE = '#2a62a8', RED = '#b33366', GREEN = '#217a4e';

/* ───────── shared helpers ───────── */

// A seeded pseudo-random generator (mulberry32): the same seed gives the same numbers in [0, 1).
function seeded(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A normally distributed number with mean 0 and standard deviation 1 (Box-Muller method).
function normal(random) {
  const u = 1 - random();
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// The HTML of a definition list from [term, value] pairs.
function rows(pairs) {
  return pairs.map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join('');
}

// Count how many values fall in each of `bins` equal bins over [min, max].
function histogram(values, min, max, bins) {
  const counts = new Array(bins).fill(0);
  for (const v of values) {
    const i = Math.floor((v - min) / (max - min) * bins);
    if (i >= 0 && i < bins) counts[i] += 1;
  }
  return counts;
}

// Draw histogram bars over axes made by plot(), with toX and toY returned by it.
function drawBars(svg, axes, counts, min, max) {
  const width = (max - min) / counts.length;
  counts.forEach((count, i) => {
    if (count === 0) return;
    const x1 = axes.toX(min + i * width), x2 = axes.toX(min + (i + 1) * width);
    svgEl('rect', { x: x1, y: axes.toY(count), width: Math.max(1, x2 - x1 - 0.5), height: axes.toY(0) - axes.toY(count), fill: '#8fb3e0' }, svg);
  });
}

// A dashed vertical line on a plot, with a label at height `y` in svg units.
function markLine(svg, x, color, label, y, bottom, anchor = 'middle') {
  svgEl('line', { x1: x, y1: y + 4, x2: x, y2: bottom, stroke: color, 'stroke-width': 1.8, 'stroke-dasharray': '5 4' }, svg);
  svgEl('text', { ...TEXT, fill: color, 'font-size': 12, x, y, 'text-anchor': anchor }, svg, label);
}

/* ───────── static figures ───────── */

// Four rows of readings: tight or scattered, centered or offset.
function drawTargets() {
  const svg = $('figTargets');
  const random = seeded(7);
  const center = 300, cases = [
    ['accurate and precise', 0, 5],
    ['precise, not accurate', 70, 5],
    ['accurate on average, not precise', 0, 28],
    ['neither', 70, 28],
  ];
  svgEl('line', { x1: center, y1: 22, x2: center, y2: 206, stroke: '#26252e', 'stroke-dasharray': '4 4' }, svg);
  svgEl('text', { ...TEXT, x: center, y: 16, 'text-anchor': 'middle' }, svg, 'true value');
  cases.forEach(([name, offset, spread], row) => {
    const y = 48 + row * 46;
    svgEl('line', { x1: 180, y1: y + 10, x2: 452, y2: y + 10, stroke: '#cfc9bc' }, svg);
    svgEl('text', { ...TEXT, x: 4, y: y - 8 }, svg, name);
    for (let i = 0; i < 20; i++) {
      svgEl('circle', { cx: center + offset + spread * normal(random), cy: y + 7 * (random() - 0.5), r: 3.2, fill: BLUE, opacity: 0.75 }, svg);
    }
  });
}

// A source, a resistor, and a voltmeter across the resistor.
function drawSourceMeter(id, source, resistor, reading) {
  const s = schematic($(id));
  s.vsource(50, 160, 50, 50, { label: source, side: -1 });
  s.wire([[50, 50], [250, 50]]);
  s.resistor(160, 50, 160, 160, { label: resistor, side: -1 });
  s.meter(250, 50, 250, 160, 'V', { value: reading });
  s.wire([[50, 160], [250, 160]]);
  s.dot(160, 50);
  s.dot(160, 160);
  s.ground(105, 160);
}

// A divider on a DC source; with `meter`, a voltmeter across the lower resistor.
function drawDivider(svg, source, r1, r2, meter) {
  svg.textContent = '';
  const s = schematic(svg);
  s.vsource(55, 180, 55, 40, { label: source, side: -1 });
  s.wire([[55, 40], [180, 40]]);
  s.resistor(180, 40, 180, 110, { label: 'R1', value: r1, side: -1 });
  s.resistor(180, 110, 180, 180, { label: 'R2', value: r2, side: -1 });
  s.wire([[55, 180], [180, 180]]);
  s.ground(115, 180);
  s.dot(180, 110);
  s.wire([[180, 110], [255, 110]]);
  s.wire([[180, 180], [255, 180]]);
  s.dot(180, 180);
  if (meter) {
    s.meter(255, 110, 255, 180, 'V', meter);
  } else {
    s.terminal(259, 110);
    s.terminal(259, 180);
    s.vlabel(280, 122, 280, 168, 'Vo');
  }
}

// The sensor of the averaging example: a source behind a resistance, read at its output.
function drawSensor() {
  const s = schematic($('schEx3'));
  s.vsource(55, 160, 55, 50, { label: 'vS', side: -1 });
  s.resistor(55, 50, 180, 50, { label: 'RS' });
  s.wire([[180, 50], [250, 50]]);
  s.meter(250, 50, 250, 160, 'V', { value: 'Vo' });
  s.wire([[55, 160], [250, 160]]);
  s.ground(150, 160);
}

/* ───────── the generic 4.5-digit meter ───────── */

const COUNTS = 20000; // display steps per range: readings run to 19999

// Typical figures for a generic meter: [full scale, percent of reading, counts].
const METER = {
  V: { unit: 'V', ranges: [[0.2, 0.05, 3], [2, 0.05, 3], [20, 0.05, 3], [200, 0.05, 3]], min: 0.001, max: 190, start: 6.125 },
  R: { unit: 'Ω', ranges: [[200, 0.1, 5], [2e3, 0.1, 3], [2e4, 0.1, 3], [2e5, 0.1, 3], [2e6, 0.15, 3]], min: 1, max: 1.9e6, start: 6810 },
};
const RANGE_COLORS = ['#b33366', '#b8521c', '#217a4e', '#2a62a8', '#6446b9'];

// "200 mV", "2 kΩ": the name of a range.
function rangeName(full, unit) {
  return formatEng(full, unit, 3).replace('.00 ', ' ').replace('.0 ', ' ');
}

// What the meter shows and claims for an input `value` on one range.
function meterReading(value, [full, percent, counts]) {
  const step = full / COUNTS;
  const n = Math.round(value / step);
  const reading = n * step;
  const u = percent / 100 * Math.abs(reading) + counts * step;
  return { over: n >= COUNTS, reading, step, u, percentPart: percent / 100 * Math.abs(reading), countPart: counts * step };
}

// The lowest range on which the input does not overload.
function autoRange(value, ranges) {
  const i = ranges.findIndex((r) => !meterReading(value, r).over);
  return i < 0 ? ranges.length - 1 : i;
}

// The display text: the range's prefix and a fixed number of decimals.
function displayText(reading, full, unit) {
  const [scale, prefix] = full >= 1e6 ? [1e6, 'M'] : full >= 1e3 ? [1e3, 'k'] : full < 1 ? [1e-3, 'm'] : [1, ''];
  const decimals = Math.round(Math.log10(scale * COUNTS / full));
  return `${(reading / scale).toFixed(Math.max(0, decimals))} ${prefix}${unit}`;
}

// The specification table of the chapter, built from METER so the two cannot differ.
function fillSpecTable() {
  const head = '<tr><th>Function</th><th>Range</th><th>Resolution (1 count)</th><th>Accuracy</th></tr>';
  const body = [['V', 'DC voltage'], ['R', 'Resistance']].map(([key, name]) => METER[key].ranges.map(([full, percent, counts]) =>
    `<tr><td>${name}</td><td>${rangeName(full, METER[key].unit)}</td><td>${formatEng(full / COUNTS, METER[key].unit, 2).replace('.0 ', ' ')}</td>` +
    `<td>±(${percent}% + ${counts} counts)</td></tr>`).join('')).join('');
  $('specTable').innerHTML = head + body;
}

const spec = { func: 'V', value: METER.V.start, range: 'auto' };

// The reading with its band, on an axis scaled to the band.
function drawBand(svg, m, full, unit) {
  svg.textContent = '';
  svgEl('line', { x1: 10, y1: 45, x2: 450, y2: 45, stroke: '#26252e' }, svg);
  if (m.over) {
    svgEl('text', { ...TEXT, x: 230, y: 30, 'text-anchor': 'middle', fill: RED }, svg, 'overload: no reading');
    return;
  }
  svgEl('rect', { x: 110, y: 32, width: 240, height: 26, fill: '#cbebd9' }, svg);
  svgEl('line', { x1: 230, y1: 26, x2: 230, y2: 64, stroke: GREEN, 'stroke-width': 3 }, svg);
  svgEl('text', { ...TEXT, x: 230, y: 18, 'text-anchor': 'middle' }, svg, 'reading ' + displayText(m.reading, full, unit));
  svgEl('text', { ...TEXT, x: 110, y: 80, 'text-anchor': 'middle' }, svg, formatEng(m.reading - m.u, unit, 5));
  svgEl('text', { ...TEXT, x: 350, y: 80, 'text-anchor': 'middle' }, svg, formatEng(m.reading + m.u, unit, 5));
}

// Relative uncertainty of every range against the value, with the present setting marked.
function drawSpecPlot(m) {
  const meter = METER[spec.func];
  const series = meter.ranges.map((range, i) => {
    const [full] = range;
    const low = Math.max(meter.min, full / 100);
    const high = full * (COUNTS - 1) / COUNTS;
    const relative = (x) => (range[1] / 100 * x + range[2] * full / COUNTS) / x * 100;
    return { points: sample(relative, low, high, 120, true), color: RANGE_COLORS[i], label: rangeName(full, meter.unit) };
  });
  const marks = !m.over && m.reading > 0 ? [{ x: m.reading, y: m.u / m.reading * 100, color: '#26252e' }] : [];
  plot($('spPlot'), {
    x: { min: meter.min, max: spec.func === 'V' ? 200 : 2e6, log: true, label: spec.func === 'V' ? 'voltage (V)' : 'resistance (Ω)' },
    y: { min: 0.01, max: 100, log: true, label: 'relative uncertainty (%)' },
    series, marks,
  });
}

// Recompute the accuracy calculator from its three settings.
function updateSpec() {
  const meter = METER[spec.func];
  const index = spec.range === 'auto' ? autoRange(spec.value, meter.ranges) : Number(spec.range);
  const range = meter.ranges[index];
  const m = meterReading(spec.value, range);
  const [full, percent, counts] = range;
  $('spDisplay').textContent = m.over ? 'OL' : displayText(m.reading, full, meter.unit);
  const amount = (x) => formatEng(x, meter.unit, 3);
  $('spOut').innerHTML = m.over
    ? rows([['Range', rangeName(full, meter.unit)], ['Result', 'overload: choose a higher range']])
    : rows([
      ['Range', `${rangeName(full, meter.unit)}${spec.range === 'auto' ? ' (automatic)' : ''}, 1 count = ${formatEng(m.step, meter.unit, 2)}`],
      [`${percent}% of reading`, amount(m.percentPart)],
      [`${counts} counts`, amount(m.countPart)],
      ['Uncertainty', '±' + amount(m.u)],
      ['Relative', m.reading === 0 ? 'undefined at zero' : (m.u / Math.abs(m.reading) * 100).toPrecision(3) + ' %'],
    ]);
  drawBand($('spBand'), m, full, meter.unit);
  drawSpecPlot(m);
}

// Build the range menu and the value slider for the chosen function.
function buildSpec() {
  const meter = METER[spec.func];
  spec.range = 'auto';
  spec.value = meter.start;
  $('spRange').innerHTML = '<option value="auto">automatic</option>' +
    meter.ranges.map((r, i) => `<option value="${i}">${rangeName(r[0], meter.unit)}</option>`).join('');
  $('spSlider').textContent = '';
  slider($('spSlider'), {
    label: 'Input', min: meter.min, max: meter.max, value: meter.start, log: true, step: 0.0001,
    format: (v) => formatEng(v, meter.unit, 4),
  }, (v) => { spec.value = v; updateSpec(); });
}

// Wire up the accuracy calculator.
function initSpec() {
  fillSpecTable();
  $('spFunc').addEventListener('change', () => { spec.func = $('spFunc').value; buildSpec(); });
  $('spRange').addEventListener('change', () => { spec.range = $('spRange').value; updateSpec(); });
  buildSpec();
}

/* ───────── significant-digits drill ───────── */

// Round a value and its uncertainty by the chapter's rule: one digit, two when the first is 1.
function reportForm(value, u) {
  const leading = Number(u.toExponential(10)[0]);
  const digits = leading === 1 ? 2 : 1;
  const uRounded = Number(u.toPrecision(digits));
  const place = Math.floor(Math.log10(uRounded)) - (digits - 1); // power of ten of the last digit kept
  const step = Math.pow(10, place);
  const decimals = Math.max(0, -place);
  return { value: (Math.round(value / step) * step).toFixed(decimals), u: uRounded.toFixed(decimals), decimals };
}

// One problem from a seed: a value, an uncertainty about 0.05% to 5% of it, and a unit.
function drillProblem(seed) {
  const random = seeded(seed * 2654435761);
  const units = ['V', 'mA', 'kΩ', 'mW', 'Ω'];
  const unit = units[Math.floor(random() * units.length)];
  const value = Number(((1 + 8.9 * random()) * Math.pow(10, Math.floor(random() * 3))).toPrecision(6));
  let u = value * Math.pow(10, -3.3 + 2 * random());
  // a leading 9.5 or more would round up into the next decade, so pull it down
  if (Number(u.toExponential(10).split('e')[0]) >= 9.4) u *= 0.8;
  return { value, u: Number(u.toPrecision(4)), unit };
}

const drill = { seed: 1, right: 0, tried: 0, counted: false };

// Show the current drill problem and clear the answer boxes.
function showDrill() {
  const p = drillProblem(drill.seed);
  $('sgProblem').textContent = `${p.value} ± ${p.u} ${p.unit}`;
  $('sgValue').value = '';
  $('sgUnc').value = '';
  $('sgResult').textContent = '';
  drill.counted = false;
}

// Is the typed text the expected number, written to the expected decimal place?
function matches(text, expected, decimals) {
  const t = text.trim();
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return false;
  const shown = t.includes('.') ? t.split('.')[1].length : 0;
  return shown === decimals && Math.abs(Number(t) - Number(expected)) < Math.pow(10, -decimals) / 4;
}

// Mark the typed answer; only the first check of a problem counts toward the score.
function checkDrill() {
  const p = drillProblem(drill.seed);
  const answer = reportForm(p.value, p.u);
  const valueOk = matches($('sgValue').value, answer.value, answer.decimals);
  const uOk = matches($('sgUnc').value, answer.u, answer.decimals);
  if (!drill.counted) {
    drill.tried += 1;
    if (valueOk && uOk) drill.right += 1;
    drill.counted = true;
  }
  let message = '<span class="ok">Correct.</span>';
  if (!uOk) message = '<span class="no">Check the uncertainty:</span> how many digits does it keep?';
  else if (!valueOk) message = '<span class="no">Check the value:</span> it ends in the same decimal place as the uncertainty.';
  $('sgResult').innerHTML = `${message} Score ${drill.right} of ${drill.tried}.`;
}

// Wire up the drill.
function initDrill() {
  $('sgCheck').addEventListener('click', checkDrill);
  $('sgNext').addEventListener('click', () => { drill.seed += 1; showDrill(); });
  $('sgShow').addEventListener('click', () => {
    const p = drillProblem(drill.seed);
    const a = reportForm(p.value, p.u);
    drill.counted = true;
    $('sgResult').textContent = `${a.value} ± ${a.u} ${p.unit}`;
  });
  for (const id of ['sgValue', 'sgUnc']) $(id).addEventListener('keydown', (ev) => { if (ev.key === 'Enter') checkDrill(); });
  showDrill();
}

/* ───────── noisy readings ───────── */

const TRUE_V = 1.234567; // volts
const COUNT_V = 2 / COUNTS; // one count on the 2 V range
const noise = { sigma: 0.5e-3, offset: 0, n: 50, seed: 11 };

// n simulated readings: true value plus offset plus noise, rounded to one count.
function readings(n) {
  const random = seeded(noise.seed);
  const list = [];
  for (let i = 0; i < n; i++) {
    const raw = TRUE_V + noise.offset + noise.sigma * normal(random);
    list.push(Math.round(raw / COUNT_V) * COUNT_V);
  }
  return list;
}

// Mean, sample standard deviation and standard error of a list.
function statistics(list) {
  const n = list.length;
  const mean = list.reduce((a, b) => a + b, 0) / n;
  const s = n > 1 ? Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : NaN;
  return { mean, s, error: s / Math.sqrt(n) };
}

// Redraw the histogram, the running mean and the readouts.
function updateNoise() {
  const list = readings(noise.n);
  const stats = statistics(list);
  const deviations = list.map((x) => (x - TRUE_V) * 1e3); // mV from the true value
  const offsetMv = noise.offset * 1e3;
  const half = Math.max(0.3, Math.abs(offsetMv) + 3.5 * noise.sigma * 1e3);

  // bins are a whole number of counts wide, so that no bin is favored by the rounding
  const countMv = COUNT_V * 1e3;
  const perBin = Math.max(1, Math.ceil(2 * half / countMv / 41));
  const width = perBin * countMv;
  const min = Math.floor((-half + TRUE_V * 1e3) / countMv) * countMv - TRUE_V * 1e3 - countMv / 2;
  const bins = Math.ceil((half - min) / width) + 1;
  const max = min + bins * width;
  const counts = histogram(deviations, min, max, bins);
  const histAxes = plot($('nsHist'), {
    x: { min: -half, max: half, label: 'reading minus true value (mV)', eng: false },
    y: { min: 0, max: Math.max(4, Math.ceil(1.25 * Math.max(...counts))), label: 'readings' },
  });
  const inside = counts.map((c, i) => (min + i * width >= -half && min + (i + 1) * width <= half ? c : 0));
  drawBars($('nsHist'), histAxes, inside, min, max);
  // each label goes on the side of its line that faces away from the other line
  const meanMv = (stats.mean - TRUE_V) * 1e3;
  markLine($('nsHist'), histAxes.toX(0), '#26252e', 'true', 24, 210, meanMv < 0 ? 'start' : 'end');
  markLine($('nsHist'), histAxes.toX(meanMv), RED, 'mean', 40, 210, meanMv < 0 ? 'end' : 'start');

  let sum = 0;
  const running = deviations.map((d, i) => { sum += d; return [i + 1, sum / (i + 1)]; });
  plot($('nsMean'), {
    x: { min: 1, max: 2000, log: true, label: 'number of readings averaged' },
    y: { min: -half, max: half, label: 'running mean minus true (mV)', eng: false },
    series: [{ points: running, color: BLUE }],
    hlines: [{ y: offsetMv, color: RED, label: 'true + offset' }],
  });

  const mv = (x) => (isFinite(x) ? (x * 1e3).toFixed(3) + ' mV' : 'needs 2 readings');
  $('nsOut').innerHTML = rows([
    ['Mean', stats.mean.toFixed(5) + ' V'],
    ['Standard deviation s', mv(stats.s)],
    ['Standard error s/√N', mv(stats.error)],
    ['Mean minus true value', mv(stats.mean - TRUE_V)],
  ]);
}

// Wire up the noise simulator.
function initNoise() {
  const box = $('nsSliders');
  slider(box, { label: 'Noise σ (sigma)', min: 0, max: 5, value: 0.5, step: 0.05, format: (v) => v.toFixed(2) + ' mV' },
    (v) => { noise.sigma = v * 1e-3; updateNoise(); });
  slider(box, { label: 'Fixed offset', min: -3, max: 3, value: 0, step: 0.1, format: (v) => v.toFixed(1) + ' mV' },
    (v) => { noise.offset = v * 1e-3; updateNoise(); });
  slider(box, { label: 'Readings N', min: 1, max: 2000, value: 50, log: true, step: 0.001, format: (v) => String(Math.round(v)) },
    (v) => { noise.n = Math.round(v); updateNoise(); });
  $('nsNew').addEventListener('click', () => { noise.seed += 1; updateNoise(); });
}

/* ───────── divider uncertainty ───────── */

const VS = 10; // volts
const TRIALS = 5000;
const DIVIDER_VALUES = [1000, 2210, 4750, 12100, 22100, 47500, 100000];
const divider = { r1: 22100, r2: 12100, t1: 1, t2: 1, ts: 0.1, seed: 3 };
let dividerReady = false;

// Worst-case and root-sum-square relative uncertainty of the output, in percent.
function dividerLimits() {
  const k = divider.r2 / (divider.r1 + divider.r2);
  const f = 1 - k;
  const worst = divider.ts + f * (divider.t1 + divider.t2);
  const rss = Math.sqrt(divider.ts ** 2 + f ** 2 * (divider.t1 ** 2 + divider.t2 ** 2));
  return { k, worst, rss };
}

// Outputs of TRIALS random dividers, as percent difference from the nominal output.
function dividerTrials(k) {
  const random = seeded(divider.seed);
  const spread = (percent) => 1 + percent / 100 * (2 * random() - 1);
  const list = [];
  for (let i = 0; i < TRIALS; i++) {
    const vs = VS * spread(divider.ts);
    const r1 = divider.r1 * spread(divider.t1);
    const r2 = divider.r2 * spread(divider.t2);
    list.push((vs * r2 / (r1 + r2) / (VS * k) - 1) * 100);
  }
  return list;
}

// Redraw the divider schematic, histogram and readouts.
function updateDivider() {
  if (!dividerReady) return;
  const { k, worst, rss } = dividerLimits();
  const list = dividerTrials(k);
  const half = Math.max(0.2, 1.15 * worst);
  const counts = histogram(list, -half, half, 45);
  drawDivider($('dvSch'), '10 V', formatOhms(divider.r1), formatOhms(divider.r2));
  const axes = plot($('dvHist'), {
    x: { min: -half, max: half, label: 'output minus nominal (%)', eng: false },
    y: { min: 0, max: Math.max(4, Math.ceil(1.35 * Math.max(...counts))), label: 'trials' },
  });
  drawBars($('dvHist'), axes, counts, -half, half);
  for (const sign of [-1, 1]) {
    markLine($('dvHist'), axes.toX(sign * worst), RED, 'worst', 24, 220);
    markLine($('dvHist'), axes.toX(sign * rss), BLUE, 'RSS', 40, 220);
  }
  const beyond = list.filter((x) => Math.abs(x) > rss).length / TRIALS * 100;
  const largest = list.reduce((a, x) => Math.max(a, Math.abs(x)), 0);
  const vo = VS * k;
  $('dvOut').innerHTML = rows([
    ['Nominal output', vo.toFixed(4) + ' V (k = ' + k.toFixed(4) + ')'],
    ['Worst case', `±${worst.toFixed(2)} % = ±${(vo * worst * 10).toFixed(1)} mV`],
    ['Root-sum-square', `±${rss.toFixed(2)} % = ±${(vo * rss * 10).toFixed(1)} mV`],
    ['Largest of 5000 trials', largest.toFixed(2) + ' %'],
    ['Trials outside RSS', beyond.toFixed(1) + ' %'],
  ]);
}

// Wire up the divider propagator.
function initDivider() {
  const options = (chosen) => DIVIDER_VALUES.map((r) => `<option value="${r}"${r === chosen ? ' selected' : ''}>${formatOhms(r)}</option>`).join('');
  $('dvR1').innerHTML = options(divider.r1);
  $('dvR2').innerHTML = options(divider.r2);
  for (const [id, key] of [['dvR1', 'r1'], ['dvR2', 'r2']]) {
    $(id).addEventListener('change', () => { divider[key] = Number($(id).value); updateDivider(); });
  }
  const box = $('dvSliders');
  const tolerance = (key, label, max) => slider(box,
    { label, min: 0, max, value: divider[key], step: 0.1, format: (v) => v.toFixed(1) + ' %' },
    (v) => { divider[key] = v; updateDivider(); });
  tolerance('t1', 'R1 tolerance', 10);
  tolerance('t2', 'R2 tolerance', 10);
  tolerance('ts', 'Source uncertainty', 5);
  $('dvNew').addEventListener('click', () => { divider.seed += 1; updateDivider(); });
  dividerReady = true;
  updateDivider();
}

/* ───────── agree or disagree ───────── */

const compare = { xm: 5.06, um: 0.03, xp: 5.0, up: 0.04 };
const compareSliders = {};

// The verdict of the chapter's agreement test.
function verdict(d, um, up) {
  if (Math.abs(d) <= Math.hypot(um, up) + 1e-12) return ['agree', 'ok'];
  if (Math.abs(d) <= um + up + 1e-12) return ['marginal', 'dim'];
  return ['disagree', 'no'];
}

// Redraw the number line and readouts.
function updateCompare() {
  const svg = $('cmLine');
  svg.textContent = '';
  const { xm, um, xp, up } = compare;
  const low = Math.min(xm - um, xp - up), high = Math.max(xm + um, xp + up);
  const pad = Math.max(0.01, (high - low) * 0.12);
  const toX = (v) => 20 + (v - low + pad) / (high - low + 2 * pad) * 420;
  const band = (x, u, y, color, fill, name) => {
    svgEl('rect', { x: toX(x - u), y: y - 11, width: Math.max(0.5, toX(x + u) - toX(x - u)), height: 22, fill }, svg);
    svgEl('line', { x1: toX(x), y1: y - 15, x2: toX(x), y2: y + 15, stroke: color, 'stroke-width': 3 }, svg);
    svgEl('text', { ...TEXT, fill: color, x: 20, y: y - 18 }, svg, `${name} ${x.toFixed(3)} ± ${u.toFixed(3)} V`);
  };
  band(xm, um, 36, RED, '#f9d3e2', 'measured');
  band(xp, up, 92, BLUE, '#cfe2f8', 'predicted');
  svgEl('line', { x1: 20, y1: 122, x2: 440, y2: 122, stroke: '#26252e' }, svg);
  // ticks at round values: the smallest 1-2-5 step that gives at most six of them
  const span = high - low + 2 * pad;
  const decade = Math.pow(10, Math.floor(Math.log10(span / 5)));
  const step = [1, 2, 5, 10].map((m) => m * decade).find((s) => span / s <= 5);
  for (let v = Math.ceil((low - pad) / step) * step; v <= high + pad; v += step) {
    if (toX(v) < 35 || toX(v) > 425) continue; // a label there would be clipped
    svgEl('line', { x1: toX(v), y1: 118, x2: toX(v), y2: 126, stroke: '#26252e' }, svg);
    svgEl('text', { ...TEXT, x: toX(v), y: 141, 'text-anchor': 'middle' }, svg, v.toFixed(3));
  }
  const d = xm - xp;
  const [word, style] = verdict(d, um, up);
  $('cmOut').innerHTML = rows([
    ['Difference d', d.toFixed(3) + ' V'],
    ['Percent error', (d / xp * 100).toFixed(2) + ' %'],
    ['RSS of uncertainties', Math.hypot(um, up).toFixed(3) + ' V'],
    ['Sum of uncertainties', (um + up).toFixed(3) + ' V'],
    ['Verdict', `<span class="${style}">${word}</span>`],
  ]);
}

// Set all four sliders at once.
function setCompare(values) {
  for (const key in values) compareSliders[key].set(values[key]);
}

// Wire up the number line.
function initCompare() {
  const box = $('cmSliders');
  const start = { ...compare };
  const add = (key, label, min, max, step) => {
    compareSliders[key] = slider(box, { label, min, max, value: start[key], step, format: (v) => v.toFixed(3) + ' V' },
      (v) => { compare[key] = v; updateCompare(); });
  };
  add('xm', 'Measured', 4.5, 5.5, 0.005);
  add('um', 'its uncertainty', 0.001, 0.4, 0.001);
  add('xp', 'Predicted', 4.5, 5.5, 0.005);
  add('up', 'its uncertainty', 0.001, 0.4, 0.001);
  $('cmSmall').addEventListener('click', () => setCompare({ xm: 5.025, um: 0.005, xp: 5.0, up: 0.008 }));
  $('cmLarge').addEventListener('click', () => setCompare({ xm: 5.3, um: 0.02, xp: 5.0, up: 0.35 }));
}

/* ───────── build the page ───────── */

drawTargets();
drawSourceMeter('schEx1', 'VS', 'R', '6.1250 V');
drawDivider($('schEx2'), '12 V', '470 kΩ', '680 kΩ', { label: 'Rm', value: '10 MΩ' });
drawSensor();
drawDivider($('schEx4'), '10 V', '22.1 kΩ', '12.1 kΩ');
drawSourceMeter('schEx5', '5 V', '221 Ω', '5.015 V');
drawDivider($('schEx6'), '10.000 V', '22.04 kΩ', '12.140 kΩ', { value: '3.549 V' });
initSpec();
initDrill();
initNoise();
initDivider();
initCompare();
initChapter('measurement-and-uncertainty');
