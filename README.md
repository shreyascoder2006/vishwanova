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
engine run in the page.

Every screen has an address, so you can go straight to one:

| Address | Shows |
|---|---|
| `#/phone/today` | the farmer's Today card |
| `#/phone/scan` | on-device leaf detection |
| `#/phone/ask` | Marathi question answering |
| `#/phone/grow` | practices, schemes, water commons |
| `#/phone/market` | rates, transport, sale-slip check |
| `#/board/radar` | taluka pest radar and the 72-hour plume |
| `#/board/wave` | harvest wave by village and week |
| `#/board/water` | water kept in the ground |
| `#/board/runs` | vehicles, capacity and chain of custody |
| `#/split` | both surfaces at once |

---

## The one design decision

**Nothing derived is ever stored.**

The phone and the taluka board each hold the same three inputs — the map, the weather and the event
log — and rebuild the entire season from them whenever any one of the three changes. There is no
table of "current disease level", no cached cell colour, no stored advisory.

That is why a leaf photographed offline in an orchard becomes a changed cell on the taluka board the
moment it syncs, with no code anywhere that updates a cell. It is also why dragging the season
thread to any past day recomputes every screen to what was known then.

---

## What is in here

```
shared/      the engine — pure functions over (map, weather, events)
  rules.ts       pesticide doses, copied from the CIB&RC registered label lists
  season.ts      stage, soil water, disease, cells, harvest wave, water commons
  advisory.ts    what to tell the farmer today, and why
  spread.ts      Gaussian plume on the 2 km grid, driven by live wind and rain
  transport.ts   capacity reservation, fare split, status, chain of custody
  patti.ts       sale-slip arithmetic against an agreed rate card
  ask.ts         Marathi/English query routing, answering, escalation
  practice.ts    measured practices and scheme eligibility
  events.ts      hybrid logical clocks, merge, canonical form, hash chain
  geo.ts         2 km cells, distance, wind vectors, the privacy boundary
  weather.ts     hourly series, leaf wetness, dry spray windows, wash-off

web/         the two surfaces (React 19 + Vite)
  src/phone/     the farmer's phone — bone-white paper, one accent, 17 px floor
  src/board/     the taluka board — near-black, dense, for a desk
  src/ui/        the season thread, the taluka map
  src/lib/       on-device model, OCR, voice, outbox, store

ml/          training and export (PyTorch → ONNX)
tools/       data builders, the deck, the report, the demo recorder
data/        Niphad geometry and the season's recorded weather
docs/        deck, report, demo video, screenshots
```

---

## The leaf model, honestly

| Split | n | Top-1 | Top-2 | ECE after calibration |
|---|---|---|---|---|
| PlantVillage lab test | 888 | **96.3%** | 99.3% | 0.025 |
| PlantDoc field, fully held out | 107 | **26.2%** | 34.1% | 0.662 |

The second row is the one that matters. A model trained on single leaves against a plain background
collapses on a photograph taken in a real field. Published PlantVillage → PlantDoc transfer is
15–30% (Singh et al., 2020; Barbedo, 2018), and ours sits inside that band.

An earlier evaluation of ours read 85.5% and was wrong: PlantDoc gives several bounding boxes per
photograph, and the split had carved validation out of the same photographs the training crops came
from. Re-splitting so validation and test come from a file the model never trains on dropped it to
the number above. We report the lower one because it is the true one.

**So the product is built to be wrong safely.** Below 70% confidence it names nothing, shows what it
was weighing, and sends the photograph to the extension officer. The accuracy table is printed
inside the app, under the result.

MobileNetV3-Large with a single linear head, so the class activation map falls out of the same
forward pass. ONNX opset 17, 11.9 MB, parity with PyTorch to 1.4 × 10⁻⁶, 80–180 ms in the browser.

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
| **Real** | 4,968 recorded hourly rows of weather for 20.12 N, 74.05 E, 1 June – 24 December 2026 — Open-Meteo ERA5, CC BY 4.0, plus the live forecast |
| **Real** | Pesticide doses and waiting periods — CIB&RC, 30.09.2026 |
| **Real** | The leaf model and its measured accuracy |
| **Synthetic** | 214 farmers, their plots and their season's events, from a fixed seed against the real weather. Every `Person` carries `synthetic: true` |
| **Simulated** | Market rates (Agmarknet needs a data.gov.in key), transport runs and fares, APMC rate cards |

Every panel in the app is tagged — live, recorded, simulated, or on-device — so the screen always
says which it is showing.

---

## Submission

| | |
|---|---|
| Presentation | [`docs/Dhaga_VishwaNova_TeamOutliers.pptx`](docs/) — 12 slides, on Team Outliers' own template |
| Project report | [`docs/Dhaga_Project_Report_TeamOutliers.pdf`](docs/) — 26 pages |
| Demo video | [`docs/Dhaga_Demo_TeamOutliers.mp4`](docs/) — 4:50, narrated, recorded against the running app |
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
