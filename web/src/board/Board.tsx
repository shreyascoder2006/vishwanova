/**
 * The taluka map — what the extension officer at Niphad works from.
 *
 * The officer never sees an individual plot. Reports are rolled up to 2 km cells before they reach
 * this screen, so the question answerable here is "where is this going next", not "whose field is
 * it".
 */

import { useMemo, useState } from 'react';
import type { Cell } from '../../../shared/types.ts';
import type { Dhaga } from '../lib/store.ts';
import { LEVEL, TalukaMap, type Layer } from '../ui/TalukaMap.tsx';
import { Bars } from '../ui/bits.tsx';
import { custody } from '../../../shared/transport.ts';
import { CLASS_LABELS } from '../../../shared/rules.ts';
import { addDays, summarise } from '../../../shared/weather.ts';
import { plotOf } from '../../../shared/season.ts';
import { fmtDay, plainDates } from '../shell/ui.tsx';
import { downwindVillages, logWarnings, lotCode, warnedOn } from '../shell/insights.ts';

const LAYERS: { id: Layer; name: string }[] = [
  { id: 'radar', name: 'Pest radar' },
  { id: 'wave', name: 'Harvest wave' },
  { id: 'water', name: 'Water' },
  { id: 'runs', name: 'Transport' },
];

export function Board({ d, layer: chosen, onLayer, paired }: {
  d: Dhaga; layer?: Layer; onLayer?: (l: Layer) => void;
  /** Beside the farmer's phone, where her own plot may be marked. The officer's screens never mark one. */
  paired?: boolean;
}) {
  // On its own screen the address picks the layer; beside the phone the board keeps its own.
  const [own, setOwn] = useState<Layer>('radar');
  const layer = chosen ?? own;
  const pick = onLayer ?? setOwn;
  const [hour, setHour] = useState(18);
  const [wind, setWind] = useState(true);
  const [cell, setCell] = useState<Cell | null>(null);
  const [busy, setBusy] = useState(false);

  const hero = d.season ? plotOf(d.season, d.plotId) : undefined;

  const scans = useMemo(
    () => d.events.filter((e) => e.kind === 'scan').slice(-7).reverse(),
    [d.events],
  );

  const downwind = useMemo(() => downwindVillages(d.spread).slice(0, 6), [d.spread]);

  if (!d.geo || !d.season || !d.weather) {
    return <div className="board"><div className="loading">Loading Niphad…</div></div>;
  }

  const s = d.season;
  const rainSeries = Array.from({ length: 14 }, (_, i) => summarise(d.weather!, addDays(d.day, i - 13)).rain);
  const warned = warnedOn(d.events, d.day);
  const pending = downwind.filter((v) => !warned.has(v.village));
  const now = d.spread?.timeline[hour];

  const warnDownwind = async () => {
    setBusy(true);
    await logWarnings(d, pending);
    setBusy(false);
  };

  return (
    <div className="board">
      <div className="board-main">
        <section className="stage">
          <div className="stage-bar">
            <div className="seg" role="group" aria-label="Map layer">
              {LAYERS.map((l) => (
                <button key={l.id} aria-pressed={layer === l.id} onClick={() => pick(l.id)}>{l.name}</button>
              ))}
            </div>
            <label className="check">
              <input type="checkbox" checked={wind} onChange={(e) => setWind(e.target.checked)} /> Wind
            </label>
          </div>

          <div className="stage-map">
            <TalukaMap
              geo={d.geo} season={s} spread={d.spread} layer={layer} showWind={wind} hour={hour}
              onCell={setCell} selected={cell?.id} heroAt={paired ? hero?.plot.at : undefined}
            />
          </div>

          <div className="stage-foot">
            {layer === 'radar' && (
              <div className="timeline" title="A Gaussian plume on the 2 km grid, driven hour by hour by the wind and rain">
                <strong>+{hour} h</strong>
                <input type="range" min={0} max={71} value={hour} onChange={(e) => setHour(+e.target.value)} aria-label="Hours ahead in the spread forecast" />
                <span>{now ? `${now.windKph.toFixed(0)} kph from ${now.dirDeg.toFixed(0)}°` : ''}</span>
              </div>
            )}
            <div className="legend">
              {layer === 'radar' && <><i style={{ background: LEVEL.clear }} />clear<i style={{ background: LEVEL.watch }} />watch<i style={{ background: LEVEL.warning }} />warning<i style={{ background: LEVEL.outbreak }} />outbreak<span>hatched = forecast exposure</span></>}
              {layer === 'wave' && <><i style={{ background: 'rgba(214,122,20,.22)' }} />few<i style={{ background: 'rgba(214,122,20,.75)' }} />many crates due</>}
              {layer === 'water' && <><i style={{ background: 'rgba(29,122,76,.18)' }} />little<i style={{ background: 'rgba(29,122,76,.68)' }} />much water kept</>}
              {layer === 'runs' && <span>Vehicles and custody are listed beside the map</span>}
            </div>
          </div>
        </section>

        <aside className="rail">
          {cell && (
            <div className="panel">
              <div className="row between"><h4 style={{ margin: 0 }}>{cell.village}</h4><button className="x" onClick={() => setCell(null)} aria-label="Close">✕</button></div>
              <div className="num" style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 9 }}>cell {cell.id}</div>
              <div className="kv"><span className="k">Plots in this cell</span><span className="v">{cell.plots}</span></div>
              <div className="kv"><span className="k">Reporting</span><span className="v">{cell.reports}</span></div>
              <div className="kv"><span className="k">Level</span><span className="v" style={{ textTransform: 'capitalize' }}>{cell.level}</span></div>
              {cell.classes.map((c) => <div className="kv" key={c.cls}><span className="k">{CLASS_LABELS[c.cls]?.en ?? c.cls}</span><span className="v">{c.n}</span></div>)}
              <p className="note" style={{ marginTop: 9 }}>Which plots these are is not on this screen.</p>
            </div>
          )}

          {layer === 'radar' && (
            <div className="panel">
              <h4>Downwind of reported disease</h4>
              {downwind.length ? (
                <>
                  {downwind.map((c) => (
                    <div className="kv" key={c.cellId}>
                      <span className="k">{c.village}</span>
                      <span className="v" style={{ color: c.score > 0.5 ? 'var(--glow-alarm)' : 'var(--glow-sun)' }}>{(c.score * 100).toFixed(0)}% · +{c.peakHour} h</span>
                    </div>
                  ))}
                  <button className="act saffron sm" style={{ marginTop: 11 }} onClick={warnDownwind} disabled={busy || !pending.length}>
                    {pending.length ? `Warn ${pending.length} villages downwind` : `✓ ${warned.size} villages warned`}
                  </button>
                  <p className="note" style={{ marginTop: 8 }}>A warning is logged on the event record. It is not yet pushed to phones.</p>
                </>
              ) : <p className="note">Nothing is upwind of anything today.</p>}
            </div>
          )}

          {layer === 'wave' && (
            <div className="panel">
              <h4>Harvest wave</h4>
              <p className="note">When everything ripens in the same week the rate collapses. This is the week-by-week picture across the taluka.</p>
              {s.wave.map((w) => (
                <div className="kv" key={w.week}>
                  <span className="k">Week of {fmtDay(w.week)}</span>
                  <span className="v" style={{ color: w.glut ? 'var(--glow-alarm)' : undefined }}>{w.crates.toLocaleString('en-IN')} {w.glut ? '· glut' : ''}</span>
                </div>
              ))}
            </div>
          )}

          {layer === 'water' && (
            <div className="panel">
              <h4>Water commons</h4>
              <p className="note">Counted from irrigations skipped when rain was forecast and then fell. Measured, not pledged.</p>
              {s.water.byVillage.slice(0, 9).map((v) => (
                <div className="kv" key={v.village}><span className="k">{v.village}</span><span className="v">{v.savedMl.toFixed(2)} ML</span></div>
              ))}
            </div>
          )}

          {layer === 'runs' && (
            <div className="panel">
              <h4>Pooled runs</h4>
              {s.runs.slice(0, 6).map((r) => {
                const booked = s.bookings.filter((b) => b.runId === r.id && b.status !== 'cancelled').reduce((a, b) => a + b.kg, 0);
                return (
                  <div key={r.id} style={{ borderTop: '1px solid var(--border)', padding: '8px 0' }}>
                    <div className="row between"><strong style={{ fontSize: 12.5 }}>{r.vehicle}</strong><span className="num" style={{ fontSize: 11, color: 'var(--text-3)' }}>{booked}/{r.capacityKg} kg</span></div>
                    <div style={{ height: 5, borderRadius: 99, background: 'var(--track)', marginTop: 5, overflow: 'hidden' }}>
                      <i style={{ display: 'block', height: '100%', width: `${(booked / r.capacityKg) * 100}%`, background: booked >= r.capacityKg ? 'var(--glow-alarm)' : 'var(--glow-leaf)' }} />
                    </div>
                    <div className="note" style={{ marginTop: 4 }}>{r.route.join(' → ')} · departs {r.departs}</div>
                  </div>
                );
              })}
              {s.lots.filter((l) => l.handovers.length > 0).slice(0, 2).map((l) => {
                const c = custody(l);
                return (
                  <div key={l.id} style={{ borderTop: '1px solid var(--border)', paddingTop: 8, marginTop: 8 }}>
                    <div className="note" style={{ marginBottom: 4 }}>Lot {lotCode(l.id)} · chain of custody</div>
                    {c.legs.map((leg) => (
                      <div className="kv" key={`${leg.from}-${leg.to}`}><span className="k">{leg.from} → {leg.to}</span><span className="v" style={{ color: leg.lostKg > 0 ? 'var(--glow-alarm)' : 'var(--glow-leaf)' }}>{leg.lostKg > 0 ? `−${leg.lostKg} kg` : 'intact'}</span></div>
                    ))}
                    {c.answerableFor && <p className="note" style={{ color: 'var(--glow-sun)' }}>Loss on {c.answerableFor}'s leg.</p>}
                  </div>
                );
              })}
            </div>
          )}

          <div className="panel">
            <h4>Across the taluka today</h4>
            <div className="kv"><span className="k">Outbreak cells</span><span className="v" style={{ color: 'var(--glow-alarm)' }}>{s.cells.filter((c) => c.level === 'outbreak').length}</span></div>
            <div className="kv"><span className="k">Warning cells</span><span className="v" style={{ color: 'var(--glow-sun)' }}>{s.cells.filter((c) => c.level === 'warning').length}</span></div>
            <div className="kv"><span className="k">Scans recorded</span><span className="v">{d.events.filter((e) => e.kind === 'scan').length}</span></div>
            <div className="kv"><span className="k">Water kept</span><span className="v">{s.water.savedMl.toFixed(2)} ML</span></div>
            <div className="kv"><span className="k">Crates booked</span><span className="v">{s.bookings.reduce((a, b) => a + b.crates, 0)}</span></div>
            <div style={{ marginTop: 10 }}>
              <div className="note" style={{ marginBottom: 4 }}>Rain, last 14 days</div>
              <Bars values={rainSeries} colour="var(--glow-sky)" />
            </div>
          </div>

          <div className="panel">
            <h4>Arriving now</h4>
            {scans.length ? scans.map((e) => {
              const b = e.body as { cls: string; confidence: number; answered: boolean; offline?: boolean };
              return (
                <div className="kv" key={e.id}>
                  <span className="k">{CLASS_LABELS[b.cls]?.en ?? b.cls}{b.offline ? ' · was offline' : ''}</span>
                  <span className="v" style={{ color: b.answered ? 'var(--glow-leaf)' : 'var(--glow-sun)' }}>{(b.confidence * 100).toFixed(0)}%</span>
                </div>
              );
            }) : <p className="note">Nothing yet. Scan a leaf on the phone and it lands here.</p>}
          </div>
        </aside>
      </div>

      {d.ripple.length > 0 && (
        <div className="ripple" onClick={d.clearRipple} role="presentation">
          <div className="row between" style={{ marginBottom: 6 }}>
            <strong style={{ fontSize: 12, letterSpacing: '.09em', textTransform: 'uppercase', color: 'var(--text-3)' }}>What that changed</strong>
            <span className="x">✕</span>
          </div>
          {d.ripple.slice(0, 5).map((r, i) => <div key={i} className="ripple-line">{plainDates(r)}</div>)}
        </div>
      )}
    </div>
  );
}
