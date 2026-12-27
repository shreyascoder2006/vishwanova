/**
 * The season that has already happened.
 *
 * A prototype that opens on an empty record proves nothing: every screen says "no data yet" and the
 * judge has to take the rest on trust. So this writes a season's worth of events — for Kavita's plot
 * in detail, and for the rest of the taluka in bulk — and it writes them against the real recorded
 * weather, so the story holds up when you check it. The spray that failed really was followed by
 * rain before it could dry. The irrigation that was skipped really was skipped before rain that
 * really fell.
 *
 * These are events of the same shape a phone produces; nothing downstream knows the difference.
 *
 *   node --experimental-transform-types tools/seed.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { quote } from '../shared/transport.ts';

const W = JSON.parse(readFileSync('data/season-weather.json', 'utf8'));
const GEO = JSON.parse(readFileSync('data/niphad.json', 'utf8'));
const SOWN = '2026-07-20';
const TODAY = '2026-09-18';
const SEASON = 'kharif-2026';

const day = (iso) => new Date(`${iso}T00:00:00Z`);
const addDays = (iso, n) => { const t = day(iso); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const between = (a, b) => Math.round((day(b) - day(a)) / 86_400_000);
const hourIndex = (iso, hour) => between(W.start.slice(0, 10), iso) * 24 + hour - Number(W.start.slice(11, 13));

const rainOn = (iso, fromHour = 0, hours = 24) => {
  let total = 0;
  for (let h = fromHour; h < fromHour + hours; h++) {
    const i = hourIndex(iso, h);
    if (i >= 0 && i < W.hours) total += W.rain[i] ?? 0;
  }
  return total;
};

/** mulberry32: the same seed gives the same taluka every time, which matters for a demo. */
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let clock = Date.parse('2026-07-20T06:00:00Z');
let counter = 0;
const stamp = (iso, hour, device) => {
  const ms = Date.parse(`${iso}T${String(hour).padStart(2, '0')}:00:00Z`);
  if (ms > clock) { clock = ms; counter = 0; } else { counter += 1; }
  return `${clock.toString(36).padStart(9, '0')}-${counter.toString(36).padStart(4, '0')}-${device}`;
};

let n = 0;
const events = [];
const ev = (kind, plotId, on, by, body, hour = 8, device = 'seed01') => {
  const e = { id: `sd-${(++n).toString(36).padStart(5, '0')}`, kind, plotId, seasonId: SEASON, on, hlc: stamp(on, hour, device), by, body };
  events.push(e);
  return e;
};

/* ------------------------------------------------------------- Kavita's plot, in detail */

const HERO = 'plot-001';

// She sprayed at 1 p.m. on the day she scanned it, and the recorded rain arrived before it dried.
const sprayDay = '2026-08-11';
const sprayHour = 13;
const washMm = +rainOn(sprayDay, sprayHour, 4).toFixed(1);
if (washMm <= 2) throw new Error(`the recorded rain does not wash this spray off: ${washMm} mm`);

ev('irrigation', HERO, '2026-07-28', 'farmer', { litres: 4800, minutes: 95, method: 'drip' }, 6);
ev('note', HERO, '2026-08-02', 'farmer', { text: 'Staking done, first flowers on.' }, 17);
ev('scan', HERO, '2026-08-11', 'farmer', { cls: 'tomato_early_blight', confidence: 0.79, answered: true, ms: 182, offline: true, alternatives: [{ cls: 'tomato_septoria', p: 0.11 }], map: [] }, 9);
ev('advisory', HERO, '2026-08-11', 'system', { kind: 'disease', product: 'Mancozeb 75% WP', waitDays: 15 }, 9);
ev('spray', HERO, sprayDay, 'farmer', { product: 'Mancozeb 75% WP', reason: 'tomato_early_blight', atHour: sprayHour, waitDays: 15 }, sprayHour);
ev('advisory', HERO, sprayDay, 'system', { kind: 'washed-off', rainMm: washMm, product: 'Mancozeb 75% WP' }, 19);
ev('irrigation', HERO, '2026-08-21', 'farmer', { litres: 5200, minutes: 100, method: 'drip' }, 6);
ev('question', HERO, '2026-08-22', 'farmer', {
  asked: 'माझी फवारणी का फसली?', understood: { topic: 'spray_failed', confidence: 0.86, lang: 'mr' }, confident: true, escalated: false,
  answer: `You sprayed Mancozeb 75% WP on ${sprayDay} at 1 p.m. and ${washMm} mm of rain fell within the next four hours. It washed off before it could dry on the leaf.`,
  evidence: [`Spray recorded ${sprayDay} 13:00`, `${washMm} mm recorded in the four hours after`],
}, 20);
ev('scan', HERO, '2026-08-26', 'farmer', { cls: 'tomato_late_blight', confidence: 0.91, answered: true, ms: 171, offline: false, alternatives: [{ cls: 'tomato_early_blight', p: 0.05 }], map: [] }, 8);
ev('spray', HERO, '2026-08-27', 'farmer', { product: 'Cymoxanil 8% + Mancozeb 64% WP', reason: 'tomato_late_blight', atHour: 7, waitDays: 10 }, 7);
ev('practice', HERO, '2026-09-01', 'farmer', { practice: 'skip_before_rain', litresSaved: 5100 }, 6);
ev('irrigation', HERO, '2026-09-06', 'farmer', { litres: 5000, minutes: 96, method: 'drip' }, 6);
ev('picking', HERO, '2026-09-08', 'farmer', { crates: 11, kg: 220, grade: 'A', lotId: 'lot-001-20260908' }, 7);
ev('sale', HERO, '2026-09-09', 'farmer', { market: 'Pimpalgaon Baswant APMC', kg: 220, ratePerQuintal: 1320, overchargedBy: 0, findings: 0 }, 12);
ev('scan', HERO, '2026-09-14', 'farmer', { cls: 'tomato_late_blight', confidence: 0.84, answered: true, ms: 168, offline: true, alternatives: [{ cls: 'tomato_leaf_mold', p: 0.07 }], map: [] }, 9);
ev('spray', HERO, '2026-09-15', 'farmer', { product: 'Mandipropamid 23.4% SC', reason: 'tomato_late_blight', atHour: 7, waitDays: 5 }, 7);
ev('picking', HERO, '2026-09-16', 'farmer', { crates: 9, kg: 180, grade: 'A', lotId: 'lot-001-20260916' }, 7);

/* ------------------------------------------------------------- the rest of the taluka, in bulk */

const r = rng(20260918);
const villages = GEO.villages.map((v) => v.name);
const diseases = ['tomato_late_blight', 'tomato_early_blight', 'tomato_septoria', 'tomato_leaf_curl_virus', 'tomato_bacterial_spot', 'grape_black_rot', 'tomato_leaf_mold'];
const weights = [0.34, 0.2, 0.14, 0.11, 0.09, 0.07, 0.05];

const pick = (list, w) => {
  let x = r();
  for (let i = 0; i < list.length; i++) { x -= w[i]; if (x <= 0) return list[i]; }
  return list[list.length - 1];
};

// Reports cluster: disease does not arrive evenly across a taluka, it arrives in pockets.
const hotspots = [3, 7, 11, 16, 21].map((i) => villages[i % villages.length]);

for (let p = 2; p <= 214; p++) {
  const plotId = `plot-${String(p).padStart(3, '0')}`;
  const near = hotspots.includes(villages[p % villages.length]);
  const scans = near ? 1 + Math.floor(r() * 3) : r() < 0.42 ? 1 : 0;
  for (let s = 0; s < scans; s++) {
    const on = addDays(SOWN, 22 + Math.floor(r() * between(SOWN, TODAY) - 20));
    if (on > TODAY) continue;
    const cls = r() < (near ? 0.86 : 0.55) ? pick(diseases, weights) : 'tomato_healthy';
    const conf = 0.55 + r() * 0.42;
    ev('scan', plotId, on, 'farmer', {
      cls, confidence: +conf.toFixed(2), answered: conf >= 0.62, ms: 150 + Math.floor(r() * 90),
      offline: r() < 0.46, alternatives: [], map: [],
    }, 7 + Math.floor(r() * 5));
    if (conf >= 0.62 && cls !== 'tomato_healthy' && r() < 0.72) {
      ev('spray', plotId, addDays(on, 1), 'farmer', { product: 'Mancozeb 75% WP', reason: cls, atHour: 7, waitDays: 15 }, 7);
    }
  }
  if (r() < 0.55) ev('irrigation', plotId, addDays(SOWN, 25 + Math.floor(r() * 35)), 'farmer', { litres: 3800 + Math.floor(r() * 3400), minutes: 80 + Math.floor(r() * 50), method: r() < 0.7 ? 'drip' : 'flood' }, 6);
  if (r() < 0.31) ev('practice', plotId, addDays(SOWN, 30 + Math.floor(r() * 30)), 'farmer', { practice: 'skip_before_rain', litresSaved: 3000 + Math.floor(r() * 3800) }, 6);
  if (r() < 0.24) {
    const on = addDays(SOWN, 40 + Math.floor(r() * 18));
    const crates = 6 + Math.floor(r() * 16);
    ev('picking', plotId, on, 'farmer', { crates, kg: crates * 20, grade: r() < 0.7 ? 'A' : 'B', lotId: `lot-${String(p).padStart(3, '0')}-${on.replace(/-/g, '')}` }, 7);
  }
  if (r() < 0.14) {
    const confident = r() < 0.72;
    ev('question', plotId, addDays(SOWN, 28 + Math.floor(r() * 30)), 'farmer', {
      asked: pick(['पाणी कधी द्यायचे?', 'काय फवारू?', 'आजचा भाव काय?', 'पाने पिवळी का?'], [0.3, 0.3, 0.25, 0.15]),
      understood: { topic: 'what_to_spray', confidence: confident ? 0.8 : 0.4, lang: 'mr' },
      confident, escalated: !confident,
    }, 19);
  }
}

/* ------------------------------------------------------------- pooled transport, already on the road
 * Synthetic like the farmers: bookings against the nine named vehicles, within each one's capacity,
 * at the same prototype fare the app quotes, and a few lots part-way through their handovers. */

const br = rng(77);
const MARKETS = ['Pimpalgaon Baswant APMC', 'Lasalgaon APMC', 'Vashi, Navi Mumbai'];
const CAP = [900, 1200, 1500];
const STATUS = ['confirmed', 'confirmed', 'collected', 'confirmed', 'delivered', 'requested'];
const lots = events.filter((e) => e.kind === 'picking' && e.plotId !== HERO);
const load = new Map();
lots.forEach((e, k) => {
  const i = k % 9;
  const kg = e.body.kg;
  if ((load.get(i) ?? 0) + kg > CAP[i % 3] * 0.92) return;
  load.set(i, (load.get(i) ?? 0) + kg);
  const status = STATUS[Math.floor(br() * STATUS.length)];
  const km = 14 + (i % 3 === 2 ? 160 : 0);
  const id = `bk-s${String(k + 1).padStart(3, '0')}`;
  const p = Number(e.plotId.slice(5)) - 1;
  const vs = GEO.villages.filter((v) => v.name !== 'KANLAD');
  ev('booking', e.plotId, '2026-09-17', 'farmer', {
    id, lotId: e.body.lotId, plotId: e.plotId, farmerId: `p-${e.plotId.slice(5)}`, crop: 'tomato', kg, crates: e.body.crates,
    from: vs[p % vs.length].name, to: MARKETS[i % 3], receiver: MARKETS[i % 3], deadline: '2026-09-19', runId: `run-${i + 1}`, status,
    fare: quote(kg, km, CAP[i % 3]), history: [{ status: 'requested', at: '2026-09-17', by: 'farmer' }],
  }, 18);
  if (status === 'collected' || status === 'delivered') {
    const short = br() < 0.3 ? 4 : 0;
    ev('handover', e.plotId, '2026-09-18', 'driver', { lotId: e.body.lotId, at: '2026-09-18T05:40', from: 'Farm gate', to: 'Vehicle', kg, condition: 'good' }, 5);
    if (status === 'delivered') ev('handover', e.plotId, '2026-09-18', 'driver', { lotId: e.body.lotId, at: '2026-09-18T07:55', from: 'Vehicle', to: 'Market yard', kg: kg - short, condition: short ? 'short' : 'good' }, 8);
  }
});

events.sort((a, b) => (a.hlc < b.hlc ? -1 : 1));
writeFileSync('web/public/data/seed-events.json', JSON.stringify(events));
const byKind = {};
for (const e of events) byKind[e.kind] = (byKind[e.kind] ?? 0) + 1;
console.log(events.length, 'events', byKind);
console.log('washed-off spray', sprayDay, washMm, 'mm');
