'use strict';
// Deckpress's own small icons, drawn as shapes so they print sharp. No downloads, no icon fonts.
(function (root) {
  const PATHS = {
    star: 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z',
    shield: 'M12 2l8 3v6c0 5.2-3.4 9.3-8 11-4.6-1.7-8-5.8-8-11V5z',
    bolt: 'M13.5 2L4 14h6.5L9.5 22 20 9.5h-7z',
    heart: 'M12 21C5 16 2 12.400 2 8.500 2 5.500 4.300 3.500 7 3.500c2 0 3.900 1.100 5 3 1.100-1.900 3-3 5-3 2.700 0 5 2 5 5 0 3.900-3 7.500-10 12.500z',
    flame: 'M12 2c1 4 7 6.500 7 12.500A7 7 0 015 14.500c0-3 1.500-4.500 2.500-5.500 0 2 1 3 2 3.500C9 8 10 4.500 12 2z',
    leaf: 'M20 3C9 3 4 8 4 14c0 1.700.500 3 1 4l-2 3 1.500 1 2-3c1.200.700 2.700 1 4 1 7 0 10-7 9.500-17zM7 17c2-5 5-7 9-9-3 3-6 5-8 10z',
    sword: 'M20 2l2 2-10 11 2 2-1.500 1.500-2.500-2-4 5-2-2 5-4-2-2.500L8.500 11l2 2z',
    coin: 'M12 2a10 10 0 100 20 10 10 0 000-20zm0 4a6 6 0 110 12 6 6 0 010-12zm-1 3v6h2V9z',
    drop: 'M12 2c4 6 7 9.500 7 13a7 7 0 01-14 0c0-3.500 3-7 7-13z',
    moon: 'M14 2a10 10 0 108 12A8 8 0 0114 2z',
  };
  // The icon a number gets from its name. An unknown name gets none.
  const FOR_STAT = { cost: 'coin', price: 'coin', attack: 'sword', power: 'sword', health: 'heart', life: 'heart', defense: 'shield', defence: 'shield', speed: 'bolt', magic: 'star' };
  const forStat = (name) => {
    const key = name.trim().toLowerCase();
    return Object.hasOwn(FOR_STAT, key) ? FOR_STAT[key] : '';
  };
  function svg(name, className) {
    const ns = 'http://www.w3.org/2000/svg';
    const node = document.createElementNS(ns, 'svg');
    node.setAttribute('viewBox', '0 0 24 24');
    node.setAttribute('class', 'icon ' + (className || ''));
    node.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', PATHS[name]);
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('fill-rule', 'evenodd');
    node.append(path);
    return node;
  }
  const api = { NAMES: Object.keys(PATHS), forStat, svg };
  if (typeof module !== 'undefined') module.exports = api; else root.Icons = api;
})(this);
