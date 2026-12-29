'use strict';
// Turns rows copied from a spreadsheet (tab between cells) into cards: layout, title, text, copies, numbers.
(function (root) {
  const Cards = typeof module !== 'undefined' ? require('./cards.js') : root.Cards;
  // Splits pasted text into rows of cells. A cell with a line break or a tab comes in "quotes".
  function rows(input) {
    const text = String(input).replace(/\r\n?/g, '\n');
    const out = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
      } else if (c === '"' && cell === '' && closes(text, i)) quoted = true;
      else if (c === '\t') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); out.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); out.push(row); }
    return out;
  }
  // Quotes wrap a cell only when a spreadsheet had to add them: a line break, a tab or doubled quotes
  // inside. Else they are the designer's own words, such as "Run!", and stay.
  function closes(text, start) {
    for (let i = start + 1; i < text.length; i += 1) {
      if (text[i] !== '"') continue;
      if (text[i + 1] === '"') { i += 1; continue; }
      const ends = i + 1 === text.length || text[i + 1] === '\t' || text[i + 1] === '\n';
      const inside = text.slice(start + 1, i);
      // A new card row inside means this quote was never closed: keep the rows apart.
      return ends && /[\t\n]|""/.test(inside) && !/\n(text|picture|stat)\t/i.test(inside);
    }
    return false;
  }
  // "Cost=3, Attack=2" into stats. Returns null when it cannot be read.
  function numbers(cell) {
    const parts = cell.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 4) return null;
    const out = [];
    for (const part of parts) {
      const m = /^(.+?)\s*[=:]\s*(\d+)$/.exec(part);
      if (!m || m[1].length > 20 || !Cards.wholeNumber(m[2], 0, 999)) return null;
      out.push({ name: m[1], value: m[2] });
    }
    return out;
  }
  function parse(input, nextId) {
    const cards = [], bad = [];
    rows(input).forEach((cells, index) => {
      const row = index + 1;
      if (cells.every((c) => !c.trim())) return;
      const [layoutCell = '', title = '', text = '', copies = '', nums = '', ...rest] = cells;
      const layout = layoutCell.trim().toLowerCase();
      if (row === 1 && layout === 'layout') return;
      const stats = numbers(nums);
      let why = '';
      if (!Cards.LAYOUTS.includes(layout)) why = 'the first column must say text, picture or stat';
      else if (!title.trim()) why = 'there is no title';
      else if (copies.trim() && !Cards.wholeNumber(copies, 1, 99)) why = 'copies must be 1 to 99';
      else if (!stats) why = 'numbers must look like Cost=3, Attack=2 (up to 4, names up to 20 letters, each 0 to 999)';
      else if (stats.length && layout !== 'stat') why = 'only stat cards take numbers';
      else if (rest.some((c) => c.trim())) why = 'there are more than five columns';
      if (why) { bad.push({ row, why }); return; }
      cards.push({ ...Cards.newCard(nextId(), layout), title: title.trim(), text, copies: copies.trim() || '1', stats });
    });
    return { cards, bad };
  }
  const api = { rows, numbers, parse };
  if (typeof module !== 'undefined') module.exports = api; else root.Paste = api;
})(this);
