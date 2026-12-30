/** The officer's first screen: what needs doing today, then the shape of the season. */

import { useMemo } from 'react';
import {
  ArrowRight, Bug, CloudSun, Droplets, MessageSquareText, PackageCheck, Radar, Truck, Wheat, type LucideIcon,
} from 'lucide-react';
import { CLASS_LABELS } from '../../../shared/rules.ts';
import { addDays, sprayWindows, summarise } from '../../../shared/weather.ts';
import { LEVEL, TalukaMap } from '../ui/TalukaMap.tsx';
import {
  downwindVillages, freeKg, lotsOf, questionsOf, reportsByClass, waitingQuestions, type ReadyDhaga,
} from '../shell/insights.ts';
import type { PageId } from '../shell/routes.ts';
import { BarList, Box, Columns, Kpi, fmtDay, fmtTime, num } from '../shell/ui.tsx';

type Todo = { icon: LucideIcon; tone: 'bad' | 'warn' | 'info'; title: string; detail: string; to: PageId };

export function Overview({ d, go }: { d: ReadyDhaga; go: (p: PageId) => void }) {
  const s = d.season;
  const outbreaks = s.cells.filter((c) => c.level === 'outbreak');
  const warning = s.cells.filter((c) => c.level === 'warning').length;
  const waiting = useMemo(() => waitingQuestions(questionsOf(d.events, d.world)), [d.events, d.world]);
  const downwind = downwindVillages(d.spread);
  const glut = s.wave.find((w) => w.glut);
  const due = s.wave.slice(0, 2).reduce((a, w) => a + w.crates, 0);
  const target = s.water.villageTargetMl * s.water.byVillage.length;
  const short = Math.round(lotsOf(d).reduce((a, l) => a + Math.max(0, l.lostKg), 0));
  const dry = sprayWindows(d.weather, `${d.day}T05:00`, 72, 4)[0];

  const todo: Todo[] = outbreaks.slice(0, 2).map((c) => ({
    icon: Bug, tone: 'bad', title: `Outbreak near ${c.village}`, detail: `${c.reports} of ${c.plots} plots in the cell are reporting`, to: 'radar',
  }));
  if (downwind.length) {
    const then = downwind.slice(1, 3).map((v) => v.village).join(' and ');
    todo.push({ icon: Radar, tone: 'warn', title: `${downwind[0].village} is most exposed downwind`, detail: then ? `Then ${then}, over the next 72 hours` : 'Over the next 72 hours', to: 'warnings' });
  }
  if (waiting.length) todo.push({ icon: MessageSquareText, tone: 'warn', title: `${waiting.length} farmer questions waiting`, detail: 'The app was not sure enough to answer them', to: 'questions' });
  if (glut) todo.push({ icon: Wheat, tone: 'warn', title: `Glut in the week of ${fmtDay(glut.week)}`, detail: `${num(glut.crates)} crates come due`, to: 'wave' });
  if (short > 0) todo.push({ icon: PackageCheck, tone: 'warn', title: `${short} kg short on the way to market`, detail: 'See which leg lost it', to: 'lots' });
  todo.push({
    icon: CloudSun, tone: 'info', to: 'weather',
    title: dry ? `Next spray window: ${fmtDay(dry.from)}, ${fmtTime(dry.from)}` : 'No spray window in 72 hours',
    detail: dry ? `${dry.dryHours} dry hours, wind ${dry.windKph.toFixed(0)} kph` : 'Anything sprayed now is likely to wash off',
  });

  const rain = Array.from({ length: 21 }, (_, i) => {
    const date = addDays(d.day, i - 13);
    const mm = summarise(d.weather, date).rain;
    const ahead = date > d.day;
    return { key: date, value: mm, tone: ahead ? ('soft' as const) : undefined, tip: `${fmtDay(date)}: ${mm.toFixed(1)} mm${ahead ? ' ahead' : ''}` };
  });
  const harvest = s.wave.map((w) => ({
    key: w.week, value: w.crates, tone: w.glut ? ('bad' as const) : undefined,
    tip: `Week of ${fmtDay(w.week)}: ${num(w.crates)} crates${w.glut ? ' (glut)' : ''}`,
  }));
  const classes = reportsByClass(d.events, d.day).slice(0, 5).map(([cls, value]) => ({ label: CLASS_LABELS[cls]?.en ?? cls, value }));

  return (
    <>
      <div className="grid g-kpi">
        <Kpi icon={Radar} label="Outbreak cells" value={outbreaks.length} note={`${warning} more on warning`} tone={outbreaks.length ? 'bad' : undefined} onClick={() => go('radar')} />
        <Kpi icon={MessageSquareText} label="Questions" value={waiting.length} note="waiting for you" tone={waiting.length ? 'warn' : undefined} onClick={() => go('questions')} />
        <Kpi icon={Wheat} label="Crates due" value={num(due)} note="this week and next" onClick={() => go('wave')} />
        <Kpi icon={Truck} label="Free space" value={`${num(freeKg(s))} kg`} note={`on ${s.runs.length} pooled runs`} onClick={() => go('runs')} />
        <Kpi icon={Droplets} label="Water kept" value={`${s.water.savedMl.toFixed(2)} ML`} note={`${Math.round((s.water.savedMl / Math.max(0.001, target)) * 100)}% of the taluka target`} onClick={() => go('water')} />
      </div>

      <div className="grid g-main">
        <Box title="Pest radar" sub="2 km cells; hatching shows where it can travel in 72 hours" end={<button className="link" onClick={() => go('radar')}>Open map <ArrowRight size={14} /></button>}>
          <div className="minimap">
            <TalukaMap geo={d.geo} season={s} spread={d.spread} layer="radar" showWind={false} hour={18} compact />
          </div>
          <div className="key">
            {(['clear', 'watch', 'warning', 'outbreak'] as const).map((l) => <span key={l}><i style={{ background: LEVEL[l] }} />{l}</span>)}
          </div>
        </Box>
        <Box title="Needs attention" sub={`As of ${fmtDay(d.day, true)}`}>
          {todo.map((t) => (
            <button className="todo" key={t.title} onClick={() => go(t.to)}>
              <span className={`todo-icon ${t.tone}`}><t.icon size={16} /></span>
              <span className="todo-text"><strong>{t.title}</strong><small>{t.detail}</small></span>
              <ArrowRight size={15} />
            </button>
          ))}
        </Box>
      </div>

      <div className="grid g-3">
        <Box title="Rain" sub="Millimetres a day; lighter columns are ahead of today">
          <Columns data={rain} format={(v) => `${v.toFixed(0)} mm`} floor={5} />
          <div className="axis"><span>{fmtDay(rain[0].key)}</span><span>{fmtDay(rain[rain.length - 1].key)}</span></div>
        </Box>
        <Box title="Harvest by week" sub={glut ? 'Crates coming due; red marks a glut week' : 'Crates coming due'}>
          <Columns data={harvest} format={num} />
          {harvest.length > 0 && <div className="axis"><span>{fmtDay(harvest[0].key)}</span><span>{fmtDay(harvest[harvest.length - 1].key)}</span></div>}
        </Box>
        <Box title="Disease reports" sub="Last 14 days, by what was found">
          {classes.length ? <BarList rows={classes} /> : <p className="empty">No reports in the last fortnight.</p>}
        </Box>
      </div>
    </>
  );
}
