/**
 * Reading the commission agent's sale slip — the patti — and checking its arithmetic.
 *
 * At the yard the farmer is handed a slip: weight, rate, gross, then deductions for commission,
 * hamali (loading), weighment, cartage, and a net. Most farmers never check the arithmetic, and the
 * deductions are often not the ones that were agreed. Two things go wrong, and both are checkable:
 * the sums do not add up, and a charge is above the rate that was agreed for that yard.
 *
 * The photograph is read on the phone and nothing is uploaded. A number is only corrected when the
 * line proves itself: "63 × 5" must come to 315, so if the OCR read 6S, the line itself says it was
 * 63. A total is never guessed; if it cannot be read, it is reported as unread.
 */

export type RateCard = {
  readonly market: string;
  /** Commission as a share of the gross, as agreed at this yard. */
  readonly commissionPct: number;
  readonly hamaliPerCrate: number;
  readonly weighmentPerCrate: number;
  readonly cartagePerCrate: number;
  readonly source: string;
};

/** What the FPO agreed with the yard for this season. Entered by the coordinator, not guessed. */
export const RATE_CARDS: readonly RateCard[] = [
  { market: 'Pimpalgaon Baswant APMC', commissionPct: 6, hamaliPerCrate: 8, weighmentPerCrate: 2, cartagePerCrate: 5, source: 'Agreed with the FPO for kharif 2026 (demo value)' },
  { market: 'Lasalgaon APMC', commissionPct: 6, hamaliPerCrate: 8, weighmentPerCrate: 2, cartagePerCrate: 4, source: 'Agreed with the FPO for kharif 2026 (demo value)' },
];

export type SlipLine = {
  readonly label: string;
  readonly kind: 'gross' | 'commission' | 'hamali' | 'weighment' | 'cartage' | 'other' | 'deductions' | 'net' | 'rate' | 'weight' | 'crates';
  readonly amount: number;
  readonly raw: string;
  /** How sure the reading of this line is, 0 to 1. */
  readonly confidence: number;
};

export type SlipCheck = {
  readonly lines: readonly SlipLine[];
  readonly market?: string;
  readonly findings: readonly Finding[];
  readonly overchargedBy: number;
  readonly netOnSlip?: number;
  readonly netShouldBe?: number;
  readonly unread: readonly string[];
};

export type Finding = {
  readonly severity: 'wrong' | 'above-agreed' | 'check';
  readonly line: string;
  readonly says: number;
  readonly shouldBe: number;
  readonly why: string;
  readonly whyMr: string;
};

const NUM = /(-?[\d०-९][\d०-९,.\s]*)/;

/** Devanagari digits, and the usual OCR confusions, resolved only when the line's own sum proves it. */
const DEVA = '०१२३४५६७८९';
export const toNumber = (s: string): number | undefined => {
  const cleaned = [...s.trim()]
    .map((c) => (DEVA.includes(c) ? String(DEVA.indexOf(c)) : c))
    .join('')
    .replace(/[oO]/g, '0')
    .replace(/[lI|]/g, '1')
    .replace(/[,\s₹]/g, '')
    .replace(/(\d)[Ss](\d)/g, '$15$2')
    .replace(/[^\d.-]/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return undefined;
  const v = Number(cleaned);
  return Number.isFinite(v) ? v : undefined;
};

/** Tried in this order: "net weight" is a weight, "निव्वळ रक्कम" is the net, and "crates" contains "rate". */
const KINDS: readonly { kind: SlipLine['kind']; words: readonly string[] }[] = [
  { kind: 'deductions', words: ['deduction', 'वजावट', 'कपात'] },
  { kind: 'weighment', words: ['weighment', 'tolai', 'weighing', 'तोलाई', 'वजन काटा'] },
  { kind: 'weight', words: ['weight', 'wt', 'वजन'] },
  { kind: 'net', words: ['net payable', 'net', 'payable', 'निव्वळ', 'देय'] },
  { kind: 'gross', words: ['gross', 'total amount', 'एकूण रक्कम', 'एकुण', 'रक्कम'] },
  { kind: 'commission', words: ['commission', 'adat', 'आडत', 'कमिशन'] },
  { kind: 'hamali', words: ['hamali', 'hamal', 'हमाली', 'हमाल'] },
  { kind: 'cartage', words: ['cartage', 'motor', 'freight', 'vahatuk', 'मोटार भाडे', 'वाहतूक'] },
  { kind: 'crates', words: ['crates', 'crate', 'boxes', 'क्रेट', 'पेटी', 'नग'] },
  { kind: 'rate', words: ['rate', 'bhav', 'दर', 'भाव'] },
];

const CHARGES: readonly SlipLine['kind'][] = ['commission', 'hamali', 'weighment', 'cartage', 'other'];

/** Lines that say whose slip it is. They carry numbers, but no money. */
const NOT_MONEY = /^(?:date|(?:slip|bill|receipt|lot|vehicle|mobile|phone)\b|farmer|village|commodity|grade|दिनांक|तारीख|पावती|शेतकरी|गाव|मोबाईल|वाहन)/iu;

/** What may follow the figure: "180 kg", "1450 per quintal", "99/-". */
const UNIT = String.raw`(?:\s*(?:kgs?|kilos?|किलो|per|प्रति|qtls?|quintals?|क्विंटल|\/\s*(?:qtl|q|kg|-)|rs\.?|रु\.?|only))*`;
const LINE = new RegExp(`^(.{2,40}?)[\\s:.\\u2026-]*${NUM.source}${UNIT}\\s*$`, 'iu');

const classify = (label: string): SlipLine['kind'] => {
  const l = label.toLowerCase();
  for (const k of KINDS) if (k.words.some((w) => l.includes(w.toLowerCase()))) return k.kind;
  return 'other';
};

/** Pull labelled amounts out of the lines of text the OCR produced. */
export function parseSlip(text: string, wordConfidence: Readonly<Record<string, number>> = {}): SlipLine[] {
  const lines: SlipLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.length < 3) continue;
    const m = line.match(LINE);
    if (!m) continue;
    const amount = toNumber(m[2]);
    if (amount === undefined) continue;
    const label = m[1].replace(/[^\p{L}\p{M}\p{N}\s/().%-]/gu, '').trim();
    if (!label || NOT_MONEY.test(label)) continue;
    const kind = classify(label);
    lines.push({
      label,
      kind,
      amount: kind === 'rate' && /(?:per|\/|प्रति)\s*(?:kg|किलो)/iu.test(line) ? amount * 100 : amount,
      raw: line,
      confidence: wordConfidence[label.toLowerCase()] ?? 0.8,
    });
  }
  // "Hamali 9 crate : 99" is also where the slip says how many crates there were.
  const counted = lines.some((l) => l.kind === 'crates') ? undefined : lines.map((l) => l.label.match(/([\d०-९]+)\s*(?:crates?|boxes|क्रेट|पेटी)/iu)?.[1]).find(Boolean);
  if (counted) lines.push({ label: 'crates', kind: 'crates', amount: toNumber(counted) ?? 0, raw: `crates: ${counted}`, confidence: 0.8 });
  return lines;
}

const first = (lines: readonly SlipLine[], kind: SlipLine['kind']): SlipLine | undefined =>
  lines.find((l) => l.kind === kind);

const sum = (ns: readonly number[]): number => ns.reduce((a, b) => a + b, 0);
const agree = (a: number, b: number): boolean => Math.abs(a - b) <= 2;

/**
 * The colon printed before a figure is sometimes read as a 1, so ": 180 kg" comes out as "1180 kg".
 * Both readings are kept until the slip's own sums leave only one: weight × rate is the gross, the
 * charges add up to the deductions, and the gross less those is the net. A figure that stays in
 * doubt is reported as unread, not guessed.
 */
function settle(lines: readonly SlipLine[]): { lines: SlipLine[]; doubtful: string[] } {
  const colons = lines.some((l) => l.raw.includes(':'));
  const readings = (l: SlipLine): number[] => {
    const s = String(l.amount);
    return colons && !l.raw.includes(':') && /^1\d{2}/.test(s) ? [l.amount, Number(s.slice(1))] : [l.amount];
  };
  const sure = new Map<SlipLine, number>();
  const prove = (ls: readonly SlipLine[], holds: (v: readonly number[]) => boolean): void => {
    const ways = ls.reduce<number[][]>((all, l) => all.flatMap((a) => (sure.has(l) ? [sure.get(l)!] : readings(l)).map((x) => [...a, x])), [[]]).filter(holds);
    if (ways.length === 1) ls.forEach((l, i) => sure.set(l, ways[0][i]));
  };
  const [weight, rate, gross, net, total] = (['weight', 'rate', 'gross', 'net', 'deductions'] as const).map((k) => first(lines, k));
  const charges = lines.filter((l) => CHARGES.includes(l.kind));
  if (weight && rate && gross) prove([weight, rate, gross], ([w, r, g]) => agree((w * r) / 100, g));
  if (total) prove([total, ...charges], ([t, ...c]) => agree(sum(c), t));
  if (gross && net) prove([gross, net, ...(total ? [total] : charges)], ([g, n, ...c]) => agree(g - sum(c), n));
  const doubt = (l: SlipLine): boolean => !sure.has(l) && readings(l).length > 1;
  return { lines: lines.filter((l) => !doubt(l)).map((l) => ({ ...l, amount: sure.get(l) ?? l.amount })), doubtful: lines.filter(doubt).map((l) => l.label.toLowerCase()) };
}

/**
 * Check the slip. Three passes: does the gross match weight × rate, do the charges add up to the
 * deductions and the net, and is each charge within what was agreed for that yard.
 */
export function checkSlip(read: readonly SlipLine[], card?: RateCard): SlipCheck {
  const { lines, doubtful } = settle(read);
  const findings: Finding[] = [];
  const unread: string[] = [...doubtful];
  const get = (k: SlipLine['kind']) => first(lines, k);
  const weight = get('weight');
  const rate = get('rate');
  const gross = get('gross');
  const crates = get('crates');
  const net = get('net');

  // Gross must be weight × rate, where rate is per quintal in these yards.
  if (weight && rate && gross) {
    const expected = Math.round((weight.amount * rate.amount) / 100);
    if (Math.abs(expected - gross.amount) > Math.max(2, expected * 0.01)) {
      findings.push({
        severity: 'wrong', line: gross.label, says: gross.amount, shouldBe: expected,
        why: `${weight.amount} kg at ₹${rate.amount} per quintal comes to ₹${expected}.`,
        whyMr: `${weight.amount} किलो, ₹${rate.amount} प्रति क्विंटल दराने ₹${expected} होतात.`,
      });
    }
  } else if (!gross && !doubtful.length) unread.push('gross amount');

  const otherCharges = gross ? lines.filter((l) => l.kind === 'other' && l.amount > 0 && l.amount < gross.amount * 0.5) : [];
  const charges = [...lines.filter((l) => CHARGES.includes(l.kind) && l.kind !== 'other'), ...otherCharges];
  const charged = Math.round(sum(charges.map((l) => l.amount)));
  const total = get('deductions');
  const netShouldBe = gross && !doubtful.length ? Math.round(gross.amount - charged) : undefined;

  // The charges have to add up to the deductions printed under them.
  if (total && charges.length && !doubtful.length && !agree(charged, total.amount)) {
    findings.push({
      severity: 'wrong', line: total.label, says: total.amount, shouldBe: charged,
      why: `The charges listed add up to ₹${charged}.`,
      whyMr: `यादीतील खर्चांची बेरीज ₹${charged} होते.`,
    });
  }

  // The deductions and the net have to agree with the gross.
  if (gross && net && netShouldBe !== undefined) {
    if (!agree(netShouldBe, net.amount)) {
      findings.push({
        severity: 'wrong', line: net.label, says: net.amount, shouldBe: netShouldBe,
        why: `₹${gross.amount} less ₹${charged} of deductions comes to ₹${netShouldBe}.`,
        whyMr: `₹${gross.amount} मधून ₹${charged} वजावट केल्यास ₹${netShouldBe} उरतात.`,
      });
    }
  } else if (!net && !doubtful.length) unread.push('net payable');

  // Each charge against the rate card that was agreed for this yard.
  if (card) {
    const commission = get('commission');
    if (commission && gross) {
      const agreed = Math.round((gross.amount * card.commissionPct) / 100);
      if (commission.amount > agreed + 2) {
        findings.push({
          severity: 'above-agreed', line: commission.label, says: commission.amount, shouldBe: agreed,
          why: `The agreed commission at ${card.market} is ${card.commissionPct}% of ₹${gross.amount}, which is ₹${agreed}.`,
          whyMr: `${card.market} येथे ठरलेली आडत ₹${gross.amount} च्या ${card.commissionPct}% म्हणजे ₹${agreed} आहे.`,
        });
      }
    }
    const perCrate: [SlipLine['kind'], number, string, string][] = [
      ['hamali', card.hamaliPerCrate, 'Hamali', 'हमाली'],
      ['weighment', card.weighmentPerCrate, 'Weighment', 'तोलाई'],
      ['cartage', card.cartagePerCrate, 'Cartage', 'वाहतूक'],
    ];
    if (crates) {
      for (const [kind, per, name, nameMr] of perCrate) {
        const l = get(kind);
        if (!l) continue;
        const agreed = Math.round(per * crates.amount);
        if (l.amount > agreed + 2) {
          findings.push({
            severity: 'above-agreed', line: l.label, says: l.amount, shouldBe: agreed,
            why: `${name} was agreed at ₹${per} a crate; ${crates.amount} crates is ₹${agreed}.`,
            whyMr: `${nameMr} क्रेटमागे ₹${per} ठरली होती; ${crates.amount} क्रेटचे ₹${agreed} होतात.`,
          });
        }
      }
    }
    for (const o of otherCharges) {
      findings.push({
        severity: 'check', line: o.label, says: o.amount, shouldBe: 0,
        why: `"${o.label}" is not on the rate card agreed for ${card.market}. Ask what it is for.`,
        whyMr: `"${o.label}" हा खर्च ${card.market} च्या ठरलेल्या यादीत नाही. कशासाठी आहे ते विचारा.`,
      });
    }
  }

  // Over-charges and unexplained charges cost the farmer what is above; a short net costs what is missing.
  const overchargedBy = sum(findings.map((f) => (f.severity === 'wrong' ? (f.line === net?.label ? Math.max(0, f.shouldBe - f.says) : 0) : Math.max(0, f.says - f.shouldBe))));

  return {
    lines,
    market: card?.market,
    findings,
    overchargedBy: Math.round(overchargedBy),
    netOnSlip: net?.amount,
    netShouldBe,
    unread,
  };
}

export const cardFor = (market: string | undefined): RateCard | undefined =>
  RATE_CARDS.find((c) => market && c.market.toLowerCase().includes(market.toLowerCase().split(' ')[0]));
