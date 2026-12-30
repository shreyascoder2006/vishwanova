/**
 * Weather for Niphad taluka, and the two things a farmer actually needs from it: when the leaf is
 * wet, and when it is dry long enough to spray.
 *
 * Recorded hours (1 June to 24 December 2026) come from the Open-Meteo ERA5 archive and ship with the
 * app, so the demo runs with no internet. "The next 72 hours" on the demo day are therefore hours
 * that have since been recorded, not a forecast. A live seven-day forecast can be joined on the end
 * (joinForecast in web/src/lib/store.ts) once a relay server fetches one. CC BY 4.0,
 * https://open-meteo.com.
 */

export type Hourly = {
  readonly note: string;
  readonly lat: number;
  readonly lon: number;
  readonly elevation: number;
  /** ISO local time of the first hour. */
  readonly start: string;
  readonly hours: number;
  readonly temp: readonly number[];
  readonly rh: readonly number[];
  readonly rain: readonly number[];
  readonly wind: readonly number[];
  readonly dir: readonly number[];
  readonly rad: readonly number[];
  readonly et0: readonly number[];
};

export type Hour = {
  readonly iso: string;
  readonly temp: number;
  readonly rh: number;
  readonly rain: number;
  readonly wind: number;
  readonly dir: number;
  readonly et0: number;
  /** Dew, rain or a canopy that has not dried: the hours when a fungus can actually infect. */
  readonly leafWet: boolean;
};

const HOUR_MS = 3_600_000;

/**
 * Every date and hour in the product is Niphad wall-clock time, so all arithmetic is done as if it
 * were UTC. Parsing in the browser's own zone and printing with toISOString() shifts the answer by
 * the local offset: in India that made every waiting period a day short and every hour 5½ hours out.
 */
export const ms = (iso: string): number => Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : `${iso.slice(0, 16)}:00Z`);

export const hourAt = (w: Hourly, i: number): Hour => {
  const iso = isoPlus(w.start, i);
  const rain = w.rain[i] ?? 0;
  const rh = w.rh[i] ?? 0;
  return {
    iso,
    temp: w.temp[i] ?? 0,
    rh,
    rain,
    wind: w.wind[i] ?? 0,
    dir: w.dir[i] ?? 0,
    et0: w.et0[i] ?? 0,
    leafWet: rain > 0.1 || rh >= 90,
  };
};

export const isoPlus = (start: string, hours: number): string => {
  return new Date(ms(start) + hours * HOUR_MS).toISOString().slice(0, 16);
};

export const indexOfDay = (w: Hourly, date: string): number => {
  return Math.round((ms(date) - ms(w.start)) / HOUR_MS);
};

export const dayOf = (iso: string): string => iso.slice(0, 10);

export const addDays = (date: string, n: number): string => {
  return new Date(ms(date) + n * 86_400_000).toISOString().slice(0, 10);
};

export const daysBetween = (a: string, b: string): number =>
  Math.round((ms(b) - ms(a)) / 86_400_000);

export type DaySummary = {
  readonly date: string;
  readonly rain: number;
  readonly tmax: number;
  readonly tmin: number;
  readonly rhMax: number;
  readonly et0: number;
  readonly wetHours: number;
  readonly windMax: number;
};

export const summarise = (w: Hourly, date: string): DaySummary => {
  const at = indexOfDay(w, date);
  const hours: Hour[] = [];
  for (let i = at; i < at + 24 && i < w.hours; i++) if (i >= 0) hours.push(hourAt(w, i));
  const nums = (f: (h: Hour) => number) => hours.map(f);
  return {
    date,
    rain: +sum(nums((h) => h.rain)).toFixed(1),
    tmax: hours.length ? Math.max(...nums((h) => h.temp)) : 0,
    tmin: hours.length ? Math.min(...nums((h) => h.temp)) : 0,
    rhMax: hours.length ? Math.max(...nums((h) => h.rh)) : 0,
    et0: +sum(nums((h) => h.et0)).toFixed(2),
    wetHours: hours.filter((h) => h.leafWet).length,
    windMax: hours.length ? Math.max(...nums((h) => h.wind)) : 0,
  };
};

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/**
 * A spray window: enough dry hours in daylight for the spray to set on the leaf before rain.
 *
 * A contact fungicide that is rained on within a few hours is money washed into the soil, and the
 * farmer usually never finds out why the spray failed. `dryHoursNeeded` is 4 for a protectant and 2
 * for a systemic that moves into the leaf quickly.
 */
export type SprayWindow = {
  readonly from: string;
  readonly to: string;
  readonly dryHours: number;
  /** The strongest wind anywhere in the window. */
  readonly windKph: number;
  /** The wind in its first hour, for a sentence that names that hour. */
  readonly windAtStart: number;
  readonly quality: 'good' | 'fair';
};

export const sprayWindows = (
  w: Hourly,
  fromIso: string,
  withinHours = 72,
  dryHoursNeeded = 4,
): SprayWindow[] => {
  const start = Math.max(0, Math.round((ms(fromIso) - ms(w.start)) / HOUR_MS));
  const out: SprayWindow[] = [];
  for (let i = start; i < Math.min(start + withinHours, w.hours); i++) {
    const h = hourAt(w, i);
    const hour = Number(h.iso.slice(11, 13));
    // Spraying in the midday heat evaporates the drops before they spread; wind above 15 kph drifts.
    const usable = (hour >= 6 && hour <= 10) || (hour >= 15 && hour <= 18);
    if (!usable || h.rain > 0.1 || h.wind > 15) continue;
    let dry = 0;
    for (let j = i; j < Math.min(i + dryHoursNeeded + 2, w.hours); j++) {
      if ((w.rain[j] ?? 0) > 0.2) break;
      dry += 1;
    }
    if (dry < dryHoursNeeded) continue;
    const last = out.at(-1);
    if (last && ms(h.iso) - ms(last.to) <= HOUR_MS) {
      out[out.length - 1] = { ...last, to: h.iso, dryHours: Math.max(last.dryHours, dry), windKph: Math.max(last.windKph, h.wind) };
    } else {
      out.push({ from: h.iso, to: h.iso, dryHours: dry, windKph: h.wind, windAtStart: h.wind, quality: dry >= dryHoursNeeded + 2 ? 'good' : 'fair' });
    }
  }
  return out.map((s) => ({ ...s, quality: s.dryHours >= dryHoursNeeded + 2 && s.windKph < 12 ? 'good' : 'fair' }));
};

/**
 * Did a spray get washed off? Rain of more than 2 mm within the hours it needed to dry.
 * This is how the system can answer "why did my spray fail" from the record instead of guessing.
 */
export const washedOff = (
  w: Hourly,
  sprayIso: string,
  needHours = 4,
): { washed: boolean; mm: number; afterHours: number } => {
  const at = Math.round((ms(sprayIso) - ms(w.start)) / HOUR_MS);
  let mm = 0;
  for (let i = at; i < Math.min(at + needHours, w.hours); i++) {
    mm += w.rain[i] ?? 0;
    if (mm > 2) return { washed: true, mm: +mm.toFixed(1), afterHours: i - at + 1 };
  }
  return { washed: false, mm: +mm.toFixed(1), afterHours: needHours };
};

/**
 * Infection pressure for the day, 0 to 1.
 *
 * Wet hours and temperature are what the classic warning systems use: an Alternaria or Phytophthora
 * infection needs the leaf to stay wet for a stretch of hours at a temperature the fungus likes.
 * This is a simplified, rules-based reading of that idea, not a validated forecasting model; it is
 * calibrated to no field data and says so wherever it is shown.
 */
export const infectionPressure = (d: DaySummary, crop: 'tomato' | 'grape'): number => {
  const wet = Math.min(1, d.wetHours / 10);
  const ideal = crop === 'tomato' ? 22 : 24;
  const warmth = Math.max(0, 1 - Math.abs((d.tmax + d.tmin) / 2 - ideal) / 12);
  const rain = Math.min(1, d.rain / 12);
  return +Math.min(1, 0.6 * wet * warmth + 0.4 * rain * warmth).toFixed(3);
};
