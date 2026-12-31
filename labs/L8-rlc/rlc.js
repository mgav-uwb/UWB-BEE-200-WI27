// B EE 200 Lab 8 page: the series RLC circuit, solved in closed form. No page code here.
// The circuit starts at rest and the source steps from 0 to V at t = 0.

// Within this distance of zeta = 1 the critically damped formulas are used: the other two
// forms divide by a difference that goes to zero there.
const NEAR_CRITICAL = 1e-4;

// Every derived quantity of a series RLC circuit (R in ohms, L in henries, C in farads).
export function rlc(R, L, C) {
  const alpha = R / (2 * L);
  const w0 = 1 / Math.sqrt(L * C);
  const zeta = alpha / w0;
  const kind = Math.abs(zeta - 1) < NEAR_CRITICAL ? 'critical' : zeta < 1 ? 'under' : 'over';
  const p = { R, L, C, alpha, w0, zeta, kind, wd: 0, period: Infinity, overshoot: 0, rCrit: 2 * Math.sqrt(L / C) };
  if (kind === 'under') {
    p.wd = w0 * Math.sqrt(1 - zeta * zeta);
    p.period = 2 * Math.PI / p.wd;
    p.overshoot = 100 * Math.exp(-Math.PI * alpha / p.wd);
    p.s1 = { re: -alpha, im: p.wd };
    p.s2 = { re: -alpha, im: -p.wd };
  } else if (kind === 'over') {
    const beta = Math.sqrt(alpha * alpha - w0 * w0);
    // s1 written as w0^2 / (alpha + beta) so that it does not lose digits when alpha is large
    p.s1 = { re: -w0 * w0 / (alpha + beta), im: 0 };
    p.s2 = { re: -(alpha + beta), im: 0 };
  } else {
    p.s1 = { re: -alpha, im: 0 };
    p.s2 = { re: -alpha, im: 0 };
  }
  return p;
}

// Capacitor voltage at time t for a step of V volts.
export function vCap(p, t, V = 1) {
  if (t <= 0) return 0;
  if (p.kind === 'under') {
    return V * (1 - Math.exp(-p.alpha * t) * (Math.cos(p.wd * t) + p.alpha / p.wd * Math.sin(p.wd * t)));
  }
  if (p.kind === 'over') {
    const a = p.s1.re, b = p.s2.re;
    return V * (1 + (b * Math.exp(a * t) - a * Math.exp(b * t)) / (a - b));
  }
  return V * (1 - Math.exp(-p.alpha * t) * (1 + p.alpha * t));
}

// Loop current at time t. At t = 0 it is zero, since the inductor current cannot jump.
export function current(p, t, V = 1) {
  if (t <= 0) return 0;
  if (p.kind === 'under') return V / (p.wd * p.L) * Math.exp(-p.alpha * t) * Math.sin(p.wd * t);
  if (p.kind === 'over') {
    const a = p.s1.re, b = p.s2.re;
    return V / (p.L * (a - b)) * (Math.exp(a * t) - Math.exp(b * t));
  }
  return V / p.L * t * Math.exp(-p.alpha * t);
}

// Voltages across the three elements, taking all the resistance to be in the resistor.
export function voltages(p, t, V = 1) {
  if (t < 0) return { vR: 0, vL: 0, vC: 0 };
  const vC = vCap(p, t, V);
  const vR = p.R * current(p, t, V);
  return { vR, vL: V - vR - vC, vC };
}

// A time long enough to show the response: the slowest decay, but no more than 15 ringing periods.
export function viewTime(p) {
  if (p.kind === 'under') return Math.min(6 / p.alpha, 15 * p.period);
  if (p.kind === 'over') return 5 / -p.s1.re;
  return 8 / p.alpha;
}
