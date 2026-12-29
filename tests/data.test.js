const test = require('node:test');
const assert = require('node:assert');
const { createStore, KEY } = require('../app/data.js');

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
};

test('adds cards with copies and keeps them for the next visit', () => {
  const storage = memory();
  assert.equal(createStore(storage).addCards('Goblin | Bites | 3\n\nElf\tShoots\t2\nRock').added, 6);
  const { game } = createStore(storage).getGame();
  assert.equal(game.cards.length, 3);
  assert.equal(game.zones.deck.length, 6);
});

test('a bad line is named and nothing from that paste is added', () => {
  for (const bad of ['Elf | x | 0', 'Elf | x | 100', 'Elf | x | two', 'Elf | x | 12,50', '| no name', 'a|b|1|d']) {
    const store = createStore(memory());
    const done = store.addCards('Goblin\n' + bad);
    assert.equal(done.ok, false, bad);
    assert.match(done.error, /^Line 2 /);
    assert.equal(store.getGame().game.cards.length, 0);
  }
  assert.equal(createStore(memory()).addCards('  \n ').ok, false);
});

test('no more than 500 cards', () => {
  const store = createStore(memory());
  assert.equal(store.addCards('a||99\nb||99\nc||99\nd||99\ne||99\nf||5').ok, true);
  assert.equal(store.addCards('g').ok, false);
});

test('draw, move and restart keep every card', () => {
  const store = createStore(memory());
  store.addCards('a||7');
  store.moveCards({ action: 'draw', count: 5 });
  let { zones } = store.getGame().game;
  assert.deepEqual([zones.deck.length, zones.hand.length], [2, 5]);
  store.moveCards({ action: 'move', copy: zones.hand[0].id, to: 'table' });
  store.moveCards({ action: 'draw', count: 5 });
  assert.equal(store.moveCards({ action: 'draw' }).error, 'The deck is empty');
  ({ zones } = store.moveCards({ action: 'restart' }).game);
  assert.equal(zones.deck.length, 7);
});

test('saved data that cannot be read is left untouched', () => {
  const storage = memory();
  storage.setItem(KEY, '{broken');
  const store = createStore(storage);
  assert.equal(store.getGame().ok, false);
  assert.equal(store.addCards('Goblin').ok, false);
  assert.equal(store.moveCards({ action: 'restart' }).ok, false);
  assert.equal(storage.getItem(KEY), '{broken');
});

test('an edit changes all copies, keeps 10 old wordings and refuses an empty name', () => {
  const store = createStore(memory());
  store.addCards('Goblin | v0 | 3');
  const id = store.getGame().game.cards[0].id;
  store.moveCards({ action: 'draw' });
  for (let i = 1; i <= 12; i++) store.changeCard({ card: id, name: 'Goblin', text: 'v' + i });
  assert.equal(store.changeCard({ card: id, name: '  ', text: 'x' }).ok, false);
  let { game } = store.getGame();
  assert.equal(game.cards[0].text, 'v12');
  assert.equal(game.cards[0].history.length, 10);
  assert.equal(game.zones.hand.length, 1);
  ({ game } = store.changeCard({ card: id, action: 'restore', wording: 0 }));
  assert.equal(game.cards[0].text, 'v11');
  assert.equal(game.cards[0].history[0].text, 'v12');
});

test('a removed card comes back where its copies were', () => {
  const storage = memory();
  const store = createStore(storage);
  store.addCards('Goblin | | 3');
  store.moveCards({ action: 'draw' });
  const id = store.getGame().game.cards[0].id;
  assert.equal(store.changeCard({ card: id, action: 'remove' }).game.cards.length, 0);
  const { game } = createStore(storage).changeCard({ card: id, action: 'unremove' });
  assert.deepEqual([game.cards.length, game.zones.deck.length, game.zones.hand.length], [1, 2, 1]);
});

test('pastes spreadsheet cells, with a header row, line breaks and quotes', () => {
  const store = createStore(memory());
  const done = store.addCards('Name\tText\tCopies\r\nGoblin\t"Bites.\r\nSays ""hi"""\t2\r\n"Bob" the Elf\t\t\r\n');
  assert.equal(done.added, 3);
  const { cards } = store.getGame().game;
  assert.deepEqual(cards.map((c) => c.name), ['Goblin', '"Bob" the Elf']);
  assert.match(cards[0].text, /^Bites\.\r?\nSays "hi"$/);
  assert.match(store.addCards('a\t"x\ny"\t1\nb\t\t12,50').error, /^Line 3 /);
});

test('a backup loads elsewhere and loading can be taken back', () => {
  const one = createStore(memory());
  one.addCards('Goblin|Bites|3');
  one.moveCards({ action: 'draw' });
  const { file } = one.transferCards({ action: 'backup' });
  const two = createStore(memory());
  two.addCards('Mine');
  assert.deepEqual(two.transferCards({ action: 'load', file }).game, one.getGame().game);
  assert.equal(two.transferCards({ action: 'back' }).game.cards[0].name, 'Mine');
  assert.equal(two.transferCards({ action: 'back' }).game.cards[0].name, 'Goblin');
});

test('a file that is not a backup changes nothing', () => {
  const store = createStore(memory());
  store.addCards('Mine');
  const before = JSON.stringify(store.getGame().game);
  const broken = { app: KEY, game: { next: 1, cards: [], zones: { deck: [{ id: 'k', card: 'none' }], hand: [], table: [], discard: [] } } };
  for (const file of ['', 'hello', '{}', '12,50', JSON.stringify(broken)])
    assert.match(store.transferCards({ action: 'load', file }).error, /^Not a backup file/);
  assert.equal(JSON.stringify(store.getGame().game), before);
});

test('a full list of earlier cards is not thinned without a yes', () => {
  const store = createStore(memory());
  const file = (name) => {
    const other = createStore(memory());
    other.addCards(name);
    return other.transferCards({ action: 'backup' }).file;
  };
  store.addCards('first');
  for (let i = 0; i < 10; i++) store.transferCards({ action: 'load', file: file('n' + i) });
  assert.equal(store.transferCards({ action: 'load', file: file('x') }).full, true);
  assert.equal(store.getGame().game.cards[0].name, 'n9');
  assert.equal(store.transferCards({ action: 'load', file: file('x'), forget: true }).ok, true);
});

test('the spreadsheet export keeps words from turning into formulas', () => {
  const store = createStore(memory());
  store.addCards('Goblin|+2 "attack"|3');
  assert.equal(store.transferCards({ action: 'export' }).file, '\ufeff"name","text","copies","note"\r\n"Goblin"," +2 ""attack""","3",""\r\n');
});

test('a note is kept, limited to 500 characters and can be brought back', () => {
  const storage = memory();
  const store = createStore(storage);
  store.addCards('Goblin');
  const id = store.getGame().game.cards[0].id;
  assert.equal(store.setNote({ card: id, note: '  ' }).ok, false);
  assert.match(store.setNote({ card: id, note: 'x'.repeat(501) }).error, /^Too long/);
  assert.equal(store.setNote({ card: id, note: '12,50' }).ok, true);
  store.setNote({ card: id, action: 'clear' });
  const again = createStore(storage);
  assert.equal(again.getGame().game.cards[0].note, '');
  assert.equal(again.setNote({ card: id, action: 'undo' }).game.cards[0].note, '12,50');
});

test('notes leave in the spreadsheet export and come back with its header row', () => {
  const store = createStore(memory());
  store.addCards('name\ttext\tcopies\tnote\nGoblin\tBites\t2\ttoo strong');
  assert.equal(store.getGame().game.cards[0].note, 'too strong');
  assert.match(store.transferCards({ action: 'export' }).file, /"too strong"/);
});

test('two players draw from one deck and the table remembers who played', () => {
  const storage = memory();
  const store = createStore(storage);
  store.addCards('a||12');
  store.moveCards({ action: 'players', count: 2 });
  store.moveCards({ action: 'draw', count: 5 });
  store.moveCards({ action: 'draw', count: 5, player: 2 });
  let { zones } = store.getGame().game;
  assert.deepEqual([zones.deck.length, zones.hand.length, zones.hand2.length], [2, 5, 5]);
  store.moveCards({ action: 'move', copy: zones.hand[0].id, to: 'table' });
  store.moveCards({ action: 'move', copy: zones.hand2[0].id, to: 'table' });
  const again = createStore(storage).getGame().game;
  assert.equal(again.players, 2);
  assert.deepEqual(again.zones.table.map((k) => k.by), [1, 2]);
  ({ zones } = store.moveCards({ action: 'players', count: 1 }).game);
  assert.deepEqual([zones.deck.length, zones.hand.length, zones.hand2.length, zones.table.length], [6, 4, 0, 2]);
  ({ zones } = store.moveCards({ action: 'restart' }).game);
  assert.equal(zones.deck.length, 12);
  assert.ok(zones.deck.every((k) => k.by === undefined));
});

test('a game and a backup saved before player 2 still load', () => {
  const old = { version: 1, next: 3, cards: [{ id: 'c1', name: 'Old', text: '' }], zones: { deck: [], hand: [{ id: 'k2', card: 'c1' }], table: [], discard: [] } };
  const storage = memory();
  storage.setItem(KEY, JSON.stringify(old));
  assert.equal(createStore(storage).getGame().game.zones.hand.length, 1);
  const done = createStore(memory()).transferCards({ action: 'load', file: JSON.stringify({ app: KEY, version: 1, game: old }) });
  assert.equal(done.ok, true);
  assert.deepEqual(done.game.zones.hand2, []);
});

test('a card brought back after returning to one player is never in the hidden hand', () => {
  const store = createStore(memory());
  store.addCards('a||3');
  store.moveCards({ action: 'players', count: 2 });
  store.moveCards({ action: 'draw', player: 2 });
  const id = store.getGame().game.cards[0].id;
  store.changeCard({ card: id, action: 'remove' });
  store.moveCards({ action: 'players', count: 1 });
  const { zones } = store.changeCard({ card: id, action: 'unremove' }).game;
  assert.deepEqual([zones.deck.length, zones.hand2.length], [3, 0]);
});

test('bringing back a removed card never passes 500 cards', () => {
  const store = createStore(memory());
  store.addCards('a||99');
  const id = store.getGame().game.cards[0].id;
  store.changeCard({ card: id, action: 'remove' });
  store.addCards('b||99\nc||99\nd||99\ne||99\nf||99\ng||5');
  const done = store.changeCard({ card: id, action: 'unremove' });
  assert.equal(done.ok, false);
  assert.match(done.error, /500/);
  assert.equal(store.getGame().game.removed.length, 1);
});

test('when the browser cannot save, earlier cards being brought back are not lost', () => {
  const m = new Map();
  let full = false;
  const storage = {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => {
      if (full && k === KEY) throw new Error('full');
      m.set(k, v);
    },
  };
  const store = createStore(storage);
  store.addCards('Keeper');
  const other = createStore(memory());
  other.addCards('Other');
  store.transferCards({ action: 'load', file: other.transferCards({ action: 'backup' }).file });
  const id = store.getGame().game.cards[0].id;
  store.changeCard({ card: id, action: 'remove' });
  store.changeCard({ card: id, action: 'unremove' });
  const before = storage.getItem(KEY + ':before');
  full = true;
  assert.equal(store.transferCards({ action: 'back' }).ok, false);
  assert.equal(storage.getItem(KEY + ':before'), before);
});
