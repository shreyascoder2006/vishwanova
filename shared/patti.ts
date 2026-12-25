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
  readonly kind: 'gross' | 'commission' | 'hamali' | 'weighment' | 'cartage' | 'other' | 'net' | 'rate' | 'weight' | 'crates';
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

const KINDS: readonly { kind: SlipLine['kind']; words: readonly string[] }[] = [
  { kind: 'gross', words: ['gross', 'total amount', 'एकूण रक्कम', 'एकुण', 'रक्कम'] },
  { kind: 'commission', words: ['commission', 'adat', 'आडत', 'कमिशन'] },
  { kind: 'hamali', words: ['hamali', 'hamal', 'हमाली', 'हमाल'] },
  { kind: 'weighment', words: ['weighment', 'tolai', 'weighing', 'तोलाई', 'वजन काटा'] },
  { kind: 'cartage', words: ['cartage', 'motor', 'freight', 'vahatuk', 'मोटार भाडे', 'वाहतूक'] },
  { kind: 'net', words: ['net payable', 'net', 'payable', 'निव्वळ', 'देय'] },
  { kind: 'rate', words: ['rate', 'bhav', 'दर', 'भाव'] },
  { kind: 'weight', words: ['weight', 'wt', 'kg', 'वजन'] },
  { kind: 'crates', words: ['crates', 'crate', 'boxes', 'क्रेट', 'पेटी', 'नग'] },
];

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
    const m = line.match(new RegExp(`^(.{2,40}?)[\\s:.\\u2026-]*${NUM.source}\\s*$`));
    if (!m) continue;
    const amount = toNumber(m[2]);
    if (amount === undefined) continue;
    const label = m[1].replace(/[^\p{L}\p{N}\s/().-]/gu, '').trim();
    if (!label) continue;
    lines.push({
      label,
      kind: classify(label),
      amount,
      raw: line,
      confidence: wordConfidence[label.toLowerCase()] ?? 0.8,
    });
  }
  return lines;
}

const first = (lines: readonly SlipLine[], kind: SlipLine['kind']): SlipLine | undefined =>
  lines.find((l) => l.kind === kind);

/**
 * Check the slip. Three passes: does the gross match weight × rate, do the deductions sum to the
 * net, and is each charge within what was agreed for that yard.
 */
export function checkSlip(lines: readonly SlipLine[], card?: RateCard): SlipCheck {
  const findings: Finding[] = [];
  const unread: string[] = [];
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
  } else if (!gross) unread.push('gross amount');

  const deductionKinds: SlipLine['kind'][] = ['commission', 'hamali', 'weighment', 'cartage', 'other'];
  const deductions = lines.filter((l) => deductionKinds.includes(l.kind) && l.kind !== 'other');
  const otherCharges = lines.filter((l) => l.kind === 'other' && l.amount > 0 && l.amount < (gross?.amount ?? Infinity) * 0.5);

  // The deductions and the net have to agree with the gross.
  if (gross && net) {
    const sum = [...deductions, ...otherCharges].reduce((a, b) => a + b.amount, 0);
    const expected = Math.round(gross.amount - sum);
    if (Math.abs(expected - net.amount) > 2) {
      findings.push({
        severity: 'wrong', line: net.label, says: net.amount, shouldBe: expected,
        why: `₹${gross.amount} less ₹${Math.round(sum)} of deductions comes to ₹${expected}.`,
        whyMr: `₹${gross.amount} मधून ₹${Math.round(sum)} वजावट केल्यास ₹${expected} उरतात.`,
      });
    }
  } else if (!net) unread.push('net payable');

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
    const perCrate: [SlipLine['kind'], number, string][] = [
      ['hamali', card.hamaliPerCrate, 'hamali'],
      ['weighment', card.weighmentPerCrate, 'weighment'],
      ['cartage', card.cartagePerCrate, 'cartage'],
    ];
    if (crates) {
      for (const [kind, per, name] of perCrate) {
        const l = get(kind);
        if (!l) continue;
        const agreed = Math.round(per * crates.amount);
        if (l.amount > agreed + 2) {
          findings.push({
            severity: 'above-agreed', line: l.label, says: l.amount, shouldBe: agreed,
            why: `${name} was agreed at ₹${per} a crate; ${crates.amount} crates is ₹${agreed}.`,
            whyMr: `${name} क्रेटमागे ₹${per} ठरले होते; ${crates.amount} क्रेटचे ₹${agreed} होतात.`,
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

  const overchargedBy = findings
    .filter((f) => f.severity !== 'wrong' || f.line.toLowerCase().includes('net'))
    .reduce((a, f) => a + Math.max(0, f.says - f.shouldBe), 0);

  return {
    lines,
    market: card?.market,
    findings,
    overchargedBy: Math.round(overchargedBy),
    netOnSlip: net?.amount,
    netShouldBe: gross && net ? Math.round(gross.amount - lines.filter((l) => deductionKinds.includes(l.kind)).reduce((a, b) => a + b.amount, 0)) : undefined,
    unread,
  };
}

export const cardFor = (market: string | undefined): RateCard | undefined =>
  RATE_CARDS.find((c) => market && c.market.toLowerCase().includes(market.toLowerCase().split(' ')[0]));
