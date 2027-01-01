// B EE 200 virtual bench: guided tutorials of the bench page.
//
// GUIDES is a list of { id, title, circuit, blurb, steps }. `circuit` is a key of circuits.js, loaded
// without its instrument presets. A step is { title, goal, how, input?, check(bench, value) }:
//   goal, how  HTML
//   input      label of a number the student types; check gets it as `value`
//   check      returns true, or a sentence saying what is still missing
// `bench` is the context object of app.js: netlist(), scope, gen, dmm, psu, stats(node),
// current(partId), vppBetween(a, b), phasor(node, freq), flags, node(name).
//
// createGuidePanel(element, bench, initialId) draws the guide strip. Progress is kept in localStorage.

import { parseEng, formatEng } from '../lib/ui.js';

const STORE = 'bee200.bench.guides';

/* ───────── helpers for the checks ───────── */

// Is `value` within `percent` of `truth`?
function near(value, truth, percent) {
  return Math.abs(value - truth) <= Math.abs(truth) * percent / 100;
}

// The netlist part with this id, or undefined.
function part(bench, id) {
  return bench.netlist().parts.find((p) => p.id === id);
}

// A message if the drawing no longer holds these parts, else null.
function missing(bench, ...ids) {
  const absent = ids.filter((id) => !part(bench, id));
  return absent.length ? `The drawing has no ${absent.join(' and no ')}. Press "Load circuit" to start again.` : null;
}

// Supply CH1 set to `volts` with the output on.
function supplyAt(bench, volts) {
  const ch1 = bench.psu.channels[0];
  if (Math.abs(ch1.vset - volts) > 0.005) return `CH1 of the supply is set to ${ch1.vset.toFixed(2)} V, not ${volts.toFixed(2)} V.`;
  if (!ch1.on) return 'The supply output is off. Press Output.';
  if (bench.flags.psu1) return 'The supply is in constant current (CC): the current limit is too low for this circuit.';
  return true;
}

// The meter set to DC voltage, red on `node`, black on ground.
function meterAcross(bench, node) {
  const { probes } = bench.netlist();
  const meter = bench.dmm;
  if (meter.red !== 'V') return 'The red lead is in a current jack. Move it to the V Ω Hz jack.';
  if (meter.fn !== 'dcv') return 'Select the DC V function on the multimeter.';
  if (probes.dmmRed === null) return 'Place "DMM red" from the palette and wire it to the node between R1 and R2.';
  if (probes.dmmBlack === null) return 'Place "DMM black" and wire it to ground.';
  if (probes.dmmRed !== node) return 'The red lead is not on the node between R1 and R2.';
  if (probes.dmmBlack !== '0') return 'The black lead is not on ground.';
  return true;
}

// Generator CH1 on with this waveform, frequency and amplitude into High-Z.
function generatorAt(bench, kind, freq, vppLow, vppHigh) {
  const out = bench.gen[0];
  if (out.wave.kind !== kind) return `Generator CH1 makes a ${out.wave.kind} wave: choose ${kind}.`;
  if (!near(out.wave.freq, freq, 1.5)) return `Generator CH1 is at ${formatEng(out.wave.freq, 'Hz', 4)}, not ${formatEng(freq, 'Hz', 4)}.`;
  if (out.wave.vpp < vppLow - 1e-9 || out.wave.vpp > vppHigh + 1e-9) {
    return `The amplitude is ${out.wave.vpp} Vpp. Set ${vppLow === vppHigh ? vppLow : `${vppLow} to ${vppHigh}`} Vpp.`;
  }
  if (out.load !== 'hiz') return 'Set the output load to High-Z (Utility).';
  if (out.wave.offset !== 0) return 'Set the offset to 0 V.';
  if (!out.on) return 'Press the CH1 Output key of the generator.';
  if (bench.netlist().probes.gen1 === null) return 'The drawing has no generator CH1 terminal.';
  return true;
}

// Both scope channels on, triggered, unclipped and at least `divisions` tall.
function bothTraces(bench, divisions = 2) {
  const s = bench.scope;
  const { probes } = bench.netlist();
  if (probes.scope1 === null || probes.scope2 === null) return 'Both probes must be on the drawing.';
  for (let k = 0; k < 2; k++) {
    if (!s.ch[k].on) return `Turn scope CH${k + 1} on.`;
    if (s.ch[k].clipped) return `The CH${k + 1} trace is off the screen: use more volts per division or move it.`;
    if (s.ch[k].divisions < divisions) return `The CH${k + 1} trace is ${s.ch[k].divisions.toFixed(1)} divisions tall. Use fewer volts per division (at least ${divisions} divisions).`;
    if (s.ch[k].probe !== s.ch[k].physical) return `The CH${k + 1} probe switch is at ${s.ch[k].physical}× but the channel menu says ${s.ch[k].probe}×.`;
  }
  if (s.xy) return 'Switch the display format back to YT.';
  if (s.run && s.status !== "Trig'd") return `The trigger status is ${s.status}. Set the level inside the waveform of the trigger source.`;
  return true;
}

// Time cursors on, apart by `expected` seconds within `percent`.
function cursorsSpan(bench, expected, percent, what) {
  const c = bench.scope.cursors;
  if (c.type !== 'time' && c.type !== 'both') return 'Turn the time cursors on (Cursor menu).';
  if (!near(Math.abs(c.dt), expected, percent)) return `The cursors are ${(Math.abs(c.dt) * 1e6).toPrecision(3)} µs apart, which is not ${what}.`;
  return true;
}

/* ───────── the guides ───────── */

const FC = 1 / (2 * Math.PI * 1800 * 4.7e-8);           // cutoff of the RC low-pass, hertz
const TAU = 6800 * 2.2e-8;                               // time constant of the step circuit, seconds

// The damped ringing frequency of the series RLC circuit as drawn.
function ringing(bench) {
  const R = part(bench, 'R1').value, L = part(bench, 'L1'), C = part(bench, 'C1').value;
  const total = R + 50 + (L.rs || 0);
  const square = 1 / (L.value * C) - (total / (2 * L.value)) ** 2;
  return square > 0 ? Math.sqrt(square) / (2 * Math.PI) : 0;
}

export const GUIDES = [
  {
    id: 'divider', title: 'Supply, voltage divider, multimeter', circuit: 'divider-bare',
    blurb: 'Set a current limit, power a divider and measure it.',
    steps: [
      {
        title: 'Current limit first',
        goal: 'With the output off, limit supply CH1 to about 20 mA (milliamperes). A wiring mistake can then draw no more than that.',
        how: 'Bring the Power supply panel forward. Turn the CH1 current knobs; with the output off the display shows the limit.',
        check(bench) {
          const ch1 = bench.psu.channels[0];
          if (ch1.on) return 'Turn the output off while setting the limit.';
          if (ch1.ilimit > 0.0305) return `The limit is ${ch1.ilimit.toFixed(3)} A. Lower it to about 0.020 A.`;
          if (ch1.ilimit < 0.005) return `The limit of ${ch1.ilimit.toFixed(3)} A is below what the circuit needs. Set about 0.020 A.`;
          return true;
        },
      },
      {
        title: 'Apply 11 V',
        goal: 'Set CH1 to 11.00 V and turn the output on. The readout should stay in constant voltage (CV).',
        how: 'Voltage coarse and fine knobs, then Output.',
        check(bench) {
          return missing(bench, 'R1', 'R2') || supplyAt(bench, 11);
        },
      },
      {
        title: 'Connect the voltmeter across R2',
        goal: 'Measure the voltage of the node between R1 and R2 with respect to ground: a voltmeter goes in parallel.',
        how: 'Place DMM red and DMM black from the palette and wire them. On the multimeter (DMM: digital multimeter) use DC V with the red lead in V Ω Hz (Ω, the Greek capital letter omega, is the ohm).',
        check(bench) {
          return missing(bench, 'R1', 'R2') || meterAcross(bench, part(bench, 'R2').a);
        },
      },
      {
        title: 'Read it', goal: 'Enter the multimeter reading in volts.', how: 'Read all the digits the meter shows.',
        input: 'Reading (V)',
        check(bench, value) {
          const absent = missing(bench, 'R2');
          if (absent) return absent;
          const ready = supplyAt(bench, 11);
          if (ready !== true) return ready;
          const connected = meterAcross(bench, part(bench, 'R2').a);
          if (connected !== true) return connected;
          return near(value, bench.stats(part(bench, 'R2').a).mean, 0.5) ? true : 'That is not what the meter shows for this circuit.';
        },
      },
      {
        title: 'Compare with the divider rule',
        goal: 'Calculate the voltage across R2 from V<sub>2</sub> = V R<sub>2</sub> / (R<sub>1</sub> + R<sub>2</sub>) and enter it in volts.',
        how: 'Use the values on the drawing.', input: 'Calculated (V)',
        check(bench, value) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          const r1 = part(bench, 'R1').value, r2 = part(bench, 'R2').value;
          return near(value, 11 * r2 / (r1 + r2), 0.3) ? true : 'Check the arithmetic: the supply voltage times R2 over the sum.';
        },
      },
    ],
  },
  {
    id: 'loading', title: 'The meter loads the circuit', circuit: 'highdivider-bare',
    blurb: 'A 10 MΩ voltmeter across megohm resistors changes what it measures.',
    steps: [
      {
        title: 'Predict without the meter',
        goal: 'The supply will be 11 V. Calculate the voltage across R2 with nothing connected to it and enter it in volts.',
        how: 'Divider rule with the values on the drawing.', input: 'Calculated (V)',
        check(bench, value) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          const r1 = part(bench, 'R1').value, r2 = part(bench, 'R2').value;
          return near(value, 11 * r2 / (r1 + r2), 0.5) ? true : 'Check the divider rule: V times R2 over R1 + R2.';
        },
      },
      {
        title: 'Measure it',
        goal: 'Apply 11 V, put the meter across R2 on DC V, and enter what it reads in volts.',
        how: 'Power supply: 11.00 V, Output. Palette: DMM red on the middle node, DMM black on ground.',
        input: 'Reading (V)',
        check(bench, value) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          const node = part(bench, 'R2').a;
          const ready = supplyAt(bench, 11);
          if (ready !== true) return ready;
          const connected = meterAcross(bench, node);
          if (connected !== true) return connected;
          return near(value, bench.stats(node).mean, 0.7) ? true : 'Enter the number on the multimeter display.';
        },
      },
      {
        title: 'Explain the difference',
        goal: 'The meter is a 10 MΩ resistor in parallel with R2. Enter the resistance of R2 in parallel with 10 MΩ, in megohms (MΩ).',
        how: 'R ∥ R<sub>m</sub> = R R<sub>m</sub> / (R + R<sub>m</sub>).', input: 'R2 ∥ 10 MΩ (MΩ)',
        check(bench, value) {
          const absent = missing(bench, 'R2');
          if (absent) return absent;
          const r2 = part(bench, 'R2').value;
          return near(value, r2 * 1e7 / (r2 + 1e7) / 1e6, 1) ? true : 'Use the product over the sum, in megohms.';
        },
      },
      {
        title: 'Make the resistors small',
        goal: 'Change R1 to 2.2 kΩ and R2 to 3.3 kΩ (kilohms), the same ratio, and enter the new reading in volts.',
        how: 'Double-click a resistor to edit its value.', input: 'Reading (V)',
        check(bench, value) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          if (part(bench, 'R1').value !== 2200 || part(bench, 'R2').value !== 3300) return 'Set R1 to 2.2k and R2 to 3.3k.';
          const node = part(bench, 'R2').a;
          const ready = supplyAt(bench, 11);
          if (ready !== true) return ready;
          const connected = meterAcross(bench, node);
          if (connected !== true) return connected;
          return near(value, bench.stats(node).mean, 0.5) ? true : 'Enter the number on the multimeter display.';
        },
      },
    ],
  },
  {
    id: 'current', title: 'Measure a current', circuit: 'loop',
    blurb: 'An ammeter goes in series: break the branch and put the meter in the gap.',
    steps: [
      {
        title: 'Power the loop',
        goal: 'Limit CH1 to between 10 and 100 mA, set 7.00 V and turn the output on.',
        how: 'Power supply panel.',
        check(bench) {
          const ch1 = bench.psu.channels[0];
          if (ch1.ilimit < 0.01 || ch1.ilimit > 0.1005) return `The current limit is ${ch1.ilimit.toFixed(3)} A. Set it between 0.010 and 0.100 A.`;
          return missing(bench, 'R1', 'R2') || supplyAt(bench, 7);
        },
      },
      {
        title: 'Break the branch and insert the meter',
        goal: 'Delete the wire from R1 to R2. Move the red lead to the mA jack, select DC I (direct current), then wire DMM red to the free end of R1 and DMM black to the free end of R2.',
        how: 'Click the wire and press Delete. Click the mA jack on the meter before closing the gap.',
        check(bench) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          const r1 = part(bench, 'R1'), r2 = part(bench, 'R2'), { probes } = bench.netlist();
          if (r1.b === r2.a) return 'R1 and R2 are still joined by a wire, so the current goes around the meter. Delete that wire.';
          if (bench.dmm.blown) return 'The fuse is blown. Replace it (button above the instruments).';
          if (bench.dmm.red !== 'mA') return 'Click the mA jack to move the red lead there.';
          if (bench.dmm.fn !== 'dci') return 'Select DC I.';
          if (probes.dmmRed === r2.a && probes.dmmBlack === r1.b) return 'The reading is negative: current enters the black lead. Swap the leads.';
          if (probes.dmmRed !== r1.b) return 'Wire DMM red to the right end of R1.';
          if (probes.dmmBlack !== r2.a) return 'Wire DMM black to the top end of R2.';
          return true;
        },
      },
      {
        title: 'Read the current', goal: 'Enter the current in milliamperes.', how: 'Multimeter display.', input: 'Current (mA)',
        check(bench, value) {
          if (!part(bench, 'RM_dmm') && (bench.dmm.fn !== 'dci' || bench.dmm.red !== 'mA')) return 'Keep the meter on DC I with the red lead in the mA jack.';
          const amps = bench.sim && bench.sim.op ? bench.current('RM_dmm').mean : 0;
          if (!amps) return 'No current flows through the meter: check that the supply is on and both leads are wired.';
          return near(value, amps * 1000, 0.8) ? true : 'That is not the current the meter shows.';
        },
      },
      {
        title: 'Put the lead back',
        goal: 'Before touching anything else, move the red lead back to V Ω Hz. An ammeter across a supply is a short circuit (1 Ω).',
        how: 'Click the V Ω Hz jack and select DC V.',
        check(bench) {
          if (bench.dmm.red !== 'V') return 'The red lead is still in a current jack.';
          if (bench.dmm.fn !== 'dcv') return 'Select DC V again.';
          return true;
        },
      },
    ],
  },
  {
    id: 'cutoff', title: 'RC low-pass at its cutoff frequency', circuit: 'rc',
    blurb: 'Amplitude and phase of a resistor-capacitor (RC) filter on the scope.',
    steps: [
      {
        title: 'Calculate the cutoff frequency',
        goal: 'Enter f<sub>c</sub> = 1 / (2πRC) in hertz (Hz), with R = 1.8 kΩ and C = 47 nF (nanofarads).',
        how: 'π (pi) is about 3.1416.', input: 'f_c (Hz)',
        check(bench, value) {
          return missing(bench, 'R1', 'C1') || (near(value, FC, 1) ? true : 'Check the units: ohms times farads gives seconds.');
        },
      },
      {
        title: 'Set the generator',
        goal: 'CH1: sine at the cutoff frequency, 2 Vpp (volts peak to peak), offset 0, High-Z, output on.',
        how: 'Function generator: Sine, Freq, type the number, choose the unit; Ampl; Output.',
        check(bench) {
          return missing(bench, 'R1', 'C1') || generatorAt(bench, 'sine', FC, 2, 2);
        },
      },
      {
        title: 'Show input and output',
        goal: 'Show CH1 (input) and CH2 (capacitor), both stable and at least two and a half divisions tall.',
        how: 'Oscilloscope: CH2 key, Volts/div, Time/div, trigger Level. Auto (Autoset) is a start.',
        check(bench) {
          return bothTraces(bench, 2.5);
        },
      },
      {
        title: 'Amplitude at cutoff', goal: 'Enter the peak-to-peak voltage of CH2 in volts.',
        how: 'Measure menu (source CH2, type Vpp, Add) or voltage cursors.', input: 'CH2 (Vpp)',
        check(bench, value) {
          const ready = generatorAt(bench, 'sine', FC, 2, 2);
          if (ready !== true) return ready;
          return near(value, bench.stats(part(bench, 'C1').a).vpp, 4) ? true : 'That is not the CH2 amplitude. Expect about 0.707 of the input.';
        },
      },
      {
        title: 'Phase at cutoff',
        goal: 'Enter the phase of CH2 relative to CH1 in degrees: negative when CH2 lags (is farther right).',
        how: 'Measure type Phase, or 360° × Δt / T with time cursors (Δt, delta t, is the time between the crossings; T the period).',
        input: 'Phase (degrees)',
        check(bench, value) {
          const ready = generatorAt(bench, 'sine', FC, 2, 2);
          if (ready !== true) return ready;
          const freq = bench.gen[0].wave.freq;
          const phase = bench.phasor(part(bench, 'C1').a, freq).phase - bench.phasor(part(bench, 'R1').a, freq).phase;
          const wrapped = ((phase + 540) % 360) - 180;
          if (Math.abs(value + wrapped) <= 3) return 'Check the sign: the output of a low-pass filter lags.';
          return Math.abs(value - wrapped) <= 3 ? true : 'Not within 3°. At the cutoff frequency the lag is an eighth of a period.';
        },
      },
      {
        title: 'Ten times higher',
        goal: 'Set the generator to ten times the cutoff frequency and enter the ratio of the CH2 amplitude to the CH1 amplitude.',
        how: 'Change Freq, then adjust the CH2 volts per division and the time base.', input: 'Vpp2 / Vpp1',
        check(bench, value) {
          const ready = generatorAt(bench, 'sine', 10 * FC, 2, 2);
          if (ready !== true) return ready;
          const ratio = bench.stats(part(bench, 'C1').a).vpp / bench.stats(part(bench, 'R1').a).vpp;
          return near(value, ratio, 8) ? true : 'Divide the CH2 peak-to-peak value by the CH1 value. Expect about one tenth.';
        },
      },
    ],
  },
  {
    id: 'step', title: 'Step response and time constant', circuit: 'step',
    blurb: 'A square wave as a repeated step; the time constant from time cursors.',
    steps: [
      {
        title: 'Calculate the time constant', goal: 'Enter τ (tau) = RC in microseconds (µs), with R = 6.8 kΩ and C = 22 nF.',
        how: '1 µs is a millionth of a second.', input: 'τ (µs)',
        check(bench, value) {
          return missing(bench, 'R1', 'C1') || (near(value, TAU * 1e6, 1) ? true : 'Ohms times farads gives seconds; multiply by a million for µs.');
        },
      },
      {
        title: 'Set a square wave',
        goal: 'CH1: square, 300 Hz, 2 Vpp, offset 0, High-Z, output on. Each half period is then about eleven time constants.',
        how: 'Function generator: Square.',
        check(bench) {
          return missing(bench, 'R1', 'C1') || generatorAt(bench, 'square', 300, 2, 2);
        },
      },
      {
        title: 'Show one rising edge',
        goal: 'Both channels, triggered, with 20 to 100 µs per division so that one charging curve fills the screen.',
        how: 'Time/div, trigger Level, horizontal Position.',
        check(bench) {
          const s = bench.scope;
          if (s.tdiv < 19e-6 || s.tdiv > 101e-6) return 'Set the time per division between 20 and 100 µs.';
          return bothTraces(bench, 3);
        },
      },
      {
        title: 'Measure τ',
        goal: 'The capacitor goes from −1 V to +1 V, so after one time constant it is at −1 + 0.632 × 2 = 0.26 V. Put one time cursor on the input edge and the other where CH2 reaches 0.26 V, and enter τ in µs.',
        how: 'Cursor menu, Cursors: Time. Turn the multipurpose knob; push it to change cursor.', input: 'τ (µs)',
        check(bench, value) {
          const ready = generatorAt(bench, 'square', 300, 2, 2);
          if (ready !== true) return ready;
          const span = cursorsSpan(bench, TAU, 7, 'the time from the edge to 63 % of the step');
          if (span !== true) return span;
          return near(value, TAU * 1e6, 6) ? true : 'Read Δt in the cursor box.';
        },
      },
      {
        title: 'Double the capacitor',
        goal: 'Change C1 to 44 nF, measure again and enter the new τ in µs.',
        how: 'Double-click C1. The level to look for is still 0.26 V.', input: 'τ (µs)',
        check(bench, value) {
          const absent = missing(bench, 'C1');
          if (absent) return absent;
          if (!near(part(bench, 'C1').value, 4.4e-8, 0.5)) return 'Set C1 to 44n.';
          const span = cursorsSpan(bench, 2 * TAU, 7, 'one new time constant');
          if (span !== true) return span;
          return near(value, 2 * TAU * 1e6, 6) ? true : 'Read Δt in the cursor box.';
        },
      },
    ],
  },
  {
    id: 'ringing', title: 'Series RLC ringing', circuit: 'rlc',
    blurb: 'Damped oscillation of a resistor-inductor-capacitor (RLC) circuit, and how resistance ends it.',
    steps: [
      {
        title: 'Drive it with steps', goal: 'CH1: square, 150 Hz, 2 Vpp, offset 0, High-Z, output on.',
        how: 'Function generator.',
        check(bench) {
          return missing(bench, 'R1', 'L1', 'C1') || generatorAt(bench, 'square', 150, 2, 2);
        },
      },
      {
        title: 'Show the ringing', goal: 'Show a rising edge with the oscillation that follows on CH2, 50 to 200 µs per division.',
        how: 'Time/div, trigger Level.',
        check(bench) {
          const s = bench.scope;
          if (s.tdiv < 49e-6 || s.tdiv > 201e-6) return 'Set the time per division between 50 and 200 µs.';
          return bothTraces(bench, 2);
        },
      },
      {
        title: 'Ringing frequency', goal: 'Put the time cursors on two neighboring crests of CH2 and enter the ringing frequency in hertz.',
        how: 'Cursor menu; 1/Δt is shown in the cursor box.', input: 'Frequency (Hz)',
        check(bench, value) {
          const absent = missing(bench, 'R1', 'L1', 'C1');
          if (absent) return absent;
          const f = ringing(bench);
          if (!f) return 'This circuit no longer rings. Set R1 back to 150.';
          const span = cursorsSpan(bench, 1 / f, 7, 'one period of the ringing');
          if (span !== true) return span;
          return near(value, f, 5) ? true : 'The frequency is 1/Δt of the two cursors.';
        },
      },
      {
        title: 'Damp it',
        goal: 'Raise R1 until the capacitor voltage no longer overshoots. Critical damping is at a total resistance of 2√(L/C), which includes the generator 50 Ω and the inductor winding.',
        how: 'Double-click R1.',
        check(bench) {
          const absent = missing(bench, 'R1', 'L1', 'C1');
          if (absent) return absent;
          if (bench.gen[0].wave.kind !== 'square' || !bench.gen[0].on) return 'Keep the square wave running.';
          const out = bench.stats(part(bench, 'C1').a);
          const high = bench.gen[0].wave.vpp / 2;
          if (out.max > high * 1.01) return `CH2 still overshoots: it reaches ${out.max.toFixed(2)} V for a step to ${high.toFixed(2)} V. Raise R1.`;
          if (part(bench, 'R1').value > 5000) return 'No overshoot, but far beyond critical damping and slow. Lower R1 to about 2√(L/C).';
          return true;
        },
      },
    ],
  },
  {
    id: 'inverting', title: 'Inverting amplifier on a dual supply', circuit: 'inverting',
    blurb: 'Make plus and minus 8 V with series tracking, measure the gain, then drive into clipping.',
    steps: [
      {
        title: 'Make the dual supply',
        goal: 'Select series tracking, set 8.00 V and turn the output on. CH1 then gives +8 V (+VCC) and CH2 gives −8 V (−VEE) about the grounded middle.',
        how: 'Power supply: Series, CH1 voltage, Output.',
        check(bench) {
          const absent = missing(bench, 'U1');
          if (absent) return absent;
          if (bench.psu.tracking !== 'series') return 'Press Series under Tracking.';
          return supplyAt(bench, 8);
        },
      },
      {
        title: 'Apply a small signal', goal: 'CH1: sine, 750 Hz, 0.2 to 1 Vpp, offset 0, High-Z, output on.', how: 'Function generator.',
        check(bench) {
          return missing(bench, 'U1') || generatorAt(bench, 'sine', 750, 0.2, 1);
        },
      },
      {
        title: 'Measure the gain', goal: 'Show both channels and enter the size of the gain, CH2 Vpp over CH1 Vpp.',
        how: 'The ideal value is R2/R1. The output is upside down.', input: 'Gain (V/V)',
        check(bench, value) {
          const absent = missing(bench, 'U1', 'R1', 'R2');
          if (absent) return absent;
          const shown = bothTraces(bench, 2);
          if (shown !== true) return shown;
          if (bench.flags.U1) return 'The amplifier is limiting. Lower the input amplitude first.';
          const probes = bench.netlist().probes;
          const gain = bench.stats(probes.scope2).vpp / bench.stats(probes.scope1).vpp;
          if (!(gain > 1)) return 'CH2 carries no amplified signal: is the supply on?';
          if (near(value, -gain, 5)) return 'Enter the size of the gain, without the minus sign.';
          return near(value, gain, 4) ? true : 'Divide the CH2 peak-to-peak value by the CH1 value.';
        },
      },
      {
        title: 'Drive it into clipping', goal: 'Raise the input amplitude until the output flattens at the top and bottom.',
        how: 'Generator Ampl; give CH2 enough volts per division to see all of it.',
        check(bench) {
          const absent = missing(bench, 'U1');
          if (absent) return absent;
          return bench.flags.U1 === 'clipping' ? true : 'The output does not clip yet. Raise the generator amplitude (more than about 2.7 Vpp).';
        },
      },
      {
        title: 'Read the clipping level', goal: 'Enter the voltage of the flat top of CH2 in volts.',
        how: 'Measure Vmax, or a voltage cursor.', input: 'Vmax (V)',
        check(bench, value) {
          const absent = missing(bench, 'U1');
          if (absent) return absent;
          if (bench.flags.U1 !== 'clipping') return 'The output has to be clipping.';
          const top = bench.stats(bench.netlist().probes.scope2).max;
          return near(value, top, 3) ? true : 'That is not the top level. It is about 1.5 V below the supply.';
        },
      },
    ],
  },
  {
    id: 'clip', title: 'The ground clip mistake', circuit: 'clipdivider',
    blurb: 'A scope ground clip is earth: see the short it makes, then measure with two channels.',
    steps: [
      {
        title: 'Signal and first probe',
        goal: 'CH1 of the generator: sine, 600 Hz, 4 Vpp, offset 0, High-Z, on. Put the CH1 probe on the top of R1.',
        how: 'Palette: CH1 probe, wired to the generator wire.',
        check(bench) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          const ready = generatorAt(bench, 'sine', 600, 4, 4);
          if (ready !== true) return ready;
          const { probes } = bench.netlist();
          return probes.scope1 === part(bench, 'R1').a ? true : 'Wire the CH1 probe to the top end of R1.';
        },
      },
      {
        title: 'The mistake',
        goal: 'To see the voltage across R1, connect the CH1 ground clip to the node between R1 and R2, as one would a voltmeter lead. Watch the drawing and its warning.',
        how: 'Palette: CH1 clip.',
        check(bench) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          const { probes } = bench.netlist();
          if (probes.scope1Gnd === null) return 'Place the CH1 clip and wire it to the node between R1 and R2.';
          const r2 = part(bench, 'R2');
          if (r2.a !== '0' || r2.b !== '0') return 'The clip is not on the node between R1 and R2.';
          return probes.scope1 === part(bench, 'R1').a ? true : 'Leave the CH1 probe on the top of R1.';
        },
      },
      {
        title: 'What happened', goal: 'Show CH1 and enter its peak-to-peak voltage in volts. Compare it with the generator setting.',
        how: 'R2 now has both ends on earth: nothing is across it, and R1 takes the whole signal.', input: 'CH1 (Vpp)',
        check(bench, value) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          if (bench.netlist().probes.scope1Gnd === null) return 'Keep the clip connected for this reading.';
          const ready = generatorAt(bench, 'sine', 600, 4, 4);
          if (ready !== true) return ready;
          if (!bench.scope.ch[0].on || bench.scope.ch[0].clipped) return 'Show the whole CH1 trace.';
          return near(value, bench.stats(part(bench, 'R1').a).vpp, 3) ? true : 'That is not the CH1 peak-to-peak value.';
        },
      },
      {
        title: 'Measure differentially',
        goal: 'Delete the clip. Put the CH2 probe on the node between R1 and R2, turn CH2 on and display math CH1 − CH2.',
        how: 'The probe clips stay on earth (or off the drawing); the Math menu subtracts.',
        check(bench) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          const { probes } = bench.netlist();
          const r1 = part(bench, 'R1'), r2 = part(bench, 'R2');
          if (r2.a === '0') return 'R2 is still shorted: delete the ground clip.';
          if (probes.scope1 !== r1.a) return 'The CH1 probe belongs on the top of R1.';
          if (probes.scope2 !== r1.b) return 'Put the CH2 probe on the node between R1 and R2.';
          const s = bench.scope;
          if (!s.ch[0].on || !s.ch[1].on) return 'Turn both scope channels on.';
          if (!s.math.on) return 'Turn the math trace CH1 − CH2 on (Math menu).';
          if (s.ch[0].vdiv !== s.ch[1].vdiv) return 'Use the same volts per division on both channels.';
          return true;
        },
      },
      {
        title: 'Voltage across R1', goal: 'Enter the peak-to-peak value of the math trace in volts.',
        how: 'Voltage cursors with V source Math, or divisions times the math scale.', input: 'Across R1 (Vpp)',
        check(bench, value) {
          const absent = missing(bench, 'R1', 'R2');
          if (absent) return absent;
          const { probes } = bench.netlist();
          if (probes.scope1Gnd !== null) return 'Delete the ground clip first.';
          const ready = generatorAt(bench, 'sine', 600, 4, 4);
          if (ready !== true) return ready;
          if (!bench.scope.math.on) return 'Turn the math trace on.';
          const r1 = part(bench, 'R1');
          return near(value, bench.vppBetween(r1.a, r1.b), 4) ? true : 'That is not the peak-to-peak value of CH1 − CH2.';
        },
      },
    ],
  },
];

/* ───────── the guide strip ───────── */

// Create an element with attributes and text, and append it to `parent`.
function make(tag, attrs, parent, text) {
  const node = document.createElement(tag);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  if (text !== undefined) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

// The stored progress: { guide, at: { id: step }, done: { id: [steps] } }.
function readProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE));
    if (data && data.at && data.done) return data;
  } catch { /* nothing stored, or storage refused */ }
  return { guide: '', at: {}, done: {} };
}

// Draw the strip inside `element`.
export function createGuidePanel(element, bench, initialId) {
  let progress = readProgress();
  const asked = GUIDES.some((g) => g.id === initialId);
  if (asked) progress.guide = initialId;

  element.textContent = '';
  const head = make('div', { class: 'guide-head' }, element);
  const label = make('label', {}, head, 'Guide ');
  const select = make('select', { id: 'guide-select' }, label);
  select.appendChild(new Option('none (free use)', ''));
  for (const g of GUIDES) select.appendChild(new Option(g.title, g.id));
  const loadButton = make('button', { type: 'button', id: 'guide-load' }, head, 'Load circuit');
  const fold = make('button', { type: 'button', id: 'guide-fold' }, head, 'Hide');
  const reset = make('button', { type: 'button', id: 'guide-reset' }, head, 'Reset');
  reset.title = 'Forget which steps of all guides are done';
  const body = make('div', { class: 'guide-body' }, element);

  // Remember where the student is.
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(progress)); } catch { /* private window */ }
  }

  // The chosen guide, or undefined.
  function current() {
    return GUIDES.find((g) => g.id === progress.guide);
  }

  // Show the present step of the chosen guide.
  function render() {
    const guide = current();
    // the note of the example gives way to the guide
    document.body.classList.toggle('guided', Boolean(guide));
    select.value = guide ? guide.id : '';
    loadButton.hidden = !guide;
    fold.hidden = !guide;
    reset.hidden = !guide && !Object.keys(progress.done).length;
    body.textContent = '';
    if (!guide) {
      make('p', { class: 'dim' }, body, 'Choose a guide for step-by-step exercises with automatic checks.');
      return;
    }
    const done = new Set(progress.done[guide.id] || []);
    const at = Math.min(progress.at[guide.id] || 0, guide.steps.length - 1);
    const step = guide.steps[at];

    const nav = make('div', { class: 'guide-nav' }, body);
    const previous = make('button', { type: 'button', id: 'guide-prev' }, nav, '‹ Back');
    previous.disabled = at === 0;
    const dots = make('span', { class: 'guide-dots' }, nav);
    guide.steps.forEach((s, n) => {
      const dot = make('button', { type: 'button', 'aria-label': `Step ${n + 1}: ${s.title}${done.has(n) ? ', done' : ''}` }, dots, done.has(n) ? '✓' : String(n + 1));
      dot.classList.toggle('done', done.has(n));
      if (n === at) dot.setAttribute('aria-current', 'step');
      dot.addEventListener('click', () => go(n));
    });
    const next = make('button', { type: 'button', id: 'guide-next' }, nav, 'Next ›');
    next.disabled = at === guide.steps.length - 1;
    previous.addEventListener('click', () => go(at - 1));
    next.addEventListener('click', () => go(at + 1));
    make('span', { class: 'guide-count', role: 'status' }, nav, `${done.size} of ${guide.steps.length} done`);

    make('h2', {}, body, `${at + 1}. ${step.title}`);
    make('p', {}, body).innerHTML = step.goal;
    make('p', { class: 'dim' }, body).innerHTML = step.how;
    const bar = make('div', { class: 'guide-bar' }, body);
    let input = null;
    if (step.input) {
      const wrap = make('label', {}, bar, step.input + ' ');
      input = make('input', { type: 'text', inputmode: 'decimal', id: 'guide-input' }, wrap);
    }
    const checkButton = make('button', { type: 'button', id: 'guide-check' }, bar, 'Check');
    const out = make('span', { class: 'guide-out', role: 'status', id: 'guide-out' }, bar);
    if (done.has(at)) {
      out.textContent = '✓ Done.';
      out.className = 'guide-out ok';
    }

    // Run the step's check and say what it found.
    function run() {
      bench.flush();
      let result;
      const value = input ? parseEng(input.value.trim().replace('−', '-')) : undefined;
      if (input && Number.isNaN(value)) result = 'Enter your number first.';
      else result = step.check(bench, value);
      if (result === true) {
        done.add(at);
        progress.done[guide.id] = [...done];
        save();
        out.textContent = '✓ Done.';
        out.className = 'guide-out ok';
        const dot = dots.children[at];
        dot.textContent = '✓';
        dot.classList.add('done');
        nav.querySelector('.guide-count').textContent = `${done.size} of ${guide.steps.length} done`;
      } else {
        out.textContent = result;
        out.className = 'guide-out no';
      }
    }
    checkButton.addEventListener('click', run);
    if (input) input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') run(); });
  }

  // Move to a step of the chosen guide.
  function go(n) {
    progress.at[progress.guide] = n;
    save();
    render();
  }

  // Load the starting circuit of the chosen guide, if the student agrees.
  function loadStart() {
    const guide = current();
    if (guide) bench.load(guide.circuit, { bare: true });
  }

  select.addEventListener('change', () => {
    progress.guide = select.value;
    save();
    element.classList.remove('folded');
    fold.textContent = 'Hide';
    render();
    loadStart();
  });
  loadButton.addEventListener('click', loadStart);
  fold.addEventListener('click', () => {
    const folded = element.classList.toggle('folded');
    fold.textContent = folded ? 'Show' : 'Hide';
  });
  reset.addEventListener('click', () => {
    progress = { guide: progress.guide, at: {}, done: {} };
    save();
    render();
  });
  render();
  if (asked) {
    save();
    loadStart();
  }
}
