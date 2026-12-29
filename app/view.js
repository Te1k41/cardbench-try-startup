'use strict';
// Draws cards, sheets and warnings. Card words go in as text, never as page code.
(function (root) {
  const { Cards, Icons } = root;
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const KIND = { text: 'Text card', picture: 'Picture card', stat: 'Stat card' };
  function card(c) {
    const node = el('div', 'card ' + c.layout);
    node.style.setProperty('--colour', Cards.COLOURS[c.colour]);
    const inner = el('div', 'inner');
    const title = el('h3');
    if (c.icon) title.append(Icons.svg(c.icon, 'badge'));
    title.append(el('span', '', c.title));
    inner.append(title);
    if (c.layout !== 'text' && c.picture) {
      const img = el('img');
      img.src = c.picture.data;
      img.alt = '';
      inner.append(img);
    }
    if (c.layout === 'stat') {
      const stats = el('div', 'stats');
      for (const s of c.stats) {
        if (!s.name.trim() && !s.value.trim()) continue;
        const chip = el('span');
        const icon = Icons.forStat(s.name);
        if (icon) chip.append(Icons.svg(icon));
        chip.append(el('small', '', s.name + ' '), el('b', '', s.value));
        stats.append(chip);
      }
      inner.append(stats);
    }
    if (c.layout === 'text' && c.icon) inner.append(Icons.svg(c.icon, 'emblem'));
    inner.append(el('p', 'body', c.text));
    node.append(inner);
    return node;
  }
  function back(deck) {
    const node = el('div', 'card back');
    node.style.setProperty('--colour', Cards.COLOURS[deck.backColour]);
    const inner = el('div', 'inner');
    inner.append(Icons.svg('star', 'emblem'), el('span', '', deck.name));
    node.append(inner);
    return node;
  }
  function fits(c) {
    const box = document.getElementById('measure');
    const node = card(c);
    box.replaceChildren(node);
    const inner = node.firstChild, body = inner.querySelector('.body');
    const inside = (n) => n.scrollHeight <= n.clientHeight + 1 && n.scrollWidth <= n.clientWidth + 1;
    const ok = inside(inner) && inside(body);
    box.replaceChildren();
    return ok;
  }
  // One line per problem, naming the card.
  function warnings(c, index) {
    const found = Cards.problems(c);
    if (!fits(c)) found.push('has more text than fits. Shorten the title or the text.');
    const who = 'Card ' + (index + 1) + (c.title.trim() ? ' "' + c.title.trim() + '"' : '');
    return found.map((p) => who + ' ' + p);
  }
  function sheet(cards) {
    const page = el('div', 'sheet'), grid = el('div', 'grid');
    grid.append(...cards);
    page.append(grid);
    return page;
  }
  function allSheets(deck) {
    const fronts = Cards.sheets(deck.cards).map((list) => sheet(list.map(card)));
    if (!fronts.length) return [el('div', 'sheet', 'Add a card first.')];
    const backs = Array.from({ length: Cards.PER_SHEET }, () => back(deck));
    return fronts.concat(sheet(backs));
  }
  // The paper size for printing. The sheet is a hair lower than the paper so no empty page follows.
  function paper(key) {
    const p = Cards.PAPERS[key];
    document.getElementById('page-size').textContent =
      '@page { size: ' + p.width + 'mm ' + p.height + 'mm; margin: 0; } .paper .sheet { width: ' + p.width + 'mm; height: ' + (p.height - 0.6) + 'mm; }';
  }
  root.View = { el, KIND, card, warnings, allSheets, paper };
})(this);
