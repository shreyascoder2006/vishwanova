/**
 * What the officer's pages show, worked out from the season and the event log each time. Nothing
 * here is stored, and nothing here names a farmer or a plot: everything is reported by village.
 */

import type { FarmEvent, Season } from '../../../shared/types.ts';
import { route, type Topic } from '../../../shared/ask.ts';
import { custody, residueCheck } from '../../../shared/transport.ts';
import { downwindOf, type Exposure, type SpreadRun } from '../../../shared/spread.ts';
import { daysBetween } from '../../../shared/weather.ts';
import type { World } from '../../../shared/season.ts';
import type { Dhaga } from '../lib/store.ts';

/** The store once the map, the weather and the season have loaded. */
export type ReadyDhaga = Dhaga & {
  geo: NonNullable<Dhaga['geo']>;
  weather: NonNullable<Dhaga['weather']>;
  world: World;
  season: Season;
};

const villageByPlot = (world: World) => new Map(world.plots.map((p) => [p.id, p.village]));

/* ---------------------------------------------------------------- questions */

export type Query = {
  id: string; plotId: string; on: string; village: string;
  asked: string; topic: Topic; sure: number; confident: boolean; answer?: string; reviewed: boolean;
};

export const TOPIC_LABELS: Readonly<Record<Topic, string>> = {
  spray_failed: 'Why a spray failed', what_to_spray: 'What to spray', when_to_water: 'When to water',
  when_to_pick: 'When to pick', price_today: "Today's rate", is_it_safe_to_sell: 'Safe to sell?',
  what_is_wrong: 'What is wrong with the crop', transport: 'Transport', scheme: 'Schemes',
  water_saved: 'Water saved', unknown: 'Not recognised',
};

export const questionsOf = (events: readonly FarmEvent[], world: World): Query[] => {
  const at = villageByPlot(world);
  const reviewed = new Set(
    events
      .filter((e) => e.kind === 'note' && (e.body as { kind?: string }).kind === 'reviewed')
      .map((e) => (e.body as { ref: string }).ref),
  );
  return events
    .filter((e) => e.kind === 'question')
    .map((e) => {
      const b = e.body as { asked?: string; confident?: boolean; answer?: string; understood?: { confidence?: number } };
      const asked = String(b.asked ?? '');
      const read = route(asked);
      return {
        id: e.id, plotId: e.plotId, on: e.on, village: at.get(e.plotId) ?? '—',
        asked, topic: read.topic, sure: b.understood?.confidence ?? read.confidence,
        confident: !!b.confident, answer: b.answer, reviewed: reviewed.has(e.id),
      };
    })
    .sort((a, b) => b.on.localeCompare(a.on));
};

export const waitingQuestions = (list: readonly Query[]): Query[] => list.filter((q) => !q.confident && !q.reviewed);

/* ---------------------------------------------------------------- warnings */

/** One row per village, its most exposed cell first. */
export const downwindVillages = (spread: SpreadRun | undefined): Exposure[] => {
  const best = new Map<string, Exposure>();
  for (const e of spread ? downwindOf(spread) : []) if (!best.has(e.village)) best.set(e.village, e);
  return [...best.values()];
};

export const warnedOn = (events: readonly FarmEvent[], day: string): Set<string> =>
  new Set(
    events
      .filter((e) => e.kind === 'advisory' && e.on === day && (e.body as { kind?: string }).kind === 'downwind')
      .map((e) => (e.body as { village: string }).village),
  );

export const logWarnings = async (d: Dhaga, list: readonly Exposure[]): Promise<void> => {
  for (const c of list) {
    // Filed on a plot in the warned village, not on whichever farmer the phone happens to show.
    const plotId = d.world?.plots.find((p) => p.village === c.village)?.id ?? d.plotId;
    await d.record('advisory', { kind: 'downwind', cell: c.cellId, exposure: +c.score.toFixed(2), village: c.village }, 'officer-1', plotId);
  }
};

export type Warning = { id: string; on: string; kind: string; village: string; detail: string };

export const warningsOf = (events: readonly FarmEvent[], world: World): Warning[] => {
  const at = villageByPlot(world);
  return events
    .filter((e) => e.kind === 'advisory')
    .map((e) => {
      const b = e.body as { kind?: string; village?: string; exposure?: number; product?: string; rainMm?: number; waitDays?: number };
      const [kind, detail] =
        b.kind === 'downwind' ? ['Downwind warning', `${Math.round((b.exposure ?? 0) * 100)}% relative exposure`]
        : b.kind === 'washed-off' ? ['Spray washed off', `${b.product} · ${b.rainMm} mm of rain`]
        : ['Disease advisory', b.product ? `${b.product} · wait ${b.waitDays} days` : ''];
      return { id: e.id, on: e.on, kind, village: b.village ?? at.get(e.plotId) ?? '—', detail };
    })
    .sort((a, b) => b.on.localeCompare(a.on));
};

/* ---------------------------------------------------------------- lots */

/** A pack-house code that does not give away which plot a lot came from. */
export const lotCode = (id: string): string => {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `L-${h.toString(36).toUpperCase().padStart(7, '0').slice(-5)}`;
};

export const lotsOf = (d: ReadyDhaga) => {
  const at = villageByPlot(d.world);
  return d.season.lots
    .filter((l) => l.pickedOn <= d.day)
    .map((l) => {
      const c = custody(l);
      const last = l.handovers.at(-1);
      return {
        id: l.id, code: lotCode(l.id), village: at.get(l.plotId) ?? '—', crop: l.crop,
        pickedOn: l.pickedOn, grade: l.grade, kg: l.kg, crates: l.crates,
        residue: residueCheck(l, d.day), legs: c.legs, lostKg: c.lostKg,
        where: !last ? 'No handover recorded' : last.to === 'Vehicle' ? 'On the vehicle' : `At the ${last.to.toLowerCase()}`,
        moving: last?.to === 'Vehicle',
      };
    })
    .sort((a, b) => b.pickedOn.localeCompare(a.pickedOn) || a.village.localeCompare(b.village));
};

export type LotRow = ReturnType<typeof lotsOf>[number];

/* ---------------------------------------------------------------- totals */

export const freeKg = (s: Season): number => s.runs.reduce((a, r) => a + Math.max(0, r.capacityKg - r.bookedKg), 0);

/** Disease reports the model answered in the last fortnight, most common first. */
export const reportsByClass = (events: readonly FarmEvent[], day: string): [string, number][] => {
  const n = new Map<string, number>();
  for (const e of events) {
    if (e.kind !== 'scan' || e.on > day || daysBetween(e.on, day) > 14) continue;
    const b = e.body as { cls: string; answered?: boolean };
    if (!b.answered || b.cls.endsWith('_healthy')) continue;
    n.set(b.cls, (n.get(b.cls) ?? 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1]);
};

export const downloadCsv = (name: string, rows: readonly (readonly (string | number)[])[]): void => {
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
