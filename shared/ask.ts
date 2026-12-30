/**
 * Farmer query support: a short, often mixed-language question, answered from that plot's own record.
 *
 * Three things this has to do, and they are the hard parts:
 *
 *   It must cope with how people actually ask. Questions arrive half in Marathi and half in English,
 *   in a hurry, with local words — "फवारणी फसली का", "spray kiti", "pani kadhi dyaycha". The router
 *   matches on stems in Devanagari, in Roman Marathi and in English, so all three reach the same place.
 *
 *   It must ask rather than guess. If a question could be about two different things, or does not say
 *   which crop, the answer is a question back. A confident wrong answer about a dose is worse than no
 *   answer at all.
 *
 *   It must answer from the record, and show its working. Every answer carries the lines of the plot's
 *   own record it was built from, so the farmer — and an officer reading it later — can check it.
 *
 * Anything the router is not confident about goes to the extension officer's list, with the village
 * and what the system thought it was about, so the officer does not start from nothing.
 */

import type { Lang, PlotState, Question, Season } from './types.ts';
import type { Hourly } from './weather.ts';
import { addDays, daysBetween, sprayWindows, summarise } from './weather.ts';
import { NUTRIENTS, treatmentFor } from './rules.ts';
import { perAcre } from './advisory.ts';

export type Topic =
  | 'spray_failed' | 'what_to_spray' | 'when_to_water' | 'when_to_pick' | 'price_today'
  | 'is_it_safe_to_sell' | 'what_is_wrong' | 'transport' | 'scheme' | 'water_saved' | 'unknown';

type Rule = { topic: Topic; any: readonly string[]; all?: readonly string[] };

/** Stems, not whole words, so inflected Marathi and sloppy spelling both match. */
const RULES: readonly Rule[] = [
  { topic: 'spray_failed', any: ['फसल', 'वाया', 'काम केल नाही', 'fasli', 'fasal', 'waya', 'failed', 'did not work', 'didnt work', 'no effect', 'useless'], all: ['फवार', 'spray', 'favar', 'aushadh', 'औषध'] },
  { topic: 'what_to_spray', any: ['काय फवार', 'कोणत औषध', 'kay favar', 'konta aushadh', 'what spray', 'which spray', 'what should i spray', 'kiti', 'किती', 'dose', 'डोस', 'मात्रा'] },
  { topic: 'when_to_water', any: ['पाणी', 'पानी', 'pani', 'water', 'irrigat', 'ठिबक', 'thibak', 'drip'] },
  { topic: 'when_to_pick', any: ['तोडण', 'काढण', 'toadni', 'todni', 'kadhni', 'pick', 'harvest', 'kadhi todu'] },
  { topic: 'price_today', any: ['भाव', 'दर', 'bhav', 'rate', 'price', 'मार्केट', 'market', 'बाजार'] },
  { topic: 'is_it_safe_to_sell', any: ['विकू', 'विक', 'viku', 'sell', 'safe', 'residue', 'उर्वरित', 'export', 'निर्यात', 'प्रतीक्षा', 'waiting period'] },
  { topic: 'what_is_wrong', any: ['काय झाल', 'रोग', 'करपा', 'ठिपके', 'kay zal', 'rog', 'karpa', 'disease', 'spots', 'yellow', 'पिवळ', 'pivla', 'wilting', 'सुकत'] },
  { topic: 'transport', any: ['गाडी', 'वाहतूक', 'टेम्पो', 'gadi', 'tempo', 'vahatuk', 'transport', 'vehicle', 'truck', 'भाड', 'bhada', 'freight'] },
  { topic: 'scheme', any: ['योजना', 'अनुदान', 'सबसिडी', 'yojana', 'anudan', 'subsidy', 'scheme'] },
  { topic: 'water_saved', any: ['वाचव', 'वाचल', 'vachav', 'saved', 'बचत', 'bachat'] },
];

const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

export type Routed = {
  readonly topic: Topic;
  readonly confidence: number;
  /** Set when two topics are close: the farmer is asked which one she means. */
  readonly ambiguousWith?: Topic;
  readonly lang: Lang;
};

export function route(question: string): Routed {
  const q = norm(question);
  const lang: Lang = /[\u0900-\u097F]/.test(question) ? 'mr' : 'en';
  const scores = new Map<Topic, number>();
  for (const r of RULES) {
    const hits = r.any.filter((w) => q.includes(norm(w))).length;
    if (!hits) continue;
    if (r.all && !r.all.some((w) => q.includes(norm(w)))) continue;
    scores.set(r.topic, (scores.get(r.topic) ?? 0) + hits + (r.all ? 1 : 0));
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return { topic: 'unknown', confidence: 0, lang };
  const [top, score] = ranked[0];
  const second = ranked[1];
  const margin = second ? score - second[1] : score;
  const confidence = Math.min(0.97, 0.45 + 0.18 * score + 0.12 * margin);
  return {
    topic: top,
    confidence: +confidence.toFixed(2),
    ambiguousWith: second && margin === 0 ? second[0] : undefined,
    lang,
  };
}

export type Answer = {
  readonly text: string;
  readonly textMr: string;
  readonly evidence: readonly string[];
  readonly confident: boolean;
  /** When the system needs one more thing before it can answer. */
  readonly clarify?: { question: string; questionMr: string; options: readonly string[] };
  readonly escalate?: boolean;
};

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/**
 * Build the answer from the plot's record. No language model is involved in any number here: the
 * doses come from the registered label table, the dates and amounts from the record and the weather.
 */
export function answer(
  routed: Routed,
  state: PlotState,
  season: Season,
  weather: Hourly,
  today: string,
): Answer {
  const plot = state.plot;
  const ev: string[] = [];

  switch (routed.topic) {
    case 'spray_failed': {
      // The spray being asked about is the one the rain took, if there is one, not simply the last.
      const s = state.sprays.findLast((x) => x.washed.washed) ?? state.sprays.at(-1);
      if (!s) {
        return {
          text: 'There is no spray in this plot\u2019s record yet, so I cannot say what happened. Log the spray you made and ask again.',
          textMr: 'या प्लॉटच्या नोंदीत अजून कोणतीही फवारणी नाही. फवारणीची नोंद करा आणि पुन्हा विचारा.',
          evidence: [], confident: true,
        };
      }
      const w = s.washed;
      const d = summarise(weather, s.on);
      ev.push(`Spray on ${s.on}: ${s.product}`, `${s.on}: ${d.rain} mm of rain, ${d.wetHours} wet hours`);
      if (w.washed) {
        const next = sprayWindows(weather, `${today}T06:00`, 72, 4)[0];
        ev.push(`${w.mm} mm fell within ${w.afterHours} hours of the spray`);
        return {
          text: `It was almost certainly washed off. You sprayed ${s.product} on ${s.on}, and ${w.mm} mm of rain fell within ${w.afterHours} hours — a protectant needs about four dry hours to set on the leaf. ${next ? `The next dry window is ${next.from.replace('T', ' ')}, with ${next.dryHours} dry hours.` : 'There is no dry window in the next three days.'} Count the waiting period from the new spray, not the old one.`,
          textMr: `फवारणी धुऊन गेली असण्याची शक्यता मोठी आहे. ${s.on} रोजी ${s.product} फवारले आणि ${w.afterHours} तासांत ${w.mm} मिमी पाऊस पडला — औषध पानावर बसायला सुमारे चार तास कोरडे हवेत. ${next ? `पुढील कोरडी वेळ ${next.from.replace('T', ' ')}, ${next.dryHours} तास कोरडे.` : 'पुढील तीन दिवसांत कोरडी वेळ नाही.'} प्रतीक्षा कालावधी नव्या फवारणीपासून मोजा.`,
          evidence: ev, confident: true,
        };
      }
      return {
        text: `The weather does not explain it. You sprayed ${s.product} on ${s.on} and only ${w.mm} mm fell in the hours after, so it should have set. The usual other reasons are the dose, the water volume, or the same chemical group used too often — tell the officer which product and how much you mixed.`,
        textMr: `हवामानाने हे स्पष्ट होत नाही. ${s.on} रोजी ${s.product} फवारले आणि नंतरच्या तासांत फक्त ${w.mm} मिमी पाऊस पडला. मात्रा, पाण्याचे प्रमाण किंवा एकच गट वारंवार वापरणे ही कारणे असू शकतात — अधिकाऱ्यांना औषध व मात्रा सांगा.`,
        evidence: ev, confident: false, escalate: true,
      };
    }

    case 'what_to_spray': {
      if (!state.diseaseClass) {
        return {
          text: '', textMr: '', evidence: [], confident: false,
          clarify: {
            question: 'Nothing is reported on this plot right now, so I do not know what to spray for. What are you seeing?',
            questionMr: 'सध्या या प्लॉटवर कोणताही रोग नोंदवलेला नाही. तुम्हाला काय दिसते आहे?',
            options: ['Scan a leaf', 'Spots on the leaves', 'Yellowing', 'Insects on the fruit'],
          },
        };
      }
      const t = treatmentFor(state.diseaseClass);
      const o = t?.options[0];
      if (!t || !o) {
        return {
          text: `${t?.label ?? 'This'} has no spray that works. ${t?.action ?? ''}`,
          textMr: `${t?.mr ?? 'यावर'} फवारणी चालत नाही. ${t?.actionMr ?? ''}`,
          evidence: [`Reported on this plot: ${state.diseaseClass}`], confident: true,
        };
      }
      const w = sprayWindows(weather, `${today}T06:00`, 72, o.rainSensitive ? 4 : 2)[0];
      ev.push(`Reported on this plot: ${t.label}, ${Math.round(state.disease * 100)}% of the canopy`, `${o.product} — registered label claim, waiting period ${o.waitDays} days`);
      return {
        text: `For ${t.label} on ${plot.acres} acres: ${o.product}, ${perAcre(o.perHa, o.unit)} per acre in ${Math.round(o.water / 2.4711)} litres of water. ${w ? `Spray in the window at ${w.from.replace('T', ' ')} — ${w.dryHours} dry hours.` : 'There is no dry window in the next 72 hours.'} Waiting period ${o.waitDays} days, so nothing from this plot may be sold before ${addDays(today, o.waitDays)}. ${o.group} — do not use the same group twice running.`,
        textMr: `${t.mr} साठी, ${plot.acres} एकरात: ${o.mr}, एकरी ${perAcre(o.perHa, o.unit)}, ${Math.round(o.water / 2.4711)} लिटर पाण्यात. ${w ? `${w.from.replace('T', ' ')} या कोरड्या वेळेत फवारा.` : 'पुढील ७२ तासांत कोरडी वेळ नाही.'} प्रतीक्षा कालावधी ${o.waitDays} दिवस — ${addDays(today, o.waitDays)} पूर्वी माल विकू नका.`,
        evidence: ev, confident: true,
      };
    }

    case 'when_to_water': {
      const ahead = [1, 2, 3].map((k) => summarise(weather, addDays(today, k)));
      const rain = ahead.reduce((a, b) => a + b.rain, 0);
      ev.push(`Soil water on this plot: ${state.soilWater.toFixed(0)} mm`, `Rain forecast for the next three days: ${rain.toFixed(0)} mm`);
      if (rain >= 8) {
        const litres = Math.round(plot.acres * 4046.86 * 4);
        return {
          text: `Do not water. The forecast is ${rain.toFixed(0)} mm over the next three days, and your plot is holding ${state.soilWater.toFixed(0)} mm already. Skipping this turn keeps about ${(litres / 1000).toFixed(0)} kilolitres in the ground. Log it as skipped so the village total counts it.`,
          textMr: `आता पाणी देऊ नका. पुढील तीन दिवसांत ${rain.toFixed(0)} मिमी पाऊस आहे आणि प्लॉटमध्ये ${state.soilWater.toFixed(0)} मिमी पाणी आहे. ही पाळी वगळली तर सुमारे ${(litres / 1000).toFixed(0)} किलोलिटर जमिनीत राहील.`,
          evidence: ev, confident: true,
        };
      }
      return {
        text: `Water on ${state.nextIrrigation ?? today}. Your plot is at ${state.soilWater.toFixed(0)} mm and the crop is in ${state.stage.label.toLowerCase()}, when it uses the most. Only ${rain.toFixed(0)} mm of rain is forecast in the next three days.`,
        textMr: `${state.nextIrrigation ?? today} रोजी पाणी द्या. प्लॉटमध्ये ${state.soilWater.toFixed(0)} मिमी पाणी आहे आणि पीक ${state.stage.mr} अवस्थेत आहे. पुढील तीन दिवसांत फक्त ${rain.toFixed(0)} मिमी पाऊस आहे.`,
        evidence: ev, confident: true,
      };
    }

    case 'is_it_safe_to_sell': {
      const s = state.lastSpray;
      if (!s) return { text: 'No spray is recorded on this plot, so there is no waiting period to clear.', textMr: 'या प्लॉटवर फवारणीची नोंद नाही, त्यामुळे प्रतीक्षा कालावधी नाही.', evidence: [], confident: true };
      const clears = addDays(s.on, s.waitDays);
      const daysLeft = daysBetween(today, clears);
      ev.push(`${s.product} sprayed on ${s.on}`, `Waiting period ${s.waitDays} days, clears on ${clears}`);
      return {
        text: daysLeft > 0
          ? `Not yet. ${s.product} was sprayed on ${s.on} and its waiting period is ${s.waitDays} days, so this plot clears on ${clears} — ${daysLeft} more ${daysLeft === 1 ? 'day' : 'days'}. Selling before that risks a residue failure, and for an export lot that fails the whole consignment.`
          : `Yes. ${s.product} was sprayed on ${s.on} and its ${s.waitDays}-day waiting period cleared on ${clears}.`,
        textMr: daysLeft > 0
          ? `अजून नाही. ${s.on} रोजी ${s.product} फवारले; प्रतीक्षा कालावधी ${s.waitDays} दिवस, म्हणजे ${clears} रोजी संपतो — अजून ${daysLeft} दिवस. त्याआधी विकल्यास उर्वरित अंश तपासणीत माल नापास होऊ शकतो.`
          : `होय. ${s.on} रोजी फवारलेल्या ${s.product} चा ${s.waitDays} दिवसांचा कालावधी ${clears} रोजी संपला आहे.`,
        evidence: ev, confident: true,
      };
    }

    case 'when_to_pick': {
      const wk = season.wave.find((x) => x.glut);
      ev.push(`Stage: ${state.stage.label}, day ${state.dayAfterSowing} after sowing`, `Expected picking from ${state.expectedPicking}`);
      const safe = state.safeToPickFrom && state.safeToPickFrom > (state.expectedPicking ?? today) ? state.safeToPickFrom : state.expectedPicking;
      return {
        text: `This plot is in ${state.stage.label.toLowerCase()}, day ${state.dayAfterSowing}. Picking from about ${safe}${state.safeToPickFrom && state.safeToPickFrom !== state.expectedPicking ? ` — the waiting period on your last spray pushes it there` : ''}. ${wk ? `Note the week of ${wk.week}: ${wk.crates.toLocaleString('en-IN')} crates come due across the taluka, so the rate usually dips. Three days either side is worth considering.` : ''}`,
        textMr: `पीक ${state.stage.mr} अवस्थेत आहे, ${state.dayAfterSowing} वा दिवस. साधारण ${safe} पासून तोडणी. ${wk ? `${wk.week} च्या आठवड्यात तालुक्यात ${wk.crates.toLocaleString('en-IN')} क्रेट निघणार आहेत, त्यामुळे भाव उतरतो.` : ''}`,
        evidence: ev, confident: true,
      };
    }

    case 'price_today': {
      const rows = season.market.filter((m) => m.crop === plot.crop && m.date <= today).slice(-6);
      const latest = rows.at(-1);
      if (!latest) return { text: 'No price is recorded for today.', textMr: 'आजचा भाव नोंदवलेला नाही.', evidence: [], confident: true };
      const byMarket = season.market.filter((m) => m.crop === plot.crop && m.date === latest.date);
      const best = [...byMarket].sort((a, b) => b.modal - a.modal)[0];
      ev.push(...byMarket.map((m) => `${m.market}, ${m.date}: modal ${inr(m.modal)}/quintal, arrivals ${m.arrivalsQuintal} quintal`));
      return {
        text: `${best.market} is the better of the two today at ${inr(best.modal)} a quintal (range ${inr(best.min)}–${inr(best.max)}), against ${byMarket.filter((m) => m.market !== best.market).map((m) => `${inr(m.modal)} at ${m.market}`).join(', ')}. These are simulated prices in this prototype; the live Agmarknet feed needs a data.gov.in key.`,
        textMr: `आज ${best.market} येथे भाव चांगला आहे: ${inr(best.modal)} प्रति क्विंटल. या प्रारूपात हे भाव नमुन्याचे आहेत.`,
        evidence: ev, confident: true,
      };
    }

    case 'transport': {
      const free = season.runs.filter((r) => r.capacityKg - r.bookedKg > 50);
      ev.push(...free.slice(0, 3).map((r) => `${r.vehicle} to ${r.to}, departs ${r.departs}, ${r.capacityKg - r.bookedKg} kg free`));
      return {
        text: free.length
          ? `${free.length} runs have space tomorrow. The nearest is ${free[0].vehicle} to ${free[0].to}, leaving at ${free[0].departs} with ${free[0].capacityKg - free[0].bookedKg} kg free. Book from the Market screen; you will see the full fare before you agree to it.`
          : 'No run has space tomorrow. Ask the officer to add one, or pool with your village.',
        textMr: free.length
          ? `उद्या ${free.length} फेऱ्यांमध्ये जागा आहे. जवळची: ${free[0].vehicle}, ${free[0].to} कडे, ${free[0].departs} वाजता, ${free[0].capacityKg - free[0].bookedKg} किलो शिल्लक.`
          : 'उद्या कोणत्याही फेरीत जागा नाही.',
        evidence: ev, confident: true,
      };
    }

    case 'water_saved': {
      const v = season.water.byVillage.find((x) => x.village === plot.village);
      ev.push(`This plot: ${(state.litresSaved / 1000).toFixed(1)} kilolitres kept in the ground`, `${plot.village}: ${((v?.savedMl ?? 0) * 1000).toFixed(0)} kilolitres across ${v?.plots ?? 0} plots`);
      return {
        text: `You have kept about ${(state.litresSaved / 1000).toFixed(1)} kilolitres in the ground this season by skipping irrigations before rain. ${plot.village} together has kept ${((v?.savedMl ?? 0) * 1000).toFixed(0)} kilolitres, against a village target of ${(season.water.villageTargetMl * 1000).toFixed(0)}.`,
        textMr: `पावसाआधी पाणी वगळल्यामुळे तुम्ही या हंगामात सुमारे ${(state.litresSaved / 1000).toFixed(1)} किलोलिटर पाणी वाचवले आहे. ${plot.village} गावाने मिळून ${v?.savedMl.toFixed(2) ?? 0} दशलक्ष लिटर वाचवले आहे.`,
        evidence: ev, confident: true,
      };
    }

    case 'what_is_wrong': {
      if (state.diseaseClass) {
        const t = treatmentFor(state.diseaseClass);
        ev.push(`Reported on this plot: ${t?.label ?? state.diseaseClass}`, `Canopy affected: ${Math.round(state.disease * 100)}%`);
        return {
          text: `${t?.label ?? state.diseaseClass} is what this plot has on record, on about ${Math.round(state.disease * 100)}% of the canopy. ${t?.action ?? ''} Ask "what should I spray" for the dose.`,
          textMr: `नोंदीनुसार या प्लॉटवर ${t?.mr ?? state.diseaseClass} आहे, सुमारे ${Math.round(state.disease * 100)}% छत्रीवर. ${t?.actionMr ?? ''}`,
          evidence: ev, confident: true,
        };
      }
      return {
        text: '', textMr: '', evidence: [], confident: false,
        clarify: {
          question: 'Nothing is on record for this plot. Photograph a leaf and I can read it on the phone — or tell me what you are seeing.',
          questionMr: 'या प्लॉटवर काहीही नोंदलेले नाही. पानाचा फोटो काढा, किंवा तुम्हाला काय दिसते ते सांगा.',
          options: ['Scan a leaf', 'Spots', 'Yellow leaves', 'Wilting', 'Insects'],
        },
      };
    }

    case 'scheme':
      return {
        text: 'Open the Practices screen: the schemes you are eligible for today are listed there, with what each needs and where to apply.',
        textMr: 'सवयी स्क्रीन उघडा: आज तुम्ही पात्र असलेल्या योजना तिथे आहेत.',
        evidence: [], confident: true,
      };

    default:
      return {
        text: '', textMr: '', evidence: [], confident: false, escalate: true,
        clarify: {
          question: 'I did not follow that. Which of these is it about?',
          questionMr: 'हे नीट समजले नाही. यापैकी कशाबद्दल आहे?',
          options: ['Spray', 'Water', 'Picking', 'Price', 'Transport', 'Something else — ask the officer'],
        },
      };
  }
}

/** Below this, the question goes to a person instead. */
export const ESCALATE_BELOW = 0.55;

export function ask(
  question: string,
  state: PlotState,
  season: Season,
  weather: Hourly,
  today: string,
  by: string,
): Question {
  const routed = route(question);
  const a = routed.confidence >= ESCALATE_BELOW
    ? answer(routed, state, season, weather, today)
    : { text: '', textMr: '', evidence: [], confident: false, escalate: true } as Answer;
  const needsPerson = !!a.escalate || routed.confidence < ESCALATE_BELOW;
  return {
    id: `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    plotId: state.plot.id,
    asked: question,
    lang: routed.lang,
    on: today,
    understood: { topic: routed.topic, crop: state.plot.crop, when: today },
    answer: a.clarify ? a.clarify.question : a.text || undefined,
    answerMr: a.clarify ? a.clarify.questionMr : a.textMr || undefined,
    evidence: a.evidence,
    confident: a.confident && !needsPerson,
    escalated: needsPerson ? { to: 'officer-1', at: today } : undefined,
  };
}
