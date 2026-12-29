'use strict';
const test = require('node:test'), assert = require('assert');
const Cards = require('../app/cards.js'), Paste = require('../app/paste.js'), Data = require('../app/data.js');
let n = 0;
const id = () => 'c' + (n += 1);
const card = (more) => ({ ...Cards.newCard(id()), title: 'Sample', ...more });

test('copies fill sheets of nine', () => {
  const cards = [card({ copies: '2' })].concat(Array.from({ length: 19 }, () => card()));
  assert.deepEqual(Cards.sheets(cards).map((s) => s.length), [9, 9, 3]);
});
test('a small picture is called blurry, a big one is not', () => {
  const small = card({ layout: 'picture', picture: { data: 'x', width: 200, height: 130 } });
  const big = card({ layout: 'picture', picture: { data: 'x', width: 650, height: 425 } });
  assert.match(Cards.problems(small).join(), /blurry/);
  assert.deepEqual(Cards.problems(big), []);
});
test('missing title, bad copies and bad numbers are named', () => {
  const found = Cards.problems(card({ title: ' ', copies: '100', layout: 'stat', stats: [{ name: 'Cost', value: '1000' }] })).join(' ');
  for (const word of [/no title/, /1 to 99/, /0 to 999/]) assert.match(found, word);
});
test('pasted rows: good ones are added, bad ones named by row', () => {
  const input = 'layout\ttitle\ttext\tcopies\tnumbers\n'
    + 'text\tFire\t"Burn\nall"\t2\n\nwrong\tX\nstat\tOrc\t\t\tCost=3, Attack=2\ntext\t\nstat\tBad\t\t\tCost=1000';
  const got = Paste.parse(input, id);
  assert.deepEqual(got.cards.map((c) => c.title), ['Fire', 'Orc']);
  assert.equal(got.cards[0].text, 'Burn\nall');
  assert.deepEqual(got.cards[1].stats, [{ name: 'Cost', value: '3' }, { name: 'Attack', value: '2' }]);
  assert.deepEqual(got.bad.map((b) => b.row), [4, 6, 7]);
});
test("quotes that are the designer's own stay", () => {
  const got = Paste.parse('text\t"Run!"\t"Fly, you fools"\ntext\tB\t"She said ""no"""', id).cards;
  assert.deepEqual([got[0].title, got[0].text, got[1].text], ['"Run!"', '"Fly, you fools"', 'She said "no"']);
});
test('a stat card needs no picture, a long number name is refused', () => {
  assert.deepEqual(Cards.problems(card({ layout: 'stat' })), []);
  assert.equal(Paste.parse('stat\tA\t\t\t' + 'W'.repeat(21) + '=1', id).bad.length, 1);
});
test('a lone quote mark does not swallow the rows after it', () => {
  assert.equal(Paste.parse('text\t"Hi\ntext\tSecond', id).cards.length, 2);
});
test('an unclosed quote does not merge the rows that follow', () => {
  assert.deepEqual(Paste.parse('text\t"Hold\ntext\tB\tthe line"', id).cards.map((c) => c.title), ['"Hold', 'B']);
});
test('a card saved before icons existed still loads; an unknown icon is refused', () => {
  const load = (icon) => Data.importBackup(JSON.stringify({ app: 'deckpress', version: 1, deck: { ...Cards.emptyDeck(), cards: [card({ icon })] } })).ok;
  assert.deepEqual([load(undefined), load('star'), load('<svg>')], [true, true, false]);
});
test('a number name picks an icon only from the list', () => {
  const { forStat } = require('../app/icons.js');
  assert.deepEqual([forStat(' Cost '), forStat('constructor'), forStat('__proto__')], ['coin', '', '']);
});
test('a backup comes back whole', () => {
  const deck = { ...Cards.emptyDeck(), cards: [card({ stats: [{ name: 'Cost', value: '1' }] })] };
  const file = Data.exportBackup(deck);
  assert.deepEqual(Data.importBackup(file.text).deck, deck);
});
test('a wrong or damaged backup is refused', () => {
  const deck = { ...Cards.emptyDeck(), cards: [card({ picture: { data: 'https://example.com/a.png', width: 1, height: 1 } })] };
  for (const text of ['not json', '{}', 'null', JSON.stringify({ app: 'deckpress', version: 1, deck })]) {
    assert.equal(Data.importBackup(text).ok, false, text);
  }
});
