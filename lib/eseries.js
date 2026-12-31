// B EE 200: standard resistor values and the resistor colour code.
// E96 is the 1% series: 96 values per decade, each 10^(i/96) rounded to three digits.

export const E96 = Array.from({ length: 96 }, (_, i) => Math.round(100 * Math.pow(10, i / 96)));

export const COLORS = [
  { name: 'black', hex: '#1b1b1b', digit: 0, mult: 0 },
  { name: 'brown', hex: '#7a4a21', digit: 1, mult: 1, tol: 1 },
  { name: 'red', hex: '#d0302c', digit: 2, mult: 2, tol: 2 },
  { name: 'orange', hex: '#ef8a17', digit: 3, mult: 3 },
  { name: 'yellow', hex: '#f2d21b', digit: 4, mult: 4 },
  { name: 'green', hex: '#2e9a4a', digit: 5, mult: 5, tol: 0.5 },
  { name: 'blue', hex: '#2a62c8', digit: 6, mult: 6, tol: 0.25 },
  { name: 'violet', hex: '#8a4bc4', digit: 7, mult: 7, tol: 0.1 },
  { name: 'gray', hex: '#8c8c8c', digit: 8, mult: 8 },
  { name: 'white', hex: '#f4f4f4', digit: 9, mult: 9 },
  { name: 'gold', hex: '#c9a227', mult: -1, tol: 5 },
  { name: 'silver', hex: '#b9bcc2', mult: -2, tol: 10 },
];

export function colorByName(name) {
  return COLORS.find((c) => c.name === name);
}

// "3.01k", "6.04 kΩ", "10M", "49.9", "4k7" -> ohms, or NaN when the text is not a resistance.
export function parseOhms(text) {
  const t = String(text).trim().replace(/[Ωω\s]|ohms?/gi, '');
  const m = t.match(/^(\d*\.?\d+)([kKmMgGrR]?)(\d*)$/);
  if (!m) return NaN;
  const scale = { k: 1e3, K: 1e3, m: 1e6, M: 1e6, g: 1e9, G: 1e9, r: 1, R: 1, '': 1 }[m[2]];
  const mantissa = m[3] ? parseFloat(m[1] + '.' + m[3]) : parseFloat(m[1]);
  return mantissa * scale;
}

// 3010 -> "3.01 kΩ", with `digits` significant digits. With `pad`, trailing zeros stay ("3.010 kΩ"),
// as on a meter display.
export function formatOhms(ohms, digits = 3, pad = false) {
  if (!isFinite(ohms)) return '';
  const units = [[1e9, 'GΩ'], [1e6, 'MΩ'], [1e3, 'kΩ'], [1, 'Ω']];
  const [scale, unit] = units.find(([s]) => Math.abs(ohms) >= s) || [1, 'Ω'];
  const shown = (ohms / scale).toPrecision(digits);
  return (pad ? shown : Number(shown).toString()) + ' ' + unit;
}

// The E96 value nearest to `ohms` (compared by ratio, as tolerance is a percentage).
export function nearestE96(ohms) {
  const decade = Math.floor(Math.log10(ohms));
  let best = NaN;
  for (const d of [decade - 1, decade, decade + 1]) {
    for (const v of E96) {
      const candidate = v * Math.pow(10, d - 2);
      if (isNaN(best) || Math.abs(Math.log(candidate / ohms)) < Math.abs(Math.log(best / ohms))) best = candidate;
    }
  }
  return Number(best.toPrecision(3));
}

// Five-band code of a three-digit value: digit, digit, digit, multiplier, tolerance.
export function bandsFor(ohms, tolPercent = 1) {
  const exp = Math.floor(Math.log10(ohms));
  let digits = Math.round(ohms / Math.pow(10, exp - 2));
  let mult = exp - 2;
  if (digits === 1000) { digits = 100; mult += 1; }
  const tol = COLORS.find((c) => c.tol === tolPercent);
  const multColor = COLORS.find((c) => c.mult === mult);
  if (!multColor || !tol) return null;
  const s = String(digits);
  return [COLORS[+s[0]], COLORS[+s[1]], COLORS[+s[2]], multColor, tol].map((c) => c.name);
}

// The value and tolerance that five band names encode.
export function valueOf(bands) {
  const [a, b, c, m, t] = bands.map(colorByName);
  if ([a, b, c].some((x) => x.digit === undefined) || m.mult === undefined || t.tol === undefined) return null;
  const ohms = (100 * a.digit + 10 * b.digit + c.digit) * Math.pow(10, m.mult);
  return { ohms: Number(ohms.toPrecision(3)), tol: t.tol };
}
