'use strict';
// The only place a deck is kept or read back (loadDeck, saveDeck, exportBackup, importBackup). A server would replace this file.
(function (root) {
  const Cards = typeof module !== 'undefined' ? require('./cards.js') : root.Cards;
  const Icons = typeof module !== 'undefined' ? require('./icons.js') : root.Icons;
  const isText = (v) => typeof v === 'string';
  // Decks saved before icons existed have none, and must still load.
  const isIcon = (v) => v === undefined || v === '' || Icons.NAMES.includes(v);
  const isPicture = (p) => p === null || (p && isText(p.data) && /^data:image\/(png|jpeg|gif|webp);base64,/.test(p.data) && p.width > 0 && p.height > 0);
  const isCard = (c) => c && isText(c.id) && Cards.LAYOUTS.includes(c.layout) && isText(c.title) && isText(c.text)
    && Object.hasOwn(Cards.COLOURS, c.colour) && isText(c.copies) && isPicture(c.picture) && isIcon(c.icon)
    && Array.isArray(c.stats) && c.stats.length <= 4 && c.stats.every((s) => s && isText(s.name) && isText(s.value));
  const isDeck = (d) => d && isText(d.name) && Object.hasOwn(Cards.COLOURS, d.backColour) && Object.hasOwn(Cards.PAPERS, d.paper)
    && Array.isArray(d.cards) && d.cards.every(isCard) && new Set(d.cards.map((c) => c.id)).size === d.cards.length;
  function exportBackup(deck) {
    if (!isDeck(deck)) return { ok: false, why: 'The deck has something in it that cannot be saved.' };
    const name = (deck.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'deck') + '.deckpress.json';
    return { ok: true, name, text: JSON.stringify({ app: 'deckpress', version: 1, deck }) };
  }
  function importBackup(text) {
    let file;
    try { file = JSON.parse(text); } catch { return { ok: false, why: 'This is not a Deckpress backup file.' }; }
    if (!file || file.app !== 'deckpress') return { ok: false, why: 'This is not a Deckpress backup file.' };
    if (file.version !== 1 || !isDeck(file.deck)) return { ok: false, why: 'This backup is damaged or from another version.' };
    return { ok: true, deck: file.deck };
  }
  // Browser storage. `revision` stops a second open tab from writing over newer work.
  let revision = 0;
  function open() {
    return new Promise((resolve, reject) => {
      const request = root.indexedDB.open('deckpress', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('decks');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function loadDeck() {
    try {
      const db = await open();
      const stored = await new Promise((resolve, reject) => {
        const request = db.transaction('decks').objectStore('decks').get('deck');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      db.close();
      if (stored === undefined) return { ok: true, fresh: true, deck: Cards.emptyDeck() };
      if (!stored || !isDeck(stored.deck)) return { ok: false, why: 'The saved deck cannot be read. It is left untouched.', raw: JSON.stringify(stored) };
      revision = stored.revision;
      return { ok: true, deck: stored.deck };
    } catch (error) {
      return { ok: false, why: 'This browser would not open its storage (' + (error && error.name) + ').' };
    }
  }
  async function saveDeck(deck) {
    try {
      if (!isDeck(deck)) return { ok: false, why: 'something in the deck cannot be saved' };
      const db = await open();
      const result = await new Promise((resolve) => {
        const tx = db.transaction('decks', 'readwrite');
        const store = tx.objectStore('decks');
        let why = '';
        const get = store.get('deck');
        get.onsuccess = () => {
          const current = get.result ? get.result.revision : 0;
          if (current !== revision) { why = 'the deck was changed in another tab. Save a backup, then reload this page'; return; }
          store.put({ revision: revision + 1, deck }, 'deck');
        };
        tx.oncomplete = () => { if (!why) revision += 1; resolve(why ? { ok: false, why } : { ok: true }); };
        tx.onabort = () => resolve({ ok: false, why: (tx.error && tx.error.name) || 'storage refused it' });
      });
      db.close();
      return result;
    } catch (error) {
      return { ok: false, why: (error && error.name) || 'storage refused it' };
    }
  }
  const api = { isDeck, isPicture,exportBackup, importBackup, loadDeck, saveDeck };
  if (typeof module !== 'undefined') module.exports = api; else root.Data = api;
})(this);
