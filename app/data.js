// All saving and loading goes through this file. A server can later take its place.
(function (root) {
  const KEY = 'card-game-tester';
  const ZONES = ['deck', 'hand', 'hand2', 'table', 'discard']; // hand is player 1's
  const MAX_CARDS = 500; // counts every copy
  const UNREADABLE = 'Your saved cards could not be read. Nothing was changed or deleted.';
  const empty = () => ({ version: 1, next: 1, cards: [], zones: { deck: [], hand: [], hand2: [], table: [], discard: [] } });
  const HANDS = { hand: 1, hand2: 2 };
  // Games and backups saved before there was a second player have no hand2.
  const upgrade = (game) => {
    if (game?.zones) game.zones.hand2 ||= [];
    return game;
  };

  // Cells copied from a spreadsheet arrive split by tabs; a cell with line breaks or quotes is wrapped in quotes.
  function records(text) {
    const cells = text.includes('\t');
    const quoted = /"((?:[^"]|"")*)"(?=\t|\r?\n|$)/y;
    const found = [];
    let at = 0;
    let line = 1;
    while (at < text.length) {
      const record = { line, fields: [], raw: '' };
      const from = at;
      for (;;) {
        quoted.lastIndex = at;
        const hit = cells && quoted.exec(text);
        let value;
        if (hit) {
          value = hit[1].replace(/""/g, '"');
          at = quoted.lastIndex;
        } else {
          const end = text.slice(at).search(/[\t\n]/);
          value = text.slice(at, end < 0 ? text.length : at + end);
          at += value.length;
        }
        record.fields.push(value.replace(/\r$/, ''));
        if (text[at] === '\r') at++;
        if (text[at] !== '\t') break;
        at++;
      }
      record.raw = text.slice(from, at).trim();
      line += text.slice(from, at).split('\n').length;
      at++;
      found.push(record);
    }
    return found;
  }

  function parseLines(text) {
    const found = [];
    let first = true;
    let withNotes = false; // only an exported sheet, known by its header row, has a note column
    for (const record of records(String(text))) {
      if (!record.raw) continue;
      const bad = (why) => ({ ok: false, error: `Line ${record.line} ("${record.raw.slice(0, 40)}"): ${why}. No cards were added.` });
      const fields = (record.fields.length > 1 ? record.fields : record.fields[0].split('|')).map((f) => f.trim());
      while (fields.length > 1 && !fields[fields.length - 1]) fields.pop();
      const header = first && fields[0].toLowerCase() === 'name' && fields[1]?.toLowerCase() === 'text';
      first = false;
      if (header) {
        withNotes = fields[3]?.toLowerCase() === 'note';
        continue;
      }
      if (fields.length > (withNotes ? 4 : 3)) return bad('too many parts, use name | text | copies');
      const [name, words = '', count = '', note = ''] = fields;
      if (note.length > 500) return bad('the note is longer than 500 characters');
      if (!name) return bad('the card has no name');
      if (count && !/^\d+$/.test(count)) return bad('copies must be a whole number from 1 to 99');
      const copies = count ? Number(count) : 1;
      if (copies < 1 || copies > 99) return bad('copies must be a whole number from 1 to 99');
      found.push({ name, text: words, copies, note });
    }
    if (!found.length) return { ok: false, error: 'There is nothing to add. Type one card per line.' };
    return { ok: true, found };
  }

  const isWords = (c) => c && typeof c.name === 'string' && typeof c.text === 'string';
  const isNote = (n) => n === undefined || typeof n === 'string';
  const isCard = (c) => isWords(c) && typeof c.id === 'string' && isNote(c.note) && isNote(c.oldNote) && (c.history === undefined || (Array.isArray(c.history) && c.history.every(isWords)));
  const isCopy = (k) => k && typeof k.id === 'string' && typeof k.card === 'string';
  // A backup comes from a file, so every part is checked before it replaces anything.
  function isGame(g) {
    if (!g || !Array.isArray(g.cards) || !g.cards.every(isCard) || !Number.isSafeInteger(g.next)) return false;
    if (!ZONES.every((z) => Array.isArray(g.zones?.[z]) && g.zones[z].every(isCopy))) return false;
    const ids = new Set(g.cards.map((c) => c.id));
    if (!ZONES.every((z) => g.zones[z].every((k) => ids.has(k.card)))) return false;
    return g.removed === undefined || (Array.isArray(g.removed) && g.removed.every((r) =>
      isCard(r?.card) && Array.isArray(r.copies) && r.copies.every((k) => ZONES.includes(k?.zone) && isCopy(k.copy))));
  }
  // Excel reads a cell that starts like this as a formula; a space in front keeps it as words.
  const cell = (value) => `"${String(value).replace(/^(?=[=+\-@])/, ' ').replace(/"/g, '""')}"`;
  const BEFORE = KEY + ':before';
  const KEPT = 10;

  function createStore(storage, random = Math.random) {
    function getGame() {
      try {
        const raw = storage.getItem(KEY);
        if (raw === null) return { ok: true, game: empty() };
        const game = upgrade(JSON.parse(raw));
        if (!game || !Array.isArray(game.cards) || !ZONES.every((z) => Array.isArray(game.zones?.[z]))) throw new Error('shape');
        return { ok: true, game };
      } catch {
        return { ok: false, error: UNREADABLE };
      }
    }
    function save(game) {
      try {
        storage.setItem(KEY, JSON.stringify(game));
        return { ok: true, game };
      } catch {
        return { ok: false, error: 'The browser could not save. Your last change was not kept.' };
      }
    }
    function shuffle(list) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    function addCards(text) {
      const now = getGame();
      if (!now.ok) return now;
      const read = parseLines(text);
      if (!read.ok) return read;
      const game = now.game;
      const held = ZONES.reduce((n, z) => n + game.zones[z].length, 0);
      const adding = read.found.reduce((n, c) => n + c.copies, 0);
      if (held + adding > MAX_CARDS)
        return { ok: false, error: `That would make ${held + adding} cards; the most is ${MAX_CARDS}. No cards were added.` };
      for (const { name, text: words, copies, note } of read.found) {
        const id = 'c' + game.next++;
        game.cards.push(note ? { id, name, text: words, note } : { id, name, text: words });
        for (let i = 0; i < copies; i++) game.zones.deck.push({ id: 'k' + game.next++, card: id });
      }
      shuffle(game.zones.deck);
      const saved = save(game);
      return saved.ok ? { ...saved, added: adding } : saved;
    }
    function moveCards({ action, copy, to, count = 1, player = 1 }) {
      const now = getGame();
      if (!now.ok) return now;
      const game = now.game;
      const zones = game.zones;
      if (action === 'shuffle') shuffle(zones.deck);
      else if (action === 'draw') {
        if (!zones.deck.length) return { ok: false, error: 'The deck is empty' };
        const drawn = zones.deck.splice(0, count);
        for (const k of drawn) delete k.by;
        zones[player === 2 ? 'hand2' : 'hand'].push(...drawn);
      } else if (action === 'restart') {
        for (const z of ZONES.slice(1)) zones.deck.push(...zones[z].splice(0));
        for (const k of zones.deck) delete k.by;
        shuffle(zones.deck);
      } else if (action === 'players') {
        game.players = count === 2 ? 2 : 1;
        // With one player again, the second hand goes back into the deck so no card is out of sight.
        if (game.players === 1 && zones.hand2.length) {
          zones.deck.push(...zones.hand2.splice(0));
          shuffle(zones.deck);
        }
      } else if (action === 'move' && ZONES.includes(to)) {
        const from = ZONES.find((z) => zones[z].some((k) => k.id === copy));
        if (!from) return { ok: false, error: 'That card is no longer there.' };
        const [moved] = zones[from].splice(zones[from].findIndex((k) => k.id === copy), 1);
        // Who held the card last is remembered, so the table shows who played it.
        if (HANDS[from]) moved.by = HANDS[from];
        if (HANDS[to]) moved.by = HANDS[to];
        if (to === 'deck') {
          delete moved.by;
          zones.deck.unshift(moved);
        } else zones[to].push(moved);
      } else return { ok: false, error: 'Unknown move.' };
      return save(game);
    }
    // Old wordings and removed cards are kept, so every change has a way back.
    function changeCard({ card: id, action = 'edit', name, text: words = '', wording }) {
      const now = getGame();
      if (!now.ok) return now;
      const game = now.game;
      const gone = (game.removed ||= []);
      if (action === 'unremove') {
        const at = gone.findIndex((r) => r.card.id === id);
        if (at < 0) return { ok: false, error: 'That card is not in the removed cards.' };
        const held = ZONES.reduce((n, z) => n + game.zones[z].length, 0);
        const total = held + gone[at].copies.length;
        if (total > MAX_CARDS)
          return { ok: false, error: `That would make ${total} cards; the most is ${MAX_CARDS}. Remove some cards first.` };
        const [back] = gone.splice(at, 1);
        game.cards.push(back.card);
        // With one player there is no second hand on screen, so those copies go to the deck.
        for (const { zone, copy } of back.copies) game.zones[zone === 'hand2' && game.players !== 2 ? 'deck' : zone].push(copy);
        return save(game);
      }
      const card = game.cards.find((c) => c.id === id);
      if (!card) return { ok: false, error: 'That card is no longer there.' };
      if (action === 'remove') {
        const copies = [];
        for (const zone of ZONES) {
          for (const copy of game.zones[zone]) if (copy.card === id) copies.push({ zone, copy });
          game.zones[zone] = game.zones[zone].filter((k) => k.card !== id);
        }
        game.cards = game.cards.filter((c) => c.id !== id);
        gone.push({ card, copies });
        return save(game);
      }
      let next;
      if (action === 'restore') {
        next = card.history?.[wording];
        if (!next) return { ok: false, error: 'That earlier wording is not there.' };
      } else if (action === 'edit') {
        next = { name: String(name ?? '').trim(), text: String(words).trim() };
        if (!next.name) return { ok: false, error: 'A card needs a name. Nothing was changed.' };
      } else return { ok: false, error: 'Unknown change.' };
      if (next.name === card.name && next.text === card.text) return { ok: true, game, same: true };
      card.history = [{ name: card.name, text: card.text }, ...(card.history || [])].slice(0, 10);
      card.name = next.name;
      card.text = next.text;
      return save(game);
    }
    const earlier = () => {
      try {
        return JSON.parse(storage.getItem(BEFORE)) || [];
      } catch {
        return [];
      }
    };
    // Puts another game in place of this one, after putting this one aside.
    function replace(current, next, kept, forget) {
      const worthKeeping = current.cards.length || current.removed?.length;
      if (worthKeeping && JSON.stringify(current) !== JSON.stringify(next)) {
        if (kept.length >= KEPT && !forget)
          return { ok: false, full: true, error: `${KEPT} earlier sets of cards are kept. Going on forgets the oldest one.` };
        kept = [{ when: new Date().toISOString(), game: current }, ...kept].slice(0, KEPT);
      }
      let had;
      try {
        had = storage.getItem(BEFORE);
        storage.setItem(BEFORE, JSON.stringify(kept));
      } catch {
        return { ok: false, error: 'There is no room to keep your current cards, so nothing was loaded. Save a backup first.' };
      }
      const saved = save(next);
      // Not saved: put the list of earlier cards back, or the chosen set would be in neither place.
      if (!saved.ok) {
        try {
          if (had === null) storage.removeItem(BEFORE);
          else storage.setItem(BEFORE, had);
        } catch {}
      }
      return saved;
    }
    function transferCards({ action, file, index = 0, forget = false }) {
      const now = getGame();
      if (!now.ok) return now;
      const game = now.game;
      if (action === 'backup') return { ok: true, file: JSON.stringify({ app: KEY, version: 1, game }, null, 1) };
      if (action === 'export') {
        const rows = game.cards.map((c) => [c.name, c.text, ZONES.flatMap((z) => game.zones[z]).filter((k) => k.card === c.id).length, c.note || '']);
        return { ok: true, file: '\ufeff' + [['name', 'text', 'copies', 'note'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n' };
      }
      if (action === 'earlier') return { ok: true, list: earlier().map((e) => ({ when: e.when, cards: e.game.cards.length })) };
      if (action === 'load') {
        let read;
        try {
          read = JSON.parse(file);
        } catch {
          read = null;
        }
        if (read?.app !== KEY || !isGame(upgrade(read.game))) return { ok: false, error: 'Not a backup file. Your cards were not changed.' };
        return replace(game, read.game, earlier(), forget);
      }
      if (action === 'back') {
        const kept = earlier();
        const [chosen] = kept.splice(index, 1);
        if (!chosen) return { ok: false, error: 'Those cards are not there.' };
        return replace(game, upgrade(chosen.game), kept, forget);
      }
      return { ok: false, error: 'Unknown action.' };
    }
    // The note replaced or cleared last is kept, so it can be brought back.
    function setNote({ card: id, note = '', action = 'save' }) {
      const now = getGame();
      if (!now.ok) return now;
      const card = now.game.cards.find((c) => c.id === id);
      if (!card) return { ok: false, error: 'That card is no longer there.' };
      let next;
      if (action === 'clear') next = '';
      else if (action === 'undo') next = card.oldNote || '';
      else {
        next = String(note).trim();
        if (!next) return { ok: false, error: 'Type a note first. To take a note away, use "Clear note".' };
        if (next.length > 500) return { ok: false, error: `Too long: ${next.length} characters, the most is 500.` };
      }
      if (next === (card.note || '')) return { ok: true, game: now.game, same: true };
      card.oldNote = card.note || '';
      card.note = next;
      return save(now.game);
    }
    return { getGame, addCards, moveCards, changeCard, transferCards, setNote };
  }

  const api = { createStore, KEY };
  if (typeof module !== 'undefined') module.exports = api;
  else root.CardData = api;
})(this);
