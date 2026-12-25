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
  dark?: boolean;
  height?: number;
};

export function Thread({ state, weather, events, day, onDay, dark, height = 118 }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ x: number; text: string } | null>(null);
  const from = state.plot.sownOn;
  const span = Math.max(40, daysBetween(from, day) + 24);
  const W = 1000;
  const H = height;
  const x = (d: string) => (daysBetween(from, d) / span) * W;

  const { rain, path } = useMemo(() => {
    const rows: { d: string; rain: number; wet: number }[] = [];
    for (let i = 0; i <= span; i++) {
      const d = addDays(from, i);
      const s = summarise(weather, d);
      rows.push({ d, rain: s.rain, wet: s.wetHours });
    }
    const maxRain = Math.max(8, ...rows.map((r) => r.rain));
    // The thread itself rides on crop stage: it climbs as the crop grows and dips after picking.
    const stageY = (i: number) => {
      const das = i;
      const t = Math.min(1, das / Math.max(1, span * 0.72));
      return H * 0.62 - Math.sin(t * Math.PI) * H * 0.3;
    };
    const pts = rows.map((_, i) => [(i / span) * W, stageY(i)] as const);
    const d = pts.map(([px, py], i) => {
      if (!i) return `M${px.toFixed(1)},${py.toFixed(1)}`;
      const [qx, qy] = pts[i - 1];
      const mx = (px + qx) / 2;
      return `Q${qx.toFixed(1)},${qy.toFixed(1)} ${mx.toFixed(1)},${((py + qy) / 2).toFixed(1)}`;
    }).join(' ');
    return { rain: rows.map((r) => ({ ...r, h: (r.rain / maxRain) * (H * 0.3) })), path: d };
  }, [from, span, weather, H]);

  const mine = events.filter((e) => e.plotId === state.plot.id && e.on >= from && e.on <= addDays(day, 1) && KNOT[e.kind]);
  const stack = new Map<string, number>();

  const pick = (clientX: number) => {
    if (!onDay || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const i = Math.round(((clientX - r.left) / r.width) * span);
    onDay(addDays(from, Math.max(0, Math.min(span, i))));
  };

  const ink = dark ? '#8e9cbd' : '#8a8470';
  const ground = dark ? '#1b2440' : '#e6ddcb';

  return (
    <div className="strip" style={{ position: 'relative' }}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H + 18}`}
        style={{ cursor: onDay ? 'ew-resize' : 'default', touchAction: 'pan-y' }}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons) pick(e.clientX); }}
        role={onDay ? 'slider' : 'img'}
        aria-label="The season so far"
      >
        {/* rain, the ground the thread runs over */}
        {rain.map((r, i) => r.rain > 0.2 && (
          <rect key={i} x={(i / span) * W - 1.2} y={H - r.h} width={2.4} height={r.h} fill={dark ? '#2f5fa8' : '#9fc0e8'} opacity={0.85} rx={1} />
        ))}
        <line x1={0} y1={H} x2={W} y2={H} stroke={ground} strokeWidth={1.4} />

        {/* the thread */}
        <path d={path} className="thread-line" strokeWidth={3.4} opacity={0.3} />
        <path d={path} className="thread-line" strokeWidth={3.4} strokeDasharray={`${x(day)} ${W}`} />

        {/* knots */}
        {mine.map((e) => {
          const k = KNOT[e.kind];
          const px = x(e.on);
          const n = stack.get(e.on) ?? 0;
          stack.set(e.on, n + 1);
          const py = H * 0.62 - Math.sin(Math.min(1, daysBetween(from, e.on) / Math.max(1, span * 0.72)) * Math.PI) * H * 0.3 - 16 - n * 15;
          const label = `${k.label} · ${e.on}`;
          return (
            <g key={e.id} className="knot" onPointerEnter={() => setHover({ x: px / W, text: label })} onPointerLeave={() => setHover(null)}>
              <line x1={px} y1={py + 7} x2={px} y2={H} stroke={k.colour} strokeWidth={1} opacity={0.4} />
              <circle cx={px} cy={py} r={8.5} fill={dark ? '#0a0d18' : '#fff'} stroke={k.colour} strokeWidth={2.2} />
              <text x={px} y={py + 3.6} textAnchor="middle" fontSize={9} fill={k.colour} fontWeight={700}>{k.glyph}</text>
            </g>
          );
        })}

        {/* today's bead */}
        <g>
          <line x1={x(day)} y1={6} x2={x(day)} y2={H} stroke={dark ? '#e8761a' : '#16180f'} strokeWidth={1.3} strokeDasharray="3 4" opacity={0.7} />
          <circle cx={x(day)} cy={H} r={7} fill="var(--saffron)" stroke={dark ? '#0a0d18' : '#fff'} strokeWidth={2.5} />
        </g>

        <text x={0} y={H + 14} fontSize={11} fill={ink} fontFamily="var(--mono)">{from}</text>
        <text x={W} y={H + 14} fontSize={11} fill={ink} textAnchor="end" fontFamily="var(--mono)">{addDays(from, span)}</text>
      </svg>
      {hover && (
        <div style={{
          position: 'absolute', left: `${hover.x * 100}%`, top: -4, transform: 'translate(-50%,-100%)',
          background: dark ? '#141a2e' : '#16180f', color: '#fbf8f2', padding: '5px 9px', borderRadius: 7,
          fontSize: 11.5, whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 5,
        }}>{hover.text}</div>
      )}
    </div>
  );
}

export const KNOT_KEY = KNOT;
