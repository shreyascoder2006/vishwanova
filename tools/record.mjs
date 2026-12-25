/**
 * Record the demo against the running prototype.
 *
 * Not a slideshow: this drives the real app in a real browser — clicking the tabs, running the leaf
 * model on the device, dragging the forecast slider, warning the villages downwind — and captures
 * the frames off the page as it happens. Each scene is held for exactly as long as its narration
 * clip, so the picture and the voice line up without hand-editing.
 *
 *   node tools/record.mjs <scratch-dir> [url]
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const S = process.argv[2];
const URL = process.argv[3] ?? 'http://localhost:5180/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const W = 1600;
const H = 900;

const timing = JSON.parse(readFileSync(join(S, 'timing.json'), 'utf8'));
const frames = join(S, 'frames');
mkdirSync(frames, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  args: [`--window-size=${W},${H}`, '--hide-scrollbars', '--disable-gpu', '--no-sandbox',
         '--force-color-profile=srgb', '--font-render-hinting=none', '--autoplay-policy=no-user-gesture-required'],
});
const page = (await browser.pages())[0];
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });

/* A soft pointer the viewer can follow, since a screencast does not capture the real cursor. */
const CURSOR = `
  (() => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div');
    c.id = '__cur';
    c.style.cssText = 'position:fixed;left:-50px;top:-50px;width:26px;height:26px;border-radius:99px;' +
      'background:rgba(232,118,26,.3);border:2px solid #e8761a;z-index:2147483647;pointer-events:none;' +
      'transition:left .45s cubic-bezier(.4,0,.2,1),top .45s cubic-bezier(.4,0,.2,1),transform .18s;' +
      'box-shadow:0 0 0 6px rgba(232,118,26,.12)';
    document.body.appendChild(c);
    window.__moveCur = (x, y) => { c.style.left = (x - 13) + 'px'; c.style.top = (y - 13) + 'px'; };
    window.__tapCur = () => { c.style.transform = 'scale(.6)'; setTimeout(() => c.style.transform = 'scale(1)', 170); };
  })();
`;

let shots = 0;
const client = await page.createCDPSession();
const index = [];
client.on('Page.screencastFrame', async ({ data, sessionId, metadata }) => {
  const name = `f${String(shots++).padStart(5, '0')}.jpg`;
  writeFileSync(join(frames, name), Buffer.from(data, 'base64'));
  index.push({ name, t: metadata.timestamp });
  try { await client.send('Page.screencastFrameAck', { sessionId }); } catch { /* page gone */ }
});

async function point(sel) {
  const box = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel);
  if (!box) return null;
  await page.evaluate(({ x, y }) => window.__moveCur?.(x, y), box);
  await sleep(500);
  return box;
}

async function tap(sel) {
  const box = await point(sel);
  if (!box) { console.log('  miss', sel); return false; }
  await page.evaluate(() => window.__tapCur?.());
  await sleep(150);
  await page.mouse.click(box.x, box.y);
  await sleep(250);
  await page.evaluate(CURSOR);
  return true;
}

/** Text is read, so scroll it slowly rather than jumping. */
async function glide(sel, to, ms) {
  const steps = Math.max(1, Math.round(ms / 28));
  for (let i = 1; i <= steps; i++) {
    const e = i / steps;
    const ease = e < 0.5 ? 2 * e * e : 1 - (-2 * e + 2) ** 2 / 2;
    await page.evaluate((s, v) => { const el = document.querySelector(s); if (el) el.scrollTop = v; }, sel, to * ease);
    await sleep(24);
  }
}

async function drag(sel, from, to, ms) {
  const steps = Math.max(1, Math.round(ms / 40));
  for (let i = 0; i <= steps; i++) {
    const v = Math.round(from + (to - from) * (i / steps));
    await page.evaluate((s, val) => {
      const el = document.querySelector(s);
      if (!el) return;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, String(val));
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, sel, v);
    await sleep(36);
  }
}

const PHONE = '.phone-body';
const RAIL = '.rail';

/** Each scene gets exactly its clip's length; whatever is left after the actions is a held shot. */
async function scene(id, body) {
  const t = timing.find((x) => x.id === id);
  const end = Date.now() + t.scene * 1000;
  console.log(id, `${t.scene}s`);
  await body(t.scene * 1000);
  const left = end - Date.now();
  if (left > 0) await sleep(left);
  else console.log('  over by', -left, 'ms');
}

await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 });
await sleep(2500);
await page.evaluate(CURSOR);
await client.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
const t0 = Date.now();

// 1 — the cover
await scene('01-open', async () => { await sleep(800); });

// 2 — today
await scene('02-today', async (ms) => {
  await tap('.cover-go');
  await sleep(2600);
  await page.evaluate(() => { document.querySelectorAll('.switcher button')[0].click(); });
  await sleep(1400);
  await page.evaluate(CURSOR);
  await point('.strip svg');
  await glide(PHONE, 150, ms * 0.3);
  await glide(PHONE, 0, 900);
});

// 3 — the scan, running on the device
await scene('03-scan', async () => {
  await page.evaluate(() => { [...document.querySelectorAll('.tabbar button')].find((b) => b.textContent.includes('Scan'))?.click(); });
  await sleep(900);
  await page.evaluate(CURSOR);
  await tap('.grid2 .act.ghost');
  await sleep(4200);
  await glide(PHONE, 240, 2200);
});

// 4 — the honest accuracy table
await scene('04-honest', async (ms) => {
  await glide(PHONE, 2600, ms * 0.55);
});

// 5 — the advisory
await scene('05-advice', async (ms) => {
  await glide(PHONE, 1200, 1800);
  await sleep(900);
  await glide(PHONE, 1750, ms * 0.4);
});

// 6 — the waiting period has already reached the market screen
await scene('06-market', async () => {
  await page.evaluate(() => { [...document.querySelectorAll('.tabbar button')].find((b) => b.textContent.includes('Market'))?.click(); });
  await sleep(900);
  await page.evaluate(CURSOR);
  await glide(PHONE, 320, 2400);
});

// 7 — the taluka board
await scene('07-board', async (ms) => {
  await page.evaluate(() => { document.querySelectorAll('.switcher button')[2].click(); });
  await sleep(2600);
  await page.evaluate(CURSOR);
  await point('.stage svg');
  await sleep(ms * 0.2);
});

// 8 — the plume, and warning the villages downwind
await scene('08-spread', async () => {
  await drag('.rail input[type=range]', 18, 66, 7000);
  await drag('.rail input[type=range]', 66, 30, 2600);
  await glide(RAIL, 420, 1600);
  await sleep(700);
  await tap('.rail .act.saffron');
  await sleep(1600);
});

// 9 — asking in Marathi
await scene('09-ask', async (ms) => {
  await page.evaluate(() => { document.querySelectorAll('.switcher button')[0].click(); });
  await sleep(1600);
  await page.evaluate(CURSOR);
  await page.evaluate(() => { [...document.querySelectorAll('.tabbar button')].find((b) => b.textContent.includes('Ask'))?.click(); });
  await sleep(900);
  await page.evaluate(CURSOR);
  await tap('.card .act.sm.ghost');
  await sleep(1500);
  await glide(PHONE, 520, ms * 0.3);
});

// 10 — practices and schemes
await scene('10-grow', async (ms) => {
  await page.evaluate(() => { [...document.querySelectorAll('.tabbar button')].find((b) => b.textContent.includes('Grow'))?.click(); });
  await sleep(900);
  await page.evaluate(CURSOR);
  await glide(PHONE, 900, ms * 0.55);
});

// 11 — booking, with the fare split shown before she agrees
await scene('11-transport', async () => {
  await page.evaluate(() => { [...document.querySelectorAll('.tabbar button')].find((b) => b.textContent.includes('Market'))?.click(); });
  await sleep(900);
  await page.evaluate(CURSOR);
  await tap('.act.saffron');
  await sleep(2400);
  await glide('.sheet', 260, 2600);
});

// 12 — both surfaces, and the close
await scene('12-close', async (ms) => {
  await page.evaluate(() => { document.querySelector('.sheet-back')?.click(); });
  await sleep(700);
  await page.evaluate(() => { document.querySelectorAll('.switcher button')[1].click(); });
  await sleep(2600);
  await page.evaluate(CURSOR);
  await page.evaluate(() => window.__moveCur?.(820, 460));
  await sleep(ms * 0.3);
});

await client.send('Page.stopScreencast');
await sleep(400);
writeFileSync(join(S, 'frames.json'), JSON.stringify({ t0, frames: index }));
console.log('captured', index.length, 'frames over', ((Date.now() - t0) / 1000).toFixed(1), 's');
await browser.close();
