/**
 * The practice layer: why a farmer would change what she does, and keep doing it.
 *
 * The honest finding from the literature is that a leaderboard does not change farming. What moves a
 * slow-reward practice is seeing the pay-off on your own plot, in money or in water, and seeing that
 * the village is doing it too. So there is no ranking of farmers here, and no points. There are three
 * things:
 *
 *   a before-and-after on this plot, in litres, rupees and crates, measured from the record;
 *   a village total, so a shared resource reads as shared;
 *   the scheme that is actually claimable today, surfaced at the moment the record makes it relevant.
 *
 * A streak exists, because doing a thing on a run is genuinely how a habit forms, but it counts
 * practices confirmed, never logins.
 */

import type { PlotState, Scheme, Season } from './types.ts';
import { groupOf } from './rules.ts';

export type PracticeId = 'skip_before_rain' | 'spray_in_window' | 'rotate_group' | 'trap_before_spray' | 'drip_schedule' | 'residue_clear';

export type Practice = {
  readonly id: PracticeId;
  readonly name: string;
  readonly nameMr: string;
  readonly why: string;
  readonly whyMr: string;
  /** What this plot has actually done, counted from the record. */
  readonly done: number;
  readonly possible: number;
  /** The measured pay-off so far, in the unit that makes it concrete. */
  readonly payoff: string;
  readonly payoffMr: string;
};

const PER_ACRE_MM_LITRES = 4046.86;
/** Rough pumping cost in this corridor; the screen marks it as an estimate, not a bill. */
const RUPEES_PER_KILOLITRE = 3.2;

export function practicesFor(state: PlotState, season: Season): Practice[] {
  const savedKl = state.litresSaved / 1000;
  const held = state.sprays.filter((s) => !s.washed.washed);
  const lost = state.sprays.find((s) => s.washed.washed);
  // The FRAC group is on the label; a change of group between one spray and the next is a rotation.
  const groups = state.sprays.map((s) => groupOf(s.product));
  const turns = groups.filter((g, i) => i > 0 && g !== groups[i - 1]).length;
  const early = season.lots.filter((l) => l.plotId === state.plot.id && l.sprays.length > 0);
  const lots = season.lots.filter((l) => l.plotId === state.plot.id);

  return [
    {
      id: 'skip_before_rain',
      name: 'Skipped a watering before rain',
      nameMr: 'पावसाआधी पाणी वगळले',
      why: 'Water put on a day before rain runs past the roots, and the whole village draws on the same aquifer.',
      whyMr: 'पावसाआधी दिलेले पाणी मुळांच्या खाली जाते; तीच विहीर संपूर्ण गाव वापरते.',
      done: Math.round(savedKl / Math.max(1, state.plot.acres * PER_ACRE_MM_LITRES * 4 / 1000)),
      possible: 6,
      payoff: `${savedKl.toFixed(1)} kilolitres kept in the ground, about ₹${Math.round(savedKl * RUPEES_PER_KILOLITRE)} of pumping not paid for`,
      payoffMr: `${savedKl.toFixed(1)} किलोलिटर पाणी जमिनीत राहिले, सुमारे ₹${Math.round(savedKl * RUPEES_PER_KILOLITRE)} चा पंपखर्च वाचला`,
    },
    {
      id: 'spray_in_window',
      name: 'Sprayed inside a dry window',
      nameMr: 'कोरड्या वेळेत फवारणी केली',
      why: 'A spray rained on within four hours is money washed into the soil, and the disease keeps going.',
      whyMr: 'चार तासांत पाऊस आला तर फवारणी वाया जाते आणि रोग तसाच वाढतो.',
      done: held.length,
      possible: Math.max(1, state.sprays.length),
      payoff: !state.sprays.length ? 'No spray logged yet this season'
        : lost ? `${held.length} of ${state.sprays.length} held. The one on ${lost.on} met ${lost.washed.mm} mm of rain before it dried`
        : `All ${held.length} sprays dried on the leaf`,
      payoffMr: !state.sprays.length ? 'या हंगामात अजून फवारणीची नोंद नाही'
        : lost ? `${state.sprays.length} पैकी ${held.length} टिकल्या. ${lost.on} ची फवारणी ${lost.washed.mm} मिमी पावसात धुऊन गेली`
        : `सर्व ${held.length} फवारण्या पानावर टिकल्या`,
    },
    {
      id: 'rotate_group',
      name: 'Rotated the chemical group',
      nameMr: 'औषधाचा गट बदलला',
      why: 'Using one group over and over is how a fungus stops responding to it, often within a season.',
      whyMr: 'एकच गट पुन्हा पुन्हा वापरल्याने बुरशीवर त्याचा परिणाम होईनासा होतो.',
      done: turns,
      possible: Math.max(1, groups.length - 1),
      payoff: 'The spray that still works next month is worth more than the cheapest one today',
      payoffMr: 'पुढच्या महिन्यात चालणारे औषध आजच्या स्वस्त औषधापेक्षा मोलाचे',
    },
    {
      id: 'residue_clear',
      name: 'Picked only after the waiting period',
      nameMr: 'प्रतीक्षा कालावधीनंतरच तोडणी',
      why: 'A lot that fails a residue test is rejected whole, and the buyer remembers the village, not the plot.',
      whyMr: 'उर्वरित अंश तपासणीत नापास झालेला संपूर्ण माल परत जातो; खरेदीदार गाव लक्षात ठेवतो.',
      done: lots.length - early.length,
      possible: Math.max(1, lots.length),
      payoff: !lots.length ? 'Nothing picked yet this season'
        : early.length ? `The ${early[0].pickedOn} picking came inside a waiting period, so that lot is held back`
        : 'Every lot cleared its waiting period',
      payoffMr: !lots.length ? 'या हंगामात अजून तोडणी नाही'
        : early.length ? `${early[0].pickedOn} ची तोडणी प्रतीक्षा कालावधीत झाली, म्हणून तो माल थांबवला आहे`
        : 'सर्व मालाने प्रतीक्षा कालावधी पूर्ण केला',
    },
  ];
}

/**
 * Schemes. Each one is surfaced only when something in the plot's own record makes it claimable now,
 * which is the part that is usually missing: a farmer does not need a list of 40 schemes, she needs
 * the one she can act on this week.
 *
 * These are real central and state schemes. The eligibility shown is the headline condition only, and
 * the screen says to confirm at the taluka office before applying — scheme rules change, and getting
 * this wrong wastes a farmer's day.
 */
export const SCHEMES: readonly Omit<Scheme, 'triggeredBy'>[] = [
  {
    id: 'pmksy-drip',
    name: 'Per Drop More Crop (PMKSY micro-irrigation)',
    nameMr: 'प्रति थेंब अधिक पीक (सूक्ष्म सिंचन)',
    what: 'Assistance on drip and sprinkler systems; small and marginal farmers get a higher share.',
    whatMr: 'ठिबक व तुषार संचासाठी अनुदान; अल्प व अत्यल्प भूधारकांना अधिक वाटा.',
    who: 'Farmers installing micro-irrigation, applied through the state horticulture department',
    link: 'https://pmksy.gov.in/microirrigation/',
  },
  {
    id: 'mahadbt-horti',
    name: 'MahaDBT farmer schemes (horticulture)',
    nameMr: 'महाडीबीटी शेतकरी योजना (फलोत्पादन)',
    what: 'One application for state horticulture components, including plastic crates, shade nets and packhouses.',
    whatMr: 'फलोत्पादन घटकांसाठी एकच अर्ज: क्रेट, शेडनेट, पॅकहाऊस.',
    who: 'Maharashtra farmers with a registered 7/12 extract',
    link: 'https://mahadbt.maharashtra.gov.in/Farmer/',
  },
  {
    id: 'pmfby',
    name: 'Pradhan Mantri Fasal Bima Yojana',
    nameMr: 'प्रधानमंत्री पीक विमा योजना',
    what: 'Crop insurance against a notified loss; the premium share for kharif crops is capped for the farmer.',
    whatMr: 'अधिसूचित नुकसानीसाठी पीक विमा; खरीप पिकांसाठी शेतकऱ्याचा हप्ता मर्यादित.',
    who: 'All farmers growing a notified crop in a notified area, by the cut-off date',
    link: 'https://pmfby.gov.in/',
  },
  {
    id: 'soil-health',
    name: 'Soil Health Card',
    nameMr: 'मृदा आरोग्य पत्रिका',
    what: 'A free soil test and a nutrient recommendation for your own plot.',
    whatMr: 'तुमच्या प्लॉटसाठी मोफत माती परीक्षण व खत शिफारस.',
    who: 'Any farmer, through the taluka agriculture office',
    link: 'https://www.soilhealth.dac.gov.in/',
  },
  {
    id: 'enam',
    name: 'e-NAM (National Agriculture Market)',
    nameMr: 'ई-नाम (राष्ट्रीय कृषी बाजार)',
    what: 'Sell into an online auction across linked mandis instead of only the yard you can reach.',
    whatMr: 'जोडलेल्या बाजारांमध्ये ऑनलाइन लिलावाद्वारे विक्री.',
    who: 'Farmers registered at a linked APMC; Lasalgaon and Pimpalgaon Baswant are linked',
    link: 'https://www.enam.gov.in/',
  },
];

/** The schemes worth showing this farmer today, each with the reason from her own record. */
export function schemesFor(state: PlotState, season: Season): Scheme[] {
  const out: Scheme[] = [];
  const by = (id: string, triggeredBy: string) => {
    const s = SCHEMES.find((x) => x.id === id);
    if (s) out.push({ ...s, triggeredBy });
  };
  if (state.plot.irrigation === 'flood') by('pmksy-drip', `This plot is flood irrigated, and ${state.litresSaved < 1000 ? 'has saved little water this season' : 'drip would save more again'}.`);
  if (state.disease > 0.25) by('pmfby', `Disease is on ${Math.round(state.disease * 100)}% of this canopy; a notified loss is what the cover is for.`);
  if (state.plot.history.some((h) => h.note?.includes('blight'))) by('soil-health', 'Last season ended early on this plot — a soil test is the cheapest thing to rule out.');
  const glut = season.wave.find((w) => w.glut);
  if (glut) by('enam', `${glut.crates.toLocaleString('en-IN')} crates come due across the taluka in the week of ${glut.week}; a wider auction is worth more in a glut week.`);
  by('mahadbt-horti', 'One application covers crates, shade net and packhouse components for this season.');
  return out.slice(0, 4);
}

/** The village side: a shared target, never a ranking of named farmers. */
export const villageStanding = (season: Season, village: string) => {
  const mine = season.water.byVillage.find((v) => v.village === village);
  const all = season.water.byVillage;
  const total = all.reduce((a, b) => a + b.savedMl, 0);
  return {
    village,
    savedMl: mine?.savedMl ?? 0,
    plots: mine?.plots ?? 0,
    talukaMl: +total.toFixed(2),
    targetMl: season.water.villageTargetMl,
    share: total > 0 ? +(((mine?.savedMl ?? 0) / total) * 100).toFixed(1) : 0,
  };
};
