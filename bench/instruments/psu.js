// B EE 200 virtual bench: front panel of a triple-output linear DC power supply unit (PSU),
// CH1 and CH2 0 to 30 V, 0 to 3 A; CH3 fixed 5 V, 3 A.
//
//   const psu = createPsu(element, { onChange });
//
//   channels()        [{ on, vset, ilimit, vmax, imax }] for CH1, CH2, CH3, as the circuit sees them:
//                     series:   CH2 carries CH1's vset and ilimit
//                     parallel: CH1 ilimit and imax are doubled, CH2 has on: false
//   tracking()        'independent' | 'series' | 'parallel'
//   links()           pairs of posts joined inside the supply, which the host must wire:
//                     series [['CH1-', 'CH2+']], parallel [['CH1+', 'CH2+'], ['CH1-', 'CH2-']], else []
//   setReadback(ch, { v, i, mode })   ch is the index into channels() (0, 1, 2); mode 'cv' | 'cc' | 'off'.
//                     In parallel mode the total goes to index 0. CH3 has no meters, only the overload lamp.
//   state()           what the panel shows, for tutorials and tests
//   destroy()         remove the window listeners
//
// One convention throughout: a coarse and a fine knob for voltage (1 V and 10 mV a step) and for current
// (100 mA and 1 mA a step). Knobs: drag up or right, mouse wheel, click the right or left half,
// arrow keys (PageUp and PageDown move ten steps, Home and End go to the ends).
// With the output off, or with the LIMIT key on, the displays show the set voltage and current limit.

const SVG_NS = 'http://www.w3.org/2000/svg';
const VMAX = 30, IMAX = 3;

// Create an element with a class and text, and append it to `parent`.
function make(tag, cls, parent, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

// Create an SVG element with attributes and append it to `parent`.
function svg(name, attrs, parent) {
  const node = document.createElementNS(SVG_NS, name);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(node);
  return node;
}

// Which of the segments a to g are lit for each character.
const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc',
  7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
const SEGMENT_SHAPES = {
  a: '5,2 25,2 21,6 9,6', b: '26,3 26,23 22,19 22,7', c: '26,25 26,45 22,41 22,29', d: '5,46 25,46 21,42 9,42',
  e: '4,25 8,29 8,41 4,45', f: '4,3 8,7 8,19 4,23', g: '5,24 9,22 21,22 25,24 21,26 9,26',
};

// A four-digit seven-segment read-out. set('12.00') lights it; blank leading positions stay dark.
function sevenSegment(parent, cls) {
  const box = svg('svg', { viewBox: '0 0 138 48', class: 'psu-seg ' + cls, role: 'img' }, parent);
  const cells = [];
  for (let i = 0; i < 4; i++) {
    const g = svg('g', { transform: `translate(${i * 34},0) skewX(-5) translate(3,0)` }, box);
    const parts = {};
    for (const s in SEGMENT_SHAPES) parts[s] = svg('polygon', { points: SEGMENT_SHAPES[s] }, g);
    parts.dot = svg('circle', { cx: 29.5, cy: 44, r: 2.6 }, g);
    cells.push(parts);
  }
  return {
    set(text, label) {
      const chars = [];
      for (const c of text) {
        if (c === '.') chars[chars.length - 1].dot = true;
        else chars.push({ c, dot: false });
      }
      while (chars.length < 4) chars.unshift({ c: ' ', dot: false });
      cells.forEach((parts, i) => {
        for (const s in SEGMENT_SHAPES) parts[s].classList.toggle('lit', SEGMENTS[chars[i].c].includes(s));
        parts.dot.classList.toggle('lit', chars[i].dot);
      });
      box.setAttribute('aria-label', label + ' ' + text.trim());
    },
  };
}

// Round to a whole number of the smallest step and keep inside 0 to max.
function snap(value, step, max) {
  return Math.min(max, Math.max(0, Math.round(value / step) * step));
}

export function createPsu(element, options = {}) {
  const onChange = options.onChange || (() => {});
  const set = [{ v: 0, i: 1 }, { v: 0, i: 1 }];   // knob positions of CH1 and CH2
  let output = false;
  let mode = 'independent';
  let limitView = false;
  const readback = [null, null, null];
  const listeners = [];

  element.textContent = '';
  const root = make('div', 'pb-case psu-case', element);
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'DC power supply front panel');
  const head = make('div', 'pb-head', root);
  make('span', 'pb-title', head, 'DC Power Supply · 30 V 3 A × 2, 5 V 3 A');
  make('span', 'pb-sub', head, 'linear, triple output');
  const body = make('div', 'psu-body', root);

  /* ───────── knobs ───────── */

  // A rotary knob bound to one setting of one channel.
  function knob(parent, ch, quantity, grain) {
    const step = quantity === 'v' ? (grain === 'coarse' ? 1 : 0.01) : (grain === 'coarse' ? 0.1 : 0.001);
    const finest = quantity === 'v' ? 0.01 : 0.001;
    const max = quantity === 'v' ? VMAX : IMAX;
    const words = `CH${ch + 1} ${quantity === 'v' ? 'voltage' : 'current'} ${grain}`;
    const wrap = make('div', 'psu-knobwrap', parent);
    const dial = make('div', 'pb-knob psu-knob-' + grain, wrap);
    const cap = make('div', 'pb-knob-cap', dial);
    make('span', 'pb-knob-mark', cap);
    make('span', 'pb-knob-label', wrap, grain === 'coarse' ? 'Coarse' : 'Fine');
    dial.tabIndex = 0;
    dial.dataset.knob = `ch${ch + 1}-${quantity}-${grain}`;
    dial.setAttribute('role', 'slider');
    dial.setAttribute('aria-label', words);
    dial.setAttribute('aria-valuemin', '0');
    dial.setAttribute('aria-valuemax', String(max));

    // Move the setting by a number of steps.
    function turn(steps) {
      if (dial.getAttribute('aria-disabled') === 'true' || !steps) return;
      const next = snap(set[ch][quantity] + steps * step, finest, max);
      if (next === set[ch][quantity]) return;
      set[ch][quantity] = next;
      changed();
    }

    dial.addEventListener('keydown', (ev) => {
      const moves = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10, Home: -1e6, End: 1e6 };
      if (!(ev.key in moves)) return;
      ev.preventDefault();
      turn(moves[ev.key]);
    });
    dial.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      turn(ev.deltaY < 0 || ev.deltaX > 0 ? 1 : -1);
    }, { passive: false });

    let drag = null;
    dial.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      dial.focus();
      drag = { x: ev.clientX, y: ev.clientY, done: 0, moved: false };
    });
    const onMove = (ev) => {
      if (!drag) return;
      const travel = (ev.clientX - drag.x) - (ev.clientY - drag.y);
      if (Math.abs(travel) >= 3) drag.moved = true;
      const steps = Math.trunc(travel / 6);
      if (steps !== drag.done) {
        turn(steps - drag.done);
        drag.done = steps;
      }
    };
    const onUp = (ev) => {
      if (!drag) return;
      if (!drag.moved) {
        const box = dial.getBoundingClientRect();
        turn(ev.clientX >= box.left + box.width / 2 ? 1 : -1);
      }
      drag = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    listeners.push(['pointermove', onMove], ['pointerup', onUp]);

    return {
      paint(value, disabled) {
        // the coarse knob has end stops; the fine knob turns freely
        const angle = grain === 'coarse' ? -135 + 270 * value / max : (Math.round(value / step) * 18) % 360;
        cap.style.transform = `rotate(${angle}deg)`;
        dial.setAttribute('aria-valuenow', value.toFixed(quantity === 'v' ? 2 : 3));
        dial.setAttribute('aria-valuetext', value.toFixed(quantity === 'v' ? 2 : 3) + (quantity === 'v' ? ' volts' : ' amperes'));
        dial.setAttribute('aria-disabled', String(disabled));
      },
    };
  }

  // A binding post with its colour and mark.
  function post(parent, colour, mark, name) {
    const wrap = make('div', 'psu-post', parent);
    const pic = svg('svg', { viewBox: '0 0 40 40', class: 'psu-post-pic psu-post-' + colour, role: 'img', 'aria-label': name }, wrap);
    svg('circle', { cx: 20, cy: 20, r: 18, class: 'psu-post-nut' }, pic);
    svg('circle', { cx: 20, cy: 20, r: 12, class: 'psu-post-cap' }, pic);
    svg('circle', { cx: 20, cy: 20, r: 4.5, class: 'psu-post-hole' }, pic);
    make('span', 'psu-post-mark', wrap, mark);
  }

  // A lamp with a printed name.
  function lamp(parent, cls, name) {
    const wrap = make('span', 'psu-lamp ' + cls, parent);
    make('i', '', wrap);
    make('span', '', wrap, name);
    return wrap;
  }

  /* ───────── the two adjustable channels ───────── */

  function channel(ch) {
    const box = make('div', 'psu-channel', body);
    box.dataset.ch = String(ch + 1);
    const title = make('div', 'psu-chname', box);
    make('b', '', title, 'CH' + (ch + 1));
    const role = make('span', 'psu-role', title);
    const screens = make('div', 'pb-display psu-screens', box);
    const vRow = make('div', 'psu-screen', screens);
    const volts = sevenSegment(vRow, 'psu-volts');
    make('span', 'psu-unit', vRow, 'V');
    const iRow = make('div', 'psu-screen', screens);
    const amps = sevenSegment(iRow, 'psu-amps');
    make('span', 'psu-unit', iRow, 'A');
    const lamps = make('div', 'psu-lamps', screens);
    const cv = lamp(lamps, 'psu-green', 'CV');
    const cc = lamp(lamps, 'psu-red', 'CC');
    const vBlock = make('div', 'psu-knobs', box);
    make('span', 'psu-knobs-title', vBlock, 'Voltage');
    const vKnobs = [knob(vBlock, ch, 'v', 'coarse'), knob(vBlock, ch, 'v', 'fine')];
    const iBlock = make('div', 'psu-knobs', box);
    make('span', 'psu-knobs-title', iBlock, 'Current');
    const iKnobs = [knob(iBlock, ch, 'i', 'coarse'), knob(iBlock, ch, 'i', 'fine')];
    return { role, volts, amps, cv, cc, vKnobs, iKnobs };
  }
  const chan = [channel(0), channel(1)];

  /* ───────── CH3, tracking, output ───────── */

  const side = make('div', 'psu-side', body);
  const third = make('div', 'psu-block', side);
  third.dataset.control = 'ch3';
  make('b', 'psu-blockname', third, 'CH3');
  make('div', 'psu-fixed', third, '5 V  3 A fixed');
  const over = lamp(third, 'psu-red psu-over', 'Overload');

  // A push key that shows whether it is on.
  function key(parent, label, name, action, cls) {
    const b = make('button', 'pb-key ' + cls, parent, label);
    b.type = 'button';
    b.setAttribute('aria-label', name);
    b.title = name;
    b.addEventListener('click', action);
    return b;
  }

  const trackBox = make('div', 'psu-block', side);
  make('b', 'psu-blockname', trackBox, 'Tracking');
  const trackKeys = {};
  for (const [id, label, name] of [['independent', 'Indep', 'Independent channels'],
    ['series', 'Series', 'Series tracking'], ['parallel', 'Parallel', 'Parallel tracking']]) {
    trackKeys[id] = key(trackBox, label, name, () => { mode = id; readback.fill(null); changed(); }, 'psu-k-' + id);
  }
  const limitKey = key(side, 'Limit', 'Show the set voltage and current limit', () => { limitView = !limitView; paint(); }, 'psu-k-limit');
  const outputKey = key(side, 'Output', 'Output on or off', () => {
    output = !output;
    readback.fill(null);
    changed();
  }, 'psu-k-output');

  /* ───────── binding posts ───────── */

  const strip = make('div', 'psu-posts', root);
  const groups = [];
  // A pair of posts with the name of the output between them.
  function pair(name) {
    const g = make('div', 'psu-pair', strip);
    g.dataset.control = 'posts-' + name.toLowerCase();
    make('span', 'psu-pairname', g, name);
    const row = make('div', 'psu-pairrow', g);
    post(row, 'red', '+', name + ' positive post');
    post(row, 'black', '−', name + ' negative post');
    groups.push(g);
  }
  pair('CH1');
  const earth = make('div', 'psu-earth', strip);
  earth.dataset.control = 'post-gnd';
  make('span', 'psu-pairname', earth, 'GND');
  post(earth, 'green', '⏚', 'Earth ground post');
  pair('CH2');
  pair('CH3');
  const linkNote = make('div', 'psu-linknote', root);

  /* ───────── state and drawing ───────── */

  // The setting a channel actually works to, after tracking.
  function effective(ch) {
    if (ch === 2) return { v: 5, i: 3 };
    if (mode === 'series') return set[0];
    if (mode === 'parallel') return { v: set[0].v, i: 2 * set[0].i };
    return set[ch];
  }

  // Redraw and tell the host that the circuit has to be solved again.
  function changed() {
    paint();
    onChange();
  }

  function paint() {
    chan.forEach((c, ch) => {
      const slave = ch === 1 && mode !== 'independent';
      const idle = ch === 1 && mode === 'parallel';
      const value = effective(ch);
      const back = readback[ch];
      const measured = output && !limitView && !idle;
      const v = measured ? (back ? back.v : 0) : value.v;
      const i = measured ? (back ? back.i : 0) : value.i;
      c.volts.set(idle ? '----' : v.toFixed(2), `CH${ch + 1} ${measured ? 'output voltage' : 'set voltage'}`);
      c.amps.set(idle ? '----' : i.toFixed(3), `CH${ch + 1} ${measured ? 'output current' : 'current limit'}`);
      const state = output && back && !idle ? back.mode : 'off';
      c.cv.classList.toggle('on', state === 'cv');
      c.cc.classList.toggle('on', state === 'cc');
      c.cv.setAttribute('aria-label', 'Constant voltage lamp ' + (state === 'cv' ? 'lit' : 'dark'));
      c.cc.setAttribute('aria-label', 'Constant current lamp ' + (state === 'cc' ? 'lit' : 'dark'));
      c.role.textContent = idle ? 'paralleled with CH1' : slave ? 'follows CH1'
        : mode === 'parallel' ? '0 to 6 A' : mode === 'series' ? 'master' : '0 to 30 V, 0 to 3 A';
      // a following channel's knobs do nothing
      c.vKnobs.forEach((k) => k.paint(slave ? set[0].v : set[ch].v, slave));
      c.iKnobs.forEach((k) => k.paint(slave ? set[0].i : set[ch].i, slave));
    });
    over.classList.toggle('on', output && !!readback[2] && readback[2].mode === 'cc');
    over.setAttribute('aria-label', 'CH3 overload lamp ' + (over.classList.contains('on') ? 'lit' : 'dark'));
    for (const id in trackKeys) {
      trackKeys[id].classList.toggle('on', id === mode);
      trackKeys[id].setAttribute('aria-pressed', String(id === mode));
    }
    limitKey.classList.toggle('on', limitView);
    limitKey.setAttribute('aria-pressed', String(limitView));
    outputKey.classList.toggle('on', output);
    outputKey.setAttribute('aria-pressed', String(output));
    outputKey.textContent = output ? 'Output ON' : 'Output OFF';
    strip.dataset.tracking = mode;
    linkNote.textContent = mode === 'series' ? 'Series: CH1 − is joined to CH2 + inside the supply.'
      : mode === 'parallel' ? 'Parallel: CH2 is joined to CH1 inside the supply. Take the output from CH1.'
        : 'Independent: the three outputs float, none is joined to another or to GND.';
  }

  paint();

  return {
    channels() {
      const list = [0, 1, 2].map((ch) => {
        const value = effective(ch);
        return { on: output, vset: value.v, ilimit: value.i, vmax: ch === 2 ? 5 : VMAX, imax: ch === 2 ? 3 : IMAX };
      });
      if (mode === 'parallel') {
        list[0].imax = 2 * IMAX;
        list[1] = { on: false, vset: set[0].v, ilimit: set[0].i, vmax: VMAX, imax: IMAX };
      }
      return list;
    },
    tracking() {
      return mode;
    },
    links() {
      if (mode === 'series') return [['CH1-', 'CH2+']];
      if (mode === 'parallel') return [['CH1+', 'CH2+'], ['CH1-', 'CH2-']];
      return [];
    },
    setReadback(ch, reading) {
      readback[ch] = reading && reading.mode !== 'off' ? { v: reading.v, i: reading.i, mode: reading.mode } : null;
      paint();
    },
    state() {
      return {
        output, tracking: mode, limitView,
        set: set.map((s) => ({ ...s })),
        readback: readback.map((r) => (r ? { ...r } : null)),
      };
    },
    destroy() {
      for (const [type, fn] of listeners) window.removeEventListener(type, fn);
    },
  };
}
