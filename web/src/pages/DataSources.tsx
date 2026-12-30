/** Where every number comes from, and which of them are invented for the demo. */

import { RefreshCw } from 'lucide-react';
import { TODAY } from '../lib/store.ts';
import type { ReadyDhaga } from '../shell/insights.ts';
import { BarList, Box, fmtDay, num } from '../shell/ui.tsx';
import { KV } from '../ui/bits.tsx';

export function DataSources({ d }: { d: ReadyDhaga }) {
  const kinds = new Map<string, number>();
  for (const e of d.events) kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + 1);
  const rows = [...kinds.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));

  return (
    <>
      <div className="grid g-2">
        <Box title="Real">
          <ul className="ticks">
            <li>Taluka boundary, villages, roads, rail, rivers and canals: OpenStreetMap (ODbL)</li>
            <li>Hourly weather, recorded: Open-Meteo ERA5 archive (CC BY 4.0)</li>
            <li>Spray doses and waiting periods: CIB&amp;RC registered label claims</li>
            <li>Government schemes, linked to their official sites</li>
            <li>The leaf model, trained on PlantVillage and PlantDoc photographs. Its test scores are on the Scan screen</li>
          </ul>
        </Box>
        <Box title="Invented for the demo">
          <ul className="ticks">
            <li>All {d.world.plots.length} farmers, their plots and their histories</li>
            <li>The scans, sprays, pickings, bookings and questions already on the record</li>
            <li>Mandi rates and arrivals</li>
            <li>The officer, the drivers and the vehicle numbers</li>
            <li>Yard charges and transport fares</li>
          </ul>
        </Box>
      </div>

      <div className="grid g-2 start">
        <Box title="The event record" sub={`${num(d.events.length)} events. The figures in the app are rebuilt from these.`}>
          <div className="caps"><BarList rows={rows} /></div>
        </Box>
        <Box title="Connection" end={<button className="btn" onClick={() => void d.sync()}><RefreshCw size={14} />Try to sync</button>}>
          <KV k="Relay server" v={d.net === 'live' ? 'connected' : 'not connected'} />
          <KV k="Waiting to send" v={d.waiting} />
          <KV k="Weather" v={d.forecastLive ? 'live forecast' : 'recorded'} />
          <KV k="Demo day" v={fmtDay(TODAY, true)} />
          <p className="foot">Everything is written on this device first, so the app keeps working with no signal.</p>
        </Box>
      </div>
    </>
  );
}
