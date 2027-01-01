// B EE 200 virtual bench: step-by-step lessons for the oscilloscope page (bench/scope.html),
// played by walkthrough.js.
//
//   scopeLessons({ scope, siggen, setup, setProbe }) -> lessons for createWalkthrough
//     scope, siggen   the two panels on the page
//     setup           the page's helper: setup({ ch1, ch2, view, probe1 }) starts from known settings
//     setProbe        setProbe(k, 1 | 10) moves the switch on probe k
//
// done() only reads the panels. show() uses the same controls a student would, or configure().

const SQRT2 = Math.SQRT2;

// True when `value` is within `percent` of `truth`.
function near(value, truth, percent) {
  return Math.abs(value - truth) <= Math.abs(truth) * percent / 100;
}

// True when a typed reading matches `truth`, given in a unit worth `unit` base units. A reading typed
// with its unit ("2.5 ms") arrives in base units and is accepted too.
function matches(value, truth, percent, unit = 1) {
  return near(value, truth, percent) || (unit !== 1 && near(value, truth * unit, percent));
}

// "200 µs", "500 mV": a setting for the text of a message.
function short(value, unit) {
  const prefixes = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n']];
  const [size, prefix] = prefixes.find(([s]) => Math.abs(value) >= s * 0.999) || [1, ''];
  return `${Number((value / size).toPrecision(3))} ${prefix}${unit}`;
}

/* ───────── controls on the panels ───────── */

// A scope control by its data-control name.
function control(name) {
  return document.querySelector(`.sc-case [data-control="${name}"]`);
}

// The soft key that now carries `label`, or null when its menu is not open.
function softKey(label) {
  const keys = [...document.querySelectorAll('.sc-case .pk-soft')];
  return keys.find((key) => key.getAttribute('aria-label').includes(`: ${label} `)) || null;
}

// The value shown beside the soft key `label`, or '' when its menu is not open.
function softValue(label) {
  const key = softKey(label);
  return key ? key.getAttribute('aria-label').split(`: ${label} `)[1] : '';
}

// A step target: the soft key `label`, or the key that opens its menu while it is closed.
function softTarget(label, menu) {
  return () => softKey(label) || control(menu);
}

// Press a scope key.
function press(name) {
  control(name).click();
}

// Send `count` arrow presses to a scope knob: positive is clockwise.
function turn(name, count) {
  const key = count > 0 ? 'ArrowUp' : 'ArrowDown';
  for (let i = 0; i < Math.abs(count); i++) {
    control(name).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }
}

// Push a scope knob.
function push(name) {
  control(name).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
}

/* ───────── the lessons ───────── */

export function scopeLessons({ scope, siggen, setup, setProbe }) {
  // The settings and readings of the scope.
  const now = () => scope.state();
  // The waveform generator channel k is set to.
  const wave = (k = 0) => siggen.outputs()[k].wave;

  // Open a scope menu if it is not the one showing.
  function openMenu(menu, key = menu) {
    if (now().menu !== menu) press(key);
  }

  // Press the soft key `label` of a menu until `reached()` is true.
  function pressSoft(menu, label, reached, key = menu) {
    openMenu(menu, key);
    for (let i = 0; i < 10 && !reached(); i++) softKey(label).click();
  }

  // Turn the Time/div knob until the time base is `tdiv`. Unlike configure(), this keeps a stopped record.
  function turnTime(tdiv) {
    for (let i = 0; i < 40 && !near(now().tdiv, tdiv, 1); i++) turn('tdiv', now().tdiv > tdiv ? 1 : -1);
  }

  // The box around the screen. As it gets its ring, on a narrow window it is scrolled sideways to the
  // side that holds the reading; while ringed it is left where the student puts it.
  function screenBox(side) {
    const box = control('screen').closest('.sc-scroll');
    if (!box.classList.contains('wt-ring')) box.scrollLeft = side === 'right' ? box.scrollWidth : 0;
    return box;
  }

  // A typed-reading step on the screen.
  function reading(text, input, check, after, side = 'left') {
    return { text, input, target: () => screenBox(side), done: check, after };
  }

  // A step that sets the time per division.
  function timeStep(text, tdiv, after) {
    return {
      text, after,
      target: () => control('tdiv'),
      done: () => (near(now().tdiv, tdiv, 1) ? true : `The time base is ${short(now().tdiv, 's')} per division; set ${short(tdiv, 's')}.`),
      show: () => turnTime(tdiv),
    };
  }

  /* ── 1: reading the screen ── */

  const screenLesson = {
    id: 'screen', title: 'Reading the screen', time: 6,
    intro: '<p>The screen is a graph of voltage (up) against time (across), drawn on a grid of 10 by 8 squares called divisions. The numbers around the edge give the size of one division.</p>',
    setup: () => setup({ ch1: { freq: 1250, vpp: 3 }, view: { tdiv: 2e-4, menu: null, ch: [{ vdiv: 0.5 }] } }),
    steps: [
      reading('<p>The number after <b>M</b> (main time base) at the top of the screen is the time of one horizontal division. Enter it in µs (microseconds).</p>', 'Time per division (µs)',
        (value) => (matches(value, now().tdiv * 1e6, 1, 1e-6) ? true : 'Read the number after M at the top left of the screen.'),
        '<p>Each square is 200 µs wide, so the 10 squares across the screen cover 2 ms (milliseconds).</p>'),
      reading('<p>The number beside the <b>CH1</b> (channel 1) tag under the grid is the voltage of one vertical division. Enter it in mV (millivolts).</p>', 'Volts per division (mV)',
        (value) => (matches(value, now().ch[0].vdiv * 1000, 1, 1e-3) ? true : 'Read the number to the right of the CH1 tag at the bottom left.'),
        '<p>Each square is 500 mV tall, so the 8 squares from bottom to top cover 4 V (volts).</p>'),
      reading('<p>Count the vertical divisions from the bottom of the wave (the trough) to its top (the crest). The small ticks on the center line are fifths of a division.</p>', 'Divisions, trough to crest',
        (value) => (Math.abs(value - wave().vpp / now().ch[0].vdiv) <= 0.25 ? true : 'Count the squares between the lowest and the highest point of the trace.'),
        '<p>The crest is 3 divisions above the center line and the trough is 3 divisions below it.</p>'),
      reading('<p>Multiply the divisions by the volts per division to get the peak-to-peak voltage (V<sub>pp</sub>), crest minus trough.</p>', 'Vpp (V)',
        (value) => (matches(value, wave().vpp, 3) ? true : 'Vpp = divisions from trough to crest × volts per division.'),
        '<p>6 divisions × 500 mV per division = 3.00 V. Every voltage on the screen is read this way.</p>'),
      reading('<p>Now read across. Count the horizontal divisions of one full cycle, for example from one upward crossing of the center line to the next.</p>', 'Divisions in one cycle',
        (value) => (Math.abs(value - 1 / wave().freq / now().tdiv) <= 0.25 ? true : 'Count from an upward crossing of the center line to the next upward crossing.'),
        '<p>One cycle fills 4 divisions.</p>'),
      reading('<p>Multiply by the time per division to get the period (the time of one cycle) in µs.</p>', 'Period (µs)',
        (value) => (matches(value, 1e6 / wave().freq, 3, 1e-6) ? true : 'Period = divisions in one cycle × time per division.'),
        '<p>4 divisions × 200 µs per division = 800 µs.</p>'),
    ],
    wrap: 'Every reading from the screen is a count of divisions multiplied by the size of one division: volts per division vertically, time per division horizontally.',
  };

  /* ── 2: vertical controls ── */

  // The step of lesson 2 that asks for a tall trace that still fits.
  function fits() {
    const c = now().ch[0];
    if (c.clipped) return 'The trace is clipped: turn Volts/div counterclockwise.';
    return c.divisions >= 4 ? true : `The trace is ${c.divisions.toFixed(1)} divisions tall; make it at least 4.`;
  }

  const verticalLesson = {
    id: 'vertical', title: 'Volts per division and vertical position', time: 6,
    intro: '<p>A 200 Hz (hertz) triangle wave that is too small to read. Volts/div sets how tall the trace is, Position sets where it sits, and neither changes the signal.</p>',
    setup: () => setup({ ch1: { kind: 'ramp', symmetry: 50, freq: 200, vpp: 1 }, view: { menu: null, ch: [{ vdiv: 2 }] } }),
    steps: [
      {
        text: '<p>Turn the CH1 <b>Volts/div</b> knob clockwise until the trace is at least 4 divisions tall. Click the right half of the knob, or use the arrow keys.</p>',
        target: () => control('vdiv1'), done: fits,
        show: () => scope.configure({ ch: [{ vdiv: 0.2 }] }),
        after: '<p>Fewer volts per division make a taller trace. At 200 mV per division the 1 V<sub>pp</sub> (volts peak-to-peak) wave is 5 divisions tall, which gives the finest reading that still fits.</p>',
      },
      {
        text: '<p>Turn <b>Volts/div</b> one more click clockwise.</p>',
        target: () => control('vdiv1'),
        done: () => (now().ch[0].clipped ? true : 'The trace still fits on the screen. Turn Volts/div clockwise.'),
        show: () => scope.configure({ ch: [{ vdiv: 0.1 }] }),
        after: '<p>The crests and troughs are cut off flat: the wave needs 10 divisions and the screen has 8. This is clipping. The flat parts are a limit of the scope setting, not of the signal, and amplitude readings taken from them are wrong.</p>',
      },
      {
        text: '<p>Turn <b>Volts/div</b> counterclockwise until the whole wave is visible again.</p>',
        target: () => control('vdiv1'), done: fits,
        show: () => scope.configure({ ch: [{ vdiv: 0.2 }] }),
        after: '<p>Largest trace that does not clip: this is the setting to aim for before any voltage reading.</p>',
      },
      {
        text: '<p>Turn the CH1 <b>Position</b> knob (above Volts/div) until the trace has moved up 1 division.</p>',
        target: () => control('pos1'),
        done: () => (near(now().ch[0].pos, 1, 10) ? true : `The trace is ${now().ch[0].pos.toFixed(1)} divisions above center; move it to 1.0.`),
        show: () => scope.configure({ ch: [{ pos: 1 }] }),
        after: '<p>The arrow marked 1 at the left edge moved with the trace. It is the ground marker: the height of 0 V for channel 1. Voltages are measured from this marker, not from the center of the screen.</p>',
      },
      reading('<p>Read the peak-to-peak voltage of the wave in volts: divisions from trough to crest × volts per division.</p>', 'Vpp (V)',
        (value) => (matches(value, wave().vpp, 4) ? true : 'Count the divisions from trough to crest and multiply by the CH1 scale under the grid.'),
        '<p>5 divisions × 200 mV = 1.00 V. Moving the trace did not change it.</p>'),
      {
        text: '<p>Push the center of the CH1 <b>Position</b> knob (or press Enter with the knob focused).</p>',
        target: () => control('pos1'),
        done: () => (Math.abs(now().ch[0].pos) < 0.01 ? true : 'The position is not zero yet: push the center of the Position knob.'),
        show: () => push('pos1'),
        after: '<p>The ground marker is back on the center line.</p>',
      },
    ],
    wrap: 'Set Volts/div for the tallest trace that does not clip, use Position to place it, and measure voltage from the ground marker.',
  };

  /* ── 3: horizontal controls ── */

  const horizontalLesson = {
    id: 'horizontal', title: 'Time per division, period and frequency', time: 6,
    intro: '<p>A square wave of unknown period. The horizontal controls choose how much time the screen shows and which part of it.</p>',
    setup: () => setup({ ch1: { kind: 'square', freq: 400, vpp: 2 }, view: { tdiv: 5e-5, menu: null, ch: [{ vdiv: 0.5 }] } }),
    steps: [
      timeStep('<p>The screen shows only one edge of the wave. Turn <b>Time/div</b> (horizontal block) counterclockwise to 500 µs (microseconds) per division.</p>', 5e-4,
        '<p>More time per division fits more signal on the screen: 10 divisions × 500 µs = 5 ms (milliseconds), which holds two cycles.</p>'),
      reading('<p>Read the period, the time from one rising edge to the next, in ms.</p>', 'Period (ms)',
        (value) => (matches(value, 1000 / wave().freq, 3, 1e-3) ? true : 'Count the divisions between two rising edges and multiply by 500 µs.'),
        '<p>5 divisions × 500 µs = 2.50 ms.</p>'),
      reading('<p>Convert the period T to frequency, f = 1/T, in Hz (hertz, cycles per second).</p>', 'Frequency (Hz)',
        (value) => (matches(value, wave().freq, 3) ? true : 'f = 1/T, with T in seconds.'),
        '<p>1 / 0.0025 s = 400 Hz.</p>'),
      timeStep('<p>Turn <b>Time/div</b> counterclockwise to 2 ms per division.</p>', 2e-3,
        '<p>The screen now spans 20 ms, or 8 cycles. Many cycles show whether the signal is steady, but each one is narrow: a period read here is coarser than one read with two or three cycles on the screen.</p>'),
      {
        text: '<p>Turn the horizontal <b>Position</b> knob counterclockwise until the orange trigger marker at the top has moved 2 divisions left of center.</p>',
        target: () => control('hpos'),
        done: () => {
          const divisions = now().hpos / now().tdiv;
          return Math.abs(divisions - 2) <= 0.25 ? true : `The trigger marker is ${Math.abs(divisions).toFixed(1)} divisions ${divisions < 0 ? 'right' : 'left'} of center; move it 2 divisions left.`;
        },
        show: () => scope.configure({ hpos: 2 * now().tdiv }),
        after: '<p>The wave slid left with the marker, and more of what happens after the trigger is visible. Pos at the top of the screen gives the time of the screen center, measured from the trigger.</p>',
      },
      {
        text: '<p>Push the center of the horizontal <b>Position</b> knob.</p>',
        target: () => control('hpos'),
        done: () => (Math.abs(now().hpos) < now().tdiv / 20 ? true : 'Pos is not zero yet: push the center of the horizontal Position knob.'),
        show: () => push('hpos'),
        after: '<p>The trigger point is back at the center of the screen, Pos 0 s.</p>',
      },
    ],
    wrap: 'Set Time/div so that two to five cycles fill the screen, read the period in divisions, and take the reciprocal for the frequency.',
  };

  /* ── 4: the trigger ── */

  const triggerLesson = {
    id: 'trigger', title: 'The trigger', time: 8,
    intro: '<p>The scope redraws the screen many times a second. The trigger starts each drawing at the same point of the wave, so successive drawings lie on top of each other. CH1 (channel 1) and CH2 (channel 2) carry sines of different frequencies.</p>',
    setup: () => setup({
      ch1: { freq: 2000, vpp: 1 }, ch2: { freq: 1300, vpp: 1, phaseDeg: 0 },
      view: { tdiv: 2e-4, menu: null, ch: [{ vdiv: 0.5, pos: 1.5 }, { on: true, vdiv: 0.5, pos: -2 }] },
    }),
    steps: [
      {
        text: '<p>Press the <b>Menu</b> key in the Trigger block.</p>',
        target: () => control('trigger-menu'),
        done: () => (now().menu === 'trigger' ? true : 'The trigger menu is not open.'),
        show: () => openMenu('trigger', 'trigger-menu'),
        after: '<p>The menu shows the source (CH1), the slope (Rising) and the mode (Auto). The yellow trace stands still: each drawing starts where CH1 rises through the trigger level, marked by the arrow at the right edge. The blue trace has another frequency and jumps about.</p>',
      },
      {
        text: '<p>Turn the trigger <b>Level</b> knob clockwise until the level is above the crest of CH1, 0.5 V (volts). Page Up turns ten clicks at a time.</p>',
        target: () => control('level'),
        done: () => (now().trigger.level > wave().vpp / 2 + wave().offset && now().status === 'Auto' ? true : `The level is ${short(now().trigger.level, 'V')}; raise it above 500 mV.`),
        show: () => scope.configure({ trigger: { level: 0.75 } }),
        after: '<p>CH1 never reaches the level, so there is no trigger. In Auto mode the scope draws anyway, starting at an arbitrary point each time: the trace rolls or jumps, and the status reads Auto instead of Trig\'d (triggered).</p>',
      },
      {
        text: '<p>Press the soft key beside <b>Mode</b> so that it reads Normal.</p>',
        target: softTarget('Mode', 'trigger-menu'),
        done: () => (now().mode === 'normal' && now().status === 'Wait' ? true : 'The mode is not Normal yet. Open the trigger menu if it is closed, then press the Mode soft key.'),
        show: () => pressSoft('trigger', 'Mode', () => now().mode === 'normal', 'trigger-menu'),
        after: '<p>Normal mode draws only when a trigger occurs. The status reads Wait and the screen keeps the last drawing, so an old trace can look like a live one: check the status.</p>',
      },
      {
        text: '<p>Press the <b>50%</b> key in the Trigger block.</p>',
        target: () => control('half'),
        done: () => (now().status === "Trig'd" && Math.abs(now().trigger.level) < wave().vpp / 2 ? true : 'The level is still outside the waveform. Press 50%.'),
        show: () => press('half'),
        after: '<p>50% puts the level halfway between the crest and trough of the source. The level is inside the waveform again, and the status returns to Trig\'d.</p>',
      },
      {
        text: '<p>Press the soft key beside <b>Slope</b>.</p>',
        target: softTarget('Slope', 'trigger-menu'),
        done: () => (!now().trigger.rising ? true : 'The slope is still Rising.'),
        show: () => pressSoft('trigger', 'Slope', () => !now().trigger.rising, 'trigger-menu'),
        after: '<p>The drawing now starts where CH1 falls through the level, so the sine at the center of the screen goes down instead of up. The signal itself is unchanged.</p>',
      },
      {
        text: '<p>Press the soft key beside <b>Source</b> so that it reads CH2.</p>',
        target: softTarget('Source', 'trigger-menu'),
        done: () => (now().trigger.source === 1 ? true : 'The trigger source is still CH1.'),
        show: () => pressSoft('trigger', 'Source', () => now().trigger.source === 1, 'trigger-menu'),
        after: '<p>Now the blue trace (CH2) stands still and the yellow one jumps: the drawing is synchronized to the source only. A signal with an unrelated frequency cannot be steady at the same time.</p>',
      },
      {
        text: '<p>Press the <b>Source</b> soft key again to return to CH1.</p>',
        target: softTarget('Source', 'trigger-menu'),
        done: () => (now().trigger.source === 0 ? true : 'The trigger source is still CH2.'),
        show: () => pressSoft('trigger', 'Source', () => now().trigger.source === 0, 'trigger-menu'),
        after: '<p>CH1 is steady again.</p>',
      },
    ],
    wrap: 'For a steady trace, trigger on the signal you are measuring with the level inside its range. Auto always draws, Normal draws only on a trigger, and Single (lesson 10) draws once.',
  };

  /* ── 5: input coupling ── */

  const couplingLesson = {
    id: 'coupling', title: 'Coupling: DC, AC and GND', time: 8,
    intro: '<p>A small 500 Hz (hertz) sine sits on a constant voltage, its offset. Input coupling selects what reaches the screen: DC (direct current) the whole signal, AC (alternating current) only the changing part, GND (ground) 0 V.</p>',
    setup: () => setup({ ch1: { freq: 500, vpp: 0.4, offset: 1.5 }, view: { tdiv: 5e-4, menu: null, ch: [{ vdiv: 1 }], trigger: { level: 1.5 } } }),
    steps: [
      reading('<p>With DC coupling, read how far the middle of the sine is above the ground marker (the arrow marked 1 at the left), in volts.</p>', 'Offset (V)',
        (value) => (matches(value, wave().offset, 7) ? true : 'Count divisions from the ground marker to the middle of the sine; one division is 1 V.'),
        '<p>1.5 divisions × 1 V = 1.5 V. This constant part is the offset, or DC level. The sine on it is only 0.4 division tall.</p>'),
      {
        text: '<p>To enlarge the sine, turn the CH1 <b>Volts/div</b> knob clockwise to 200 mV (millivolts) per division.</p>',
        target: () => control('vdiv1'),
        done: () => (near(now().ch[0].vdiv, 0.2, 1) && now().ch[0].clipped ? true : `The scale is ${short(now().ch[0].vdiv, 'V')} per division; set 200 mV.`),
        show: () => scope.configure({ ch: [{ vdiv: 0.2 }] }),
        after: '<p>The trace has left the screen. At 200 mV per division the 1.5 V offset is 7.5 divisions, and only 4 are available above the center. With DC coupling the offset limits how far the sine can be enlarged.</p>',
      },
      {
        text: '<p>Press the <b>CH1</b> key to open the channel 1 menu.</p>',
        target: () => control('ch1'),
        done: () => (now().menu === 'ch1' ? true : 'The CH1 menu is not open.'),
        show: () => openMenu('ch1'),
        after: '<p>The soft keys beside the screen now set coupling, probe, bandwidth limit and invert for channel 1.</p>',
      },
      {
        text: '<p>Press the soft key beside <b>Coupling</b> so that it reads AC.</p>',
        target: softTarget('Coupling', 'ch1'),
        done: () => (now().ch[0].coupling === 'AC' ? true : `Coupling is ${now().ch[0].coupling}; set AC.`),
        show: () => pressSoft('ch1', 'Coupling', () => now().ch[0].coupling === 'AC'),
        after: '<p>AC coupling puts a capacitor in series with the input. It blocks the constant 1.5 V, so the sine is now centered on the ground marker. It rolls, because the trigger level is still at 1.5 V.</p>',
      },
      {
        text: '<p>Press the <b>50%</b> key in the Trigger block.</p>',
        target: () => control('half'),
        done: () => (now().status === "Trig'd" && Math.abs(now().trigger.level) < wave().vpp / 2 ? true : 'The trigger level is still outside the AC-coupled sine. Press 50%.'),
        show: () => press('half'),
        after: '<p>The level moved to the middle of what the scope now sees, about 0 V, and the sine stands still.</p>',
      },
      {
        text: '<p>Turn <b>Volts/div</b> clockwise to 100 mV per division.</p>',
        target: () => control('vdiv1'),
        done: () => (near(now().ch[0].vdiv, 0.1, 1) ? true : `The scale is ${short(now().ch[0].vdiv, 'V')} per division; set 100 mV.`),
        show: () => scope.configure({ ch: [{ vdiv: 0.1 }] }),
        after: '<p>The sine is 4 divisions tall, so its peak-to-peak value is 4 × 100 mV = 400 mV. The DC level can no longer be read from this screen.</p>',
      },
      {
        text: '<p>Press the <b>Coupling</b> soft key so that it reads GND.</p>',
        target: softTarget('Coupling', 'ch1'),
        done: () => (now().ch[0].coupling === 'GND' ? true : `Coupling is ${now().ch[0].coupling}; set GND.`),
        show: () => pressSoft('ch1', 'Coupling', () => now().ch[0].coupling === 'GND'),
        after: '<p>GND disconnects the signal and draws 0 V: a flat line that shows where ground is. Use it to set the ground position before a DC reading.</p>',
      },
      {
        text: '<p>Press the <b>Coupling</b> soft key once more to return to DC.</p>',
        target: softTarget('Coupling', 'ch1'),
        done: () => (now().ch[0].coupling === 'DC' ? true : `Coupling is ${now().ch[0].coupling}; set DC.`),
        show: () => pressSoft('ch1', 'Coupling', () => now().ch[0].coupling === 'DC'),
        after: '<p>The offset is back, off the top of the screen at this scale.</p>',
      },
    ],
    wrap: 'Use DC coupling by default, since it shows the true voltage. Use AC coupling to enlarge a small variation on a large constant level, and return to DC afterwards.',
  };

  /* ── 6: probes ── */

  // A step that moves the switch on the CH1 probe.
  function switchStep(factor, text, after) {
    return {
      text, after,
      target: `[data-probe="0-${factor}"]`,
      done: () => (now().ch[0].physical === factor ? true : `The switch on the probe is at ${now().ch[0].physical}×.`),
      show: () => setProbe(0, factor),
    };
  }

  // A step that sets the probe factor in the CH1 menu.
  function menuProbeStep(factor, text, after) {
    return {
      text, after,
      target: softTarget('Probe', 'ch1'),
      done: () => (now().ch[0].probe === factor ? true : `The CH1 menu says ${now().ch[0].probe}×; set ${factor}×.`),
      show: () => pressSoft('ch1', 'Probe', () => now().ch[0].probe === factor),
    };
  }

  const probeLesson = {
    id: 'probes', title: 'Probes: 1× and 10×', time: 7,
    intro: '<p>A probe switched to 10× passes one tenth of the voltage to the scope and loads the circuit less (the loading is not modeled on this page). The scope cannot sense the switch: the channel menu must be told. A 1 kHz (kilohertz) square wave shows what a disagreement does.</p>',
    setup: () => setup({ ch1: { kind: 'square', vpp: 5 }, view: { tdiv: 5e-4, menu: null, ch: [{ vdiv: 1 }], measures: [{ ch: 0, type: 'Vpp' }] } }),
    steps: [
      reading('<p>Probe switch and channel menu are both at 1×. Read the CH1 (channel 1) peak-to-peak voltage (Vpp) at the bottom of the grid, in volts.</p>', 'Vpp (V)',
        (value) => (matches(value, wave().vpp, 3) ? true : 'Read the CH1 Vpp value at the bottom of the grid.'),
        '<p>5.00 V, matching the generator.</p>'),
      switchStep(10, '<p>Move the switch on the CH1 probe (above the generator) to <b>10×</b>. Leave the channel menu alone.</p>',
        '<p>The probe now divides by 10 and the scope does not know. The trace shrinks to a tenth of its height and the reading drops to a tenth.</p>'),
      reading('<p>Read the Vpp value now, in mV (millivolts).</p>', 'Vpp (mV)',
        (value) => (matches(value, wave().vpp * 100, 5, 1e-3) ? true : 'Read the CH1 Vpp value at the bottom of the grid, in millivolts.'),
        '<p>500 mV for a 5 V signal: ten times too small.</p>'),
      {
        text: '<p>Press the <b>CH1</b> key to open the channel menu.</p>',
        target: () => control('ch1'),
        done: () => (now().menu === 'ch1' ? true : 'The CH1 menu is not open.'),
        show: () => openMenu('ch1'),
        after: '<p>The second soft key, Probe, reads 1×.</p>',
      },
      menuProbeStep(10, '<p>Press the soft key beside <b>Probe</b> so that it reads 10×.</p>',
        '<p>The settings agree and the reading is 5.00 V again. The trace did not grow: the menu setting multiplies the numbers (the scale is now 10 V per division) and leaves the drawing as it was. Volts/div could now be turned down to enlarge it.</p>'),
      switchStep(1, '<p>Make the opposite mistake: move the probe switch back to <b>1×</b> and leave the menu at 10×.</p>',
        '<p>The scope multiplies by 10 a signal that was never divided, and reads 50 V for a 5 V signal.</p>'),
      menuProbeStep(1, '<p>Correct it in the channel menu: press <b>Probe</b> until it reads 1×.</p>',
        '<p>Switch and menu agree at 1×: 5.00 V.</p>'),
    ],
    wrap: 'A probe switch and a channel probe setting that disagree make every voltage reading of that channel wrong by a factor of 10, including measurements, cursors and the trigger level. Check both before measuring.',
  };

  /* ── 7: automatic measurements ── */

  const measureLesson = {
    id: 'measure', title: 'Automatic measurements', time: 8,
    intro: '<p>The scope computes amplitude and timing values from the samples on the screen, and only from those.</p>',
    setup: () => setup({ ch1: { freq: 3000, vpp: 2.4 }, view: { tdiv: 2e-5, menu: null, ch: [{ vdiv: 0.5 }] } }),
    steps: [
      {
        text: '<p>Press the <b>Measure</b> key.</p>',
        target: () => control('measure'),
        done: () => (now().menu === 'measure' ? true : 'The Measure menu is not open.'),
        show: () => openMenu('measure'),
        after: '<p>The menu selects a source channel and a type of measurement, here Vpp (peak-to-peak voltage) of CH1 (channel 1).</p>',
      },
      {
        text: '<p>Press the soft key beside <b>Add</b>.</p>',
        target: softTarget('Add', 'measure'),
        done: () => (now().shown.some((m) => m.ch === 0 && m.type === 'Vpp') ? true : 'CH1 Vpp is not on the screen yet.'),
        show: () => pressSoft('measure', 'Add', () => now().shown.some((m) => m.type === 'Vpp')),
        after: '<p>The value reads ?. The screen spans 200 µs (microseconds), less than one cycle of this signal, so the scope cannot know whether the highest point it sees is the crest.</p>',
      },
      {
        text: '<p>Turn <b>Time/div</b> counterclockwise until the Vpp reading becomes a number and at least two cycles are on the screen.</p>',
        target: () => control('tdiv'),
        done: () => {
          if (now().measures[0].Vpp === null) return 'The reading is still ?: show more time.';
          return now().tdiv * 10 * wave().freq >= 1.9 ? true : 'Show at least two cycles.';
        },
        show: () => scope.configure({ tdiv: 1e-4 }),
        after: '<p>With whole cycles on the screen the scope finds the crest, the trough and the period.</p>',
      },
      {
        text: '<p>Press the soft key beside <b>Type</b> repeatedly until it reads Freq (frequency).</p>',
        target: softTarget('Type ↻', 'measure'),
        done: () => (softValue('Type ↻') === 'Freq' ? true : `The type is ${softValue('Type ↻') || 'not shown: open the Measure menu'}; step to Freq.`),
        show: () => pressSoft('measure', 'Type ↻', () => softValue('Type ↻') === 'Freq'),
        after: '<p>Type only selects. Nothing is added to the screen until Add is pressed.</p>',
      },
      {
        text: '<p>Press <b>Add</b>.</p>',
        target: softTarget('Add', 'measure'),
        done: () => (now().shown.some((m) => m.ch === 0 && m.type === 'Freq') ? true : 'CH1 Freq is not on the screen yet.'),
        show: () => pressSoft('measure', 'Add', () => now().shown.some((m) => m.type === 'Freq')),
        after: '<p>The frequency reads 3.00 kHz (kilohertz) beside the peak-to-peak voltage. Up to four measurements stay on the screen.</p>',
      },
      {
        text: '<p>Press the soft key beside <b>Show all</b>.</p>',
        target: softTarget('Show all', 'measure'),
        done: () => (softValue('Show all') === 'On' ? true : 'The table of all measurements is not showing.'),
        show: () => pressSoft('measure', 'Show all', () => softValue('Show all') === 'On'),
        after: '<p>The table lists every measurement of the source channel. Phase reads ? because channel 2 is off.</p>',
      },
      reading('<p>Read the root mean square (RMS) voltage from the table, in volts.</p>', 'RMS (V)',
        (value) => (matches(value, wave().vpp / (2 * SQRT2), 2) ? true : 'Read the RMS row of the table.'),
        '<p>For a sine with no offset, RMS = Vpp / (2√2) = 2.4 V / 2.83 = 0.849 V. It is the DC (direct current) voltage that would deliver the same average power to a resistor.</p>',
        'right'),
      {
        text: '<p>Turn CH1 <b>Volts/div</b> clockwise to 200 mV (millivolts) per division.</p>',
        target: () => control('vdiv1'),
        done: () => (now().ch[0].clipped ? true : 'Turn Volts/div clockwise until the trace is cut off.'),
        show: () => scope.configure({ ch: [{ vdiv: 0.2 }] }),
        after: '<p>The amplitude readings turn to ?: the trace is clipped and the true crest is off the screen. Frequency still reads, since the crossing times survive clipping.</p>',
      },
    ],
    wrap: 'A measurement needs at least one whole cycle on the screen and, for amplitudes, a trace that is not clipped. A ? means one of those conditions is not met.',
  };

  /* ── 8: cursors ── */

  // Cursor times of lesson 8, both on upward crossings one period apart.
  function onePeriod() {
    const c = now().cursors;
    if (c.type !== 'time') return 'The time cursors are off: open the Cursor menu and select Time.';
    return near(c.dt, 1 / wave().freq, 2) ? true : `Δt is ${short(c.dt, 's')}; move cursor B to the next upward crossing.`;
  }

  const cursorLesson = {
    id: 'cursors', title: 'Cursors for time and voltage', time: 8,
    intro: '<p>Cursors are two movable lines whose positions and difference the scope prints, so no divisions need to be counted. The difference in time is written Δt (capital delta, t) and the difference in voltage ΔV.</p>',
    setup: () => setup({ ch1: { freq: 1600, vpp: 3.2 }, view: { tdiv: 2e-4, menu: null, ch: [{ vdiv: 0.5 }], cursors: { v1: 3.2 } } }),
    steps: [
      {
        text: '<p>Press the <b>Cursor</b> key.</p>',
        target: () => control('cursor'),
        done: () => (now().menu === 'cursor' && now().cursors.type === 'time' ? true : 'The time cursors are not up yet.'),
        show: () => pressSoft('cursor', 'Cursors', () => now().cursors.type === 'time'),
        after: '<p>Two vertical lines appear with a box of readings: A, B, Δt = B − A, and 1/Δt. The brighter line, A, is the one the Multipurpose knob moves.</p>',
      },
      {
        text: '<p>Turn the <b>Multipurpose</b> knob until cursor A is on the upward crossing at the center of the screen (A reads 0 s).</p>',
        target: () => control('multi'),
        done: () => (now().menu === 'cursor' && Math.abs(now().cursors.t1) <= now().tdiv / 10 ? true : `Cursor A is at ${short(now().cursors.t1, 's')}; move it to 0.`),
        show: () => scope.configure({ menu: 'cursor', cursors: { t1: 0, active: 't1' } }),
        after: '<p>A marks the start of a cycle. The trigger puts this crossing at time 0.</p>',
      },
      {
        text: '<p>Push the center of the <b>Multipurpose</b> knob (or press Enter on it).</p>',
        target: () => control('multi'),
        done: () => (now().cursors.active === 't2' ? true : 'Cursor A is still selected: push the knob.'),
        show: () => { openMenu('cursor'); push('multi'); },
        after: '<p>The knob now moves cursor B.</p>',
      },
      {
        text: '<p>Turn the knob until cursor B is on the next upward crossing to the right.</p>',
        target: () => control('multi'), done: onePeriod,
        show: () => scope.configure({ menu: 'cursor', cursors: { t2: 3.12, active: 't2' } }),
        after: '<p>Δt is now one period, and the box also shows 1/Δt, which is the frequency when Δt is one period.</p>',
      },
      reading('<p>Read the frequency from the 1/Δt line, in Hz (hertz).</p>', 'Frequency (Hz)',
        (value) => (matches(value, wave().freq, 3) ? true : 'Read the 1/Δt line of the cursor box.'),
        '<p>About 1.60 kHz (kilohertz). The cursor moves in steps of 1/25 division, which limits the resolution.</p>'),
      {
        text: '<p>Press the soft key beside <b>Cursors</b> so that it reads Voltage.</p>',
        target: softTarget('Cursors', 'cursor'),
        done: () => (now().cursors.type === 'volts' ? true : 'The cursor type is not Voltage yet.'),
        show: () => pressSoft('cursor', 'Cursors', () => now().cursors.type === 'volts'),
        after: '<p>The lines are now horizontal. Cursor A has already been placed on the crest.</p>',
      },
      {
        text: '<p>Push the <b>Multipurpose</b> knob to select cursor B.</p>',
        target: () => control('multi'),
        done: () => (now().cursors.active === 'v2' ? true : 'Cursor A is still selected: push the knob.'),
        show: () => { openMenu('cursor'); push('multi'); },
        after: '<p>The knob now moves the lower line.</p>',
      },
      {
        text: '<p>Turn the knob until cursor B touches the troughs of the sine.</p>',
        target: () => control('multi'),
        done: () => (near(Math.abs(now().cursors.dv), wave().vpp, 2) ? true : `ΔV is ${short(now().cursors.dv, 'V')}; move cursor B to the bottom of the sine.`),
        show: () => scope.configure({ menu: 'cursor', cursors: { v2: -3.2, active: 'v2' } }),
        after: '<p>ΔV = B − A = −3.20 V: its size is the peak-to-peak voltage, and the sign says that B is below A.</p>',
      },
    ],
    wrap: 'Time cursors one period apart give the period and frequency. Voltage cursors on crest and trough give the peak-to-peak voltage. The readings are only as good as the placement of the lines.',
  };

  /* ── 9: two channels ── */

  const DUAL = { freq: 2000, vpp1: 3, vpp2: 1.2, phase: -72 };
  // peak-to-peak value of CH1 − CH2 for two sines of equal frequency
  const difference = Math.sqrt(DUAL.vpp1 ** 2 + DUAL.vpp2 ** 2 - 2 * DUAL.vpp1 * DUAL.vpp2 * Math.cos(DUAL.phase * Math.PI / 180));

  const dualLesson = {
    id: 'two-channels', title: 'Two channels: ratio, phase, Math and XY', time: 10,
    intro: '<p>Two 2 kHz (kilohertz) sines, as at the input and output of a circuit. Their amplitude ratio and the time between them describe what the circuit does.</p>',
    setup: () => setup({
      ch1: { freq: DUAL.freq, vpp: DUAL.vpp1 }, ch2: { freq: DUAL.freq, vpp: DUAL.vpp2, phaseDeg: DUAL.phase },
      view: { tdiv: 1e-4, menu: null, ch: [{ vdiv: 0.5 }, { vdiv: 0.5 }] },
    }),
    steps: [
      {
        text: '<p>Press the <b>CH2</b> (channel 2) key to turn the second channel on.</p>',
        target: () => control('ch2'),
        done: () => (now().ch[1].on ? true : 'Channel 2 is off.'),
        show: () => press('ch2'),
        after: '<p>The blue trace is channel 2, at the same 500 mV (millivolts) per division as channel 1. Both share the time axis and the trigger, so their timing can be compared.</p>',
      },
      reading('<p>Find the amplitude ratio: peak-to-peak value of CH2 divided by that of CH1. With equal scales, dividing the heights in divisions is enough.</p>', 'CH2 / CH1',
        (value) => (matches(value, wave(1).vpp / wave(0).vpp, 5) ? true : 'Divide the height of the blue trace by the height of the yellow one.'),
        '<p>2.4 divisions / 6 divisions = 0.40. A circuit with this input and output has a gain of 0.40 at 2 kHz.</p>'),
      reading('<p>Read the time difference Δt (capital delta, t) between an upward crossing of the yellow trace and the next upward crossing of the blue one, in µs (microseconds).</p>', 'Δt (µs)',
        (value) => (matches(Math.abs(value), Math.abs(wave(1).phaseDeg - wave(0).phaseDeg) / 360 / wave(0).freq * 1e6, 8, 1e-6)
          ? true : 'Compare where the two traces cross the center line going up; one division is 100 µs.'),
        '<p>1 division = 100 µs. The blue trace crosses later (farther right): CH2 lags CH1.</p>'),
      reading('<p>Convert Δt to a phase angle, 360° × Δt / T, with period T = 500 µs. Enter it in degrees, negative if CH2 lags and positive if CH2 leads.</p>', 'Phase of CH2 (degrees)',
        (value) => {
          const phase = wave(1).phaseDeg - wave(0).phaseDeg;
          if (Math.abs(value - phase) <= 4) return true;
          return Math.abs(value + phase) <= 4 ? 'Check the sign: the trace farther right lags.' : 'Phase = 360° × Δt / T.';
        },
        `<p>360° × 100 µs / 500 µs = 72°, and CH2 lags, so the phase is ${DUAL.phase}°. The Measure menu has a Phase type that reports the same number.</p>`),
      {
        text: '<p>Press the <b>Math</b> key.</p>',
        target: () => control('math'),
        done: () => (now().menu === 'math' ? true : 'The Math menu is not open.'),
        show: () => openMenu('math'),
        after: '<p>The math trace is computed from the two channels.</p>',
      },
      {
        text: '<p>Press the soft key beside <b>CH1−CH2</b> so that it reads On.</p>',
        target: softTarget('CH1−CH2', 'math'),
        done: () => (now().math.on ? true : 'The math trace is off.'),
        show: () => pressSoft('math', 'CH1−CH2', () => now().math.on),
        after: `<p>The pink trace is CH1 − CH2, sample by sample. Its peak-to-peak value is ${difference.toFixed(2)} V (volts), not ${DUAL.vpp1} − ${DUAL.vpp2} = ${(DUAL.vpp1 - DUAL.vpp2).toFixed(1)} V, because the two sines do not peak together. On the bench this gives the voltage across a part whose two ends are both away from ground.</p>`,
      },
      {
        text: '<p>Press the <b>Display</b> key.</p>',
        target: () => control('display'),
        done: () => (now().menu === 'display' ? true : 'The Display menu is not open.'),
        show: () => openMenu('display'),
        after: '<p>The format is YT: voltage against time.</p>',
      },
      {
        text: '<p>Press the soft key beside <b>Format</b> so that it reads XY.</p>',
        target: softTarget('Format', 'display'),
        done: () => (now().xy ? true : 'The format is still YT.'),
        show: () => pressSoft('display', 'Format', () => now().xy),
        after: '<p>CH1 now moves the point across and CH2 moves it up, with no time axis. Two sines of equal frequency draw an ellipse: a straight line at 0° or 180°, and upright axes at ±90°. The tilt and openness here show a phase between 0° and 90°.</p>',
      },
    ],
    wrap: 'Two channels give amplitude ratio and phase (360° × Δt / T). Math shows their difference, and XY plots one against the other.',
  };

  /* ── 10: Single, Run/Stop and sampling ── */

  // The frequency at which a signal of frequency f appears when sampled at `rate` samples per second.
  function apparent(f, rate) {
    return Math.abs(f - Math.round(f / rate) * rate);
  }

  const captureLesson = {
    id: 'capture', title: 'Single capture, Run/Stop and sample rate', time: 10,
    intro: '<p>The scope measures the voltage at separate instants, samples, and holds a limited number of them. The generator output is off, and the signal it will produce is fast.</p>',
    setup: () => setup({ ch1: { on: false, freq: 249000, vpp: 2 }, view: { tdiv: 2e-6, menu: null, ch: [{ vdiv: 0.5 }], trigger: { level: 0.5 }, measures: [{ ch: 0, type: 'Freq' }] } }),
    steps: [
      {
        text: '<p>Press <b>Single</b>.</p>',
        target: () => control('single'),
        done: () => (now().mode === 'single' && now().run ? true : 'The scope is not armed: press Single.'),
        show: () => press('single'),
        after: '<p>The scope is armed: it waits (status Wait) for one trigger, here CH1 (channel 1) rising through 500 mV (millivolts). With the output off there is none.</p>',
      },
      {
        text: '<p>On the generator, press the CH1 <b>Output</b> key.</p>',
        target: '.sg-case [aria-label="Channel 1 output on or off"]',
        done: () => {
          if (!siggen.outputs()[0].on) return 'The generator output is off.';
          return now().mode === 'single' && !now().run ? true : 'No capture yet: the scope must be armed with Single.';
        },
        show: () => {
          if (now().mode !== 'single') press('single');
          siggen.configure({ ch: [{ on: true }] });
        },
        after: '<p>The first trigger was captured and the scope stopped (status Stop). This is how a one-time event, such as a switch closing, is caught.</p>',
      },
      {
        text: '<p>With the scope stopped, turn <b>Time/div</b> clockwise to 1 µs (microsecond).</p>',
        target: () => control('tdiv'),
        done: () => (!now().run && near(now().tdiv, 1e-6, 1) ? true : `The time base is ${short(now().tdiv, 's')} per division; set 1 µs with the scope stopped.`),
        show: () => turnTime(1e-6),
        after: '<p>The held samples are stretched: you can zoom into a capture after the signal has gone. Only what was recorded can be shown.</p>',
      },
      {
        text: '<p>Press <b>Run/Stop</b>.</p>',
        target: () => control('run'),
        done: () => (now().run && now().mode !== 'single' ? true : 'The scope is still stopped or armed for a single capture.'),
        show: () => press('run'),
        after: '<p>The scope acquires continuously again, in the trigger mode used before Single. Run/Stop also freezes a repeating signal at any moment.</p>',
      },
      timeStep('<p>Turn <b>Time/div</b> counterclockwise to 1 ms (millisecond).</p>', 1e-3,
        '<p>The screen shows a slow, clean sine. Look at the top right: the sample rate fell to 250 kSa/s (thousand samples per second), because the record of 2500 samples is spread over 10 ms.</p>'),
      reading('<p>Read the frequency the scope reports, in kHz (kilohertz).</p>', 'Frequency shown (kHz)',
        (value) => {
          if (!near(now().tdiv, 1e-3, 1)) return 'Read it at 1 ms per division.';
          return matches(value, apparent(wave().freq, now().sampleRate) / 1000, 3, 1e3) ? true : 'Read the CH1 Freq value at the bottom of the grid.';
        },
        '<p>1 kHz, although the generator display says 249 kHz. With one sample every 4 µs and one cycle every 4.016 µs, each sample falls slightly earlier in a new cycle, and the dots trace a false slow wave. This is aliasing.</p>'),
      timeStep('<p>Turn <b>Time/div</b> clockwise back to 2 µs.</p>', 2e-6,
        '<p>The sample rate is now 125 MSa/s (million samples per second), about 500 samples per cycle.</p>'),
      reading('<p>Read the frequency now, in kHz.</p>', 'True frequency (kHz)',
        (value) => (matches(value, wave().freq / 1000, 2, 1e3) ? true : 'Read the CH1 Freq value at 2 µs per division.'),
        '<p>249 kHz, matching the generator. A reading is trustworthy only when the sample rate is well above the signal frequency.</p>'),
    ],
    wrap: 'Single catches one event and Run/Stop freezes the display. The sample rate falls as Time/div grows; a signal too fast for it appears at a false low frequency, so check an unexpected slow signal at a faster time base.',
  };

  return [
    screenLesson, verticalLesson, horizontalLesson, triggerLesson, couplingLesson,
    probeLesson, measureLesson, cursorLesson, dualLesson, captureLesson,
  ];
}
