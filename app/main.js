'use strict';
// Connects the screens to the deck. Every change is saved through data.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const { Cards, Data, Paste, View, Icons, Pickers, Example } = window;
  const syncs = [];
  let deck = Cards.emptyDeck();
  let selected = null;
  let locked = false;
  let queue = Promise.resolve();
  let unsaved = 0, failed = false;
  const nextId = () => crypto.randomUUID();
  const current = () => deck.cards.find((c) => c.id === selected);

  function status(text, bad) {
    $('status').textContent = text;
    $('status').className = bad ? 'bad' : '';
  }
  function save() {
    if (locked) return;
    unsaved += 1;
    status('Saving...');
    const copy = structuredClone(deck);
    queue = queue.then(() => Data.saveDeck(copy)).then((result) => {
      unsaved -= 1;
      failed = !result.ok;
      if (failed) status('Not saved: ' + result.why + '. Save a backup file now.', true);
      else if (!unsaved) status('Saved on this computer.');
    });
  }
  function download(name, text) {
    const link = View.el('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function drawList() {
    $('empty').hidden = deck.cards.length > 0;
    $('example-banner').hidden = !deck.cards.some((c) => c.example);
    const total = deck.cards.reduce((sum, c) => sum + Cards.copiesOf(c), 0);
    $('count').textContent = deck.cards.length + (deck.cards.length === 1 ? ' card, ' : ' cards, ') + total + ' to print';
    $('card-list').replaceChildren(...deck.cards.map((c, i) => {
      const button = View.el('button');
      button.type = 'button';
      button.style.setProperty('--colour', Cards.COLOURS[c.colour]);
      const words = View.el('span', 'words');
      words.append(View.el('b', '', c.title || '(no title)'), View.el('small', '', View.KIND[c.layout]));
      button.append(View.el('span', 'number', String(i + 1)), words, View.el('span', 'copies', 'x' + Cards.copiesOf(c)));
      button.setAttribute('aria-current', String(c.id === selected));
      button.onclick = () => {
        selected = c.id;
        drawDeck();
        // On a phone the card is below the list: bring it into view.
        if (matchMedia('(max-width: 760px)').matches) $('preview').scrollIntoView({ block: 'nearest' });
      };
      const item = View.el('li');
      item.append(button);
      return item;
    }));
  }
  function drawPreview() {
    const c = current();
    $('preview').replaceChildren(...(c ? [View.card(c)] : []));
    $('card-warnings').replaceChildren(...(c ? View.warnings(c, deck.cards.indexOf(c)) : []).map((w) => View.el('li', '', w)));
  }
  function drawForm() {
    const c = current();
    $('editor').hidden = !c;
    if (!c) return;
    for (const key of ['layout', 'title', 'text', 'colour', 'copies']) $(key).value = c[key];
    $('icon').value = c.icon || '';
    syncs.forEach((sync) => sync());
    $('picture').value = '';
    $('picture-fields').hidden = c.layout === 'text';
    $('picture-remove').hidden = !c.picture;
    $('stat-fields').hidden = c.layout !== 'stat';
    document.querySelectorAll('#stat-fields input').forEach((input) => {
      const s = c.stats[input.dataset.index];
      input.value = s ? s[input.dataset.key] : '';
    });
  }
  function drawDeck() {
    $('deck-name').value = deck.name;
    $('back-colour').value = deck.backColour;
    $('paper').value = deck.paper;
    drawList();
    drawForm();
    drawPreview();
  }
  function drawPrint() {
    View.paper(deck.paper);
    const found = deck.cards.flatMap((c, i) => View.warnings(c, i));
    $('ready').className = !deck.cards.length ? '' : found.length ? 'fix' : 'good';
    $('print-cards').disabled = !deck.cards.length;
    $('ready').textContent = !deck.cards.length ? 'Add a card first.' : found.length ? 'Fix these before you print:' : 'Ready to print. Print at 100%.';
    $('warnings').replaceChildren(...found.map((w) => View.el('li', '', w)));
    const pages = View.allSheets(deck);
    $('print-cards-area').replaceChildren(...pages);
    $('sheet-preview').replaceChildren(...(deck.cards.length ? pages.map((p) => p.cloneNode(true)) : []));
  }
  function show() {
    const name = ['print', 'order'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'deck';
    document.querySelectorAll('main > section').forEach((s) => s.classList.toggle('shown', s.id === name));
    document.querySelectorAll('nav a').forEach((a) => a.toggleAttribute('data-here', a.hash === '#' + name));
    if (name === 'print') drawPrint();
  }
  function changed() { drawList(); drawPreview(); save(); }

  function edit(event) {
    const c = current(), id = event.target.id;
    if (!c) return;
    if (['layout', 'title', 'text', 'colour', 'copies', 'icon'].includes(id)) c[id] = event.target.value;
    else if (event.target.dataset.key) {
      const rows = [...document.querySelectorAll('#stat-fields p')].map((row) => {
        const [name, value] = row.querySelectorAll('input');
        return { name: name.value, value: value.value };
      });
      while (rows.length && !rows[rows.length - 1].name && !rows[rows.length - 1].value) rows.pop();
      c.stats = rows;
    } else return;
    delete c.example; // a changed card is the designer's own
    if (id === 'layout') drawForm();
    changed();
  }
  // Keeps the whole picture. Only a very large one is made smaller, still far above what print needs.
  async function readPicture(file) {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const img = new Image();
    img.src = data;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.round(img.naturalWidth * scale), height = Math.round(img.naturalHeight * scale);
    if (!width || !height) throw new Error('the picture has no size');
    // A kind that cannot be saved as it is (BMP and others) is turned into PNG.
    if (scale === 1 && Data.isPicture({ data, width, height })) return { data, width, height };
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
    return { data: canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92), width, height };
  }

  function wire() {
    for (const [select, names] of [['colour', Cards.COLOURS], ['back-colour', Cards.COLOURS]]) {
      $(select).replaceChildren(...Object.keys(names).map((name) => new Option(name, name)));
    }
    $('icon').replaceChildren(new Option('No icon', ''), ...Icons.NAMES.map((name) => new Option(name, name)));
    syncs.push(Pickers.picker($('layout'), (button, option) => { button.textContent = option.text; }));
    syncs.push(Pickers.picker($('colour'), (button, option) => { button.style.background = Cards.COLOURS[option.value]; }));
    syncs.push(Pickers.picker($('icon'), (button, option) => { button.append(option.value ? Icons.svg(option.value) : '-'); }));
    $('example-remove').onclick = () => {
      if (!confirm('Remove the example cards you have not changed? Your own cards stay.')) return;
      deck.cards = deck.cards.filter((c) => !c.example);
      // Only what is still the example's goes back to plain: a name or colour the designer chose stays.
      if (deck.name === Example.name) deck.name = 'My deck';
      if (deck.backColour === Example.backColour) deck.backColour = Cards.emptyDeck().backColour;
      selected = deck.cards[0] ? deck.cards[0].id : null;
      drawDeck();
      save();
    };
    for (let i = 0; i < 4; i += 1) {
      const row = View.el('p');
      for (const key of ['name', 'value']) {
        const input = View.el('input');
        Object.assign(input.dataset, { index: i, key });
        input.setAttribute('aria-label', 'Number ' + (i + 1) + ' ' + key);
        input.size = key === 'name' ? 14 : 4;
        input.maxLength = key === 'name' ? 20 : 3;
        row.append(input);
      }
      $('stat-fields').append(row);
    }
    $('editor').addEventListener('input', edit);
    $('editor').addEventListener('submit', (event) => event.preventDefault());
    $('new-card').onclick = () => {
      const c = Cards.newCard(nextId());
      deck.cards.push(c);
      selected = c.id;
      drawDeck();
      save();
      $('title').focus();
    };
    $('delete-card').onclick = () => {
      const c = current();
      if (!confirm('Delete the card "' + (c.title || '(no title)') + '"?')) return;
      deck.cards = deck.cards.filter((x) => x !== c);
      selected = deck.cards[0] ? deck.cards[0].id : null;
      drawDeck();
      save();
    };
    $('picture').onchange = async () => {
      const c = current(), file = $('picture').files[0];
      if (!file) return;
      try { c.picture = await readPicture(file); } catch { status('That file could not be read as a picture.', true); return; }
      delete c.example;
      drawForm();
      changed();
    };
    $('picture-remove').onclick = () => { delete current().example; current().picture = null; drawForm(); changed(); };
    $('deck-name').oninput = () => { deck.name = $('deck-name').value; save(); };
    $('back-colour').onchange = () => { deck.backColour = $('back-colour').value; save(); };
    $('paper').onchange = () => { deck.paper = $('paper').value; save(); drawPrint(); };
    $('paste-add').onclick = () => {
      const { cards, bad } = Paste.parse($('paste-text').value, nextId);
      deck.cards.push(...cards);
      if (cards.length) { selected = cards[0].id; drawDeck(); save(); }
      // With bad rows the text stays in the box, so nothing typed is lost.
      if (!bad.length) $('paste-text').value = '';
      const hint = bad.length ? ' These rows were not added (fix them, and remove the added ones before you add again):' : '';
      const lines = [View.el('p', '', 'Added ' + cards.length + ' cards.' + hint)];
      $('paste-result').replaceChildren(...lines, ...bad.map((b) => View.el('p', 'warnings', 'Row ' + b.row + ': ' + b.why + '.')));
    };
    $('backup-save').onclick = () => {
      const file = Data.exportBackup(deck);
      if (file.ok) download(file.name, file.text); else status('No backup made: ' + file.why, true);
    };
    $('backup-load').onchange = async () => {
      const file = $('backup-load').files[0];
      if (!file) return;
      const result = Data.importBackup(await file.text());
      $('backup-load').value = '';
      if (!result.ok) { status(result.why + ' Your deck is unchanged.', true); return; }
      if (deck.cards.length && !confirm('Replace your deck of ' + deck.cards.length + ' cards with the backup?')) return;
      deck = result.deck;
      selected = deck.cards[0] ? deck.cards[0].id : null;
      drawDeck();
      save();
    };
    $('print-cards').onclick = () => window.print();
    $('print-test').onclick = () => { document.body.classList.add('testing'); window.print(); };
    window.addEventListener('afterprint', () => document.body.classList.remove('testing'));
    window.addEventListener('beforeprint', drawPrint);
    window.addEventListener('hashchange', show);
    window.addEventListener('beforeunload', (event) => { if (unsaved || failed) event.preventDefault(); });
  }

  async function start() {
    wire();
    const result = await Data.loadDeck();
    // Only a first visit gets the example. It is kept once something is changed.
    if (result.ok) deck = result.fresh ? await Example.deck(nextId).catch(() => result.deck) : result.deck;
    else {
      locked = true;
      document.querySelector('#deck .columns').inert = true;
      status(result.why + ' Nothing will be changed. Close other tabs and reload.', true);
      if (result.raw) {
        const keep = View.el('button', '', 'Download a copy of the damaged data (keep it; it cannot be loaded here)');
        keep.onclick = () => download('deckpress-saved-data.json', result.raw);
        $('status').after(keep);
      }
    }
    selected = deck.cards[0] ? deck.cards[0].id : null;
    drawDeck();
    show();
    // Only now may the designer type: anything typed earlier would be replaced by what was loading.
    if (!locked) document.querySelector('#deck .columns').inert = false;
    document.body.dataset.ready = 'yes';
  }
  start();
})();
