// B EE 200 virtual bench: step-by-step lessons on an instrument page.
//
// createWalkthrough(element, { storageKey, lessons }) -> { start(id), stop(), active() }
//   element   where the list of lessons is drawn
//   lessons   [{ id, title, time, intro, setup(), steps, wrap }]
//     title   plain text
//     time    minutes, a number
//     intro   HTML: the idea of the lesson, shown in the list and when the lesson starts
//     setup   puts the panels in the lesson's starting state
//     steps   [{ text, target, done, after, input?, show? }]
//       text    HTML: what to do, one action
//       target  a CSS selector, an element, a list of either, or a function returning any of these:
//               the control(s) to ring on the panel while the step is open
//       done    done(value) -> true, or a sentence saying what is still missing. Called several times
//               a second, so it must only read state. `value` is the typed number when the step has `input`.
//       after   HTML shown once the step is done: what changed on the display and why
//       input   label of a number the student types; such a step is checked when Check is pressed
//       show    optional: show() carries the step out on the panel, for a student who is stuck
//     wrap    HTML shown when the last step is done: what the lesson established
// The open step sits in a bar docked to the bottom of the window, so the panel stays in view.
// Finished lessons are remembered in localStorage under storageKey.

import { parseEng } from '../lib/ui.js';

const POLL_MS = 250;

// Make an element with attributes and text, and append it to `parent`.
function make(tag, attrs = {}, parent = null, text = null) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (text !== null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

// The elements a step's target names.
function resolveTargets(target) {
  const value = typeof target === 'function' ? target() : target;
  const list = Array.isArray(value) ? value : [value];
  const found = [];
  for (const item of list) {
    if (!item) continue;
    if (typeof item === 'string') found.push(...document.querySelectorAll(item));
    else found.push(item);
  }
  return found;
}

export function createWalkthrough(element, { storageKey, lessons }) {
  let finished = new Set();
  try { finished = new Set(JSON.parse(localStorage.getItem(storageKey)) || []); } catch { finished = new Set(); }
  let lesson = null;             // the open lesson
  let index = 0;                 // its open step
  let stepDone = false;
  let timer = null;
  let ringed = [];

  /* ───────── the list of lessons ───────── */

  element.textContent = '';
  const count = make('p', { class: 'wt-count', role: 'status' }, element);
  const list = make('ol', { class: 'wt-lessons' }, element);
  const cards = new Map();
  for (const entry of lessons) {
    const li = make('li', { class: 'wt-lesson', 'data-lesson': entry.id }, list);
    const head = make('div', { class: 'wt-lesson-head' }, li);
    make('b', {}, head, entry.title);
    make('span', { class: 'wt-time' }, head, `${entry.steps.length} steps · about ${entry.time} min`);
    make('div', { class: 'wt-intro' }, li).innerHTML = entry.intro;
    const key = make('button', { type: 'button', class: 'wt-start' }, li, 'Start lesson');
    key.addEventListener('click', () => start(entry.id));
    cards.set(entry.id, { li, key });
  }

  // Keep the finished lessons; a browser that refuses storage keeps them for this visit only.
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify([...finished])); } catch { /* private window */ }
  }

  // Show which lessons are finished and which one is open.
  function refreshList() {
    count.textContent = `${lessons.filter((l) => finished.has(l.id)).length} of ${lessons.length} lessons finished`;
    for (const entry of lessons) {
      const card = cards.get(entry.id);
      card.li.classList.toggle('done', finished.has(entry.id));
      card.li.classList.toggle('open', lesson === entry);
      card.key.textContent = lesson === entry ? 'Restart lesson' : finished.has(entry.id) ? 'Repeat lesson' : 'Start lesson';
    }
  }

  /* ───────── the docked bar ───────── */

  const bar = make('div', { class: 'wt-bar', role: 'region', 'aria-label': 'Lesson step', hidden: '' }, document.body);
  const top = make('div', { class: 'wt-top' }, bar);
  const where = make('span', { class: 'wt-where' }, top);
  const dots = make('span', { class: 'wt-dots', 'aria-hidden': 'true' }, top);
  const closeKey = make('button', { type: 'button', class: 'wt-close', 'aria-label': 'Close the lesson' }, top, 'Close');
  const text = make('div', { class: 'wt-text' }, bar);
  const answer = make('div', { class: 'wt-answer', hidden: '' }, bar);
  const answerLabel = make('label', {}, answer);
  const answerName = make('span', {}, answerLabel);
  const answerBox = make('input', { type: 'text', inputmode: 'decimal', class: 'wt-in' }, answerLabel);
  const checkKey = make('button', { type: 'button', class: 'wt-check' }, answer, 'Check');
  const status = make('div', { class: 'wt-status', role: 'status', 'aria-live': 'polite' }, bar);
  const after = make('div', { class: 'wt-after', hidden: '' }, bar);
  const keys = make('div', { class: 'wt-keys' }, bar);
  const backKey = make('button', { type: 'button' }, keys, 'Back');
  const showKey = make('button', { type: 'button' }, keys, 'Show me');
  const findKey = make('button', { type: 'button' }, keys, 'Find the control');
  const nextKey = make('button', { type: 'button', class: 'wt-next' }, keys, 'Next');

  // Take the rings off the panel.
  function clearRings() {
    for (const node of ringed) node.classList.remove('wt-ring');
    ringed = [];
  }

  // Ring the controls of the open step.
  function ring() {
    clearRings();
    if (!lesson || stepDone) return;
    ringed = resolveTargets(lesson.steps[index].target);
    for (const node of ringed) node.classList.add('wt-ring');
  }

  // Bring the first ringed control into view, above the bar.
  function find() {
    ring();
    if (!ringed.length) return;
    // a panel wider than the window scrolls sideways inside its own box: settle that first, at once
    const drawn = ringed.find((node) => node.getClientRects().length) || ringed[0];
    drawn.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    let top = Infinity, bottom = -Infinity;
    for (const node of ringed) {
      const box = node.getBoundingClientRect();
      if (!box.width && !box.height) continue;      // not drawn at this window width
      top = Math.min(top, box.top);
      bottom = Math.max(bottom, box.bottom);
    }
    if (top === Infinity) return;
    // the part of the window that the bar leaves free
    const free = window.innerHeight - (bar.hidden ? 0 : bar.getBoundingClientRect().height);
    const wanted = Math.max(8, (free - (bottom - top)) / 2);
    window.scrollBy({ top: top - wanted, behavior: 'smooth' });
  }

  // The step is done: say so, explain, and let the student go on.
  function complete() {
    const step = lesson.steps[index];
    stepDone = true;
    clearRings();
    bar.classList.add('wt-ok');
    status.textContent = 'Done.';
    after.innerHTML = step.after || '';
    const last = index === lesson.steps.length - 1;
    if (last && lesson.wrap) after.innerHTML += `<p class="wt-wrap">${lesson.wrap}</p>`;
    after.hidden = !after.innerHTML;
    nextKey.disabled = false;
    nextKey.textContent = last ? 'Finish' : 'Next';
    showKey.hidden = true;
    findKey.hidden = true;
    if (last) {
      finished.add(lesson.id);
      save();
      refreshList();
    }
  }

  // Look at the panel: is the open step done, and if not, what is missing?
  function poll() {
    if (!lesson || stepDone) return;
    const step = lesson.steps[index];
    // a typed reading is checked when the student presses Check
    const result = step.input ? null : step.done();
    if (result === true) complete();
    else {
      if (result !== null && status.textContent !== result) status.textContent = result;
      // a control can be redrawn by the panel, and a target function can name a different control
      // as the step goes on: keep the ring on the live elements
      const now = resolveTargets(step.target);
      if (now.length !== ringed.length || now.some((node, k) => node !== ringed[k])) ring();
    }
  }

  // Check a typed reading.
  function checkAnswer() {
    const step = lesson.steps[index];
    const value = parseEng(answerBox.value.replace('−', '-'));
    const result = Number.isNaN(value) ? 'Enter a number first.' : step.done(value);
    if (result === true) complete();
    else status.textContent = result;
  }

  // Draw the open step in the bar.
  function showStep() {
    const step = lesson.steps[index];
    stepDone = false;
    bar.classList.remove('wt-ok');
    where.textContent = `${lesson.title} · step ${index + 1} of ${lesson.steps.length}`;
    dots.textContent = '';
    lesson.steps.forEach((unused, k) => make('i', { class: k < index ? 'past' : k === index ? 'now' : '' }, dots));
    text.innerHTML = step.text;
    answer.hidden = !step.input;
    answerName.textContent = step.input ? step.input + ' ' : '';
    answerBox.value = '';
    status.textContent = '';
    after.hidden = true;
    after.textContent = '';
    backKey.disabled = index === 0;
    nextKey.disabled = true;
    nextKey.textContent = index === lesson.steps.length - 1 ? 'Finish' : 'Next';
    showKey.hidden = !step.show;
    findKey.hidden = !step.target;
    ring();
    poll();
  }

  // Open a lesson at its first step.
  function start(id) {
    const entry = lessons.find((l) => l.id === id);
    if (!entry) return;
    lesson = entry;
    index = 0;
    entry.setup();
    bar.hidden = false;
    document.body.classList.add('wt-on');
    refreshList();
    showStep();
    clearInterval(timer);
    timer = setInterval(poll, POLL_MS);
    find();
  }

  // Close the open lesson.
  function stop() {
    clearInterval(timer);
    timer = null;
    clearRings();
    lesson = null;
    bar.hidden = true;
    document.body.classList.remove('wt-on');
    refreshList();
  }

  backKey.addEventListener('click', () => { if (index > 0) { index--; showStep(); } });
  nextKey.addEventListener('click', () => {
    if (index < lesson.steps.length - 1) { index++; showStep(); find(); } else stop();
  });
  showKey.addEventListener('click', () => { lesson.steps[index].show(); poll(); });
  findKey.addEventListener('click', find);
  closeKey.addEventListener('click', stop);
  checkKey.addEventListener('click', checkAnswer);
  answerBox.addEventListener('keydown', (event) => { if (event.key === 'Enter') checkAnswer(); });

  refreshList();
  return { start, stop, active: () => (lesson ? { lesson: lesson.id, step: index, done: stepDone } : null) };
}
