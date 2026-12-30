/**
 * Photograph every screen of the running prototype, for the deck, the report and the README.
 *
 *   npm run dev
 *   node tools/shots.mjs [docs/shots] [url]
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const OUT = process.argv[2] ?? 'docs/shots';
const URL = process.argv[3] ?? 'http://localhost:5180/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--hide-scrollbars', '--force-color-profile=srgb'] });

async function open(path, viewport) {
  const page = await (await browser.createBrowserContext()).newPage();
  await page.setViewport(viewport);
  await page.goto(URL + path, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** The officer's screens, full window. */
async function desktop(list) {
  const page = await open('#/overview', { width: 1440, height: 900, deviceScaleFactor: 1.5 });
  await page.waitForSelector('.page .box', { timeout: 20000 });
  for (const [name, path] of list) {
    await page.evaluate((p) => { location.hash = p; }, path);
    // The dashboard is a little taller than the rest, so its charts are not cut off.
    await page.setViewport({ width: 1440, height: name === 'overview' ? 960 : 900, deviceScaleFactor: 1.5 });
    await sleep(1100);
    await page.screenshot({ path: join(OUT, `${name}.png`) });
  }
}

async function cover() {
  const page = await open('', { width: 1440, height: 900, deviceScaleFactor: 1.5 });
  await page.waitForSelector('.cover-go:not([disabled])', { timeout: 20000 });
  await sleep(4500); // the thread finishes drawing itself
  await page.screenshot({ path: join(OUT, 'cover.png') });
}

/** The farmer's phone, cropped to the phone itself. */
async function phone() {
  const page = await open('#/phone/today', { width: 1366, height: 960, deviceScaleFactor: 2 });
  await page.waitForSelector('.phone-body .card', { timeout: 20000 });
  const shot = async (name) => { await sleep(700); await (await page.$('.phone')).screenshot({ path: join(OUT, `phone-${name}.png`) }); };
  const tab = (t) => page.evaluate((x) => [...document.querySelectorAll('.tabbar button')].find((b) => b.textContent.includes(x)).click(), t);
  const scroll = (sel, gap = 12) => page.evaluate((s, g) => {
    const body = document.querySelector('.phone-body');
    body.scrollTop += document.querySelector(s).getBoundingClientRect().top - body.getBoundingClientRect().top - g;
  }, sel, gap);
  await sleep(900);
  await shot('today');
  await tab('Scan'); await sleep(500);
  await page.click('.grid2 .act.ghost');
  await page.waitForSelector('.act.leaf', { timeout: 30000 });
  await shot('scan');
  await scroll('.phone-body > .card.rise');
  await shot('advice');
  await page.click('.act.leaf');
  await tab('Market'); await sleep(400);
  await shot('market');
  await page.click('.act.saffron'); await sleep(600);
  await shot('booking');
  await page.evaluate(() => document.querySelector('.sheet-back').click());
  // The sample sale slip, read and checked. The reader fetches its language files the first time.
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Use a sample slip')).click());
  await page.waitForFunction(() => document.querySelector('.phone-body').innerText.includes('nothing uploaded'), { timeout: 60000 });
  await page.evaluate(() => { document.querySelector('.phone-body').scrollTop = 1e6; });
  await shot('slip');
  await tab('Ask'); await sleep(400);
  await page.click('.card .act.sm.ghost'); await sleep(600);
  await scroll('.phone-body > .card.rise');
  await shot('ask');
  await tab('Grow');
  await shot('grow');
}

await Promise.all([
  cover(),
  phone(),
  desktop([
    ['overview', '#/overview'], ['board-radar', '#/board/radar'], ['board-wave', '#/board/wave'], ['board-water', '#/board/water'],
    ['board-runs', '#/board/runs'], ['weather', '#/weather'], ['mandi-rates', '#/market'], ['lots', '#/lots'],
  ]),
  desktop([
    ['questions', '#/questions'], ['warnings', '#/warnings'], ['crop-protection', '#/library'], ['schemes', '#/schemes'],
    ['data-sources', '#/data'], ['both', '#/split'],
  ]),
]);
await browser.close();
console.log('screens saved to', OUT);
