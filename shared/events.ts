/**
 * The thread itself: an append-only record of events.
 *
 * Three properties the rest of the product depends on:
 *
 *  1. Two devices that have seen the same set of events agree on the same state, whatever order the
 *     events arrived in and however many times one was delivered. Events are merged by id and
 *     ordered by a hybrid logical clock (Kulkarni et al., 2014), so a phone that was offline in the
 *     orchard for an hour never overwrites what the taluka board wrote meanwhile.
 *  2. Nothing is ever edited or deleted. A correction is a new event that supersedes an old one, and
 *     both stay in the record.
 *  3. A stored event can carry the hash of the one before it, so a row that is changed or removed
 *     after the fact can be named. chainHash and verifyChain below do that for a server to come; the
 *     prototype keeps its record in one browser and does not run the chain yet.
 */

import type { FarmEvent } from './types.ts';

const enc = new TextEncoder();

/** A hybrid logical clock: wall-clock milliseconds, a counter for same-millisecond events, device id. */
export class Clock {
  #last = 0;
  #count = 0;
  constructor(private readonly device: string, private readonly now: () => number = Date.now) {}

  tick(): string {
    const t = this.now();
    if (t > this.#last) {
      this.#last = t;
      this.#count = 0;
    } else {
      this.#count += 1;
    }
    return stamp(this.#last, this.#count, this.device);
  }

  /** Taking in someone else's event pulls our clock forward, so our next event sorts after theirs. */
  observe(hlc: string): void {
    const { ms, count } = parseHlc(hlc);
    const t = this.now();
    if (ms > this.#last || (ms === this.#last && count >= this.#count)) {
      this.#last = Math.max(ms, t);
      this.#count = ms >= t ? count + 1 : 0;
    }
  }
}

const stamp = (ms: number, count: number, device: string): string =>
  `${ms.toString(36).padStart(9, '0')}-${count.toString(36).padStart(4, '0')}-${device}`;

export const parseHlc = (hlc: string): { ms: number; count: number; device: string } => {
  const [ms, count, ...rest] = hlc.split('-');
  return { ms: parseInt(ms, 36), count: parseInt(count, 36), device: rest.join('-') };
};

/** Total order: clock, then counter, then device id, so every device sorts identically. */
export const compare = (a: FarmEvent, b: FarmEvent): number => {
  const x = parseHlc(a.hlc);
  const y = parseHlc(b.hlc);
  return x.ms - y.ms || x.count - y.count || (x.device < y.device ? -1 : x.device > y.device ? 1 : 0);
};

/** Merge by id, keep one copy of each, and return them in the one order everyone agrees on. */
export const merge = (...streams: readonly (readonly FarmEvent[])[]): FarmEvent[] => {
  const by = new Map<string, FarmEvent>();
  for (const s of streams) for (const e of s) if (!by.has(e.id)) by.set(e.id, e);
  return [...by.values()].sort(compare);
};

/** The bytes that are hashed. Keys in a fixed order, so the same event always hashes the same. */
export const canonical = (e: FarmEvent): string =>
  JSON.stringify([e.id, e.kind, e.plotId, e.seasonId, e.on, e.hlc, e.by, sortDeep(e.body)]);

const sortDeep = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, x]) => [k, sortDeep(x)]),
    );
  }
  return v;
};

const toHex = (b: ArrayBuffer): string =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** hash(n) = SHA-256(hash(n-1) + the event). The first event chains from a row of zeros. */
export const chainHash = async (prev: string, e: FarmEvent): Promise<string> =>
  toHex(await crypto.subtle.digest('SHA-256', enc.encode(prev + canonical(e))));

export const GENESIS = '0'.repeat(64);

/** Walk the chain and name the first row that does not match: the one that was tampered with. */
export const verifyChain = async (
  rows: readonly (FarmEvent & { seq: number; hash: string })[],
): Promise<{ ok: true } | { ok: false; at: number; expected: string; found: string }> => {
  let prev = GENESIS;
  for (const r of rows) {
    const want = await chainHash(prev, r);
    if (want !== r.hash) return { ok: false, at: r.seq, expected: want, found: r.hash };
    prev = r.hash;
  }
  return { ok: true };
};

export const newId = (): string =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** The one place an event is made, so nothing can write a half-formed one. */
export const makeEvent = (
  clock: Clock,
  kind: FarmEvent['kind'],
  plotId: string,
  seasonId: string,
  on: string,
  by: string,
  body: Record<string, unknown>,
): FarmEvent => ({ id: newId(), kind, plotId, seasonId, on, hlc: clock.tick(), by, body });

/**
 * A correction supersedes an earlier event instead of editing it: the old one stays in the record,
 * and anything reading the record skips what has been superseded.
 */
export const supersedes = (e: FarmEvent): string | undefined =>
  typeof e.body.supersedes === 'string' ? e.body.supersedes : undefined;

export const live = (events: readonly FarmEvent[]): FarmEvent[] => {
  const dead = new Set<string>();
  for (const e of events) {
    const s = supersedes(e);
    if (s) dead.add(s);
  }
  return events.filter((e) => !dead.has(e.id));
};
