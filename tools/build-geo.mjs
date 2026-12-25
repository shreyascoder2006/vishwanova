// Turn OpenStreetMap extracts for Niphad taluka (ODbL) into one small file in local kilometres.
//   node tools/build-geo.mjs <dir with places.json, lines.json, admin.json>
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2];
const load = (f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')).elements;
const LAT0 = 20.1, LON0 = 74.07, KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180), KY = 110.57;
const xy = (lat, lon) => [+((lon - LON0) * KX).toFixed(3), +((lat - LAT0) * KY).toFixed(3)];
const simplify = (pts, tol) => { // Douglas-Peucker
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)]; let best = 0, at = 0; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], d = a[0] === b[0] && a[1] === b[1] ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L;
    if (d > best) { best = d; at = i; }
  }
  return best <= tol ? [a, b] : [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
};
const join = (ways) => { // stitch boundary members into one ring
  const segs = ways.map((w) => w.geometry.map((g) => xy(g.lat, g.lon))); const ring = segs.shift(); const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;
  while (segs.length) {
    const end = ring.at(-1), i = segs.findIndex((s) => same(s[0], end) || same(s.at(-1), end)); if (i < 0) break;
    const s = segs.splice(i, 1)[0]; if (!same(s[0], end)) s.reverse(); ring.push(...s.slice(1));
  }
  return ring;
};
const inside = ([x, y], ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const admin = load('admin.json').find((e) => /Niphad/.test(e.tags['name:en'] ?? e.tags.name));
const ring = simplify(join(admin.members.filter((m) => m.type === 'way' && m.role !== 'inner')), 0.06);
const MR = { Lasalgaon: 'लासलगाव', Niphad: 'निफाड', 'Khangaon Thadi': 'खानगाव थडी', Ojhar: 'ओझर', 'Pimpalgaon Basvant': 'पिंपळगाव बसवंत', Devgaon: 'देवगाव', Karanjgaon: 'करंजगाव', Chapadgaon: 'चापडगाव', Saikheda: 'सायखेडा', Chandori: 'चांदोरी', Nagapur: 'नागापूर', Bhendali: 'भेंडाळी', Naithale: 'नैताळे', Karsul: 'कारसूळ', Sakore: 'साकोरे', Vinchur: 'विंचूर', Mhalsakore: 'म्हाळसाकोरे', Bhuse: 'भुसे', Kothure: 'कोठुरे', 'Nandur Madmeshwar': 'नांदूर मध्यमेश्वर', Pimpalas: 'पिंपळस', Shingave: 'शिंगवे', Kotamgaon: 'कोटमगाव', Manjargaon: 'मांजरगाव', Dindori: 'दिंडोरी', Lakhalgaon: 'लाखलगाव', Jopul: 'जोपूळ', Mohadi: 'मोहाडी', Korhate: 'कोऱ्हाटे', Shilapur: 'शिलापूर', Hiwargaon: 'हिवरगाव' };
const seen = new Set();
const villages = load('places.json').map((e) => ({ name: e.tags['name:en'] ?? e.tags.name, at: xy(e.lat, e.lon), town: e.tags.place === 'town' }))
  .filter((v) => inside(v.at, ring) && !seen.has(v.name) && seen.add(v.name)).map((v) => ({ ...v, name: v.name === 'Pimpalgaon Basvant' ? 'Pimpalgaon Baswant' : v.name, mr: MR[v.name] ?? v.name }));
const lines = load('lines.json'); const box = (p) => p[0] > -26 && p[0] < 26 && p[1] > -20 && p[1] < 20;
const pick = (f, tol, min) => lines.filter(f).map((w) => simplify(w.geometry.map((g) => xy(g.lat, g.lon)), tol)).filter((l) => l.length >= 2 && l.some(box) && l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0) > min);
const out = {
  source: '© OpenStreetMap contributors, ODbL. Extracted 25 Dec 2026.', origin: { lat: LAT0, lon: LON0, kmPerLon: KX, kmPerLat: KY }, boundary: ring, villages,
  highways: pick((w) => ['trunk', 'motorway', 'primary'].includes(w.tags.highway), 0.05, 0.15), roads: pick((w) => w.tags.highway === 'secondary', 0.05, 0.3),
  rail: pick((w) => w.tags.railway, 0.05, 0.8), rivers: pick((w) => w.tags.waterway === 'river', 0.05, 0.5), canals: pick((w) => w.tags.waterway === 'canal', 0.06, 1),
};
writeFileSync('data/niphad.json', JSON.stringify(out));
console.log(ring.length, 'boundary points;', villages.map((v) => v.name).join(', '), Object.fromEntries(['highways', 'roads', 'rail', 'rivers', 'canals'].map((k) => [k, out[k].length])), JSON.stringify(out).length, 'bytes');
