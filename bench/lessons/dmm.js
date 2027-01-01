// B EE 200 virtual bench: step-by-step lessons for the digital multimeter page (../dmm.html).
//
// dmmLessons(page) -> the lessons array for createWalkthrough (see ../walkthrough.js).
//   page.dmm             the meter panel made by createDmm
//   page.get()           circuit and probes: { dut, gap, red, black, divSet, divOn, loopOn, resPart,
//                        acKind, acVpp, acOffset, acFreq }
//   page.set(changes)    change any of those and solve the circuit again
// The meter's keys and jacks are operated by clicking them, so setup() and show() use the same paths
// as a student.

const NODE_NAMES = { red: 'Red', black: 'Black' };

export function dmmLessons(page) {
  const { dmm } = page;

  /* ───────── targets ───────── */

  const fnKey = (id) => `#dmm [data-fn="${id}"]`;
  const jack = (id) => `#dmm [data-jack="${id}"]`;
  const rangeKey = (id) => `#dmm .dmm-k-${id}`;
  const node = (name) => `#sch [data-node="${name}"]`;
  // the digits and unit only: the whole display is wider than a phone screen
  const SCREEN = ['#dmm .dmm-digits', '#dmm .dmm-unit'];

  /* ───────── acting on the panel and the circuit ───────── */

  // Click a key, jack or button.
  function press(selector) {
    document.querySelector(selector).click();
  }

  // Put the circuit and the meter into a lesson's starting state.
  function prepare(fn, circuit) {
    // lift the probes first, so that changing jacks cannot draw a current
    page.set({ red: '', black: '' });
    if (dmm.state().red !== 'V') press(jack('V'));
    if (dmm.state().blown) dmm.replaceFuse();
    if (dmm.state().muted) press(rangeKey('mute'));
    // selecting another function and then the wanted one leaves Hold, Rel, Min/Max and manual ranging
    press(fnKey(fn === 'dcv' ? 'acv' : 'dcv'));
    press(fnKey(fn));
    page.set({ gap: '', divSet: 'low', divOn: true, loopOn: true, resPart: '3010', acKind: 'sine', acVpp: '2',
      acOffset: '0', acFreq: '1000', red: '', black: '', ...circuit });
    // the next click on a node places the probe that is still off the circuit
    const next = circuit.red && !circuit.black ? 'black' : 'red';
    document.querySelector(`input[name=probe][value=${next}]`).checked = true;
  }

  /* ───────── checking ───────── */

  // True when every condition holds, otherwise the sentence of the first that does not.
  function need(...conditions) {
    const failed = conditions.find(([ok]) => !ok);
    return failed ? failed[1] : true;
  }

  // The two probes sit on nodes a and b, in either order.
  function across(a, b) {
    const c = page.get();
    return (c.red === a && c.black === b) || (c.red === b && c.black === a);
  }

  // A condition: the `side` probe is on node `name`.
  function probeAt(side, name) {
    return [page.get()[side] === name,
      `${NODE_NAMES[side]} probe on node ${name}: choose "${side} probe" under the drawing and click ${name}, or use the "${NODE_NAMES[side]} probe on" list.`];
  }

  // Does the typed number agree with the display, within the display's own resolution?
  function matches(typed) {
    const s = dmm.state();
    if (s.overload) return 'The display shows OL. Bring a reading back first.';
    const close = Math.abs(typed - s.value) <= Math.max(0.005 * Math.abs(s.value), 3 * s.resolution);
    return close || 'That is not what the display shows. Read all the digits and convert to the unit asked for.';
  }

  /* ───────── steps that recur ───────── */

  // A step that presses a function key.
  function functionStep(id, label, text, after) {
    return { text, after, target: fnKey(id), show: () => press(fnKey(id)),
      done: () => need([dmm.state().fn === id, `Press the ${label} key.`]) };
  }

  // A step that places one probe.
  function probeStep(side, name, text, after) {
    return { text, after, target: node(name), show: () => page.set({ [side]: name }),
      done: () => need(probeAt(side, name)) };
  }

  // A step that moves the red lead to another jack.
  function jackStep(id, legend, text, after, extra = () => []) {
    return { text, after, target: jack(id), show: () => press(jack(id)),
      done: () => need([dmm.state().red === id, `Click the jack marked ${legend}.`], ...extra()) };
  }

  /* ───────── the lessons ───────── */

  return [
    {
      id: 'first-dcv', title: 'A first DC voltage reading', time: 8,
      intro: '<p>Leads, function, probes and all the digits of a direct current (DC) voltage on a digital multimeter (DMM).</p>',
      setup() {
        prepare('ohm', { dut: 'divider' });
        press(jack('mA'));
      },
      steps: [
        jackStep('V', 'V Ω Hz', '<p>The black lead stays in the common (COM) jack. The red lead has been left in the mA (milliampere) jack. Click the jack marked <b>V Ω Hz</b> (Ω, capital omega: ohms; Hz: hertz).</p>',
          'The jack, not the function key, decides what the circuit is connected to. In V Ω Hz the meter is nearly an open circuit for voltage. The display shows OL (overload) because it is still measuring resistance and nothing is between the probes.'),
        functionStep('dcv', 'DC V', '<p>Select the function: press <b>DC V</b>.</p>',
          'The display changes to a voltage range and reads zero. The DC and AUTO marks mean direct current and automatic ranging: the meter chooses the range itself.'),
        probeStep('red', 'B', '<p>A voltmeter goes in parallel with the part, without opening the circuit. Click node <b>B</b> on the drawing to put the red probe there.</p>',
          'One probe alone gives no reading: a voltage is a difference between two points.'),
        probeStep('black', 'C', '<p>Now put the black probe on node <b>C</b>, the other end of R2.</p>',
          'The display shows the voltage of B measured from C: about 1.62 V, the share of the 9 V supply that falls across R2.'),
        { text: '<p>Read every digit on the display and type the voltage.</p>', target: SCREEN, input: 'Reading (V)',
          done: (typed) => (across('B', 'C') ? matches(typed) : 'Put the probes back on B and C.'),
          after: 'The meter shows up to 19999 counts, which is called 4½ digits. On the 2 V range one count is 0.0001 V. The last digit or two can differ from the calculated value because of the meter\'s accuracy and the tolerance of the parts.' },
        probeStep('red', 'A', '<p>Move the red probe to node <b>A</b>, the supply side of R1.</p>',
          'The meter now reads the whole supply, about 9 V. It moved to the 20 V range by itself, which leaves three decimals instead of four.'),
        probeStep('black', 'B', '<p>Move the black probe to node <b>B</b>.</p>',
          'This is the voltage across R1, about 7.38 V. Together with the 1.62 V across R2 it makes the 9 V of the supply.'),
        probeStep('red', 'C', '<p>Move the red probe to node <b>C</b>, so that the black probe is on the higher of the two points.</p>',
          'The minus sign means that the red probe is lower in voltage than the black one. The size is the voltage across R2. Nothing is harmed by probes the wrong way round on a digital meter.'),
      ],
      wrap: 'A voltage reading needs the red lead in V Ω Hz, the function DC V and two probes in parallel with the part. The sign is the red probe measured from the black one.',
    },
    {
      id: 'ranges', title: 'Ranges, resolution and overload', time: 8,
      intro: '<p>What the range changes on a direct current (DC) voltage reading, measured across R2 of a 5 V series loop: automatic and manual ranging, overload and resolution.</p>',
      setup() {
        prepare('dcv', { dut: 'loop', red: 'M', black: 'G' });
      },
      steps: [
        { text: '<p>R2 has about 3 V across it and the meter, on Auto, uses the 20 V range. Press <b>▼</b> once.</p>',
          target: rangeKey('down'), show: () => press(rangeKey('down')),
          done: () => need([dmm.state().range === '2 V' && !dmm.state().auto, 'Press ▼ until the range shown under the digits is 2 V.']),
          after: 'OL means overload: 3 V is more than the 2 V range can show (1.9999 V). It is not a reading of zero and nothing is damaged. The MAN mark shows that the range is now set by hand.' },
        { text: '<p>Go two ranges above the one you started on: press <b>▲</b> twice.</p>',
          target: rangeKey('up'), show: () => { press(rangeKey('up')); press(rangeKey('up')); },
          done: () => need([dmm.state().range === '200 V' && !dmm.state().auto, 'Press ▲ until the range shown under the digits is 200 V.']),
          after: 'The value fits easily, but only two decimals are left: one count is now 0.01 V.' },
        { text: '<p>Type the reading on this range.</p>', target: SCREEN, input: 'Reading (V)',
          done: (typed) => (dmm.state().range === '200 V' ? matches(typed) : 'Set the 200 V range again with ▲ or ▼.'),
          after: 'A range that is too high gives a correct but coarse number.' },
        { text: '<p>Press <b>Auto</b>.</p>', target: rangeKey('auto'), show: () => press(rangeKey('auto')),
          done: () => need([dmm.state().auto && dmm.state().range === '20 V', 'Press Auto.']),
          after: 'Auto picks the lowest range that does not overload, here 20 V, and so gives the most digits.' },
        { text: '<p>The resolution is the value of one count, a step of 1 in the last digit. Type it for this reading, in volts.</p>',
          target: SCREEN, input: 'One count (V)',
          done: (typed) => need([dmm.state().range === '20 V', 'Go back to Auto, which gives the 20 V range here.'],
            [Math.abs(typed - dmm.state().resolution) < 0.01 * dmm.state().resolution, 'Count the digits after the decimal point: a 1 in the last place is the answer.']),
          after: 'On the 20 V range one count is 0.001 V, or 1 mV (millivolt). A change smaller than that cannot be seen on this range.' },
        { text: '<p>Switch the 5 V supply off and watch the range.</p>', target: () => document.getElementById('loopOn').parentElement,
          show: () => page.set({ loopOn: false }),
          done: () => need([!page.get().loopOn, 'Clear the "5 V supply on" box.'], [dmm.state().auto && dmm.state().range === '200 mV', 'Leave the meter on Auto and across R2.']),
          after: 'Auto went down to the 200 mV range, where one count is 0.01 mV. A few counts either side of zero are the meter\'s own offset and flicker, not a voltage in the circuit.' },
      ],
      wrap: 'OL means the range is too low. A higher range than necessary loses digits. Auto finds the lowest range that holds the value; ▲ and ▼ fix the range by hand.',
    },
    {
      id: 'resistance', title: 'Resistance, and why the power must be off', time: 8,
      intro: '<p>How the meter measures ohms (Ω, capital omega) with a test current of its own, and what a powered circuit does to that reading.</p>',
      setup() {
        prepare('dcv', { dut: 'resistor', red: 'A', black: 'B' });
      },
      steps: [
        functionStep('ohm', 'Ω', '<p>A loose 3.01 kΩ resistor is between the probes. Press <b>Ω</b>.</p>',
          'The meter drives a known current (here 100 µA; µ, mu, means one millionth) through whatever is between the probes, measures the voltage that results and displays voltage divided by current.'),
        { text: '<p>Type the resistance shown. Write k for thousand, as in 1.5k.</p>', target: SCREEN, input: 'Resistance (Ω)',
          done: (typed) => (across('A', 'B') && page.get().dut === 'resistor' ? matches(typed) : 'Keep the probes on the loose resistor, A and B.'),
          after: 'The part is within 1% of 3.01 kΩ, so 2.980 kΩ to 3.040 kΩ is expected. The reading also contains the test leads, about 0.3 Ω, which is less than one count here.' },
        { text: '<p>Swap the part: choose <b>47 kΩ</b> in the Part list.</p>', target: '#resPart', show: () => page.set({ resPart: '47000' }),
          done: () => need([page.get().resPart === '47000', 'Choose 47 kΩ in the Part list.'], [dmm.state().range === '200 kΩ', 'Put the probes on A and B with the meter on Auto.']),
          after: 'Auto went up to the 200 kΩ range and lowered the test current to 10 µA, so that the voltage across the part stays small.' },
        { text: '<p>Now a resistor that is soldered into a working circuit. Press the <b>Divider</b> button.</p>', target: '[data-dut="divider"]',
          show: () => page.set({ dut: 'divider' }),
          done: () => need([page.get().dut === 'divider', 'Press the Divider button under the meter.'], [page.get().divOn, 'Leave the 9 V supply on for now.']),
          after: 'The probes are off the new circuit, and with nothing between them the meter shows OL (overload) on its highest range.' },
        probeStep('red', 'B', '<p>The target is R2, 2.2 kΩ. Put the red probe on node <b>B</b>.</p>', 'One end of R2 is connected.'),
        probeStep('black', 'C', '<p>Put the black probe on node <b>C</b>. The supply is still on.</p>',
          'The display is not 2.2 kΩ. It shows megohms (MΩ): the circuit already holds about 1.6 V across R2, and the meter divides that by its test current of 0.1 µA as if it had produced it. On another range the wrong number would be different.'),
        { text: '<p>Switch the 9 V supply off.</p>', target: () => document.getElementById('divOn').parentElement, show: () => page.set({ divOn: false }),
          done: () => need([!page.get().divOn, 'Clear the "9 V supply on" box.'], probeAt('red', 'B'), probeAt('black', 'C'),
            [!dmm.state().overload && Math.abs(dmm.state().value - 2200) < 50, 'Leave the meter on Ω and Auto.']),
          after: 'About 2.2 kΩ. R1 ends at the switched-off supply and carries no current here. In other circuits another path can remain in parallel with the part, so lift one end of a resistor when its value matters.' },
      ],
      wrap: 'An ohmmeter supplies its own test current. Measure resistance with the circuit unpowered, and check whether another path is in parallel with the part.',
    },
    {
      id: 'current', title: 'Current: break the loop', time: 9,
      intro: '<p>A direct current (DC) is measured by putting the meter in series: the red lead moves to a current jack and the circuit is opened for the meter.</p>',
      setup() {
        prepare('dcv', { dut: 'loop' });
      },
      steps: [
        jackStep('mA', 'mA', '<p>With the probes off the circuit, move the red lead to the <b>mA</b> (milliampere) jack.</p>',
          'Between the two leads there is now about 1 Ω (Ω, capital omega: ohm) and a 400 mA fuse: almost a piece of wire. The probes must never be placed across a supply or a part in this state.'),
        functionStep('dci', 'DC I', '<p>Press <b>DC I</b>.</p>',
          'I stands for current. The display is in amperes. It reads zero because no current is passing through the meter.'),
        { text: '<p>Open the loop where the meter will go: press <b>Break between R1 and R2</b>.</p>', target: '[data-break="mid"]',
          show: () => page.set({ gap: 'mid' }),
          done: () => need([page.get().gap === 'mid', 'Press "Break between R1 and R2".']),
          after: 'The loop is open between the new nodes M and N, so the current has stopped.' },
        { text: '<p>Close the loop through the meter: press <b>Insert the meter in the gap</b>.</p>', target: '#insert',
          show: () => press('#insert'),
          done: () => need([page.get().gap === 'mid' && across('M', 'N'), 'The probes must sit on M and N, one on each side of the break.']),
          after: 'The current of the loop now flows in at the red probe, through the meter and out at the black probe: about 9.07 mA.' },
        { text: '<p>Type the current in amperes. Write m for milli, as in 1.2m.</p>', target: SCREEN, input: 'Current (A)',
          done: (typed) => (across('M', 'N') && dmm.state().red === 'mA' ? matches(typed) : 'Keep the meter in the gap on the mA jack.'),
          after: 'The loop alone would carry 5 V / 550 Ω = 9.09 mA. The meter adds about 1 Ω and the leads 0.3 Ω, so slightly less flows. The voltage the meter takes from the circuit, here about 12 mV (millivolts) with the leads, is called the burden voltage.' },
        jackStep('10A', '10 A', '<p>Move the red lead to the <b>10 A</b> jack.</p>',
          'The 10 A jack has only 0.01 Ω, so its burden is smaller, but its lowest range is 2 A: 9.07 mA is left with two significant digits. Use this jack for currents above 400 mA.',
          () => [[dmm.state().range === '2 A', 'Leave the meter on DC I and Auto.']]),
        jackStep('V', 'V Ω Hz', '<p>The current measurement is finished. Move the red lead back to <b>V Ω Hz</b>.</p>',
          'The current reads zero and the loop is open again, because this jack has 10 MΩ (megohms) between the leads. Moving the lead back at once protects the next voltage measurement from becoming a short circuit.'),
        { text: '<p>Restore the circuit: press <b>Close the loop</b>.</p>', target: '[data-break=""]', show: () => page.set({ gap: '' }),
          done: () => need([page.get().gap === '', 'Press "Close the loop".']),
          after: 'The wire is whole again and the loop current flows without the meter.' },
      ],
      wrap: 'Current: red lead in mA or 10 A, circuit broken, meter in the break. Afterwards the red lead goes back to V Ω Hz. The last lesson shows what the fuse is for.',
    },
    {
      id: 'ac', title: 'AC voltage and true RMS', time: 9,
      intro: '<p>What the meter reports for an alternating current (AC) signal: the root mean square (RMS) of the varying part, its frequency, and where the readings stop being valid.</p>',
      setup() {
        prepare('dcv', { dut: 'ac', acVpp: '5', red: 'S', black: 'G' });
      },
      steps: [
        functionStep('acv', 'AC V', '<p>The source is a sine wave of 5 Vpp (volts peak to peak) at 1 kHz (kilohertz). DC (direct current) V reads zero, its average. Press <b>AC V</b>.</p>',
          'AC V reports the RMS value: the steady voltage that would heat a resistor as much as this wave does.'),
        { text: '<p>Type the reading.</p>', target: SCREEN, input: 'Reading (V)',
          done: (typed) => (dmm.state().fn === 'acv' && across('S', 'G') ? matches(typed) : 'Use AC V with the probes on S and G.'),
          after: 'For a sine wave RMS = Vpp / (2√2) = 1.768 V. The generator has 50 Ω (Ω, capital omega: ohm) inside and drives a 1 kΩ load, so 1000/1050 of that arrives: 1.684 V.' },
        { text: '<p>Keep the amplitude and change the shape: choose <b>square</b> in the Wave list.</p>', target: '#acKind', show: () => page.set({ acKind: 'square' }),
          done: () => need([page.get().acKind === 'square', 'Choose square in the Wave list.'], [page.get().acFreq === '1000', 'Keep the frequency at 1 kHz.']),
          after: 'The same 5 Vpp now reads about 2.38 V. A square wave is always at its peak, so its RMS is Vpp / 2. A true RMS meter gets this right; the peak is the same but the heating is not.' },
        { text: '<p>Add a steady voltage under the wave: choose offset <b>1 V</b>.</p>', target: '#acOffset', show: () => page.set({ acOffset: '1' }),
          done: () => need([page.get().acOffset === '1', 'Choose 1 V in the Offset list.']),
          after: 'The AC reading does not move. The AC functions remove the average before they compute the RMS.' },
        functionStep('dcv', 'DC V', '<p>Press <b>DC V</b> to see the part that AC V removed.</p>',
          'About 0.952 V: the 1 V offset after the same 1000/1050 division. The two functions together describe the signal.'),
        functionStep('freq', 'Hz', '<p>Press <b>Hz</b> (hertz).</p>',
          'The counter reads the number of periods per second, 1 kHz.'),
        functionStep('acv', 'AC V', '<p>Press <b>AC V</b> again.</p>',
          'Back to about 2.38 V for the square wave at 1 kHz.'),
        { text: '<p>Raise the frequency: choose <b>500 kHz</b>.</p>', target: '#acFreq', show: () => page.set({ acFreq: '500000' }),
          done: () => need([page.get().acFreq === '500000', 'Choose 500 kHz in the Frequency list.'], [dmm.state().fn === 'acv', 'Keep the meter on AC V.']),
          after: 'The wave has the same amplitude but the meter reads only a fraction of it, with no warning. Its AC circuits stop following above about 200 kHz. Use an oscilloscope for fast signals.' },
      ],
      wrap: 'AC V is the true RMS of the signal with its average removed, and DC V is the average. Both are only as good as the meter\'s bandwidth.',
    },
    {
      id: 'continuity', title: 'Continuity and the resistance of the leads', time: 7,
      intro: '<p>The beeper for finding connections, and Rel (relative, or null) to take the test leads out of a small resistance in ohms (Ω, capital omega).</p>',
      setup() {
        prepare('dcv', { dut: 'resistor', resPart: '4.7', red: 'A' });
      },
      steps: [
        functionStep('cont', '•)))', '<p>The red probe is on node A of a loose 4.7 Ω resistor. Press <b>•)))</b>, the continuity key.</p>',
          'OL (overload): with one probe free there is no path. Continuity is a resistance measurement on one fixed range that also sounds a tone.'),
        probeStep('black', 'A', '<p>Touch the black probe to node <b>A</b> too, so that the probe tips meet.</p>',
          'The tone sounds (the Beeper key mutes it) and the •))) mark lights below 30 Ω. The number, about 0.3 Ω, is the two test leads. This test shows that the leads and the meter work.'),
        functionStep('ohm', 'Ω', '<p>Press <b>Ω</b> to read the leads on the resistance function.</p>',
          'The 200 Ω range reads the leads alone. Every small resistance measured now would be high by this amount.'),
        { text: '<p>With the probes still together, press <b>Rel</b>.</p>', target: rangeKey('rel'), show: () => press(rangeKey('rel')),
          done: () => need([across('A', 'A'), 'Put both probes on node A first.'],
            [dmm.state().rel && dmm.state().relRef > 0.1 && dmm.state().relRef < 1, 'Press Rel while the display shows the leads.']),
          after: 'Rel stored the reading and now subtracts it: the display is zero and the REL mark is on. The range is fixed while Rel is active.' },
        probeStep('black', 'B', '<p>Move the black probe to node <b>B</b>.</p>',
          'About 4.7 Ω: the resistor alone, with the leads subtracted.'),
        functionStep('cont', '•)))', '<p>Press <b>•)))</b> again with the resistor between the probes.</p>',
          'It beeps, and reads about 5 Ω because changing function ended Rel. A beep means less than 30 Ω, not zero ohms.'),
        { text: '<p>Choose <b>330 Ω</b> in the Part list.</p>', target: '#resPart', show: () => page.set({ resPart: '330' }),
          done: () => need([page.get().resPart === '330', 'Choose 330 Ω in the Part list.'], [dmm.state().fn === 'cont', 'Keep the meter on continuity.']),
          after: 'No tone, and OL because 330 Ω is above the continuity range. Silence does not prove an open circuit; measure on Ω to find out.' },
      ],
      wrap: 'Continuity answers whether two points are joined by a low resistance. Rel removes a stored reading, here the test leads, from the readings that follow.',
    },
    {
      id: 'minmax-hold', title: 'Min/Max and Hold', time: 7,
      intro: '<p>Two keys for readings you cannot watch: Min/Max keeps the extremes of a changing value and Hold freezes the display. The value here is the direct current (DC) offset of a generator.</p>',
      setup() {
        prepare('dcv', { dut: 'ac', acOffset: '0.5', red: 'S', black: 'G' });
      },
      steps: [
        { text: '<p>DC V shows the average of the generator\'s wave. Press <b>Min/Max</b>.</p>', target: rangeKey('minmax'), show: () => press(rangeKey('minmax')),
          done: () => need([dmm.state().minmax === 'max', 'Press Min/Max until the MAX mark is lit.']),
          after: 'The MAX mark is on and the meter records from this moment. The range is fixed, here 2 V.' },
        { text: '<p>Choose offset <b>1 V</b>.</p>', target: '#acOffset', show: () => page.set({ acOffset: '1' }),
          done: () => need([page.get().acOffset === '1', 'Choose 1 V in the Offset list.'], [dmm.state().minmax === 'max', 'Keep Min/Max on MAX.']),
          after: 'The maximum rose to about 0.952 V, the 1 V offset after the generator\'s output resistance.' },
        { text: '<p>Choose offset <b>−2 V</b>.</p>', target: '#acOffset', show: () => page.set({ acOffset: '-2' }),
          done: () => need([page.get().acOffset === '-2', 'Choose −2 V in the Offset list.'], [dmm.state().minmax === 'max', 'Keep Min/Max on MAX.']),
          after: 'The input is now about −1.9 V, but the display keeps the largest value seen.' },
        { text: '<p>Press <b>Min/Max</b> again.</p>', target: rangeKey('minmax'), show: () => press(rangeKey('minmax')),
          done: () => need([dmm.state().minmax === 'min', 'Press Min/Max until the MIN mark is lit.']),
          after: 'The smallest value recorded, about −1.9 V.' },
        { text: '<p>Press <b>Min/Max</b> a third time.</p>', target: rangeKey('minmax'), show: () => press(rangeKey('minmax')),
          done: () => need([dmm.state().minmax === null, 'Press Min/Max until neither MAX nor MIN is lit.']),
          after: 'The live reading and automatic ranging are back. The recorded extremes are discarded.' },
        { text: '<p>Press <b>Hold</b>.</p>', target: rangeKey('hold'), show: () => press(rangeKey('hold')),
          done: () => need([dmm.state().hold, 'Press Hold.']),
          after: 'The HOLD mark is on and the number on the display is frozen.' },
        { text: '<p>Choose offset <b>1 V</b> again.</p>', target: '#acOffset', show: () => page.set({ acOffset: '1' }),
          done: () => need([page.get().acOffset === '1', 'Choose 1 V in the Offset list.'], [dmm.state().hold, 'Keep Hold on.']),
          after: 'The display still shows about −1.9 V. A held number says nothing about what is at the probes now.' },
        { text: '<p>Release the display: press <b>Hold</b> again.</p>', target: rangeKey('hold'), show: () => press(rangeKey('hold')),
          done: () => need([!dmm.state().hold, 'Press Hold once more.']),
          after: 'The live reading returns, about 0.952 V.' },
      ],
      wrap: 'Min/Max reports extremes since it was switched on, and Hold freezes one reading. Both marks on the display say that the number is not the present value.',
    },
    {
      id: 'in-circuit', title: 'The meter as part of the circuit', time: 9,
      intro: '<p>The resistance between the leads changes what is measured: 10 MΩ (megohms; Ω, capital omega: ohm) on voltage, and about 1 Ω on the current jack, which has a fuse.</p>',
      setup() {
        prepare('dcv', { dut: 'divider', divSet: 'high', red: 'B', black: 'C' });
      },
      steps: [
        { text: '<p>R1 and R2 are both 1 MΩ, so the divider rule gives 4.5 V across R2 from the 9 V direct current (DC) supply. Type what the meter reads.</p>',
          target: SCREEN, input: 'Reading (V)',
          done: (typed) => (page.get().divSet === 'high' && page.get().divOn && across('B', 'C') ? matches(typed) : 'Use the 1 MΩ resistors, supply on, probes on B and C.'),
          after: 'About 4.29 V. The meter\'s 10 MΩ is in parallel with R2, which makes 0.909 MΩ, and 9 V × 0.909 / 1.909 = 4.29 V. The reading is correct for the circuit with the meter on it.' },
        probeStep('red', 'A', '<p>Check the supply: move the red probe to node <b>A</b>.</p>',
          'About 9.00 V. The supply has not sagged: its resistance is far below 10 MΩ. The loading shows only where the circuit\'s resistances are comparable with the meter\'s.'),
        { text: '<p>Choose <b>R1 10 kΩ, R2 2.2 kΩ</b> in the Resistors list.</p>', target: '#divSet', show: () => page.set({ divSet: 'low' }),
          done: () => need([page.get().divSet === 'low', 'Choose 10 kΩ and 2.2 kΩ in the Resistors list.']),
          after: 'The supply reading stays at 9 V.' },
        probeStep('red', 'B', '<p>Move the red probe back to node <b>B</b>.</p>',
          'About 1.62 V, as the divider rule predicts: 10 MΩ in parallel with 2.2 kΩ changes it by less than one count in a thousand.'),
        probeStep('red', 'A', '<p>Move the red probe to node <b>A</b> again, across the supply. This sets up the most common mistake with a multimeter.</p>',
          'The meter reads 9 V and does no harm here: it is a 10 MΩ voltmeter.'),
        { text: '<p>Move the red lead to the <b>mA</b> (milliampere) jack while the probes stay across the supply. On a real bench, never do this.</p>',
          target: jack('mA'), show: () => press(jack('mA')),
          done: () => need([across('A', 'C') && page.get().divOn, 'Keep the probes on A and C with the supply on.'], [dmm.state().blown, 'Click the jack marked mA.']),
          after: 'About 1 Ω was put across 9 V: several amperes, far above 400 mA, and the fuse blew at once. The display still says DC V: the function key does not protect the circuit.' },
        jackStep('V', 'V Ω Hz', '<p>First remove the cause: move the red lead back to <b>V Ω Hz</b>.</p>',
          'Voltage reads again, because the V Ω Hz jack does not use the fuse. The fuse is still blown, and every reading on the mA jack would be zero.'),
        { text: '<p>Press <b>Replace fuse</b> under the meter.</p>', target: '#fuseBtn', show: () => dmm.replaceFuse(),
          done: () => need([!dmm.state().blown, 'Press "Replace fuse".'], [dmm.state().red === 'V', 'Keep the red lead in V Ω Hz, or the new fuse blows too.']),
          after: 'The mA jack works again. With a blown fuse the usual sign is a current reading of zero in a circuit that should carry current.' },
      ],
      wrap: 'The meter is a resistor between its leads: 10 MΩ for voltage, which matters in high-resistance circuits, and about 1 Ω for current, which is a short circuit if it is placed across a source.',
    },
  ];
}
