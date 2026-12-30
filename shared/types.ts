/**
 * One data model for the whole product. Every module — advisory, scan, ask, practice, market and
 * transport — reads and writes these same records, which is what makes it one product instead of six.
 *
 * The farmer, the plot and the season are the join: a scan, a question, a scheme and a transport
 * booking all carry `plotId` and `seasonId`, so anything detected in one module can act in another.
 */

export type Lang = 'en' | 'mr';

/** Local kilometres from the origin in data/niphad.json. Easier to reason about than degrees. */
export type Point = readonly [number, number];

export type Crop = 'tomato' | 'grape';

export type Role = 'farmer' | 'officer' | 'driver' | 'buyer';

export type Person = {
  readonly id: string;
  readonly name: string;
  readonly nameMr: string;
  readonly phone: string;
  readonly role: Role;
  readonly village?: string;
  /** Every demo person is invented. The screens say so wherever they appear. */
  readonly synthetic: true;
};

export type Plot = {
  readonly id: string;
  /** Survey number, as the farmer and the land record know it. */
  readonly gat: string;
  readonly farmerId: string;
  readonly village: string;
  readonly at: Point;
  readonly acres: number;
  readonly crop: Crop;
  readonly variety: string;
  /** Medium black, shallow, or deep black: it changes how long water stays available. */
  readonly soil: 'medium black' | 'shallow' | 'deep black';
  readonly irrigation: 'drip' | 'flood';
  /** Transplanting (tomato) or pruning (grape): day 0 of the season for this plot. */
  readonly sownOn: string;
  /** What this plot grew in the two seasons before, and what it yielded. Advisory is conditioned on it. */
  readonly history: readonly { season: string; crop: string; quintalsPerAcre: number; note?: string }[];
};

export type Stage = {
  readonly key: 'nursery' | 'establishment' | 'vegetative' | 'flowering' | 'fruiting' | 'picking' | 'done';
  readonly label: string;
  readonly mr: string;
  /** Days after sowing when this stage starts. */
  readonly from: number;
};

/** Everything that ever happened to a plot is one of these. Nothing is edited; corrections are new events. */
export type EventKind =
  | 'scan'          // a leaf photographed and read on the phone
  | 'spray'         // a spray actually applied
  | 'irrigation'    // water given, or deliberately skipped
  | 'picking'       // a harvest lot picked
  | 'sale'          // a lot sold, with the slip
  | 'question'      // a question asked, and what was answered
  | 'advisory'      // an advisory sent to this plot
  | 'practice'      // a sustainable practice confirmed
  | 'booking'       // transport requested, confirmed, collected, delivered, settled
  | 'handover'      // custody of a lot changing hands, with quantity and condition
  | 'scheme'        // a scheme enrolment started
  | 'note';

export type FarmEvent = {
  readonly id: string;
  readonly kind: EventKind;
  readonly plotId: string;
  readonly seasonId: string;
  /** When it happened in the season, as a date. */
  readonly on: string;
  /** Hybrid logical clock: wall-clock milliseconds, then a counter, then the device that wrote it.
   *  Two phones offline in the same orchard still produce an order every device agrees on. */
  readonly hlc: string;
  readonly by: string;
  readonly body: Readonly<Record<string, unknown>>;
  /** Set by the server when the event lands in the append-only log. */
  readonly seq?: number;
  readonly hash?: string;
};

export type ScanBody = {
  readonly cls: string;
  readonly confidence: number;
  readonly answered: boolean;
  readonly alternatives: readonly { cls: string; p: number }[];
  readonly ms: number;
  readonly offline: boolean;
  /** 7x7 class activation map, so the farmer can see where the model looked. */
  readonly map?: readonly number[];
  readonly thumb?: string;
};

export type SprayBody = {
  readonly product: string;
  readonly reason: string;
  readonly atHour: number;
  readonly waitDays: number;
  /** Set when the system later works out the spray was washed off. */
  readonly washedOff?: boolean;
  readonly rainAfterHours?: number;
};

export type IrrigationBody = {
  readonly mm: number;
  /** A deliberate skip: the farmer saw rain coming and left the drip off. */
  readonly skipped?: boolean;
  readonly litresSaved?: number;
  readonly reason?: string;
};

export type PickingBody = {
  readonly crates: number;
  readonly kg: number;
  readonly grade: 'A' | 'B' | 'C';
  readonly lotId: string;
};

export type BookingStatus = 'requested' | 'confirmed' | 'collected' | 'delivered' | 'settled' | 'cancelled';

export type Booking = {
  readonly id: string;
  readonly lotId: string;
  readonly plotId: string;
  readonly farmerId: string;
  readonly crop: Crop;
  readonly kg: number;
  readonly crates: number;
  readonly from: string;
  readonly to: string;
  /** The farmer chooses the receiver; the platform never assigns one. */
  readonly receiver: string;
  readonly deadline: string;
  readonly runId: string;
  readonly status: BookingStatus;
  readonly fare: Fare;
  readonly history: readonly { status: BookingStatus; at: string; by: string }[];
};

/** Shown in full before the farmer commits. If any number moves, the farmer has to approve again. */
export type Fare = {
  readonly customer: number;
  readonly driver: number;
  readonly platform: number;
  readonly perKg: number;
  readonly km: number;
  readonly note: string;
};

export type Run = {
  readonly id: string;
  /** The vehicle this run uses, so capacity is reserved against something real. */
  readonly vehicle: string;
  readonly driverId: string;
  readonly route: readonly string[];
  readonly to: string;
  readonly departs: string;
  readonly capacityKg: number;
  readonly bookedKg: number;
  readonly direction: 'outward' | 'return';
};

export type Lot = {
  readonly id: string;
  readonly plotId: string;
  readonly crop: Crop;
  readonly kg: number;
  readonly crates: number;
  readonly pickedOn: string;
  readonly grade: 'A' | 'B' | 'C';
  /** Every spray on this plot inside the waiting period, so residue can be checked before sale. */
  readonly sprays: readonly { product: string; on: string; waitDays: number }[];
  readonly handovers: readonly Handover[];
};

export type Handover = {
  readonly at: string;
  readonly from: string;
  readonly to: string;
  readonly kg: number;
  readonly condition: 'good' | 'bruised' | 'wet' | 'short';
  readonly note?: string;
};

export type Advisory = {
  readonly id: string;
  readonly plotId: string;
  readonly on: string;
  readonly urgency: 'now' | 'soon' | 'watch';
  readonly title: string;
  readonly titleMr: string;
  readonly body: string;
  readonly bodyMr: string;
  /** Which module raised it, so the farmer can see why it arrived. */
  readonly from: 'scan' | 'weather' | 'stage' | 'radar' | 'market' | 'water' | 'officer';
  readonly window?: { from: string; to: string };
  readonly delivered?: { channel: 'app' | 'sms'; at: string; read?: string };
};

export type Question = {
  readonly id: string;
  readonly plotId: string;
  readonly asked: string;
  readonly lang: Lang;
  readonly on: string;
  readonly understood: { topic: string; crop?: string; when?: string };
  readonly answer?: string;
  readonly answerMr?: string;
  /** What in the plot's own record the answer was built from. */
  readonly evidence: readonly string[];
  readonly confident: boolean;
  readonly escalated?: { to: string; at: string; replied?: string };
  /** Linked back once the field shows whether the advice worked. */
  readonly outcome?: { on: string; what: string };
};

export type Cell = {
  readonly id: string;
  readonly at: Point;
  readonly village: string;
  readonly plots: number;
  /** Reports of disease inside this cell, never a single plot. */
  readonly reports: number;
  /** What was reported, counted. Which plot reported it is deliberately not carried here. */
  readonly classes: readonly { readonly cls: string; readonly n: number }[];
  readonly level: 'clear' | 'watch' | 'warning' | 'outbreak';
};

export type Season = {
  readonly id: string;
  readonly day: string;
  readonly plots: readonly PlotState[];
  readonly cells: readonly Cell[];
  readonly advisories: readonly Advisory[];
  readonly runs: readonly Run[];
  readonly bookings: readonly Booking[];
  readonly lots: readonly Lot[];
  readonly water: WaterCommons;
  readonly wave: readonly WaveWeek[];
  readonly market: readonly MarketDay[];
};

export type PlotState = {
  readonly plot: Plot;
  readonly dayAfterSowing: number;
  readonly stage: Stage;
  /** 0 to 1: how much of the canopy shows disease, from reports and the weather since. */
  readonly disease: number;
  readonly diseaseClass?: string;
  readonly soilWater: number;
  readonly nextIrrigation?: string;
  /** Every spray logged on this plot, oldest first, and whether rain took it before it dried. */
  readonly sprays: readonly {
    product: string; on: string; atHour: number; waitDays: number;
    washed: { washed: boolean; mm: number; afterHours: number };
  }[];
  readonly lastSpray?: { product: string; on: string; waitDays: number };
  /** The earliest date a picking can be sold without breaking a waiting period. */
  readonly safeToPickFrom?: string;
  readonly expectedPicking?: string;
  readonly expectedCrates: number;
  readonly litresSaved: number;
  /** Waterings skipped before rain, out of every watering the record knows about. */
  readonly skipped: { readonly done: number; readonly of: number };
  readonly streak: number;
};

export type WaterCommons = {
  readonly villageTargetMl: number;
  readonly usedMl: number;
  readonly savedMl: number;
  readonly households: number;
  readonly byVillage: readonly { village: string; savedMl: number; plots: number }[];
};

export type WaveWeek = {
  readonly week: string;
  readonly crates: number;
  readonly byVillage: readonly { village: string; crates: number }[];
  readonly glut: boolean;
};

export type MarketDay = {
  readonly date: string;
  readonly market: string;
  readonly crop: Crop;
  readonly min: number;
  readonly modal: number;
  readonly max: number;
  readonly arrivalsQuintal: number;
  readonly source: 'live' | 'recorded' | 'simulated';
};

export type Scheme = {
  readonly id: string;
  readonly name: string;
  readonly nameMr: string;
  readonly what: string;
  readonly whatMr: string;
  readonly who: string;
  readonly link: string;
  /** The event in the plot's record that makes this scheme worth showing today. */
  readonly triggeredBy: string;
};

export const STAGES: Readonly<Record<Crop, readonly Stage[]>> = {
  tomato: [
    { key: 'nursery', label: 'Nursery', mr: 'रोपवाटिका', from: -25 },
    { key: 'establishment', label: 'Establishment', mr: 'रुजवण', from: 0 },
    { key: 'vegetative', label: 'Vegetative growth', mr: 'वाढ', from: 15 },
    { key: 'flowering', label: 'Flowering', mr: 'फुलोरा', from: 35 },
    { key: 'fruiting', label: 'Fruit set', mr: 'फळधारणा', from: 55 },
    { key: 'picking', label: 'Picking', mr: 'तोडणी', from: 75 },
    { key: 'done', label: 'Season over', mr: 'हंगाम संपला', from: 150 },
  ],
  grape: [
    { key: 'establishment', label: 'After pruning', mr: 'छाटणीनंतर', from: 0 },
    { key: 'vegetative', label: 'Shoot growth', mr: 'फूट वाढ', from: 20 },
    { key: 'flowering', label: 'Bloom', mr: 'फुलोरा', from: 45 },
    { key: 'fruiting', label: 'Berry development', mr: 'मणी वाढ', from: 70 },
    { key: 'picking', label: 'Harvest', mr: 'काढणी', from: 120 },
    { key: 'done', label: 'Season over', mr: 'हंगाम संपला', from: 165 },
  ],
};

export const stageAt = (crop: Crop, das: number): Stage => {
  const list = STAGES[crop];
  let out = list[0];
  for (const s of list) if (das >= s.from) out = s;
  return out;
};
