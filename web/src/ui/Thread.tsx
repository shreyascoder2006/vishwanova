/**
 * The thread: one plot's whole season as a single continuous stroke, with a knot for every event.
 *
 * This is the one picture the product is built around. Rain is drawn as the ground the thread runs
 * over, stage changes bend it, and each thing that happened — a scan, a spray, a watering, a
 * picking, a sale — is a knot you can touch. Dragging the bead moves every screen to that day, so
 * the farmer and the officer can walk the season backwards and see exactly what was known when.
 */

import { useMemo, useRef, useState } from 'react';
import type { FarmEvent, PlotState } from '../../../shared/types.ts';
import type { Hourly } from '../../../shared/weather.ts';
import { addDays, daysBetween, summarise } from '../../../shared/weather.ts';
import { TODAY } from '../lib/store.ts';
import { fmtDay } from '../shell/ui.tsx';

const KNOT: Record<string, { colour: string; glyph: string; label: string }> = {
  scan: { colour: '#c7372f', glyph: '◎', label: 'Leaf scanned' },
  spray: { colour: '#1d7a4c', glyph: '✦', label: 'Sprayed' },
  irrigation: { colour: '#2f7fd4', glyph: '◆', label: 'Water' },
  picking: { colour: '#e8761a', glyph: '▲', label: 'Picked' },
  sale: { colour: '#7a4ec7', glyph: '■', label: 'Sold' },
  question: { colour: '#8a8470', glyph: '?', label: 'Asked' },
  advisory: { colour: '#b35a0c', glyph: '!', label: 'Advisory' },
  booking: { colour: '#0f766e', glyph: '⬢', label: 'Transport' },
  practice: { colour: '#1d7a4c', glyph: '✓', label: 'Practice' },
};

type Props = {
  state: PlotState;
  weather: Hourly;
  events: readonly FarmEvent[];
  day: string;
  onDay?: (d: string) => void;
};

/** Drawn at about the width of a phone, so the text and the knots keep their size. */
const W = 380;
const H = 132;
const KNOT_R = 7.5;

export function Thread({ state, weather, events, day, onDay }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ x: number; text: string } | null>(null);
  const from = state.plot.sownOn;
  // The strip keeps one scale whatever day is chosen, so the bead stays under the finger.
  const last = daysBetween(from, day > TODAY ? day : TODAY);
  const span = Math.max(40, last + 24);
  const x = (d: string) => (daysBetween(from, d) / span) * W;
  /** The thread climbs as the crop grows and dips after picking. */
  const lift = (i: number) => H * 0.74 - Math.sin(Math.min(1, i / (span * 0.72)) * Math.PI) * H * 0.2;

  const { rain, path } = useMemo(() => {
    const rows = Array.from({ length: span + 1 }, (_, i) => ({ i, rain: summarise(weather, addDays(from, i)).rain }));
    const most = Math.max(8, ...rows.map((r) => r.rain));
    const pts = rows.map((r) => [(r.i / span) * W, lift(r.i)] as const);
    const d = pts.map(([px, py], i) => {
      if (!i) return `M${px.toFixed(1)},${py.toFixed(1)}`;
      const [qx, qy] = pts[i - 1];
      return `Q${qx.toFixed(1)},${qy.toFixed(1)} ${((px + qx) / 2).toFixed(1)},${((py + qy) / 2).toFixed(1)}`;
    }).join(' ');
    return { rain: rows.map((r) => ({ ...r, h: (r.rain / most) * H * 0.2 })), path: d };
  }, [from, span, weather]);

  // Knots that would touch are stacked, so a busy week can still be read.
  const knots: { e: FarmEvent; px: number; level: number }[] = [];
  for (const e of [...events].sort((p, q) => (p.on < q.on ? -1 : 1))) {
    if (e.plotId !== state.plot.id || e.on < from || e.on > day || !KNOT[e.kind]) continue;
    const px = x(e.on);
    let level = 0;
    while (level < 3 && knots.some((k) => k.level === level && Math.abs(k.px - px) < KNOT_R * 2 + 1)) level += 1;
    knots.push({ e, px, level });
  }

  const pick = (clientX: number) => {
    if (!onDay || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const i = Math.round(((clientX - r.left) / r.width) * span);
    onDay(addDays(from, Math.max(0, Math.min(last, i))));
  };

  return (
    <div className="strip">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H + 18}`}
        style={{ cursor: onDay ? 'ew-resize' : 'default', touchAction: 'pan-y' }}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons) pick(e.clientX); }}
        role={onDay ? 'slider' : 'img'}
        aria-label="The season so far"
        aria-valuetext={fmtDay(day)}
      >
        {/* rain, the ground the thread runs over */}
        {rain.map((r) => r.rain > 0.2 && (
          <rect key={r.i} x={(r.i / span) * W - 1.3} y={H - r.h} width={2.6} height={r.h} fill="#9fc0e8" opacity={0.85} rx={1} />
        ))}
        <line x1={0} y1={H} x2={W} y2={H} stroke="#e6ddcb" strokeWidth={1.2} />

        {/* the thread */}
        <path d={path} className="thread-line" strokeWidth={2.6} opacity={0.28} />
        <clipPath id="walked"><rect x={0} y={0} width={x(day)} height={H} /></clipPath>
        <path d={path} className="thread-line" strokeWidth={2.6} clipPath="url(#walked)" />

        {/* knots */}
        {knots.map(({ e, px, level }) => {
          const k = KNOT[e.kind];
          const py = lift(daysBetween(from, e.on)) - 15 - level * 16;
          return (
            <g key={e.id} className="knot" onPointerEnter={() => setHover({ x: px / W, text: `${k.label} · ${fmtDay(e.on)}` })} onPointerLeave={() => setHover(null)}>
              {level === 0 && <line x1={px} y1={py + KNOT_R} x2={px} y2={H} stroke={k.colour} strokeWidth={1} opacity={0.35} />}
              <circle cx={px} cy={py} r={KNOT_R} fill="#fff" stroke={k.colour} strokeWidth={1.7} />
              <text x={px} y={py + 3.3} textAnchor="middle" fontSize={9} fill={k.colour} fontWeight={700}>{k.glyph}</text>
            </g>
          );
        })}

        {/* today's bead */}
        <line x1={x(day)} y1={4} x2={x(day)} y2={H} stroke="#16180f" strokeWidth={1} strokeDasharray="3 4" opacity={0.6} />
        <circle cx={x(day)} cy={H} r={6.5} fill="var(--saffron)" stroke="#fff" strokeWidth={2.2} />

        <text x={0} y={H + 15} fontSize={10.5} fill="#8a8470">{fmtDay(from)}</text>
        <text x={W} y={H + 15} fontSize={10.5} fill="#8a8470" textAnchor="end">{fmtDay(addDays(from, span))}</text>
      </svg>
      {hover && (
        <div style={{
          position: 'absolute', left: `${hover.x * 100}%`, top: -4, transform: 'translate(-50%,-100%)',
          background: '#16180f', color: '#fbf8f2', padding: '5px 9px', borderRadius: 7,
          fontSize: 11.5, whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 5,
        }}>{hover.text}</div>
      )}
    </div>
  );
}

export const KNOT_KEY = KNOT;
