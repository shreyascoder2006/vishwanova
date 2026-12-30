/**
 * One store for both surfaces.
 *
 * Nothing derived is ever stored. The phone and the board each hold the same three inputs — the map,
 * the weather and the events — and rebuild the whole season from them on every change. That is what
 * makes a scan on the phone show up as a changed cell on the taluka board beside it, with no code
 * anywhere that updates a cell. In the prototype both sides run in one browser; two devices will
 * share a record once there is a relay server (see api.ts).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FarmEvent, Season } from '../../../shared/types.ts';
import type { Geo } from '../../../shared/geo.ts';
import type { Hourly } from '../../../shared/weather.ts';
import { Clock, makeEvent, merge } from '../../../shared/events.ts';
import { buildWorld, diffSeasons, generateSeason, HERO_PLOT, type World } from '../../../shared/season.ts';
import { spreadForecast, type SpreadRun } from '../../../shared/spread.ts';
import * as api from './api.ts';
import { flush, pending, queue, recall, remember } from './outbox.ts';

/** The day the demo opens on: fruit set in a wet week, when the most has to be decided. */
export const TODAY = '2026-09-18';

export type Store = {
  ready: boolean;
  geo?: Geo;
  weather?: Hourly;
  forecastLive: boolean;
  world?: World;
  events: FarmEvent[];
  day: string;
  net: api.Net;
  waiting: number;
  ripple: string[];
  plotId: string;
};

const deviceId = (): string => {
  let d = localStorage.getItem('dhaga:device');
  if (!d) {
    d = Math.random().toString(36).slice(2, 8);
    localStorage.setItem('dhaga:device', d);
  }
  return d;
};

export function useDhaga() {
  const [s, set] = useState<Store>({
    ready: false, forecastLive: false, events: [], day: TODAY, net: 'offline', waiting: 0, ripple: [], plotId: HERO_PLOT,
  });
  const clock = useRef(new Clock(deviceId()));
  const prevSeason = useRef<Season | undefined>(undefined);

  const sync = useCallback(async () => {
    set((p) => (p.waiting ? { ...p, net: 'sending' } : p));
    await flush();
    const left = (await pending()).length;
    try {
      const fresh = await api.getEvents();
      set((p) => ({ ...p, events: merge(p.events, fresh.events), waiting: left, net: 'live' }));
      void remember('events', fresh.events);
    } catch {
      set((p) => ({ ...p, waiting: left, net: 'offline' }));
    }
  }, []);

  // 1. Load the map and the weather, then join the relay.
  useEffect(() => {
    let stop = () => {};
    (async () => {
      const [geo, recorded] = await Promise.all([api.getGeo(), api.getRecorded()]);
      const world = buildWorld(geo);
      let weather = recorded;
      let forecastLive = false;
      try {
        const f = await api.getForecast();
        weather = joinForecast(recorded, f.hourly);
        forecastLive = f.live;
        void remember('forecast', f.hourly);
      } catch {
        const saved = await recall<Hourly>('forecast');
        if (saved) weather = joinForecast(recorded, saved);
      }
      // The season that has already happened, so no screen opens empty (tools/seed.mjs).
      let events: FarmEvent[] = await api.getSeed().catch(() => []);
      try {
        events = merge(events, (await api.getEvents()).events);
      } catch {
        events = merge(events, (await recall<FarmEvent[]>('events')) ?? []);
      }
      void remember('events', events);
      const local = await pending();
      set((p) => ({ ...p, ready: true, geo, weather, world, forecastLive, events: merge(events, local), waiting: local.length }));
      stop = api.listen(
        (incoming) => set((p) => ({ ...p, events: merge(p.events, incoming) })),
        (net) => set((p) => ({ ...p, net })),
      );
      void sync();
    })();
    return () => stop();
  }, [sync]);

  // What had been recorded by the day on screen. Every page reads this, so looking back is honest.
  const known = useMemo(() => s.events.filter((e) => e.on <= s.day), [s.events, s.day]);

  // 2. Rebuild everything whenever an input changes.
  const season = useMemo(
    () => (s.world && s.weather ? generateSeason(s.world, s.weather, s.day, s.events) : undefined),
    [s.world, s.weather, s.day, s.events],
  );

  const spread = useMemo(
    () => (season && s.weather ? spreadForecast(season.cells, s.weather, `${s.day}T06:00`, 72) : undefined),
    [season, s.weather, s.day],
  );

  // 3. Say what the change did, in the farmer's and the officer's terms.
  useEffect(() => {
    if (!season) return;
    const before = prevSeason.current;
    prevSeason.current = season;
    if (!before || before.day !== season.day) return;
    const lines = diffSeasons(before, season);
    if (lines.length) set((p) => ({ ...p, ripple: [...lines, ...p.ripple].slice(0, 14) }));
  }, [season]);

  /** Record something that happened. It lands locally first, always, then goes when it can. */
  const record = useCallback(
    async (kind: FarmEvent['kind'], body: Record<string, unknown>, by = 'farmer', plotId?: string, on?: string) => {
      const e = makeEvent(clock.current, kind, plotId ?? s.plotId, 'kharif-2026', on ?? s.day, by, body);
      set((p) => ({ ...p, events: merge(p.events, [e]), waiting: p.waiting + 1 }));
      await queue(e);
      void sync();
      return e;
    },
    [s.plotId, s.day, sync],
  );

  useEffect(() => {
    const on = () => void sync();
    window.addEventListener('online', on);
    const t = setInterval(() => { if (navigator.onLine) void sync(); }, 20_000);
    return () => { window.removeEventListener('online', on); clearInterval(t); };
  }, [sync]);

  return {
    ...s,
    events: known,
    season,
    spread,
    record,
    sync,
    setDay: (day: string) => set((p) => ({ ...p, day })),
    setPlot: (plotId: string) => set((p) => ({ ...p, plotId })),
    clearRipple: () => set((p) => ({ ...p, ripple: [] })),
  };
}

export type Dhaga = ReturnType<typeof useDhaga>;

/** Recorded hours up to yesterday, then the forecast: one continuous series, so nothing special-cases. */
export function joinForecast(recorded: Hourly, forecast: Hourly): Hourly {
  const startMs = new Date(`${recorded.start}:00`).getTime();
  const offset = Math.round((new Date(`${forecast.start}:00`).getTime() - startMs) / 3_600_000);
  if (offset <= 0) return recorded;
  const n = Math.max(recorded.hours, offset + forecast.hours);
  const keys = ['temp', 'rh', 'rain', 'wind', 'dir', 'rad', 'et0'] as const;
  const out: Record<string, number[]> = {};
  for (const k of keys) {
    const arr = new Array<number>(n).fill(0);
    for (let i = 0; i < recorded.hours; i++) arr[i] = recorded[k][i] ?? 0;
    for (let i = 0; i < forecast.hours; i++) if (offset + i < n) arr[offset + i] = forecast[k][i] ?? 0;
    out[k] = arr;
  }
  return { ...recorded, hours: n, ...(out as unknown as Pick<Hourly, (typeof keys)[number]>) };
}
