'use strict';
// Shows a list box as a row of buttons. The list box stays the one that holds the value.
(function (root) {
  function picker(select, draw) {
    const row = document.createElement('div');
    row.className = 'picker ' + select.id + '-picker';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', select.dataset.label);
    for (const option of select.options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.value = option.value;
      button.title = option.text;
      button.setAttribute('aria-label', option.text);
      draw(button, option);
      button.onclick = () => {
        select.value = option.value;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
        sync();
      };
      row.append(button);
    }
    const sync = () => row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.value === select.value)));
    select.after(row);
    select.hidden = true;
    return sync;
  }
  root.Pickers = { picker };
})(this);
