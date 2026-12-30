/** The frame around every screen: the sidebar on the left and the title bar on top. */

import { CalendarDays, CloudRain, Menu, PanelLeftClose, PanelLeftOpen, Wifi, WifiOff, Wind, X } from 'lucide-react';
import { summarise } from '../../../shared/weather.ts';
import { TODAY, type Dhaga } from '../lib/store.ts';
import { GROUPS, PAGES, type PageId } from './routes.ts';
import { fmtDay } from './ui.tsx';
import { asset } from '../lib/api.ts';

export type Counts = Partial<Record<PageId, { n: number; tone?: 'bad' }>>;

export function Sidebar({ page, go, collapsed, mobile, onToggle, counts }: {
  page: PageId; go: (p: PageId) => void; collapsed: boolean; mobile: boolean; onToggle: () => void; counts: Counts;
}) {
  const toggle = mobile ? 'Close menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  return (
    <aside className="side">
      <div className="side-brand">
        <img src={asset('thread.svg')} alt="" className="side-mark" />
        <div className="side-text">
          <div className="side-name">Dhaga<span>धागा</span></div>
          <div className="side-org">Niphad taluka, Nashik</div>
        </div>
      </div>

      <nav className="side-nav" aria-label="Main">
        {GROUPS.map((g) => (
          <div className="side-group" key={g.name}>
            <h6>{g.name}</h6>
            {g.pages.map((id) => {
              const { label, icon: Icon } = PAGES[id];
              const count = counts[id];
              return (
                <button
                  key={id} className="side-link" data-nav={id} aria-current={page === id ? 'page' : undefined}
                  aria-label={label} title={collapsed ? label : undefined} onClick={() => go(id)}
                >
                  <Icon size={18} strokeWidth={1.9} />
                  <span className="side-text">{label}</span>
                  {!!count?.n && <span className={`side-count ${count.tone ?? ''}`}>{count.n}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="side-foot">
        <div className="side-user">
          <span className="side-avatar">SD</span>
          <div className="side-text">
            <strong>S. R. Deshmukh</strong>
            <small>Extension officer · demo person</small>
          </div>
        </div>
        <button className="side-link side-toggle" onClick={onToggle} aria-label={toggle}>
          {mobile ? <X size={18} /> : collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          <span className="side-text">{mobile ? 'Close menu' : 'Collapse'}</span>
        </button>
      </div>
    </aside>
  );
}

export function TopBar({ page, d, onMenu }: { page: PageId; d: Dhaga; onMenu: () => void }) {
  const today = d.weather ? summarise(d.weather, d.day) : undefined;
  const { title, sub } = PAGES[page];
  return (
    <header className="top">
      <button className="icon-btn menu-btn" onClick={onMenu} aria-label="Open menu"><Menu size={18} /></button>
      <div className="top-title">
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="top-chips">
        {d.day !== TODAY && <button className="chip act-chip" onClick={() => d.setDay(TODAY)}>Back to today</button>}
        <span className="chip"><CalendarDays size={14} />{fmtDay(d.day, true)}</span>
        {today && <span className="chip wx" title="Rain today"><CloudRain size={14} />{today.rain.toFixed(1)} mm</span>}
        {today && <span className="chip wx" title="Strongest wind today"><Wind size={14} />{today.windMax.toFixed(0)} kph</span>}
        <span className={`chip wx ${d.net === 'live' ? 'live' : ''}`}>
          {d.net === 'live' ? <Wifi size={14} /> : <WifiOff size={14} />}
          {d.net === 'live' ? 'Relay live' : 'Standalone'}
        </span>
      </div>
    </header>
  );
}
