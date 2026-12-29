'use strict';
// The example deck a first visit starts with: an invented game, with pictures drawn here.
(function (root) {
  const Cards = root.Cards;
  const scene = (sky, ground, shapes) => '<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="800" viewBox="0 0 106 80">'
    + '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + sky[0] + '"/><stop offset="1" stop-color="' + sky[1] + '"/></linearGradient></defs>'
    + '<rect width="106" height="80" fill="url(#s)"/><path d="M0 58Q27 48 53 56T106 54V80H0Z" fill="' + ground + '"/>' + shapes + '</svg>';
  const reeds = '<path d="M8 66V34M14 68V42M94 66V30M99 68V44" stroke="#1f3d2b" stroke-width="1.4" fill="none"/>'
    + '<g fill="#7c4a21"><rect x="6.3" y="30" width="3.4" height="11" rx="1.7"/><rect x="92.3" y="26" width="3.4" height="11" rx="1.7"/></g>';
  const ART = {
    frog: scene(['#0f2e3d', '#4f9d8f'], '#23533f', reeds + '<ellipse cx="53" cy="66" rx="30" ry="6" fill="#3f8f4f"/><ellipse cx="53" cy="54" rx="19" ry="13" fill="#8ccf4d"/><g fill="#8ccf4d"><circle cx="43" cy="42" r="7"/><circle cx="63" cy="42" r="7"/></g><g fill="#fff"><circle cx="43" cy="41" r="4.5"/><circle cx="63" cy="41" r="4.5"/></g><g fill="#122"><circle cx="44" cy="41" r="2.2"/><circle cx="62" cy="41" r="2.2"/></g><path d="M42 55Q53 62 64 55" stroke="#1f4d2a" stroke-width="1.6" fill="none"/>'),
    moth: scene(['#141233', '#4b3a7a'], '#1d2440', '<circle cx="53" cy="36" r="24" fill="#ffd98a" opacity=".22"/><g fill="#d9c7f2"><path d="M51 36C36 8 10 16 18 34s24 10 33 6Z"/><path d="M55 36C70 8 96 16 88 34s-24 10-33 6Z"/></g><g fill="#a98fd6"><path d="M51 40C34 40 26 58 37 60s14-12 14-16Z"/><path d="M55 40c17 0 25 18 14 20s-14-12-14-16Z"/></g><ellipse cx="53" cy="42" rx="4" ry="14" fill="#3a2a55"/><circle cx="53" cy="50" r="5" fill="#ffd56b"/><path d="M52 29L44 18M54 29l8-11" stroke="#d9c7f2" stroke-width="1" fill="none"/>'),
    heron: scene(['#f4a261', '#ffe3b0'], '#6b7f52', '<circle cx="78" cy="26" r="12" fill="#fff3d0"/>' + reeds + '<path d="M50 48v22M58 48v22" stroke="#c98a2b" stroke-width="1.6"/><ellipse cx="55" cy="44" rx="17" ry="10" fill="#5b7488"/><path d="M45 42C36 34 52 28 45 18" stroke="#5b7488" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="46" cy="18" r="5" fill="#5b7488"/><path d="M42 17L27 22l15 1Z" fill="#e0a030"/><circle cx="46" cy="17" r="1.2" fill="#122"/>'),
    mushrooms: scene(['#102a2c', '#2f6b5e'], '#1b3a30', '<g fill="#e9e2c9"><rect x="28" y="46" width="8" height="20" rx="3"/><rect x="54" y="38" width="11" height="28" rx="4"/><rect x="78" y="52" width="6" height="14" rx="2"/></g><g fill="#5ff0c0"><path d="M16 50q16-28 32 0Z"/><path d="M39 42q20-38 41 0Z"/><path d="M69 55q12-20 24 0Z"/></g><g fill="#d8fff0"><circle cx="30" cy="42" r="2.5"/><circle cx="54" cy="31" r="3"/><circle cx="66" cy="36" r="2"/><circle cx="81" cy="49" r="1.8"/><circle cx="12" cy="22" r="1"/><circle cx="92" cy="18" r="1.4"/><circle cx="24" cy="12" r=".8"/></g>'),
    bell: scene(['#0b3550', '#1d7a8c'], '#0e3f47', '<g stroke="#bfeaf0" stroke-width=".8" fill="none" opacity=".7"><circle cx="24" cy="20" r="3"/><circle cx="30" cy="34" r="1.8"/><circle cx="82" cy="16" r="2.4"/></g><g transform="rotate(-14 53 46)"><path d="M33 62q8-4 8-22a12 12 0 0124 0q0 18 8 22Z" fill="#c9962e"/><rect x="50" y="22" width="6" height="7" rx="2" fill="#c9962e"/><circle cx="53" cy="65" r="4" fill="#8a6418"/><path d="M38 54h30" stroke="#f0d27a" stroke-width="2"/></g><path d="M10 70q4-20 0-36M96 70q-6-18 2-34" stroke="#2e9d74" stroke-width="2.4" fill="none"/>'),
    boat: scene(['#5b4b8a', '#f2a07b'], '#2c4a63', '<circle cx="30" cy="40" r="10" fill="#ffe2a8"/><path d="M28 56h52l-9 11H37Z" fill="#7c4a21"/><path d="M54 55V20" stroke="#3b2412" stroke-width="1.6"/><path d="M55 22q22 14 20 30H55Z" fill="#f6ead0"/><path d="M14 70h20M62 73h26" stroke="#a8c6dd" stroke-width="1.2"/>'),
  };
  async function picture(name, height) {
    const img = new Image();
    // Drawn to the shape of the space it fills on its layout, trimming a little sky and water.
    const shaped = ART[name].replace('height="800"', 'height="' + height + '" preserveAspectRatio="xMidYMid slice"');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(shaped);
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 1060;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, 1060, height);
    return { data: canvas.toDataURL('image/png'), width: 1060, height };
  }
  const stats = (...pairs) => pairs.map(([name, value]) => ({ name, value: String(value) }));
  const CARDS = [
    { layout: 'stat', colour: 'green', icon: 'leaf', art: 'frog', title: 'Marsh Frog', stats: stats(['Cost', 1], ['Attack', 1], ['Health', 2]), text: 'Leap: may move past one guard.' },
    { layout: 'stat', colour: 'purple', icon: 'moon', art: 'moth', title: 'Lantern Moth', stats: stats(['Cost', 2], ['Attack', 1], ['Health', 3]), text: 'While it glows, draw one extra card.' },
    { layout: 'stat', colour: 'amber', icon: 'shield', art: 'heron', title: 'Old Heron', stats: stats(['Cost', 4], ['Attack', 3], ['Health', 4]), text: 'Eats one frog to heal fully.' },
    { layout: 'picture', colour: 'green', icon: 'leaf', art: 'mushrooms', title: 'Glowcap Grove', copies: '2', text: 'Place. Your creatures here gain 1 health.' },
    { layout: 'picture', colour: 'blue', icon: 'drop', art: 'bell', title: 'The Sunken Bell', text: 'Ring it to wake every sleeping creature.' },
    { layout: 'picture', colour: 'red', icon: 'flame', art: 'boat', title: 'Reed Boat', text: 'Carry one creature to any place on the marsh.' },
    { layout: 'text', colour: 'slate', icon: 'moon', title: 'Fog Rolls In', copies: '2', text: 'Until your next turn, no creature can be attacked.\n\n"You hear the marsh before you see it."' },
    { layout: 'text', colour: 'amber', icon: 'coin', title: 'Trade at the Dock', text: 'Discard two cards. Take any one card from the discard pile.' },
  ];
  const BACK = 'blue';
  async function deck(nextId) {
    const cards = [];
    for (const { art, ...card } of CARDS) {
      cards.push({ ...Cards.newCard(nextId(), card.layout), ...card, picture: art ? await picture(art, card.layout === 'stat' ? 620 : 800) : null, example: true });
    }
    return { name: 'Lantern Marsh', backColour: BACK, paper: 'a4', cards };
  }
  root.Example = { deck, name: 'Lantern Marsh', backColour: BACK };
})(this);
