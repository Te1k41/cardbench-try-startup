'use strict';
// Uses the app in a headless Chrome like a person would, with made-up cards, and reads the sizes out of the real PDF.
// Run: node tests/browser-check.js [folder for pictures and PDFs] [chrome or edge program]
const cp = require('child_process'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { pathToFileURL } = require('url');
// Everything goes into a new folder inside the given one; nothing that was there is touched.
const base = path.resolve(process.argv[2] || require('os').tmpdir());
fs.mkdirSync(base, { recursive: true });
const out = fs.mkdtempSync(path.join(base, 'deckpress-check-'));
const exe = process.argv[3] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const app = pathToFileURL(path.join(__dirname, '..', 'app', 'index.html')).href;
const profile = path.join(out, 'profile');
fs.mkdirSync(profile, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, detail) => { if (!ok) failures += 1; console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : ': ' + detail)); };

// Sizes (mm) of the outlines drawn on the first page of a PDF.
function outlines(pdf) {
  const text = pdf.toString('latin1'), found = [];
  for (const m of text.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
    let body;
    try { body = zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); } catch { continue; }
    let ctm = [1, 0, 0, 1, 0, 0], points = [];
    const stack = [], nums = [];
    const add = (x, y) => points.push([ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]);
    for (const t of body.split(/\s+/)) {
      if (/^-?[\d.]+$/.test(t)) { nums.push(Number(t)); continue; }
      if (t === 'q') stack.push(ctm);
      else if (t === 'Q') ctm = stack.pop() || ctm;
      else if (t === 'cm') { const [a, b, c, d, e, f] = nums.slice(-6), p = ctm;
        ctm = [a * p[0] + b * p[2], a * p[1] + b * p[3], c * p[0] + d * p[2], c * p[1] + d * p[3], e * p[0] + f * p[2] + p[4], e * p[1] + f * p[3] + p[5]]; }
      else if (t === 're') { const [x, y, w, h] = nums.slice(-4); add(x, y); add(x + w, y + h); }
      else if (t === 'm' || t === 'l') add(nums[nums.length - 2], nums[nums.length - 1]);
      else if (/^(f|f\*|S|s|B|B\*|n)$/.test(t)) {
        if (points.length) {
          const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
          found.push({ x: Math.min(...xs) * 25.4 / 72, y: Math.min(...ys) * 25.4 / 72,
            w: (Math.max(...xs) - Math.min(...xs)) * 25.4 / 72, h: (Math.max(...ys) - Math.min(...ys)) * 25.4 / 72 });
        }
        points = [];
      }
      nums.length = 0;
    }
    if (found.some((r) => Math.abs(r.w - 63) < 2 && Math.abs(r.h - 88) < 2)) break; // the first page with cards
  }
  return found;
}
const cardOutline = (pdf) => outlines(pdf).filter((r) => Math.abs(r.w - 63) < 2 && Math.abs(r.h - 88) < 2)
  .sort((a, b) => Math.abs(b.w - 63) + Math.abs(b.h - 88) - Math.abs(a.w - 63) - Math.abs(a.h - 88))[0];

async function main() {
  const chrome = cp.spawn(exe,
    ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1280,900', 'about:blank'],
    { stdio: 'ignore' });
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i += 1) await sleep(100);
    await sleep(300);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
    const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0, loads = 0;
    const waiting = new Map(), errors = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); }
      if (m.method === 'Page.javascriptDialogOpening') { console.log('dialog: ' + m.params.type + ' ' + m.params.message);
        ws.send(JSON.stringify({ id: (id += 1), method: 'Page.handleJavaScriptDialog', params: { accept: true } })); waiting.set(id, () => {}); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
    };
    const send = (method, params) => new Promise((resolve, reject) => {
      id += 1;
      const timer = setTimeout(() => reject(new Error('no answer to ' + method + ' ' + String(JSON.stringify(params)).slice(0, 200))), 20000);
      waiting.set(id, (m) => { clearTimeout(timer); return m.error ? reject(new Error(method + ': ' + m.error.message)) : resolve(m.result); });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const js = async (code) => {
      const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(code + ': ' + r.exceptionDetails.exception.description);
      return r.result.value;
    };
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: out });
    const load = async (hash) => {
      loads += 1; // a new address each time, so the page really starts again
      await send('Page.navigate', { url: app + '?load=' + loads + (hash || '') });
      for (let i = 0; i < 100 && !(await js('document.body && document.body.dataset.ready === "yes"')); i += 1) await sleep(100);
      await js('window.confirm = () => true');
    };
    const type = (sel, value) => js(`{const n=document.querySelector(${JSON.stringify(sel)});
      n.value=${JSON.stringify(value)}; n.dispatchEvent(new Event('input',{bubbles:true}));
      n.dispatchEvent(new Event('change',{bubbles:true}));}`);
    const click = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const textOf = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).innerText`);
    const attach = async (sel, file) => {
      const { root } = await send('DOM.getDocument', {});
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
      await send('DOM.setFileInputFiles', { nodeId, files: [file] });
      await sleep(600);
    };
    const shot = async (name) => fs.writeFileSync(path.join(out, name), Buffer.from((await send('Page.captureScreenshot', {})).data, 'base64'));
    const pdf = async (name, testing) => {
      await js(`document.body.classList.toggle('testing', ${!!testing}); window.dispatchEvent(new Event('beforeprint'))`);
      const data = Buffer.from((await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true })).data, 'base64');
      fs.writeFileSync(path.join(out, name), data);
      await js("document.body.classList.remove('testing')");
      return data;
    };
    const pageCount = (data) => (data.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
    const mm = (r) => (r ? r.w.toFixed(2) + ' x ' + r.h.toFixed(2) + ' mm' : 'no card outline found');
    const within = (r) => !!r && Math.abs(r.w - 63) <= 0.5 && Math.abs(r.h - 88) <= 0.5;

    console.log('-- first visit');
    await load();
    check('a first visit shows the example deck', (await js("document.querySelectorAll('#card-list li').length")) === 8);
    check('the example has no warnings', (await js("document.querySelectorAll('#card-warnings li').length")) === 0);
    await shot('example.png');
    await load('#print');
    check('every example card is ready to print', /Ready to print/.test(await textOf('#ready')), await textOf('#warnings'));
    await shot('example-print.png');
    const sample = await pdf('example.pdf');
    check('example PDF: two card sheets and the back', pageCount(sample) === 3, pageCount(sample));
    check('example card outline', within(cardOutline(sample)), mm(cardOutline(sample)));
    await load();
    await type('#title', 'My own frog');
    await type('#back-colour', 'red');
    await click('#example-remove');
    await sleep(500);
    await load();
    check('removing the example keeps a changed card', /My own frog/.test(await textOf('#card-list')) &&
      (await js("document.querySelectorAll('#card-list li').length")) === 1);
    check('removing the example keeps a chosen card back', (await js("document.querySelector('#back-colour').value")) === 'red');
    await click('#delete-card');
    await sleep(500);

    console.log('-- step 1');
    await load();
    check('an emptied deck stays empty', (await js("document.querySelectorAll('#card-list li').length")) === 0);
    check('empty deck says so', /No cards yet/.test(await textOf('#empty')));
    await load('#print');
    check('with no cards printing is off', await js("document.querySelector('#print-cards').disabled"));
    await load();
    await click('#new-card');
    await type('#title', 'Sample Spark');
    await type('#text', 'Deal 2 damage to one made-up dragon.');
    await sleep(500);
    await load();
    check('the card is still there after closing the page', /Sample Spark/.test(await textOf('#card-list')));
    for (const paper of ['a4', 'letter']) {
      await load('#print');
      await type('#paper', paper);
      const cards = await pdf('one-' + paper + '.pdf');
      check(paper + ' card outline in the PDF', within(cardOutline(cards)), mm(cardOutline(cards)));
      check(paper + ' pages: fronts and back', pageCount(cards) === 2, pageCount(cards));
      const test = await pdf('test-' + paper + '.pdf', true);
      check(paper + ' test page box', within(cardOutline(test)), mm(cardOutline(test)));
      check(paper + ' test page is one page', pageCount(test) === 1, pageCount(test));
    }
    await type('#paper', 'a4');

    console.log('-- step 2');
    const picture = async (name, w, h) => {
      const data = await js(`(()=>{const c=document.createElement('canvas');c.width=${w};c.height=${h};const g=c.getContext('2d');
        g.fillStyle='#15803d';g.fillRect(0,0,${w},${h});g.fillStyle='#fde047';g.fillRect(${w / 4},${h / 4},${w / 2},${h / 2});return c.toDataURL()})()`);
      const file = path.join(out, name);
      fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
      return file;
    };
    await load();
    await click('#new-card');
    await type('#layout', 'picture');
    await type('#title', 'Sample Frog');
    await type('#colour', 'green');
    await attach('#picture', await picture('small.png', 120, 80));
    check('a small picture is warned about', /blurry/.test(await textOf('#card-warnings')), await textOf('#card-warnings'));
    await click('#new-card');
    await type('#layout', 'stat');
    await type('#title', 'Sample Golem');
    await type('#text', 'word '.repeat(300));
    await type('#stat-fields input[data-index="0"][data-key="name"]', 'Cost');
    await type('#stat-fields input[data-index="0"][data-key="value"]', '3');
    await attach('#picture', await picture('big.png', 900, 500));
    check('text that does not fit is warned about', /more text than fits/.test(await textOf('#card-warnings')), await textOf('#card-warnings'));
    await load('#print');
    check('not called ready while there are warnings', !/Ready to print/.test(await textOf('#ready')), await textOf('#ready'));
    check('warnings name the cards', /Card 2 "Sample Frog"/.test(await textOf('#warnings')) && /Card 3 "Sample Golem"/.test(await textOf('#warnings')));
    await shot('print-warnings.png');
    await load();
    await click('#card-list li:nth-child(3) button');
    await type('#text', 'Stands very still.');
    await sleep(500);
    await shot('deck.png');
    await click('#backup-save');
    await sleep(800);
    const backup = path.join(out, 'My deck.deckpress.json');
    check('a backup file is saved', fs.existsSync(backup));
    await click('#delete-card');
    check('delete removes one card', (await js("document.querySelectorAll('#card-list li').length")) === 2);
    fs.writeFileSync(path.join(out, 'wrong.json'), '{"app":"other"}');
    await attach('#backup-load', path.join(out, 'wrong.json'));
    check('a wrong backup file changes nothing', /unchanged/.test(await textOf('#status')) &&
      (await js("document.querySelectorAll('#card-list li').length")) === 2);
    await js('window.confirm = () => false');
    await attach('#backup-load', backup);
    check('saying no keeps the deck', (await js("document.querySelectorAll('#card-list li').length")) === 2);
    await js('window.confirm = () => true');
    await attach('#backup-load', backup);
    check('the backup brings the deck back', (await js("document.querySelectorAll('#card-list li').length")) === 3);

    console.log('-- review findings');
    const bmp = path.join(out, 'tiny.bmp');
    const head = Buffer.alloc(54 + 16);
    head.write('BM'); head.writeUInt32LE(70, 2); head.writeUInt32LE(54, 10); head.writeUInt32LE(40, 14);
    head.writeInt32LE(2, 18); head.writeInt32LE(2, 22); head.writeUInt16LE(1, 26); head.writeUInt16LE(24, 28);
    fs.writeFileSync(bmp, head);
    await click('#card-list li:nth-child(2) button');
    await attach('#picture', bmp);
    check('a BMP picture is saved, not stuck', /Saved on this computer/.test(await textOf('#status')), await textOf('#status'));
    await click('#card-list li:nth-child(3) button');
    await click('#picture-remove');
    check('a stat card needs no picture', (await textOf('#card-warnings')) === '', await textOf('#card-warnings'));
    await type('#title', 'M'.repeat(60));
    await type('#stat-fields input[data-index="0"][data-key="name"]', 'W'.repeat(20));
    const wide = await js(`(()=>{const c=document.querySelector('#preview .card');
      return [...c.querySelectorAll('h3,.stats span,.body')].every(n=>n.getBoundingClientRect().right<=c.getBoundingClientRect().right+1)})()`);
    check('long unbroken names stay inside the card', wide);

    console.log('-- step 3');
    await load();
    await js("indexedDB.databases; 0");
    await js(`new Promise((r)=>{const q=indexedDB.open('deckpress');q.onsuccess=()=>{const t=q.result.transaction('decks','readwrite');
      t.objectStore('decks').delete('deck');t.oncomplete=()=>{q.result.close();r()}}})`);
    await load();
    await click('#example-remove');
    await sleep(500);
    const rows = Array.from({ length: 20 }, (_, i) => 'text\tSample ' + (i + 1) + '\tMade-up rule ' + (i + 1) + '\t' + (i === 4 ? 2 : 1));
    await click('#paste-box summary');
    await type('#paste-text', rows.join('\n') + '\nbanana\tNope');
    await click('#paste-add');
    check('20 rows added', (await js("document.querySelectorAll('#card-list li').length")) === 20);
    check('the bad row is named', /Row 21:/.test(await textOf('#paste-result')), await textOf('#paste-result'));
    await sleep(800);
    await load('#print');
    check('21 cards on three sheets',
      (await js("JSON.stringify([...document.querySelectorAll('#print-cards-area .grid')].map(g=>g.children.length))")) === '[9,9,3,9]');
    check('ready when nothing is wrong', /Ready to print/.test(await textOf('#ready')));
    const deck = await pdf('twenty-one.pdf');
    check('PDF has 3 front pages and 1 back page', pageCount(deck) === 4, pageCount(deck));
    check('card outline in the 20-card PDF', within(cardOutline(deck)), mm(cardOutline(deck)));
    // Cards are cut along the lines, so the step from one card to the next is what a cut card measures.
    const nine = outlines(deck).filter((r) => Math.abs(r.w - 63) < 2 && Math.abs(r.h - 88) < 2);
    const steps = (key) => [...new Set(nine.map((r) => r[key].toFixed(2)))].map(Number).sort((a, b) => a - b)
      .filter((v, i, all) => !i || v - all[i - 1] > 5).map((v, i, all) => v - all[i - 1]).slice(1); // edges under 5 mm apart are one line
    const near = (list, size) => list.length === 2 && list.every((v) => Math.abs(v - size) <= 0.5);
    check('cut lines are 63 mm apart across', near(steps('x'), 63), steps('x').map((v) => v.toFixed(2)).join(', '));
    check('cut lines are 88 mm apart down', near(steps('y'), 88), steps('y').map((v) => v.toFixed(2)).join(', '));
    const span = (k, size) => Math.max(...nine.map((r) => r[k] + r[size])) - Math.min(...nine.map((r) => r[k]));
    check('the block of nine is 189 x 264 mm', Math.abs(span('x', 'w') - 189) <= 1 && Math.abs(span('y', 'h') - 264) <= 1,
      span('x', 'w').toFixed(2) + ' x ' + span('y', 'h').toFixed(2));
    await shot('print-sheets.png');

    console.log('-- step 4');
    await load('#order');
    check('order page says nothing is ordered', /Nothing is ordered\. This page is a stand-in\./.test(await textOf('#order')));
    check('order page has nothing to fill in or press',
      (await js("document.querySelectorAll('#order input, #order textarea, #order select, #order button, #order form').length")) === 0);
    await shot('order.png');

    console.log('-- two tabs');
    await load();
    await js(`new Promise((r)=>{const q=indexedDB.open('deckpress');q.onsuccess=()=>{const t=q.result.transaction('decks','readwrite');
      const s=t.objectStore('decks');const g=s.get('deck');
      g.onsuccess=()=>s.put({revision:g.result.revision+1,deck:g.result.deck},'deck');t.oncomplete=()=>{q.result.close();r()}}})`);
    await type('#deck-name', 'Changed here');
    await sleep(500);
    check('newer work from another tab is not written over', /another tab/.test(await textOf('#status')), await textOf('#status'));
    check('no errors in the page', errors.length === 0, errors.join(' | '));
    await send('Browser.close').catch(() => {});
  } finally {
    chrome.kill();
  }
  console.log('files in ' + out);
  console.log(failures ? failures + ' FAILED' : 'ALL PASSED');
  process.exitCode = failures ? 1 : 0;
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
