// Waveforms of the virtual bench, shared by the solver (sim.js) and the generator panel.
//
// A wave is { kind, freq, vpp, offset, phaseDeg, duty }. freq is in hertz, vpp and offset in
// volts, phaseDeg in degrees, duty in percent. Missing vpp, offset and phaseDeg are 0.
// A = vpp / 2, and u is the position in the cycle, 0 <= u < 1:
//
//   u = fractional part of (freq * t + phaseDeg / 360)
//
// A positive phase therefore advances the waveform (it starts further into its cycle).
// With phaseDeg = 0, the value at t = 0 is:
//
//   dc        offset at all times (freq, vpp, phase, duty are ignored)
//   sine      offset + A sin(2 pi u); at t = 0 it is offset, rising
//   square    offset + A while u < duty/100, else offset - A; duty defaults to 50.
//             At t = 0 it has just risen to offset + A
//   pulse     same shape as square; duty defaults to 20
//   triangle  in phase with the sine: offset, rising, at t = 0; peak at u = 0.25,
//             trough at u = 0.75
//   ramp      duty is the symmetry s = duty/100 (the fraction of the cycle spent rising),
//             default 100. The rising segment is centered on u = 0: it goes from offset - A
//             at u = -s/2 to offset + A at u = +s/2, then falls for the rest of the cycle.
//             At t = 0 it is offset, rising; s = 0.5 equals the triangle. s = 1 is a rising
//             sawtooth that drops at u = 0.5. s = 0 is a falling sawtooth that starts at
//             offset + A.
//
// At a jump, waveValue returns the value after the jump (up to floating point rounding).

// Returns the position in the cycle, 0 to 1, of a periodic wave at time t.
function cyclePosition(wave, t) {
  const turns = wave.freq * t + (wave.phaseDeg || 0) / 360;
  return turns - Math.floor(turns);
}

// Returns the duty (or symmetry) of a wave as a fraction from 0 to 1.
export function dutyFraction(wave) {
  let fallback = 50;
  if (wave.kind === 'pulse') fallback = 20;
  if (wave.kind === 'ramp') fallback = 100;
  const percent = Number.isFinite(wave.duty) ? wave.duty : fallback;
  return Math.min(100, Math.max(0, percent)) / 100;
}

// Returns the unit triangle or ramp (-1 to +1) with symmetry s at cycle position u.
function rampShape(u, s) {
  // Shift so that w = 0 is the start (the trough) of the rising segment.
  let w = u + s / 2;
  w -= Math.floor(w);
  if (w < s) return -1 + (2 * w) / s;
  return 1 - (2 * (w - s)) / (1 - s);
}

// Returns the offset of a wave: the value the DC operating point uses.
export function waveDc(wave) {
  return wave.offset || 0;
}

// Returns the voltage of a wave at time t in seconds.
export function waveValue(wave, t) {
  const offset = waveDc(wave);
  if (wave.kind === 'dc' || !(wave.freq > 0)) return offset;
  const amplitude = (wave.vpp || 0) / 2;
  const u = cyclePosition(wave, t);
  switch (wave.kind) {
    case 'sine':
      return offset + amplitude * Math.sin(2 * Math.PI * u);
    case 'square':
    case 'pulse':
      return offset + (u < dutyFraction(wave) ? amplitude : -amplitude);
    case 'triangle':
      return offset + amplitude * rampShape(u, 0.5);
    case 'ramp':
      return offset + amplitude * rampShape(u, dutyFraction(wave));
    default:
      return offset;
  }
}

// Returns the cycle positions (0 to 1) at which a wave jumps. The solver lands a time step
// on each of them. A sine, a triangle and a ramp with symmetry between 0 and 100 have none.
export function waveEdges(wave) {
  if (wave.kind === 'dc' || !(wave.freq > 0) || !wave.vpp) return [];
  const duty = dutyFraction(wave);
  if (wave.kind === 'square' || wave.kind === 'pulse') {
    return duty > 0 && duty < 1 ? [0, duty] : [];
  }
  if (wave.kind === 'ramp') {
    if (duty === 1) return [0.5];
    if (duty === 0) return [0];
  }
  return [];
}
