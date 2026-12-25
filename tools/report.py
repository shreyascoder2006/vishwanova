"""Write the project report as a Word document.

    python tools/report.py docs/Dhaga_Project_Report_TeamOutliers.docx
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

OUT = Path(sys.argv[1])
SHOTS = Path("docs/shots")
M = json.loads(Path("web/public/model/metrics.json").read_text(encoding="utf-8"))
LAB = M["lab_test"]["accuracy"] * 100
FLD = M["field_test"]["accuracy"] * 100
THR = int(M["threshold"] * 100)

INK = RGBColor(0x2B, 0x23, 0x1D)
RUST = RGBColor(0xA9, 0x55, 0x2F)
MUTED = RGBColor(0x6B, 0x5D, 0x51)
LINE = "E4D9C8"

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.27), Inches(11.69)
sec.left_margin = sec.right_margin = Inches(1.0)
sec.top_margin = Inches(0.95)
sec.bottom_margin = Inches(0.9)

st = doc.styles["Normal"]
st.font.name = "Calibri"
st.font.size = Pt(10.5)
st.font.color.rgb = INK
st.paragraph_format.space_after = Pt(7)
st.paragraph_format.line_spacing = 1.32


def para(text="", size=10.5, bold=False, italic=False, colour=INK, font="Calibri",
         align=WD_ALIGN_PARAGRAPH.LEFT, before=0, after=7, space=1.32, indent=0):
    p = doc.add_paragraph()
    p.alignment = align
    p.paragraph_format.space_before = Pt(before)
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = space
    if indent:
        p.paragraph_format.left_indent = Inches(indent)
    if text:
        r = p.add_run(text)
        r.font.name = font
        r.font.size = Pt(size)
        r.font.bold = bold
        r.font.italic = italic
        r.font.color.rgb = colour
    return p


def rich(parts, size=10.5, after=7, space=1.32, indent=0):
    """parts: list of (text, {bold/italic/colour/font/size})."""
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = space
    if indent:
        p.paragraph_format.left_indent = Inches(indent)
    for txt, o in parts:
        r = p.add_run(txt)
        r.font.name = o.get("font", "Calibri")
        r.font.size = Pt(o.get("size", size))
        r.font.bold = o.get("bold", False)
        r.font.italic = o.get("italic", False)
        r.font.color.rgb = o.get("colour", INK)
    return p


def h1(n, t):
    para(n, size=11, bold=True, colour=RUST, font="Calibri", before=18, after=1, space=1)
    para(t, size=19, bold=True, font="Cambria", after=9, space=1.12)


def h2(t):
    para(t, size=13, bold=True, font="Cambria", before=12, after=4, space=1.15)


def h3(t):
    para(t, size=10.5, bold=True, before=8, after=2)


def bullets(items, indent=0.18):
    for it in items:
        if isinstance(it, tuple):
            rich([("— ", {"colour": RUST, "bold": True}), (it[0], {"bold": True}), ("  " + it[1], {"colour": MUTED})],
                 after=4, indent=indent)
        else:
            rich([("— ", {"colour": RUST, "bold": True}), (it, {})], after=4, indent=indent)


def shade(cell, hexv):
    el = OxmlElement("w:shd")
    el.set(qn("w:val"), "clear")
    el.set(qn("w:fill"), hexv)
    cell._tc.get_or_add_tcPr().append(el)


def table(rows, widths, size=9.5, header=True):
    t = doc.add_table(rows=len(rows), cols=len(rows[0]))
    t.alignment = WD_TABLE_ALIGNMENT.LEFT
    t.autofit = False
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            c = t.cell(i, j)
            c.width = Inches(widths[j])
            c.text = ""
            p = c.paragraphs[0]
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.2
            r = p.add_run(str(val))
            r.font.size = Pt(size)
            r.font.bold = header and i == 0
            r.font.color.rgb = INK if (i == 0 or j == 0) else MUTED
            if header and i == 0:
                shade(c, "F3EDE3")
    tbl = t._tbl
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        e = OxmlElement(f"w:{edge}")
        e.set(qn("w:val"), "single")
        e.set(qn("w:sz"), "4")
        e.set(qn("w:color"), LINE)
        borders.append(e)
    tbl.tblPr.append(borders)
    doc.add_paragraph().paragraph_format.space_after = Pt(3)
    return t


def figure(name, caption, width=6.1):
    f = SHOTS / f"{name}.png"
    if not f.exists():
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    p.add_run().add_picture(str(f), width=Inches(width))
    para(caption, size=9, italic=True, colour=MUTED, align=WD_ALIGN_PARAGRAPH.CENTER, after=12, space=1.2)


def page_break():
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


# ---------------------------------------------------------------- cover

para("VISHWANOVA 2.0  ·  MIT WORLD PEACE UNIVERSITY, PUNE  ·  ROUND 1 SUBMISSION",
     size=9.5, bold=True, colour=MUTED, after=28, space=1)
para("Dhaga · धागा", size=40, bold=True, font="Cambria", after=4, space=1.05)
para("One thread from leaf to mandi", size=15, italic=True, font="Cambria", colour=RUST, after=2)
para("पानापासून बाजारापर्यंत एकच धागा", size=13, colour=MUTED, after=22)
para("Project report", size=12, bold=True, after=2)
para("A working prototype for Niphad taluka, Nashik: smart crop advisory, on-device crop disease "
     "detection, Marathi query support, a measured sustainable-practice layer, and pooled harvest "
     "transport — built on one farmer record rather than six.", size=11, colour=MUTED, after=26, space=1.45)

table([
    ("Team", "Outliers"),
    ("Members", "Jeevesh Bodhani · Shreyas Kale · Swayam Panchal · Rishit Lahoti"),
    ("Institution", "Dwarkadas J. Sanghvi College of Engineering, Mumbai — B.Tech, AI & Data Science"),
    ("Repository", "github.com/shreyascoder2006/vishwanova"),
    ("Prototype", "Runs in a browser; the leaf model, the slip reader and the engine all run on the device"),
    ("Geography", "Niphad taluka, Nashik district, Maharashtra — 26 villages, kharif 2026"),
    ("Crops", "Tomato and grape"),
    ("Date", "25 December 2026"),
], [1.5, 4.8], size=10, header=False)

para("Contents", size=12, bold=True, font="Cambria", before=20, after=6)
for n, t in [
    ("1", "The problem we chose to solve"),
    ("2", "What the problem statement asks for, and where each part lands"),
    ("3", "The design decision everything else follows from"),
    ("4", "The two surfaces"),
    ("5", "The leaf model, measured honestly"),
    ("6", "The advisory, and why none of it is generated"),
    ("7", "Spread on live wind, and the privacy rule"),
    ("8", "Asking in Marathi, answered from the record"),
    ("9", "Practices, schemes and the water commons"),
    ("10", "Harvest logistics: capacity, fare and custody"),
    ("11", "The sale slip"),
    ("12", "The record: events, clocks and the hash chain"),
    ("13", "Data, provenance and what is synthetic"),
    ("14", "How it was built, and what we got wrong"),
    ("15", "Limits, and what a pilot would measure"),
    ("16", "References"),
]:
    rich([(f"{n}.  ", {"bold": True, "colour": RUST}), (t, {})], after=3, indent=0.1)

page_break()

# ---------------------------------------------------------------- 1

h1("01", "The problem we chose to solve")
para("A farmer with 1.2 acres of tomato in Niphad taluka has, over one season, roughly seven decisions "
     "that each cost money if taken badly: what is wrong with the leaves, what to spray and at what "
     "dose, when to spray it so it does not wash off, when to water, when to pick, who to send the "
     "crop with, and whether the sale slip she is handed is correct.")
para("Each of those decisions already has a product aimed at it. None of those products knows about "
     "the others, and more importantly, none of them keeps her record. An advisory app that cannot "
     "see that she sprayed Mancozeb on 13 August cannot tell her why it failed. A disease app that "
     "does not know her last spray cannot tell her the waiting period has moved her picking date. A "
     "transport app that does not know about the waiting period will happily send a lot to market "
     "that should not be sold yet.")
para("So the thing we built is not six features. It is one record, with six things reading and writing "
     "to it. The name is Dhaga — thread — because the product is the thread that runs through a "
     "season and knots at each thing that happened.")

h2("Why Niphad")
para("Niphad is one of the densest tomato and grape blocks in Maharashtra, with Pimpalgaon Baswant and "
     "Lasalgaon APMCs inside the taluka and Vashi six hours away. It has a real monsoon, real "
     "late-blight pressure, canal irrigation from the Madhyameshwar system, and an export grape trade "
     "where residue waiting periods are not advice but a condition of sale. It is also small enough "
     "that one extension officer's screen can show all of it, which is the right scale for a pilot "
     "and the wrong scale for a national app.")

h2("The numbers behind the choice")
table([
    ("Fact", "Figure", "Why it matters here"),
    ("Small and marginal holdings", "86% of Indian farm holdings",
     "Advice written for ten acres does not convert to 1.2 acres without arithmetic the farmer should not have to do."),
    ("Post-harvest loss, horticulture", "30–40%",
     "Most of it is timing and handling between the field and the buyer, not the field itself."),
    ("Extension worker to farmer ratio, Maharashtra", "about 1 : 1,162",
     "A question asked is rarely a question answered, so the system has to answer the easy ones and escalate only the hard ones."),
    ("Lab-to-field accuracy of leaf models", "15–30% transfer",
     "Published PlantVillage → PlantDoc transfer. Any honest on-device detector has to be built around this gap, not around hiding it."),
], [1.6, 1.25, 3.45])

page_break()

# ---------------------------------------------------------------- 2

h1("02", "What the problem statement asks for, and where each part lands")
para("The statement merges six briefs. Rather than build six modules and claim integration, we mapped "
     "each requirement to a screen and to the part of the engine that answers it. Every row below is "
     "working in the prototype.")

table([
    ("Requirement", "Where it is", "What actually happens"),
    ("5.1 Per-farm profile; advice tied to crop stage and live weather",
     "Today screen; shared/season.ts, shared/advisory.ts",
     "Stage from sowing date and the crop's own stage table; soil water from a daily balance on recorded rain and ET₀; advisory ranked by urgency, with the reason attached."),
    ("5.1 Voice-first interface in the local dialect, with a text fallback",
     "Ask screen; shared/ask.ts",
     "Press-and-hold Marathi speech input, Marathi and English answers at the same type size, read aloud on tap. Typed input and preset questions for when speech is unavailable."),
    ("5.2 On-device detection with a confidence score",
     "Scan screen; ml/, web/src/lib/device.ts",
     "MobileNetV3-Large exported to ONNX, 11.9 MB, run in the browser on WebAssembly in 80–180 ms with no network call. Temperature-scaled confidence and a class activation map."),
    ("5.2 A nutrient-deficiency path, not only disease",
     "Grow screen; NUTRIENTS in shared/rules.ts",
     "Four deficiencies with what they look like in Marathi and English, and the MPKV Rahuri correction — stated as symptoms to check, explicitly not a soil test."),
    ("5.2 Recommendation the farmer can act on",
     "Scan screen",
     "Product, dose converted to her own acreage, water volume, the next dry window from the forecast, the waiting period, and the FRAC/IRAC group so she does not repeat it."),
    ("5.3 Clarification and escalation to a human",
     "Ask screen; ESCALATE_BELOW in shared/ask.ts",
     "The router returns a topic and a confidence. Below 0.55 it does not answer; it creates an escalation to the extension officer carrying the plot record."),
    ("5.3 Query linked to advice and to outcome",
     "Event log",
     "Question, advisory, spray and picking are all events on the same plot, so which advice was followed and what happened afterwards is answerable without a join table."),
    ("5.4 Gamified practice layer with before-and-after indicators",
     "Grow screen; shared/practice.ts",
     "Four practices measured from events, each with its payoff in kilolitres or rupees. Deliberately no points and no leaderboard between farmers — see section 9."),
    ("5.4 Surfacing relevant schemes",
     "Grow screen; SCHEMES",
     "Five real schemes with official links, each shown only when the plot's own record makes it claimable, with the triggering reason printed."),
    ("5.5 Booking with capacity reservation and no double-booking",
     "Market screen; shared/transport.ts",
     "reserve() holds kilograms against one named vehicle, is idempotent on booking id so an offline retry cannot double-book, and refuses if the fare changed after agreement."),
    ("5.5 Transparent fare split with re-approval on change",
     "Book sheet",
     "Customer, driver and platform shares are shown before the farmer commits; fareChanged() forces a fresh agreement if any part moves."),
    ("5.5 Lot-level handover records and status tracking",
     "Market screen, board Pooled runs",
     "requested → confirmed → collected → delivered → settled, enforced in advance(); custody() computes loss per leg and names whose leg it was."),
    ("5.6 Integration: one identity, one data model, one working flow",
     "Everything above",
     "One Plot, one event log, one engine. Section 3 explains why this was the first decision rather than the last."),
], [1.75, 1.35, 3.2], size=9)

page_break()

# ---------------------------------------------------------------- 3

h1("03", "The design decision everything else follows from")
para("Nothing derived is ever stored.")
para("The phone and the taluka board each hold the same three inputs — the map, the weather, and the "
     "event log — and rebuild the entire season from them whenever any one of the three changes. "
     "There is no table of 'current disease level', no cached cell colour, no stored advisory.", after=10)

h2("What that buys")
bullets([
    ("A scan taken offline becomes a cell on the taluka board", "with no code anywhere that updates a cell. The cell is recomputed from the log, and the log now has one more event in it."),
    ("The time machine is free", "Move the day and every screen recomputes, including what was known on that day. Nothing has to be un-applied."),
    ("Correctness is testable", "Two devices that have seen the same events agree on the same state, whatever order the events arrived in and however many times one was delivered."),
    ("Offline is not a special case", "The phone writes to its own log first and syncs later. The rebuild does not care whether an event came from the network or from IndexedDB."),
])

h2("What it costs")
para("Recomputation. A season of 214 plots and roughly 500 events is rebuilt on every change, which is "
     "fine in a browser at this scale and would need incremental recomputation or a materialised view "
     "at district scale. We judged that an acceptable trade for a prototype whose main risk is being "
     "subtly wrong rather than being slow.")

h2("The shape of the record")
para("An event is small and immutable:")
rich([("{ id, kind, plotId, seasonId, on, hlc, by, body }", {"font": "Consolas", "size": 9.5, "colour": RUST})], indent=0.2)
para("kind is one of scan, spray, irrigation, picking, sale, question, advisory, practice, booking, "
     "handover, scheme or note. hlc is a hybrid logical clock (Kulkarni et al., 2014): wall-clock "
     "milliseconds, a counter for same-millisecond events, and a device id, so every device sorts "
     "the log identically. Events are merged by id, which makes a retry after a half-finished sync "
     "harmless. Nothing is ever edited or deleted; a correction is a new event that supersedes an "
     "old one, and both stay in the record.")

figure("both", "Figure 1. The two surfaces side by side. The same event log; nothing is shared between them but the log.", 6.3)

page_break()

# ---------------------------------------------------------------- 4

h1("04", "The two surfaces")
h2("The farmer's phone")
para("Designed for the conditions it is used in: outdoors, in sun, one-handed, often by someone who "
     "reads slowly and whose first language is Marathi.")
bullets([
    ("Bone-white paper, near-black ink, one accent colour", "a dashboard palette is unreadable in direct sunlight."),
    ("Nothing below 17 px, every target at least 54 px", "minimums rather than averages."),
    ("Marathi at the same size and weight as the English", "not shrunk underneath it, and read aloud on tap."),
    ("One card first", "the Today screen ranks by urgency and shows the single most important thing, with its reason."),
    ("The season as one thread", "a continuous stroke with a knot for every event; drag the bead to any day."),
    ("Provenance on every panel", "live, recorded, simulated or on-device — the screen says which, every time."),
])
figure("phone-today", "Figure 2. Today. One ranked card: the disease, the product, the dose for her acreage, the dry window, the waiting period, and what it does to her picking date.", 2.5)

h2("The taluka board")
para("Deliberately the opposite surface: near-black, luminous, dense, built for a desk and a wide "
     "screen. The taluka boundary, the 26 villages, the highways and the Lasalgaon rail line, the "
     "Godavari and the Madhyameshwar canals are all real geometry from OpenStreetMap. Four layers — "
     "pest radar, harvest wave, water commons and pooled runs — read the same season object the phone "
     "reads.")
figure("board-radar", "Figure 3. Pest radar. Reports aggregated to 2 km cells, with the 72-hour forecast exposure hatched over them and the live wind field running across the taluka.", 6.3)

page_break()

# ---------------------------------------------------------------- 5

h1("05", "The leaf model, measured honestly")
para("This is the section we would most like a judge to read, because the number that matters is the "
     "one most demonstrations leave out.")

h2("What was built")
table([
    ("Choice", "Detail", "Why"),
    ("Backbone", "MobileNetV3-Large (Howard et al., 2019) with a single linear head",
     "Small enough for a handset, and with one linear layer the class activation map (Zhou et al., 2016) falls out of the same forward pass — no second model to explain the first."),
    ("Classes", "14 across tomato and grape",
     "Nine tomato diseases, tomato healthy, three grape diseases, grape healthy — the two crops Niphad actually grows."),
    ("Training data", "PlantVillage lab photographs plus 823 leaf crops cut from PlantDoc bounding boxes",
     "PlantDoc is photographs taken in real fields; the bounding boxes let one photograph yield several honest leaf crops."),
    ("Calibration", "Temperature scaling on a held-out split (Guo et al., 2017)",
     "An uncalibrated softmax is not a probability, and the whole product rests on the confidence number meaning something."),
    ("Runtime", "ONNX opset 17, dual outputs (logits and maps), 11.9 MB",
     "Parity with PyTorch to 1.4 × 10⁻⁶; 80–180 ms in the browser on WebAssembly, with no network call."),
], [1.15, 2.0, 3.15], size=9)

h2("What it scores")
table([
    ("Split", "n", "Top-1", "Top-2", "ECE after calibration"),
    ("PlantVillage lab test", M["lab_test"]["n"], f"{LAB:.1f}%", f"{M['lab_test']['top2'] * 100:.1f}%", f"{M['lab_test']['ece_after']:.3f}"),
    ("PlantDoc field, fully held out", M["field_test"]["n"], f"{FLD:.1f}%", f"{M['field_test']['top2'] * 100:.1f}%", f"{M['field_test']['ece_after']:.3f}"),
], [2.4, 0.6, 0.9, 0.9, 1.5])

para("The second row is the honest one. A model trained on single leaves against a plain background "
     "collapses on a photograph taken in a real field, with soil, a hand, and five leaves in the "
     "frame. Published PlantVillage → PlantDoc transfer is 15–30% (Singh et al., 2020; Barbedo, 2018), "
     "and ours sits inside that band.")

h3("A mistake we made and corrected")
para(f"Our first evaluation reported {M.get('leakage_note') and '85.5%'} on field photographs. It was "
     "wrong. PlantDoc gives several bounding boxes per photograph, and our split carved the validation "
     "set out of the same photographs the training crops came from — so the model was being tested on "
     "different leaves from pictures it had already seen. Re-splitting so that validation and test "
     "come from a file the model never trains on dropped the number to "
     f"{FLD:.1f}%. We are reporting the lower number because it is the true one, and the record of "
     "the mistake is in the repository.", after=9)

h2("So the product is built to be wrong safely")
bullets([
    (f"Below {THR}% confidence it names nothing", "it shows what it was weighing, says it is not sure, and sends the photograph to the extension officer with the plot record attached."),
    ("It shows where it looked", "the class activation map is drawn over the photograph, so a wrong answer is visibly wrong — the model looking at a thumb rather than a lesion."),
    ("Photo quality is judged before the shutter", "variance of the Laplacian for focus and mean luminance for light, with the guidance in Marathi: hold still, step into the light, shade the leaf."),
    ("The accuracy table is inside the app", "on the Scan screen, under the result, where the farmer and the judge can both see it."),
])
figure("phone-scan", "Figure 4. A scan. Result, calibrated confidence, what else it considered, the registered product and dose for this plot, and the honest accuracy table underneath.", 2.5)

page_break()

# ---------------------------------------------------------------- 6

h1("06", "The advisory, and why none of it is generated")
para("A wrong dose is not a bad user experience; it is a crop failure, a residue violation, or a "
     "person in hospital. So there is no language model anywhere in the path between a detected "
     "disease and a recommended spray.")
para("Every product, dose, water volume and waiting period in the product is copied from the "
     "Government of India's Central Insecticides Board & Registration Committee lists of registered "
     "label claims — 'Major Uses of Pesticides', fungicides and insecticides, as on 30 September 2026, "
     "published at ppqs.gov.in. Each row in our table carries the line number it was taken from, so "
     "any entry can be audited against the source. The file begins with a comment stating that no "
     "language model may add to or change a number in it, and that an agronomist must sign the table "
     "off before any real farmer sees it.")

h2("What the farmer is actually told")
table([
    ("Part of the advice", "Where it comes from"),
    ("Which product", "CIB&RC registered label claim for that crop and that disease, with the FRAC or IRAC group so the farmer can rotate."),
    ("How much, for her plot", "The per-hectare label rate converted to her own acreage and shown in grams or millilitres, with the water volume."),
    ("When to spray it", "The next window of four dry hours with wind under 15 kph, restricted to 06:00–10:00 or 15:00–18:00, taken from the live forecast."),
    ("When she may sell", "The label waiting period added to the spray date, which then blocks her lots in the Market screen until it clears."),
    ("What costs nothing", "Cultural measures — spacing, staking, removing infected leaves — listed alongside, in Marathi and English."),
], [1.7, 4.6])

h2("Advisories the record generates on its own")
bullets([
    ("The washed-off spray", "if more than 2 mm of rain fell within four hours of a logged spray, the next advisory explains it and says so with the millimetres."),
    ("Skip this irrigation", "when rain is forecast and the soil water balance says the crop does not need it today, with the litres that stay in the ground."),
    ("Upwind warning", "when the spread model puts a reported outbreak upwind, before anything is visible on her own leaves."),
    ("Glut week", "when the taluka's harvest wave says everyone is picking in the same week she is."),
    ("Nutrient watch", "symptoms to check, stated explicitly as not a soil test."),
])

page_break()

# ---------------------------------------------------------------- 7

h1("07", "Spread on live wind, and the privacy rule")
para("Fungal and oomycete disease travels on wind, and the physics is well enough understood to be "
     "useful at taluka scale (Aylor, 2003; Brown & Hovmøller, 2002). The model is a Gaussian plume on "
     "the same 2 km grid the radar uses, stepped forward hour by hour on the live forecast:")
bullets([
    ("Release", "a reporting cell emits only in hours when leaves are wet — rain above 0.1 mm, or relative humidity at or above 90%."),
    ("Drift", "the plume centre moves by the wind vector for that hour, converted from the meteorological from-direction."),
    ("Dispersion", "σ grows as √t, floored at 600 m, so an hour-old plume is tight and a two-day-old one is broad."),
    ("Receptivity", "a target cell only takes a dose if its own leaves are wet and its temperature is near the optimum for the pathogen."),
    ("Decay", "dose falls with time since release, so a cell four kilometres downwind two days later is a weak signal, not a strong one."),
])
para("The output is an exposure score per cell with the hour it peaks, and an hourly timeline the "
     "officer can scrub. Run over the members of an ECMWF ensemble it becomes a probability — 'seven "
     "of the members put Chandori above the warning line' is a far more honest thing to hand an "
     "officer than a single number that looks certain.")

h2("The privacy rule")
para("A shared map is a privacy decision before it is a feature. The rule in this product is that "
     "reports are aggregated to 2 km cells before they reach the taluka board, and the response the "
     "board receives contains no plot identifiers at all. The officer can see that a cell near "
     "Chandori has three reports of late blight and act on it. The officer cannot see whose field "
     "they are.")
para("This is not a setting. It is the shape of the data that crosses the boundary, which is the only "
     "version of a privacy promise that survives contact with a future product manager.")
figure("board-wave", "Figure 5. Harvest wave. Crates coming due by village and week, from stage arithmetic on real sowing dates. A glut week is flagged before anyone picks into it.", 6.3)

page_break()

# ---------------------------------------------------------------- 8

h1("08", "Asking in Marathi, answered from the record")
para("The query layer is a stem-matching router over Devanagari, Roman-Marathi and English, across ten "
     "topics: why a spray failed, what to spray, when to water, when to pick, today's rate, whether "
     "the crop is safe to sell, what is wrong with the plant, transport, schemes, and water saved.")
para("It returns a topic, a confidence, and the other topics it was close to. Above 0.55 it answers; "
     "below, it does not guess — it creates an escalation to the extension officer carrying the plot "
     "record, and tells the farmer that is what it did.")

h2("Why not a language model")
para("Because every answer this layer gives can be constructed exactly from the record, the weather "
     "and the rules table, and every answer it cannot construct is one a human should give. A "
     "generated answer about a pesticide dose is a liability; a generated answer about which day it "
     "rained is a worse one, because it is checkable and wrong. The answers list their own evidence:")
rich([("“You sprayed Mancozeb 75% WP on 13 August at 9 a.m. and 3.3 mm of rain fell on 13 August "
       "before it had four dry hours to dry on the leaf. It washed off. Spray again inside a dry "
       "window.”", {"italic": True, "colour": RUST})], indent=0.25, after=4)
rich([("Built from: Spray recorded 2026-08-13 09:00  ·  3.3 mm recorded on 2026-08-13",
       {"size": 9, "colour": MUTED, "font": "Consolas"})], indent=0.25)
para("A language model has an obvious place in this product later — rephrasing these answers into a "
     "farmer's own dialect, and handling the long tail the router misses — but on top of a record "
     "that is already correct, not instead of one.", before=4)
figure("phone-ask", "Figure 6. Ask. Marathi speech in, bilingual answer out, read aloud on tap, with the evidence listed underneath and escalation when the router is not confident.", 2.5)

page_break()

# ---------------------------------------------------------------- 9

h1("09", "Practices, schemes and the water commons")
h2("Why there is no leaderboard")
para("The brief asks for gamification. We built the measurement and deliberately left out the game. "
     "Ranking neighbours against each other on water use, in a village that shares one aquifer and "
     "where land disputes are real, is a social intervention with consequences we are not equipped to "
     "predict. What the screen shows instead is the payoff the farmer herself earned, in kilolitres "
     "and rupees, and the village total — because the aquifer is a commons and that is the honest "
     "unit.")

h2("The four practices, each measured from events")
table([
    ("Practice", "How it is counted", "What the farmer is shown"),
    ("Skipped a watering before rain", "Irrigation events marked skipped, where rain then fell", "Kilolitres kept in the ground, and roughly what the pumping would have cost"),
    ("Sprayed inside a dry window", "Spray events whose timestamp falls in a computed window", "How many of her sprays stuck, out of how many she made"),
    ("Rotated the chemical group", "Consecutive sprays with different FRAC or IRAC codes", "Whether she is building resistance on her own plot"),
    ("Cleared the waiting period", "Pickings dated after the last spray's waiting period", "How many lots went out clean"),
], [1.7, 2.3, 2.3], size=9)

h2("Schemes")
para("Five real schemes — PMKSY Per Drop More Crop, MahaDBT horticulture, PMFBY, the Soil Health Card "
     "and e-NAM — each with its official link. A scheme is only shown when the plot's own record makes "
     "it claimable today, and the triggering reason is printed on the card, so the farmer sees why "
     "this one and not the other four. The screen also says plainly that scheme rules change and that "
     "she should confirm at the taluka office before applying.")
figure("phone-grow", "Figure 7. Grow. Measured payoffs, the village water total, and only the schemes this plot's record makes claimable.", 2.5)

page_break()

# ---------------------------------------------------------------- 10

h1("10", "Harvest logistics: capacity, fare and custody")
para("This is the part of the brief that is least about agriculture and most about correctness, so it "
     "is the part with the most invariants.")

h2("Capacity that is really held")
para("reserve() takes a run, the bookings that already exist against it, and a request. It refuses if "
     "the request exceeds the free kilograms, if the run has gone, or if the fare moved after the "
     "farmer agreed to it. It is idempotent on booking id, which is the property that matters: a "
     "phone that lost signal mid-send retries with the same id, and the second attempt returns the "
     "first booking rather than taking the space twice.")

h2("A fare the farmer sees before agreeing")
para("Three numbers are shown before anything is committed: what the customer pays, what the driver "
     "gets, and the platform's share. If any of the three changes before pickup, fareChanged() forces "
     "a fresh agreement rather than quietly repricing. The rates in the prototype are stated on the "
     "screen as prototype numbers, not a tariff.")

h2("Status, and who is answerable")
table([
    ("Status", "Means", "Rule"),
    ("requested", "The farmer has asked for space", "Can be cancelled freely"),
    ("confirmed", "Space is held against a named vehicle", "Can be cancelled freely"),
    ("collected", "The lot has physically changed hands", "Cancellation is refused from here on"),
    ("delivered", "The receiver has it", "Loss on this leg is attributed to the carrier"),
    ("settled", "Payment is done", "The lot is closed"),
], [1.1, 2.4, 2.8], size=9.5)
para("custody() walks the handovers on a lot, computes the weight lost on each leg, and names the "
     "party on whose leg the loss happened. That is the whole point of lot-level handover records: "
     "not tracking for its own sake, but being able to answer the question 'who was holding it when "
     "the nine kilograms went missing' without an argument.")

h2("The export check")
para("residueCheck() refuses to let a lot ship before every spray's waiting period has cleared, and "
     "names the product and the date it clears. For grape going to an exporter this is not advice; "
     "it is the condition of the sale.")
figure("phone-market", "Figure 8. Market. Both lots blocked by the waiting period on the last spray — the advisory from the Scan screen reaching the logistics screen through the record.", 2.5)

page_break()

# ---------------------------------------------------------------- 11

h1("11", "The sale slip")
para("The patti a farmer is handed at the APMC lists a weight, a rate, a gross, a set of deductions "
     "and a net. Each of those can be wrong, and the farmer usually has no copy of the agreed rate "
     "card to check against.")
para("The app photographs the slip and reads it with Tesseract on the phone — the image is never "
     "uploaded — handling Devanagari digits and the usual OCR confusions. It then runs three checks:")
bullets([
    ("The arithmetic", "gross should equal weight × rate ÷ 100."),
    ("The totals", "the listed deductions should sum to gross minus net."),
    ("The rates", "commission, hamali, weighment and cartage are each compared with the agreed rate card for that market."),
])
para("Anything it could not read is listed as unread rather than guessed, and the result is an amount: "
     "'charged ₹146 above what was agreed', with the offending lines and why. The rate cards in the "
     "prototype are demo values, labelled as such on the screen.")

# ---------------------------------------------------------------- 12

h1("12", "The record: events, clocks and the hash chain")
para("Three properties the rest of the product depends on:")
bullets([
    ("Convergence", "two devices that have seen the same set of events agree on the same state, whatever order they arrived in and however many times one was delivered. Events merge by id and order by hybrid logical clock (Kulkarni et al., 2014), so a phone that was offline in an orchard for an hour never overwrites what the board wrote meanwhile."),
    ("Immutability", "nothing is edited or deleted. A correction is a new event that supersedes an old one, and both stay in the record — which is what makes 'what did we know on 13 August' answerable."),
    ("Tamper evidence", "each stored event carries the SHA-256 hash of the one before it, over a canonical serialisation with a fixed key order. A row changed or removed after the fact can be named by sequence number."),
])
para("The outbox on the phone is the practical consequence: everything the farmer does is written to "
     "IndexedDB first and sent afterwards, in order. Nothing waits for a signal, nothing is lost if "
     "the browser is closed, and a retry after a half-finished send is harmless.")

page_break()

# ---------------------------------------------------------------- 13

h1("13", "Data, provenance and what is synthetic")
para("A prototype that mixes real and invented data without saying which is which is not a prototype, "
     "it is a mockup. Every panel in the product carries a tag — live, recorded, simulated, or "
     "on-device — and here is the full accounting.")
table([
    ("What", "Status", "Source"),
    ("Taluka boundary, 26 villages, highways, rail, rivers, canals", "Real",
     "OpenStreetMap contributors, ODbL. 247 boundary points, 110 highways, 34 rail segments, 31 river and 38 canal ways."),
    ("Weather, 1 June – 24 December 2026", "Real",
     "Open-Meteo ERA5 archive at 20.12 N, 74.05 E, elevation 558 m. 4,968 hourly rows, no missing values. July 410 mm, September 92 mm."),
    ("Forecast, next 7 days", "Real, live", "Open-Meteo forecast API, cached locally so the demo works with the network unplugged."),
    ("Pesticide doses and waiting periods", "Real", "CIB&RC 'Major Uses of Pesticides', 30 September 2026, ppqs.gov.in. Each row carries its source line."),
    ("Nutrient recommendation", "Real", "MPKV Rahuri: 300:150:150 NPK kg/ha with 20 t FYM for semi-determinate hybrid tomato."),
    ("Leaf model", "Real, measured", "Trained here on PlantVillage and PlantDoc; the accuracy table is published inside the app."),
    ("214 farmers, their plots and their events", "Synthetic",
     "Generated from a fixed seed against the real weather and the real village list, so the story is consistent and checkable. Every Person record carries synthetic: true."),
    ("Market rates", "Simulated", "Agmarknet needs a data.gov.in key; the prototype ships simulated rates so the demo runs offline. Labelled on the screen."),
    ("Transport runs and fares", "Simulated", "Prototype rates, stated as such in the booking sheet."),
    ("APMC rate cards", "Demo values", "Commission 6%, hamali ₹8 a crate, weighment ₹2, cartage ₹5 — plausible, not authoritative."),
], [2.1, 0.95, 3.25], size=9)

# ---------------------------------------------------------------- 14

h1("14", "How it was built, and what we got wrong")
h2("The order we worked in")
table([
    ("1", "Read the brief, then the taluka", "Pulled the real boundary, villages and canals before writing any product code, so the geography constrained the design rather than decorating it."),
    ("2", "Pulled the season's real weather", "4,968 hourly rows, checked for gaps, monthly rainfall sanity-checked against the monsoon."),
    ("3", "Built the rules table from the government PDFs", "Parsed, matched to crop and disease, hard-coded with source lines — before any UI existed."),
    ("4", "Built the engine", "Season, advisory, spread, transport, patti, ask, practice — all pure functions over the three inputs, all testable without a browser."),
    ("5", "Trained the model", "And then found the leakage in our own evaluation and fixed it downward."),
    ("6", "Built the two surfaces", "Last, because by then there was something true to show."),
], [0.3, 1.9, 4.1], size=9, header=False)

h2("Three things we got wrong")
bullets([
    ("The model evaluation was leaking", f"we reported 85.5% field accuracy until we noticed the split was carved from the same photographs. The true number is {FLD:.1f}% and it is the one in the app."),
    ("The first pest radar was meaningless", "it coloured cells from the simulation's own belief about disease, so 44 of 100 cells were red and the map said nothing. It now counts what farmers actually reported, in the last fortnight, above the confidence threshold."),
    ("The upwind advisory said '0 km'", "it measured the distance from the farmer to her own cell instead of to the source cell. Visible in a screenshot, invisible in the types."),
])

page_break()

# ---------------------------------------------------------------- 15

h1("15", "Limits, and what a pilot would measure")
h2("What is not true yet")
bullets([
    (f"Field accuracy is {FLD:.1f}%", "and no amount of architecture fixes that. It needs photographs from Niphad's own fields, taken by the farmers who will use it, in the light they actually have."),
    ("The 214 farmers are synthetic", "the geography and the weather under them are real, but no real person has used this."),
    ("Market rates are simulated", "the Agmarknet integration is a key and an afternoon, but it is not done."),
    ("The dose table needs a signature", "an agronomist at the KVK or MPKV must sign it off before any real farmer sees a dose from it. The file says so at the top."),
    ("Marathi speech recognition is the browser's", "which is adequate in a quiet room and poor in a field. A pilot needs an on-device Marathi model."),
])

h2("What we would measure in a twelve-week pilot")
table([
    ("Measure", "Baseline today", "What success looks like"),
    ("Share of sprays inside a dry window", "Unknown, nobody records it", "Measurable, and rising"),
    ("Lots blocked by waiting period rather than sold through it", "Zero, because nobody tracks it", "Every blocked lot is a residue violation that did not happen"),
    ("Megalitres not pumped, per village", "Unmeasured", "Counted from skipped irrigations where rain then fell"),
    ("Realised rate in a glut week against the taluka median", "Farmer takes the glut price", "A measurable gap for farmers who moved their picking"),
    ("Share of lots with a complete chain of custody", "Near zero", "Loss attributable to a leg rather than disputed"),
    ("Questions answered without an officer", "Not applicable", "High enough that the officer's time goes to the hard ones"),
], [2.0, 1.85, 2.45], size=9)

h2("The roadmap we would actually follow")
bullets([
    ("Weeks 1–4", "collect 3,000 field photographs across Niphad, retrain, publish the new field number whatever it is."),
    ("Weeks 5–8", "Android build, SMS fallback for the advisory, Agmarknet rates through data.gov.in, agronomist sign-off on the dose table."),
    ("Weeks 9–12", "twenty plots, two villages, one extension officer. Measure the six numbers above."),
    ("Season 2", "a second taluka only if the first one's numbers hold. Grape first, because it is already in the model."),
])

page_break()

# ---------------------------------------------------------------- 16

h1("16", "References")
h2("Papers")
refs = [
    "Mohanty, S. P., Hughes, D. P. & Salathé, M. (2016). Using deep learning for image-based plant disease detection. Frontiers in Plant Science, 7, 1419. doi:10.3389/fpls.2016.01419",
    "Singh, D., Jain, N., Jain, P., Kayal, P., Kumawat, S. & Batra, N. (2020). PlantDoc: a dataset for visual plant disease detection. Proceedings of CoDS-COMAD 2020, 249–253. doi:10.1145/3371158.3371196",
    "Barbedo, J. G. A. (2018). Factors influencing the use of deep learning for plant disease recognition. Biosystems Engineering, 172, 84–91. doi:10.1016/j.biosystemseng.2018.05.013",
    "Barbedo, J. G. A. (2019). Plant disease identification from individual lesions and spots using deep learning. Biosystems Engineering, 180, 96–107. doi:10.1016/j.biosystemseng.2019.02.002",
    "Ferentinos, K. P. (2018). Deep learning models for plant disease detection and diagnosis. Computers and Electronics in Agriculture, 145, 311–318. doi:10.1016/j.compag.2018.01.009",
    "Howard, A., Sandler, M., Chu, G., Chen, L.-C., Chen, B., Tan, M., Wang, W., Zhu, Y., Pang, R., Vasudevan, V., Le, Q. V. & Adam, H. (2019). Searching for MobileNetV3. Proceedings of ICCV 2019, 1314–1324. doi:10.1109/ICCV.2019.00140",
    "Zhou, B., Khosla, A., Lapedriza, A., Oliva, A. & Torralba, A. (2016). Learning deep features for discriminative localization. Proceedings of CVPR 2016, 2921–2929. doi:10.1109/CVPR.2016.319",
    "Guo, C., Pleiss, G., Sun, Y. & Weinberger, K. Q. (2017). On calibration of modern neural networks. Proceedings of ICML 2017, 1321–1330.",
    "Aylor, D. E. (2003). Spread of plant disease on a continental scale: role of aerial dispersal of pathogens. Ecology, 84(8), 1989–1997. doi:10.1890/01-0619",
    "Brown, J. K. M. & Hovmøller, M. S. (2002). Aerial dispersal of pathogens on the global and continental scales and its impact on plant disease. Science, 297(5581), 537–541. doi:10.1126/science.1072678",
    "Madden, L. V., Hughes, G. & van den Bosch, F. (2007). The Study of Plant Disease Epidemics. APS Press.",
    "Kulkarni, S. S., Demirbas, M., Madappa, D., Avva, B. & Leone, M. (2014). Logical physical clocks. Proceedings of OPODIS 2014, 17–32. doi:10.1007/978-3-319-14472-6_2",
    "Jensen, R. (2007). The digital provide: information technology, market performance and welfare in the South Indian fisheries sector. Quarterly Journal of Economics, 122(3), 879–924. doi:10.1162/qjec.122.3.879",
    "Aker, J. C. (2010). Information from markets near and far: mobile phones and agricultural markets in Niger. American Economic Journal: Applied Economics, 2(3), 46–59. doi:10.1257/app.2.3.46",
    "Fabregas, R., Kremer, M. & Schilbach, F. (2019). Realising the potential of digital development: the case of agricultural advice. Science, 366(6471), eaay3038. doi:10.1126/science.aay3038",
    "Basso, B. & Antle, J. (2020). Digital agriculture to design sustainable agricultural systems. Nature Sustainability, 3, 254–256. doi:10.1038/s41893-020-0510-0",
]
for i, r in enumerate(refs, 1):
    rich([(f"{i}.  ", {"bold": True, "colour": RUST}), (r, {"size": 9.5})], after=5, indent=0.25, space=1.25)

h2("Data, standards and authorities")
for a, b in [
    ("Central Insecticides Board & Registration Committee, Government of India",
     "Major Uses of Pesticides — Fungicides, and Major Uses of Pesticides — Insecticides, as on 30.09.2026. ppqs.gov.in. Source of every dose, water volume and waiting period in the product."),
    ("OpenStreetMap contributors",
     "Niphad taluka boundary, village places, highways, railway, the Godavari and the Madhyameshwar canal network. Open Database Licence."),
    ("Open-Meteo, ERA5 reanalysis (ECMWF)",
     "4,968 recorded hourly rows for 20.12 N, 74.05 E, 1 June – 24 December 2026, plus the live forecast and the IFS ensemble. CC BY 4.0."),
    ("Mahatma Phule Krishi Vidyapeeth, Rahuri",
     "Fertiliser recommendation for semi-determinate hybrid tomato used in the nutrient panel."),
    ("PlantVillage (Hughes & Salathé) and PlantDoc (Singh et al.)",
     "Training and held-out evaluation photographs for the 14-class leaf model."),
    ("PMKSY, MahaDBT, PMFBY, Soil Health Card, e-NAM",
     "Official scheme pages linked from the Grow screen."),
]:
    rich([(a + ".  ", {"bold": True, "size": 9.5}), (b, {"size": 9.5, "colour": MUTED})], after=6, indent=0.25, space=1.25)

h2("Where the code is")
rich([("github.com/shreyascoder2006/vishwanova", {"bold": True, "colour": RUST}),
      ("  —  the prototype, the engine, the training and export scripts, the data builders, and this "
       "report's source.", {"colour": MUTED})], after=4, indent=0.25)

OUT.parent.mkdir(parents=True, exist_ok=True)
doc.save(str(OUT))
print("wrote", OUT)
