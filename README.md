# Dhaga · धागा

**One thread from leaf to mandi.** · *पानापासून बाजारापर्यंत एकच धागा.*

A working prototype for **Niphad taluka, Nashik**: smart crop advisory, on-device crop disease
detection, Marathi query support, a measured sustainable-practice layer, and pooled harvest
transport — built on **one farmer record** rather than six separate apps.

Built for **VishwaNova 2.0**, MIT World Peace University, Pune, by **Team Outliers**.

---

## Run it

```bash
npm install
npm run dev          # http://localhost:5180
```

No server, no database, no API key. The leaf model, the sale-slip reader and the whole season
engine run in the page. Or open a hosted copy — the same build, on two hosts:

| | |
|---|---|
| **[dhaga-flame.vercel.app](https://dhaga-flame.vercel.app/)** | Vercel. Connected to this repository, so every push to `main` redeploys it. |
| **[shreyascoder2006.github.io/vishwanova](https://shreyascoder2006.github.io/vishwanova/)** | GitHub Pages, from the `gh-pages` branch. Also carries the demo film, the report and the deck. |

`vercel.json` holds the whole deployment: build with `npm run build` into `dist/`, one rewrite so
every address lands on the app, and long cache lives for the hashed assets and the 11.9 MB leaf
model. `.vercelignore` keeps the film, the Python tools and the build workshop out of the upload,
so what ships is the app and nothing else.

Eighteen screens — thirteen officer pages and five phone tabs — each with its own address:

| Address | Shows |
|---|---|
| `#/overview` | the officer's dashboard: what needs attention today |
| `#/board/radar` | taluka pest radar and the 72-hour plume |
| `#/board/wave` | harvest wave by village and week |
| `#/board/water` | water kept in the ground |
| `#/board/runs` | vehicles, capacity and chain of custody |
| `#/weather` | spray windows, wet-leaf hours, disease pressure |
| `#/market` | mandi rates and the agreed yard charges |
| `#/lots` | every picked lot, its residue status and custody |
| `#/questions` | what the app could not answer, by village |
| `#/warnings` | villages downwind, and the warning log |
| `#/library` | the CIB&RC dose table and the nutrient cards |
| `#/schemes` | the five schemes and their official links |
| `#/data` | what is real, what is invented, the event record |
| `#/phone/today` | the farmer's Today card |
| `#/phone/scan` | on-device leaf detection |
| `#/phone/ask` | Marathi question answering |
| `#/phone/grow` | practices, schemes, water commons |
| `#/phone/market` | rates, transport, sale-slip check |
| `#/split` | both surfaces at once |

---

## The one design decision

**Nothing derived is ever stored.**

The phone and the taluka board each hold the same three inputs — the map, the weather and the event
record — and rebuild the entire season from them whenever any one of the three changes. There is no
table of "current disease level", no cached cell colour, no stored advisory.

That is why a photographed leaf becomes a changed cell on the taluka board with no code anywhere
that updates a cell, and why the waiting period on a spray reaches the picking date and blocks a lot
from sale three weeks later. It is also why dragging the season thread back to any past day
recomputes every screen to what was known then.

---

## What is in here

```
shared/      the engine — pure functions over (map, weather, events)
  rules.ts       pesticide doses, copied from the CIB&RC registered label lists
  season.ts      stage, soil water, disease, cells, harvest wave, water commons
  advisory.ts    what to tell the farmer today, and why
  spread.ts      Gaussian plume on the 2 km grid, driven by the recorded wind and rain
  transport.ts   capacity reservation, fare split, status, chain of custody
  patti.ts       sale-slip arithmetic against an agreed rate card
  ask.ts         Marathi/English query routing, answering, escalation
  practice.ts    measured practices and scheme eligibility
  events.ts      hybrid logical clocks, merge, canonical form, hash chain
  geo.ts         2 km cells, distance, wind vectors, the privacy boundary
  weather.ts     hourly series, leaf wetness, dry spray windows, wash-off

web/         the two surfaces (React 19 + Vite)
  src/phone/     the farmer's phone — paper white, one accent, 17 px floor
  src/shell/     the officer's shell: sidebar, routes, header
  src/pages/     the thirteen officer pages
  src/board/     the taluka map board — radar, wave, water, transport
  src/ui/        the season thread, the taluka map
  src/lib/       on-device model, OCR, voice, outbox, store

ml/          training and export (PyTorch → ONNX)
tools/       data builders, the deck, the report, the demo recorder
data/        Niphad geometry and the season's recorded weather
docs/        deck, report, demo video, screenshots
```

---

## The leaf model, honestly

| Test set | Leaves | Top-1 | Top-2 | ECE after calibration |
|---|---|---|---|---|
| PlantVillage lab, held out | 888 | **96.3%** | 99.3% | 0.025 |
| PlantDoc field, never trained on | 2,337 | **22.0%** | 41.6% | 0.534 |

The second row is the one that matters, and it is low for a reason we found late. 22.0% is measured
on 2,337 leaves from 617 photographs, none of which any training crop came from (95% range
18.8–25.1%, resampling whole photographs). Published PlantVillage → PlantDoc transfer is 20–31%
(Singh et al., 2020).

Two earlier numbers of ours were wrong. **85.5%** leaked: PlantDoc gives several bounding boxes per
photograph, and the split had carved validation out of the same photographs the training crops came
from. **About 26%** was meaningless too: the mirror of PlantDoc we trained from holds the same
photographs as the one we tested on, and **seven of its ten field names are swapped** — so the model
learnt wrong names for field photographs. The three classes that were named correctly in training
are the three it can still do (septoria 72%, early blight 40%, leaf mould 32%); the seven swapped
ones sit near or below one in ten. Correctly named training data is the first thing a pilot fixes.

The 70% bar works on lab photographs (it answers 94.7% of them and is right on 98.3% of those) and
does **not** protect anyone on field photographs (63.0% answered, 23.1% right) — the model is about
as often wrong when it is confident as when it is not. `metrics.json` says so, and so does the app.

**So the product is built to be wrong safely.** Below 70% it names nothing, shows what it was
weighing, and tells the farmer to ask the extension officer — nothing is uploaded, ever. Both scores
are printed inside the app, under the result.

MobileNetV3-Large with a single linear head, so the class activation map falls out of the same
forward pass. ONNX opset 17, 11.9 MB, parity with PyTorch to 1.4 × 10⁻⁶, about a third of a second
in the browser. Scored by [`ml/score_field.py`](ml/score_field.py), which trains nothing.

---

## Safety: no generated doses

Every product, dose, water volume and waiting period comes from the Government of India's
**Central Insecticides Board & Registration Committee** lists of registered label claims —
*Major Uses of Pesticides*, fungicides and insecticides, as on **30 September 2026**, from
[ppqs.gov.in](https://ppqs.gov.in). Each row in [`shared/rules.ts`](shared/rules.ts) carries the
source line it was taken from.

No language model is permitted anywhere in the path between a detected disease and a recommended
spray. An agronomist must sign the table off before any real farmer sees a dose from it.

---

## Privacy

Reports are aggregated to **2 km cells** before they reach the taluka board, and the response the
board receives carries no plot identifiers. The officer can act on a pocket of disease without being
able to name whose field reported it. This is the shape of the data that crosses the boundary, not a
setting.

---

## What is real and what is not

| | |
|---|---|
| **Real** | Taluka boundary, 26 villages, highways, rail, the Godavari and the Madhyameshwar canals — OpenStreetMap, ODbL |
| **Real** | 4,968 recorded hourly rows of weather for 20.14 N, 74.04 E, 1 June – 24 December 2026 — Open-Meteo ERA5, CC BY 4.0. Recorded, not a live forecast; the screen says so |
| **Real** | Pesticide doses and waiting periods — CIB&RC, 30.09.2026 |
| **Real** | The leaf model and its measured accuracy |
| **Synthetic** | 214 farmers, their plots and their season's events, from a fixed seed against the real weather. Every `Person` carries `synthetic: true` |
| **Simulated** | Market rates (Agmarknet needs a data.gov.in key), transport runs and fares, APMC rate cards |

Every panel in the app is tagged — recorded, simulated or on this phone — so the screen always says
which it is showing, and `#/data` lists the lot. There is no server: both surfaces run in one
browser, so the prototype shows one record shared between two screens, not two devices syncing.

---

## Submission

| | |
|---|---|
| Live prototype | [dhaga-flame.vercel.app](https://dhaga-flame.vercel.app/) · [mirror on GitHub Pages](https://shreyascoder2006.github.io/vishwanova/) |
| Presentation | [`docs/Dhaga_VishwaNova_TeamOutliers.pptx`](docs/) — 10 slides, built on the organisers' own VishwaNova 2.0 template |
| Project report | [`docs/Dhaga_Project_Report_TeamOutliers.pdf`](docs/) — 33 pages |
| Demo video | [`docs/Dhaga_Demo_TeamOutliers.mp4`](docs/) — 4:54, narrated, recorded against the running app |
| Screenshots | [`docs/shots/`](docs/shots) |

---

## Team Outliers

B.Tech, AI & Data Science — Dwarkadas J. Sanghvi College of Engineering, Mumbai.

Jeevesh Bodhani · Shreyas Kale · Swayam Panchal · Rishit Lahoti

---

## References

Mohanty, Hughes & Salathé (2016) *Front. Plant Sci.* 7:1419 ·
Singh et al. (2020) *CoDS-COMAD* 249–253 ·
Barbedo (2018) *Biosyst. Eng.* 172:84–91 ·
Howard et al. (2019) *ICCV* 1314–1324 ·
Zhou et al. (2016) *CVPR* 2921–2929 ·
Guo et al. (2017) *ICML* 1321–1330 ·
Aylor (2003) *Ecology* 84(8):1989–1997 ·
Brown & Hovmøller (2002) *Science* 297:537–541 ·
Kulkarni et al. (2014) *OPODIS* 17–32 ·
Jensen (2007) *QJE* 122(3):879–924 ·
Aker (2010) *AEJ: Applied* 2(3):46–59 ·
Fabregas, Kremer & Schilbach (2019) *Science* 366:eaay3038

Full list with DOIs in the project report.
