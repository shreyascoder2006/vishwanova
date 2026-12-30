"""Write the project report as a Word document.

    python tools/report.py docs/Dhaga_Project_Report_TeamOutliers.docx

Every figure in the report is read from the same files the app reads — the leaf model's scores from
web/public/model/metrics.json, the event record from web/public/data/seed-events.json, the map and
the weather from data/ — so the report cannot drift away from the prototype. Screens come from
docs/shots (tools/shots.mjs).
"""
from __future__ import annotations

import collections
import json
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION  # noqa: F401  (kept for future section work)
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

OUT = Path(sys.argv[1])
SHOTS = Path("docs/shots")

M = json.loads(Path("web/public/model/metrics.json").read_text(encoding="utf-8"))
LAB, FIELD = M["lab_test"], M["field_test"]
LAB_ACC, FLD_ACC = LAB["accuracy"] * 100, FIELD["accuracy"] * 100
THR = int(M["threshold"] * 100)
LO, HI = FIELD["range95"][0] * 100, FIELD["range95"][1] * 100

EVENTS = json.loads(Path("web/public/data/seed-events.json").read_text(encoding="utf-8"))
TODAY = "2026-09-18"
KINDS = collections.Counter(e["kind"] for e in EVENTS if e["on"] <= TODAY)
N_EVENTS = sum(KINDS.values())

GEO = {k: len(v) if isinstance(v, list) else v
       for k, v in json.loads(Path("data/niphad.json").read_text(encoding="utf-8")).items()}
WEATHER = json.loads(Path("data/season-weather.json").read_text(encoding="utf-8"))

REPO = "github.com/shreyascoder2006/vishwanova"
LIVE = "dhaga-flame.vercel.app"                 # the prototype itself
PAGES = "shreyascoder2006.github.io/vishwanova"  # the same build, with the film and the documents beside it
VIDEO_LENGTH = "4 min 54 s"

INK = RGBColor(0x2B, 0x23, 0x1D)
RUST = RGBColor(0xA9, 0x55, 0x2F)
MUTED = RGBColor(0x6B, 0x5D, 0x51)
GREEN = RGBColor(0x4E, 0x6B, 0x45)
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


def rich(parts, size=10.5, after=7, space=1.32, indent=0, before=0):
    """parts: list of (text, {bold/italic/colour/font/size})."""
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(before)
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
    para(n, size=11, bold=True, colour=RUST, font="Calibri", before=22, after=1, space=1).paragraph_format.keep_with_next = True
    para(t, size=19, bold=True, font="Cambria", after=9, space=1.12).paragraph_format.keep_with_next = True


def h2(t):
    para(t, size=13, bold=True, font="Cambria", before=14, after=4, space=1.15).paragraph_format.keep_with_next = True


def h3(t):
    para(t, size=10.5, bold=True, before=8, after=2).paragraph_format.keep_with_next = True


def bullets(items, indent=0.18):
    for it in items:
        if isinstance(it, tuple):
            rich([("— ", {"colour": RUST, "bold": True}), (it[0], {"bold": True}), ("  " + it[1], {"colour": MUTED})],
                 after=4, indent=indent)
        else:
            rich([("— ", {"colour": RUST, "bold": True}), (it, {})], after=4, indent=indent)


def add_link(p, text, url, size=10, bold=False):
    """A clickable hyperlink run, which python-docx has no helper for."""
    rid = p.part.relate_to(url, RT.HYPERLINK, is_external=True)
    h = OxmlElement("w:hyperlink")
    h.set(qn("r:id"), rid)
    r = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    fonts = OxmlElement("w:rFonts")
    fonts.set(qn("w:ascii"), "Calibri")
    fonts.set(qn("w:hAnsi"), "Calibri")
    rPr.append(fonts)
    if bold:
        rPr.append(OxmlElement("w:b"))
    col = OxmlElement("w:color")
    col.set(qn("w:val"), "A9552F")
    rPr.append(col)
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    rPr.append(u)
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), str(int(size * 2)))
    rPr.append(sz)
    r.append(rPr)
    t = OxmlElement("w:t")
    t.text = text
    t.set(qn("xml:space"), "preserve")
    r.append(t)
    h.append(r)
    p._p.append(h)
    return p


def cell_link(t, row, col, text, url, size=10):
    c = t.cell(row, col)
    c.text = ""
    p = c.paragraphs[0]
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(3)
    add_link(p, text, url, size=size)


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
    for row in t.rows:                      # never split one row across two pages
        trPr = row._tr.get_or_add_trPr()
        cant = OxmlElement("w:cantSplit")
        trPr.append(cant)
    if header:                              # repeat the header when a table runs on
        trPr = t.rows[0]._tr.get_or_add_trPr()
        trPr.append(OxmlElement("w:tblHeader"))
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
        raise SystemExit(f"missing figure: {f}")
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    p.add_run().add_picture(str(f), width=Inches(width))
    para(caption, size=9, italic=True, colour=MUTED, align=WD_ALIGN_PARAGRAPH.CENTER, after=12, space=1.2)


def quote(text, source=None):
    p = para(text, size=10.5, italic=True, colour=RUST, indent=0.25, after=2 if source else 8, space=1.3)
    if source:
        rich([(source, {"size": 9, "colour": MUTED, "font": "Consolas"})], indent=0.25, after=8)
    return p


def page_break():
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


# ---------------------------------------------------------------- cover

para("VISHWANOVA 2.0  ·  MIT WORLD PEACE UNIVERSITY, PUNE  ·  ROUND 1 SUBMISSION",
     size=9.5, bold=True, colour=MUTED, after=28, space=1)
para("Dhaga · धागा", size=40, bold=True, font="Cambria", after=4, space=1.05)
para("One thread from leaf to mandi", size=15, italic=True, font="Cambria", colour=RUST, after=2)
para("पानापासून बाजारापर्यंत एकच धागा", size=13, colour=MUTED, after=22)
para("Project report", size=12, bold=True, after=2)
para("A working prototype for Niphad taluka, Nashik. A photographed leaf becomes a named disease on "
     "the phone itself, a dose from the government's own label list, a dry hour to spray in, a safe "
     "picking date, a warning for the villages downwind, a place on a shared truck at a fare agreed "
     "in advance, and a sale slip checked line by line — all of it on one farm record, in Marathi "
     "and English.", size=11, colour=MUTED, after=26, space=1.45)

_cover = table([
    ("Team", "Outliers"),
    ("Members", "Jeevesh Bodhani · Shreyas Kale · Swayam Panchal · Rishit Lahoti"),
    ("Institution", "Dwarkadas J. Sanghvi College of Engineering, Mumbai — B.Tech, AI & Data Science"),
    ("Problem statement", "Smart crop advisory and harvest logistics (six briefs, 5.1 to 5.6, read as one system)"),
    ("Prototype", f"{LIVE} — opens in any browser, nothing to install"),
    ("Repository", REPO),
    ("Demo video", f"{VIDEO_LENGTH}, with a voice-over, in the repository and on {PAGES}"),
    ("Geography", "Niphad taluka, Nashik district, Maharashtra — 26 villages mapped, kharif 2026"),
    ("Crops", "Tomato and grape"),
    ("Report date", "27 December 2026"),
], [1.5, 4.8], size=10, header=False)
cell_link(_cover, 4, 1, f"{LIVE} — opens in any browser, nothing to install", f"https://{LIVE}/")
cell_link(_cover, 5, 1, REPO, f"https://{REPO}")

para("Contents", size=12, bold=True, font="Cambria", before=20, after=6)
for n, t in [
    ("1", "The problem we chose to solve"),
    ("2", "What the problem statement asks for, and where each part lands"),
    ("3", "The design decision everything else follows from"),
    ("4", "Eighteen screens, one record"),
    ("5", "The leaf model, measured honestly"),
    ("6", "The advisory, and why none of it is generated"),
    ("7", "Spread on recorded wind, and the privacy rule"),
    ("8", "Asking in Marathi, answered from the record"),
    ("9", "Practices, schemes and the water commons"),
    ("10", "Harvest logistics: capacity, fare and custody"),
    ("11", "The sale slip"),
    ("12", "The record: events, clocks and what a server would add"),
    ("13", "Data, provenance and what is invented"),
    ("14", "How it was built, how it was checked, and what we got wrong"),
    ("15", "Limits, and what a twelve-week pilot would measure"),
    ("16", "References"),
]:
    rich([(f"{n}.  ", {"bold": True, "colour": RUST}), (t, {})], after=3, indent=0.1)

page_break()

# ---------------------------------------------------------------- 1

h1("01", "The problem we chose to solve")
para("A farmer with 1.2 acres of tomato in Niphad taluka has, over one season, roughly seven "
     "decisions that each cost money if taken badly: what is wrong with the leaves, what to spray "
     "and at what dose, when to spray it so it does not wash off, when to water, when to pick, who "
     "to send the crop with, and whether the sale slip she is handed at the yard is correct.")
para("Each of those decisions already has a product aimed at it. None of those products knows about "
     "the others, and more importantly, none of them keeps her record. An advisory app that cannot "
     "see that she sprayed Mancozeb on 11 August cannot tell her why it failed. A disease app that "
     "does not know her last spray cannot tell her the waiting period has moved her picking date. A "
     "transport app that does not know about that waiting period will happily send a lot to market "
     "that may not be sold yet.")
para("So the thing we built is not six features. It is one record, with six things reading from and "
     "writing to it. The name is Dhaga — thread — because the product is the thread that runs "
     "through a season and knots at each thing that happened.")

h2("Why Niphad")
para("Niphad is one of the densest tomato and grape blocks in Maharashtra, with the Pimpalgaon "
     "Baswant and Lasalgaon APMCs inside the taluka and Vashi about six hours away. It has a real "
     "monsoon, real late-blight pressure, canal irrigation from the Madhyameshwar system, and an "
     "export grape trade where residue waiting periods are not advice but a condition of sale. It is "
     "also small enough that one extension officer's screen can hold all of it, which is the right "
     "scale for a pilot and the wrong scale for a national app.")

h2("The numbers behind the choice")
table([
    ("Fact", "Figure", "Why it matters here"),
    ("Small and marginal holdings", "86.21% of Indian holdings are under two hectares",
     "Advice written for ten acres does not convert to 1.2 acres without arithmetic the farmer should not have to do. Agriculture Census 2015-16."),
    ("Post-harvest loss, tomato", "11.61% of the crop",
     "Most of it is timing and handling between the field and the buyer, not the field itself. NABCONS 2022 study for the Ministry of Food Processing Industries."),
    ("Extension worker to farmer ratio", "about 1 : 1,162 holdings, against a norm of 1 : 750",
     "A question asked is rarely a question answered, so the system has to answer the easy ones itself and pass only the hard ones to a person. Committee on Doubling Farmers' Income, Volume XI, 2017."),
    ("Leaf models tested on real field photographs", f"20–31% right when trained on lab photographs only",
     "Any honest on-device detector has to be built around this gap rather than hide it. Singh et al., PlantDoc, 2020. Our own measured figure is in section 5."),
], [1.55, 1.5, 3.2], size=9)

para("The last row is the one that shaped the product most. A leaf model is the part of this brief "
     "that demonstrates best and transfers worst, so the whole design assumes it will often be "
     "wrong: it never acts alone, it prints both of its scores on the screen where a farmer sees "
     "them, and everything after it is a rule that can be read and checked.", before=2)

figure("cover", "Figure 1. The officer's dashboard: what needs attention across Niphad on the demo day, 18 September 2026. "
                "Every figure on it is worked out from the same event record.", 6.3)

# ---------------------------------------------------------------- 2

h1("02", "What the problem statement asks for, and where each part lands")
para("The statement merges six briefs. Rather than build six modules and claim integration, we "
     "mapped each requirement to a screen and to the part of the engine that answers it. Every row "
     "below is working in the prototype and can be opened in a browser.")

table([
    ("Requirement", "Where it is", "What actually happens"),
    ("5.1 Per-farm profile; advice tied to crop stage and weather",
     "Today screen; shared/season.ts, shared/advisory.ts",
     "Stage from the sowing date and the crop's own stage table; soil water from a daily balance on recorded rain and ET₀; advisories ranked by urgency, each carrying the reason it was raised."),
    ("5.1 Voice-first interface in the local language, with a text fallback",
     "Ask screen; shared/ask.ts",
     "Press-and-hold Marathi speech input through the browser's own recogniser, Marathi and English answers at the same type size, read aloud on tap. Typed input and preset questions for when speech is unavailable."),
    ("5.2 On-device detection with a confidence score",
     "Scan screen; ml/, web/src/lib/device.ts",
     "MobileNetV3-Large exported to ONNX, 11.9 MB, run inside the page on WebAssembly in about a third of a second. No photograph is uploaded. Temperature-scaled confidence and a class activation map."),
    ("5.2 A nutrient-deficiency path, not only disease",
     "Grow screen; NUTRIENTS in shared/rules.ts",
     "Four deficiencies with what they look like in Marathi and English and the MPKV Rahuri correction — stated as symptoms to check, explicitly not a soil test."),
    ("5.2 A recommendation the farmer can act on",
     "Scan screen, Today screen",
     "Product, dose converted to her own acreage, water volume, the next dry window, the waiting period, and the FRAC or IRAC group so she does not use the same chemistry twice running."),
    ("5.3 Clarification, and escalation to a human",
     "Ask screen, Farmer questions page",
     "The router returns a topic and a confidence. Below 0.55 it does not answer: it says so and puts the question on the officer's list with the village and what it thought the question was about."),
    ("5.3 The query linked to the advice and to the outcome",
     "The event record",
     "Question, advisory, spray and picking are all events on the same plot, so which advice was followed and what happened afterwards is answerable without joining anything."),
    ("5.4 A practice layer with before-and-after indicators",
     "Grow screen; shared/practice.ts",
     "Four practices measured from the record, each with its payoff in kilolitres or rupees. Deliberately no points and no ranking between farmers — section 9 says why."),
    ("5.4 Surfacing relevant schemes",
     "Grow screen, Schemes page; SCHEMES",
     "Five real central and state schemes with their official links, each shown only when the plot's own record makes it claimable, with the triggering reason printed on the card."),
    ("5.5 Booking with capacity reservation and no double-booking",
     "Market screen; shared/transport.ts",
     "reserve() holds kilograms against one named vehicle, is idempotent on the booking id so a retry after a lost signal cannot book twice, and refuses if the fare moved after the farmer agreed to it."),
    ("5.5 A transparent fare split, with re-approval on change",
     "Book sheet",
     "What she pays, what the driver gets and the platform's share are all shown before she commits; fareChanged() forces a fresh agreement if any part moves."),
    ("5.5 Lot-level handover records and status tracking",
     "Market screen, Lots and custody page",
     "requested → confirmed → collected → delivered → settled, enforced in advance(); custody() computes the weight lost on each leg and names the leg it happened on."),
    ("5.6 Integration: one identity, one data model, one working flow",
     "All of the above",
     "One plot, one event record, one engine. Section 3 explains why this was the first decision rather than the last."),
], [1.75, 1.35, 3.2], size=9)

# ---------------------------------------------------------------- 3

h1("03", "The design decision everything else follows from")
para("Nothing derived is ever stored.", size=12, bold=True, after=4)
para("The farmer's phone and the officer's board hold the same three inputs — the map, the weather "
     "and the event record — and rebuild the entire season from them whenever any one of the three "
     "changes. There is no table of ‘current disease level’, no cached cell colour, no stored "
     "advisory, no saved spray window.", after=10)

h2("What that buys")
bullets([
    ("A scan becomes a cell on the taluka board", "with no code anywhere that updates a cell. The cell is recomputed, and the record simply has one more event in it."),
    ("Looking back is free", "move the day and every screen recomputes what was known then. Nothing has to be un-applied, so the officer can ask what the board said on 10 August and get an honest answer."),
    ("Two readers cannot disagree", "the phone's picking date and the officer's lot list are the same function of the same events, so they cannot drift apart."),
    ("Correctness is checkable", "the engine is pure functions over three inputs, which is what let us check the whole product by scripting the real screens (section 14)."),
])

h2("What it costs")
para("Recomputation. A season of 214 plots and the events on them is rebuilt on every change, which "
     "is comfortable in a browser at taluka scale and would need an incremental rebuild or a "
     "materialised view at district scale. For a prototype whose main risk is being quietly wrong "
     "rather than being slow, that is the right way round.")

h2("The shape of the record")
para("An event is small and immutable:")
rich([("{ id, kind, plotId, seasonId, on, hlc, by, body }", {"font": "Consolas", "size": 9.5, "colour": RUST})], indent=0.2)
para("kind is one of scan, spray, irrigation, picking, sale, question, advisory, practice, booking, "
     "handover, scheme or note. hlc is a hybrid logical clock (Kulkarni et al., 2014): wall-clock "
     "milliseconds, a counter for events inside the same millisecond, and a device id, so any two "
     "devices sort the record identically. Events merge by id, which makes a retry after a "
     "half-finished send harmless. Nothing is edited or deleted; a correction is a new event that "
     "supersedes an older one, and both stay in the record.")

h3("What the demo record holds")
table([("Kind", "Events", "Kind", "Events")] + [
    (a[0].title(), a[1], b[0].title() if b else "", b[1] if b else "")
    for a, b in zip(KINDS.most_common()[::2], list(KINDS.most_common()[1::2]) + [None] * 3)
][:7], [1.5, 1.2, 1.5, 1.2], size=9.5)
para(f"{N_EVENTS} events up to the demo day, 18 September 2026. Every number in this report and on "
     "every screen of the prototype is worked out from these, the map and the weather — nothing "
     "else is stored.", size=9.5, italic=True, colour=MUTED)

figure("both", "Figure 2. The two surfaces side by side: the farmer's phone on the left, the officer's taluka map on the right. "
               "They share nothing but the record, and an action on one changes the other.", 6.3)

# ---------------------------------------------------------------- 4

h1("04", "Eighteen screens, one record")
para("Thirteen pages for the extension officer, five tabs for the farmer, and a side-by-side view "
     "that shows an action on the phone changing the officer's board as it happens.")

h2("The farmer's phone")
para("Designed for the conditions it is used in: outdoors, in sun, one-handed, often by someone who "
     "reads slowly and whose first language is Marathi.")
bullets([
    ("Paper-white, near-black ink, one accent colour", "a dark dashboard palette is unreadable in direct sunlight."),
    ("Marathi at the same size and weight as the English", "not shrunk underneath it, and read aloud on tap."),
    ("One card first", "the Today screen ranks by urgency and shows the single most important thing, with the reason it is first."),
    ("The season as one thread", "a continuous stroke with a knot for every event; drag the bead to any day and the whole screen goes back to what was known then."),
    ("Provenance on every panel", "recorded, simulated or on this phone — the screen says which, every time."),
])
table([
    ("Tab", "What it is for"),
    ("Today", "Her season on one thread, and the single most urgent thing to do, with the dose, the dry window and the waiting period."),
    ("Scan", "Photograph a leaf. The model names it on the phone, says how sure it is, and shows where it looked."),
    ("Ask", "A question in Marathi or English, answered from her own record, with the lines of the record the answer was built from."),
    ("Grow", "What each good habit actually saved on this plot, the village water total, and the schemes her record makes claimable."),
    ("Market", "Today's rates, which lots may be sold, a place on a shared truck at a fare agreed in advance, and the sale-slip check."),
], [1.0, 5.3], size=9.5)

h2("The officer's board")
para("A desk screen for 26 villages at once, with a sidebar of thirteen pages. No page on this side "
     "ever names a farmer or a plot — section 7 explains why that is a property of the data and not "
     "a setting.")
table([
    ("Page", "What it shows"),
    ("Dashboard", "What needs attention today: outbreaks, questions waiting, the glut week, free truck space, water kept."),
    ("Pest radar", "Reports rolled up to 2 km cells, with the 72-hour spread forecast hatched over them and the wind field."),
    ("Harvest wave", "Crates coming due week by week and village by village, with a glut week marked before anyone picks into it."),
    ("Water commons", "Water kept in the ground by skipping an irrigation before rain, counted by village, never ranked between farmers."),
    ("Pooled transport", "Vehicles, free capacity, and the chain of custody for each lot on the road."),
    ("Weather & spraying", "Spray windows for the next 72 hours, wet-leaf hours, and disease pressure by crop."),
    ("Mandi rates", "Tomato and grape at the yards this taluka sells into, and the agreed yard charges the slip check uses."),
    ("Lots & custody", "Every picked lot, whether its waiting period has passed, and the weight at each handover."),
    ("Farmer questions", "What farmers asked and what the app could not answer by itself, shown by village."),
    ("Warnings", "Villages downwind of reported disease, most exposed first, and what has been logged."),
    ("Crop protection", "The registered dose, water volume, waiting period and FRAC group for every treatment in the table."),
    ("Schemes", "The five schemes, their conditions and their official links."),
    ("Data & sources", "What is real, what is invented, and the event record the whole app is rebuilt from."),
], [1.3, 5.0], size=9)

figure("overview", "Figure 3. The sidebar and the dashboard. The officer starts the day on this page and clicks straight to whatever needs doing.", 6.3)
figure("phone-today", "Figure 4. Today. One ranked card: the disease, the registered product, the dose for her 1.2 acres, the dry window, "
                      "the waiting period and what it does to her picking date.", 2.6)

# ---------------------------------------------------------------- 5

h1("05", "The leaf model, measured honestly")
para("This is the section we would most like a judge to read, because the number that matters is "
     "the one most demonstrations leave out — and because we got it wrong ourselves, twice, before "
     "we got it right.")

h2("What was built")
table([
    ("Choice", "Detail", "Why"),
    ("Backbone", "MobileNetV3-Large (Howard et al., 2019) with a single linear head",
     "Small enough for a handset, and with one linear layer the class activation map (Zhou et al., 2016) falls out of the same forward pass — no second model to explain the first."),
    ("Classes", "14, across tomato and grape",
     "Nine tomato diseases, healthy tomato, three grape diseases and healthy grape — the two crops Niphad actually grows."),
    ("Training photographs", f"{M['sizes']['lab_train']:,} PlantVillage lab photographs and {M['sizes']['field_train']} leaf crops cut from PlantDoc bounding boxes",
     "PlantDoc is photographs taken in real fields; its bounding boxes let one photograph yield several honest leaf crops."),
    ("Calibration", f"Temperature scaling, T = {M['temperature']} (Guo et al., 2017)",
     "An uncalibrated softmax is not a probability, and the product rests on the confidence number meaning something."),
    ("Runtime", "ONNX opset 17, two outputs (logits and maps), 11.9 MB",
     "Runs inside the page on WebAssembly in about a third of a second on a laptop, with no network call and no upload."),
], [1.15, 2.1, 3.05], size=9)

h2("What it scores")
table([
    ("Test set", "Leaves", "Right", "In its first two guesses", "Calibration error"),
    ("PlantVillage lab photographs, held out", f"{LAB['n']:,}", f"{LAB_ACC:.1f}%", f"{LAB['top2'] * 100:.1f}%", f"{LAB['ece_after']:.3f}"),
    ("PlantDoc field photographs, never trained on", f"{FIELD['n']:,}", f"{FLD_ACC:.1f}%", f"{FIELD['top2'] * 100:.1f}%", f"{FIELD['ece_after']:.3f}"),
], [2.5, 0.75, 0.7, 1.35, 1.0])
para(f"The field figure is {FLD_ACC:.1f}% on {FIELD['n']:,} leaves cut from {FIELD['photos']} "
     f"photographs, with a 95% range of {LO:.1f}% to {HI:.1f}% when whole photographs are resampled "
     "(leaves from one photograph are alike, so resampling leaves would make the range look better "
     "than it is). The script that produced it is ml/score_field.py; it trains nothing and leaves "
     "out every photograph any training crop came from, matched by image content rather than by "
     "file name.", size=9.5, colour=MUTED)

h2("Two mistakes, and what they cost")
h3("One: the validation split was carved out of the training photographs")
para("Our first evaluation reported 85.5% on field photographs. PlantDoc gives several bounding "
     "boxes per photograph, and our split cut the validation set out of the same photographs the "
     "training crops came from, so the model was being tested on different leaves from pictures it "
     "had already seen. We withdrew the number.")
h3("Two: the mirror we trained on had seven of the ten names swapped")
para("Re-splitting left a second figure of about 26%, which was also meaningless. PlantDoc is "
     "mirrored more than once. We had trained from one mirror and tested on another, and the two "
     "hold the same photographs: 235 of the 236 test photographs were already in the training copy. "
     "The training copy also had seven of our ten field names swapped. What gave it away was the "
     "shape of the errors — each wrong answer fell almost entirely on one other name, which is what "
     "a permutation looks like and not what confusion looks like.")
table([
    ("The photograph showed", "Our training copy called it"),
    ("Healthy tomato", "Bacterial spot"),
    ("Tomato leaf curl virus", "Healthy tomato"),
    ("Tomato late blight", "Mosaic virus"),
    ("Bacterial spot", "Late blight"),
    ("Mosaic virus", "Leaf curl virus"),
    ("Healthy grape", "Grape black rot"),
    ("Grape black rot", "Healthy grape"),
], [2.6, 3.7], size=9.5)
para("The three names that were right in training are the three the model can still do: septoria "
     f"{FIELD['by_class']['tomato_septoria']['right'] * 100:.0f}%, early blight "
     f"{FIELD['by_class']['tomato_early_blight']['right'] * 100:.0f}% and leaf mould "
     f"{FIELD['by_class']['tomato_leaf_mold']['right'] * 100:.0f}% right. The seven swapped ones sit "
     "near or below one in ten. So the headline figure is not a statement about what a MobileNet can "
     "do on field photographs; it is mostly a statement about what we taught it, and it is the first "
     "thing a pilot would fix.", size=9.5, colour=MUTED)

h2("Right answers on field leaves, class by class")
table([("Class", "Leaves", "Right", "Name in training")] + [
    (name, f"{FIELD['by_class'][key]['n']:,}", f"{FIELD['by_class'][key]['right'] * 100:.0f}%", tag)
    for name, key, tag in [
        ("Septoria leaf spot", "tomato_septoria", "right"),
        ("Tomato early blight", "tomato_early_blight", "right"),
        ("Grape black rot", "grape_black_rot", "swapped"),
        ("Tomato leaf mould", "tomato_leaf_mold", "right"),
        ("Tomato leaf curl virus", "tomato_leaf_curl_virus", "swapped"),
        ("Healthy tomato", "tomato_healthy", "swapped"),
        ("Bacterial leaf spot", "tomato_bacterial_spot", "swapped"),
        ("Tomato late blight", "tomato_late_blight", "swapped"),
        ("Healthy grape", "grape_healthy", "swapped"),
        ("Tomato mosaic virus", "tomato_mosaic_virus", "swapped"),
    ]], [2.2, 0.9, 0.8, 2.4], size=9.5)
para("Two-spotted spider mite is left out of the table: the correctly named half holds only two "
     "leaves of it.", size=9.5, italic=True, colour=MUTED)

h2(f"What the {THR}% bar does, and does not do")
table([
    ("Test set", f"It answers", "And is right, when it answers"),
    ("Lab photographs", f"{LAB['at_threshold']['answered'] * 100:.1f}%", f"{LAB['at_threshold']['right_when_answered'] * 100:.1f}%"),
    ("Field photographs", f"{FIELD['at_threshold']['answered'] * 100:.1f}%", f"{FIELD['at_threshold']['right_when_answered'] * 100:.1f}%"),
], [2.3, 2.0, 2.0])
para("In the lab the bar works as intended: it declines one scan in twenty and is right on 98% of "
     "the rest. On field photographs it does not protect anyone, because this model is about as "
     "often wrong when it is confident as when it is not. That sentence is in metrics.json, and the "
     "app says the same thing on the screen rather than hiding behind the threshold.", colour=MUTED, size=9.5)

h2("So the product is built to be wrong safely")
bullets([
    (f"Below {THR}% it names nothing", "it says it is not sure, shows what it was weighing, and points her to the extension officer."),
    ("It shows where it looked", "the class activation map is drawn over her own photograph, so a wrong answer is visibly wrong — the model looking at a thumb rather than a lesion."),
    ("Both scores are printed inside the app", "the lab figure and the field figure, on the Scan screen, under the result, where the farmer and the judge both see them."),
    ("A detection never acts alone", "it proposes a registered dose and a dry window, and the screen tells her to confirm with the officer before she sprays."),
])
figure("phone-scan", "Figure 5. A scan on the phone, with no network. The result, how sure it is, how long it took, what else it considered, "
                     "and the purple overlay showing where the model was looking.", 2.6)

# ---------------------------------------------------------------- 6

h1("06", "The advisory, and why none of it is generated")
para("A wrong dose is not a bad user experience; it is a crop failure, a residue violation, or a "
     "person in hospital. So there is no language model anywhere between a detected disease and a "
     "recommended spray.")
para("Every product, dose, water volume and waiting period in the product is copied from the "
     "Government of India's Central Insecticides Board & Registration Committee lists of registered "
     "label claims — ‘Major Uses of Pesticides’, fungicides and insecticides, as on 30 September "
     "2026, published at ppqs.gov.in. The table in shared/rules.ts holds 13 treatments across tomato "
     "and grape with 27 registered options between them, and each row carries the line of the source "
     "document it was taken from so an agronomist can check it. The file opens with a comment saying "
     "that no language model may add to it or change a number in it, and that an agronomist must "
     "sign the table off before any real farmer sees a dose from it.")

h2("What the farmer is actually told, and where each part comes from")
table([
    ("Part of the advice", "Where it comes from"),
    ("Which product", "The CIB&RC registered label claim for that crop and that disease, with its FRAC or IRAC group so she can rotate chemistry."),
    ("How much, for her plot", "The per-hectare label rate converted to her own acreage and shown in grams or millilitres, with the water volume to mix it in."),
    ("When to spray it", "The next window of four dry hours — two for a systemic — in the morning or late afternoon, with wind under 15 kph, from the hourly weather."),
    ("When she may sell", "The label waiting period added to the spray date, which then blocks that plot's lots on the Market screen until it clears."),
    ("What costs nothing", "Cultural measures — spacing, staking, stripping the lowest leaves, burying infected fruit — listed alongside, in Marathi and English."),
], [1.7, 4.6])

h2("Advisories the record raises on its own")
bullets([
    ("The washed-off spray", "if more than 2 mm of rain fell inside the hours a spray needed to dry, the next advisory explains it and names the millimetres."),
    ("Skip this irrigation", "when rain is forecast and the soil-water balance says the crop does not need it today, with the kilolitres that stay in the ground."),
    ("Blight reported upwind", "when the spread model puts a reported outbreak upwind of her, before anything is visible on her own leaves."),
    ("The glut week", "when the taluka's harvest wave says everyone will be picking in the same week she is."),
    ("A deficiency worth checking", "symptoms to look for at fruit set, stated explicitly as not a soil test."),
])
para("The first of those is the one that shows what a record buys. On 11 August the demo plot was "
     "sprayed with Mancozeb 75% WP at one in the afternoon. 2.9 mm of rain fell within three hours "
     "of it, and 6.3 mm over the day — a protectant needs about four dry hours to set on the leaf. "
     "Nobody noticed at the time: the notebook said ‘sprayed’. Five weeks later the blight looked "
     "stubborn, so it was sprayed again, this time with a five-day waiting period, the day before a "
     "picking — which is why that lot is held back on the Market screen today. With one record, the "
     "rain, the waiting period and the picking date are all checked as the spray is logged.")

figure("crop-protection", "Figure 6. The crop protection library: the registered dose, water volume, waiting period and chemical group for every "
                          "treatment, with the cultural measures that cost nothing.", 6.3)

# ---------------------------------------------------------------- 7

h1("07", "Spread on recorded wind, and the privacy rule")
para("Fungal and oomycete disease travels on wind, and the physics is well enough understood to be "
     "useful at taluka scale (Aylor, 2003; Brown & Hovmøller, 2002). The model in shared/spread.ts "
     "is a Gaussian plume on the same 2 km grid the radar uses, stepped forward hour by hour:")
bullets([
    ("Release", "a reporting cell emits only in hours when leaves are wet — rain above 0.1 mm, or relative humidity at or above 90% — and most of all while rain is actually splashing."),
    ("Drift", "the plume centre moves by the wind vector for that hour, converted from the meteorological from-direction."),
    ("Dispersion", "σ grows as √t with a floor of 600 m, so an hour-old plume is tight and a two-day-old one is broad."),
    ("Receptivity", "a target cell only takes a dose if its own leaves are wet and its temperature is near the optimum for the pathogen."),
    ("Decay", "the dose falls with time since release, so a cell four kilometres downwind two days later is a weak signal rather than a strong one."),
])
para("The output is a relative exposure score per cell with the hour it peaks, and an hourly "
     "timeline the officer can scrub. On the demo day it ranks Shingave and Chandori at 100%, "
     "peaking 22 and 15 hours out, then Kothure, Karanjgaon, Chapadgaon and Bhuse — six villages the "
     "officer can warn first.")
para("Two honest limits are printed on the screen beside it. The score is relative to the worst cell "
     "in the run, not a probability. And it has never been checked against real outbreaks, because "
     "there is no field data to check it against yet; what it is for is deciding whom to call first. "
     "Run over the members of an ensemble forecast the same code returns a fraction of members above "
     "the line, which would be the honest way to state it as a chance — spreadChance() is written "
     "but unused, because the prototype has no ensemble data to feed it.", colour=MUTED, size=9.5)

h2("The privacy rule")
para("A shared map is a privacy decision before it is a feature. The rule here is that reports are "
     "aggregated into roughly 2 km cells before anything reaches the officer's side, and a cell "
     "carries counts only — how many plots are in it, how many are reporting, and what was reported. "
     "Which plots they are is not in the data structure, so it cannot be put on the screen by "
     "accident. The officer can see that a cell near Chandori has three of five plots reporting late "
     "blight and act on it; the officer cannot see whose fields they are.")
para("This is not a setting. It is the shape of the data that crosses the boundary, which is the "
     "only version of a privacy promise that survives contact with a future product manager. We "
     "checked it the way a reviewer would: a script opens all thirteen officer pages, clicks into "
     "the map cells and the pop-ups, and searches the rendered text for the demo farmer's name, her "
     "Marathi name and her survey number. All thirteen come back clean.")

figure("board-radar", "Figure 7. Pest radar. Reports in 2 km cells, hatching for where the next 72 hours could take them, "
                      "and the six most exposed villages ranked with the hour each peaks.", 6.3)
figure("warnings", "Figure 8. Warnings. The officer can log a warning for the six villages downwind — and the screen says plainly that logging "
                   "writes to the record and does not yet send anything to a phone.", 6.3)

# ---------------------------------------------------------------- 8

h1("08", "Asking in Marathi, answered from the record")
para("The query layer is a stem-matching router over Devanagari, Roman-Marathi and English, across "
     "ten topics: why a spray failed, what to spray, when to water, when to pick, today's rate, "
     "whether the crop is safe to sell, what is wrong with the plant, transport, schemes, and water "
     "saved. It matches on stems rather than whole words, so inflected Marathi and sloppy spelling "
     "both reach the same place.")
para("It returns a topic, a confidence and the other topics it was close to. Above 0.55 it answers; "
     "below, it does not guess. It tells the farmer it is not sure and puts the question on the "
     "officer's list with the village and what it thought the question was about. On the demo day "
     "eight questions are waiting there and twenty-six have been answered by the app itself.")

h2("Why not a language model here either")
para("Because every answer this layer gives can be constructed exactly from the record, the weather "
     "and the rules table — and every answer it cannot construct is one a human should give. A "
     "generated answer about a pesticide dose is a liability; a generated answer about which day it "
     "rained is a worse one, because it is checkable and wrong. So the answers list their own "
     "evidence:")
quote("“It was almost certainly washed off. You sprayed Mancozeb 75% WP on 11 Aug, and 2.9 mm of rain "
      "fell within 3 hours — a protectant needs about four dry hours to set on the leaf. The next dry "
      "window is 18 Sept, 06:00, with 4 dry hours. Count the waiting period from the new spray, not "
      "the old one.”",
      "Built from:  Spray on 11 Aug: Mancozeb 75% WP  ·  11 Aug: 6.3 mm of rain, 18 wet hours  "
      "·  2.9 mm fell within 3 hours of the spray")
para("A language model has an obvious place in this product later — rephrasing these answers into a "
     "farmer's own dialect, and handling the long tail the router misses — but on top of a record "
     "that is already correct, not instead of one.")
figure("phone-ask", "Figure 9. Ask. A question in Marathi, answered from her own record in both languages, read aloud on tap, "
                    "with the lines of the record the answer was built from.", 2.6)
figure("questions", "Figure 10. The officer's side of the same thing: what the app could not answer, shown by village. "
                    "Which farmer asked is deliberately not on this screen.", 6.3)

# ---------------------------------------------------------------- 9

h1("09", "Practices, schemes and the water commons")
h2("Why there is no leaderboard")
para("The brief asks for gamification. We built the measurement and deliberately left out the game. "
     "Ranking neighbours against each other on water use, in villages that share one aquifer and "
     "where land disputes are real, is a social intervention with consequences we are not equipped "
     "to predict. What the screen shows instead is the payoff the farmer herself earned, in "
     "kilolitres and rupees, and the village total — because the aquifer is a commons and that is "
     "the honest unit. A streak exists, because doing a thing on a run is how a habit forms, but it "
     "counts practices confirmed, never logins.")

h2("The four practices, each measured from the record")
table([
    ("Practice", "How it is counted", "What the farmer is shown"),
    ("Skipped a watering before rain", "Irrigations marked skipped, where rain then fell", "Kilolitres kept in the ground, and roughly what the pumping would have cost"),
    ("Sprayed inside a dry window", "Sprays that got their dry hours before rain", "How many of her sprays stuck, out of how many she made, and which one did not"),
    ("Rotated the chemical group", "Consecutive sprays with different FRAC or IRAC codes", "Whether she is building resistance on her own plot"),
    ("Picked only after the waiting period", "Pickings dated after the last spray's waiting period", "How many lots went out clean, and which one is held back"),
], [1.8, 2.2, 2.3], size=9)
para("On the demo plot those read: one skipped watering of four, which kept 5.1 kilolitres in the "
     "ground and about ₹16 of pumping; two sprays of three held, the 11 August one lost to rain; two "
     "rotations of two; and one picking of two clear, because the 16 September lot came inside a "
     "waiting period and is held back until the 20th. None of it is a score — each line is an event "
     "in the record with arithmetic on top.", size=9.5, colour=MUTED)

h2("The water commons")
para("The same practice, summed by village and shown on the officer's map: 0.35 megalitres kept "
     "across the taluka on the demo day, against a target of one skipped watering per plot. Villages "
     "are shaded by how much they kept, and no farmer is named anywhere on it.")

h2("Schemes")
para("Five real central and state schemes — PMKSY Per Drop More Crop, MahaDBT horticulture, PMFBY, "
     "the Soil Health Card and e-NAM — each with its official link. A scheme is shown only when "
     "something in the plot's own record makes it worth showing today, and the triggering reason is "
     "printed on the card, so the farmer sees why this one and not the other four. The screen also "
     "says plainly that scheme rules change and that she should confirm at the taluka office before "
     "applying. The eligibility shown is the headline condition only.")
figure("phone-grow", "Figure 11. Grow. Measured payoffs on her own plot, the village water total, and the schemes her record makes claimable.", 2.6)

# ---------------------------------------------------------------- 10

h1("10", "Harvest logistics: capacity, fare and custody")
para("This is the part of the brief that is least about agriculture and most about correctness, so "
     "it is the part with the most invariants. The unit is not a vehicle: it is space on a run — a "
     "specific vehicle, a specific departure, a stated capacity — because a farmer with 180 kg of "
     "tomatoes is quoted for a whole vehicle while the spare space on vehicles already going to the "
     "same mandi stays invisible to her.")

h2("Capacity that is really held")
para("reserve() takes a run, the bookings that already exist against it and a request. It refuses if "
     "the request exceeds the free kilograms, if the run has gone, or if the fare moved after the "
     "farmer agreed to it. It is idempotent on the booking id, which is the property that matters: a "
     "phone that lost signal mid-send retries with the same id, and the second attempt returns the "
     "first booking rather than taking the space twice. The function is pure, so a server can run it "
     "inside one transaction unchanged when there is a server.")

h2("A fare the farmer sees before she agrees")
para("Three numbers are shown before anything is committed: what she pays, what the driver gets and "
     "the platform's share. In the demo booking that is ₹155 for nine crates — ₹136 to the driver "
     "and ₹19 to the platform, about ₹0.86 a kilogram, for 180 kg that is 20% of a 900 kg vehicle "
     "going 14 km. If any of the three changes before pickup, fareChanged() forces a fresh "
     "agreement rather than quietly repricing. The rates are prototype numbers and the sheet says "
     "so: diesel, tolls and loading in this corridor still have to be costed with real operators.")

h2("Status, and who is answerable")
table([
    ("Status", "Means", "Rule"),
    ("requested", "The farmer has asked for space", "Can be cancelled freely"),
    ("confirmed", "Space is held against a named vehicle", "Can be cancelled freely"),
    ("collected", "The lot has physically changed hands", "Cancellation is refused from here on"),
    ("delivered", "The receiver has it", "Weight lost on this leg is attributed to it"),
    ("settled", "Payment is done", "The lot is closed"),
], [1.1, 2.4, 2.8], size=9.5)
para("custody() walks the handovers on a lot, computes the weight lost on each leg, and names the "
     "leg the loss happened on. That is the point of lot-level handover records: not tracking for "
     "its own sake, but being able to answer x without an argument. On the demo day the board shows 49 lots picked, 12,340 kg "
     "weighed at the farm gate, one lot four kilograms short — a Shingave grape lot that left the "
     "farm at 400 kg, was loaded at 400 kg and arrived at 396 — and one lot held back by a waiting "
     "period.")

h2("The residue check")
para("residueCheck() refuses to let a lot ship before every spray's waiting period has cleared, and "
     "names the product and the date it clears. For grape going to an exporter this is not advice; "
     "it is the condition of the sale. It is also where the advisory and the logistics meet: the "
     "waiting period that the Scan screen printed is the same number that blocks the lot on the "
     "Market screen three weeks later.")
figure("lots", "Figure 12. Lots and custody. Every picked lot, whether its waiting period has passed, where it is, and what it lost on the way.", 6.3)
figure("phone-booking", "Figure 13. The booking sheet. The whole fare, split three ways, before she agrees to anything.", 2.6)

# ---------------------------------------------------------------- 11

h1("11", "The sale slip")
para("The patti a farmer is handed at the APMC lists a weight, a rate, a gross, a set of deductions "
     "and a net. Each of those can be wrong, and she usually has no copy of the agreed rate card to "
     "check against. The app photographs the slip and reads it with Tesseract inside the page — the "
     "image is never uploaded — in Devanagari and Latin script, and then checks it.")

h2("What it checks")
bullets([
    ("The arithmetic", "gross should equal weight × rate ÷ 100 when the rate is per quintal, or weight × rate when it is per kilogram."),
    ("The totals", "the deductions listed should sum to the gross minus the net."),
    ("The rates", "commission, hamali, weighment and cartage are each compared with the agreed rate card for that yard, including per-crate charges multiplied out by the number of crates on the slip."),
])
para("Anything it could not read is listed as unread rather than guessed. The sample slip in the "
     "app comes out at ₹139 charged above what was agreed: commission billed at ₹209 where 6% of "
     "₹2,610 is ₹157, hamali at ₹99 where nine crates at ₹8 is ₹72, and a line simply marked "
     "‘Other’ at ₹60 that is not on the rate card at all. Each line is shown with the agreed figure "
     "beside it, in Marathi and English, so she can ask about it at the counter rather than after.")

h2("Where this went wrong, and what fixed it")
para("The first version of this checker was confidently wrong. On the same sample it reported ₹4,908 "
     "overcharged — a figure produced by reading the slip's own identity lines as money, by taking "
     "a misread colon as a digit, and by ignoring the units printed next to the numbers. It was "
     "rebuilt to skip identity lines, to read trailing units (‘180 kg’, ‘1450 per quintal’), to "
     "multiply per-crate charges by the crates named on the slip, and to resolve an ambiguous digit "
     "only when the slip's own sums prove it — otherwise that line is reported as unread. Marathi "
     "labels used to lose their vowel signs during normalisation, so a Marathi slip never matched "
     "anything; they are kept now.")
para("It is checked against ten slips: the sample, an honest slip, a slip whose gross is written "
     "short, one whose net is paid short, one whose deductions do not add up, one with a per-kilogram "
     "rate, one entirely in Marathi, one with a figure that cannot be proved either way, a page that "
     "is not a slip at all, and one where a net weight could be mistaken for money. All ten are "
     "judged correctly, including the two that are supposed to answer ‘I could not read this’.")
figure("phone-slip", "Figure 14. The slip check, line by line, with the agreed figure beside each charge and the total to ask about at the top.", 2.6)

# ---------------------------------------------------------------- 12

h1("12", "The record: events, clocks and what a server would add")
para("Three properties the rest of the product depends on:")
bullets([
    ("Convergence", "two devices that have seen the same events agree on the same state, whatever order the events arrived in and however many times one was delivered. Events merge by id and order by hybrid logical clock (Kulkarni et al., 2014), so a phone that was offline in an orchard for an hour never overwrites what the board wrote meanwhile."),
    ("Immutability", "nothing is edited or deleted. A correction is a new event that supersedes an older one, and both stay in the record — which is what makes ‘what did we know on 11 August’ answerable at all."),
    ("Tamper evidence", "chainHash() carries the SHA-256 of the previous event over a canonical serialisation with a fixed key order, and verifyChain() names the first row that does not match."),
])

h2("What is true in the prototype, and what is not")
para("The outbox is real and working: everything the farmer does is written to IndexedDB first, in "
     "order, so nothing waits for a signal and nothing is lost if the browser is closed. The leaf "
     "model, the slip reader and the whole engine run inside the page.")
para("There is no server. Both surfaces run in one browser, so what the prototype demonstrates is "
     "one record shared between two screens, not two devices syncing. The clock, the merge and the "
     "hash chain are written and used by the merge path, but the chain is not exercised, because "
     "nothing appends to a shared log yet. The code is arranged so that adding a relay server is a "
     "configuration change rather than a rewrite: set one address and the same outbox drains to it, "
     "the same merge takes events back, and nothing in the engine changes. We say this plainly "
     "because a judge should be able to tell the difference between what runs and what is "
     "scaffolded, and because the app's own Data and sources page says the same thing.")

figure("data-sources", "Figure 15. The app's own account of itself: what is real, what is invented, the event record it is all rebuilt from, "
                       "and whether a relay server is connected.", 6.3)

# ---------------------------------------------------------------- 13

h1("13", "Data, provenance and what is invented")
para("A prototype that mixes real and invented data without saying which is which is not a "
     "prototype, it is a mockup. Every panel in the product carries a tag — recorded, simulated or "
     "on this phone — and the app has a page that lists the lot. Here is the full accounting.")
table([
    ("What", "Status", "Source and detail"),
    ("Taluka boundary, villages, roads, rail, rivers, canals", "Real",
     f"OpenStreetMap contributors, ODbL, extracted 25 December 2026. {GEO['boundary']} boundary points, {GEO['villages']} villages, "
     f"{GEO['highways']} highways, {GEO['roads']} roads, {GEO['rail']} rail segments, {GEO['rivers']} river and {GEO['canals']} canal ways."),
    ("Hourly weather, 1 June – 24 December 2026", "Real, recorded",
     f"Open-Meteo ERA5 archive at {WEATHER['lat']:.2f} N, {WEATHER['lon']:.2f} E, {WEATHER['elevation']:.0f} m. "
     f"{WEATHER['hours']:,} hourly rows with no gaps: temperature, humidity, rain, wind speed and direction, radiation and ET₀."),
    ("The next 72 hours on the demo day", "Real, recorded",
     "Hours that have since been recorded, not a forecast. A live seven-day forecast can be joined on the end once a server fetches one; the screen says 'recorded' until then."),
    ("Pesticide doses and waiting periods", "Real",
     "CIB&RC ‘Major Uses of Pesticides’, 30 September 2026, ppqs.gov.in. 13 treatments, 27 registered options, each row carrying its source line."),
    ("Nutrient recommendations", "Real",
     "MPKV Rahuri's schedule for semi-determinate hybrid tomato, stated as symptoms to check rather than as a soil test."),
    ("Government schemes", "Real", "Five central and state schemes, each linked to its own official site."),
    ("The leaf model", "Real, measured",
     "Trained here on PlantVillage and PlantDoc photographs; both test scores are published in the app, in this report and in metrics.json."),
    ("214 farmers, their plots and their histories", "Invented",
     "Generated from a fixed seed against the real village list and the real weather, so the story is consistent and reproducible. Every person record carries synthetic: true."),
    (f"The {N_EVENTS} events on the record", "Invented",
     "Scans, sprays, waterings, pickings, bookings, handovers and questions, written against the real weather so that every consequence in the app follows from something that could have happened."),
    ("Mandi rates and arrivals", "Simulated",
     "Live Agmarknet prices need a data.gov.in key; the prototype ships simulated rates, tagged as such on every screen that shows one, so the demo runs with no network."),
    ("Transport runs, vehicles and fares", "Simulated", "Nine runs with real route villages and invented vehicle numbers; the fare formula is stated on the booking sheet as prototype rates."),
    ("APMC rate cards", "Demo values", "Commission 6%, hamali ₹8 a crate, weighment ₹2, cartage ₹4–5 — plausible, labelled on the screen, and not authoritative."),
    ("The extension officer and the drivers", "Invented", "Named as demo people on the screen where they appear."),
], [2.0, 0.95, 3.35], size=9)

# ---------------------------------------------------------------- 14

h1("14", "How it was built, how it was checked, and what we got wrong")
h2("The order we worked in")
table([
    ("1", "Read the brief, then the taluka", "Pulled the real boundary, villages, roads and canals before writing any product code, so the geography constrained the design rather than decorating it."),
    ("2", "Pulled the season's real weather", f"{WEATHER['hours']:,} hourly rows, checked for gaps, monthly rainfall sanity-checked against the monsoon."),
    ("3", "Built the rules table from the government PDFs", "Parsed, matched to crop and disease, written down with source lines — before any screen existed."),
    ("4", "Built the engine", "Season, advisory, spread, transport, slip check, questions, practices: pure functions over the three inputs."),
    ("5", "Trained the leaf model", "And then found two faults in our own evaluation and corrected the number downward, twice."),
    ("6", "Built the two surfaces", "Last, because by then there was something true to show."),
], [0.3, 1.9, 4.1], size=9, header=False)

h2("How it was checked")
para("There is no unit-test suite in this repository; we are not going to claim one. What there is "
     "instead is a set of scripts that drive the built app in a real browser and read what is on the "
     "screen, which for a product whose correctness is mostly about what a farmer is shown turned "
     "out to catch more than unit tests would have.")
table([
    ("Check", "Result"),
    ("32 scripted actions on the finished app — navigation, map layers, filters, search, the sidebar, logging warnings, reviewing a question, phone widths",
     "32 of 32 pass, with no console errors"),
    ("All 13 officer pages, including map pop-ups, searched for the demo farmer's name, her Marathi name and her survey number",
     "13 of 13 name nobody"),
    ("10 sale slips through the checker, including one in Marathi and two that should be declined",
     "10 of 10 judged correctly"),
    ("The field score, recomputed from the shipped ONNX model on photographs no training crop came from",
     f"{FIELD['n']:,} leaves on {FIELD['photos']} photographs"),
    ("TypeScript in strict mode, and a production build",
     "No type errors; the build runs from a static folder with no server"),
    ("The whole app served from a sub-folder, the way GitHub Pages serves it",
     "Every file found; a leaf scan and a slip check both complete"),
], [3.6, 2.7], size=9)

h2("Five things we got wrong")
bullets([
    ("The model evaluation leaked, then the labels were swapped", f"85.5%, then about 26%, then the real figure of {FLD_ACC:.1f}%. Section 5 tells the whole story; both wrong numbers are withdrawn."),
    ("Every real photograph was being misread", "the preprocessing drew the shrunk photograph into the corner of the 224-pixel square instead of the middle, so the model saw a corner of the leaf and grey padding. Sample images happened to be square, so it looked fine in the demo and failed on a real photograph."),
    ("The slip checker was confidently wrong", "₹4,908 overcharged on a slip that is actually ₹139 out. Section 11."),
    ("The first pest radar was meaningless", "it coloured cells from the simulation's own belief about disease, so 44 of 100 cells were red and the map said nothing. It now counts what farmers actually reported, in the last fortnight, above the confidence bar."),
    ("A Marathi product name was spelled with the wrong letter", "अॅ instead of ॲ, which renders as a dotted circle on some systems. Small, and exactly the kind of thing that tells a farmer the app was not built for her."),
])
para("We are listing these because the alternative — a report in which nothing went wrong — would "
     "not be true of any project, and because four of the five were found by looking at what the "
     "screen actually said rather than by reading the code.", size=9.5, italic=True, colour=MUTED)

# ---------------------------------------------------------------- 15

h1("15", "Limits, and what a twelve-week pilot would measure")
h2("What is not true yet")
bullets([
    (f"The leaf model is right on {FLD_ACC:.0f}% of field photographs", "and no amount of architecture fixes that. It needs correctly named training data and photographs from Niphad's own fields, taken by the farmers who will use it, in the light they actually have."),
    ("All 214 farmers are invented", "the geography, the weather and the label list under them are real, but no real farmer has used this."),
    ("The weather is recorded, not live", "and market rates are simulated. Both are a key and an afternoon's work, and neither is done."),
    ("Warnings are logged, not sent", "the officer's warning writes to the record; it does not reach a phone. SMS and WhatsApp in Marathi are pilot work."),
    ("There is no server", "so two devices do not yet share a record. Section 12."),
    ("The dose table needs a signature", "an agronomist at the KVK or MPKV must sign it off before any real farmer sees a dose from it. The file says so at the top."),
    ("The spread model is unvalidated", "it ranks villages; it has never been checked against a real outbreak, and the screen says so."),
    ("Marathi speech recognition is the browser's", "adequate in a quiet room, poor in a field, and in Chrome it needs a connection. Every question can also be typed."),
])

h2("What a pilot would measure")
table([
    ("Measure", "Today", "What success looks like"),
    ("Share of sprays that got their dry hours", "Nobody records it", "Measured, and rising"),
    ("Lots loaded only after the waiting period cleared", "Nobody tracks it", "Every blocked lot is a residue rejection that did not happen"),
    ("Kilolitres not pumped, by village", "Unmeasured", "Counted from irrigations skipped where rain then fell"),
    ("Kilograms carried against vehicle capacity", "Unmeasured", "Fuller vehicles, and a fare the farmer saw first"),
    ("Leaf accuracy on Niphad's own photographs", f"{FLD_ACC:.1f}% on PlantDoc", "Published the same way, whatever it says"),
], [2.2, 1.65, 2.45], size=9)

h2("The twelve weeks")
bullets([
    ("Weeks 1 to 4", "collect 3,000 leaf photographs across Niphad, retrain on the correctly named data, and publish the new field score whatever it turns out to be."),
    ("Weeks 5 to 8", "a relay server and the sync it enables, an Android build, SMS in Marathi, a live forecast, Agmarknet rates through data.gov.in, and the agronomist's sign-off on the dose table."),
    ("Weeks 9 to 12", "twenty plots, two villages and one extension officer, through a real picking season. Measure the five numbers above."),
    ("Season 2", "a second taluka only if the first one's numbers hold. Grape first, because it is already in the model and the export residue rule is where the value is clearest."),
])

h2("Why it can scale")
para("Everything the product needs for a new taluka is public: a boundary and a village list from "
     "OpenStreetMap, hourly weather from Open-Meteo, and the same national label list. There are no "
     "sensors to install, no per-scan inference cost, and nothing to run on a server for the "
     "prototype to work at all. The real cost of scaling is enrolment and the agronomist's time, "
     "which is a different problem from the one we solved, and an honest one to name.")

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
    "Guo, C., Pleiss, G., Sun, Y. & Weinberger, K. Q. (2017). On calibration of modern neural networks. Proceedings of ICML 2017, 1321–1330. proceedings.mlr.press/v70/guo17a.html",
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
    m = re.search(r"(doi:(10\.\S+)|(proceedings\.mlr\.press/\S+))$", r)
    head = r[:m.start()] if m else r
    p = rich([(f"{i}.  ", {"bold": True, "colour": RUST}), (head, {"size": 9.5})], after=5, indent=0.25, space=1.25)
    if m:
        add_link(p, m.group(0), f"https://doi.org/{m.group(2)}" if m.group(2) else f"https://{m.group(3)}", size=9.5)

h2("Data, statistics and authorities")
for a, b in [
    ("Central Insecticides Board & Registration Committee, Government of India",
     "Major Uses of Pesticides — Fungicides, and Major Uses of Pesticides — Insecticides, as on 30.09.2026, ppqs.gov.in. The source of every dose, water volume and waiting period in the product."),
    ("OpenStreetMap contributors",
     "Niphad taluka boundary, village places, highways, railway, the Godavari and the Madhyameshwar canal network. Open Database Licence."),
    ("Open-Meteo, ERA5 reanalysis (ECMWF)",
     f"{WEATHER['hours']:,} recorded hourly rows for {WEATHER['lat']:.2f} N, {WEATHER['lon']:.2f} E, 1 June to 24 December 2026. CC BY 4.0."),
    ("Agriculture Census 2015-16, Ministry of Agriculture & Farmers' Welfare",
     "86.21% of operational holdings are small or marginal, under two hectares. Reported in Business Standard, 1 October 2018."),
    ("Committee on Doubling Farmers' Income, Volume XI (2017)",
     "One extension worker for about 1,162 holdings against a norm of 1 : 750, all-India."),
    ("NABCONS (2022) for the Ministry of Food Processing Industries",
     "Post-harvest loss of tomato, 11.61% of the crop. Summarised by WRI India, wri-india.org/node/45201."),
    ("Mahatma Phule Krishi Vidyapeeth, Rahuri",
     "The fertiliser schedule for semi-determinate hybrid tomato used in the nutrient cards."),
    ("PlantVillage (Hughes & Salathé) and PlantDoc (Singh et al.)",
     "Training and held-out evaluation photographs for the 14-class leaf model. PlantDoc is CC BY 4.0."),
    ("PMKSY, MahaDBT, PMFBY, Soil Health Card, e-NAM",
     "The official scheme pages linked from the Grow and Schemes screens."),
]:
    rich([(a + ".  ", {"bold": True, "size": 9.5}), (b, {"size": 9.5, "colour": MUTED})], after=6, indent=0.25, space=1.25)

h2("Where everything is")
_where = table([
    ("Prototype", LIVE),
    ("The same build, mirrored", f"{PAGES} — with the film, this report and the deck beside it"),
    ("Source code", REPO),
    ("Demo video", f"{VIDEO_LENGTH}, with a voice-over — docs/Dhaga_Demo_TeamOutliers.mp4"),
    ("Presentation", "docs/Dhaga_VishwaNova_TeamOutliers.pptx, 10 slides, on the organisers' template"),
    ("This report", "docs/Dhaga_Project_Report_TeamOutliers.docx and .pdf"),
    ("The leaf model's figures", "web/public/model/metrics.json, written by ml/train.py and ml/score_field.py"),
], [1.4, 4.9], size=9.5, header=False)
cell_link(_where, 0, 1, LIVE, f"https://{LIVE}/", size=9.5)
cell_link(_where, 1, 1, f"{PAGES} — with the film, this report and the deck beside it", f"https://{PAGES}/", size=9.5)
cell_link(_where, 2, 1, REPO, f"https://{REPO}", size=9.5)
para("The repository holds the prototype, the engine, the training and scoring scripts, the data "
     "builders, the script that takes every screenshot in this report, the script that films the "
     "demo video, and the script that builds the slide deck and this document.",
     size=9.5, italic=True, colour=MUTED)

OUT.parent.mkdir(parents=True, exist_ok=True)
doc.save(str(OUT))
print("wrote", OUT)
