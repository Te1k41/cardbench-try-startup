# cardbench-try-startup

**This is a test project**: an early version of a tool for card game designers, to try a game before printing it.
It is not a finished product and may change or go away.

## Start it

On a computer, with Chrome or Edge:

- **Online:** open <https://te1k41.github.io/cardbench-try-startup/>
- **Or on your own computer:** download this repository (Code > Download ZIP), unzip it and double-click `index.html`.

Then click "Add cards", type one card name per line, click "Play now" and draw.
"Add player 2" lets you play both sides yourself, with one shared deck.

## Your cards

They are saved only in your browser, on your computer. The page does not send them anywhere.
Clearing your browser's data erases them, so use "My cards" > "Save backup" now and then.
The online page and a downloaded copy keep separate cards.

## For developers

No installing and no server. `index.html` is the whole tool in one file, built from the source in `app/`.
With Node.js, `node --test` runs the tests.
