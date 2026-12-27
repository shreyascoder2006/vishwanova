/**
 * The taluka board — what the extension officer at Niphad sees.
 *
 * Deliberately the opposite surface to the phone: dark, dense, every number live, built for a desk
 * and a wide screen. The officer never sees an individual plot. Reports are rolled up to 2 km cells
 * before they reach this screen, so the question answerable here is "where is this going next", not
 * "whose field is it".
 */

import { useMemo, useState } from 'react';
import type { Cell } from '../../../shared/types.ts';
import type { Dhaga } from '../lib/store.ts';
import { TalukaMap, type Layer } from '../ui/TalukaMap.tsx';
import { Bars, Big, Spark } from '../ui/bits.tsx';
import { downwindOf } from '../../../shared/spread.ts';
import { custody } from '../../../shared/transport.ts';
import { CLASS_LABELS } from '../../../shared/rules.ts';
import { summarise } from '../../../shared/weather.ts';
import { plotOf } from '../../../shared/season.ts';

const LAYERS: { id: Layer; name: string; sub: string }[] = [
  { id: 'radar', name: 'Pest radar', sub: 'reports rolled to 2 km cells, plus the 72-hour plume' },
  { id: 'wave', name: 'Harvest wave', sub: 'crates coming due, by village, next two weeks' },
  { id: 'water', name: 'Water commons', sub: 'water kept in the ground by skipping before rain' },
  { id: 'runs', name: 'Pooled runs', sub: 'vehicles, free capacity and chain of custody' },
];

export function Board({ d, layer: start }: { d: Dhaga; layer?: string }) {
  const [layer, setLayer] = useState<Layer>((LAYERS.find((l) => l.id === start)?.id as Layer) ?? 'radar');
  const [hour, setHour] = useState(18);
  const [wind, setWind] = useState(true);
  const [cell, setCell] = useState<Cell | null>(null);
  const [sent, setSent] = useState(0);

  const hero = d.season ? plotOf(d.season, d.plotId) : undefined;

  const scans = useMemo(
    () => d.events.filter((e) => e.kind === 'scan').slice(-7).reverse(),
    [d.events],
  );

  const downwind = useMemo(() => {
    if (!d.spread) return [];
    return downwindOf(d.spread);
  }, [d.season, d.spread]);

  if (!d.geo || !d.season || !d.weather) {
    return <div className="board" style={{ display: 'grid', placeItems: 'center', color: 'var(--text-3)' }}>Loading Niphad…</div>;
  }

  const s = d.season;
  const today = summarise(d.weather, d.day);
  const outbreaks = s.cells.filter((c) => c.level === 'outbreak').length;
  const warnings = s.cells.filter((c) => c.level === 'warning').length;
  const rainSeries = Array.from({ length: 14 }, (_, i) => summarise(d.weather!, addDay(d.day, i - 13)).rain);

  const warnDownwind = () => {
    for (const c of downwind.slice(0, 6)) {
      void d.record('advisory', { kind: 'downwind', cell: c.cellId, exposure: +c.score.toFixed(2), village: c.village }, 'officer-1', d.plotId);
    }
    setSent(downwind.slice(0, 6).length);
  };

  return (
    <div className="board">
      <header className="board-head">
        <div className="row" style={{ gap: 14 }}>
          <div>
            <div className="board-title">Niphad taluka</div>
            <div className="board-sub">Nashik · {s.cells.length} cells of 2 km · {d.world?.plots.length} plots · kharif 2026</div>
          </div>
        </div>
        <div className="row" style={{ gap: 18 }}>
          <Stat label="Outbreak cells" value={outbreaks} tone="alarm" />
          <Stat label="Warning" value={warnings} tone="sun" />
          <Stat label="Rain today" value={`${today.rain.toFixed(1)} mm`} />
          <Stat label="Wind" value={`${today.windMax.toFixed(0)} kph`} />
          <div className={`pill ${d.net === 'live' ? 'live' : 'sim'}`}>{d.net === 'live' ? 'relay live' : 'standalone'}</div>
        </div>
      </header>

      <div className="board-main">
        <aside className="rail">
          <div className="panel">
            <h4>Layer</h4>
            {LAYERS.map((l) => (
              <button key={l.id} className="layer" data-on={layer === l.id} onClick={() => setLayer(l.id)}>
                <strong>{l.name}</strong>
                <span>{l.sub}</span>
              </button>
            ))}
          </div>

          <div className="panel">
            <h4>72-hour spread forecast</h4>
            <p className="note">
              A Gaussian plume on the 2 km grid, driven hour by hour by the live wind and rain. Spores
              are released where leaves are wet and land where the next cell is receptive.
            </p>
            <input type="range" min={0} max={71} value={hour} onChange={(e) => setHour(+e.target.value)} />
            <div className="row between num" style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
              <span>+{hour} h</span>
              <span>{d.spread?.timeline[hour]?.windKph.toFixed(0)} kph from {d.spread?.timeline[hour]?.dirDeg.toFixed(0)}°</span>
            </div>
            <label className="row" style={{ gap: 8, marginTop: 10, fontSize: 12.5, color: 'var(--text-2)' }}>
              <input type="checkbox" checked={wind} onChange={(e) => setWind(e.target.checked)} /> show the wind field
            </label>
          </div>

          <div className="panel">
            <h4>Downwind of the worst cell</h4>
            {downwind.length ? (
              <>
                {downwind.slice(0, 6).map((c) => (
                  <div className="kv" key={c.cellId}>
                    <span className="k">{c.village}</span>
                    <span className="v" style={{ color: c.score > 0.5 ? 'var(--glow-alarm)' : 'var(--glow-sun)' }}>{(c.score * 100).toFixed(0)}% · +{c.peakHour} h</span>
                  </div>
                ))}
                <button className="act saffron sm" style={{ marginTop: 11 }} onClick={warnDownwind} disabled={sent > 0}>
                  {sent ? `✓ ${sent} villages warned` : `Warn ${downwind.slice(0, 6).length} villages downwind`}
                </button>
                <p className="note" style={{ marginTop: 8 }}>
                  Each warning is an event on those plots' own records, so a farmer can see when it arrived and what it said.
                </p>
              </>
            ) : <p className="note">Nothing is upwind of anything today.</p>}
          </div>
        </aside>

        <section className="stage">
          <TalukaMap
            geo={d.geo} season={s} spread={d.spread} layer={layer} showWind={wind} hour={hour}
            onCell={setCell} selected={cell?.id} heroAt={hero?.plot.at}
          />
          <div className="legend">
            {layer === 'radar' && <><i style={{ background: '#e9e7de' }} />clear<i style={{ background: '#a9d8b4' }} />watch<i style={{ background: '#f6bd4a' }} />warning<i style={{ background: '#e2483d' }} />outbreak<span style={{ marginLeft: 8, color: 'var(--text-3)' }}>hatched = forecast exposure</span></>}
            {layer === 'wave' && <><i style={{ background: 'rgba(214,122,20,.22)' }} />few<i style={{ background: 'rgba(214,122,20,.75)' }} />many crates due</>}
            {layer === 'water' && <><i style={{ background: 'rgba(29,122,76,.18)' }} />little<i style={{ background: 'rgba(29,122,76,.68)' }} />much water kept</>}
            {layer === 'runs' && <span style={{ color: 'var(--text-3)' }}>vehicles and custody in the panel at right</span>}
          </div>
          <div className="scalebar"><span /> 2 km</div>
        </section>

        <aside className="rail">
          {cell ? (
            <div className="panel">
              <div className="row between"><h4 style={{ margin: 0 }}>{cell.village}</h4><button className="x" onClick={() => setCell(null)}>✕</button></div>
              <div className="num" style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 9 }}>cell {cell.id}</div>
              <div className="kv"><span className="k">Plots in this cell</span><span className="v">{cell.plots}</span></div>
              <div className="kv"><span className="k">Reporting</span><span className="v">{cell.reports}</span></div>
              <div className="kv"><span className="k">Level</span><span className="v" style={{ textTransform: 'capitalize' }}>{cell.level}</span></div>
              {cell.classes.map((c) => <div className="kv" key={c.cls}><span className="k">{CLASS_LABELS[c.cls]?.en ?? c.cls}</span><span className="v">{c.n}</span></div>)}
              <p className="note" style={{ marginTop: 9 }}>
                Which plots these are is not on this screen and not in the response this screen receives.
              </p>
            </div>
          ) : (
            <div className="panel">
              <h4>Across the taluka today</h4>
              <div className="kv"><span className="k">Scans recorded</span><span className="v">{d.events.filter((e) => e.kind === 'scan').length}</span></div>
              <div className="kv"><span className="k">Questions asked</span><span className="v">{d.events.filter((e) => e.kind === 'question').length}</span></div>
              <div className="kv"><span className="k">Escalated to you</span><span className="v" style={{ color: 'var(--glow-sun)' }}>{d.events.filter((e) => e.kind === 'question' && !(e.body as { confident?: boolean }).confident).length}</span></div>
              <div className="kv"><span className="k">Water kept</span><span className="v">{s.water.savedMl.toFixed(1)} ML</span></div>
              <div className="kv"><span className="k">Crates booked</span><span className="v">{s.bookings.reduce((a, b) => a + b.crates, 0)}</span></div>
              <div style={{ marginTop: 10 }}>
                <div className="note" style={{ marginBottom: 4 }}>Rain, last 14 days</div>
                <Bars values={rainSeries} colour="var(--glow-sky)" />
              </div>
            </div>
          )}

          {layer === 'wave' && (
            <div className="panel">
              <h4>Harvest wave</h4>
              <p className="note">When everything ripens in the same week the rate collapses. This is the week-by-week picture across the taluka.</p>
              {s.wave.map((w) => (
                <div className="kv" key={w.week}>
                  <span className="k">{w.week}</span>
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
                    <div className="note" style={{ marginBottom: 4 }}>Lot {l.id.slice(-6)} · chain of custody</div>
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
            <p className="note" style={{ marginTop: 8 }}>
              Nothing on this screen is stored as a number. The cells, the plume and every total above are
              rebuilt from the event log each time it changes.
            </p>
          </div>
        </aside>
      </div>

      {d.ripple.length > 0 && (
        <div className="ripple" onClick={d.clearRipple} role="presentation">
          <div className="row between" style={{ marginBottom: 6 }}>
            <strong style={{ fontSize: 12, letterSpacing: '.09em', textTransform: 'uppercase', color: 'var(--text-3)' }}>What that changed</strong>
            <span className="x">✕</span>
          </div>
          {d.ripple.slice(0, 5).map((r, i) => <div key={i} className="ripple-line">{r}</div>)}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: 'alarm' | 'sun' }) {
  return (
    <div style={{ textAlign: 'right' }}>
      <div className="num" style={{ fontSize: 19, fontWeight: 700, color: tone === 'alarm' ? 'var(--glow-alarm)' : tone === 'sun' ? 'var(--glow-sun)' : 'var(--text)' }}>{value}</div>
      <div style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-3)' }}>{label}</div>
    </div>
  );
}

const addDay = (d: string, n: number): string => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

export { Spark, Big };
