/**
 * The outbox: what the phone does when there is no signal, which in an orchard is most of the time.
 *
 * Everything the farmer does is written to IndexedDB first and sent afterwards, in the order it
 * happened. Nothing waits for the network, nothing is lost if the browser is closed, and because
 * every event carries its own id, a retry after a half-finished send is harmless — the server keeps
 * the first copy and reports the rest as duplicates.
 */

import type { FarmEvent } from '../../../shared/types.ts';
import { postEvents } from './api.ts';

const DB = 'dhaga';
const STORE = 'outbox';

const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const tx = async <T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};

export const queue = async (e: FarmEvent): Promise<void> => {
  await tx(STORE, 'readwrite', (s) => s.put(e));
};

export const pending = async (): Promise<FarmEvent[]> => {
  const all = await tx<FarmEvent[]>(STORE, 'readonly', (s) => s.getAll() as IDBRequest<FarmEvent[]>);
  return all.sort((a, b) => (a.hlc < b.hlc ? -1 : 1));
};

export const clear = async (ids: readonly string[]): Promise<void> => {
  const db = await open();
  const t = db.transaction(STORE, 'readwrite');
  for (const id of ids) t.objectStore(STORE).delete(id);
  await new Promise((r) => { t.oncomplete = r; });
};

/** Cache anything that has to survive a reload with no network: the forecast, the last season. */
export const remember = async (key: string, value: unknown): Promise<void> => {
  await tx('cache', 'readwrite', (s) => s.put(value, key));
};
export const recall = async <T>(key: string): Promise<T | undefined> =>
  tx<T>('cache', 'readonly', (s) => s.get(key) as IDBRequest<T>);

/** Send what is waiting, oldest first. Returns how many actually landed. */
export const flush = async (): Promise<{ sent: number; left: number }> => {
  const waiting = await pending();
  if (!waiting.length) return { sent: 0, left: 0 };
  try {
    await postEvents(waiting);
    await clear(waiting.map((e) => e.id));
    return { sent: waiting.length, left: 0 };
  } catch {
    return { sent: 0, left: waiting.length };
  }
};
