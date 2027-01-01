// B EE 200 virtual bench: lessons for the function generator (walkthrough.js).
//
//   siggenLessons({ panel, siggen, connect, connected }) -> lessons for createWalkthrough
//     panel        the element that holds the generator panel
//     siggen       the object returned by createSiggen
//     connect(l)   connects a load to the monitor: 'hiz' or '50'
//     connected()  the load connected now

// True when a equals b within a part in ten thousand.
function same(a, b) {
  return Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-4);
}

// Check a typed reading. `expected` is in the unit the label asks for; a value typed with its
// unit prefix ("625 us") arrives multiplied by `scale` and is accepted too.
function reading(value, expected, hint, scale = 1) {
  const close = (target) => Math.abs(value - target) <= Math.abs(target) * 0.006;
  return close(expected) || close(expected * scale) ? true : hint;
}

export function siggenLessons({ panel, siggen, connect, connected }) {
  /* ───────── finding and pressing controls ───────── */

  // The control with this data-control name.
  function control(name) {
    return panel.querySelector(`[data-control="${name}"]`);
  }

  // The soft key that carries this label now, or null.
  function softKey(label) {
    const keys = [...panel.querySelectorAll('[data-control^="soft-"]')];
    return keys.find((key) => key.getAttribute('aria-label').endsWith(': ' + label)) || null;
  }

  // Press a control by name.
  function press(name) {
    control(name).click();
  }

  // Drop a half-typed number and close the Utility menu, so the soft keys show the parameters.
  function clearPanel() {
    if (siggen.state().menu) press('utility');
    if (siggen.state().entry !== null) softKey('Cancel').click();
  }

  // Select a channel (0 or 1) with its key.
  function selectChannel(k) {
    if (siggen.state().selected !== k) press(`select-${k + 1}`);
  }

  // Highlight a parameter of channel k with its soft key.
  function selectParam(k, label) {
    selectChannel(k);
    clearPanel();
    softKey(label).click();
  }

  // Type a number on the keypad, without choosing a unit.
  function typeNumber(text) {
    for (const ch of text) press(ch === '.' ? 'pad-point' : ch === '-' ? 'pad-sign' : 'pad-' + ch);
  }

  // Type a number for the highlighted parameter and press its unit soft key.
  function enterValue(text, unit) {
    clearPanel();
    typeNumber(text);
    softKey(unit).click();
  }

  // Switch the output of channel k on or off.
  function setOutput(k, on) {
    if (siggen.state().ch[k].on !== on) press(`output-${k + 1}`);
  }

  // Turn the knob by n clicks (negative is counterclockwise).
  function turnKnob(n) {
    const key = n > 0 ? 'ArrowUp' : 'ArrowDown';
    for (let i = 0; i < Math.abs(n); i++) control('knob').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }

  // Open the Utility menu if it is closed, and press a load setting.
  function chooseLoadSetting(label) {
    if (!siggen.state().menu) press('utility');
    softKey(label).click();
  }

  /* ───────── targets ───────── */

  // The keypad keys of a number, and the soft keys that take its unit.
  function entryTarget(text) {
    const keys = [...new Set(text)].map((ch) => control(ch === '.' ? 'pad-point' : ch === '-' ? 'pad-sign' : 'pad-' + ch));
    // "Find the control" centers the first element. Side by side, the keypad is higher than the soft
    // keys, so the soft keys go first; stacked in one column (860 px and narrower) it is the reverse.
    const oneColumn = () => window.matchMedia('(max-width: 860px)').matches;
    return () => (oneColumn() ? [...keys, control('softkeys')] : [control('softkeys'), ...keys]);
  }

  // The soft key with this label.
  function softTarget(label) {
    return () => softKey(label);
  }

  // A load setting soft key, or the Utility key while the menu is closed.
  function loadSettingTarget(label) {
    return () => softKey(label) || control('utility');
  }

  /* ───────── checks ───────── */

  // Settings of channel k (0 or 1).
  function channel(k) {
    return siggen.state().ch[k];
  }

  // The parameter `param` is highlighted on channel k.
  function paramChosen(k, param, label) {
    const s = siggen.state();
    if (s.selected !== k) return `Press CH${k + 1} first.`;
    return s.param === param && s.menu === null ? true : `Press the soft key under ${label}.`;
  }

  // Channel k has this value in this field.
  function valueIs(k, field, value, name, unit) {
    const now = channel(k)[field];
    return same(now, value) ? true : `CH${k + 1} ${name} is still ${Number(now.toPrecision(7))} ${unit}.`;
  }

  // The waveform of channel 1 is `kind`.
  function kindIs(kind, label) {
    return channel(0).kind === kind ? true : `Press the ${label} key in the Waveform block.`;
  }

  // Put the generator and the monitor into a lesson's starting state.
  function start(ch, param, load = 'hiz') {
    siggen.reset();
    siggen.configure({ ch, selected: 0, param });
    connect(load);
  }

  /* ───────── the lessons ───────── */

  const firstSignal = {
    id: 'first-signal', title: 'A first signal', time: 5,
    intro: '<p>Three things define what comes out of a generator: the waveform, its numbers (here the frequency), and whether the output is switched on. The panel starts on channel 1 (CH1).</p>',
    setup: () => start([{ kind: 'square' }], 'offset'),
    wrap: 'A signal needs a waveform, its values and a lit Output key. A value is entered as parameter soft key, number, unit soft key.',
    steps: [
      {
        text: 'Press <b>Sine</b> in the Waveform block.',
        target: () => control('wave-sine'),
        done: () => kindIs('sine', 'Sine'),
        after: 'The drawing on the display changes from a square to a sine, and the parameter list loses its duty cycle row: a sine has none.',
        show: () => { selectChannel(0); press('wave-sine'); },
      },
      {
        text: 'Press the soft key under <b>Freq</b> (the row of keys below the display).',
        target: softTarget('Freq'),
        done: () => paramChosen(0, 'freq', 'Freq'),
        after: 'The Frequency row is highlighted. The keypad and the knob now act on this number.',
        show: () => selectParam(0, 'Freq'),
      },
      {
        text: 'Type <b>1.6</b> on the keypad.',
        target: () => [control('pad-1'), control('pad-point'), control('pad-6')],
        done: () => (siggen.state().entry === '1.6' || same(channel(0).freq, 1600) ? true : `The display should show 1.6_ in the Frequency row. Backspace removes a wrong digit.`),
        after: 'The digits appear with a cursor mark and no unit yet. The soft keys now offer units: millihertz (mHz), hertz (Hz), kilohertz (kHz) and megahertz (MHz).',
        show: () => { selectParam(0, 'Freq'); typeNumber('1.6'); },
      },
      {
        text: 'Press the soft key <b>kHz</b>.',
        target: softTarget('kHz'),
        done: () => valueIs(0, 'freq', 1600, 'frequency', 'Hz'),
        after: 'The display reads 1.600000 kHz. The number takes effect when the unit is pressed; the same digits with Hz would have meant 1.6 Hz.',
        show: () => { selectParam(0, 'Freq'); enterValue('1.6', 'kHz'); },
      },
      {
        text: 'Press the <b>Output</b> key of CH1.',
        target: () => control('output-1'),
        done: () => (channel(0).on ? true : 'The CH1 Output key is not lit yet.'),
        after: 'The key lights, the display says ON, and the monitor under the panel shows the sine. Until now the settings existed only on the display; the connector carried no signal.',
        show: () => setOutput(0, true),
      },
      {
        text: 'The label at the bottom right of the monitor gives the time that two cycles take. Find the period T of one cycle.',
        target: '#monitor', input: 'Period in µs (microseconds; µ is the Greek letter mu)',
        done: (value) => reading(value, 1e6 / 1600, 'Take half of the two-cycle time, and convert milliseconds (ms) to µs.', 1e-6),
        after: 'T = 1/f = 1/(1.6 kHz) = 625 µs. Two cycles are 1.250 ms wide.',
      },
    ],
  };

  const amplitude = {
    id: 'amplitude', title: 'Amplitude: peak-to-peak, peak and RMS', time: 8,
    intro: '<p>The generator states signal size as volts peak-to-peak (Vpp), from the lowest point to the highest. Circuit analysis uses the amplitude (half of that), and a multimeter on alternating voltage reads the root mean square (RMS) value.</p>',
    setup: () => start([{ on: true, freq: 500 }], 'freq'),
    wrap: 'Amplitude = Vpp / 2. The RMS value depends on the shape: amplitude / √2 for a sine, the amplitude itself for a square with 50% duty cycle and no offset.',
    steps: [
      {
        text: 'Press the soft key <b>Ampl</b>.',
        target: softTarget('Ampl'),
        done: () => paramChosen(0, 'vpp', 'Ampl'),
        after: 'The Amplitude row is highlighted. Its unit is Vpp, not volts of amplitude.',
        show: () => selectParam(0, 'Ampl'),
      },
      {
        text: 'Enter <b>3 Vpp</b>: type 3, then press the soft key Vpp.',
        target: entryTarget('3'),
        done: () => valueIs(0, 'vpp', 3, 'amplitude', 'Vpp'),
        after: 'The monitor trace now runs from −1.5 V to +1.5 V: 3 V peak-to-peak is an amplitude of 1.5 V.',
        show: () => { selectParam(0, 'Ampl'); enterValue('3', 'Vpp'); },
      },
      {
        text: 'A multimeter set to alternating voltage measures this sine. Calculate its RMS value.',
        target: '#monitor', input: 'RMS value in V',
        done: (value) => reading(value, 1.5 / Math.SQRT2, 'Halve the peak-to-peak value to get the amplitude, then divide by √2.'),
        after: 'V<sub>rms</sub> = 1.5 V / √2 = 1.061 V, about 0.354 times the peak-to-peak value.',
      },
      {
        text: 'Press <b>Square</b>.',
        target: () => control('wave-square'),
        done: () => kindIs('square', 'Square'),
        after: 'The display still reads 3.000 Vpp: the levels are the same, +1.5 V and −1.5 V, but the signal sits at one or the other all the time.',
        show: () => { selectChannel(0); press('wave-square'); },
      },
      {
        text: 'Calculate the RMS value of this square wave.',
        target: '#monitor', input: 'RMS value in V',
        done: (value) => reading(value, 1.5, 'The square of the voltage is the same at every instant. Take the root of its mean.'),
        after: 'The RMS value is 1.5 V, the amplitude itself. The same 3 Vpp delivers twice the power to a resistor as the sine does.',
      },
      {
        text: 'Press <b>Sine</b> to return to the sine.',
        target: () => control('wave-sine'),
        done: () => kindIs('sine', 'Sine'),
        after: 'The settings carry over: 500 Hz, 3.000 Vpp, and Ampl is still highlighted.',
        show: () => { selectChannel(0); press('wave-sine'); },
      },
      {
        text: 'A circuit needs a sine of <b>2 V RMS</b>. Calculate the peak-to-peak value to set.',
        target: '#monitor', input: 'Value in Vpp',
        done: (value) => reading(value, 2 * 2 * Math.SQRT2, 'Go from RMS to amplitude (multiply by √2), then to peak-to-peak (multiply by 2).'),
        after: 'V<sub>pp</sub> = 2 × √2 × 2 V = 5.657 V.',
      },
      {
        text: 'Enter that value: type it, then press the soft key Vpp.',
        target: entryTarget('5.657'),
        done: () => (Math.abs(channel(0).vpp - 4 * Math.SQRT2) <= 0.01 ? true : `CH1 amplitude is ${channel(0).vpp} Vpp. Enter the value you calculated, to at least two decimals.`),
        after: 'The monitor peaks are now ±2.828 V. Setting 2 Vpp here would have given only 0.707 V RMS.',
        show: () => { selectParam(0, 'Ampl'); enterValue('5.657', 'Vpp'); },
      },
    ],
  };

  const offset = {
    id: 'offset', title: 'Offset, high level and low level', time: 8,
    intro: '<p>The offset is a constant voltage added to the waveform, the level halfway between its two extremes. The same two numbers can be given as a high level and a low level: high = offset + Vpp/2 and low = offset − Vpp/2, where Vpp is the peak-to-peak voltage.</p>',
    setup: () => start([{ on: true, freq: 2000, vpp: 2 }], 'freq'),
    wrap: 'Vpp = high − low and offset = (high + low) / 2. A specification in levels is converted to these two numbers before it is typed.',
    steps: [
      {
        text: 'Press the soft key <b>Offset</b>.',
        target: softTarget('Offset'),
        done: () => paramChosen(0, 'offset', 'Offset'),
        after: 'The sine now swings 2 Vpp around 0 V.',
        show: () => selectParam(0, 'Offset'),
      },
      {
        text: 'Enter an offset of <b>1.5 V</b>: type 1.5, then press the soft key V.',
        target: entryTarget('1.5'),
        done: () => valueIs(0, 'offset', 1.5, 'offset', 'V'),
        after: 'The whole trace moves up by 1.5 V on the monitor. Its shape and its peak-to-peak size are unchanged.',
        show: () => { selectParam(0, 'Offset'); enterValue('1.5', 'V'); },
      },
      {
        text: 'Read the two dashed lines on the monitor, or calculate: what is the low level of this signal?',
        target: '#monitor', input: 'Low level in V',
        done: (value) => reading(value, 1.5 - 2 / 2, 'Low level = offset minus half of the peak-to-peak value.'),
        after: 'Low = 1.5 V − 1 V = 0.5 V and high = 1.5 V + 1 V = 2.5 V. The signal never goes negative.',
      },
      {
        text: 'Press <b>Square</b>. The next steps build a logic signal with low level 0 V and high level 5 V.',
        target: () => control('wave-square'),
        done: () => kindIs('square', 'Square'),
        after: 'The square switches between the same levels as the sine did: 0.5 V and 2.5 V.',
        show: () => { selectChannel(0); press('wave-square'); },
      },
      {
        text: 'Offset is still highlighted. Enter the offset of a signal that goes from 0 V to 5 V.',
        target: entryTarget('2.5'),
        done: () => valueIs(0, 'offset', 2.5, 'offset', 'V'),
        after: 'The offset is the middle of the two levels, (5 V + 0 V) / 2 = 2.5 V. With the old 2 Vpp the signal runs from 1.5 V to 3.5 V.',
        show: () => { selectParam(0, 'Offset'); enterValue('2.5', 'V'); },
      },
      {
        text: 'Press the soft key <b>Ampl</b>.',
        target: softTarget('Ampl'),
        done: () => paramChosen(0, 'vpp', 'Ampl'),
        after: 'The remaining number is the distance between the two levels.',
        show: () => selectParam(0, 'Ampl'),
      },
      {
        text: 'Enter the peak-to-peak value that makes the levels 0 V and 5 V.',
        target: entryTarget('5'),
        done: () => valueIs(0, 'vpp', 5, 'amplitude', 'Vpp'),
        after: 'Vpp = 5 V − 0 V = 5 V. The monitor now switches between 0 V and 5 V. An amplitude of 5 Vpp with no offset would have driven the input to −2.5 V.',
        show: () => { selectParam(0, 'Ampl'); enterValue('5', 'Vpp'); },
      },
    ],
  };

  const knobAndKeypad = {
    id: 'knob', title: 'Knob, digit cursor and keypad', time: 6,
    intro: '<p>The keypad replaces a number in one entry. The knob changes one digit at a time while the output keeps running, which suits sweeping a value while watching a circuit respond.</p>',
    setup: () => start([{ on: true, freq: 4000 }], 'freq'),
    wrap: 'The cursor digit sets the size of one knob click. Small adjustments belong to the knob, large jumps to the keypad.',
    steps: [
      {
        text: 'The frequency is 4.000000 kHz (kilohertz) with the first digit highlighted. Turn the knob <b>two clicks clockwise</b>: click its right half twice, or focus it and press the up arrow twice.',
        target: () => control('knob'),
        done: () => (same(channel(0).freq, 6000) && siggen.state().lastSource === 'knob' ? true : `CH1 frequency is ${channel(0).freq} Hz. Use the knob to reach 6000 Hz.`),
        after: 'Each click added 1 kHz, one unit of the highlighted digit. The output changed at each click, with no unit key.',
        show: () => { selectParam(0, 'Freq'); enterValue('4', 'kHz'); turnKnob(2); },
      },
      {
        text: 'Press the <b>▶</b> arrow key once to move the digit cursor to the right.',
        target: () => control('cursor-right'),
        done: () => (panel.querySelector('svg.pk-display').dataset.cursor === '2' ? true : 'Put the highlight on the first digit after the decimal point (hundreds of hertz).'),
        after: 'The highlight is on the first digit after the decimal point. One click is now 100 Hz (hertz).',
        show: showCursorOnHundreds,
      },
      {
        text: 'Turn the knob <b>three clicks counterclockwise</b>.',
        target: () => control('knob'),
        done: () => (same(channel(0).freq, 5700) && siggen.state().lastSource === 'knob' ? true : `CH1 frequency is ${channel(0).freq} Hz. Use the knob to reach 5700 Hz.`),
        after: '6 kHz − 3 × 100 Hz = 5.700000 kHz. The knob borrows from the digit to the left, so the value steps evenly through 6 kHz.',
        show: () => { selectParam(0, 'Freq'); enterValue('6', 'kHz'); showCursorOnHundreds(); turnKnob(-3); },
      },
      {
        text: 'Now jump to <b>120 Hz</b> with the keypad: type 120, then press the soft key Hz.',
        target: entryTarget('120'),
        done: () => valueIs(0, 'freq', 120, 'frequency', 'Hz'),
        after: 'One entry covers a change that would take dozens of clicks. The display switches its unit to Hz, and the cursor returns to the first digit.',
        show: () => { selectParam(0, 'Freq'); enterValue('120', 'Hz'); },
      },
      {
        text: 'Turn the knob <b>one click counterclockwise</b>.',
        target: () => control('knob'),
        done: () => (same(channel(0).freq, 20) && siggen.state().lastSource === 'knob' ? true : `CH1 frequency is ${channel(0).freq} Hz. Use the knob to reach 20 Hz.`),
        after: 'The highlighted digit is the hundreds, so one click subtracted 100 Hz.',
        show: () => { selectParam(0, 'Freq'); enterValue('120', 'Hz'); turnKnob(-1); },
      },
      {
        text: 'Turn the knob <b>one more click counterclockwise</b>.',
        target: () => control('knob'),
        done: () => (siggen.state().refused?.param === 'freq' && siggen.state().refused.value <= 0 ? true : 'Keep turning counterclockwise until a click would take the frequency below zero.'),
        after: 'The click would take 20 Hz to −80 Hz. The display keeps the old value and says why: a setting outside the limits is refused, from the knob as from the keypad.',
        show: () => { selectParam(0, 'Freq'); enterValue('120', 'Hz'); turnKnob(-2); },
      },
    ],
  };

  // Put the digit cursor of CH1 frequency on the hundreds of hertz.
  function showCursorOnHundreds() {
    selectChannel(0);
    if (siggen.state().param !== 'freq') selectParam(0, 'Freq');
    const place = () => Number(panel.querySelector('svg.pk-display').dataset.cursor);
    for (let i = 0; i < 12 && place() > 2; i++) press('cursor-right');
    for (let i = 0; i < 12 && place() < 2; i++) press('cursor-left');
  }

  const dutyAndSymmetry = {
    id: 'duty', title: 'Duty cycle and ramp symmetry', time: 8,
    intro: '<p>The duty cycle D of a square or pulse wave is the fraction of each period spent at the high level. The symmetry of a ramp is the fraction of each period spent rising.</p>',
    setup: () => start([{ on: true, freq: 200, vpp: 4 }], 'freq'),
    wrap: 'Duty cycle sets how long a square or pulse stays high; symmetry turns one ramp shape into a sawtooth or a triangle. Frequency and levels do not change with either.',
    steps: [
      {
        text: 'Press <b>Square</b>.',
        target: () => control('wave-square'),
        done: () => kindIs('square', 'Square'),
        after: 'A Duty cycle row appears, at 50.0%: the signal is high for half of each 5 ms (millisecond) period.',
        show: () => { selectChannel(0); press('wave-square'); },
      },
      {
        text: 'Press the soft key <b>Duty</b>.',
        target: softTarget('Duty'),
        done: () => paramChosen(0, 'duty', 'Duty'),
        after: 'The Duty cycle row is highlighted.',
        show: () => selectParam(0, 'Duty'),
      },
      {
        text: 'Enter <b>25%</b>: type 25, then press the soft key %.',
        target: entryTarget('25'),
        done: () => valueIs(0, 'square', 25, 'duty cycle', '%'),
        after: 'The high parts of the trace shrink to a quarter of each period. The levels stay at +2 V and −2 V, so the average is no longer 0 V but −1 V.',
        show: () => { selectParam(0, 'Duty'); enterValue('25', '%'); },
      },
      {
        text: 'How long is the signal high in each period?',
        target: '#monitor', input: 'High time in ms',
        done: (value) => reading(value, 0.25 * 1000 / 200, 'The period is 1 / 200 Hz. Take 25% of it.', 1e-3),
        after: 't<sub>high</sub> = D × T = 0.25 × 5 ms = 1.25 ms.',
      },
      {
        text: 'Press <b>Pulse</b>.',
        target: () => control('wave-pulse'),
        done: () => kindIs('pulse', 'Pulse'),
        after: 'The duty cycle reads 20.0%: pulse and square each keep their own value. The high time is now 0.20 × 5 ms = 1 ms. A pulse is the waveform for short strobes and triggers, down to 1% here.',
        show: () => { selectChannel(0); press('wave-pulse'); },
      },
      {
        text: 'Press <b>Ramp</b>.',
        target: () => control('wave-ramp'),
        done: () => kindIs('ramp', 'Ramp'),
        after: 'The soft key is now Symm and reads 100.0%: the voltage rises for the whole period and drops at once. This shape is a sawtooth.',
        show: () => { selectChannel(0); press('wave-ramp'); },
      },
      {
        text: 'Enter a symmetry of <b>50%</b>: make sure Symm is highlighted, type 50, then press the soft key %.',
        target: entryTarget('50'),
        done: () => valueIs(0, 'symmetry', 50, 'symmetry', '%'),
        after: 'Rise and fall each take half of the period, 2.5 ms: a triangle wave. There is no separate triangle key.',
        show: () => { selectParam(0, 'Symm'); enterValue('50', '%'); },
      },
    ],
  };

  const outputLoad = {
    id: 'load', title: 'The output load setting', time: 10,
    intro: '<p>Inside the generator a source is in series with a 50 Ω (capital omega, the ohm) resistor. The connected load and that resistor form a voltage divider. The load setting tells the generator which load to assume when it calculates the number on the display; it does not measure the load.</p>',
    setup: () => start([{ on: true, vpp: 6, freq: 5000 }], 'vpp'),
    wrap: 'The displayed voltage is correct only when the load setting matches the load. Into other loads, calculate with the 50 Ω divider: the High-Z setting displays the open-circuit value.',
    steps: [
      {
        text: 'The setting is High-Z (high impedance) and the display reads 6 Vpp (volts peak-to-peak). Under the monitor, connect the <b>50 Ω resistor</b>.',
        target: '#load50',
        done: () => (connected() === '50' ? true : 'Choose 50 Ω resistor as the connected load.'),
        after: 'The terminals carry 3 Vpp, half of the display. The 6 V source divides equally between the internal 50 Ω and the 50 Ω load.',
        show: () => connect('50'),
      },
      {
        text: 'Suppose the load were <b>150 Ω</b> instead, with the generator unchanged. What does that load receive?',
        target: '#monitor', input: 'Voltage in Vpp',
        done: (value) => reading(value, 6 * 150 / 200, 'Use the divider rule: 6 Vpp times 150 / (150 + 50).'),
        after: '6 Vpp × 150 Ω / 200 Ω = 4.5 Vpp.',
      },
      {
        text: 'Press <b>Utility</b>.',
        target: () => control('utility'),
        done: () => (siggen.state().menu === 'utility' ? true : 'Press the Utility key to open the load setting menu.'),
        after: 'The soft keys offer the two load settings, High-Z and 50 Ω.',
        show: () => { if (!siggen.state().menu) press('utility'); },
      },
      {
        text: 'Choose the <b>50 Ω</b> setting.',
        target: loadSettingTarget('50 Ω'),
        done: () => (channel(0).load === '50' ? true : 'The CH1 setting is still High-Z.'),
        after: 'The display still reads 6 Vpp, and the terminals now carry 6 Vpp: the internal source was doubled to 12 V so that half of it reaches the load.',
        show: () => { selectChannel(0); chooseLoadSetting('50 Ω'); },
      },
      {
        text: 'Keep this setting and connect the <b>Scope input (High-Z)</b> again.',
        target: '#loadHiz',
        done: () => (connected() === 'hiz' ? true : 'Choose the High-Z scope input as the connected load.'),
        after: 'The terminals carry 12 Vpp, twice the display. A High-Z input draws almost no current, so nothing drops across the internal resistor. This is the usual cause of "the oscilloscope reads double".',
        show: () => connect('hiz'),
      },
      {
        text: 'Correct the generator: choose the <b>High-Z</b> setting (Utility menu).',
        target: loadSettingTarget('High-Z'),
        done: () => (channel(0).load === 'hiz' ? true : 'The CH1 setting is still 50 Ω. Open Utility and press High-Z.'),
        after: 'Display and terminals agree again at 6 Vpp. The number on the display did not move; the voltage inside the generator did.',
        show: () => { selectChannel(0); chooseLoadSetting('High-Z'); },
      },
      {
        text: 'With this setting, a <b>1 kΩ</b> (kilohm) resistor is connected. What does it receive?',
        target: '#monitor', input: 'Voltage in Vpp',
        done: (value) => reading(value, 6 * 1000 / 1050, 'The source is 6 Vpp behind 50 Ω. Apply the divider rule with 1000 Ω.'),
        after: '6 Vpp × 1000 / 1050 = 5.714 Vpp, 4.8% below the display. For loads much larger than 50 Ω the High-Z setting is close; for smaller ones it is not.',
      },
    ],
  };

  const twoChannels = {
    id: 'phase', title: 'Two channels and phase', time: 7,
    intro: '<p>Each channel has its own waveform, values and Output key. For two signals of the same frequency, the phase setting shifts one in time against the other.</p>',
    setup: () => start([{ on: true, freq: 1500, vpp: 2.4 }, { freq: 1500, vpp: 2.4 }], 'freq'),
    wrap: 'A positive phase moves a channel earlier by (phase / 360°) × T, where T is the period. The channel keys choose what the display, the soft keys and the monitor refer to; both outputs can run at once.',
    steps: [
      {
        text: 'Press <b>CH2</b> (channel 2).',
        target: () => control('select-2'),
        done: () => (siggen.state().selected === 1 ? true : 'Press the CH2 key.'),
        after: 'The CH2 tab is filled and the parameter list shows channel 2: 1.500000 kHz (kilohertz), 2.400 Vpp (volts peak-to-peak), output off. CH1 keeps running.',
        show: () => selectChannel(1),
      },
      {
        text: 'Press the <b>Output</b> key of CH2.',
        target: () => control('output-2'),
        done: () => (channel(1).on ? true : 'The CH2 Output key is not lit yet.'),
        after: 'The monitor, which follows the selected channel, draws CH2. With 0° phase it starts at 0 V and rising, the same as CH1.',
        show: () => setOutput(1, true),
      },
      {
        text: 'Press the soft key <b>Phase</b>.',
        target: softTarget('Phase'),
        done: () => paramChosen(1, 'phaseDeg', 'Phase'),
        after: 'The Phase row of CH2 is highlighted.',
        show: () => selectParam(1, 'Phase'),
      },
      {
        text: 'Enter <b>90°</b>: type 90, then press the soft key °.',
        target: entryTarget('90'),
        done: () => valueIs(1, 'phaseDeg', 90, 'phase', '°'),
        after: 'The trace now starts at its positive peak, 1.2 V: CH2 is a quarter cycle ahead of CH1.',
        show: () => { selectParam(1, 'Phase'); enterValue('90', '°'); },
      },
      {
        text: 'By how much time does CH2 lead CH1?',
        target: '#monitor', input: 'Time in µs (microseconds; µ is the Greek letter mu)',
        done: (value) => reading(value, 90 / 360 * 1e6 / 1500, '90° is a quarter of the period, and the period is 1 / 1.5 kHz.', 1e-6),
        after: 'Δt = (90° / 360°) × 666.7 µs = 166.7 µs (Δ, capital delta, marks a difference).',
      },
      {
        text: 'Press <b>CH1</b> and compare the start of the trace.',
        target: () => control('select-1'),
        done: () => (siggen.state().selected === 0 ? true : 'Press the CH1 key.'),
        after: 'CH1 starts at 0 V and rising, and reaches its peak 166.7 µs later than CH2 did. An oscilloscope with both channels connected shows the two together.',
        show: () => selectChannel(0),
      },
    ],
  };

  const outputOff = {
    id: 'off', title: 'Output off and a 0 V setting', time: 6,
    intro: '<p>A monitor can show a flat line at 0 V for two different reasons: the output is switched off, or it is on and set to 0 V. A circuit connected to the generator does not see these as the same. DC means direct current, here a constant voltage.</p>',
    setup: () => start([{ on: true, freq: 800, vpp: 1.2, offset: 0.8 }], 'freq'),
    wrap: 'Output off removes the signal and keeps the settings. A 0 V setting with the output on is still a source: 0 V behind 50 Ω (capital omega, the ohm), which can carry current.',
    steps: [
      {
        text: 'Press the lit <b>Output</b> key of CH1 (channel 1) to switch it off.',
        target: () => control('output-1'),
        done: () => (!channel(0).on ? true : 'The CH1 output is still on.'),
        after: 'The trace is flat at 0 V, yet the display keeps 1.200 Vpp (volts peak-to-peak) and 0.800 V offset. They apply again when the output is switched on.',
        show: () => setOutput(0, false),
      },
      {
        text: 'Press <b>DC</b> in the Waveform block.',
        target: () => control('wave-dc'),
        done: () => kindIs('dc', 'DC'),
        after: 'Only one parameter is left, the DC level. It took over the offset, 0.800 V. The monitor still shows 0 V because the output is off.',
        show: () => { selectChannel(0); press('wave-dc'); },
      },
      {
        text: 'Switch the CH1 <b>Output</b> on.',
        target: () => control('output-1'),
        done: () => (channel(0).on ? true : 'The CH1 Output key is not lit yet.'),
        after: 'The monitor shows a constant 0.800 V. Check the display before pressing Output: the connected circuit receives the stored value at once.',
        show: () => setOutput(0, true),
      },
      {
        text: 'Set the DC level to <b>0 V</b>: type 0, then press the soft key V.',
        target: entryTarget('0'),
        done: () => valueIs(0, 'offset', 0, 'DC level', 'V'),
        after: 'The trace is at 0 V again, with the Output key still lit. The connector now holds its voltage near 0 V through the internal 50 Ω resistor. With the output off, typical bench generators disconnect the connector instead.',
        show: () => { selectParam(0, 'Offset'); enterValue('0', 'V'); },
      },
      {
        text: 'The output is on at 0 V. A wire connects it to a point of a circuit that a supply holds at 2 V. How much current flows into the generator?',
        target: '#monitor', input: 'Current in mA (milliamperes)',
        done: (value) => reading(value, 2 / 50 * 1000, 'The generator is 0 V in series with 50 Ω. Apply Ohm\'s law to the resistor.', 1e-3),
        after: 'I = (2 V − 0 V) / 50 Ω = 40 mA. With the output off and the connector disconnected, no current would flow.',
      },
    ],
  };

  return [firstSignal, amplitude, offset, knobAndKeypad, dutyAndSymmetry, outputLoad, twoChannels, outputOff];
}
