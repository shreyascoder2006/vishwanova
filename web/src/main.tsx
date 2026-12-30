import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useDhaga } from './lib/store.ts';
import { Phone } from './phone/Phone.tsx';
import { Board } from './board/Board.tsx';
import { Sidebar, TopBar, type Counts } from './shell/Shell.tsx';
import { PAGES, isLayer, readHash, type PageId, type Route } from './shell/routes.ts';
import { questionsOf, waitingQuestions, type ReadyDhaga } from './shell/insights.ts';
import { Overview } from './pages/Overview.tsx';
import { Lots, Market, Weather } from './pages/Operations.tsx';
import { Library, Questions, Schemes, Warnings } from './pages/Advisory.tsx';
import { DataSources } from './pages/DataSources.tsx';
import './styles.css';
import './shell/shell.css';

function useMedia(query: string): boolean {
  const [hit, setHit] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setHit(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return hit;
}

function App() {
  const d = useDhaga();
  // Every screen has an address: #/board/wave, #/phone/scan. The deck, the report and the demo
  // recording all point straight at a screen instead of clicking their way to it.
  const [route, setRoute] = useState<Route>(() => readHash() ?? { page: window.innerWidth < 820 ? 'phone' : 'overview' });
  const [opened, setOpened] = useState(() => sessionStorage.getItem('dhaga:seen') === '1' || !!window.location.hash);
  const [drawer, setDrawer] = useState(false);
  const [choice, setChoice] = useState<string | null>(() => localStorage.getItem('dhaga:side'));
  const tight = useMedia('(max-width: 1200px)');
  const mobile = useMedia('(max-width: 820px)');
  const page = route.page;
  // Until the user says otherwise, the sidebar folds to icons whenever the screen needs the room.
  const collapsed = !mobile && (choice ? choice === 'min' : tight || page === 'split');

  const go = useCallback((next: PageId) => {
    setDrawer(false);
    setRoute({ page: next });
    window.location.hash = PAGES[next].path;
  }, []);

  useEffect(() => {
    const on = () => { const r = readHash(); if (r) setRoute(r); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      // Typing a digit into a question or a search box must not change the screen.
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element | null)?.closest?.('input, textarea, select')) return;
      if (e.key === '1') go('phone');
      if (e.key === '2') go('radar');
      if (e.key === '3') go('split');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [go]);

  const waiting = useMemo(() => (d.world ? waitingQuestions(questionsOf(d.events, d.world)).length : 0), [d.events, d.world]);
  const counts: Counts = {
    radar: { n: d.season?.cells.filter((c) => c.level === 'outbreak').length ?? 0, tone: 'bad' },
    questions: { n: waiting },
  };

  if (!opened) return <Cover onOpen={() => { setOpened(true); sessionStorage.setItem('dhaga:seen', '1'); }} ready={d.ready} />;

  const ready = d.geo && d.weather && d.world && d.season ? (d as ReadyDhaga) : null;

  const screen = () => {
    if (!ready) return <div className="loading">Loading the season…</div>;
    if (isLayer(page)) return <Board d={d} layer={page} onLayer={go} />;
    if (page === 'phone') return <Phone d={d} tab={route.sub} />;
    if (page === 'split') return <div className="split"><Phone d={d} /><Board d={d} paired /></div>;
    return (
      <div className="page" key={page}>
        <div className="page-in">
          {page === 'overview' && <Overview d={ready} go={go} />}
          {page === 'weather' && <Weather d={ready} />}
          {page === 'market' && <Market d={ready} />}
          {page === 'lots' && <Lots d={ready} />}
          {page === 'questions' && <Questions d={ready} />}
          {page === 'warnings' && <Warnings d={ready} />}
          {page === 'library' && <Library />}
          {page === 'schemes' && <Schemes />}
          {page === 'data' && <DataSources d={ready} />}
        </div>
      </div>
    );
  };

  return (
    <div className="app" data-collapsed={collapsed} data-drawer={drawer}>
      <Sidebar
        page={page} go={go} counts={counts} collapsed={collapsed} mobile={mobile}
        onToggle={() => {
          if (mobile) return setDrawer(false);
          const next = collapsed ? 'full' : 'min';
          localStorage.setItem('dhaga:side', next);
          setChoice(next);
        }}
      />
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} role="presentation" />}
      <main className="main">
        <TopBar page={page} d={d} onMenu={() => setDrawer(true)} />
        {screen()}
      </main>
    </div>
  );
}

/** The cover: the thread draws itself, once. */
function Cover({ onOpen, ready }: { onOpen: () => void; ready: boolean }) {
  return (
    <div className="cover">
      <svg className="cover-thread" viewBox="0 0 1200 420" preserveAspectRatio="none" aria-hidden>
        <path d="M-20 300 C 180 300, 220 120, 380 150 S 560 330, 700 250 S 900 90, 1080 170 S 1220 250, 1240 240" />
      </svg>
      <div className="cover-in">
        <div className="cover-kicker">VishwaNova 2.0 · smart crop advisory, Niphad taluka, Nashik</div>
        <h1>Dhaga<span>धागा</span></h1>
        <p className="cover-line">One thread from leaf to mandi.</p>
        <p className="cover-line mr">पानापासून बाजारापर्यंत एकच धागा.</p>
        <p className="cover-body">
          A leaf photographed in a field with no signal becomes a named disease on the phone itself, a
          dose from the government's own label list, a spray window worked out from hourly wind and rain, a
          waiting period that moves the picking date, a cell on the taluka's pest radar, a warning for
          the villages downwind, a reserved place on a vehicle at a fare agreed in advance, and a sale
          slip checked line by line — all of it one record, in Marathi and English.
        </p>
        <button className="act saffron cover-go" onClick={onOpen} disabled={!ready}>
          {ready ? 'Open the prototype' : 'Loading the season…'}
        </button>
        <div className="cover-foot">
          Team Outliers · DJ Sanghvi College of Engineering · press 1, 2 or 3 to switch screens
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
