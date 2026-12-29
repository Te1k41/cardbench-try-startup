(function () {
  const $ = (id) => document.getElementById(id);
  let store;
  try {
    store = CardData.createStore(window.localStorage);
  } catch {
    $('message').textContent = 'This browser does not allow saving, so the tool cannot run.';
    return;
  }
  // One button per card for the usual next move; every other choice is behind "Edit".
  const ZONES = {
    table: { title: 'Table', next: ['Discard', 'discard'] },
    hand: { title: 'Hand', next: ['Play', 'table'] },
    hand2: { title: 'Player 2 hand', next: ['Play', 'table'] },
    discard: { title: 'Discard pile', next: ['Take back', 'hand'] },
  };
  const PLACES = { hand: 'Hand', hand2: 'Player 2 hand', table: 'Table', discard: 'Discard pile', deck: 'Top of deck' };
  let two = false; // is a second player on the screen
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  let editing = null; // { at, card, name, text, note, was }: the one card being typed in

  function say(text, action, label = 'Undo') {
    $('message').textContent = text;
    $('undo').hidden = !action;
    $('undo').textContent = label;
    $('undo').onclick = action || null;
  }
  const button = (label, run, className) => {
    const b = el('button', label, className);
    b.type = 'button';
    b.onclick = run;
    return b;
  };
  const close = () => {
    editing = null;
    say('');
    render();
  };
  const typed = () => JSON.stringify([editing.name, editing.text, editing.note]) !== editing.was;

  function open(card, at) {
    editing = { at, card: card.id, name: card.name, text: card.text, note: card.note || '' };
    editing.was = JSON.stringify([editing.name, editing.text, editing.note]);
    say('');
    render();
  }

  function change(what, done, undo) {
    const result = store.changeCard(what);
    if (result.ok) editing = null;
    render();
    if (!result.ok) say(result.error);
    else say(result.same ? '' : done, result.same ? null : undo);
  }

  // Writes name, text and note; returns why not, or nothing.
  function write(id, { name, text, note }, before) {
    if (!name.trim()) return 'A card needs a name. Nothing was changed.';
    if (note.trim() !== before.note) {
      const noted = store.setNote({ card: id, note, action: note.trim() ? 'save' : 'clear' });
      if (!noted.ok) return noted.error;
    }
    const result = store.changeCard({ card: id, name, text });
    return result.ok ? '' : result.error;
  }

  function save(card) {
    const before = { name: card.name, text: card.text, note: card.note || '' };
    if (!typed()) return close();
    const why = write(card.id, editing, before);
    if (why) return say(why);
    const after = { ...before, note: editing.note.trim() };
    editing = null;
    render();
    say('Saved.', () => {
      const whyNot = write(card.id, before, after);
      render();
      say(whyNot || 'Change undone.');
    });
  }

  const remove = (card) =>
    change({ card: card.id, action: 'remove' }, `Removed "${card.name}".`, () =>
      change({ card: card.id, action: 'unremove' }, `Brought back "${card.name}".`));

  const noteParts = (card) => (card.note ? [el('p', `Note: ${card.note}`, 'note')] : []);

  function editor(card, copies, zone) {
    const place = (to) => (two && to === 'hand' ? 'Player 1 hand' : PLACES[to]);
    const form = el('form', undefined, 'edit');
    const field = (tag, key, label) => {
      const wrap = el('label', label);
      const input = el(tag);
      input.value = editing[key];
      input.oninput = () => (editing[key] = input.value);
      wrap.append(input);
      return wrap;
    };
    const submit = el('button', 'Save', 'main');
    submit.type = 'submit';
    const first = el('div', undefined, 'row');
    first.append(submit, button('Cancel', close, 'cancel'));
    form.append(field('input', 'name', 'Name'), field('textarea', 'text', 'Text'), field('textarea', 'note', 'Note to yourself'));
    if (copies > 1) form.append(el('small', `Changes all ${copies} copies.`));
    form.append(first);
    form.onsubmit = (event) => {
      event.preventDefault();
      save(card);
    };
    if (zone) {
      const row = el('div', undefined, 'row');
      row.append(el('small', 'Move to:'));
      for (const to of Object.keys(PLACES))
        if (to !== zone && (two || to !== 'hand2'))
          row.append(button(place(to), () => {
            const copy = editing.at;
            editing = null;
            move({ action: 'move', copy, to });
          }));
      form.append(row);
    }
    if (!card.note && card.oldNote)
      form.append(button('Bring back old note', () => {
        const done = store.setNote({ card: card.id, action: 'undo' });
        if (!done.ok) return say(done.error);
        editing.note = card.oldNote;
        editing.was = JSON.stringify([card.name, card.text, card.oldNote]);
        render();
      }));
    if (card.history?.length) {
      const earlier = el('details');
      earlier.append(el('summary', 'Earlier wordings'));
      card.history.forEach((old, wording) => {
        const row = el('div', undefined, 'old');
        row.append(
          el('span', `${old.name}. ${old.text}`),
          button('Use this', () => change({ card: card.id, action: 'restore', wording }, 'Earlier wording is back.', () =>
            change({ card: card.id, action: 'restore', wording: 0 }, 'Change undone.'))),
        );
        earlier.append(row);
      });
      form.append(earlier);
    }
    form.append(button(copies > 1 ? `Remove card (all ${copies} copies)` : 'Remove card', () => remove(card), 'remove'));
    return form;
  }

  function render() {
    const now = store.getGame();
    if (!now.ok) return say(now.error);
    const { cards, zones } = now.game;
    const byId = new Map(cards.map((c) => [c.id, c]));
    $('play-empty').hidden = cards.length > 0;
    $('game').hidden = cards.length === 0;
    $('deck-count').textContent = `Deck: ${zones.deck.length}`;
    two = now.game.players === 2;
    $('players').textContent = two ? 'Back to one player' : 'Add player 2';
    for (const id of ['draw', 'draw5']) $(id).hidden = two;
    $('player2').hidden = !two;
    $('hand-draw').hidden = !two;
    const copiesOf = (id) => Object.values(zones).flat().filter((k) => k.card === id).length;
    for (const [zone, { title, next: [label, to] }] of Object.entries(ZONES)) {
      $(zone + '-title').textContent = `${two && zone === 'hand' ? 'Player 1 hand' : title} (${zones[zone].length})`;
      $(zone).replaceChildren(
        ...zones[zone].map((copy) => {
          const card = byId.get(copy.card);
          const box = el('article', undefined, 'card');
          if (editing?.at === copy.id) {
            box.classList.add('open');
            box.append(editor(card, copiesOf(card.id), zone));
            return box;
          }
          const buttons = el('div', undefined, 'moves');
          // A discarded card goes back to the player who had it.
          const target = zone === 'discard' && two && copy.by === 2 ? 'hand2' : to;
          const main = button(label, () => move({ action: 'move', copy: copy.id, to: target }));
          main.className = 'main';
          buttons.append(main, button('Edit / note', () => open(card, copy.id)));
          const who = two && zone !== 'hand' && zone !== 'hand2' && copy.by ? [el('small', `Player ${copy.by}`, 'who')] : [];
          box.append(...who, el('h3', card.name), el('p', card.text), ...noteParts(card), buttons);
          return box;
        }),
      );
    }
    $('list-empty').hidden = cards.length > 0;
    $('list-title').textContent = `Your cards (${cards.length})`;
    $('list').replaceChildren(
      ...cards.map((card) => {
        const copies = copiesOf(card.id);
        const row = el('li');
        const at = 'list:' + card.id;
        if (editing?.at === at) row.append(editor(card, copies));
        else row.append(el('strong', card.name), el('span', card.text), ...noteParts(card), el('em', `× ${copies}`), button('Edit / note', () => open(card, at)));
        return row;
      }),
    );
    const kept = store.transferCards({ action: 'earlier' }).list;
    $('earlier-part').hidden = !kept.length;
    $('earlier').replaceChildren(
      ...kept.map((set, index) => {
        const row = el('li');
        row.append(el('span', `${set.cards} card${set.cards === 1 ? '' : 's'}, put aside ${new Date(set.when).toLocaleString()}`),
          button('Bring back', () => swap({ action: 'back', index }, 'The cards from before are back.')));
        return row;
      }),
    );
    const gone = now.game.removed || [];
    $('removed-part').hidden = !gone.length;
    $('removed').replaceChildren(
      ...gone.map(({ card }) => {
        const row = el('li');
        row.append(el('strong', card.name), el('span', card.text),
          button('Bring back', () => change({ card: card.id, action: 'unremove' }, `Brought back "${card.name}".`)));
        return row;
      }),
    );
  }

  function move(what) {
    const done = store.moveCards(what);
    render();
    say(done.ok ? '' : done.error);
  }

  function download(action, name, type) {
    const done = store.transferCards({ action });
    if (!done.ok) return say(done.error);
    const link = el('a');
    link.href = URL.createObjectURL(new Blob([done.file], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    say(`Saved "${name}" to your downloads.`);
  }

  function swap(what, message) {
    let done = store.transferCards(what);
    if (done.full && confirm(done.error)) done = store.transferCards({ ...what, forget: true });
    if (done.ok) editing = null;
    render();
    if (!done.ok) return say(done.error);
    const kept = store.transferCards({ action: 'earlier' }).list.length;
    say(message, kept ? () => swap({ action: 'back', index: 0 }, 'The cards from before are back.') : null);
  }

  // Half-typed words must never be thrown away: while there are some, only Save and Cancel of that card do anything.
  // One rule here covers every button, also ones added later. An editor that is no longer on screen holds nothing back.
  const unsaved = () => editing && document.querySelector('form.edit') && typed() && (say('Save or cancel your changes first.'), true);
  document.addEventListener('click', (event) => {
    const hit = event.target.closest('button, input[type="file"]');
    if (!hit || hit.matches('.edit [type="submit"], .edit .cancel') || !unsaved()) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  function show(screen) {
    editing = null;
    for (const name of ['play', 'cards']) {
      $(name).hidden = name !== screen;
      $('show-' + name).setAttribute('aria-current', name === screen ? 'page' : 'false');
    }
    say('');
    render();
  }

  $('show-play').onclick = () => show('play');
  $('show-cards').onclick = () => show('cards');
  $('draw').onclick = () => move({ action: 'draw' });
  $('draw5').onclick = () => move({ action: 'draw', count: 5 });
  $('shuffle').onclick = () => move({ action: 'shuffle' });
  $('restart').onclick = () => confirm('Start over? All cards go back into the deck and are shuffled.') && move({ action: 'restart' });
  $('draw-1').onclick = () => move({ action: 'draw' });
  $('draw5-1').onclick = () => move({ action: 'draw', count: 5 });
  $('draw-2').onclick = () => move({ action: 'draw', player: 2 });
  $('draw5-2').onclick = () => move({ action: 'draw', count: 5, player: 2 });
  $('players').onclick = () => {
    const now = store.getGame();
    if (!now.ok) return say(now.error);
    const held = now.game.zones.hand2.length;
    if (two && held && !confirm(`Player 2's cards (${held}) go back into the deck, and the deck is shuffled. Go on?`)) return;
    editing = null;
    move({ action: 'players', count: two ? 1 : 2 });
  };
  $('go-add').onclick = () => show('cards');
  $('add').onsubmit = (event) => {
    event.preventDefault();
    const done = store.addCards($('paste').value);
    if (done.ok) $('paste').value = '';
    render();
    if (!done.ok) return say(done.error);
    say(`Added ${done.added} card${done.added === 1 ? '' : 's'}.`, () => show('play'), 'Play now');
  };
  $('backup').onclick = () => download('backup', 'card-game-backup.json', 'application/json');
  $('export').onclick = () => download('export', 'card-game-cards.csv', 'text/csv');
  $('load').onchange = async () => {
    const [picked] = $('load').files;
    if (!picked) return;
    // A file dragged onto the button arrives without a click, so the click rule does not see it.
    if (unsaved()) return void ($('load').value = '');
    const file = await picked.text();
    $('load').value = '';
    swap({ action: 'load', file }, 'Backup loaded.');
  };
  window.addEventListener('storage', () => editing || render());
  show('play');
})();
