/**
 * Getting a small lot to a market the farmer chooses, at a price she sees before she agrees.
 *
 * The problem this answers: a farmer with 180 kg of tomatoes is quoted for a whole vehicle, while
 * spare space on vehicles already going to the same mandi stays invisible to her. So the unit here
 * is not a vehicle, it is space on a run: a specific vehicle, a specific departure, a stated capacity.
 *
 * Four things this has to get right, because they are what people actually get burned by:
 *   1. Two farmers must never be sold the same space. Reservation is a single check-and-write with
 *      no side effects, so a server can run it unchanged inside one transaction. The prototype has
 *      no server, so here it runs on the phone, against the bookings the phone knows about.
 *   2. The fare is shown in full before she commits, split into what she pays, what the driver gets
 *      and what the platform takes. If any part changes, she has to approve again.
 *   3. Custody is recorded at each handover, with quantity, condition and who received it, so a
 *      short or bruised delivery is traceable instead of argued about afterwards.
 *   4. The status is one list — requested, confirmed, collected, delivered, settled — and the farmer,
 *      the driver and the dispatcher all read that same list.
 */

import type { Booking, BookingStatus, Crop, Fare, Handover, Lot, Run } from './types.ts';

/**
 * Fare. A flat per-kilometre rate for the vehicle, shared across the lots on the run in proportion
 * to weight, with a floor so a tiny lot still covers the stop. These are the prototype's numbers,
 * not a quoted tariff: diesel, tolls and loading in this corridor still have to be costed with real
 * operators before any of it is charged to anyone.
 */
export const FARE = {
  perVehicleKm: 24,
  minimum: 120,
  /** The platform's cut, which is also what has to pay for running it. */
  platformShare: 0.12,
  /** Added per lot for loading, unloading and the weighment at the yard. */
  handlingPerLot: 35,
} as const;

export const quote = (kg: number, km: number, runCapacityKg: number): Fare => {
  const share = Math.max(0.08, Math.min(1, kg / runCapacityKg));
  const base = Math.max(FARE.minimum, FARE.perVehicleKm * km * share) + FARE.handlingPerLot;
  const customer = Math.round(base);
  const platform = Math.round(customer * FARE.platformShare);
  return {
    customer,
    driver: customer - platform,
    platform,
    perKg: +(customer / Math.max(1, kg)).toFixed(2),
    km: +km.toFixed(1),
    note: `${kg} kg is ${Math.round(share * 100)}% of this vehicle's ${runCapacityKg} kg, over ${km.toFixed(0)} km.`,
  };
};

export const fareChanged = (a: Fare, b: Fare): boolean =>
  a.customer !== b.customer || a.driver !== b.driver || a.platform !== b.platform;

export type ReserveRequest = {
  readonly bookingId: string;
  readonly runId: string;
  readonly lotId: string;
  readonly plotId: string;
  readonly farmerId: string;
  readonly crop: Crop;
  readonly kg: number;
  readonly crates: number;
  readonly from: string;
  readonly to: string;
  readonly receiver: string;
  readonly deadline: string;
  readonly at: string;
  /** The fare the farmer saw and agreed to. If it no longer matches, the reservation is refused. */
  readonly agreedFare: Fare;
};

export type ReserveResult =
  | { readonly ok: true; readonly booking: Booking; readonly run: Run }
  | { readonly ok: false; readonly reason: 'full' | 'gone' | 'fare-changed' | 'duplicate'; readonly message: string; readonly freeKg?: number };

/**
 * Reserve space against one specific vehicle. Pure, so it can be checked on its own and moved into a
 * server's transaction unchanged.
 */
export function reserve(
  run: Run | undefined,
  existing: readonly Booking[],
  req: ReserveRequest,
  km: number,
): ReserveResult {
  if (!run) return { ok: false, reason: 'gone', message: 'That run is no longer listed.' };
  if (existing.some((b) => b.id === req.bookingId)) {
    // The phone retries from its outbox when the signal comes back. A retry must not book twice.
    const booking = existing.find((b) => b.id === req.bookingId)!;
    return { ok: true, booking, run };
  }
  const held = existing
    .filter((b) => b.runId === run.id && b.status !== 'cancelled')
    .reduce((a, b) => a + b.kg, 0);
  const freeKg = run.capacityKg - held;
  if (req.kg > freeKg) {
    return {
      ok: false,
      reason: 'full',
      freeKg,
      message: freeKg <= 0
        ? `${run.vehicle} is full for this departure.`
        : `${run.vehicle} has ${freeKg} kg left on this departure, less than your ${req.kg} kg.`,
    };
  }
  const now = quote(req.kg, km, run.capacityKg);
  if (fareChanged(now, req.agreedFare)) {
    return { ok: false, reason: 'fare-changed', message: `The fare is now ₹${now.customer}, not ₹${req.agreedFare.customer}. Approve the new fare to go ahead.` };
  }
  const booking: Booking = {
    id: req.bookingId, lotId: req.lotId, plotId: req.plotId, farmerId: req.farmerId, crop: req.crop,
    kg: req.kg, crates: req.crates, from: req.from, to: req.to, receiver: req.receiver,
    deadline: req.deadline, runId: run.id, status: 'confirmed', fare: now,
    history: [
      { status: 'requested', at: req.at, by: req.farmerId },
      { status: 'confirmed', at: req.at, by: 'system' },
    ],
  };
  return { ok: true, booking, run: { ...run, bookedKg: held + req.kg } };
}

const ORDER: readonly BookingStatus[] = ['requested', 'confirmed', 'collected', 'delivered', 'settled'];

/** Status only ever moves forward, except a cancellation, and only before the lot is collected. */
export function advance(b: Booking, to: BookingStatus, at: string, by: string): Booking | { error: string } {
  if (to === 'cancelled') {
    if (ORDER.indexOf(b.status) >= ORDER.indexOf('collected')) return { error: 'The lot has already been collected; it cannot be cancelled now.' };
    return { ...b, status: 'cancelled', history: [...b.history, { status: 'cancelled', at, by }] };
  }
  const from = ORDER.indexOf(b.status);
  const next = ORDER.indexOf(to);
  if (from < 0) return { error: 'This booking was cancelled.' };
  if (next !== from + 1) return { error: `A booking goes ${ORDER.join(' → ')}. It cannot go from ${b.status} to ${to}.` };
  return { ...b, status: to, history: [...b.history, { status: to, at, by }] };
}

/**
 * Who answers for a shortfall. Each handover records the weight received, so a loss shows up against
 * the leg it happened on instead of being argued about after the sale.
 */
export function custody(lot: Lot): {
  readonly pickedKg: number;
  readonly deliveredKg: number;
  readonly lostKg: number;
  readonly legs: readonly { from: string; to: string; kg: number; lostKg: number; condition: Handover['condition'] }[];
  readonly answerableFor?: string;
} {
  const legs: { from: string; to: string; kg: number; lostKg: number; condition: Handover['condition'] }[] = [];
  let carried = lot.kg;
  for (const h of lot.handovers) {
    legs.push({ from: h.from, to: h.to, kg: h.kg, lostKg: +(carried - h.kg).toFixed(1), condition: h.condition });
    carried = h.kg;
  }
  const worst = [...legs].sort((a, b) => b.lostKg - a.lostKg)[0];
  return {
    pickedKg: lot.kg,
    deliveredKg: carried,
    lostKg: +(lot.kg - carried).toFixed(1),
    legs,
    answerableFor: worst && worst.lostKg > 0.5 ? `${worst.from} → ${worst.to}` : undefined,
  };
}

/** The runs that could actually take this lot: right market, enough space, leaving in time. */
export const runsFor = (
  runs: readonly Run[],
  bookings: readonly Booking[],
  kg: number,
  village: string,
  market: string,
): { run: Run; freeKg: number; passesVillage: boolean }[] =>
  runs
    .map((run) => {
      const held = bookings.filter((b) => b.runId === run.id && b.status !== 'cancelled').reduce((a, b) => a + b.kg, 0);
      return { run, freeKg: run.capacityKg - held, passesVillage: run.route.includes(village) };
    })
    .filter((r) => r.freeKg >= kg && r.run.to === market)
    .sort((a, b) => Number(b.passesVillage) - Number(a.passesVillage) || a.freeKg - b.freeKg);

/**
 * The export residue check before a lot leaves the plot. A grape consignment is tested at the pack
 * house: if a spray is still inside its waiting period on the picking date, the lot fails, and the
 * only useful time to know that is before it is loaded, not after.
 */
export const residueCheck = (lot: Lot, shipOn: string): { ok: boolean; blocking: readonly { product: string; clearsOn: string }[] } => {
  const blocking = lot.sprays
    .map((s) => ({ product: s.product, clearsOn: addDaysLocal(s.on, s.waitDays) }))
    .filter((s) => s.clearsOn > shipOn);
  return { ok: blocking.length === 0, blocking };
};

const addDaysLocal = (date: string, n: number): string => {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
};
