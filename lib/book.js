// B EE 200 course text: what every chapter page shares. A chapter calls initChapter('<slug>') once.
//
// initChapter fills in, from textbook/chapters.js:
//   #crumb     links to the hub and the contents page
//   #chapno    "Chapter 7 · DC Circuits"
//   #uses      the labs that use the chapter and the parallel reading in Nilsson and Riedel
//   #toc       links to the chapter's sections
//   #chapnav   previous and next chapter
// and it numbers, in document order:
//   section[id] > h2            "7.3 Title"   (sections with class "nonum" are skipped)
//   figure > figcaption         "Figure 7.2. caption"
//   .example > h3               "Example 7.1. title"
// Then it typesets the math: \( ... \) inline and \[ ... \] displayed, written in LaTeX.
// Call renderMath(element) after a script writes new math into the page.

import { CHAPTERS, PARTS } from '../textbook/chapters.js';

// Typeset the LaTeX inside `element` with KaTeX (loaded by the page's two script tags).
export function renderMath(element) {
  window.renderMathInElement(element, {
    delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }],
    throwOnError: false,
  });
}

// Put "N.k" numbers on sections, figures and examples.
function numberParts(n) {
  let sections = 0, figures = 0, examples = 0;
  const toc = document.getElementById('toc');
  document.querySelectorAll('section[id]:not(.nonum) > h2').forEach((h2) => {
    sections += 1;
    const title = h2.innerHTML;
    h2.innerHTML = `<span class="secno">${n}.${sections}</span> ${title}`;
    if (toc) {
      const item = document.createElement('li');
      item.innerHTML = `<a href="#${h2.parentElement.id}">${n}.${sections} · ${title}</a>`;
      toc.appendChild(item);
    }
  });
  document.querySelectorAll('figure > figcaption').forEach((cap) => {
    figures += 1;
    cap.innerHTML = `<b>Figure ${n}.${figures}.</b> ${cap.innerHTML}`;
  });
  document.querySelectorAll('.example > h3').forEach((h3) => {
    examples += 1;
    h3.innerHTML = `Example ${n}.${examples}. ${h3.innerHTML}`;
  });
}

// One "previous" or "next" link, or an empty placeholder at either end of the book.
function navLink(chapter, number, label) {
  if (!chapter) return '<span></span>';
  return `<a href="${chapter.slug}.html"><span class="dim">${label}</span><b>${number} · ${chapter.title}</b></a>`;
}

export function initChapter(slug) {
  const index = CHAPTERS.findIndex((c) => c.slug === slug);
  const chapter = CHAPTERS[index];
  const n = index + 1;
  const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };

  set('crumb', '<a href="../index.html">← course hub</a> · <a href="index.html">Course text</a>');
  set('chapno', `Chapter ${n} · ${PARTS[chapter.part]}`);
  const labs = chapter.labs.map(([label, path]) => `<a href="../${path}">${label}</a>`).join(', ');
  set('uses', `<b>Used in:</b> ${labs}` + (chapter.book ? ` · <b>Parallel reading:</b> ${chapter.book.replace('NR', 'Nilsson and Riedel,')}` : ''));
  set('chapnav', navLink(CHAPTERS[index - 1], n - 1, '← previous') + navLink(CHAPTERS[index + 1], n + 1, 'next →'));

  numberParts(n);
  renderMath(document.body);
}
