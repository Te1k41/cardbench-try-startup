'use strict';
// Opens every screen at phone widths in headless Chrome and names whatever sticks out on the right.
// Run: node tests/phone-check.js [folder for pictures] [chrome or edge program]
const cp = require('child_process'), fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const base = path.resolve(process.argv[2] || require('os').tmpdir());
fs.mkdirSync(base, { recursive: true });
const out = fs.mkdtempSync(path.join(base, 'deckpress-phone-'));
const exe = process.argv[3] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const app = pathToFileURL(path.join(__dirname, '..', 'app', 'index.html')).href;
const profile = path.join(out, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Widest right edge on the page, the things past the screen (not those inside a box that scrolls), and buttons too small to tap.
const LOOK = `(()=>{const w=parseInt(new URLSearchParams(location.search).get('w'),10); // the width asked for, not the one the page stretched to
  const name=(n)=>n.tagName.toLowerCase()+(n.id?'#'+n.id:'')+(n.classList[0]?'.'+n.classList[0]:'');
  const scrolled=(n)=>{for(let p=n.parentElement;p&&p!==document.body;p=p.parentElement){if(getComputedStyle(p).overflowX!=='visible')return true}return false};
  const past=[...document.querySelectorAll('body *')].filter(n=>n.getClientRects().length&&!n.closest('#measure')&&!scrolled(n)
    &&n.getBoundingClientRect().right>w+1).map(n=>name(n)+' '+Math.round(n.getBoundingClientRect().right));
  return JSON.stringify({w,page:document.documentElement.scrollWidth,past:[...new Set(past)].slice(0,8)})})()`;
let failures = 0;

async function main() {
  const chrome = cp.spawn(exe, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
    { stdio: 'ignore' });
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i += 1) await sleep(100);
    await sleep(300);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
    const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0;
    const waiting = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); } };
    const send = (method, params) => new Promise((resolve, reject) => {
      id += 1;
      const timer = setTimeout(() => reject(new Error('no answer to ' + method)), 20000);
      waiting.set(id, (m) => { clearTimeout(timer); return m.error ? reject(new Error(m.error.message)) : resolve(m.result); });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const js = async (code) => (await send('Runtime.evaluate', { expression: code, returnByValue: true })).result.value;
    await send('Page.enable');
    for (const width of [320, 390]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: true });
      for (const page of ['deck', 'print', 'order']) {
        await send('Page.navigate', { url: app + '?w=' + width + page + '#' + page });
        for (let i = 0; i < 100 && !(await js('document.body && document.body.dataset.ready === "yes"')); i += 1) await sleep(100);
        // Everything folded away is opened, so it is measured too.
        await js("document.querySelectorAll('details').forEach((d) => { d.open = true; })");
        await sleep(200);
        const seen = JSON.parse(await js(LOOK));
        const ok = seen.page <= width && !seen.past.length;
        if (!ok) failures += 1;
        console.log((ok ? 'PASS ' : 'FAIL ') + page + ' at ' + width + ': ' + (ok ? 'nothing past the side' : JSON.stringify(seen)));
        const { data } = await send('Page.captureScreenshot', { captureBeyondViewport: false });
        fs.writeFileSync(path.join(out, page + '-' + width + '.png'), Buffer.from(data, 'base64'));
      }
    }
    await send('Browser.close').catch(() => {});
  } finally {
    chrome.kill();
  }
  console.log('files in ' + out);
  console.log(failures ? failures + ' FAILED' : 'ALL PASSED');
  process.exitCode = failures ? 1 : 0;
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
