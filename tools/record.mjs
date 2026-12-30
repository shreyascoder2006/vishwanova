/**
 * Film the running prototype for the demo video, one frame at a time.
 *
 * It drives the real app: the leaf model runs, the season is dragged back, a truck is booked, the
 * warnings are logged. The app's clock is held still between frames, so a slow frame costs time and
 * never smoothness, and every move is cued to a word of the narration.
 *
 *   python tools/film.py voice <work-dir>
 *   node tools/record.mjs <work-dir> [url] [--only=04-scan,08-radar] [--draft]
 *   python tools/film.py join <work-dir> <out.mp4>
 *
 * Writes <work-dir>/frames/<scene>/*.jpg, and <scene>.json saying how many frames each one is held.
 * --draft takes one picture a second instead of all of them, to look the scenes over quickly.
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}`))?.split('=')[1] ?? (args.includes(`--${name}`) ? '' : undefined);
const [WORK, URL = 'http://localhost:5180/'] = args.filter((a) => !a.startsWith('--'));
const DRAFT = flag('draft') !== undefined;
const ONLY = flag('only')?.split(',');
const FRAMES = join(WORK, DRAFT ? 'draft' : 'frames');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const AT_ONCE = 3;
const FPS = 25;
const W = 1440;
const H = 810;
/** Laid out at 1440 x 810 and drawn at this scale, which makes the picture 1920 x 1080. */
const TO_FULL_HD = 4 / 3;
/** The 2 km cell that Kavita's plot falls in. */
const HER_CELL = '[data-cell="4:-5"]';

/** Each row is one continuous take; the picture fades to paper between rows. */
const TAKES = [
  ['01-open', '02-dashboard'],
  ['03-today'],
  ['04-scan', '05-honest', '06-advice', '07-market'],
  ['08-radar', '09-spread'],
  ['10-ask', '11-tools'],
  ['12-grow'],
  ['13-close'],
];

const timing = JSON.parse(readFileSync(join(WORK, 'timing.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const mix = (a, b, k) => a + (b - a) * k;

/* ------------------------------------------------------------------ what is laid over the app */

function overlay() {
  const make = () => {
    if (document.getElementById('__film')) return;
    const root = document.createElement('div');
    root.id = '__film';
    root.innerHTML = `<style>
      #__film { position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; }
      #__film > * { position: absolute; opacity: 0; }
      #__film .spot { border: 3px solid #e8761a; border-radius: 14px; box-shadow: 0 0 0 5px rgba(232,118,26,.16); }
      #__film .ring { border: 3px solid #e8761a; border-radius: 99px; }
      #__film .cur { left: 0; top: 0; width: 30px; height: 36px; filter: drop-shadow(0 2px 3px rgba(40,34,24,.35)); }
      #__film .note { width: 292px; color: #1d2235; font-family: Inter, system-ui, sans-serif; }
      #__film .note.l { text-align: right; }
      #__film .note small { display: block; font-size: 12.5px; font-weight: 700; letter-spacing: .13em; text-transform: uppercase; color: #a44a06; margin-bottom: 10px; }
      #__film .note b { display: block; font-family: var(--display), Georgia, serif; font-weight: 600; font-size: 50px; line-height: 1.04; letter-spacing: -.025em; }
      #__film .note b.words { font-size: 34px; line-height: 1.12; }
      #__film .note b.mr { font-family: var(--deva), sans-serif; font-size: 33px; line-height: 1.3; letter-spacing: 0; }
      #__film .note p { margin: 11px 0 0; font-size: 17.5px; line-height: 1.5; color: #4a5169; }
      #__film .note div + div { margin-top: 30px; }
      #__film .veil { inset: 0; background: #fbf8f1; opacity: 1; }
    </style>
    <div class="spot"></div><div class="note l"></div><div class="note r"></div><div class="ring"></div>
    <svg class="cur" viewBox="0 0 30 36"><path d="M3 2 L3 27 L9.4 21.2 L13.6 31.4 L18.6 29.3 L14.4 19.4 L23 18.8 Z" fill="#1d2235" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>
    <div class="veil"></div>`;
    document.documentElement.appendChild(root);
    let changes = 0;
    new MutationObserver(() => { changes += 1; }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    const el = (c) => root.querySelector(c);

    window.__find = (t) => {
      if (typeof t === 'string') return document.querySelector(t);
      const all = [...document.querySelectorAll(t.q)].filter((e) => !t.has || e.innerText.toLowerCase().includes(t.has.toLowerCase()));
      return all.at(t.nth ?? 0);
    };
    const scrollerOf = (e) => {
      for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
      return null;
    };
    /** Where something is, and the window of the scrolling box that it has to be seen through. */
    window.__box = (targets) => {
      let b = null;
      let view = null;
      for (const t of [].concat(targets)) {
        const e = window.__find(t);
        if (!e) return { miss: JSON.stringify(t) };
        const r = e.getBoundingClientRect();
        b = b ? { l: Math.min(b.l, r.left), t: Math.min(b.t, r.top), r: Math.max(b.r, r.right), b: Math.max(b.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom };
        const s = scrollerOf(e);
        if (s) { const v = s.getBoundingClientRect(); view = { t: v.top, b: v.bottom }; }
      }
      return { ...b, view };
    };

    /** Lay out one frame and move the app's own animations on by one step. */
    window.__film = (s) => {
      if (s.scroll) document.querySelector(s.scroll.sel).scrollTop = s.scroll.v;
      const put = (e, a, css) => { e.style.opacity = a; if (a > 0) Object.assign(e.style, css); };
      put(el('.spot'), s.spot.a, { left: `${s.spot.l}px`, top: `${s.spot.t}px`, width: `${s.spot.r - s.spot.l}px`, height: `${s.spot.b - s.spot.t}px` });
      put(el('.cur'), s.cur.a, { transform: `translate(${s.cur.x - 3}px, ${s.cur.y - 2}px) scale(${s.cur.k})`, transformOrigin: '3px 2px' });
      put(el('.ring'), s.ring.a, { left: `${s.ring.x - s.ring.r}px`, top: `${s.ring.y - s.ring.r}px`, width: `${s.ring.r * 2}px`, height: `${s.ring.r * 2}px` });
      put(el('.veil'), s.veil, {});
      const phone = document.querySelector('.phone')?.getBoundingClientRect();
      for (const side of ['l', 'r']) {
        const e = el(`.note.${side}`);
        const n = s.notes[side];
        if (n.html !== undefined && e.written !== n.html) { e.innerHTML = n.html; e.written = n.html; }
        put(e, n.a, { transform: `translateY(${(1 - n.a) * 12}px)` });
        if (phone && n.a > 0) Object.assign(e.style, { left: `${side === 'l' ? phone.left - 48 - 292 : phone.right + 48}px`, top: `${phone.top + phone.height * 0.5 - e.offsetHeight / 2}px` });
      }
      let moving = false;
      for (const a of document.getAnimations()) {
        if (a.playState === 'finished' || a.playState === 'idle' || !a.effect) continue;
        if (a.playState !== 'paused') a.pause();
        const now = (Number(a.currentTime) || 0) + s.dt;
        if (now >= a.effect.getComputedTiming().endTime) a.finish(); else a.currentTime = now;
        moving = true;
      }
      let maps = 0;
      for (const svg of document.querySelectorAll('svg')) {
        if (!svg.querySelector('animate')) continue;
        svg.pauseAnimations();
        if (s.gust) svg.setCurrentTime(s.t);
        maps += 1;
      }
      return { moving, maps, seen: `${changes}/${[...document.images].filter((i) => i.complete).length}` };
    };
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
}

/* ------------------------------------------------------------------ the camera */

class Film {
  constructor(page, client) {
    this.page = page;
    this.client = client;
    this.box0 = { l: 0, t: 0, r: 0, b: 0, a: 0 };
    this.boxOn = 0;
    this.cur = { x: W * 0.62, y: H * 0.72, a: 0, k: 1 };
    this.curOn = 0;
    this.idle = 0;
    this.ring = { x: 0, y: 0, r: 0, a: 0 };
    this.notes = { l: { a: 0, to: 0 }, r: { a: 0, to: 0 } };
    this.veil = 1;
    this.veilTo = 1;
    this.tweens = [];
    this.touch = 0;
    this.late = [];
  }

  /* ---- scenes and time */

  begin(id) {
    this.scene = timing.find((t) => t.id === id);
    this.n = 0;
    this.shots = [];
    this.key = null;
    this.dir = join(FRAMES, id);
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
  }

  end() {
    writeFileSync(join(FRAMES, `${this.scene.id}.json`), JSON.stringify(this.shots));
    const over = this.n - this.scene.frames;
    console.log(`${this.scene.id}: ${this.shots.length} pictures for ${this.scene.frames} frames`, over > 0 ? `| OVER by ${over} frames` : '', this.late.length ? `| late: ${this.late.join(', ')}` : '');
    this.late = [];
  }

  state(dt) {
    return {
      dt, t: ((this.scene?.start ?? 0) + (this.n ?? 0)) / FPS, veil: this.veil, ring: this.ring, spot: this.box0, cur: this.cur, scroll: this.scroller,
      notes: { l: { a: this.notes.l.a, html: this.notes.l.html }, r: { a: this.notes.r.a, html: this.notes.r.html } },
    };
  }

  /** Off camera: let the app catch up in real time, and finish anything that is half-way through moving. */
  async settle(sel, ms = 350) {
    if (sel) await this.page.waitForFunction((t) => !!window.__find?.(t), { timeout: 40000 }, sel);
    await sleep(ms);
    await this.page.evaluate((s) => window.__film(s), { ...this.state(1e6), gust: true });
    this.touch += 1;
  }

  async frame() {
    const near = (a, to, step) => (Math.abs(to - a) <= step ? to : a + Math.sign(to - a) * step);
    this.tweens = this.tweens.filter((t) => { t.i += 1; t.step(ease(Math.min(1, t.i / t.n))); return t.i < t.n; });
    this.box0.a = near(this.box0.a, this.boxOn, 1 / 6);
    this.idle += 1;
    if (this.idle > 34) this.curOn = 0;
    this.cur.a = near(this.cur.a, this.curOn, 1 / 6);
    for (const s of ['l', 'r']) this.notes[s].a = near(this.notes[s].a, this.notes[s].to, 1 / 9);
    this.veil = near(this.veil, this.veilTo, 1 / 7);

    // Redrawing a map is slow and its wind moves a pixel or two at a time, so that part goes at a third of the pace.
    const gust = !DRAFT && this.n % 3 === 0;
    const now = { ...this.state(1000 / FPS), gust };
    const got = await this.page.evaluate((s) => window.__film(s), now);
    const key = JSON.stringify({ ...now, t: 0, gust: 0 }) + got.seen + this.touch;
    const fresh = got.moving || key !== this.key || (got.maps && gust) || !this.shots.length;
    if (DRAFT ? this.n % FPS === 12 : fresh) {
      const { data } = await this.client.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true });
      const name = `${String(this.shots.length).padStart(4, '0')}.jpg`;
      writeFileSync(join(this.dir, name), Buffer.from(data, 'base64'));
      this.shots.push({ name, hold: 1 });
      this.key = key;
    } else if (this.shots.length) this.shots.at(-1).hold += 1;
    this.n += 1;
    if (!this.tweens.some((x) => x.scroll)) this.scroller = null;
  }

  async wait(sec) { for (let i = Math.round(sec * FPS); i > 0; i--) await this.frame(); }
  async rest() { while (this.n < this.scene.frames) await this.frame(); }

  when(word, nth = 1) {
    const plain = (w) => w.toLowerCase().replace(/[^a-z']/g, '');
    const hit = this.scene.words.filter((w) => plain(w.word) === plain(word))[nth - 1];
    if (!hit) throw new Error(`"${word}" is not said in ${this.scene.id}`);
    return hit.at;
  }

  /** Hold the shot until a word is about to be spoken. */
  async at(word, { nth = 1, lead = 0.25 } = {}) {
    const stop = Math.round((this.when(word, nth) - lead) * FPS);
    if (this.n > stop + 6) this.late.push(`${word} by ${((this.n - stop) / FPS).toFixed(1)} s`);
    while (this.n < stop) await this.frame();
  }

  /* ---- things that happen while frames go by */

  tween(sec, step, extra = {}) { this.tweens.push({ i: 0, n: Math.max(1, Math.round(sec * FPS)), step, ...extra }); }

  /** The visible part of something, once any scrolling has stopped. */
  async box(target) {
    while (this.tweens.some((t) => t.scroll)) await this.frame();
    const b = await this.page.evaluate((t) => window.__box(t), target);
    if (b.miss) throw new Error(`${this.scene?.id}: nothing on screen matches ${b.miss}`);
    const cut = { l: b.l, r: b.r, t: b.t, b: b.b };
    if (b.view) { cut.t = Math.max(cut.t, b.view.t + 9); cut.b = Math.min(cut.b, b.view.b - 9); }
    if (cut.b - cut.t < 6) throw new Error(`${this.scene?.id}: ${JSON.stringify(target)} is scrolled out of sight`);
    return cut;
  }

  /** Slide the orange box to something. */
  async spot(target, { pad = 7, sec = 0.36 } = {}) {
    const b = await this.box(target);
    const to = { l: b.l - pad, t: b.t - pad, r: b.r + pad, b: b.b + pad };
    const from = this.box0.a > 0.05 ? { ...this.box0 } : { l: to.l - 10, t: to.t - 10, r: to.r + 10, b: to.b + 10 };
    this.tweens = this.tweens.filter((t) => !t.spot);
    this.tween(sec, (k) => { for (const e of ['l', 't', 'r', 'b']) this.box0[e] = mix(from[e], to[e], k); }, { spot: true });
    this.boxOn = 1;
  }

  unspot() { this.boxOn = 0; }
  note(side, html) { Object.assign(this.notes[side], { html, to: 1, a: 0 }); }
  unnote() { this.notes.l.to = 0; this.notes.r.to = 0; }

  /** Scroll a box until `target` (or a number of pixels) sits `gap` below its top edge. */
  async scroll(sel, target, { gap = 14, sec = 0.9 } = {}) {
    const { from, goal } = await this.page.evaluate((sel, target, gap) => {
      const box = document.querySelector(sel);
      const want = typeof target === 'number' ? target : box.scrollTop + window.__find(target).getBoundingClientRect().top - box.getBoundingClientRect().top - gap;
      return { from: box.scrollTop, goal: Math.max(0, Math.min(box.scrollHeight - box.clientHeight, want)) };
    }, sel, target, gap);
    if (Math.abs(goal - from) < 1) return;
    this.unspot();
    this.scroller = { sel, v: from };
    this.tween(sec, (k) => { this.scroller = { sel, v: mix(from, goal, k) }; }, { scroll: true });
  }

  /** Bring the pointer to something. */
  async point(target, sec = 0.6) {
    const b = 'x' in Object(target) ? null : await this.box(target);
    const to = b ? { x: (b.l + b.r) / 2 + Math.min(18, (b.r - b.l) * 0.12), y: (b.t + b.b) / 2 + 2 } : target;
    const from = { x: this.cur.x, y: this.cur.y };
    this.curOn = 1;
    this.tween(sec, (k) => { this.idle = 0; this.cur.x = mix(from.x, to.x, k); this.cur.y = mix(from.y, to.y, k); });
    await this.wait(sec);
    await this.page.mouse.move(this.cur.x, this.cur.y);
    this.touch += 1;
  }

  /** Click something, landing on the word `on` if one is given. */
  async click(target, { on, nth, sec = 0.6, after } = {}) {
    if (on) await this.at(on, { nth, lead: sec + 0.12 });
    await this.point(target, sec);
    this.tween(0.12, (k) => { this.cur.k = 1 - 0.16 * k; });
    await this.wait(0.12);
    await this.page.mouse.click(this.cur.x, this.cur.y);
    this.touch += 1;
    Object.assign(this.ring, { x: this.cur.x, y: this.cur.y });
    this.tween(0.4, (k) => { this.ring.r = 6 + 24 * k; this.ring.a = 0.75 * (1 - k); this.cur.k = 0.84 + 0.16 * Math.min(1, k * 2); });
    if (after) await this.shown(after);
  }

  /** Wait, off camera, for the app to finish working something out. */
  async shown(sel) { await this.page.waitForFunction((t) => !!window.__find(t), { timeout: 40000 }, sel); this.touch += 1; }

  /** Take the pointer off whatever it is resting on. */
  async park() { await this.page.mouse.move(W - 4, 4); this.curOn = 0; this.touch += 1; }

  async drag(points, sec) {
    const steps = Math.round(sec * FPS);
    for (let i = 1; i <= steps; i++) {
      const p = points(ease(i / steps));
      Object.assign(this.cur, { x: p.x, y: p.y });
      this.idle = 0;
      await this.page.mouse.move(p.x, p.y);
      this.touch += 1;
      await this.frame();
    }
  }

  async type(text) { for (const c of text) { await this.page.keyboard.type(c); this.touch += 1; await this.wait(0.12); } }

  /** Fade to paper, change the page out of sight, fade back in. */
  async cut(go, ready) {
    this.unspot(); this.unnote(); this.veilTo = 1; this.curOn = 0;
    await this.wait(0.28);
    await go();
    await this.settle(ready);
    this.veilTo = 0;
  }

  /** Hold to the end of the scene and fade out. */
  async leave() { while (this.n < this.scene.frames - 7) await this.frame(); this.veilTo = 1; this.curOn = 0; this.unspot(); this.unnote(); await this.rest(); }
  async nav(id) { await this.page.evaluate((i) => document.querySelector(`[data-nav="${i}"]`).click(), id); }
}

/* ------------------------------------------------------------------ the scenes */

const note = (kicker, big, text, kind) => `<div><small>${kicker}</small><b class="${kind ?? ''}">${big}</b>${text ? `<p>${text}</p>` : ''}</div>`;
const BODY = '.phone-body';
const RAIL = '.rail';
const tab = (name) => ({ q: '.tabbar button', has: name });
const card = (has) => ({ q: '.phone-body > .card', has });
const line = (has) => ({ q: '.phone-body .kv', has });
const box = (has) => ({ q: '.page .box', has });
const FOUND = '.phone-body > .card.rise';
const ARRIVING = { q: '.rail .panel', has: 'Arriving now' };
const ARRIVED = '.rail .panel:last-child .kv';

const open = async (f, path, ready) => { await f.page.goto(URL + path, { waitUntil: 'domcontentloaded' }); await f.settle(ready, 900); };
const press = async (f, target) => { await f.page.evaluate((t) => window.__find(t).click(), target); await f.settle(null, 250); };

/** What she has already done by the time a later scene opens. */
async function scanned(f, spray = true) {
  await open(f, '#/phone/scan', '.grid2 .act.ghost');
  await press(f, '.phone-body input[type=checkbox]');
  await press(f, '.grid2 .act.ghost');
  await f.settle('.act.leaf');
  if (spray) await press(f, '.act.leaf');
}
async function booked(f) {
  await scanned(f);
  await press(f, tab('Market'));
  await press(f, { q: '.phone-body .act.saffron', has: 'Book space' });
  await press(f, { q: '.sheet .act.saffron', has: 'Reserve' });
  await press(f, { q: '.sheet .act.leaf', has: 'Done' });
}
/** The model loads once per visit, so let it load before the camera rolls. */
async function warm(f) {
  await open(f, '#/phone/scan', '.grid2 .act.ghost');
  await f.page.evaluate(() => { const real = window.fetch; void real('./model/metrics.json'); });
  await sleep(1200);
}

const before = {
  '01-open': (f) => open(f, '', '.cover-go:not([disabled])'),
  '02-dashboard': (f) => open(f, '#/data', '.page .box'),
  '03-today': (f) => open(f, '#/phone/today', '.phone-body .card.urgent'),
  '04-scan': warm,
  '05-honest': (f) => scanned(f, false),
  '06-advice': (f) => scanned(f, false),
  '07-market': (f) => scanned(f),
  '08-radar': async (f) => { await booked(f); await f.nav('radar'); await f.settle('.timeline'); },
  '09-spread': async (f) => { await booked(f); await f.nav('radar'); await f.settle('.ripple'); await press(f, '.ripple'); },
  '10-ask': async (f) => { await booked(f); await press(f, tab('Ask')); },
  '11-tools': async (f) => { await booked(f); await f.nav('questions'); await f.settle('.q'); },
  '12-grow': async (f) => { await booked(f); await press(f, tab('Grow')); },
  '13-close': async (f) => { await booked(f); await f.nav('split'); await f.settle('.ripple'); await press(f, '.ripple'); await press(f, tab('Scan')); },
};

const scenes = {
  '01-open': async (f) => {
    f.veilTo = 0;
    await f.click('.cover-go', { on: 'answering', sec: 0.9 });
    await f.shown('.kpi');
    await f.click('[data-nav="split"]', { on: 'one', nth: 2, sec: 0.8 });
    await f.click('[data-nav="data"]', { on: 'map', sec: 0.8 });
    await f.at('weather');
    await f.spot(box('Taluka boundary'), { pad: 5 });
    await f.at('farmers');
    await f.spot(box('Mandi rates and arrivals'), { pad: 5 });
    await f.at('server');
    await f.spot({ q: '.page .box .kv', has: 'Relay server' });
    await f.at('Everything', { lead: -0.5 });
    f.unspot();
    await f.rest();
  },

  '02-dashboard': async (f) => {
    f.veilTo = 0;
    await f.click('[data-nav="overview"]', { on: 'officer', sec: 0.7 });
    for (const [word, n] of [['Outbreaks', 1], ['questions', 2], ['crates', 3], ['free', 4], ['water', 5]]) { await f.at(word); await f.spot(`.g-kpi > :nth-child(${n})`, { pad: 5 }); }
    await f.at('list');
    await f.spot(box('Needs attention'), { pad: 5 });
    await f.at('every');
    await f.spot('.todo', { pad: 3 });
    await f.at('screen');
    await f.spot({ q: '.todo', nth: 2 }, { pad: 3 });
    await f.at('sidebar');
    await f.spot('.side-nav', { pad: -4 });
    await f.at('field');
    await f.spot(['[data-nav="radar"]', '[data-nav="runs"]'], { pad: 2 });
    for (const [word, id] of [['weather', 'weather'], ['mandi', 'market'], ['lots', 'lots'], ['warnings', 'warnings'], ['crop', 'library'], ['schemes', 'schemes']]) { await f.at(word); await f.spot(`[data-nav="${id}"]`, { pad: 1, sec: 0.28 }); }
    await f.leave();
  },

  '03-today': async (f) => {
    f.veilTo = 0;
    await f.at('Kavita');
    f.note('l', note('A demo farmer', 'Kavita Shelke', '1.2 acres of tomato in Nandur Madmeshwar', 'words'));
    await f.at('strip');
    await f.spot(card('Your season'), { pad: 4 });
    await f.at('knot');
    f.note('r', note('One season', 'A knot for each event', 'Red is a scan, green a spray, blue water, orange a picking, purple a sale.', 'words'));
    await f.at('Drag', { lead: 1.0 });
    const r = await f.box('.strip svg');
    const day = (d) => ({ x: r.l + ((r.r - r.l) * d) / 84, y: r.t + (r.b - r.t) * 0.85 });
    await f.point(day(60), 0.7);
    f.notes.r.to = 0;
    await f.page.mouse.down();
    await f.drag((k) => day(mix(60, 21, k)), 1.7);
    f.note('r', note('Looking back', '10 August', 'Only what was known on that day', 'words'));
    await f.at('day', { lead: -0.35 });
    await f.drag((k) => day(mix(21, 60, k)), 0.85);
    await f.page.mouse.up();
    f.notes.r.to = 0;
    await f.scroll(BODY, '.phone-body .card.urgent', { gap: 12, sec: 0.7 });
    await f.at('card');
    await f.spot('.phone-body .card.urgent', { pad: 4 });
    await f.at('reason');
    await f.spot('.phone-body .card.urgent p.small', { pad: 6 });
    await f.at('hours');
    await f.spot('.phone-body .card.urgent .banner', { pad: 5 });
    await f.leave();
  },

  '04-scan': async (f) => {
    f.veilTo = 0;
    await f.click('.phone-body input[type=checkbox]', { sec: 0.55, after: '.phone-body input[type=checkbox]:checked' });
    await f.click('.grid2 .act.ghost', { on: 'leaf', sec: 0.45, after: '.act.leaf' });
    f.note('l', note('Leaf scan', 'On the phone itself', 'The photograph never leaves it', 'words'));
    await f.at('signal');
    await f.spot({ q: '.phone-body label', has: 'no signal' }, { pad: 5 });
    await f.at('model', { lead: 0.5 });
    await f.scroll(BODY, FOUND, { gap: 190, sec: 1.0 });
    await f.at('fraction');
    await f.spot(`${FOUND} .num`, { pad: 6 });
    await f.at('disease');
    await f.spot([`${FOUND} h2`, `${FOUND} .mr`], { pad: 6 });
    await f.at('sure');
    await f.spot([`${FOUND} .conf`, `${FOUND} .num`], { pad: 7 });
    await f.click(`${FOUND} summary`, { on: 'else', sec: 0.45 });
    await f.spot(`${FOUND} details`, { pad: 5 });
    await f.at('purple', { lead: 0.7 });
    await f.scroll(BODY, 0, { sec: 0.8 });
    f.note('r', note('In purple', 'Where it looked', 'On the two largest spots', 'words'));
    await f.at('where');
    await f.spot('.scanbox', { pad: 4 });
    await f.rest();
  },

  '05-honest': async (f) => {
    f.veilTo = 0;
    f.unnote();
    await f.scroll(BODY, card('How good is this model'), { gap: 90, sec: 1.8 });
    await f.at('Ninety');
    f.note('l', note('In the lab', '96%', 'right on lab photographs'));
    await f.spot(line('Lab photographs'));
    await f.at('twenty');
    f.note('r', note('In the field', '22%', 'right on 2,337 real field leaves it had never seen'));
    await f.spot(line('Field photographs it never saw'));
    await f.at('weakest');
    await f.spot(card('How good is this model'), { pad: 3 });
    await f.at('retraining');
    await f.spot({ q: '.phone-body .card.flat p', has: 'retrained' }, { pad: 5 });
    await f.at('app', { lead: 0.7 });
    f.unnote();
    await f.scroll(BODY, { q: '.phone-body .banner', has: 'Confirm the disease' }, { gap: 300, sec: 1.0 });
    await f.at('confirm');
    await f.spot({ q: '.phone-body .banner', has: 'Confirm the disease' }, { pad: 5 });
    await f.rest();
  },

  '06-advice': async (f) => {
    f.veilTo = 0;
    f.unnote();
    f.unspot();
    await f.scroll(BODY, { q: '.phone-body .card strong', has: 'Azoxystrobin' }, { gap: 110, sec: 0.9 });
    await f.at('Azoxystrobin');
    await f.spot({ q: '.phone-body .row', has: 'Azoxystrobin' });
    await f.at('two');
    f.note('l', note('For her plot', '243 ml', 'in 243 litres of water, for 1.2 acres'));
    await f.spot(line('Dose for your plot'));
    await f.at('waiting');
    f.note('r', note('Waiting period', '3 days', 'between this spray and the next picking'));
    await f.spot(line('Waiting period'));
    await f.at('copied');
    await f.spot({ q: '.phone-body .card p', has: 'Central Insecticides Board' }, { pad: 6 });
    await f.at('language');
    f.unspot();
    await f.click('.act.leaf', { on: 'sprayed', sec: 0.7 });
    await f.rest();
  },

  '07-market': async (f) => {
    f.veilTo = 0;
    f.unnote();
    await f.click(tab('Market'), { on: 'already', sec: 0.6 });
    await f.wait(0.3);
    await f.scroll(BODY, card('Send your harvest'), { gap: 70, sec: 0.9 });
    await f.at('Do');
    await f.spot({ q: '.phone-body .banner.warn', has: 'Do not pick before' }, { pad: 5 });
    await f.at('One');
    await f.spot({ q: '.phone-body .banner', has: 'clear to sell' }, { pad: 5 });
    await f.at('other');
    await f.spot({ q: '.phone-body .banner', has: 'held until' }, { pad: 5 });
    await f.at('held');
    f.note('r', note('Held back', 'Until 20 Sept', 'It was picked one day after a spray that needs five', 'words'));
    await f.at('When', { lead: 0.5 });
    f.unspot();
    f.unnote();
    await f.click({ q: '.phone-body .act.saffron', has: 'Book space' }, { on: 'books', sec: 0.6, after: '.sheet' });
    await f.wait(0.4);
    await f.scroll('.sheet', { q: '.sheet .kv', has: 'You pay' }, { gap: 230, sec: 0.8 });
    await f.at('pays');
    f.note('l', note('She pays', '₹155', 'for nine crates to Pimpalgaon Baswant'));
    await f.spot({ q: '.sheet .kv', has: 'You pay' });
    await f.at('driver');
    f.note('r', note('The driver gets', '₹136'));
    await f.spot({ q: '.sheet .kv', has: 'Driver gets' });
    await f.at("platform's");
    f.note('r', note('The driver gets', '₹136') + note('The platform keeps', '₹19'));
    f.notes.r.a = 1;
    await f.spot({ q: '.sheet .kv', has: 'Platform fee' });
    await f.at('before', { nth: 2 });
    f.unspot();
    await f.click({ q: '.sheet .act.saffron', has: 'Reserve' }, { on: 'agrees', sec: 0.6 });
    await f.leave();
  },

  '08-radar': async (f) => {
    f.veilTo = 0;
    await f.at('Her', { lead: 0.6 });
    await f.scroll(RAIL, ARRIVING, { gap: 300, sec: 1.0 });
    await f.at('pest');
    await f.spot(ARRIVED, { pad: 6 });
    await f.at('look', { lead: 0.1 });
    await f.scroll(RAIL, 0, { sec: 0.7 });
    await f.click(HER_CELL, { on: 'report', sec: 0.7 });
    await f.spot(HER_CELL, { pad: 5 });
    await f.at('kilometre', { lead: -0.4 });
    await f.spot('.rail .panel', { pad: 3 });
    await f.at('whose');
    await f.spot({ q: '.rail .note', has: 'Which plots these are' }, { pad: 7 });
    await f.at('boundary', { lead: 0.8 });
    f.unspot();
    if (await f.page.$('.ripple')) await f.click('.ripple .x', { sec: 0.55 });
    await f.park();
    await f.wait(0.2);
    await f.spot('.stage', { pad: -10 });
    await f.at('real', { lead: -0.3 });
    f.unspot();
    if (await f.page.$('.rail .x')) { await f.click('.rail .x', { sec: 0.5 }); await f.park(); }
    await f.rest();
  },

  '09-spread': async (f) => {
    f.veilTo = 0;
    f.unspot();
    await f.at('hatching');
    await f.spot({ q: '.legend span', has: 'hatched' }, { pad: 6 });
    await f.at('spores');
    f.unspot();
    const b = await f.box('.timeline input[type=range]');
    const hour = (h) => ({ x: b.l + 8 + ((b.r - b.l - 16) * h) / 71, y: (b.t + b.b) / 2 });
    await f.at('Drag', { lead: 0.75 });
    await f.point(hour(18), 0.7);
    await f.page.mouse.down();
    await f.drag((k) => hour(mix(18, 70, k)), 2.6);
    await f.page.mouse.up();
    await f.at('panel');
    await f.spot([{ q: '.rail .panel .kv', nth: 0 }, { q: '.rail .panel .kv', nth: 5 }], { pad: 8 });
    await f.at('One', { lead: 0.75 });
    f.unspot();
    await f.click('.rail .act.saffron', { on: 'logs', sec: 0.6 });
    await f.at('all', { lead: 0.2 });
    await f.spot(['.rail .act.saffron', { q: '.rail .note', has: 'A warning is logged' }], { pad: 7 });
    await f.leave();
  },

  '10-ask': async (f) => {
    f.veilTo = 0;
    await f.click({ q: '.phone-body .act.sm.ghost', has: 'फसली' }, { on: 'Marathi', sec: 0.7, after: FOUND });
    f.note('l', note('She asks', 'माझी फवारणी का फसली?', '“Why did my spray fail?”', 'mr'));
    await f.at('answer', { lead: 0.9 });
    await f.scroll(BODY, FOUND, { gap: 14, sec: 0.9 });
    await f.at('own');
    await f.spot({ q: `${FOUND} p`, has: 'washed off' }, { pad: 7 });
    await f.at('two');
    f.note('r', note('Rain within 3 hours', '2.9 mm', 'on 11 August, before the spray had dried'));
    await f.at('evidence', { lead: 0.6 });
    await f.scroll(BODY, { q: `${FOUND} h3`, has: 'Built from' }, { gap: 330, sec: 0.6 });
    await f.at('listed');
    await f.spot([{ q: `${FOUND} h3`, has: 'Built from' }, { q: `${FOUND} p`, nth: -1 }], { pad: 8 });
    await f.at('When', { lead: 0.35 });
    await f.cut(() => f.nav('questions'), '.q');
    await f.at('waits');
    await f.spot('.q', { pad: 4 });
    await f.rest();
  },

  '11-tools': async (f) => {
    f.veilTo = 0;
    f.unspot();
    await f.click('[data-nav="weather"]', { on: 'also', sec: 0.6 });
    await f.at('dry');
    await f.spot(box('Spray windows'), { pad: 4 });
    await f.click('[data-nav="lots"]', { on: 'lot', sec: 0.55 });
    f.unspot();
    await f.click({ q: '.page .seg button', has: 'Short' }, { on: 'handover', sec: 0.55 });
    await f.at('any');
    await f.spot('.legs li[data-bad="true"]', { pad: 7 });
    await f.click('[data-nav="library"]', { on: 'searchable', sec: 0.6 });
    f.unspot();
    await f.click('.page .search input', { sec: 0.4 });
    await f.type('downy');
    await f.leave();
  },

  '12-grow': async (f) => {
    f.veilTo = 0;
    await f.at('measures', { lead: 0.5 });
    await f.scroll(BODY, card('What paid off'), { gap: 90, sec: 1.0 });
    await f.at('five');
    f.note('l', note('Kept in the ground', '5.1 kL', 'one watering skipped, because rain was coming'));
    await f.spot([{ q: '.phone-body .card strong', has: 'Skipped a watering' }, { q: '.phone-body .card p', has: '5.1 kilolitres kept' }], { pad: 9 });
    await f.at('no', { lead: 0.6 });
    await f.scroll(BODY, 0, { sec: 0.8 });
    f.note('r', note('On purpose', 'No leaderboard', 'Water is counted for the village, never between neighbours', 'words'));
    await f.at('leaderboard', { lead: 0 });
    await f.spot(card('your village'), { pad: 4 });
    await f.leave();
  },

  '13-close': async (f) => {
    f.veilTo = 0;
    await f.at('two');
    await f.spot('.phone', { pad: 3 });
    await f.at('six');
    await f.spot('.board', { pad: -8 });
    await f.at('one', { nth: 2 });
    f.unspot();
    await f.click('.phone .grid2 .act.ghost', { on: 'photograph', sec: 0.7, after: '.phone .act.leaf' });
    await f.scroll(BODY, line('Dose for your plot'), { gap: 230, sec: 0.6 });
    await f.at('dose');
    await f.spot(line('Dose for your plot'));
    await f.at('picking');
    await f.spot(line('Waiting period'));
    await f.at('and', { nth: 2, lead: 0.5 });
    await f.scroll(RAIL, ARRIVING, { gap: 250, sec: 0.6 });
    await f.spot(ARRIVED, { pad: 6 });
    await f.at("officer's");
    await f.spot(HER_CELL, { pad: 7 });
    await f.at('Dhaga', { lead: 0.5 });
    await f.cut(async () => {
      await f.page.evaluate(() => sessionStorage.clear());
      await f.page.goto('about:blank');
      await f.page.goto(URL, { waitUntil: 'domcontentloaded' });
    }, '.cover-go:not([disabled])');
    await f.rest();
  },
};

/* ------------------------------------------------------------------ go */

async function shoot(take) {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    defaultViewport: null,
    args: [
      `--force-device-scale-factor=${TO_FULL_HD}`, `--window-size=${W},${H + 90}`, '--hide-scrollbars', '--disable-gpu', '--force-color-profile=srgb', '--font-render-hinting=none',
      '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    ],
  });
  const started = Date.now();
  try {
    const page = (await browser.pages())[0];
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 0 });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.evaluateOnNewDocument(overlay);
    const client = await page.createCDPSession();
    await client.send('Animation.enable');
    await client.send('Animation.setPlaybackRate', { playbackRate: 0 });
    const film = new Film(page, client);
    await before[take[0]](film);
    await film.settle(null, 300);
    for (const id of take) {
      film.begin(id);
      await scenes[id](film);
      film.end();
    }
    console.log(`   ${take.join(', ')} filmed in ${Math.round((Date.now() - started) / 1000)} s`);
  } catch (e) {
    console.log(`   STOPPED ${take.join(', ')}: ${e.message.split('\n')[0]}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

const queue = TAKES.map((take) => take.filter((id) => !ONLY || ONLY.includes(id))).filter((take) => take.length)
  .sort((a, b) => b.length - a.length);
await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) await shoot(queue.shift()); }));
