/**
 * Where a reported outbreak can travel in the next 72 hours, cell by cell, hour by hour.
 *
 * The idea is the standard one for splash- and wind-dispersed foliar pathogens: spores leave a wet,
 * infected canopy, the wind carries them downwind while they spread sideways by diffusion, and they
 * can only start a new infection where the leaf is wet long enough at a temperature the pathogen
 * likes (Aylor 2003, Ecology 84(8); Brown & Hovmøller 2002, Science 297). Late blight in particular
 * moves in wind-driven rain.
 *
 * This is a deliberately simple Gaussian plume, run on a 2 km grid against the live hourly wind and
 * rain, and it is not calibrated against field observations — there is no field data to calibrate it
 * against yet. What it is for is ranking: which villages are most exposed, in what order, so the
 * officer warns those first. tools/backtest.mjs scores exactly that ranking over the recorded season
 * against two baselines, and the number it produces is the one the screens quote.
 */

import type { Cell, Point } from './types.ts';
import { distanceKm, windVector } from './geo.ts';
import type { Hourly } from './weather.ts';
import { hourAt } from './weather.ts';

export type Exposure = {
  readonly cellId: string;
  readonly at: Point;
  readonly village: string;
  /** Relative exposure over the window, scaled so the worst cell in this run is 1. */
  readonly score: number;
  /** The hour, as an offset from the start, when this cell is most exposed. */
  readonly peakHour: number;
  /** Which reporting cell contributes most of it. */
  readonly from: string;
};

export type SpreadRun = {
  readonly from: string;
  readonly hours: number;
  readonly sources: readonly string[];
  readonly exposures: readonly Exposure[];
  /** Hour by hour over the window: how much of the taluka is under active spread conditions. */
  readonly timeline: readonly { hour: number; iso: string; windKph: number; dirDeg: number; rain: number; active: number }[];
};

type Options = {
  /** Stand-in for how far spores travel sideways per hour, in kilometres. */
  readonly diffusionKm?: number;
  /** Only cells at this level or worse act as a source. */
  readonly sourceLevels?: readonly Cell['level'][];
};

export function spreadForecast(
  cells: readonly Cell[],
  weather: Hourly,
  fromIso: string,
  hours = 72,
  opts: Options = {},
): SpreadRun {
  const diffusion = opts.diffusionKm ?? 0.9;
  const levels = opts.sourceLevels ?? (['warning', 'outbreak'] as const);
  const sources = cells.filter((c) => levels.includes(c.level));
  const start = Math.round(
    (new Date(`${fromIso.slice(0, 16)}:00`).getTime() - new Date(`${weather.start}:00`).getTime()) / 3_600_000,
  );
  const acc = new Map<string, { total: number; peak: number; peakHour: number; from: string }>();
  const timeline: SpreadRun['timeline'][number][] = [];

  for (let h = 0; h < hours; h++) {
    const i = start + h;
    if (i < 0 || i >= weather.hours) break;
    const hour = hourAt(weather, i);
    const [wx, wy] = windVector(hour.wind, hour.dir);
    // Spores are released from a wet canopy, and most of all while rain is actually splashing.
    const release = (hour.leafWet ? 0.5 : 0.08) + Math.min(1, hour.rain / 3) * 0.5;
    // A new infection needs the receiving leaf wet, at a temperature the pathogen can work at.
    const receptive = hour.leafWet ? Math.max(0, 1 - Math.abs(hour.temp - 22) / 14) : 0;
    const strength = release * receptive;
    let active = 0;

    if (strength > 0.01) {
      // The plume drifts with the wind for this hour and widens as it goes.
      const driftX = (wx / 60) * 1;
      const driftY = (wy / 60) * 1;
      const sigma = Math.max(0.6, diffusion * Math.sqrt(h + 1));
      for (const src of sources) {
        const weight = src.level === 'outbreak' ? 1 : 0.55;
        const centre: Point = [src.at[0] + driftX * (h + 1), src.at[1] + driftY * (h + 1)];
        for (const target of cells) {
          if (target.id === src.id) continue;
          const d = distanceKm(target.at, centre);
          if (d > sigma * 3) continue;
          const dose = (weight * strength * Math.exp(-(d * d) / (2 * sigma * sigma))) / (1 + h / 36);
          if (dose < 1e-4) continue;
          const cur = acc.get(target.id) ?? { total: 0, peak: 0, peakHour: h, from: src.id };
          const total = cur.total + dose;
          acc.set(target.id, dose > cur.peak ? { total, peak: dose, peakHour: h, from: src.id } : { ...cur, total });
          active += 1;
        }
      }
    }
    timeline.push({ hour: h, iso: hour.iso, windKph: +hour.wind.toFixed(1), dirDeg: Math.round(hour.dir), rain: +hour.rain.toFixed(2), active });
  }

  const byId = new Map(cells.map((c) => [c.id, c]));
  const max = Math.max(1e-9, ...[...acc.values()].map((v) => v.total));
  const exposures = [...acc.entries()]
    .map(([cellId, v]) => ({
      cellId,
      at: byId.get(cellId)?.at ?? [0, 0],
      village: byId.get(cellId)?.village ?? '',
      score: +(v.total / max).toFixed(4),
      peakHour: v.peakHour,
      from: v.from,
    }))
    .filter((e) => e.score > 0.02)
    .sort((a, b) => b.score - a.score);

  return { from: fromIso, hours, sources: sources.map((s) => s.id), exposures, timeline };
}

/**
 * The same run over every member of an ensemble forecast, which turns one answer into a chance.
 * "Seven of the 51 members put Chandori above the warning line" is a far more honest thing to tell
 * an officer than a single number that looks certain.
 */
export type EnsembleHourly = { readonly members: readonly Hourly[] };

export function spreadChance(
  cells: readonly Cell[],
  ensemble: EnsembleHourly,
  fromIso: string,
  hours = 72,
  threshold = 0.3,
): Map<string, number> {
  const count = new Map<string, number>();
  for (const member of ensemble.members) {
    const run = spreadForecast(cells, member, fromIso, hours);
    for (const e of run.exposures) if (e.score >= threshold) count.set(e.cellId, (count.get(e.cellId) ?? 0) + 1);
  }
  const n = Math.max(1, ensemble.members.length);
  return new Map([...count.entries()].map(([k, v]) => [k, +(v / n).toFixed(3)]));
}

/** The plots an officer would warn: those inside the exposed cells, above a score. */
export const downwindOf = (run: SpreadRun, above = 0.25): Exposure[] =>
  run.exposures.filter((e) => e.score >= above);
