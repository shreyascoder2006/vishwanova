import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useDhaga } from './lib/store.ts';
import { Phone } from './phone/Phone.tsx';
import { Board } from './board/Board.tsx';
import './styles.css';

type View = 'split' | 'phone' | 'board';

function App() {
  const d = useDhaga();
  // Every screen has an address: #/board/wave, #/phone/scan. The deck, the report and the demo
  // recording all point straight at a screen instead of clicking their way to it.
  const hash = () => window.location.hash.replace(/^#\/?/, '').split('/');
  const [view, setView] = useState<View>(() => {
    const v = hash()[0];
    if (v === 'phone' || v === 'board' || v === 'split') return v;
    return window.innerWidth < 1050 ? 'phone' : 'split';
  });
  const [opened, setOpened] = useState(() => sessionStorage.getItem('dhaga:seen') === '1' || !!window.location.hash);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === '1') setView('phone');
      if (e.key === '2') setView('board');
      if (e.key === '3') setView('split');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  if (!opened) return <Cover onOpen={() => { setOpened(true); sessionStorage.setItem('dhaga:seen', '1'); }} ready={d.ready} />;

  return (
    <div className="shell" data-view={view}>
      <div className="switcher">
        <button data-on={view === 'phone'} onClick={() => setView('phone')}>Farmer</button>
        <button data-on={view === 'split'} onClick={() => setView('split')}>Both</button>
        <button data-on={view === 'board'} onClick={() => setView('board')}>Taluka board</button>
      </div>
      {view !== 'board' && <Phone d={d} tab={hash()[0] === 'phone' ? hash()[1] : undefined} />}
      {view !== 'phone' && <Board d={d} layer={hash()[0] === 'board' ? hash()[1] : undefined} />}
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
          dose from the government's own label list, a spray window taken from live wind and rain, a
          waiting period that moves the picking date, a cell on the taluka's pest radar, a warning for
          the villages downwind, a reserved place on a vehicle at a fare agreed in advance, and a sale
          slip checked line by line — all of it one record, in Marathi and English.
        </p>
        <button className="act saffron cover-go" onClick={onOpen} disabled={!ready}>
          {ready ? 'Open the prototype' : 'Loading the season…'}
        </button>
        <div className="cover-foot">
          Team Outliers · DJ Sanghvi College of Engineering · press 1 / 2 / 3 to switch surfaces
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
