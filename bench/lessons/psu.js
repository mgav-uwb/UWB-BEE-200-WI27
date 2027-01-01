// B EE 200 virtual bench: step-by-step lessons for the DC power supply page (psu.html).
//
//   psuLessons(bench) -> the lessons array for createWalkthrough
//
// bench is what the page hands over:
//   psu                      the panel (createPsu)
//   setupKind()              'separate' (a load per channel) or 'dual' (the dual-supply load)
//   load(ch)                 { type, r } on channel index ch (0 CH1, 2 CH3)
//   dualR(i)                 resistance of R1 (i = 0) or R2 (i = 1) of the dual-supply load
//   jumper()                 true if the external jumper is fitted
//   result(ch)               { mode, v, i } of channel index ch
//   setSetup(kind), setLoad(ch, type, r), setDualR(i, r), setJumper(fitted)
//
// Steps read state only in done(); setup() and show() work the panel's own keys and knobs.

const COARSE = { v: 1, i: 0.1 };
const FINE = { v: 0.01, i: 0.001 };

// The selector of one knob, e.g. knobAt(0, 'v', 'coarse').
function knobAt(ch, quantity, grain) {
  return `[data-knob="ch${ch + 1}-${quantity}-${grain}"]`;
}

// The selector of a part of one channel: '.psu-volts', '.psu-amps' or '.psu-lamps'.
function part(ch, cls) {
  return `.psu-channel[data-ch="${ch + 1}"] ${cls}`;
}

// The selector of a panel key: 'independent', 'series', 'parallel', 'limit' or 'output'.
function keyAt(name) {
  return '.psu-k-' + name;
}

// Equal within half of the smallest knob step.
function near(value, wanted) {
  return Math.abs(value - wanted) < 5e-4;
}

// The first failed condition's sentence, or true when all hold.
function need(...conditions) {
  const failed = conditions.find(([ok]) => !ok);
  return failed ? failed[1] : true;
}

export function psuLessons(bench) {
  const psu = bench.psu;

  /* ───────── conditions, as [holds, sentence if it does not] ───────── */

  // CH1 or CH2 voltage setting.
  function volts(ch, wanted) {
    const now = psu.state().set[ch].v;
    return [near(now, wanted), `CH${ch + 1} is set to ${now.toFixed(2)} V, not ${wanted.toFixed(2)} V.`];
  }

  // CH1 or CH2 current knob setting.
  function amps(ch, wanted) {
    const now = psu.state().set[ch].i;
    return [near(now, wanted), `The CH${ch + 1} current knobs are at ${now.toFixed(3)} A, not ${wanted.toFixed(3)} A.`];
  }

  // The Output key.
  function output(on) {
    return [psu.state().output === on, on ? 'The output is off: press Output.' : 'The output is still on: press Output.'];
  }

  // The Limit key.
  function limitView(on) {
    return [psu.state().limitView === on, on ? 'The Limit key is not on: press Limit.' : 'The Limit key is still on: press Limit again.'];
  }

  // The tracking keys.
  function tracking(mode) {
    const names = { independent: 'Indep', series: 'Series', parallel: 'Parallel' };
    return [psu.state().tracking === mode, `Press ${names[mode]} under Tracking.`];
  }

  // A resistor of a given value on a channel with its own load.
  function resistor(ch, ohms) {
    const load = bench.load(ch);
    const name = 'CH' + (ch + 1);
    let problem = '';
    if (bench.setupKind() !== 'separate') problem = 'Choose "a separate load on each channel".';
    else if (load.type !== 'resistor') problem = `Choose "resistor" in the ${name} load list.`;
    else if (Math.abs(load.r - ohms) > ohms * 0.001) problem = `The ${name} resistor is ${load.r} Ω, not ${ohms} Ω: type ${ohms} in its number box.`;
    return [!problem, problem];
  }

  // Nothing connected to a channel.
  function open(ch) {
    return [bench.setupKind() === 'separate' && bench.load(ch).type === 'open', `Choose "open" in the CH${ch + 1} load list.`];
  }

  // One of the two resistors of the dual-supply load.
  function dualResistor(i, ohms) {
    return [Math.abs(bench.dualR(i) - ohms) <= ohms * 0.001, `R${i + 1} is ${bench.dualR(i)} Ω, not ${ohms} Ω.`];
  }

  // The dual-supply load selected.
  function dualLoad() {
    return [bench.setupKind() === 'dual', 'Choose "a dual-supply load on CH1 and CH2" under the panel.'];
  }

  // A typed number within a tolerance, once the state behind it is right.
  function reading(value, wanted, tolerance, hint, ...conditions) {
    return need(...conditions, [Math.abs(value - wanted) <= tolerance, hint]);
  }

  /* ───────── working the panel, for setup() and show() ───────── */

  // Press an arrow or page key on a knob a number of times.
  function pressKnob(selector, key, times) {
    const dial = document.querySelector(selector);
    for (let k = 0; k < times; k++) dial.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }

  // Turn one knob by a number of steps, up if positive.
  function turnKnob(selector, steps) {
    const size = Math.abs(steps);
    pressKnob(selector, steps > 0 ? 'PageUp' : 'PageDown', Math.floor(size / 10));
    pressKnob(selector, steps > 0 ? 'ArrowUp' : 'ArrowDown', size % 10);
  }

  // Bring a channel's voltage ('v') or current ('i') setting to a value, coarse knob first.
  function dialTo(ch, quantity, wanted) {
    const distance = wanted - psu.state().set[ch][quantity];
    // whole coarse steps toward the value; the small term absorbs rounding error
    turnKnob(knobAt(ch, quantity, 'coarse'), Math.trunc(distance / COARSE[quantity] + 1e-6 * Math.sign(distance)));
    turnKnob(knobAt(ch, quantity, 'fine'), Math.round((wanted - psu.state().set[ch][quantity]) / FINE[quantity]));
  }

  // Click a panel key.
  function press(name) {
    document.querySelector(keyAt(name)).click();
  }

  // Put the Output key in the wanted state.
  function setOutput(on) {
    if (psu.state().output !== on) press('output');
  }

  // The same for the Limit key.
  function setLimitView(on) {
    if (psu.state().limitView !== on) press('limit');
  }

  // A lesson's starting state: output off, independent channels, the given settings and loads.
  function prepare({ v1 = 0, i1 = 1, v2 = 0, i2 = 1, ch1 = ['open', 100], ch3 = ['open', 10], dual = [1000, 1000] } = {}) {
    setOutput(false);
    setLimitView(false);
    press('independent');
    dialTo(0, 'v', v1);
    dialTo(0, 'i', i1);
    dialTo(1, 'v', v2);
    dialTo(1, 'i', i2);
    bench.setSetup('separate');
    bench.setJumper(false);
    bench.setDualR(0, dual[0]);
    bench.setDualR(1, dual[1]);
    bench.setLoad(0, ...ch1);
    bench.setLoad(1, 'open', 100);
    bench.setLoad(2, ...ch3);
  }

  /* ───────── steps used by several lessons ───────── */

  // In these helpers each extra condition is a function, so that it is read when the step is checked.

  // Turn one voltage or current knob until the setting reads `wanted`.
  function knobStep(ch, quantity, grain, wanted, text, after, ...conditions) {
    const check = quantity === 'v' ? volts : amps;
    return {
      text, after,
      target: knobAt(ch, quantity, grain),
      done: () => need(...conditions.map((condition) => condition()), check(ch, wanted)),
      show: () => dialTo(ch, quantity, wanted),
    };
  }

  // Switch the outputs on or off.
  function outputStep(on, text, after, ...conditions) {
    return {
      text, after,
      target: keyAt('output'),
      done: () => need(...conditions.map((condition) => condition()), output(on)),
      show: () => setOutput(on),
    };
  }

  // Put the Limit key on or off.
  function limitStep(on, text, after, ...conditions) {
    return {
      text, after,
      target: keyAt('limit'),
      done: () => need(...conditions.map((condition) => condition()), limitView(on)),
      show: () => setLimitView(on),
    };
  }

  // Connect or change the resistor on CH1 (ch = 0) or CH3 (ch = 2).
  function loadStep(ch, ohms, text, after, ...conditions) {
    return {
      text, after,
      target: ['#type' + ch, '#res' + ch],
      done: () => need(...conditions.map((condition) => condition()), resistor(ch, ohms)),
      show: () => bench.setLoad(ch, 'resistor', ohms),
    };
  }

  /* ───────── the lessons ───────── */

  return [
    {
      id: 'voltage', title: 'Set a voltage and switch it on', time: 4,
      intro: '<p>Coarse and fine knobs, the Output key, and the difference between what is set and what is delivered. Loads are in ohms, Ω (capital omega); V is volts and A is amperes.</p>',
      setup: () => prepare(),
      steps: [
        knobStep(0, 'v', 'coarse', 7, '<p>Turn the CH1 <b>coarse voltage</b> knob up to <b>7.00 V</b>. Click its right half, drag it up, or focus it and press the up arrow.</p>',
          'Each coarse step is 1 V. The output is off, so the display shows the setting: nothing is on the posts yet.'),
        knobStep(0, 'v', 'fine', 7.35, '<p>Turn the CH1 <b>fine voltage</b> knob up to <b>7.35 V</b>. PageUp moves ten steps.</p>',
          'Each fine step is 10 millivolts (mV). Coarse gets close, fine finishes.'),
        {
          text: '<p>Read the lower (current) display of CH1 while the output is still off.</p>', input: 'Current display (A)',
          target: part(0, '.psu-amps'),
          done: (value) => reading(value, 1, 5e-4, 'Read the yellow CH1 display, in amperes.', output(false), amps(0, 1)),
          after: 'With the output off, the display shows the current <em>limit</em>, 1.000 A: the most this channel will deliver. It is not a current that is flowing.',
        },
        outputStep(true, '<p>Press <b>Output</b>.</p>',
          'The displays now show measured values: 7.35 V on the posts and 0.000 A. The green constant voltage (CV) lamp is lit: the channel is holding the set voltage.',
          () => volts(0, 7.35), () => open(0)),
        loadStep(0, 470, '<p>Connect a load: choose <b>resistor</b> for CH1 and type <b>470</b> Ω.</p>',
          'The current display reads 0.016 A, which is 7.35 V / 470 Ω. The voltage is still 7.35 V. You set the voltage; the load determines the current.',
          () => volts(0, 7.35), () => output(true)),
        outputStep(false, '<p>Press <b>Output</b> again to switch off.</p>',
          'The posts are dead and the displays are back to the settings, 7.35 V and 1.000 A. The knobs keep their positions.'),
      ],
      wrap: 'Set the voltage with the output off, switch on, and read the measured values. With the output off the displays show settings, with it on they show what is delivered.',
    },
    {
      id: 'limit', title: 'Set the current limit before connecting', time: 4,
      intro: '<p>The current limit protects the circuit: it caps what a wiring mistake can draw. Set it while nothing is connected.</p>',
      setup: () => prepare(),
      steps: [
        knobStep(0, 'v', 'coarse', 12, '<p>Set CH1 to <b>12.00 V</b> with the coarse voltage knob.</p>',
          'The voltage the circuit needs is set first. The output stays off.'),
        limitStep(true, '<p>Press the <b>Limit</b> key.</p>',
          'The current displays show the limits and stay that way even with the output on, so the setting can be checked at any time.'),
        knobStep(0, 'i', 'coarse', 0.1, '<p>Turn the CH1 <b>coarse current</b> knob down to <b>0.100 A</b>.</p>',
          'Each coarse step is 0.1 A, or 100 milliamperes (mA).', () => limitView(true)),
        knobStep(0, 'i', 'fine', 0.12, '<p>Turn the CH1 <b>fine current</b> knob up to <b>0.120 A</b>.</p>',
          'Each fine step is 1 mA. The limit is now 120 mA.', () => limitView(true)),
        limitStep(false, '<p>Press <b>Limit</b> again to leave the limit view.</p>',
          'With the output off, the displays still show the settings: 12.00 V and 0.120 A.',
          () => amps(0, 0.12)),
        loadStep(0, 220, '<p>Now connect the circuit: a <b>220</b> Ω resistor on CH1.</p>',
          'The circuit is connected with the voltage and the limit already set, and no power applied.',
          () => amps(0, 0.12), () => output(false)),
        outputStep(true, '<p>Press <b>Output</b>.</p>',
          'CV lamp, 12.00 V and 0.055 A. The load draws 55 mA, under the 120 mA limit, so the limit does nothing. Had the resistor been a short circuit, the current would have stopped at 0.120 A.',
          () => volts(0, 12), () => amps(0, 0.12), () => resistor(0, 220)),
        limitStep(true, '<p>Check the limit without switching off: press <b>Limit</b>.</p>',
          'The current display changes from 0.055 A (flowing) to 0.120 A (allowed).',
          () => output(true)),
      ],
      wrap: 'Order at the bench: output off, voltage, current limit, connect, output on.',
    },
    {
      id: 'crossover', title: 'Constant voltage and constant current', time: 5,
      intro: '<p>A channel holds either its set voltage, constant voltage (CV, green lamp), or its set current, constant current (CC, red lamp). The load decides which. CH1 starts at 15.00 V with a 0.060 A limit.</p>',
      setup: () => prepare({ v1: 15, i1: 0.06, ch1: ['resistor', 1000] }),
      steps: [
        outputStep(true, '<p>A 1000 Ω resistor is connected to CH1. Press <b>Output</b>.</p>',
          'CV: 15.00 V, 0.015 A. The resistor draws less than the 60 mA limit.',
          () => volts(0, 15), () => amps(0, 0.06), () => resistor(0, 1000)),
        loadStep(0, 500, '<p>Lower the CH1 resistor to <b>500</b> Ω.</p>',
          'The current doubled to 0.030 A and the voltage did not move. In CV the load sets the current.',
          () => output(true)),
        {
          text: '<p>Calculate the resistance at which this channel reaches its limit: 15 V and 60 mA.</p>', input: 'Resistance (Ω)',
          target: [part(0, '.psu-volts'), part(0, '.psu-amps')],
          done: (value) => reading(value, 250, 2.5, 'At the crossover both settings hold at once, so R = V / I.'),
          after: 'R = 15 V / 0.060 A = 250 Ω. Above 250 Ω the channel stays in CV; below it, it goes to CC.',
        },
        loadStep(0, 300, '<p>Set the resistor to <b>300</b> Ω, just above the crossover.</p>',
          'Still CV: 15.00 V and 0.050 A.', () => output(true)),
        loadStep(0, 150, '<p>Set the resistor to <b>150</b> Ω, below the crossover.</p>',
          'The red CC lamp lights. The current stops at 0.060 A and the voltage falls to 9.00 V, which is 0.060 A × 150 Ω.',
          () => output(true), () => amps(0, 0.06)),
        {
          text: '<p>Predict the voltage the channel will show with a 50 Ω resistor.</p>', input: 'Voltage (V)',
          target: part(0, '.psu-volts'),
          done: (value) => reading(value, 3, 0.03, 'In CC the current is the limit, so V = I R.'),
          after: 'V = 0.060 A × 50 Ω = 3.00 V.',
        },
        loadStep(0, 50, '<p>Set the resistor to <b>50</b> Ω and compare with your prediction.</p>',
          'CC: 3.00 V, 0.060 A. The operating point in the plot slid down the limit line. In CC the load sets the voltage.',
          () => output(true), () => amps(0, 0.06)),
      ],
      wrap: 'The crossover is at R = V<sub>set</sub> / I<sub>limit</sub>. A red lamp you did not ask for means the circuit draws more than expected: switch off and look for a wiring error.',
    },
    {
      id: 'source', title: 'Use the supply as a current source', time: 5,
      intro: '<p>Kept in constant current (CC) on purpose, a channel pushes the same current through different loads. The voltage setting becomes the ceiling, called the compliance voltage. Target: 25 mA, ceiling 20 V.</p>',
      setup: () => prepare(),
      steps: [
        knobStep(0, 'i', 'coarse', 0, '<p>Turn the CH1 <b>coarse current</b> knob all the way down, to <b>0.000 A</b>.</p>',
          'Starting from zero, the fine knob alone can reach the small current wanted.'),
        knobStep(0, 'i', 'fine', 0.025, '<p>Turn the CH1 <b>fine current</b> knob up to <b>0.025 A</b>.</p>',
          'The source current is 25 mA.'),
        knobStep(0, 'v', 'coarse', 20, '<p>Set the ceiling: turn the CH1 coarse voltage knob to <b>20.00 V</b>.</p>',
          'With nothing connected this is what would appear on the posts.', () => amps(0, 0.025)),
        loadStep(0, 100, '<p>Connect a <b>100</b> Ω resistor to CH1.</p>',
          'Nothing flows yet: the output is off.', () => amps(0, 0.025)),
        outputStep(true, '<p>Press <b>Output</b>.</p>',
          'Red CC lamp: 0.025 A and 2.50 V, which is 25 mA × 100 Ω.',
          () => volts(0, 20), () => amps(0, 0.025), () => resistor(0, 100)),
        loadStep(0, 470, '<p>Change the resistor to <b>470</b> Ω.</p>',
          'The current is still 0.025 A. The voltage rose to 11.75 V to keep it there.',
          () => output(true), () => amps(0, 0.025)),
        {
          text: '<p>Find the largest resistance that still receives the full 25 mA with a 20 V ceiling.</p>', input: 'Resistance (Ω)',
          target: [part(0, '.psu-volts'), part(0, '.psu-amps')],
          done: (value) => reading(value, 800, 8, 'The voltage needed is 25 mA × R, and it cannot exceed 20 V.'),
          after: 'R = 20 V / 0.025 A = 800 Ω. A larger resistor would need more than 20 V.',
        },
        loadStep(0, 1000, '<p>Change the resistor to <b>1000</b> Ω.</p>',
          'The lamp turns green: 20.00 V and only 0.020 A. Past the compliance voltage the channel is no longer a current source.',
          () => output(true), () => volts(0, 20)),
      ],
      wrap: 'For a current source, set the current, set a voltage ceiling safe for the load, and confirm the red lamp. A green lamp means the current is below the value you set.',
    },
    {
      id: 'series', title: 'Series tracking: positive and negative rails', time: 5,
      intro: '<p>Operational amplifier (op amp) circuits need a positive and a negative voltage measured from a shared 0 V, the common. Series tracking builds the pair from CH1 and CH2.</p>',
      setup: () => prepare({ v2: 3 }),
      steps: [
        {
          text: '<p>Press <b>Series</b> under Tracking, with the output off.</p>',
          target: keyAt('series'),
          done: () => need(output(false), tracking('series')),
          show: () => { setOutput(false); press('series'); },
          after: 'CH1 − is joined to CH2 + inside the supply (highlighted posts). CH2 was set to 3.00 V; it now follows CH1 and its own knobs do nothing.',
        },
        knobStep(0, 'v', 'coarse', 15, '<p>Turn the CH1 <b>coarse voltage</b> knob to <b>15.00 V</b>.</p>',
          'Both channels read 15.00 V: one knob sets both rails.', () => tracking('series')),
        {
          text: '<p>Under the panel, choose <b>a dual-supply load on CH1 and CH2</b>.</p>',
          target: () => document.querySelector('input[name=setup][value=dual]').parentElement,
          done: () => need(tracking('series'), dualLoad()),
          show: () => bench.setSetup('dual'),
          after: 'R1 is between +V and common, R2 between common and −V.',
        },
        {
          text: '<p>Make the two rails unequally loaded: set <b>R2</b> to <b>330</b> Ω.</p>',
          target: '#dualRes1',
          done: () => need(dualLoad(), dualResistor(0, 1000), dualResistor(1, 330)),
          show: () => { bench.setDualR(0, 1000); bench.setDualR(1, 330); },
          after: 'R1 stays at 1000 Ω.',
        },
        outputStep(true, '<p>Press <b>Output</b>.</p>',
          'Both channels are in CV at 15.00 V. CH1 delivers 0.015 A and CH2 delivers 0.045 A: equal voltages, independent currents.',
          () => tracking('series'), () => volts(0, 15), () => dualLoad(), () => dualResistor(1, 330)),
        {
          text: '<p>From the two current displays, find the current in the lead from the common to the two resistors.</p>', input: 'Current (A)',
          target: [part(0, '.psu-amps'), part(1, '.psu-amps')],
          done: (value) => reading(Math.abs(value), 0.03, 0.001, 'Apply Kirchhoff\'s current law (KCL) at the common node.', output(true)),
          after: 'The common lead carries the difference, 0.045 A − 0.015 A = 0.030 A. With equal loads it would carry nothing.',
        },
        {
          text: '<p>Find the voltage measured from CH2 − to CH1 +.</p>', input: 'Voltage (V)',
          target: ['[data-control="posts-ch1"]', '[data-control="posts-ch2"]'],
          done: (value) => reading(value, 30, 0.05, 'The two 15 V sources are in series.', output(true)),
          after: '30.00 V. Measured from the common, the same posts are +15 V and −15 V.',
        },
      ],
      wrap: 'Series tracking gives +V at CH1 +, 0 V at the joined pair and −V at CH2 −. The circuit\'s ground goes to the joined pair.',
    },
    {
      id: 'parallel', title: 'Parallel tracking: more current', time: 5,
      intro: '<p>One channel delivers at most 3 A. A 1.5 Ω load at 6 V needs 4 A. Parallel tracking combines CH1 and CH2.</p>',
      setup: () => prepare(),
      steps: [
        knobStep(0, 'v', 'coarse', 6, '<p>Set CH1 to <b>6.00 V</b>.</p>', 'The voltage the load needs.'),
        knobStep(0, 'i', 'coarse', 3, '<p>Turn the CH1 coarse current knob up to <b>3.000 A</b>, its end stop.</p>',
          'This is all that one channel can give.'),
        loadStep(0, 1.5, '<p>Connect a <b>1.5</b> Ω resistor to CH1.</p>', 'At 6 V it would draw 6 V / 1.5 Ω = 4 A.'),
        outputStep(true, '<p>Press <b>Output</b> and watch the lamps.</p>',
          'Red CC lamp: 3.000 A and only 4.50 V. One channel is not enough.',
          () => volts(0, 6), () => amps(0, 3), () => resistor(0, 1.5)),
        outputStep(false, '<p>Press <b>Output</b> to switch off before changing the tracking mode.</p>',
          'Change how the channels are joined with no power on the posts.'),
        {
          text: '<p>Press <b>Parallel</b>.</p>',
          target: keyAt('parallel'),
          done: () => need(output(false), tracking('parallel')),
          show: () => { setOutput(false); press('parallel'); },
          after: 'CH2 is joined across CH1 and its displays show dashes. CH1 now shows a 6.000 A limit: each channel\'s 3 A, added. The load stays on the CH1 posts.',
        },
        outputStep(true, '<p>Press <b>Output</b>.</p>',
          'CV: 6.00 V and 4.000 A. The load has the current it needs.',
          () => tracking('parallel'), () => volts(0, 6), () => amps(0, 3), () => resistor(0, 1.5)),
        knobStep(0, 'i', 'coarse', 1.5, '<p>Turn the CH1 coarse current knob down to <b>1.500 A</b> and watch the display.</p>',
          'CC again: 3.000 A and 4.50 V. In parallel the knob sets each channel\'s share, so the combined limit is twice the knob setting, 3.000 A.',
          () => tracking('parallel'), () => output(true)),
      ],
      wrap: 'In parallel tracking the voltage is set once, the current limit is doubled, and the load connects to CH1. Set the current knobs to half the total limit you want.',
    },
    {
      id: 'fixed', title: 'The fixed 5 V output', time: 4,
      intro: '<p>CH3 is a fixed 5 V, 3 A output for logic circuits. It has no knobs and no displays, only an overload lamp. Its readings here come from the table under the schematic.</p>',
      setup: () => prepare(),
      steps: [
        loadStep(2, 10, '<p>Connect a <b>10</b> Ω resistor to CH3.</p>', 'The output is off, so the table shows CH3 as off.'),
        outputStep(true, '<p>Press <b>Output</b>.</p>',
          'The table shows CH3 in CV at 5.00 V and 0.500 A. One Output key switches all three outputs.',
          () => resistor(2, 10)),
        {
          text: '<p>Calculate the smallest resistance CH3 can hold at 5 V with 3 A available.</p>', input: 'Resistance (Ω)',
          target: '[data-control="ch3"]',
          done: (value) => reading(value, 5 / 3, 0.02, 'R = V / I, with the fixed voltage and the rated current.'),
          after: '5 V / 3 A = 1.67 Ω. Below this the output is overloaded.',
        },
        loadStep(2, 1.2, '<p>Set the CH3 resistor to <b>1.2</b> Ω.</p>',
          'The red Overload lamp lights. The current is held at 3.000 A and the voltage sags to 3.60 V.',
          () => output(true)),
        loadStep(2, 2, '<p>Set the CH3 resistor to <b>2</b> Ω.</p>',
          'The lamp goes out: 5.00 V and 2.500 A, back inside the rating.', () => output(true)),
        knobStep(0, 'v', 'coarse', 9, '<p>Turn the CH1 coarse voltage knob to <b>9.00 V</b> and watch the CH3 row of the table.</p>',
          'CH3 stays at 5.00 V. The knobs and tracking keys act on CH1 and CH2 only.', () => output(true)),
        outputStep(false, '<p>Press <b>Output</b> to switch off.</p>', 'All three outputs are off.'),
      ],
      wrap: 'CH3 has a fixed voltage and a fixed limit that you cannot lower, so check a 5 V circuit for shorts before switching on, and watch the overload lamp.',
    },
    {
      id: 'floating', title: 'Floating outputs and the GND post', time: 5,
      intro: '<p>No output post is connected to earth or to another output until you connect it. Two independent channels, set to different voltages, show what that means.</p>',
      setup: () => prepare(),
      steps: [
        knobStep(0, 'v', 'coarse', 9, '<p>Set CH1 to <b>9.00 V</b>.</p>', 'The channels are independent, so CH2 did not change.'),
        knobStep(1, 'v', 'coarse', 6, '<p>Set CH2 to <b>6.00 V</b> with its own coarse knob.</p>', 'Two separate sources, 9 V and 6 V.'),
        {
          text: '<p>Under the panel, choose <b>a dual-supply load on CH1 and CH2</b>.</p>',
          target: () => document.querySelector('input[name=setup][value=dual]').parentElement,
          done: () => need(tracking('independent'), dualLoad()),
          show: () => bench.setSetup('dual'),
          after: 'Each resistor has one end on its own channel. Their other ends share a common node, which CH1 − reaches but CH2 + does not.',
        },
        outputStep(true, '<p>Press <b>Output</b>.</p>',
          'Both channels show their voltage but 0.000 A. The channels float: nothing ties CH2 to CH1, so no current has a complete path.',
          () => dualLoad(), () => volts(0, 9), () => volts(1, 6), () => [!bench.jumper(), 'Remove the external jumper first.']),
        {
          text: '<p>Fit the <b>external jumper</b> from CH1 − to CH2 +.</p>',
          target: () => document.getElementById('jumper').parentElement,
          done: () => need(dualLoad(), output(true), [bench.jumper(), 'Tick the external jumper box.']),
          show: () => { bench.setSetup('dual'); setOutput(true); bench.setJumper(true); },
          after: 'Current flows: 0.009 A from CH1 and 0.006 A from CH2. The jumper made the common terminal, and the rails are now +9 V and −6 V, set independently.',
        },
        {
          text: '<p>Find the voltage from CH2 − to CH1 + with the jumper fitted.</p>', input: 'Voltage (V)',
          target: ['[data-control="posts-ch1"]', '[data-control="posts-ch2"]'],
          done: (value) => reading(value, 15, 0.05, 'Floating sources joined end to end add.', [bench.jumper(), 'Fit the jumper again.']),
          after: '9 V + 6 V = 15 V. A floating source can be stacked on another or placed with either post at 0 V.',
        },
        {
          text: '<p>Look at the green <b>GND</b> (ground) post. Count the output posts that are connected to it inside the supply.</p>', input: 'Number of posts',
          target: '[data-control="post-gnd"]',
          done: (value) => reading(value, 0, 0, 'Read the note under the posts.'),
          after: 'None. GND is the earth conductor of the mains plug and the metal case. An output is earth-referenced only if you run a wire from one of its posts to GND.',
        },
        outputStep(false, '<p>Press <b>Output</b> to switch off.</p>', 'Switch off before removing the jumper or any lead.'),
      ],
      wrap: 'The outputs float. You choose which node of your circuit is common, and whether it is also connected to earth.',
    },
  ];
}
