// B EE 200 course text: the list of chapters, in reading order. The contents page, the chapter
// numbers, and the previous and next links of every chapter are all built from this list.
//   slug:  the chapter is textbook/<slug>.html
//   labs:  companion pages that use the chapter, as [label, path from the web root]
//   book:  the parallel reading in Nilsson and Riedel, Electric Circuits (NR), if there is one

export const PARTS = ['DC Circuits', 'AC Circuits', 'Transient Circuits', 'Instruments and Simulation'];

const E1 = ['Equipment Exercise I', 'labs/E1-equipment/index.html'];
const L1 = ['Lab 1', 'labs/L1-resistance-dividers/index.html'];
const L2 = ['Lab 2', 'labs/L2-thevenin/index.html'];
const L3 = ['Lab 3', 'labs/L3-bridges/index.html'];
const E2 = ['Equipment Exercise II', 'labs/E2-scope/index.html'];
const L4 = ['Lab 4', 'labs/L4-impedance/index.html'];
const L5 = ['Lab 5', 'labs/L5-ac-power/index.html'];
const L6 = ['Lab 6', 'labs/L6-filters/index.html'];
const L7 = ['Lab 7', 'labs/L7-first-order/index.html'];
const L8 = ['Lab 8', 'labs/L8-rlc/index.html'];
const P1 = ['Design Project I', 'projects/P1-dc.html'];
const P2 = ['Design Project II', 'projects/P2-ac.html'];
const P3 = ['Design Project III', 'projects/P3-transient.html'];

export const CHAPTERS = [
  { slug: 'circuit-variables', part: 0, title: 'Voltage, Current, Power and Resistance',
    blurb: 'Charge and energy, the passive sign convention, ideal sources, Ohm\'s law, real resistors and their power ratings.',
    labs: [E1], book: 'NR Ch. 1, Ch. 2' },
  { slug: 'kirchhoffs-laws', part: 0, title: 'Kirchhoff\'s Laws and Simple Resistive Circuits',
    blurb: 'The current and voltage laws, series and parallel combinations, voltage and current dividers, loading.',
    labs: [E1, L1], book: 'NR Ch. 2, Ch. 3' },
  { slug: 'measurement-and-uncertainty', part: 0, title: 'Measurement and Uncertainty',
    blurb: 'Accuracy, resolution and tolerance, significant digits, how uncertainty carries through a calculation, comparing a measurement with a prediction.',
    labs: [E1, L1] },
  { slug: 'node-and-mesh-analysis', part: 0, title: 'Node Voltages, Mesh Currents and Superposition',
    blurb: 'Two systematic methods for any linear circuit, dependent sources, and solving one source at a time.',
    labs: [L2], book: 'NR Ch. 4' },
  { slug: 'thevenin-and-norton', part: 0, title: 'Thevenin and Norton Equivalents',
    blurb: 'Source transformations, the equivalent seen from two terminals, load lines, maximum power transfer.',
    labs: [L2], book: 'NR Ch. 4' },
  { slug: 'bridges-and-delta-wye', part: 0, title: 'Bridge Circuits and Delta-Wye Transformations',
    blurb: 'The Wheatstone bridge, balance and sensitivity, resistive sensors, converting between delta and wye.',
    labs: [L3, P1], book: 'NR 3.6, 3.7' },
  { slug: 'operational-amplifiers', part: 0, title: 'The Operational Amplifier',
    blurb: 'The ideal op amp rules, the buffer, inverting, noninverting, summing and difference amplifiers, saturation and other limits of a real part.',
    labs: [P1], book: 'NR Ch. 5' },

  { slug: 'sinusoids-and-signals', part: 1, title: 'Sinusoids and Periodic Signals',
    blurb: 'Amplitude, frequency and phase, peak and root mean square values, offset, square and triangle waves, decibels.',
    labs: [E2], book: 'NR 9.1, 9.2' },
  { slug: 'capacitors-and-inductors', part: 1, title: 'Capacitors and Inductors',
    blurb: 'Stored energy, the current and voltage relations, combinations, continuity rules, and what real parts add.',
    labs: [L4, L7], book: 'NR Ch. 6' },
  { slug: 'phasors-and-impedance', part: 1, title: 'Phasors and Impedance',
    blurb: 'Complex numbers for circuits, the phasor transform, impedance and admittance, solving AC circuits with the DC methods.',
    labs: [L4, L5], book: 'NR Ch. 9' },
  { slug: 'ac-power', part: 1, title: 'Power in AC Circuits',
    blurb: 'Instantaneous, average and reactive power, complex power, power factor and its correction, maximum average power transfer.',
    labs: [L5], book: 'NR Ch. 10' },
  { slug: 'frequency-response-and-filters', part: 1, title: 'Frequency Response and Passive Filters',
    blurb: 'Transfer functions, low-pass and high-pass filters, the cutoff frequency, Bode plots, cascading stages.',
    labs: [L6], book: 'NR Ch. 14' },
  { slug: 'resonance', part: 1, title: 'Resonance',
    blurb: 'Series and parallel resonant circuits, quality factor and bandwidth, band-pass and band-reject filters, the effect of winding resistance.',
    labs: [L5, L6, P2], book: 'NR Ch. 14' },
  { slug: 'active-filters', part: 1, title: 'Op Amp Circuits with Capacitors',
    blurb: 'Active low-pass and high-pass filters, the integrator and the differentiator, gain with filtering, limits set by the op amp.',
    labs: [P2, P3], book: 'NR Ch. 15, 7.7' },

  { slug: 'first-order-circuits', part: 2, title: 'First-Order Circuits',
    blurb: 'Natural and step responses of RC and RL circuits, the time constant, the general solution, square-wave drive.',
    labs: [L7], book: 'NR Ch. 7' },
  { slug: 'second-order-circuits', part: 2, title: 'Second-Order Circuits',
    blurb: 'The series and parallel RLC circuits, the characteristic equation, overdamped, critically damped and underdamped responses.',
    labs: [L8], book: 'NR Ch. 8' },
  { slug: 's-domain', part: 2, title: 'The s Domain and Transfer Functions',
    blurb: 'The Laplace transform for circuits, impedance in s, poles and zeros, and how one function gives both the step response and the frequency response.',
    labs: [L8, P3], book: 'NR Ch. 12, Ch. 13' },

  { slug: 'inside-the-instruments', part: 3, title: 'Inside the Instruments',
    blurb: 'How a multimeter, a bench supply, a function generator and an oscilloscope work, and the measurement errors each design causes.',
    labs: [E1, E2] },
  { slug: 'how-a-simulator-works', part: 3, title: 'How a Circuit Simulator Works',
    blurb: 'What LTspice does with a schematic: the node equations as a matrix, operating point, AC sweep, and stepping through time.',
    labs: [['LTspice quick start', 'guides/ltspice.html']] },
];
