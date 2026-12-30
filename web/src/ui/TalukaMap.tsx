/**
 * Niphad taluka, drawn as a daylight survey map.
 *
 * Everything structural here is real: the taluka boundary, the 26 villages, the highways and the
 * Lasalgaon rail line, the Godavari, and the Madhyameshwar canals that most of these orchards draw
 * from (OpenStreetMap, ODbL). Everything that moves is derived: the cells, the plume, the wind.
 *
 * No individual plot is ever drawn. Reports are rolled up to 2 km cells first, so the officer sees
 * "this square has three reports", never a named farmer's orchard.
 */

import { useMemo, useRef, useState } from 'react';
import type { Cell, Point, Season } from '../../../shared/types.ts';
import type { Geo } from '../../../shared/geo.ts';
import { bounds, cellCorners, windVector } from '../../../shared/geo.ts';
import type { SpreadRun } from '../../../shared/spread.ts';

export type Layer = 'radar' | 'wave' | 'water' | 'runs';

export const LEVEL: Record<Cell['level'], string> = {
  clear: '#e9e7de',
  watch: '#a9d8b4',
  warning: '#f6bd4a',
  outbreak: '#e2483d',
};

type Props = {
  geo: Geo;
  season: Season;
  spread?: SpreadRun;
  layer: Layer;
  showWind: boolean;
  hour: number;
  onCell?: (c: Cell) => void;
  selected?: string;
  heroAt?: Point;
  /** A thumbnail: name the towns only, large enough to read. */
  compact?: boolean;
};

export function TalukaMap({ geo, season, spread, layer, showWind, hour, onCell, selected, heroAt, compact }: Props) {
  const b = useMemo(() => bounds(geo), [geo]);
  const pad = 1.5;
  const vb = { x: b.minX - pad, y: b.minY - pad, w: b.maxX - b.minX + pad * 2, h: b.maxY - b.minY + pad * 2 };
  // north is up: flip y
  const Y = (y: number) => vb.y + vb.h - (y - vb.y);
  const d = (line: readonly Point[]) => line.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${Y(p[1]).toFixed(2)}`).join(' ');
  const ref = useRef<SVGSVGElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);

  const exposure = useMemo(() => new Map(spread?.exposures.map((e) => [e.cellId, e]) ?? []), [spread]);
  const waveByVillage = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of season.wave.slice(0, 2)) for (const v of w.byVillage) m.set(v.village, (m.get(v.village) ?? 0) + v.crates);
    return m;
  }, [season.wave]);
  const waterByVillage = useMemo(() => new Map(season.water.byVillage.map((v) => [v.village, v.savedMl])), [season.water]);
  const maxWave = Math.max(1, ...waveByVillage.values());
  const maxWater = Math.max(0.01, ...waterByVillage.values());

  const wind = spread?.timeline[Math.min(hour, (spread?.timeline.length ?? 1) - 1)];
  const [wx, wy] = wind ? windVector(wind.windKph, wind.dirDeg) : [0, 0];

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <svg ref={ref} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} style={{ width: '100%', height: '100%', display: 'block' }} role="img" aria-label="Niphad taluka">
        <defs>
          <radialGradient id="glow" cx="50%" cy="50%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#f3f1e8" />
          </radialGradient>
          <pattern id="hatch" width="0.7" height="0.7" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
            <line x1="0" y1="0" x2="0" y2="0.7" stroke="#a8261e" strokeWidth="0.11" opacity="0.7" />
          </pattern>
          <clipPath id="taluka"><path d={d(geo.boundary)} /></clipPath>
        </defs>

        <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#glow)" />
        <path d={d(geo.boundary)} fill="#fdfcf7" stroke="none" />

        <g clipPath="url(#taluka)">
          {/* cells */}
          {season.cells.map((c) => {
            const pts = cellCorners(c.id);
            const ex = exposure.get(c.id);
            const vWave = waveByVillage.get(c.village) ?? 0;
            const vWater = waterByVillage.get(c.village) ?? 0;
            const fill =
              layer === 'radar' ? LEVEL[c.level]
              : layer === 'wave' ? `rgba(214,122,20,${0.10 + 0.65 * (vWave / maxWave)})`
              : layer === 'water' ? `rgba(29,122,76,${0.08 + 0.62 * (vWater / maxWater)})`
              : '#eeebe0';
            return (
              <g key={c.id}>
                <path
                  data-cell={c.id}
                  d={d(pts)} fill={fill} stroke={selected === c.id ? '#1d2235' : '#ffffff'} strokeWidth={selected === c.id ? 0.18 : 0.12}
                  style={{ cursor: onCell ? 'pointer' : 'default' }}
                  onClick={() => onCell?.(c)}
                  onPointerEnter={(e) => {
                    const r = ref.current!.getBoundingClientRect();
                    setTip({
                      x: e.clientX - r.left, y: e.clientY - r.top,
                      lines: [
                        `${c.village} · cell ${c.id}`,
                        `${c.plots} plots, ${c.reports} reporting`,
                        layer === 'radar' ? `Level: ${c.level}` : layer === 'wave' ? `${vWave.toLocaleString('en-IN')} crates due` : layer === 'water' ? `${vWater.toFixed(2)} ML kept` : '',
                        ex ? `72-hour exposure ${(ex.score * 100).toFixed(0)}%, peaks hour ${ex.peakHour}` : '',
                      ].filter(Boolean),
                    });
                  }}
                  onPointerLeave={() => setTip(null)}
                />
                {layer === 'radar' && ex && ex.score > 0.08 && (
                  <path d={d(pts)} fill="url(#hatch)" opacity={Math.min(0.95, 0.25 + ex.score)} pointerEvents="none" />
                )}
              </g>
            );
          })}

          {/* water */}
          {geo.canals.map((l, i) => <path key={`c${i}`} d={d(l)} fill="none" stroke="#6cb2e6" strokeWidth={0.1} opacity={0.95} />)}
          {geo.rivers.map((l, i) => <path key={`r${i}`} d={d(l)} fill="none" stroke="#2b80c5" strokeWidth={0.18} opacity={0.95} />)}
          {/* roads and rail */}
          {geo.roads.map((l, i) => <path key={`s${i}`} d={d(l)} fill="none" stroke="#c9c1ac" strokeWidth={0.07} opacity={0.8} />)}
          {geo.highways.map((l, i) => <path key={`h${i}`} d={d(l)} fill="none" stroke="#9e9378" strokeWidth={0.11} opacity={0.85} />)}
          {geo.rail.map((l, i) => <path key={`t${i}`} d={d(l)} fill="none" stroke="#8a73b5" strokeWidth={0.09} strokeDasharray="0.5 0.3" opacity={0.85} />)}

          {/* the wind, as streamers running the way it blows */}
          {showWind && wind && (() => {
            const speed = Math.max(1, wind.windKph);
            const ux = wx / speed;
            const uy = wy / speed;
            const len = 0.55 + (wind.windKph / 36) * 1.6;
            return (
              <g style={{ pointerEvents: 'none' }}>
                {Array.from({ length: 230 }, (_, i) => {
                  const gx = vb.x + (((i * 7919) % 997) / 997) * vb.w;
                  const gy = vb.y + (((i * 6151) % 991) / 991) * vb.h;
                  const dur = 2.2 + (((i * 37) % 17) / 17) * 1.8;
                  return (
                    <line
                      key={i} x1={gx} y1={gy} x2={gx + ux * len} y2={gy - uy * len}
                      stroke="#3d6f9f" strokeWidth={0.06} strokeLinecap="round"
                      strokeDasharray={`${(len * 0.42).toFixed(2)} ${(len * 0.58).toFixed(2)}`} opacity={0.42}
                    >
                      <animate attributeName="stroke-dashoffset" from={len} to={0} dur={`${dur}s`} repeatCount="indefinite" />
                    </line>
                  );
                })}
              </g>
            );
          })()}
        </g>

        <path d={d(geo.boundary)} fill="none" stroke="#7d745d" strokeWidth={0.15} />

        {/* villages */}
        {geo.villages.map((v) => (
          <g key={v.name} pointerEvents="none">
            <circle cx={v.at[0]} cy={Y(v.at[1])} r={v.town ? 0.24 : 0.15} fill={v.town ? '#e8761a' : '#4a5169'} stroke="#fff" strokeWidth={0.07} />
            <text x={v.at[0] + 0.32} y={Y(v.at[1]) + 0.15} display={compact && !v.town ? 'none' : undefined} fontSize={compact ? 0.95 : v.town ? 0.58 : 0.45} fill={v.town ? '#1d2235' : '#3a4158'} stroke="#fff" strokeWidth={0.14} strokeLinejoin="round" paintOrder="stroke" fontFamily="var(--sans)" fontWeight={v.town ? 700 : 600}>{v.name}</text>
          </g>
        ))}

        {/* two kilometres, drawn in map units so it stays true at any size */}
        <g stroke="#6f758b" strokeWidth={0.08} pointerEvents="none">
          <path d={`M${vb.x + vb.w - 3},${vb.y + vb.h - 0.7}h2M${vb.x + vb.w - 3},${vb.y + vb.h - 0.95}v0.5M${vb.x + vb.w - 1},${vb.y + vb.h - 0.95}v0.5`} fill="none" />
          <text x={vb.x + vb.w - 2} y={vb.y + vb.h - 1.05} fontSize={0.7} fill="#6f758b" stroke="none" textAnchor="middle" fontFamily="var(--mono)">2 km</text>
        </g>

        {heroAt && (
          <g pointerEvents="none">
            <circle cx={heroAt[0]} cy={Y(heroAt[1])} r={0.55} fill="none" stroke="#e8761a" strokeWidth={0.1}>
              <animate attributeName="r" values="0.4;1.1;0.4" dur="2.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;0;1" dur="2.6s" repeatCount="indefinite" />
            </circle>
            <circle cx={heroAt[0]} cy={Y(heroAt[1])} r={0.2} fill="#e8761a" />
          </g>
        )}
      </svg>

      {tip && (
        <div style={{
          position: 'absolute', left: tip.x + 14, top: tip.y + 10, background: '#fff', border: '1px solid var(--border-2)', boxShadow: '0 12px 30px rgba(64,48,20,.16)',
          borderRadius: 9, padding: '8px 11px', fontSize: 11.5, color: 'var(--text-2)', pointerEvents: 'none', maxWidth: 240, lineHeight: 1.45, zIndex: 30,
        }}>
          {tip.lines.map((l, i) => <div key={i} style={{ fontWeight: i === 0 ? 700 : 400, color: i === 0 ? 'var(--text)' : undefined }}>{l}</div>)}
        </div>
      )}
    </div>
  );
}
