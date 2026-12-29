# Deckpress

**This is a test project.** It is an early version, shared to get feedback. It may change or go away.

Deckpress is for hobby game designers: fill in your cards and get a PDF that prints at playing-card size (63 x 88 mm), without a design program.

## Start it

Best on a computer, with Chrome or Edge:

- **Online:** open <https://te1k41.github.io/cardbench-try-startup/>
- **Or on your own computer:** download this repository (Code > Download ZIP), unzip it and double-click `index.html`.

An example deck shows first. Change a card, or press "Remove the example cards" and add your own.
To print, open "Print", print the test page and measure it, then "Save the cards as PDF". Set the size to 100%, never "Fit to page".

## Your cards

They are saved only in your browser, on your device. The page does not send them anywhere.
Clearing your browser's data erases them, so use "Backup and card back" > "Save a backup file" now and then.
To move a deck to another device, save a backup file there and load it on the other.

"Order from a print shop" is only a stand-in: nothing is ordered and nothing is paid.

This replaces the earlier card game tester at the same address. Cards saved in that tester are not shown here.

## For developers

No installing and no server. The tool is in `app/`; `index.html` at the top is the same page as `app/index.html`.
With Node.js, `node --test tests/cards.test.js` runs the tests. `tests/browser-check.js` and `tests/phone-check.js` need Chrome.
