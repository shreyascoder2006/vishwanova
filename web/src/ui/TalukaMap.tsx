/**
 * Niphad taluka, drawn as light on dark.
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

const LEVEL: Record<Cell['level'], string> = {
  clear: '#1b2440',
  watch: '#3d6a4e',
  warning: '#b8831f',
  outbreak: '#c7372f',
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
};

export function TalukaMap({ geo, season, spread, layer, showWind, hour, onCell, selected, heroAt }: Props) {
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
            <stop offset="0%" stopColor="#1d2a4d" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#0a0d18" stopOpacity="0" />
          </radialGradient>
          <filter id="soft"><feGaussianBlur stdDeviation="0.22" /></filter>
          <pattern id="hatch" width="0.7" height="0.7" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
            <line x1="0" y1="0" x2="0" y2="0.7" stroke="#c7372f" strokeWidth="0.16" opacity="0.75" />
          </pattern>
          <clipPath id="taluka"><path d={d(geo.boundary)} /></clipPath>
        </defs>

        <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#glow)" />
        <path d={d(geo.boundary)} fill="#0e1424" stroke="none" />

        <g clipPath="url(#taluka)">
          {/* cells */}
          {season.cells.map((c) => {
            const pts = cellCorners(c.id);
            const ex = exposure.get(c.id);
            const vWave = waveByVillage.get(c.village) ?? 0;
            const vWater = waterByVillage.get(c.village) ?? 0;
            const fill =
              layer === 'radar' ? LEVEL[c.level]
              : layer === 'wave' ? `rgba(255,194,77,${0.08 + 0.55 * (vWave / maxWave)})`
              : layer === 'water' ? `rgba(69,227,155,${0.08 + 0.5 * (vWater / maxWater)})`
              : '#16203a';
            return (
              <g key={c.id}>
                <path
                  d={d(pts)} fill={fill} stroke={selected === c.id ? '#e8761a' : '#0a0d18'} strokeWidth={selected === c.id ? 0.18 : 0.06}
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
          {geo.canals.map((l, i) => <path key={`c${i}`} d={d(l)} fill="none" stroke="#2f7fd4" strokeWidth={0.1} opacity={0.75} />)}
          {geo.rivers.map((l, i) => <path key={`r${i}`} d={d(l)} fill="none" stroke="#5fc7ff" strokeWidth={0.16} opacity={0.9} />)}
          {/* roads and rail */}
          {geo.roads.map((l, i) => <path key={`s${i}`} d={d(l)} fill="none" stroke="#3b4a72" strokeWidth={0.07} opacity={0.5} />)}
          {geo.highways.map((l, i) => <path key={`h${i}`} d={d(l)} fill="none" stroke="#6d7ba1" strokeWidth={0.11} opacity={0.8} />)}
          {geo.rail.map((l, i) => <path key={`t${i}`} d={d(l)} fill="none" stroke="#8d7ab1" strokeWidth={0.09} strokeDasharray="0.5 0.3" opacity={0.85} />)}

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
                      stroke="#7fd4ff" strokeWidth={0.07} strokeLinecap="round"
                      strokeDasharray={`${(len * 0.42).toFixed(2)} ${(len * 0.58).toFixed(2)}`} opacity={0.62}
                    >
                      <animate attributeName="stroke-dashoffset" from={len} to={0} dur={`${dur}s`} repeatCount="indefinite" />
                    </line>
                  );
                })}
              </g>
            );
          })()}
        </g>

        <path d={d(geo.boundary)} fill="none" stroke="#5a6b96" strokeWidth={0.13} />

        {/* villages */}
        {geo.villages.map((v) => (
          <g key={v.name} pointerEvents="none">
            <circle cx={v.at[0]} cy={Y(v.at[1])} r={v.town ? 0.26 : 0.16} fill={v.town ? '#ffc24d' : '#aab6d4'} opacity={0.95} filter="url(#soft)" />
            <text x={v.at[0] + 0.32} y={Y(v.at[1]) + 0.14} fontSize={v.town ? 0.52 : 0.4} fill={v.town ? '#ffe2a8' : '#8f9dbe'} fontFamily="var(--sans)" fontWeight={v.town ? 700 : 500}>{v.name}</text>
          </g>
        ))}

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
          position: 'absolute', left: tip.x + 14, top: tip.y + 10, background: 'rgba(7,10,18,.95)', border: '1px solid #2a3350',
          borderRadius: 9, padding: '8px 11px', fontSize: 11.5, color: '#cfd8ee', pointerEvents: 'none', maxWidth: 240, lineHeight: 1.45, zIndex: 30,
        }}>
          {tip.lines.map((l, i) => <div key={i} style={{ fontWeight: i === 0 ? 700 : 400, color: i === 0 ? '#fff' : undefined }}>{l}</div>)}
        </div>
      )}
    </div>
  );
}
