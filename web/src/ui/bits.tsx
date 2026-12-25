/** Small pieces used on both surfaces. */

import type { ReactNode } from 'react';

export const Pill = ({ kind, children }: { kind: 'live' | 'rec' | 'sim' | 'ondev'; children: ReactNode }) => (
  <span className={`pill ${kind}`}>{children}</span>
);

export const Sheet = ({ title, mr, onClose, children, center }: { title: string; mr?: string; onClose: () => void; children: ReactNode; center?: boolean }) => (
  <div className="sheet-back" onClick={onClose} role="presentation">
    <div className={center ? 'sheet center' : 'sheet'} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
      <div className="row between" style={{ marginBottom: 12 }}>
        <div>
          <h2>{title}</h2>
          {mr && <div className="mr small muted">{mr}</div>}
        </div>
        <button className="act ghost" style={{ width: 44, minHeight: 44, borderRadius: 99 }} onClick={onClose} aria-label="Close">✕</button>
      </div>
      {children}
    </div>
  </div>
);

export const KV = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="kv"><span className="k">{k}</span><span className="v">{v}</span></div>
);

/** A number that counts up when it lands, so a change on the board is noticed. */
export const Big = ({ children, suffix }: { children: ReactNode; suffix?: string }) => (
  <div className="n">{children}{suffix && <span style={{ fontSize: '.45em', marginLeft: 4, color: '#7f8cab' }}>{suffix}</span>}</div>
);

export const Spark = ({ values, w = 120, h = 30, colour = 'var(--glow-sky)' }: { values: readonly number[]; w?: number; h?: number; colour?: string }) => {
  if (!values.length) return null;
  const max = Math.max(...values, 0.001);
  const step = w / Math.max(1, values.length - 1);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${(h - (v / max) * h).toFixed(1)}`).join(' ');
  return (
    <svg width={w} height={h} aria-hidden>
      <path d={d} fill="none" stroke={colour} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

export const Bars = ({ values, labels, w = 330, h = 74, colour = 'var(--glow-sun)' }: { values: readonly number[]; labels?: readonly string[]; w?: number; h?: number; colour?: string }) => {
  const max = Math.max(...values, 0.001);
  const bw = w / Math.max(1, values.length);
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h + 14}`} aria-hidden>
      {values.map((v, i) => (
        <rect key={i} x={i * bw + 1} y={h - (v / max) * h} width={bw - 2} height={Math.max(1, (v / max) * h)} rx={2} fill={colour} opacity={0.55 + 0.45 * (v / max)} />
      ))}
      {labels?.map((l, i) => (i % Math.ceil(labels.length / 5) === 0 ? <text key={i} x={i * bw} y={h + 11} fill="#6b7a9e" fontSize={9} fontFamily="var(--mono)">{l}</text> : null))}
    </svg>
  );
};
