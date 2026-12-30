/**
 * The files that ship with the app, and the relay server, which the prototype does not have yet.
 * Set VITE_RELAY to a server's address and the phone and the board share one record through it;
 * leave it unset and the app runs on its own and calls nobody.
 */

import type { FarmEvent } from '../../../shared/types.ts';
import type { Hourly } from '../../../shared/weather.ts';
import type { Geo } from '../../../shared/geo.ts';

export type Net = 'live' | 'offline' | 'sending';

const json = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const r = await fetch(url, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
};

/** The address of a file in web/public, wherever the app is hosted. */
export const asset = (path: string): string => `${import.meta.env.BASE_URL}${path}`;

const RELAY = import.meta.env.VITE_RELAY as string | undefined;
const relay = <T>(path: string, init?: RequestInit): Promise<T> =>
  RELAY ? json<T>(`${RELAY}${path}`, init) : Promise.reject(new Error('no relay server is set'));

export const getGeo = (): Promise<Geo> => json<Geo>(asset('data/niphad.json'));
export const getRecorded = (): Promise<Hourly> => json<Hourly>(asset('data/season-weather.json'));
export const getSeed = (): Promise<FarmEvent[]> => json<FarmEvent[]>(asset('data/seed-events.json'));

/**
 * The next seven days, from the relay or from the last forecast it sent. With neither, the caller
 * stays on the recorded hours, and the screen says which it is showing.
 */
export const getForecast = async (): Promise<{ hourly: Hourly; live: boolean; savedAt?: string }> => {
  try {
    const r = await relay<{ hourly: Hourly; live: boolean; savedAt?: string }>('/api/forecast');
    return r;
  } catch {
    const saved = localStorage.getItem('dhaga:forecast');
    if (saved) return { ...(JSON.parse(saved) as { hourly: Hourly; savedAt: string }), live: false };
    throw new Error('no forecast');
  }
};

export const getEvents = (): Promise<{ events: FarmEvent[]; head: string; count: number }> =>
  relay('/api/events');

export const postEvents = (events: readonly FarmEvent[]): Promise<{ accepted: number; duplicates: number; head: string }> =>
  relay('/api/events', { method: 'POST', body: JSON.stringify({ events }) });

export const verifyLog = (): Promise<{ ok: boolean; count: number; at?: number }> => relay('/api/integrity');

export type ReserveBody = Parameters<typeof reserveSpace>[0];
export const reserveSpace = (body: Record<string, unknown>): Promise<Record<string, unknown>> =>
  relay('/api/reserve', { method: 'POST', body: JSON.stringify(body) });

export const sendAdvisories = (body: Record<string, unknown>): Promise<{ sent: number }> =>
  relay('/api/advisories', { method: 'POST', body: JSON.stringify(body) });

/** The relay. Every screen on the wifi hears about an event the moment the server has it. */
export const listen = (onEvent: (e: FarmEvent[]) => void, onState: (n: Net) => void): (() => void) => {
  if (!RELAY) return () => {};
  let es: EventSource | undefined;
  let stopped = false;
  const open = () => {
    if (stopped) return;
    es = new EventSource(`${RELAY}/api/stream`);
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
