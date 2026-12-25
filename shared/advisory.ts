/**
 * Turning what the record and the weather know into one thing to do today, for one plot.
 *
 * Two rules hold everywhere in this file:
 *   A detection always ends in an action with a dose and a time window, never a label alone.
 *   Every product, dose and waiting period is read from shared/rules.ts, which is the government's
 *   registered label list. Nothing here invents a number, and no model is allowed to.
 */

import type { Advisory, PlotState, Season } from './types.ts';
import type { Hourly } from './weather.ts';
import { addDays, daysBetween, sprayWindows, summarise } from './weather.ts';
import { NUTRIENTS, treatmentFor } from './rules.ts';
import { distanceKm , cellCentre } from './geo.ts';
import type { SpreadRun } from './spread.ts';

const id = (plotId: string, key: string, on: string) => `adv-${plotId}-${key}-${on}`;

const when = (iso: string): string => {
  const d = new Date(`${iso}:00`);
  return `${String(d.getHours()).padStart(2, '0')}:00 on ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
};

const whenMr = (iso: string): string => {
  const d = new Date(`${iso}:00`);
  return `${d.toLocaleDateString('mr-IN', { day: 'numeric', month: 'short' })} रोजी ${String(d.getHours()).padStart(2, '0')}:00 वाजता`;
};

/** Per-acre dose from the per-hectare label claim, rounded to something a farmer can measure. */
export const perAcre = (perHa: number, unit: 'g' | 'ml'): string => {
  const v = perHa / 2.4711;
  if (unit === 'g' && v >= 1000) return `${(v / 1000).toFixed(2).replace(/0$/, '')} kg`;
  if (unit === 'ml' && v >= 1000) return `${(v / 1000).toFixed(2).replace(/0$/, '')} litre`;
  return `${Math.round(v)} ${unit}`;
};

export function advisoriesFor(
  state: PlotState,
  season: Season,
  weather: Hourly,
  today: string,
  spread?: SpreadRun,
): Advisory[] {
  const out: Advisory[] = [];
  const plot = state.plot;
  const nowIso = `${today}T06:00`;

  // 1. A disease the plot is actually carrying: product, dose, window, waiting period.
  if (state.diseaseClass && state.disease > 0.05) {
    const t = treatmentFor(state.diseaseClass);
    if (t) {
      const option = t.options[0];
      const windows = sprayWindows(weather, nowIso, 72, option?.rainSensitive ? 4 : 2);
      const w = windows[0];
      const clash = option && state.expectedPicking
        ? daysBetween(addDays(today, option.waitDays), state.expectedPicking) < 0
        : false;
      out.push({
        id: id(plot.id, 'disease', today),
        plotId: plot.id,
        on: today,
        urgency: t.urgencyDays <= 1 ? 'now' : 'soon',
        from: 'scan',
        title: `${t.label} — ${Math.round(state.disease * 100)}% of the canopy`,
        titleMr: `${t.mr} — छत्रीच्या ${Math.round(state.disease * 100)}% भागावर`,
        body: option
          ? [
              `${t.action}`,
              `Spray ${option.product}, ${perAcre(option.perHa, option.unit)} per acre in ${Math.round(option.water / 2.4711)} litres of water.`,
              w ? `The next dry window is ${when(w.from)} — ${w.dryHours} dry hours, wind ${w.windKph.toFixed(0)} kph.` : 'No dry window in the next 72 hours; the forecast is wet throughout.',
              `Waiting period ${option.waitDays} days: nothing picked from this plot may be sold before ${addDays(today, option.waitDays)}.`,
              clash ? `That pushes past your expected picking on ${state.expectedPicking}. Pick first, then spray, or choose a shorter waiting period.` : '',
              `${option.group}. Do not use the same group twice running.`,
            ].filter(Boolean).join(' ')
          : t.action,
        bodyMr: option
          ? [
              t.actionMr,
              `${option.mr}, एकरी ${perAcre(option.perHa, option.unit)}, ${Math.round(option.water / 2.4711)} लिटर पाण्यात.`,
              w ? `पुढील कोरडी वेळ: ${whenMr(w.from)} — ${w.dryHours} तास कोरडे.` : 'पुढील ७२ तासांत कोरडी वेळ नाही.',
              `प्रतीक्षा कालावधी ${option.waitDays} दिवस: ${addDays(today, option.waitDays)} पूर्वी माल विकू नका.`,
            ].filter(Boolean).join(' ')
          : t.actionMr,
        window: w ? { from: w.from, to: w.to } : undefined,
      });
    }
  }

  // 2. A spray that was washed off before it could work: the plot's own record explains it.
  if (state.lastSpray) {
    const since = daysBetween(state.lastSpray.on, today);
    if (since >= 0 && since <= 4) {
      const d = summarise(weather, state.lastSpray.on);
      if (d.rain > 4) {
        out.push({
          id: id(plot.id, 'washed', today),
          plotId: plot.id, on: today, urgency: 'now', from: 'weather',
          title: `The ${state.lastSpray.on} spray was probably washed off`,
          titleMr: `${state.lastSpray.on} ची फवारणी बहुधा धुऊन गेली`,
          body: `${d.rain} mm of rain fell on ${state.lastSpray.on}, the same day as the ${state.lastSpray.product} spray. A protectant needs about four dry hours to set on the leaf. Spray again in the next dry window, and count the waiting period from the new spray.`,
          bodyMr: `${state.lastSpray.on} रोजी ${d.rain} मिमी पाऊस पडला, त्याच दिवशी फवारणी झाली. औषध पानावर बसायला सुमारे चार तास कोरडे हवेत. पुढील कोरड्या वेळेत पुन्हा फवारा; प्रतीक्षा कालावधी नव्या फवारणीपासून मोजा.`,
        });
      }
    }
  }

  // 3. Irrigation that the forecast makes pointless. This is the practice the water layer counts.
  const ahead = [1, 2].map((k) => summarise(weather, addDays(today, k)));
  const rainComing = ahead.reduce((a, b) => a + b.rain, 0);
  if (rainComing >= 8 && state.soilWater > 25) {
    const litres = Math.round(state.plot.acres * 4046.86 * 4);
    out.push({
      id: id(plot.id, 'water', today),
      plotId: plot.id, on: today, urgency: 'soon', from: 'water',
      title: `Skip this irrigation — ${rainComing.toFixed(0)} mm of rain in the next two days`,
      titleMr: `हे पाणी देऊ नका — दोन दिवसांत ${rainComing.toFixed(0)} मिमी पाऊस`,
      body: `Your plot is holding ${state.soilWater.toFixed(0)} mm. Skipping one turn keeps about ${(litres / 1000).toFixed(0)} kilolitres in the ground and saves the pumping. Log it as skipped so the village total counts it.`,
      bodyMr: `तुमच्या प्लॉटमध्ये ${state.soilWater.toFixed(0)} मिमी पाणी आहे. एक पाळी वगळली तर सुमारे ${(litres / 1000).toFixed(0)} किलोलिटर जमिनीत राहील. 'वगळले' अशी नोंद करा म्हणजे गावाच्या हिशेबात येईल.`,
    });
  }

  // 4. A neighbour's outbreak heading this way. The farmer is warned before anything is on her leaves.
  if (spread) {
    const mine = spread.exposures.find((e) => distanceKm(e.at, plot.at) <= 2.2);
    const sourceKm = mine ? Math.max(2, Math.round(distanceKm(cellCentre(mine.from), plot.at))) : 0;
    if (mine && mine.score >= 0.25 && !state.diseaseClass) {
      const t = treatmentFor(plot.crop === 'tomato' ? 'tomato_late_blight' : 'grape_leaf_blight');
      const option = t?.options.find((o) => o.rainSensitive) ?? t?.options[0];
      const w = sprayWindows(weather, nowIso, 48, 4)[0];
      out.push({
        id: id(plot.id, 'radar', today),
        plotId: plot.id, on: today, urgency: 'soon', from: 'radar',
        title: 'Blight reported upwind — protect before it arrives',
        titleMr: 'वाऱ्याच्या दिशेने करपा आढळला — येण्याआधी संरक्षण करा',
        body: option
          ? `Plots about ${sourceKm} km upwind of you reported it, and the wind over the next ${spread.hours} hours blows this way. A protectant spray now costs far less than a cure later: ${option.product}, ${perAcre(option.perHa, option.unit)} per acre${w ? `, in the window at ${when(w.from)}` : ''}. Waiting period ${option.waitDays} days.`
          : 'Plots upwind of you reported disease; check your own leaves today.',
        bodyMr: option
          ? `सुमारे ${sourceKm} किमी वरच्या बाजूला करपा नोंदवला गेला आहे आणि वारा इकडे आहे. आताच संरक्षक फवारणी स्वस्त पडते: ${option.mr}, एकरी ${perAcre(option.perHa, option.unit)}. प्रतीक्षा कालावधी ${option.waitDays} दिवस.`
          : 'वरच्या बाजूच्या प्लॉटवर रोग आढळला; आज आपली पाने तपासा.',
        window: w ? { from: w.from, to: w.to } : undefined,
      });
    }
  }

  // 5. The week the whole village picks: move a few days, or pool.
  const wk = season.wave.find((x) => x.glut);
  if (wk && state.expectedPicking && state.expectedPicking >= wk.week && state.expectedPicking < addDays(wk.week, 7)) {
    const price = season.market.filter((m) => m.crop === plot.crop).at(-1);
    out.push({
      id: id(plot.id, 'wave', today),
      plotId: plot.id, on: today, urgency: 'watch', from: 'market',
      title: `${wk.crates.toLocaleString('en-IN')} crates come due across the taluka in the week of ${wk.week}`,
      titleMr: `${wk.week} च्या आठवड्यात संपूर्ण तालुक्यात ${wk.crates.toLocaleString('en-IN')} क्रेट निघणार`,
      body: `Yours is one of them. ${price ? `The modal rate at ${price.market} is ₹${price.modal}/quintal today. ` : ''}Moving your picking three days either way, or pooling with ${wk.byVillage[0]?.village}, usually beats arriving with everyone else.`,
      bodyMr: `तुमचा माल त्यातलाच आहे. तोडणी तीन दिवस मागे-पुढे करा, किंवा ${wk.byVillage[0]?.village} सोबत एकत्र पाठवा.`,
    });
  }

  // 6. A visible deficiency worth checking. Said as a prompt to look, never as a soil test.
  if (state.stage.key === 'fruiting' && state.plot.irrigation === 'flood') {
    const n = NUTRIENTS[3];
    out.push({
      id: id(plot.id, 'nutrient', today),
      plotId: plot.id, on: today, urgency: 'watch', from: 'stage',
      title: 'Watch for blossom end rot while the fruit fills',
      titleMr: 'फळ भरताना फळाचे टोक सडण्याकडे लक्ष द्या',
      body: `${n.looksLike} ${n.correction} (${n.perAcre}.) This is what to look for, not a soil test — a soil test is the only way to be sure.`,
      bodyMr: `${n.looksLikeMr} ${n.correctionMr} ही फक्त बघण्याची खूण आहे, माती परीक्षण नाही.`,
    });
  }

  return out;
}

/** The single line a farmer sees first: the most urgent thing, or that there is nothing urgent. */
export const todayLine = (list: readonly Advisory[]): Advisory | undefined =>
  [...list].sort((a, b) => rank(a.urgency) - rank(b.urgency))[0];

const rank = (u: Advisory['urgency']): number => (u === 'now' ? 0 : u === 'soon' ? 1 : 2);
