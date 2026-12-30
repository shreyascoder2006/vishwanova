/** Advice going out and questions coming back, plus the label list and schemes behind it. */

import { useMemo, useState } from 'react';
import { CircleCheck, Download, ExternalLink, MapPin, Megaphone, Search } from 'lucide-react';
import { perAcre } from '../../../shared/advisory.ts';
import { SCHEMES } from '../../../shared/practice.ts';
import { NUTRIENTS, TREATMENTS } from '../../../shared/rules.ts';
import {
  TOPIC_LABELS, downloadCsv, downwindVillages, logWarnings, questionsOf, waitingQuestions, warnedOn, warningsOf,
  type Query, type ReadyDhaga,
} from '../shell/insights.ts';
import { Box, Seg, Tag, fmtDay } from '../shell/ui.tsx';

/* ---------------------------------------------------------------- questions */

type Inbox = 'waiting' | 'answered' | 'reviewed';

export function Questions({ d }: { d: ReadyDhaga }) {
  const [tab, setTab] = useState<Inbox>('waiting');
  const all = useMemo(() => questionsOf(d.events, d.world), [d.events, d.world]);
  const lists: Record<Inbox, Query[]> = {
    waiting: waitingQuestions(all),
    answered: all.filter((q) => q.confident),
    reviewed: all.filter((q) => !q.confident && q.reviewed),
  };
  const empty: Record<Inbox, string> = {
    waiting: 'Nothing is waiting for you.',
    answered: 'No questions have been answered yet.',
    reviewed: 'Questions you mark as reviewed are listed here.',
  };
  // The review is itself an event on the record, not a flag kept on this screen.
  const review = (q: Query) => void d.record('note', { kind: 'reviewed', ref: q.id }, 'officer-1', q.plotId);

  return (
    <Box
      title="Inbox" sub="Shown by village. Which farmer asked is not on this screen."
      end={(
        <Seg<Inbox>
          label="Question list" value={tab} onChange={setTab}
          options={[
            { id: 'waiting', name: `Waiting ${lists.waiting.length}` },
            { id: 'answered', name: `Answered by the app ${lists.answered.length}` },
            { id: 'reviewed', name: `Reviewed ${lists.reviewed.length}` },
          ]}
        />
      )}
    >
      {lists[tab].map((q) => (
        <article className="q" key={q.id}>
          <div className="q-main">
            <div className="q-text mr">{q.asked}</div>
            <div className="q-meta">
              <span><MapPin size={12} />{q.village}</span>
              <span>{fmtDay(q.on)}</span>
              <Tag tone="info">{TOPIC_LABELS[q.topic]}</Tag>
              {!q.confident && <Tag tone="warn">App was {Math.round(q.sure * 100)}% sure</Tag>}
            </div>
            {q.answer && <p className="q-answer">{q.answer}</p>}
          </div>
          {tab === 'waiting' && <button className="btn" onClick={() => review(q)}><CircleCheck size={15} />Mark reviewed</button>}
        </article>
      ))}
      {!lists[tab].length && <p className="empty">{empty[tab]}</p>}
    </Box>
  );
}

/* ---------------------------------------------------------------- warnings */

export function Warnings({ d }: { d: ReadyDhaga }) {
  const [busy, setBusy] = useState(false);
  const downwind = downwindVillages(d.spread).slice(0, 6);
  const done = warnedOn(d.events, d.day);
  const pending = downwind.filter((v) => !done.has(v.village));
  const log = useMemo(() => warningsOf(d.events, d.world), [d.events, d.world]);

  const send = async () => {
    setBusy(true);
    await logWarnings(d, pending);
    setBusy(false);
  };

  return (
    <div className="grid g-2 start">
      <Box
        title="Downwind now" sub="Most exposed first, from the 72-hour spread forecast"
        end={(
          <button className="btn primary" onClick={send} disabled={busy || !pending.length}>
            <Megaphone size={15} />{pending.length ? `Log ${pending.length} ${pending.length === 1 ? 'warning' : 'warnings'}` : 'All logged'}
          </button>
        )}
      >
        {downwind.length ? (
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th>Village</th><th>Relative exposure</th><th className="r">Peaks in</th><th>Status</th></tr></thead>
              <tbody>
                {downwind.map((v) => (
                  <tr key={v.village}>
                    <td><strong>{v.village}</strong></td>
                    <td>
                      <div className="pressure">
                        <div className="meter"><i className={v.score > 0.5 ? 'bad' : 'warn'} style={{ width: `${v.score * 100}%` }} /></div>
                        <span>{Math.round(v.score * 100)}%</span>
                      </div>
                    </td>
                    <td className="r">{v.peakHour} h</td>
                    <td>{done.has(v.village) ? <Tag tone="ok">Logged</Tag> : <Tag>Not yet</Tag>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">Nothing is upwind of anything today.</p>}
        <p className="foot">Logging writes to the event record. It does not send anything to phones yet; a farmer's app works out its own radar alert from the same forecast.</p>
      </Box>

      <Box
        title="Warning log" sub={`${log.length} on the record`}
        end={(
          <button
            className="btn" disabled={!log.length}
            onClick={() => downloadCsv(`dhaga-warnings-${d.day}.csv`, [['Date', 'Type', 'Village', 'Detail'], ...log.map((w) => [w.on, w.kind, w.village, w.detail])])}
          >
            <Download size={14} />CSV
          </button>
        )}
      >
        <div className="scroll-x tall">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Type</th><th>Village</th><th>Detail</th></tr></thead>
            <tbody>
              {log.map((w) => (
                <tr key={w.id}><td className="nowrap">{fmtDay(w.on)}</td><td>{w.kind}</td><td>{w.village}</td><td className="soft">{w.detail}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Box>
    </div>
  );
}

/* ---------------------------------------------------------------- crop protection */

const SOURCES = [
  { name: 'Fungicides', url: 'https://ppqs.gov.in/sites/default/files/Fungicide%20MUP%20%20as%20on%2030.09.2026.pdf' },
  { name: 'Insecticides', url: 'https://ppqs.gov.in/sites/default/files/MUP%20%28insecticide%29%20%2030.09.2026.pdf' },
];

type Crop = 'all' | 'tomato' | 'grape';
type Kind = 'disease' | 'nutrient';

export function Library() {
  const [text, setText] = useState('');
  const [crop, setCrop] = useState<Crop>('all');
  const [kind, setKind] = useState<Kind>('disease');
  const find = text.trim().toLowerCase();
  const has = (...words: string[]) => !find || words.join(' ').toLowerCase().includes(find);
  const treatments = TREATMENTS.filter((t) => (crop === 'all' || t.crop === crop) && has(t.label, t.mr, ...t.options.map((o) => o.product)));
  const nutrients = NUTRIENTS.filter((n) => has(n.label, n.mr, n.looksLike));

  return (
    <>
      <div className="toolbar">
        <label className="search">
          <Search size={15} />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search a disease, pest or product" aria-label="Search the library" />
        </label>
        <Seg<Kind> label="Section" value={kind} onChange={setKind} options={[{ id: 'disease', name: 'Diseases and pests' }, { id: 'nutrient', name: 'Nutrients' }]} />
        {kind === 'disease' && <Seg<Crop> label="Crop" value={crop} onChange={setCrop} options={[{ id: 'all', name: 'All crops' }, { id: 'tomato', name: 'Tomato' }, { id: 'grape', name: 'Grape' }]} />}
      </div>

      {kind === 'disease' && (
        <div className="grid g-cards">
          {treatments.map((t) => (
            <Box
              key={t.id} title={t.label} sub={<span className="mr">{t.mr}</span>}
              end={<Tag tone={t.urgencyDays <= 1 ? 'bad' : t.urgencyDays <= 3 ? 'warn' : 'mute'}>Act within {t.urgencyDays} {t.urgencyDays === 1 ? 'day' : 'days'}</Tag>}
            >
              <p className="lead">{t.action}</p>
              {t.options.length ? (
                <div className="scroll-x">
                  <table className="tbl">
                    <thead><tr><th>Product</th><th className="r">Dose / acre</th><th className="r">Water / acre</th><th className="r">Wait</th><th>Group</th></tr></thead>
                    <tbody>
                      {t.options.map((o) => (
                        <tr key={o.product}>
                          <td><strong>{o.product}</strong>{o.rainSensitive && <div className="soft">washes off in rain</div>}</td>
                          <td className="r">{perAcre(o.perHa, o.unit)}</td>
                          <td className="r">{Math.round(o.water / 2.4711)} L</td>
                          <td className="r">{o.waitDays} d</td>
                          <td className="soft">{o.group}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="empty">No spray works on this one.</p>}
              <ul className="ticks">{t.cultural.map((c) => <li key={c}>{c}</li>)}</ul>
            </Box>
          ))}
        </div>
      )}

      {kind === 'nutrient' && (
        <div className="grid g-cards">
          {nutrients.map((n) => (
            <Box key={n.id} title={n.label} sub={<span className="mr">{n.mr}</span>}>
              <h3 className="mini">What you see</h3>
              <p className="lead">{n.looksLike}</p>
              <h3 className="mini">What to do</h3>
              <p className="lead">{n.correction}</p>
              <p className="foot">{n.perAcre}</p>
            </Box>
          ))}
        </div>
      )}

      {!(kind === 'disease' ? treatments : nutrients).length && <p className="empty">Nothing matches “{text}”.</p>}

      <p className="foot">
        {kind === 'disease'
          ? <>Doses and waiting periods are copied from the CIB&amp;RC registered label list: {SOURCES.map((s, i) => <span key={s.name}>{i > 0 && ', '}<a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></span>)}. An agronomist still has to sign this table off before real use.</>
          : <>Nutrient doses follow the Mahatma Phule Krishi Vidyapeeth recommendation for hybrid tomato. A symptom is a prompt to check, not a soil test.</>}
      </p>
    </>
  );
}

/* ---------------------------------------------------------------- schemes */

export function Schemes() {
  return (
    <>
      <div className="grid g-cards">
        {SCHEMES.map((s) => (
          <Box key={s.id} title={s.name} sub={<span className="mr">{s.nameMr}</span>} className="scheme">
            <p className="lead">{s.what}</p>
            <p className="lead mr soft">{s.whatMr}</p>
            <h3 className="mini">Who can apply</h3>
            <p className="lead">{s.who}</p>
            <a className="btn" href={s.link} target="_blank" rel="noreferrer">Official site <ExternalLink size={14} /></a>
          </Box>
        ))}
      </div>
      <p className="foot">Only the headline condition is shown. Confirm at the taluka office before applying.</p>
    </>
  );
}
