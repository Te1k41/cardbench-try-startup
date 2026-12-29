'use strict';
// The rules for cards: no screen and no storage here, so the tests can run it in Node.
(function (root) {
  const LAYOUTS = ['text', 'picture', 'stat'];
  const COLOURS = { slate: '#475569', red: '#b91c1c', amber: '#b45309', green: '#15803d', blue: '#1d4ed8', purple: '#7e22ce' };
  const PAPERS = { a4: { name: 'A4', width: 210, height: 297 }, letter: { name: 'US Letter', width: 215.9, height: 279.4 } };
  const CARD = { width: 63, height: 88 };
  const PICTURE_BOX = { picture: { width: 53, height: 40 }, stat: { width: 53, height: 31 } };
  const MIN_DPI = 200;
  const PER_SHEET = 9;
  const emptyDeck = () => ({ name: 'My deck', backColour: 'slate', paper: 'a4', cards: [] });
  const newCard = (id, layout) => ({ id, layout: layout || 'text', title: '', text: '', colour: 'slate', copies: '1', stats: [], picture: null });
  const wholeNumber = (v, min, max) => /^\d+$/.test(String(v).trim()) && Number(v) >= min && Number(v) <= max;
  const copiesOf = (card) => (wholeNumber(card.copies, 1, 99) ? Number(card.copies) : 1);
  // Dots per inch of a picture shown whole (never cut) inside the picture space of its layout.
  function pictureDpi(layout, picture) {
    const box = PICTURE_BOX[layout];
    const mmPerDot = Math.min(box.width / picture.width, box.height / picture.height);
    return Math.floor(25.4 / mmPerDot);
  }
  // What is wrong with one card, apart from text that does not fit (the screen measures that).
  function problems(card) {
    const found = [];
    if (!card.title.trim()) found.push('has no title. Type one.');
    if (!wholeNumber(card.copies, 1, 99)) found.push('needs copies from 1 to 99 (1 is printed for now).');
    if (card.layout === 'stat') {
      for (const s of card.stats) {
        if (!s.name.trim() && !String(s.value).trim()) continue;
        if (!s.name.trim()) found.push('has a number without a name.');
        else if (!wholeNumber(s.value, 0, 999)) found.push('needs a whole number from 0 to 999 for "' + s.name + '".');
      }
    }
    if (card.layout === 'picture' && !card.picture) found.push('has no picture yet. Add one, or choose the text layout.');
    if (card.layout !== 'text' && card.picture) {
      if (pictureDpi(card.layout, card.picture) < MIN_DPI) {
        found.push('has a picture that will print blurry (' + pictureDpi(card.layout, card.picture) + ' dots per inch, ' +
          MIN_DPI + ' is the least). Use a bigger picture.');
      }
    }
    return found;
  }
  // Every copy of every card, nine to a sheet.
  function sheets(cards) {
    const all = [];
    for (const card of cards) for (let i = 0; i < copiesOf(card); i += 1) all.push(card);
    const out = [];
    for (let i = 0; i < all.length; i += PER_SHEET) out.push(all.slice(i, i + PER_SHEET));
    return out;
  }
  const api = { LAYOUTS, COLOURS, PAPERS, CARD, PICTURE_BOX, MIN_DPI, PER_SHEET, emptyDeck, newCard, wholeNumber, copiesOf, pictureDpi, problems, sheets };
  if (typeof module !== 'undefined') module.exports = api; else root.Cards = api;
})(this);
