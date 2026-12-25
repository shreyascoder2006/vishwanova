/**
 * Niphad taluka on a flat, local grid: kilometres east and north of a point near Niphad town.
 *
 * The boundary, the 26 villages, the roads, the Godavari and the Madhyameshwar canals are real, from
 * OpenStreetMap (© OpenStreetMap contributors, ODbL), extracted on 25 December 2026 and simplified by
 * tools/build-geo.mjs. Over a taluka this size the flat-earth error is under 10 metres, which is far
 * smaller than anything the product claims to resolve.
 *
 * Shared maps never draw a plot. Reports are rolled up into 2 km cells first, so what the taluka sees
 * is "three reports in this square near Chandori", never "Kavita Shelke's gat 212 has late blight".
 */

import type { Cell, Point } from './types.ts';

export type Geo = {
  readonly source: string;
  readonly origin: { lat: number; lon: number; kmPerLon: number; kmPerLat: number };
  readonly boundary: readonly Point[];
  readonly villages: readonly { name: string; mr: string; at: Point; town: boolean }[];
  readonly highways: readonly (readonly Point[])[];
  readonly roads: readonly (readonly Point[])[];
  readonly rail: readonly (readonly Point[])[];
  readonly rivers: readonly (readonly Point[])[];
  readonly canals: readonly (readonly Point[])[];
};

/** The side of a privacy cell, in kilometres. */
export const CELL_KM = 2;

export const cellId = (at: Point): string =>
  `${Math.floor(at[0] / CELL_KM)}:${Math.floor(at[1] / CELL_KM)}`;

export const cellCentre = (id: string): Point => {
  const [x, y] = id.split(':').map(Number);
  return [(x + 0.5) * CELL_KM, (y + 0.5) * CELL_KM];
};

export const cellCorners = (id: string): Point[] => {
  const [x, y] = id.split(':').map(Number);
  return [
    [x * CELL_KM, y * CELL_KM],
    [(x + 1) * CELL_KM, y * CELL_KM],
    [(x + 1) * CELL_KM, (y + 1) * CELL_KM],
    [x * CELL_KM, (y + 1) * CELL_KM],
  ];
};

export const distanceKm = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const toLatLon = (geo: Geo, at: Point): { lat: number; lon: number } => ({
  lat: geo.origin.lat + at[1] / geo.origin.kmPerLat,
  lon: geo.origin.lon + at[0] / geo.origin.kmPerLon,
});

/** Bearing the wind is blowing towards, in degrees, from the direction it is reported as coming from. */
export const windVector = (speedKph: number, fromDeg: number): Point => {
  const towards = ((fromDeg + 180) % 360) * (Math.PI / 180);
  return [speedKph * Math.sin(towards), speedKph * Math.cos(towards)];
};

export const nearestVillage = (geo: Geo, at: Point): string =>
  [...geo.villages].sort((a, b) => distanceKm(a.at, at) - distanceKm(b.at, at))[0]?.name ?? '';

export const bounds = (geo: Geo): { minX: number; minY: number; maxX: number; maxY: number } => {
  const xs = geo.boundary.map((p) => p[0]);
  const ys = geo.boundary.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

export const insideTaluka = (geo: Geo, at: Point): boolean => {
  let inside = false;
  const r = geo.boundary;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > at[1] !== yj > at[1] && at[0] < ((xj - xi) * (at[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

export const cellsWithin = (cells: readonly Cell[], at: Point, km: number): Cell[] =>
  cells.filter((c) => distanceKm(c.at, at) <= km);
