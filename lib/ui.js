// B EE 200: small helpers shared by every companion page.

export const SVG_NS = 'http://www.w3.org/2000/svg';

export function $(id) {
  return document.getElementById(id);
}

// Create an SVG element with attributes, append it to `parent`, and return it.
export function svgEl(name, attrs, parent, text) {
  const node = document.createElementNS(SVG_NS, name);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  if (text !== undefined) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

const PREFIXES = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];

// 0.0047 with unit "F" -> "4.70 mF". `digits` significant digits, trailing zeros kept, as on an instrument.
export function formatEng(value, unit = '', digits = 3) {
  if (!isFinite(value)) return '–';
  if (value === 0) return '0 ' + unit;
  const size = Math.abs(value);
  let [scale, prefix] = PREFIXES.find(([s]) => size >= s * 0.9999995) || PREFIXES[PREFIXES.length - 1];
  let shown = (value / scale).toPrecision(digits);
  if (Math.abs(parseFloat(shown)) >= 1000) {
    // rounding carried into the next prefix (999.96 -> 1000)
    const next = PREFIXES[PREFIXES.findIndex(([s]) => s === scale) - 1];
    if (next) { [scale, prefix] = next; shown = (value / scale).toPrecision(digits); }
  }
  // toPrecision switches to exponent notation when digits is smaller than the integer part (130 at 2 digits)
  if (shown.includes('e')) shown = String(Number(shown));
  return shown + ' ' + prefix + unit;
}

// "4.7k", "100n", "1.5u", "2.2 µF", "10M", "1meg", "4k7", "0.01" -> number, or NaN.
// Unit letters after the prefix are ignored. "meg" in any case is mega; M is mega and m is milli.
export function parseEng(text) {
  const t = String(text).trim().replace(/\u03bc/g, 'µ');
  const m = t.match(/^([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s*(meg|[GMkKmuµnp]?)(\d*)/i);
  if (!m) return NaN;
  const scales = { G: 1e9, M: 1e6, k: 1e3, K: 1e3, '': 1, m: 1e-3, u: 1e-6, 'µ': 1e-6, n: 1e-9, p: 1e-12 };
  const prefix = m[2].toLowerCase() === 'meg' ? 'M' : m[2];
  const scale = scales[prefix] !== undefined ? scales[prefix] : scales[prefix.toLowerCase()];
  if (scale === undefined) return NaN;
  // "4k7" is 4.7 k: digits after the prefix continue the number
  const mantissa = m[3] && prefix !== '' && !m[1].includes('.') ? parseFloat(m[1] + '.' + m[3]) : parseFloat(m[1]);
  return mantissa * scale;
}

// Signed percent difference of `guess` from `truth`.
export function percentError(guess, truth) {
  return (guess - truth) / truth * 100;
}

// Fill `cell` with a tick or a cross for a prediction, accepted within `tolerance` percent.
export function markPrediction(cell, guess, truth, tolerance = 1) {
  if (isNaN(guess)) {
    cell.innerHTML = '<span class="dim">no prediction</span>';
    return false;
  }
  const err = percentError(guess, truth);
  const good = Math.abs(err) <= tolerance;
  cell.innerHTML = good ? `<span class="ok">✓ ${err.toFixed(2)}%</span>` : `<span class="no">✗ ${err.toFixed(1)}%</span>`;
  return good;
}

// Ungraded multiple-choice questions. Each: { q, opts: [...], a: index of the right option, why }.
// Picking an option shows whether it is right, and the explanation.
export function selfCheck(container, questions) {
  questions.forEach((item, n) => {
    const box = document.createElement('div');
    box.className = 'q';
    const name = container.id + '_q' + n;
    box.innerHTML = `<div><strong>${n + 1}.</strong> ${item.q}</div><div class="opts">` +
      item.opts.map((o, i) => `<label><input type="radio" name="${name}" value="${i}"> ${o}</label>`).join('') +
      '</div><div class="why"></div>';
    box.addEventListener('change', (ev) => {
      const right = Number(ev.target.value) === item.a;
      box.classList.add('done');
      box.querySelector('.why').innerHTML =
        (right ? '<span class="ok">Correct.</span> ' : '<span class="no">Not quite.</span> ') + item.why;
    });
    container.appendChild(box);
  });
}

// A labelled range slider. `onInput(value)` runs on every change and once at creation.
// With `log`, the slider moves in decades between min and max.
export function slider(container, { label, min, max, value, step, log = false, format = String }, onInput) {
  const wrap = document.createElement('label');
  wrap.className = 'slider';
  const input = document.createElement('input');
  input.type = 'range';
  const toPos = (v) => (log ? Math.log10(v) : v);
  const fromPos = (p) => (log ? Math.pow(10, p) : p);
  input.min = toPos(min);
  input.max = toPos(max);
  // a log slider moves freely by default, so a starting value such as 4.7 k is shown exactly
  input.step = log ? (step || 'any') : (step || (max - min) / 200);
  input.value = toPos(value);
  const name = document.createElement('span');
  name.className = 'sname';
  name.innerHTML = label;
  const shown = document.createElement('span');
  shown.className = 'sval num';
  wrap.append(name, input, shown);
  container.appendChild(wrap);
  function update() {
    const v = fromPos(parseFloat(input.value));
    shown.textContent = format(v);
    onInput(v);
  }
  input.addEventListener('input', update);
  update();
  return { input, get value() { return fromPos(parseFloat(input.value)); }, set(v) { input.value = toPos(v); update(); } };
}
