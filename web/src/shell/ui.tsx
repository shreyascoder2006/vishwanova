/** The building blocks of the officer's pages: boxes, stat tiles, tags and three small charts. */

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
export const fmtDay = (iso: string, year = false): string =>
  utc(iso).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
export const fmtWeekday = (iso: string): string => utc(iso).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short' });
export const fmtTime = (iso: string): string => iso.slice(11, 16);
/** Turns the ISO dates inside a sentence into dates a person would say: 2026-09-21 becomes 21 Sept. */
export const plainDates = (text: string, lang: 'en' | 'mr' = 'en'): string =>
  text.replace(/(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/g, (_, day: string, time?: string) => {
    const said = lang === 'mr' ? utc(day).toLocaleDateString('mr-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : fmtDay(day);
    return time ? `${said}, ${time}` : said;
  });
export const num = (n: number): string => n.toLocaleString('en-IN');

export const Box = ({ title, sub, end, children, className = '' }: { title?: string; sub?: ReactNode; end?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`box ${className}`}>
    {(title || end) && (
      <div className="box-head">
        <div>
          {title && <h2>{title}</h2>}
          {sub && <p>{sub}</p>}
        </div>
        {end && <div className="end">{end}</div>}
      </div>
    )}
    {children}
  </section>
);

export const Kpi = ({ icon: Icon, label, value, note, tone, onClick }: {
  icon: LucideIcon; label: string; value: ReactNode; note: ReactNode; tone?: 'bad' | 'warn'; onClick?: () => void;
}) => (
  <button className="box kpi" data-tone={tone} onClick={onClick} disabled={!onClick}>
    <span className="kpi-label"><Icon size={14} />{label}</span>
    <span className="kpi-value">{value}</span>
    <span className="kpi-note">{note}</span>
  </button>
);

export const Tag = ({ tone = 'mute', children }: { tone?: 'ok' | 'warn' | 'bad' | 'info' | 'mute'; children: ReactNode }) => (
  <span className={`state ${tone}`}>{children}</span>
);

export function Seg<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { id: T; name: ReactNode }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.name}</button>
      ))}
    </div>
  );
}

/** Which side a tooltip should open on, so it stays inside its card. */
const edge = (i: number, n: number) => (i < n * 0.2 ? 'start' : i > n * 0.8 ? 'end' : undefined);

export type Column = { key: string; value: number; tip: string; tone?: 'bad' | 'soft' };

/** One series, one hue. Only the tallest column is labelled; every column answers on hover. */
export const Columns = ({ data, height = 132, format = String, floor = 0 }: {
  data: readonly Column[]; height?: number; format?: (v: number) => string; floor?: number;
}) => {
  const top = Math.max(0, ...data.map((d) => d.value));
  const max = Math.max(floor, top, 0.0001);
  const peak = data.findIndex((d) => d.value === top);
  return (
    <div className="cols" style={{ height }}>
      {data.map((c, i) => (
        <div className="col" key={c.key} data-tip={c.tip} data-edge={edge(i, data.length)} tabIndex={0} aria-label={c.tip}>
          {i === peak && c.value > 0 && <b>{format(c.value)}</b>}
          <i data-tone={c.tone} style={{ height: `${(c.value / max) * 80}%` }} />
        </div>
      ))}
    </div>
  );
};

export const BarList = ({ rows }: { rows: readonly { label: string; value: number }[] }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      {rows.map((r) => (
        <div className="bar-row" key={r.label}>
          <span>{r.label}</span>
          <div><i style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <b>{r.value}</b>
        </div>
      ))}
    </div>
  );
};

/** A single line, solid up to `split` (today) and dashed after it. */
export const Line = ({ points, split, height = 92 }: { points: readonly { value: number; tip: string }[]; split: number; height?: number }) => {
  if (!points.length) return null;
  const values = points.map((p) => p.value);
  const lo = Math.min(...values) * 0.95;
  const hi = Math.max(...values) * 1.05;
  const x = (i: number) => ((i + 0.5) / points.length) * 100;
  const y = (v: number) => 100 - ((v - lo) / Math.max(1, hi - lo)) * 100;
  const path = (from: number, to: number) =>
    points.slice(from, to).map((p, i) => `${i ? 'L' : 'M'}${x(from + i).toFixed(2)},${y(p.value).toFixed(2)}`).join(' ');
  const at = Math.min(split, points.length - 1);
  return (
    <div className="line" style={{ height }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path d={path(0, at + 1)} />
        <path d={path(at, points.length)} className="ahead" />
      </svg>
      <span className="line-dot" style={{ left: `${x(at)}%`, top: `${y(points[at].value)}%` }} />
      <div className="hits">
        {points.map((p, i) => <span key={i} data-tip={p.tip} data-edge={edge(i, points.length)} />)}
      </div>
    </div>
  );
};
