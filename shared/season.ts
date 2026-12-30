/**
 * The season engine.
 *
 * Every screen, on every device, rebuilds the whole taluka's season from the same three things: a
 * seed, Niphad's recorded hourly weather, and the events in the record. Nothing is stored half-way
 * through. That is what lets a scan on the phone change the taluka board beside it, and what makes
 * the season replayable to any day.
 *
 * What is real here: the taluka boundary, the villages, the roads and canals (OpenStreetMap), and
 * every hour of weather (Open-Meteo). What is invented: the 214 farmers, their plots and everything
 * that happened on them. Every screen that shows invented data says so.
 */

import type {
  Advisory, Booking, Cell, Crop, FarmEvent, Lot, MarketDay, Person, Plot, PlotState, Run, Season,
  WaterCommons, WaveWeek,
} from './types.ts';
import { stageAt } from './types.ts';
import type { Hourly } from './weather.ts';
import { addDays, dayOf, daysBetween, infectionPressure, summarise, washedOff } from './weather.ts';
import { live } from './events.ts';
import type { FarmEvent as Ev } from './types.ts';
import { treatmentFor } from './rules.ts';
import type { Geo } from './geo.ts';
import { cellId, cellCentre, distanceKm } from './geo.ts';

/** A small, fast, repeatable generator, so every device builds the same taluka from the same seed. */
export class Rng {
  #s: number;
  constructor(seed: number | string) {
    this.#s = typeof seed === 'number' ? seed >>> 0 : [...seed].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
  }
  next(): number {
    this.#s = (this.#s + 0x6d2b79f5) >>> 0;
    let t = this.#s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  between(a: number, b: number): number { return a + this.next() * (b - a); }
  int(a: number, b: number): number { return Math.floor(this.between(a, b + 1)); }
  pick<T>(xs: readonly T[]): T { return xs[this.int(0, xs.length - 1)]; }
  chance(p: number): boolean { return this.next() < p; }
}

const FIRST = ['Kavita', 'Sunita', 'Shobha', 'Mangal', 'Rekha', 'Vandana', 'Ashok', 'Balasaheb', 'Dattatray', 'Eknath', 'Ganesh', 'Haribhau', 'Jagannath', 'Kailas', 'Madhukar', 'Namdev', 'Popat', 'Ramesh', 'Sanjay', 'Tukaram', 'Vilas', 'Yashwant', 'Nanda', 'Suman'];
const FIRST_MR = ['कविता', 'सुनीता', 'शोभा', 'मंगल', 'रेखा', 'वंदना', 'अशोक', 'बाळासाहेब', 'दत्तात्रय', 'एकनाथ', 'गणेश', 'हरिभाऊ', 'जगन्नाथ', 'कैलास', 'मधुकर', 'नामदेव', 'पोपट', 'रमेश', 'संजय', 'तुकाराम', 'विलास', 'यशवंत', 'नंदा', 'सुमन'];
const LAST = ['Shelke', 'Jadhav', 'Pawar', 'Gaikwad', 'More', 'Shinde', 'Kale', 'Bhosale', 'Wagh', 'Sonawane', 'Borse', 'Ahire', 'Nikam', 'Darade', 'Holkar'];
const LAST_MR = ['शेळके', 'जाधव', 'पवार', 'गायकवाड', 'मोरे', 'शिंदे', 'काळे', 'भोसले', 'वाघ', 'सोनवणे', 'बोरसे', 'अहिरे', 'निकम', 'दराडे', 'होळकर'];

export type World = {
  readonly people: readonly Person[];
  readonly plots: readonly Plot[];
  readonly runsSeed: readonly Run[];
  readonly geo: Geo;
};

export const SEASON_ID = 'kharif-2026';
/** Transplanting for the kharif tomato crop in this taluka; the grape block was pruned in June. */
export const SEASON_START = '2026-07-20';

/** The one farmer the demo follows. Her plot is the first one built, so it is stable across runs. */
export const HERO_PLOT = 'plot-001';

/** What an acre of each crop gives, in quintals, so an invented history is at least a plausible one. */
const YIELD: Record<string, readonly [number, number]> = {
  onion: [90, 130], wheat: [12, 19], gram: [5, 9], tomato: [160, 260], soybean: [6, 11], maize: [18, 30], grape: [80, 120],
};
const past = (season: string, crop: string, t: number) => {
  const [lo, hi] = YIELD[crop];
  return { season, crop, quintalsPerAcre: Math.round(lo + (hi - lo) * t) };
};

export function buildWorld(geo: Geo, seed = 'niphad-2026'): World {
  const rng = new Rng(seed);
  const people: Person[] = [];
  const plots: Plot[] = [];
  const villages = geo.villages.filter((v) => v.name !== 'KANLAD');
  // Kavita Shelke, Nandur Madmeshwar: the plot every screen in the demo opens on.
  const hero = villages.find((v) => v.name === 'Nandur Madmeshwar') ?? villages[0];

  const make = (i: number, village: { name: string; mr: string; at: readonly [number, number] }, isHero: boolean) => {
    const fi = isHero ? 0 : rng.int(0, FIRST.length - 1);
    const li = isHero ? 0 : rng.int(0, LAST.length - 1);
    const id = `p-${String(i + 1).padStart(3, '0')}`;
    const crop: Crop = isHero ? 'tomato' : rng.chance(0.68) ? 'tomato' : 'grape';
    people.push({
      id, name: `${FIRST[fi]} ${LAST[li]}`, nameMr: `${FIRST_MR[fi]} ${LAST_MR[li]}`,
      phone: `9${String(700000000 + i * 1237 + 11).slice(0, 9)}`, role: 'farmer', village: village.name, synthetic: true,
    });
    const spread = isHero ? 0.6 : 2.4;
    plots.push({
      id: `plot-${String(i + 1).padStart(3, '0')}`,
      gat: `${rng.int(11, 480)}/${rng.int(1, 4)}`,
      farmerId: id,
      village: village.name,
      at: [+(village.at[0] + rng.between(-spread, spread)).toFixed(3), +(village.at[1] + rng.between(-spread, spread)).toFixed(3)],
      acres: isHero ? 1.2 : +rng.between(0.4, 3.5).toFixed(1),
      crop,
      variety: crop === 'tomato' ? rng.pick(['Abhinav', 'Saaho', 'Ansal', 'Sitara']) : rng.pick(['Thompson Seedless', 'Sonaka', 'Sharad Seedless']),
      soil: rng.pick(['medium black', 'medium black', 'deep black', 'shallow'] as const),
      irrigation: rng.chance(0.78) ? 'drip' : 'flood',
      sownOn: addDays(SEASON_START, isHero ? 0 : rng.int(-12, 16)),
      history: [
        past('Rabi 2025-26', rng.pick(['onion', 'wheat', 'gram']), rng.between(0, 1)),
        isHero
          ? { ...past('Kharif 2025', rng.pick(['tomato', 'tomato', 'tomato']), rng.between(0, 1)), note: 'Late blight took the last two pickings' }
          : past('Kharif 2025', crop === 'grape' ? 'grape' : rng.pick(['tomato', 'soybean', 'maize']), rng.between(0, 1)),
      ],
    });
  };

  make(0, hero, true);
  for (let i = 1; i < 214; i++) make(i, villages[i % villages.length], false);

  const drivers: Person[] = Array.from({ length: 9 }, (_, i) => ({
    id: `drv-${i + 1}`, name: `${FIRST[6 + (i % 8)]} ${LAST[(i * 3) % LAST.length]}`, nameMr: `${FIRST_MR[6 + (i % 8)]} ${LAST_MR[(i * 3) % LAST.length]}`,
    phone: `98${String(80000000 + i * 4211).slice(0, 8)}`, role: 'driver', synthetic: true,
  }));
  people.push(...drivers, {
    id: 'officer-1', name: 'S. R. Deshmukh', nameMr: 'स. र. देशमुख', phone: '9822000111', role: 'officer', synthetic: true,
  });

  const vehicles = ['MH15 GQ 4412', 'MH15 DF 2290', 'MH41 AB 7761', 'MH15 CZ 1180', 'MH41 K 5523', 'MH15 EN 3094', 'MH15 BH 8821', 'MH41 M 2017', 'MH15 FJ 6650'];
  const runsSeed: Run[] = drivers.map((d, i) => ({
    id: `run-${i + 1}`, vehicle: vehicles[i], driverId: d.id,
    route: [villages[(i * 3) % villages.length].name, villages[(i * 3 + 1) % villages.length].name],
    to: i % 3 === 0 ? 'Pimpalgaon Baswant APMC' : i % 3 === 1 ? 'Lasalgaon APMC' : 'Vashi, Navi Mumbai',
    departs: '05:30', capacityKg: [900, 1200, 1500][i % 3], bookedKg: 0, direction: i % 4 === 3 ? 'return' : 'outward',
  }));

  return { people, plots, runsSeed, geo };
}

type Override = {
  scans: Map<string, { on: string; cls: string; confidence: number }[]>;
  sprays: Map<string, { on: string; product: string; waitDays: number; atHour: number }[]>;
  irrigation: Map<string, { on: string; mm: number; skipped: boolean }[]>;
  pickings: Map<string, { on: string; crates: number; kg: number; grade: 'A' | 'B' | 'C'; lotId: string }[]>;
  advisories: Advisory[];
  bookings: Booking[];
  handovers: Map<string, Lot['handovers'][number][]>;
  practices: Map<string, number>;
  practiceLitres: Map<string, number>;
  skips: Map<string, number>;
  reported: Map<string, { cls: string; on: string }[]>;
};

const emptyOverrides = (): Override => ({
  scans: new Map(), sprays: new Map(), irrigation: new Map(), pickings: new Map(),
  advisories: [], bookings: [], handovers: new Map(), practices: new Map(), practiceLitres: new Map(), skips: new Map(), reported: new Map(),
});

const push = <T>(m: Map<string, T[]>, k: string, v: T) => m.set(k, [...(m.get(k) ?? []), v]);

const readEvents = (events: readonly FarmEvent[]): Override => {
  const o = emptyOverrides();
  for (const e of live(events as Ev[])) {
    const b = e.body as Record<string, never>;
    if (e.kind === 'scan') {
      push(o.scans, e.plotId, { on: e.on, cls: b.cls, confidence: b.confidence });
      // Only a scan the model actually answered becomes a report on the shared radar. A photograph
      // it declined to name is sent to the officer, not drawn as an outbreak.
      if (b.answered as unknown as boolean) push(o.reported, e.plotId, { on: e.on, cls: b.cls });
    }
    else if (e.kind === 'spray') push(o.sprays, e.plotId, { on: e.on, product: b.product, waitDays: b.waitDays, atHour: b.atHour ?? 7 });
    else if (e.kind === 'irrigation') push(o.irrigation, e.plotId, { on: e.on, mm: b.mm ?? 0, skipped: !!b.skipped });
    else if (e.kind === 'picking') push(o.pickings, e.plotId, { on: e.on, crates: b.crates, kg: b.kg, grade: b.grade, lotId: b.lotId });
    else if (e.kind === 'advisory') o.advisories.push(b as unknown as Advisory);
    else if (e.kind === 'booking') {
      const inc = b as unknown as Booking;
      const at = o.bookings.findIndex((x) => x.id === inc.id);
      if (at >= 0) o.bookings[at] = inc; else o.bookings.push(inc);
    } else if (e.kind === 'handover') push(o.handovers, b.lotId as unknown as string, b as unknown as Lot['handovers'][number]);
    else if (e.kind === 'practice') {
      o.practices.set(e.plotId, (o.practices.get(e.plotId) ?? 0) + 1);
      const litres = Number((e.body as { litresSaved?: number }).litresSaved ?? 0);
      if ((e.body as { practice?: string }).practice === 'skip_before_rain') o.skips.set(e.plotId, (o.skips.get(e.plotId) ?? 0) + 1);
      if (litres > 0) o.practiceLitres.set(e.plotId, (o.practiceLitres.get(e.plotId) ?? 0) + litres);
    }
  }
  return o;
};

/**
 * Build the whole taluka as it stands on `today`.
 *
 * The simulation is the baseline: what would have happened to each plot given the weather. Every
 * event in the record replaces part of that baseline, which is why a farmer logging a spray or a
 * skipped irrigation immediately changes the board, the radar and the water figure.
 */
export function generateSeason(
  world: World,
  weather: Hourly,
  today: string,
  events: readonly FarmEvent[] = [],
  seed = 'niphad-2026',
): Season {
  // Looking back at an earlier day shows what was known then, so later events are left out.
  const o = readEvents(events.filter((e) => e.on <= today));
  const plots: PlotState[] = [];
  const lots: Lot[] = [];
  const days: string[] = [];
  for (let d = daysBetween(SEASON_START, today), i = -14; i <= d; i++) days.push(addDays(SEASON_START, i));
  const summaries = new Map(days.map((d) => [d, summarise(weather, d)]));

  for (const [n, plot] of world.plots.entries()) {
    const rng = new Rng(`${seed}:${plot.id}`);
    const das = daysBetween(plot.sownOn, today);
    const stage = stageAt(plot.crop, das);
    const scans = o.scans.get(plot.id) ?? [];
    const sprays = [...(o.sprays.get(plot.id) ?? [])].sort((a, b) => (a.on < b.on ? -1 : 1));
    const logged = o.irrigation.get(plot.id) ?? [];

    // Disease. A reported scan starts it; the weather since then decides how far it has gone, and a
    // spray that actually dried on the leaf knocks it back.
    let disease = 0;
    let diseaseClass: string | undefined;
    // Background pressure: a few plots carry it from the nursery, the rest start clean.
    const seeded = rng.chance(0.14) ? addDays(plot.sownOn, rng.int(25, 70)) : undefined;
    const starts = [
      ...(seeded ? [{ on: seeded, cls: plot.crop === 'tomato' ? (rng.chance(0.55) ? 'tomato_late_blight' : 'tomato_early_blight') : 'grape_leaf_blight' }] : []),
      ...scans.filter((s) => !s.cls.endsWith('_healthy')).map((s) => ({ on: s.on, cls: s.cls })),
    ].sort((a, b) => (a.on < b.on ? -1 : 1));

    if (starts.length && starts[0].on <= today) {
      diseaseClass = starts.at(-1)!.cls;
      disease = 0.06;
      for (const day of days) {
        if (day < starts[0].on || day > today) continue;
        const s = summaries.get(day);
        if (!s) continue;
        const pressure = infectionPressure(s, plot.crop);
        const protectedToday = sprays.some((sp) => {
          const age = daysBetween(sp.on, day);
          if (age < 0 || age > 7) return false;
          return !washedOff(weather, `${sp.on}T${String(sp.atHour).padStart(2, '0')}:00`).washed;
        });
        disease = protectedToday
          ? Math.max(0.02, disease * 0.82)
          : Math.min(1, disease * (1 + 0.42 * pressure) + 0.02 * pressure);
      }
    }

    // Soil water, in millimetres available to the crop. Rain and irrigation in, crop use out.
    const capacity = plot.soil === 'deep black' ? 140 : plot.soil === 'medium black' ? 95 : 60;
    let soilWater = capacity * 0.6;
    let litresSaved = 0;
    const perAcreLitres = 4046.86; // one millimetre over an acre
    for (const day of days) {
      if (day > today || day < plot.sownOn) continue;
      const s = summaries.get(day);
      if (!s) continue;
      const kc = stageAt(plot.crop, daysBetween(plot.sownOn, day)).key;
      const crop = kc === 'vegetative' ? 0.75 : kc === 'flowering' || kc === 'fruiting' ? 1.1 : kc === 'picking' ? 0.85 : 0.45;
      soilWater += s.rain;
      const log = logged.find((l) => l.on === day);
      if (log) {
        if (log.skipped) litresSaved += (s.et0 * crop) * perAcreLitres * plot.acres;
        else soilWater += log.mm;
      } else if (soilWater < capacity * 0.45 && plot.irrigation === 'drip') {
        // The simulation irrigates when the plot runs dry, unless rain is already falling that day.
        if (s.rain < 4) soilWater += 18;
        else litresSaved += (s.et0 * crop) * perAcreLitres * plot.acres * 0.5;
      }
      soilWater = Math.max(0, Math.min(capacity, soilWater - s.et0 * crop));
    }

    const lastSpray = sprays.at(-1);
    const safeToPickFrom = lastSpray ? addDays(lastSpray.on, lastSpray.waitDays) : undefined;
    const pickStart = stageAt(plot.crop, 0) && plot.crop === 'tomato' ? addDays(plot.sownOn, 75) : addDays(plot.sownOn, 120);
    const pickings = o.pickings.get(plot.id) ?? [];
    const yieldFactor = Math.max(0.35, 1 - disease * 0.8) * (plot.irrigation === 'drip' ? 1 : 0.86);
    const expectedCrates = Math.round(plot.acres * (plot.crop === 'tomato' ? 420 : 300) * yieldFactor / 20);

    for (const p of pickings) {
      lots.push({
        id: p.lotId, plotId: plot.id, crop: plot.crop, kg: p.kg, crates: p.crates, pickedOn: p.on, grade: p.grade,
        sprays: sprays.filter((s) => s.on <= p.on && daysBetween(s.on, p.on) < s.waitDays).map((s) => ({ product: s.product, on: s.on, waitDays: s.waitDays })),
        handovers: o.handovers.get(p.lotId) ?? [],
      });
    }

    plots.push({
      plot,
      dayAfterSowing: das,
      stage,
      disease: +disease.toFixed(3),
      diseaseClass: disease > 0.04 ? diseaseClass : undefined,
      soilWater: +soilWater.toFixed(1),
      nextIrrigation: soilWater < capacity * 0.5 ? today : addDays(today, Math.max(1, Math.round((soilWater - capacity * 0.45) / 4))),
      sprays: sprays.map((s) => ({
        product: s.product, on: s.on, atHour: s.atHour, waitDays: s.waitDays,
        washed: washedOff(weather, `${s.on}T${String(s.atHour).padStart(2, '0')}:00`),
      })),
      lastSpray: lastSpray ? { product: lastSpray.product, on: lastSpray.on, waitDays: lastSpray.waitDays } : undefined,
      safeToPickFrom,
      expectedPicking: pickStart,
      expectedCrates,
      litresSaved: Math.round(litresSaved + (o.practiceLitres.get(plot.id) ?? 0)),
      skipped: {
        done: (o.skips.get(plot.id) ?? 0) + logged.filter((l) => l.skipped).length,
        of: (o.skips.get(plot.id) ?? 0) + logged.length,
      },
      streak: o.practices.get(plot.id) ?? (n % 7 === 0 ? 3 : 0),
    });
  }

  // Cells. Reports are aggregated to roughly 2 km squares; a single plot is never shown on a shared map.
  const byCell = new Map<string, PlotState[]>();
  for (const p of plots) push(byCell as never, cellId(p.plot.at), p as never);
  const RECENT = 14; // a report older than a fortnight is history, not a live warning
  const cells: Cell[] = [...byCell.entries()].map(([id, ps]) => {
    const counts = new Map<string, number>();
    let reports = 0;
    for (const p of ps) {
      const recent = (o.reported.get(p.plot.id) ?? []).filter(
        (s) => s.cls !== 'tomato_healthy' && !s.cls.endsWith('_healthy') && daysBetween(s.on, today) <= RECENT && s.on <= today,
      );
      if (!recent.length) continue;
      reports += 1;
      for (const s of recent) counts.set(s.cls, (counts.get(s.cls) ?? 0) + 1);
    }
    const share = reports / ps.length;
    return {
      id, at: cellCentre(id), village: ps[0].plot.village, plots: ps.length, reports,
      classes: [...counts.entries()].map(([cls, n]) => ({ cls, n })).sort((a, b) => b.n - a.n).slice(0, 3),
      level: reports >= 3 && share >= 0.4 ? 'outbreak' : reports >= 2 || share >= 0.25 ? 'warning' : reports > 0 ? 'watch' : 'clear',
    };
  });

  // Water Commons: one village target, and what the village together kept in the ground.
  const byVillage = new Map<string, { savedMl: number; plots: number }>();
  for (const p of plots) {
    const v = byVillage.get(p.plot.village) ?? { savedMl: 0, plots: 0 };
    byVillage.set(p.plot.village, { savedMl: v.savedMl + p.litresSaved / 1e6, plots: v.plots + 1 });
  }
  const savedMl = [...byVillage.values()].reduce((a, b) => a + b.savedMl, 0);
  const water: WaterCommons = {
    // One skipped watering on every plot, at the 5.1 kilolitres a drip plot here saves by it.
    villageTargetMl: +((plots.length / Math.max(1, byVillage.size)) * 0.0051).toFixed(3),
    usedMl: +(plots.reduce((a, p) => a + p.plot.acres * 2.1, 0)).toFixed(1),
    savedMl: +savedMl.toFixed(2),
    households: plots.length,
    byVillage: [...byVillage.entries()].map(([village, v]) => ({ village, savedMl: +v.savedMl.toFixed(2), plots: v.plots }))
      .sort((a, b) => b.savedMl - a.savedMl),
  };

  // Harvest Wave: which week each village's crop comes due, which is the demand forecast for transport.
  const weeks = new Map<string, Map<string, number>>();
  for (const p of plots) {
    if (p.stage.key === 'done') continue;
    const start = p.expectedPicking ?? today;
    for (let k = 0; k < 4; k++) {
      const wk = weekOf(addDays(start, k * 7));
      const m = weeks.get(wk) ?? new Map<string, number>();
      m.set(p.plot.village, (m.get(p.plot.village) ?? 0) + Math.round(p.expectedCrates / 4));
      weeks.set(wk, m);
    }
  }
  const wave: WaveWeek[] = [...weeks.entries()].sort().slice(0, 8).map(([week, m]) => {
    const crates = [...m.values()].reduce((a, b) => a + b, 0);
    return { week, crates, byVillage: [...m.entries()].map(([village, c]) => ({ village, crates: c })).sort((a, b) => b.crates - a.crates), glut: false };
  });
  // A glut is a week well above the others, whatever the size of the taluka's crop.
  const mean = wave.reduce((a, w) => a + w.crates, 0) / Math.max(1, wave.length);
  for (const [i, w] of wave.entries()) wave[i] = { ...w, glut: w.crates > mean * 1.7 };

  // Market. Prices move with what the Wave says is coming: a glut week prices lower.
  const market: MarketDay[] = [];
  const mrng = new Rng(`${seed}:market`);
  for (let i = -20; i <= 6; i++) {
    const date = addDays(today, i);
    const wk = wave.find((w) => w.week === weekOf(date));
    const glutPush = wk?.glut ? -0.22 : 0;
    for (const [market_, crop] of [['Pimpalgaon Baswant APMC', 'tomato'], ['Lasalgaon APMC', 'tomato'], ['Pimpalgaon Baswant APMC', 'grape']] as const) {
      const base = crop === 'tomato' ? 1150 : 5400;
      const modal = Math.round(base * (1 + glutPush + mrng.between(-0.18, 0.2) + Math.sin(i / 4) * 0.08));
      market.push({
        date, market: market_, crop, modal, min: Math.round(modal * 0.72), max: Math.round(modal * 1.28),
        arrivalsQuintal: Math.round(mrng.between(900, 5200) * (wk?.glut ? 1.5 : 1)), source: 'simulated',
      });
    }
  }

  // Runs: a pooled vehicle for each village cluster that has crates coming this week.
  const runs: Run[] = world.runsSeed.map((r) => ({
    ...r,
    bookedKg: o.bookings.filter((b) => b.runId === r.id && b.status !== 'cancelled').reduce((a, b) => a + b.kg, 0),
  }));

  return {
    id: SEASON_ID, day: today, plots, cells, advisories: o.advisories, runs, bookings: o.bookings, lots,
    water, wave, market,
  };
}

export const weekOf = (date: string): string => {
  return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
};

/**
 * What changed between two versions of the season: the ripple a judge sees when one event lands.
 * Each line is phrased as the consequence for a person, not as a field that changed.
 */
export const diffSeasons = (before: Season, after: Season): string[] => {
  const out: string[] = [];
  const byId = new Map(before.plots.map((p) => [p.plot.id, p]));
  let worse = 0;
  let yieldDelta = 0;
  for (const a of after.plots) {
    const b = byId.get(a.plot.id);
    if (!b) continue;
    if (a.disease - b.disease > 0.03) worse += 1;
    yieldDelta += a.expectedCrates - b.expectedCrates;
    if (b.safeToPickFrom !== a.safeToPickFrom && a.safeToPickFrom) {
      // These lines are shown to the officer, so they name the village and never the plot.
      out.push(`A plot in ${a.plot.village} cannot be picked before ${a.safeToPickFrom}: the waiting period on its spray`);
    }
    if (a.litresSaved - b.litresSaved > 1000) {
      out.push(`${Math.round((a.litresSaved - b.litresSaved) / 1000)} kilolitres stayed in the ground in ${a.plot.village}`);
    }
  }
  const cellsBefore = new Map(before.cells.map((c) => [c.id, c.level]));
  for (const c of after.cells) {
    const was = cellsBefore.get(c.id);
    if (was && was !== c.level && c.level !== 'clear') out.push(`Pest radar: ${c.village} moved from ${was} to ${c.level}`);
  }
  if (worse) out.push(`${worse} plots now carry more disease than before`);
  if (Math.abs(yieldDelta) > 4) out.push(`${yieldDelta > 0 ? '+' : ''}${yieldDelta} crates expected across the taluka`);
  const b2 = new Map(before.bookings.map((b) => [b.id, b.status]));
  for (const b of after.bookings) {
    const was = b2.get(b.id);
    if (was !== b.status) out.push(was ? `A place on a vehicle went from ${was} to ${b.status}` : `A place on a vehicle was ${b.status}`);
  }
  return out;
};

export const plotOf = (season: Season, plotId: string): PlotState | undefined =>
  season.plots.find((p) => p.plot.id === plotId);

export const nearbyCells = (season: Season, at: readonly [number, number], km = 5): Cell[] =>
  season.cells.filter((c) => distanceKm(c.at, at) <= km).sort((a, b) => distanceKm(a.at, at) - distanceKm(b.at, at));

export { treatmentFor, dayOf };
