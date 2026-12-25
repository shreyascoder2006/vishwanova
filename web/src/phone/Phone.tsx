/**
 * The farmer's phone.
 *
 * Designed for the conditions it is actually used in: outdoors, in sun, one-handed, often by someone
 * who reads slowly and whose first language is Marathi. So: bone-white paper, near-black ink, one
 * accent colour, nothing below 17px, every target at least 54px, Marathi set at the same size as the
 * English rather than shrunk underneath it, and the one thing to do today above everything else.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dhaga } from '../lib/store.ts';
import { plotOf } from '../../../shared/season.ts';
import { advisoriesFor, perAcre, todayLine } from '../../../shared/advisory.ts';
import { ask } from '../../../shared/ask.ts';
import { CLASS_LABELS, NUTRIENTS, treatmentFor } from '../../../shared/rules.ts';
import { practicesFor, schemesFor, villageStanding } from '../../../shared/practice.ts';
import { addDays, daysBetween, sprayWindows, summarise } from '../../../shared/weather.ts';
import { quote, reserve, residueCheck, runsFor } from '../../../shared/transport.ts';
import { cardFor, checkSlip, parseSlip } from '../../../shared/patti.ts';
import { Thread } from '../ui/Thread.tsx';
import { KV, Pill, Sheet } from '../ui/bits.tsx';
import * as dev from '../lib/device.ts';

type Tab = 'today' | 'scan' | 'ask' | 'grow' | 'market';

const TABS: { id: Tab; en: string; mr: string; glyph: string }[] = [
  { id: 'today', en: 'Today', mr: 'आज', glyph: '◉' },
  { id: 'scan', en: 'Scan', mr: 'स्कॅन', glyph: '◎' },
  { id: 'ask', en: 'Ask', mr: 'विचारा', glyph: '✢' },
  { id: 'grow', en: 'Grow', mr: 'सुधार', glyph: '✦' },
  { id: 'market', en: 'Market', mr: 'बाजार', glyph: '⬢' },
];

export function Phone({ d, tab: start }: { d: Dhaga; tab?: string }) {
  const [tab, setTab] = useState<Tab>((TABS.find((t) => t.id === start)?.id as Tab) ?? 'today');
  const state = d.season ? plotOf(d.season, d.plotId) : undefined;
  const person = d.world?.people.find((p) => p.id === state?.plot.farmerId);

  const advisories = useMemo(
    () => (state && d.season && d.weather ? advisoriesFor(state, d.season, d.weather, d.day, d.spread) : []),
    [state, d.season, d.weather, d.day, d.spread],
  );

  if (!state || !d.season || !d.weather) return <div className="phone-wrap"><div className="phone" style={{ display: 'grid', placeItems: 'center' }}>Loading the season…</div></div>;

  const urgent = advisories.filter((a) => a.urgency === 'now').length;

  return (
    <div className="phone-wrap">
      <div className="phone">
        <div className="phone-head">
          <div style={{ flex: 1 }}>
            <div className="who">{person?.name} <span className="mr" style={{ fontWeight: 600 }}>{person?.nameMr}</span></div>
            <div className="gat">Gat {state.plot.gat} · {state.plot.village} · {state.plot.acres} ac {state.plot.crop}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="num" style={{ fontSize: 12.5, fontWeight: 700 }}>{d.day}</div>
            <div className="tiny muted">{d.net === 'live' ? 'Synced' : d.waiting ? `Offline · ${d.waiting} to send` : 'Offline'}</div>
          </div>
        </div>

        <div className="phone-body">
          {tab === 'today' && <Today d={d} state={state} advisories={advisories} />}
          {tab === 'scan' && <Scan d={d} state={state} />}
          {tab === 'ask' && <Ask d={d} state={state} />}
          {tab === 'grow' && <Grow d={d} state={state} />}
          {tab === 'market' && <Market d={d} state={state} />}
        </div>

        <nav className="tabbar">
          {TABS.map((t) => (
            <button key={t.id} data-on={tab === t.id} onClick={() => setTab(t.id)}>
              <span style={{ fontSize: 17, lineHeight: 1 }}>{t.glyph}</span>
              <span>{t.en}</span>
              {t.id === 'today' && urgent > 0 && <span className="badge">{urgent}</span>}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- today */

function Today({ d, state, advisories }: { d: Dhaga; state: NonNullable<ReturnType<typeof plotOf>>; advisories: ReturnType<typeof advisoriesFor> }) {
  const first = todayLine(advisories);
  const rest = advisories.filter((a) => a.id !== first?.id);
  const win = d.weather ? sprayWindows(d.weather, `${d.day}T05:00`, 72, 4) : [];
  const today = d.weather ? summarise(d.weather, d.day) : undefined;

  return (
    <>
      <div className="card flat" style={{ padding: '12px 14px' }}>
        <div className="row between" style={{ marginBottom: 2 }}>
          <h3 style={{ margin: 0 }}>Your season so far</h3>
          <span className="tiny muted">drag to look back</span>
        </div>
        {d.weather && <Thread state={state} weather={d.weather} events={d.events} day={d.day} onDay={d.setDay} height={104} />}
        <div className="row between tiny muted" style={{ marginTop: 2 }}>
          <span>{state.stage.label} · <span className="mr">{state.stage.mr}</span> · day {state.dayAfterSowing}</span>
          <span className="num">{state.expectedCrates} crates expected</span>
        </div>
      </div>

      {first ? (
        <div className={`card ${first.urgency === 'now' ? 'urgent' : first.urgency === 'soon' ? 'soon' : 'watch'} rise`}>
          <div className="row between">
            <span className="tag">{first.urgency === 'now' ? 'Do this today' : first.urgency === 'soon' ? 'This week' : 'Keep an eye'}</span>
            <span className="tiny muted">{first.from}</span>
          </div>
          <h2 style={{ fontFamily: 'var(--display)', fontSize: 23, lineHeight: 1.15, margin: '8px 0 3px', letterSpacing: '-.02em' }}>{first.title}</h2>
          <div className="mr" style={{ fontSize: 17, lineHeight: 1.4, marginBottom: 9 }}>{first.titleMr}</div>
          <p className="small">{first.body}</p>
          <p className="small mr" style={{ marginTop: 7, color: '#3f3d33' }}>{first.bodyMr}</p>
          {first.window && (
            <div className="banner live" style={{ marginTop: 11 }}>
              ◴ Spray window {first.window.from.replace('T', ' ')} → {first.window.to.slice(-5)}
            </div>
          )}
        </div>
      ) : (
        <div className="card watch">
          <span className="tag">Nothing urgent</span>
          <h2 style={{ fontFamily: 'var(--display)', fontSize: 23, margin: '6px 0 2px' }}>Nothing urgent today</h2>
          <div className="mr" style={{ fontSize: 17 }}>आज तातडीचे काही नाही</div>
        </div>
      )}

      <div className="grid2">
        <div className="card">
          <h3>Soil water</h3>
          <div className="big num">{state.soilWater.toFixed(0)}<span style={{ fontSize: 14, color: '#807c6b' }}> mm</span></div>
          <div className="tiny muted">Next water {state.nextIrrigation}</div>
        </div>
        <div className="card">
          <h3>Rain today</h3>
          <div className="big num">{today?.rain.toFixed(1) ?? '0'}<span style={{ fontSize: 14, color: '#807c6b' }}> mm</span></div>
          <div className="tiny muted">{today?.wetHours ?? 0} wet hours</div>
        </div>
      </div>

      <div className="card">
        <h3>Dry windows, next 72 hours <Pill kind="live">live forecast</Pill></h3>
        {win.length ? win.slice(0, 3).map((w) => (
          <div className="kv" key={w.from}>
            <span className="k">{w.from.replace('T', ' ')} → {w.to.slice(-5)}</span>
            <span className="v" style={{ color: w.quality === 'good' ? 'var(--leaf)' : 'var(--saffron)' }}>{w.dryHours} h dry · {w.windKph.toFixed(0)} kph</span>
          </div>
        )) : <p className="small muted">No dry window in the next three days. Anything sprayed now will wash off.</p>}
      </div>

      {rest.map((a) => (
        <div className="card watch" key={a.id}>
          <div className="row between"><span className="tag">{a.urgency === 'soon' ? 'This week' : 'Keep an eye'}</span><span className="tiny muted">{a.from}</span></div>
          <strong style={{ display: 'block', margin: '6px 0 3px', fontSize: 16 }}>{a.title}</strong>
          <div className="mr small" style={{ marginBottom: 6 }}>{a.titleMr}</div>
          <p className="small muted">{a.body}</p>
        </div>
      ))}

      <div className="card flat">
        <h3>This plot</h3>
        <KV k="Gat / survey" v={state.plot.gat} />
        <KV k="Soil" v={state.plot.soil} />
        <KV k="Irrigation" v={state.plot.irrigation} />
        <KV k="Variety" v={state.plot.variety} />
        {state.plot.history.map((h) => <KV key={h.season} k={h.season} v={`${h.crop}, ${h.quintalsPerAcre} q/ac`} />)}
        {state.plot.history.find((h) => h.note) && <p className="tiny muted" style={{ marginTop: 8 }}>Last season: {state.plot.history.find((h) => h.note)?.note}</p>}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- scan */

function Scan({ d, state }: { d: Dhaga; state: NonNullable<ReturnType<typeof plotOf>> }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [res, setRes] = useState<dev.ScanResult | null>(null);
  const [busy, setBusy] = useState('');
  const [quality, setQuality] = useState<ReturnType<typeof dev.photoQuality> | null>(null);
  const [logged, setLogged] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => { void dev.loadModel().catch(() => {}); }, []);

  const run = async (src: string) => {
    setBusy('Reading the leaf on this phone…');
    setRes(null);
    setLogged(false);
    const im = new Image();
    im.src = src;
    await im.decode();
    setImg(im);
    setQuality(dev.photoQuality(im, im.width, im.height));
    try {
      const r = await dev.scan(im, im.width, im.height);
      setRes(r);
      setBusy('');
      void d.record('scan', { cls: r.cls, confidence: +r.p.toFixed(3), answered: r.answered, ms: r.ms, offline, alternatives: r.alternatives.map((a) => ({ cls: a.cls, p: +a.p.toFixed(3) })), map: r.map.map((v) => +v.toFixed(2)) });
    } catch (e) {
      setBusy(`The model could not be loaded: ${(e as Error).message}`);
    }
  };

  const t = res ? treatmentFor(res.cls) : undefined;
  const option = t?.options[0];
  const m = dev.modelMetrics();

  return (
    <>
      <div className="card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Scan a leaf <span className="mr">पान तपासा</span></h3>
          <Pill kind="ondev">runs on this phone</Pill>
        </div>

        <div className="scanbox">
          {img ? <img src={img.src} alt="The leaf you photographed" /> : (
            <div style={{ color: '#9b9684', textAlign: 'center', padding: 26 }}>
              <div style={{ fontSize: 42, marginBottom: 8 }}>◎</div>
              <div className="small">One leaf, filling the frame</div>
              <div className="small mr">एक पान, पूर्ण चौकटीत</div>
            </div>
          )}
          {img && res && res.map.length === 49 && <CamOverlay map={res.map} />}
          <div className="reticle" />
        </div>

        {quality && !res && <div className={`banner ${quality.ok ? 'live' : 'warn'}`} style={{ marginTop: 10 }}>{quality.say} · <span className="mr">{quality.sayMr}</span></div>}

        <div className="grid2" style={{ marginTop: 12 }}>
          <button className="act saffron" onClick={() => file.current?.click()}>Take a photo</button>
          <button className="act ghost" onClick={() => void run('/samples/leaf-late-blight.jpg')}>Use a sample</button>
        </div>
        <label className="row" style={{ marginTop: 10, fontSize: 13.5, gap: 8 }}>
          <input type="checkbox" checked={offline} onChange={(e) => setOffline(e.target.checked)} style={{ width: 22, height: 22 }} />
          Pretend there is no signal — the scan still works
        </label>
        <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void run(URL.createObjectURL(f));
        }} />
        {busy && <p className="small muted" style={{ marginTop: 10 }}>{busy}</p>}
      </div>

      {res && (
        <div className={`card ${res.answered ? (res.cls.endsWith('_healthy') ? 'watch' : 'urgent') : 'soon'} rise`}>
          <span className="tag">{res.answered ? (res.cls.endsWith('_healthy') ? 'Looks healthy' : 'Found') : 'Not sure'}</span>
          <h2 style={{ fontFamily: 'var(--display)', fontSize: 24, margin: '7px 0 2px', letterSpacing: '-.02em' }}>{res.label}</h2>
          <div className="mr" style={{ fontSize: 18, marginBottom: 11 }}>{res.labelMr}</div>

          <div className={`conf ${res.answered ? '' : 'low'}`}><i style={{ width: `${res.p * 100}%` }} /></div>
          <div className="row between tiny" style={{ marginTop: 5 }}>
            <span className="num">{(res.p * 100).toFixed(0)}% sure · {res.ms} ms · on this phone</span>
            <span className="muted">answers above {Math.round((m?.threshold ?? 0.6) * 100)}%</span>
          </div>

          {!res.answered && (
            <p className="small" style={{ marginTop: 10 }}>
              Below the line this model is reliable at, so it will not put a name to it. It is going to the extension officer with your photo. Meanwhile: {res.alternatives.map((a) => a.label).join(' or ')}.
            </p>
          )}

          {res.alternatives.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary className="tiny muted" style={{ cursor: 'pointer' }}>What else it considered</summary>
              {res.alternatives.map((a) => <KV key={a.cls} k={a.label} v={`${(a.p * 100).toFixed(0)}%`} />)}
            </details>
          )}
        </div>
      )}

      {res?.answered && t && (
        <div className="card">
          <h3>What to do · <span className="mr">काय करायचे</span></h3>
          <p className="small" style={{ fontWeight: 600 }}>{t.action}</p>
          <p className="small mr" style={{ marginTop: 5 }}>{t.actionMr}</p>

          {option ? (
            <>
              <div className="hair" />
              <div className="row between" style={{ marginBottom: 7 }}>
                <strong style={{ fontSize: 15.5 }}>{option.product}</strong>
                <span className="pill rec">{option.group}</span>
              </div>
              <div className="mr small" style={{ marginBottom: 8 }}>{option.mr}</div>
              <KV k="Dose for your plot" v={`${perAcre(option.perHa * state.plot.acres, option.unit)} in ${Math.round((option.water / 2.4711) * state.plot.acres)} L`} />
              <KV k="Per acre" v={`${perAcre(option.perHa, option.unit)} in ${Math.round(option.water / 2.4711)} L`} />
              <KV k="Waiting period" v={`${option.waitDays} days — sell after ${addDays(d.day, option.waitDays)}`} />
              <p className="tiny muted" style={{ marginTop: 8 }}>
                Dose and waiting period from the Central Insecticides Board & Registration Committee's registered label claims, 30 September 2026. Nothing here is generated.
              </p>
              <button
                className="act leaf" style={{ marginTop: 12 }} disabled={logged}
                onClick={() => { void d.record('spray', { product: option.product, reason: res.cls, atHour: 7, waitDays: option.waitDays }); setLogged(true); }}
              >{logged ? '✓ Spray logged' : 'I sprayed this'}</button>
              {t.options.length > 1 && (
                <details style={{ marginTop: 10 }}>
                  <summary className="tiny muted" style={{ cursor: 'pointer' }}>Other registered options ({t.options.length - 1})</summary>
                  {t.options.slice(1).map((o) => (
                    <div key={o.product} style={{ marginTop: 8 }}>
                      <strong className="small">{o.product}</strong>
                      <KV k="Per acre" v={perAcre(o.perHa, o.unit)} />
                      <KV k="Waiting period" v={`${o.waitDays} days`} />
                    </div>
                  ))}
                </details>
              )}
            </>
          ) : <p className="small" style={{ marginTop: 9, fontWeight: 600 }}>No spray works on this one.</p>}

          <div className="hair" />
          <h3>Costs nothing</h3>
          {t.cultural.map((c, i) => (
            <p key={c} className="small" style={{ marginBottom: 6 }}>• {c}<br /><span className="mr muted">{t.culturalMr[i]}</span></p>
          ))}
        </div>
      )}

      {m && (
        <div className="card flat">
          <h3>How good is this model, honestly</h3>
          <KV k="Lab photographs (PlantVillage)" v={`${((m.lab_test?.accuracy ?? 0) * 100).toFixed(1)}%`} />
          <KV k="Field photographs (PlantDoc, held out)" v={`${((m.field_test?.accuracy ?? 0) * 100).toFixed(1)}%`} />
          <KV k="Classes" v={`${m.classes.length} across tomato and grape`} />
          <p className="tiny muted" style={{ marginTop: 8 }}>
            That second number is the one that matters and the one most demos leave out. A model trained
            on single leaves against a plain background collapses on a real field photograph with soil,
            hands and five leaves in frame — published transfer from PlantVillage to PlantDoc is 15–30%
            (Singh et al., 2020), and ours sits in that band.
          </p>
          <p className="tiny muted" style={{ marginTop: 6 }}>
            So the scan is built to be wrong safely: below {Math.round((m.threshold ?? 0.7) * 100)}% it
            puts no name to the leaf, shows what it was weighing, and sends the photograph to the
            extension officer. Closing that gap needs photographs from Niphad's own fields, which is the
            first thing a pilot would collect.
          </p>
        </div>
      )}
    </>
  );
}

/** The class activation map: where in the photograph the evidence was. */
function CamOverlay({ map }: { map: readonly number[] }) {
  return (
    <svg viewBox="0 0 7 7" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', mixBlendMode: 'screen', pointerEvents: 'none' }}>
      <defs><filter id="b"><feGaussianBlur stdDeviation="0.6" /></filter></defs>
      <g filter="url(#b)">
        {map.map((v, i) => v > 0.35 && (
          <rect key={i} x={i % 7} y={Math.floor(i / 7)} width={1} height={1} fill={`rgba(255,${Math.round(190 - v * 150)},40,${(v - 0.3) * 0.75})`} />
        ))}
      </g>
    </svg>
  );
}

/* ---------------------------------------------------------------- ask */

function Ask({ d, state }: { d: Dhaga; state: NonNullable<ReturnType<typeof plotOf>> }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState<ReturnType<typeof ask> | null>(null);
  const [hearing, setHearing] = useState(false);
  const stop = useRef<(() => void) | null>(null);

  const send = (value: string) => {
    if (!value.trim() || !d.season || !d.weather) return;
    const result = ask(value, state, d.season, d.weather, d.day, 'farmer');
    setQ(result);
    void d.record('question', { ...result } as unknown as Record<string, unknown>);
  };

  const examples = [
    { en: 'Why did my spray fail?', mr: 'माझी फवारणी का फसली?' },
    { en: 'What should I spray, and how much?', mr: 'काय फवारू, किती?' },
    { en: 'When should I water?', mr: 'पाणी कधी द्यायचे?' },
    { en: 'Can I sell this yet?', mr: 'आता विकू शकतो का?' },
    { en: 'What is the rate today?', mr: 'आजचा भाव काय?' },
  ];

  return (
    <>
      <div className="card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Ask · <span className="mr">विचारा</span></h3>
          <Pill kind="ondev">answered from your own record</Pill>
        </div>

        <button
          className={`act ${hearing ? 'saffron' : ''}`}
          style={{ minHeight: 78, fontSize: 18, borderRadius: 18 }}
          onPointerDown={() => {
            if (!dev.voiceAvailable()) { setText('माझी फवारणी का फसली?'); return; }
            setHearing(true);
            stop.current = dev.listen('mr-IN', (t, final) => { setText(t); if (final) { setHearing(false); send(t); } });
          }}
          onPointerUp={() => { stop.current?.(); setHearing(false); }}
        >
          {hearing ? '● Listening…' : '🎙  Hold and speak — Marathi or English'}
        </button>
        <div className="mr small muted" style={{ textAlign: 'center', marginTop: 7 }}>दाबून धरा आणि मराठीत बोला</div>

        <div className="row" style={{ marginTop: 12, gap: 8 }}>
          <input
            value={text} onChange={(e) => setText(e.target.value)} placeholder="or type your question"
            onKeyDown={(e) => e.key === 'Enter' && send(text)}
            style={{ flex: 1, minHeight: 50, borderRadius: 12, border: '2px solid var(--paper-3)', padding: '0 14px', background: '#fff', fontSize: 16 }}
          />
          <button className="act saffron" style={{ width: 62 }} onClick={() => send(text)} aria-label="Send">➤</button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 11 }}>
          {examples.map((e) => (
            <button key={e.en} className="act sm ghost" style={{ width: 'auto', padding: '0 12px' }} onClick={() => { setText(e.mr); send(e.mr); }}>
              <span className="mr">{e.mr}</span>
            </button>
          ))}
        </div>
      </div>

      {q && (
        <div className="card rise">
          <div className="row between">
            <span className="tag" style={{ color: q.confident ? 'var(--leaf)' : 'var(--saffron)' }}>{q.confident ? 'Answered from your record' : 'Sent to the officer'}</span>
            <span className="tiny muted">{q.understood.topic.replace(/_/g, ' ')}</span>
          </div>
          <p className="small muted" style={{ margin: '8px 0' }}>You asked: “{q.asked}”</p>
          <p style={{ fontSize: 16.5, lineHeight: 1.55 }}>{q.answer}</p>
          {q.answerMr && <p className="mr" style={{ fontSize: 16.5, lineHeight: 1.6, marginTop: 10, color: '#3f3d33' }}>{q.answerMr}</p>}

          <div className="row" style={{ marginTop: 12, gap: 8 }}>
            <button className="act sm ghost" onClick={() => dev.say(q.answerMr ?? q.answer ?? '', 'mr-IN')}>🔊 Marathi</button>
            <button className="act sm ghost" onClick={() => dev.say(q.answer ?? '', 'en-IN')}>🔊 English</button>
          </div>

          {q.evidence.length > 0 && (
            <>
              <div className="hair" />
              <h3>Built from</h3>
              {q.evidence.map((e) => <p key={e} className="small muted" style={{ marginBottom: 4 }}>— {e}</p>)}
            </>
          )}
          {q.escalated && (
            <div className="banner warn" style={{ marginTop: 11 }}>
              Sent to the extension officer with your plot record. You will get a reply on this phone.
            </div>
          )}
        </div>
      )}

      <div className="card flat">
        <h3>Your earlier questions</h3>
        {d.events.filter((e) => e.kind === 'question' && e.plotId === state.plot.id).slice(-4).reverse().map((e) => (
          <div key={e.id} style={{ borderTop: '1px dashed var(--paper-3)', padding: '8px 0' }}>
            <div className="small" style={{ fontWeight: 600 }}>{String((e.body as { asked?: string }).asked ?? '')}</div>
            <div className="tiny muted">{e.on} · {String((e.body as { understood?: { topic?: string } }).understood?.topic ?? '')}</div>
          </div>
        ))}
        <p className="tiny muted" style={{ marginTop: 8 }}>Every question stays linked to the advice given and to what happened on the plot afterwards, so the system can be told which answers actually worked.</p>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- grow */

function Grow({ d, state }: { d: Dhaga; state: NonNullable<ReturnType<typeof plotOf>> }) {
  const [done, setDone] = useState<string[]>([]);
  if (!d.season) return null;
  const practices = practicesFor(state, d.season);
  const schemes = schemesFor(state, d.season);
  const village = villageStanding(d.season, state.plot.village);
  const pct = Math.min(100, (village.savedMl / village.targetMl) * 100);

  return (
    <>
      <div className="card">
        <h3>Water your village kept in the ground</h3>
        <div className="row between" style={{ alignItems: 'end' }}>
          <div className="big num">{village.savedMl.toFixed(2)}<span style={{ fontSize: 14, color: '#807c6b' }}> ML</span></div>
          <span className="tiny muted">target {village.targetMl} ML</span>
        </div>
        <div style={{ height: 11, borderRadius: 99, background: 'var(--paper-3)', overflow: 'hidden', marginTop: 9 }}>
          <i style={{ display: 'block', height: '100%', width: `${pct}%`, background: 'var(--leaf)' }} />
        </div>
        <p className="small muted" style={{ marginTop: 9 }}>
          {state.plot.village}, {village.plots} plots. Your own share is {(state.litresSaved / 1000).toFixed(1)} kilolitres.
          The aquifer is shared, so this is counted for the village, never ranked between neighbours.
        </p>
      </div>

      <div className="card">
        <h3>What paid off on this plot</h3>
        {practices.map((p) => (
          <div key={p.id} style={{ borderTop: '1px solid var(--paper-3)', padding: '11px 0' }}>
            <div className="row between">
              <strong style={{ fontSize: 15.5 }}>{p.name}</strong>
              <span className="num tiny muted">{p.done}/{p.possible}</span>
            </div>
            <div className="mr small">{p.nameMr}</div>
            <div style={{ height: 6, borderRadius: 99, background: 'var(--paper-3)', overflow: 'hidden', margin: '7px 0' }}>
              <i style={{ display: 'block', height: '100%', width: `${Math.min(100, (p.done / p.possible) * 100)}%`, background: 'var(--saffron)' }} />
            </div>
            <p className="small" style={{ color: 'var(--leaf)', fontWeight: 600 }}>{p.payoff}</p>
            <p className="tiny muted" style={{ marginTop: 3 }}>{p.why}</p>
            <button
              className="act sm ghost" style={{ marginTop: 8 }} disabled={done.includes(p.id)}
              onClick={() => { void d.record('practice', { practice: p.id }); setDone((x) => [...x, p.id]); }}
            >{done.includes(p.id) ? '✓ Confirmed' : 'I did this'}</button>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Schemes you can act on now</h3>
        {schemes.map((s) => (
          <div key={s.id} style={{ borderTop: '1px solid var(--paper-3)', padding: '11px 0' }}>
            <strong style={{ fontSize: 15.5 }}>{s.name}</strong>
            <div className="mr small" style={{ marginBottom: 5 }}>{s.nameMr}</div>
            <p className="small">{s.what}</p>
            <p className="tiny" style={{ marginTop: 6, color: 'var(--saffron)', fontWeight: 600 }}>Shown because: {s.triggeredBy}</p>
            <a className="act sm ghost" href={s.link} target="_blank" rel="noreferrer" style={{ marginTop: 8, textDecoration: 'none' }}>Open the official page</a>
          </div>
        ))}
        <p className="tiny muted" style={{ marginTop: 9 }}>Scheme rules change. Confirm at the taluka agriculture office before you apply.</p>
      </div>

      <div className="card flat">
        <h3>If the leaves look wrong</h3>
        {NUTRIENTS.map((n) => (
          <details key={n.id} style={{ borderTop: '1px solid var(--paper-3)', padding: '9px 0' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 15 }}>{n.label} <span className="mr">{n.mr}</span></summary>
            <p className="small" style={{ marginTop: 6 }}>{n.looksLike}</p>
            <p className="small mr" style={{ marginTop: 4 }}>{n.looksLikeMr}</p>
            <p className="small" style={{ marginTop: 6, fontWeight: 600 }}>{n.correction}</p>
            <p className="tiny muted">{n.perAcre}</p>
          </details>
        ))}
        <p className="tiny muted" style={{ marginTop: 8 }}>These are symptoms to look for, not a soil test. Dose from the MPKV Rahuri recommendation for hybrid tomato.</p>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- market */

function Market({ d, state }: { d: Dhaga; state: NonNullable<ReturnType<typeof plotOf>> }) {
  const [booking, setBooking] = useState(false);
  const [slip, setSlip] = useState<ReturnType<typeof checkSlip> | null>(null);
  const [reading, setReading] = useState('');
  const file = useRef<HTMLInputElement>(null);
  if (!d.season) return null;

  const prices = d.season.market.filter((m) => m.crop === state.plot.crop && m.date === d.day);
  const best = [...prices].sort((a, b) => b.modal - a.modal)[0];
  const myLots = d.season.lots.filter((l) => l.plotId === state.plot.id);
  const myBookings = d.season.bookings.filter((b) => b.plotId === state.plot.id);
  const glut = d.season.wave.find((w) => w.glut);

  const readPatti = async (src: string) => {
    setReading('Reading the slip on this phone…');
    try {
      const { text, ms, confidence } = await dev.readSlip(src, (s) => setReading(s));
      const lines = parseSlip(text);
      const check = checkSlip(lines, cardFor(best?.market));
      setSlip(check);
      setReading(`Read on this phone in ${(ms / 1000).toFixed(1)} s · ${Math.round(confidence * 100)}% sure · nothing uploaded`);
      void d.record('sale', { market: best?.market, overchargedBy: check.overchargedBy, findings: check.findings.length });
    } catch (e) {
      setReading(`Could not read it: ${(e as Error).message}`);
    }
  };

  return (
    <>
      <div className="card">
        <h3>Rate today <Pill kind="sim">simulated</Pill></h3>
        {prices.map((p) => (
          <div className="kv" key={p.market}>
            <span className="k">{p.market}</span>
            <span className="v">₹{p.modal.toLocaleString('en-IN')}<span className="tiny muted"> /q</span></span>
          </div>
        ))}
        <p className="tiny muted" style={{ marginTop: 8 }}>Live Agmarknet prices need a data.gov.in key; this prototype ships with simulated rates so the demo runs offline.</p>
        {glut && (
          <div className="banner warn" style={{ marginTop: 10 }}>
            {glut.crates.toLocaleString('en-IN')} crates come due across the taluka in the week of {glut.week}. Moving three days either way usually beats the rush.
          </div>
        )}
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 9 }}>
          <h3 style={{ margin: 0 }}>Send your harvest</h3>
          <span className="tiny muted">{state.expectedCrates} crates expected</span>
        </div>
        {state.safeToPickFrom && state.safeToPickFrom > d.day && (
          <div className="banner warn" style={{ marginBottom: 10 }}>
            Nothing from this plot may be sold before <strong>{state.safeToPickFrom}</strong> — the waiting period on your {state.lastSpray?.product}.
          </div>
        )}
        <button className="act saffron" onClick={() => setBooking(true)}>Book space on a run</button>
        {myBookings.map((b) => (
          <div key={b.id} style={{ borderTop: '1px solid var(--paper-3)', paddingTop: 10, marginTop: 10 }}>
            <div className="row between"><strong className="small">{b.kg} kg → {b.to}</strong><span className="pill live">{b.status}</span></div>
            <KV k="Fare you pay" v={`₹${b.fare.customer}`} />
            <KV k="Driver gets" v={`₹${b.fare.driver}`} />
            <KV k="Platform fee" v={`₹${b.fare.platform}`} />
            <a className="act sm ghost" style={{ marginTop: 8, textDecoration: 'none' }} href={`/lot/${b.lotId}`} target="_blank" rel="noreferrer">Open the lot passport</a>
          </div>
        ))}
        {myLots.map((l) => {
          const r = residueCheck(l, d.day);
          return (
            <div key={l.id} className="banner" style={{ marginTop: 9, background: r.ok ? 'var(--leaf-soft)' : 'var(--alarm-soft)', color: r.ok ? '#0d4d2f' : '#7a1c16' }}>
              Lot {l.id.slice(-5)} · {l.kg} kg · {r.ok ? 'clears every waiting period' : `blocked until ${r.blocking[0]?.clearsOn} (${r.blocking[0]?.product})`}
            </div>
          );
        })}
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 9 }}>
          <h3 style={{ margin: 0 }}>Check a sale slip <span className="mr">पट्टी तपासा</span></h3>
          <Pill kind="ondev">read on this phone</Pill>
        </div>
        <div className="grid2">
          <button className="act" onClick={() => file.current?.click()}>Photograph the patti</button>
          <button className="act ghost" onClick={() => void readPatti('/samples/patti.png')}>Use a sample slip</button>
        </div>
        <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void readPatti(URL.createObjectURL(f));
        }} />
        {reading && <p className="small muted" style={{ marginTop: 9 }}>{reading}</p>}

        {slip && (
          <div style={{ marginTop: 12 }}>
            {slip.overchargedBy > 0 ? (
              <div className="card urgent">
                <span className="tag">Charged above what was agreed</span>
                <div className="big num" style={{ color: 'var(--alarm)', margin: '5px 0' }}>₹{slip.overchargedBy.toLocaleString('en-IN')}</div>
                <div className="mr small">ठरलेल्या दरापेक्षा जास्त आकारले</div>
              </div>
            ) : <div className="banner live">Every line checks out against the agreed rate card.</div>}
            {slip.findings.map((f, i) => (
              <div key={i} style={{ borderTop: '1px solid var(--paper-3)', padding: '9px 0' }}>
                <div className="row between">
                  <strong className="small">{f.line}</strong>
                  <span className="num small">₹{f.says} <span className="muted">vs ₹{f.shouldBe}</span></span>
                </div>
                <p className="tiny muted">{f.why}</p>
                <p className="tiny mr">{f.whyMr}</p>
              </div>
            ))}
            {slip.unread.length > 0 && <p className="tiny muted" style={{ marginTop: 8 }}>Could not read: {slip.unread.join(', ')}. A total is never guessed.</p>}
          </div>
        )}
      </div>

      {booking && <BookSheet d={d} state={state} onClose={() => setBooking(false)} />}
    </>
  );
}

/** Booking: capacity against one named vehicle, the whole fare before committing, read back first. */
function BookSheet({ d, state, onClose }: { d: Dhaga; state: NonNullable<ReturnType<typeof plotOf>>; onClose: () => void }) {
  const [crates, setCrates] = useState(9);
  const [market, setMarket] = useState('Pimpalgaon Baswant APMC');
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const kg = crates * 20;
  if (!d.season) return null;

  const candidates = runsFor(d.season.runs, d.season.bookings, kg, state.plot.village, market);
  const choice = candidates[0];
  const km = choice ? 14 + (choice.run.to.includes('Vashi') ? 160 : 0) : 14;
  const fare = choice ? quote(kg, km, choice.run.capacityKg) : undefined;

  const go = () => {
    if (!choice || !fare || !d.season) return;
    const lotId = `lot-${state.plot.id.slice(-3)}-${d.day.replace(/-/g, '')}`;
    const r = reserve(choice.run, d.season.bookings, {
      bookingId: `bk-${Date.now().toString(36)}`, runId: choice.run.id, lotId, plotId: state.plot.id,
      farmerId: state.plot.farmerId, crop: state.plot.crop, kg, crates, from: state.plot.village, to: market,
      receiver: market, deadline: addDays(d.day, 1), at: d.day, agreedFare: fare,
    }, km);
    if (!r.ok) { setError(r.message); return; }
    void d.record('picking', { crates, kg, grade: 'A', lotId });
    void d.record('booking', { ...r.booking } as unknown as Record<string, unknown>);
    setConfirmed(r.booking.id);
  };

  return (
    <Sheet title="Book space on a run" mr="फेरीत जागा नोंदवा" onClose={onClose}>
      {confirmed ? (
        <>
          <div className="banner live" style={{ marginBottom: 12 }}>Space reserved against {choice?.run.vehicle}. Nobody else can be sold it.</div>
          <KV k="Lot" v={`${crates} crates · ${kg} kg`} />
          <KV k="To" v={market} />
          <KV k="Vehicle" v={choice?.run.vehicle ?? ''} />
          <KV k="Departs" v={choice?.run.departs ?? ''} />
          <button className="act leaf" style={{ marginTop: 14 }} onClick={onClose}>Done</button>
        </>
      ) : (
        <>
          <p className="small muted" style={{ marginBottom: 12 }}>Read this back before you agree. Nothing is booked until you press the last button.</p>

          <label className="small" style={{ fontWeight: 600 }}>How many crates</label>
          <div className="row" style={{ margin: '7px 0 14px', gap: 10 }}>
            <button className="act ghost" style={{ width: 58 }} onClick={() => setCrates(Math.max(1, crates - 1))}>−</button>
            <div className="card flat" style={{ flex: 1, textAlign: 'center', padding: 11 }}>
              <div className="big num">{crates}</div><div className="tiny muted">{kg} kg</div>
            </div>
            <button className="act ghost" style={{ width: 58 }} onClick={() => setCrates(crates + 1)}>+</button>
          </div>

          <label className="small" style={{ fontWeight: 600 }}>Where to — you choose the receiver</label>
          <select value={market} onChange={(e) => setMarket(e.target.value)} style={{ width: '100%', minHeight: 52, borderRadius: 12, border: '2px solid var(--paper-3)', padding: '0 12px', marginTop: 7, fontSize: 16, background: '#fff' }}>
            <option>Pimpalgaon Baswant APMC</option>
            <option>Lasalgaon APMC</option>
            <option>Vashi, Navi Mumbai</option>
          </select>

          <div className="hair" />
          {choice && fare ? (
            <>
              <div className="row between" style={{ marginBottom: 8 }}>
                <strong>{choice.run.vehicle}</strong>
                <span className="tiny muted">{choice.freeKg} kg free · departs {choice.run.departs}</span>
              </div>
              <p className="tiny muted" style={{ marginBottom: 10 }}>{choice.passesVillage ? `Already passes ${state.plot.village}` : `Routed via ${choice.run.route.join(', ')}`} · {fare.note}</p>
              <KV k="You pay" v={`₹${fare.customer}`} />
              <KV k="Driver gets" v={`₹${fare.driver}`} />
              <KV k="Platform fee" v={`₹${fare.platform}`} />
              <KV k="Per kg" v={`₹${fare.perKg}`} />
              <p className="tiny muted" style={{ marginTop: 9 }}>If any of these change before pickup, you are asked again. Prototype rates — not a quoted tariff.</p>
              <button className="act saffron" style={{ marginTop: 14 }} onClick={go}>Reserve this space for ₹{fare.customer}</button>
            </>
          ) : <p className="small">No run to {market} has {kg} kg free. Try fewer crates, or another market.</p>}
          {error && <div className="banner warn" style={{ marginTop: 10 }}>{error}</div>}
        </>
      )}
    </Sheet>
  );
}
