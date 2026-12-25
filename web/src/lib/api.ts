/** Talking to the server, and carrying on when there is no server to talk to. */

import type { FarmEvent } from '../../../shared/types.ts';
import type { Hourly } from '../../../shared/weather.ts';
import type { Geo } from '../../../shared/geo.ts';

export type Net = 'live' | 'offline' | 'sending';

const json = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const r = await fetch(url, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
};

export const getGeo = (): Promise<Geo> => json<Geo>('/data/niphad.json');
export const getRecorded = (): Promise<Hourly> => json<Hourly>('/data/season-weather.json');

/**
 * The next seven days. Live from Open-Meteo when there is a signal; otherwise the forecast saved on
 * the last online run, which is what makes the venue demo work with the wifi unplugged. Either way
 * the screen says which it is showing.
 */
export const getForecast = async (): Promise<{ hourly: Hourly; live: boolean; savedAt?: string }> => {
  try {
    const r = await json<{ hourly: Hourly; live: boolean; savedAt?: string }>('/api/forecast');
    return r;
  } catch {
    const saved = localStorage.getItem('dhaga:forecast');
    if (saved) return { ...(JSON.parse(saved) as { hourly: Hourly; savedAt: string }), live: false };
    throw new Error('no forecast');
  }
};

export const getEvents = (): Promise<{ events: FarmEvent[]; head: string; count: number }> =>
  json('/api/events');

export const postEvents = (events: readonly FarmEvent[]): Promise<{ accepted: number; duplicates: number; head: string }> =>
  json('/api/events', { method: 'POST', body: JSON.stringify({ events }) });

export const verifyLog = (): Promise<{ ok: boolean; count: number; at?: number }> => json('/api/integrity');

export type ReserveBody = Parameters<typeof reserveSpace>[0];
export const reserveSpace = (body: Record<string, unknown>): Promise<Record<string, unknown>> =>
  json('/api/reserve', { method: 'POST', body: JSON.stringify(body) });

export const sendAdvisories = (body: Record<string, unknown>): Promise<{ sent: number }> =>
  json('/api/advisories', { method: 'POST', body: JSON.stringify(body) });

/** The relay. Every screen on the wifi hears about an event the moment the server has it. */
export const listen = (onEvent: (e: FarmEvent[]) => void, onState: (n: Net) => void): (() => void) => {
  let es: EventSource | undefined;
  let stopped = false;
  const open = () => {
    if (stopped) return;
    es = new EventSource('/api/stream');
    es.onopen = () => onState('live');
    es.onmessage = (m) => {
      try {
        const data = JSON.parse(m.data) as { events?: FarmEvent[] };
        if (data.events?.length) onEvent(data.events);
      } catch { /* a malformed frame is dropped; the next full sync catches up */ }
    };
    es.onerror = () => {
      onState('offline');
      es?.close();
      setTimeout(open, 2500);
    };
  };
  open();
  return () => { stopped = true; es?.close(); };
};
