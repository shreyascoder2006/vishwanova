/** Running the season: when to spray, what the yards are paying, and where each lot has got to. */

import { useMemo, useState } from 'react';
import { Download, PackageCheck, Scale, ShieldAlert } from 'lucide-react';
import type { MarketDay } from '../../../shared/types.ts';
import { RATE_CARDS } from '../../../shared/patti.ts';
import { addDays, hourAt, indexOfDay, infectionPressure, sprayWindows, summarise } from '../../../shared/weather.ts';
import { downloadCsv, lotsOf, type ReadyDhaga } from '../shell/insights.ts';
import { Box, Columns, Kpi, Line, Seg, Tag, fmtDay, fmtTime, fmtWeekday, num } from '../shell/ui.tsx';

/* ---------------------------------------------------------------- weather */

const Pressure = ({ value }: { value: number }) => {
  const tone = value >= 0.55 ? 'bad' : value >= 0.25 ? 'warn' : 'ok';
  return (
    <div className="pressure">
      <div className="meter"><i className={tone} style={{ width: `${Math.max(4, value * 100)}%` }} /></div>
      <span>{tone === 'bad' ? 'High' : tone === 'warn' ? 'Medium' : 'Low'}</span>
    </div>
  );
};

export function Weather({ d }: { d: ReadyDhaga }) {
  const windows = sprayWindows(d.weather, `${d.day}T05:00`, 72, 4);
  const days = Array.from({ length: 7 }, (_, i) => summarise(d.weather, addDays(d.day, i)));
  const first = indexOfDay(d.weather, d.day);
  const hours = Array.from({ length: 48 }, (_, i) => hourAt(d.weather, first + i));
  const source = d.forecastLive ? 'Live Open-Meteo forecast' : 'Recorded Open-Meteo weather; no live forecast is connected';

  return (
    <>
      <Box title="Spray windows, next 72 hours" sub="Morning or late afternoon, wind 15 kph or less, and at least 4 dry hours after" end={<Tag tone="info">{d.forecastLive ? 'Live' : 'Recorded'}</Tag>}>
        {windows.length ? (
          <div className="windows">
            {windows.slice(0, 6).map((w) => (
              <div className="window" key={w.from}>
                <div className="window-top"><strong>{fmtWeekday(w.from)} {fmtDay(w.from)}</strong><Tag tone={w.quality === 'good' ? 'ok' : 'warn'}>{w.quality}</Tag></div>
                <div className="window-time">{w.from === w.to ? fmtTime(w.from) : `${fmtTime(w.from)} – ${fmtTime(w.to)}`}</div>
                <small>{w.dryHours} dry hours · wind {w.windKph.toFixed(0)} kph</small>
              </div>
            ))}
          </div>
        ) : <p className="empty">No window in the next three days. Anything sprayed now is likely to wash off.</p>}
      </Box>

      <Box title="Next 48 hours" sub="Rain each hour in mm. The strip underneath is blue while leaves are wet.">
        <Columns
          data={hours.map((h) => ({
            key: h.iso, value: h.rain,
            tip: `${fmtDay(h.iso)} ${fmtTime(h.iso)}: ${h.rain.toFixed(1)} mm, ${h.temp.toFixed(0)}°C, ${h.rh.toFixed(0)}% humidity, wind ${h.wind.toFixed(0)} kph`,
          }))}
          floor={2} format={(v) => `${v.toFixed(1)} mm`}
        />
        <div className="wet" aria-hidden>{hours.map((h) => <i key={h.iso} data-on={h.leafWet} />)}</div>
        <div className="axis"><span>{fmtDay(d.day)}, 00:00</span><span>{fmtDay(addDays(d.day, 1))}, 00:00</span><span>{fmtDay(addDays(d.day, 1))}, 23:00</span></div>
      </Box>

      <Box title="Seven days" sub={source}>
        <div className="scroll-x">
          <table className="tbl">
            <thead>
              <tr><th>Day</th><th className="r">Rain</th><th className="r">Temperature</th><th className="r">Humidity</th><th className="r">Wet hours</th><th className="r">Wind</th><th>Tomato disease pressure</th><th>Grape disease pressure</th></tr>
            </thead>
            <tbody>
              {days.map((day) => (
                <tr key={day.date}>
                  <td><strong>{fmtWeekday(day.date)}</strong> {fmtDay(day.date)}</td>
                  <td className="r">{day.rain.toFixed(1)} mm</td>
                  <td className="r">{day.tmin.toFixed(0)}–{day.tmax.toFixed(0)}°C</td>
                  <td className="r">{day.rhMax.toFixed(0)}%</td>
                  <td className="r">{day.wetHours}</td>
                  <td className="r">{day.windMax.toFixed(0)} kph</td>
                  <td><Pressure value={infectionPressure(day, 'tomato')} /></td>
                  <td><Pressure value={infectionPressure(day, 'grape')} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="foot">Disease pressure is a rules-based estimate from wet hours, temperature and rain. It has not been checked against field data.</p>
      </Box>
    </>
  );
}

/* ---------------------------------------------------------------- mandi rates */

export function Market({ d }: { d: ReadyDhaga }) {
  const series = new Map<string, MarketDay[]>();
  for (const m of d.season.market) {
    const key = `${m.market}|${m.crop}`;
    series.set(key, [...(series.get(key) ?? []), m]);
  }

  return (
    <>
      <div className="grid g-3">
        {[...series.entries()].map(([key, rows]) => {
          const at = Math.max(0, rows.findIndex((r) => r.date === d.day));
          const today = rows[at];
          const before = rows[at - 7];
          const change = before ? ((today.modal - before.modal) / before.modal) * 100 : 0;
          return (
            <Box key={key} title={today.market} sub={today.crop === 'tomato' ? 'Tomato' : 'Grape'} end={<Tag tone="info">Simulated</Tag>}>
              <div className="price">₹{num(today.modal)}<span>per quintal</span></div>
              <div className="price-sub">
                <Tag tone={change >= 0 ? 'ok' : 'bad'}>{change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(0)}% in 7 days</Tag>
                <span>₹{num(today.min)} – ₹{num(today.max)} today</span>
              </div>
              <Line
                split={at}
                points={rows.map((r) => ({ value: r.modal, tip: `${fmtDay(r.date)}: ₹${num(r.modal)}${r.date > d.day ? ' projected' : ''}` }))}
              />
              <div className="axis"><span>{fmtDay(rows[0].date)}</span><span>{fmtDay(rows[rows.length - 1].date)}</span></div>
              <div className="kv"><span className="k">Arrivals today</span><span className="v">{num(today.arrivalsQuintal)} q</span></div>
            </Box>
          );
        })}
      </div>

      <Box title="Agreed yard charges" sub="The farmer's app checks every sale slip against these">
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr><th>Market yard</th><th className="r">Commission</th><th className="r">Hamali / crate</th><th className="r">Weighment / crate</th><th className="r">Cartage / crate</th><th>Source</th></tr></thead>
            <tbody>
              {RATE_CARDS.map((c) => (
                <tr key={c.market}>
                  <td><strong>{c.market}</strong></td>
                  <td className="r">{c.commissionPct}%</td>
                  <td className="r">₹{c.hamaliPerCrate}</td>
                  <td className="r">₹{c.weighmentPerCrate}</td>
                  <td className="r">₹{c.cartagePerCrate}</td>
                  <td className="soft">{c.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="foot">Rates on this page are simulated. Live Agmarknet prices need a data.gov.in key.</p>
      </Box>
    </>
  );
}

/* ---------------------------------------------------------------- lots */

type Filter = 'all' | 'moving' | 'short' | 'blocked';

export function Lots({ d }: { d: ReadyDhaga }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => lotsOf(d), [d.season, d.world, d.day]);

  const is: Record<Filter, (l: (typeof rows)[number]) => boolean> = {
    all: () => true,
    moving: (l) => l.moving,
    short: (l) => l.lostKg > 0,
    blocked: (l) => !l.residue.ok,
  };
  const shown = rows.filter(is[filter]);
  const lot = shown.find((l) => l.id === open) ?? shown[0];
  const count = (f: Filter) => rows.filter(is[f]).length;

  const exportCsv = () => downloadCsv(`dhaga-lots-${d.day}.csv`, [
    ['Lot', 'Village', 'Crop', 'Picked', 'Grade', 'Kg', 'Crates', 'Residue', 'Where', 'Kg short'],
    ...shown.map((l) => [l.code, l.village, l.crop, l.pickedOn, l.grade, l.kg, l.crates, l.residue.ok ? 'clear' : 'waiting period', l.where, l.lostKg]),
  ]);

  return (
    <>
      <div className="grid g-4">
        <Kpi icon={PackageCheck} label="Lots picked" value={rows.length} note="so far this season" />
        <Kpi icon={Scale} label="Picked weight" value={`${num(rows.reduce((a, l) => a + l.kg, 0))} kg`} note="weighed at the farm gate" />
        <Kpi icon={Scale} label="Short in transit" value={`${num(Math.round(rows.reduce((a, l) => a + Math.max(0, l.lostKg), 0)))} kg`} note={`across ${count('short')} ${count('short') === 1 ? 'lot' : 'lots'}`} tone={count('short') ? 'warn' : undefined} />
        <Kpi icon={ShieldAlert} label="Waiting period" value={count('blocked')} note="lots not yet safe to sell" tone={count('blocked') ? 'bad' : undefined} />
      </div>

      <div className="grid g-main">
        <Box
          title="Lots"
          end={(
            <div className="tools">
              <Seg<Filter>
                label="Filter lots" value={filter} onChange={setFilter}
                options={[
                  { id: 'all', name: `All ${count('all')}` }, { id: 'moving', name: `Moving ${count('moving')}` },
                  { id: 'short', name: `Short ${count('short')}` }, { id: 'blocked', name: `Waiting ${count('blocked')}` },
                ]}
              />
              <button className="btn" onClick={exportCsv} disabled={!shown.length}><Download size={14} />CSV</button>
            </div>
          )}
        >
          <div className="scroll-x tall">
            <table className="tbl">
              <thead><tr><th>Lot</th><th>Village</th><th>Crop</th><th>Picked</th><th className="r">Weight</th><th>Residue</th><th>Where</th></tr></thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.id} data-click aria-selected={l.id === lot?.id} tabIndex={0} onClick={() => setOpen(l.id)} onKeyDown={(e) => e.key === 'Enter' && setOpen(l.id)}>
                    <td className="code">{l.code}</td>
                    <td>{l.village}</td>
                    <td className="cap">{l.crop}</td>
                    <td>{fmtDay(l.pickedOn)}</td>
                    <td className="r">{l.kg} kg</td>
                    <td><Tag tone={l.residue.ok ? 'ok' : 'bad'}>{l.residue.ok ? 'Clear' : 'Waiting'}</Tag></td>
                    <td className="soft">{l.where}{l.lostKg > 0 && <> <Tag tone="warn">−{l.lostKg} kg</Tag></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <p className="empty">No lots match this filter.</p>}
          </div>
        </Box>

        {lot && (
          <Box title={`Lot ${lot.code}`} sub={`${lot.village} · ${lot.crop} · picked ${fmtDay(lot.pickedOn)}`} className="sticky">
            <div className="kv"><span className="k">Crates</span><span className="v">{lot.crates}</span></div>
            <div className="kv"><span className="k">Grade</span><span className="v">{lot.grade}</span></div>
            <div className="residue">
              {lot.residue.ok
                ? <Tag tone="ok">Clears every waiting period</Tag>
                : lot.residue.blocking.map((b) => <Tag tone="bad" key={b.product + b.clearsOn}>{b.product}: clears {fmtDay(b.clearsOn)}</Tag>)}
            </div>
            <h3 className="mini">Chain of custody</h3>
            <ol className="legs">
              <li><strong>Farm gate</strong><small>{lot.kg} kg picked</small></li>
              {lot.legs.map((leg) => (
                <li key={`${leg.from}-${leg.to}`} data-bad={leg.lostKg > 0}>
                  <strong>{leg.to}</strong>
                  <small>{leg.kg} kg · {leg.condition}{leg.lostKg > 0 && ` · ${leg.lostKg} kg short on this leg`}</small>
                </li>
              ))}
            </ol>
            {!lot.legs.length && <p className="foot">No handover has been recorded for this lot yet.</p>}
          </Box>
        )}
      </div>
    </>
  );
}
