// B EE 200: complex numbers as { re, im }, for phasors and impedances.

export function cx(re, im = 0) { return { re, im }; }
export function add(a, b) { return { re: a.re + b.re, im: a.im + b.im }; }
export function sub(a, b) { return { re: a.re - b.re, im: a.im - b.im }; }
export function mul(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; }
export function div(a, b) {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
export function inv(a) { return div(cx(1), a); }
export function abs(a) { return Math.hypot(a.re, a.im); }
// Angle in degrees, from -180 to 180.
export function angle(a) { return Math.atan2(a.im, a.re) * 180 / Math.PI; }
export function polar(mag, degrees) {
  const r = degrees * Math.PI / 180;
  return { re: mag * Math.cos(r), im: mag * Math.sin(r) };
}
// Impedances in parallel.
export function parallel(...zs) { return inv(zs.map(inv).reduce(add)); }

// Impedance of each ideal element at frequency f in hertz.
export function zR(R) { return cx(R, 0); }
export function zC(C, f) { return cx(0, -1 / (2 * Math.PI * f * C)); }
export function zL(L, f) { return cx(0, 2 * Math.PI * f * L); }
