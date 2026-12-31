// B EE 200, Lab 1 page: the circuit and instrument models. No page code here.

import { nearestE96 } from '../../lib/eseries.js';

export const VOLTMETER_OHMS = 10e6;
export const NOISE_COUNTS = 3;
export const TEST_CURRENT = 1e-3;

// Bench meter ranges as [full scale, one count of the last digit]. A range accepts 20% over full scale.
const VOLT_RANGES = [[0.1, 1e-6], [1, 1e-5], [10, 1e-4], [100, 1e-3]];
const OHM_RANGES = [1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8].map((full) => [full, full / 1e5]);
// Current ranges also carry the meter's internal (burden) resistance; the 3 A range has no overrange.
const AMP_RANGES = [
  { full: 0.01, count: 1e-7, limit: 0.012, burden: 5 },
  { full: 0.1, count: 1e-6, limit: 0.12, burden: 5 },
  { full: 1, count: 1e-5, limit: 1.2, burden: 0.1 },
  { full: 3, count: 1e-5, limit: 3, burden: 0.1 },
];

// Two resistances in parallel.
export function parallelR(a, b) {
  return a * b / (a + b);
}

// What the display shows: the true value plus `noise` (a fraction from -1 to 1 of the noise bound),
// rounded to one count of the range.
function display(value, full, count, noise) {
  return { value: Math.round(value / count + noise * NOISE_COUNTS) * count, full, count };
}

// A voltmeter reading on the lowest range that holds the value.
export function readVolts(volts, noise = 0) {
  const [full, count] = VOLT_RANGES.find(([f]) => Math.abs(volts) <= 1.2 * f) || VOLT_RANGES[VOLT_RANGES.length - 1];
  return display(volts, full, count, noise);
}

// An ohmmeter reading on the lowest range that holds the value.
export function readOhms(ohms, noise = 0) {
  const [full, count] = OHM_RANGES.find(([f]) => ohms <= 1.2 * f) || OHM_RANGES[OHM_RANGES.length - 1];
  return display(ohms, full, count, noise);
}

// Technique I: supply, unknown resistor, reference resistor; a 10 MOhm voltmeter across the reference.
export function voltmeterMethod({ vdc, unknown, ref, leads }, noise) {
  const trueVref = vdc * parallelR(ref, VOLTMETER_OHMS) / (unknown + parallelR(ref, VOLTMETER_OHMS));
  const supply = readVolts(vdc, noise.supply);
  const across = readVolts(trueVref, noise.across);
  const refRead = readOhms(ref + leads, noise.ref);
  const current = across.value / refRead.value;
  const volts = supply.value - across.value;
  const usable = current > 0 && volts > 0;
  return { supply, across, refRead, trueVref, computed: usable ? volts / current : NaN };
}

// Technique II: supply, unknown resistor and ammeter in series. `over` when no range can take the current.
export function ammeterMethod({ vdc, unknown }, noise) {
  const supply = readVolts(vdc, noise.supply);
  const range = AMP_RANGES.find((r) => vdc / (unknown + r.burden) <= r.limit);
  if (!range) {
    const burden = AMP_RANGES[AMP_RANGES.length - 1].burden;
    return { supply, over: true, burden, trueCurrent: vdc / (unknown + burden), computed: NaN };
  }
  const trueCurrent = vdc / (unknown + range.burden);
  const current = display(trueCurrent, range.full, range.count, noise.across);
  return { supply, over: false, burden: range.burden, trueCurrent, current,
    computed: current.value > 0 ? supply.value / current.value : NaN };
}

// Technique III: two-wire ohmmeter. It reads the unknown plus the leads and contacts.
export function ohmmeterMethod({ unknown, leads }, noise) {
  const reading = readOhms(unknown + leads, noise.across);
  return { reading, computed: reading.value > 0 ? reading.value : NaN };
}

// Two-wire and four-wire readings of a small resistance. `lead` is the resistance of each single lead.
export function kelvin(r, lead) {
  const senseBranch = VOLTMETER_OHMS + 2 * lead;
  const current = TEST_CURRENT;
  const twoVolts = current * (r + 2 * lead);
  const fourVolts = current * parallelR(r, senseBranch) * VOLTMETER_OHMS / senseBranch;
  return { twoVolts, fourVolts, two: twoVolts / current, four: fourVolts / current };
}

// Output of an unloaded divider, r1 from the input to the output and r2 from the output to ground.
export function divider(vin, r1, r2) {
  return vin * r2 / (r1 + r2);
}

// Nominal, lowest and highest output when both resistors lie within `tol` (0.01 for 1%).
export function dividerBounds(vin, r1, r2, tol = 0.01) {
  return {
    nominal: divider(vin, r1, r2),
    min: divider(vin, r1 * (1 + tol), r2 * (1 - tol)),
    max: divider(vin, r1 * (1 - tol), r2 * (1 + tol)),
  };
}

// E96 pair for a wanted output and current: the bottom resistor first, then the top one from the ratio.
export function pickDivider(vin, vout, current) {
  const r2 = nearestE96(vout / current);
  const r1 = nearestE96(r2 * (vin - vout) / vout);
  return { r1, r2 };
}

// Potentiometer between two fixed resistors, wiper position `pos` from 0 (bottom end) to 1 (top end),
// with a load from the wiper to ground (Infinity for none).
export function potDivider({ vin, top, pot, bottom }, pos, load = Infinity) {
  const upper = top + (1 - pos) * pot;
  const lower = bottom + pos * pot;
  const loaded = isFinite(load) ? parallelR(lower, load) : lower;
  return { upper, lower, vout: vin * loaded / (upper + loaded) };
}
