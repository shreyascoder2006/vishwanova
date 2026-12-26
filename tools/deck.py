"""Build the Round 1 presentation on Team Outliers' own Logithon template.

The template file is opened, its twelve logistics slides are removed, and twelve new ones are written
on the same master. That keeps the real thing — the theme's cream and terracotta, Cambria and
Calibri, the slide size — rather than imitating it.

    python tools/deck.py "<template.pptx>" docs/Dhaga_VishwaNova_TeamOutliers.pptx
"""
from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Emu, Pt

TPL, OUT = Path(sys.argv[1]), Path(sys.argv[2])
SHOTS = Path("docs/shots")
M = json.loads(Path("web/public/model/metrics.json").read_text(encoding="utf-8"))

INK = RGBColor(0x2B, 0x23, 0x1D)
PAPER = RGBColor(0xFB, 0xF8, 0xF2)
PANEL = RGBColor(0xF3, 0xED, 0xE3)
RUST = RGBColor(0xA9, 0x55, 0x2F)
MUTED = RGBColor(0x6B, 0x5D, 0x51)
LEAF = RGBColor(0x63, 0x7A, 0x5B)
GOLD = RGBColor(0xB9, 0x82, 0x2F)
LINE = RGBColor(0xE4, 0xD9, 0xC8)
DISP = "Cambria"
BODY = "Calibri"

IN = 914400
W, H = 20 * IN, 11.25 * IN
MARGIN = Emu(int(0.85 * IN))
FOOT = "VISHWANOVA 2.0  ·  TEAM OUTLIERS  ·  SMART CROP ADVISORY & HARVEST LOGISTICS"

prs = Presentation(str(TPL))
# Take the template's slides out; keep its master, layouts, theme and size.
ids = prs.slides._sldIdLst
for sid in list(ids):
    prs.part.drop_rel(sid.rId)
    ids.remove(sid)
BLANK = prs.slide_layouts[0]


def slide():
    s = prs.slides.add_slide(BLANK)
    for sh in list(s.shapes):
        sh._element.getparent().remove(sh._element)
    bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, W, H)
    bg.fill.solid()
    bg.fill.fore_color.rgb = PAPER
    bg.line.fill.background()
    bg.shadow.inherit = False
    return s


def text(s, x, y, w, h, runs, size=13, colour=INK, bold=False, font=BODY, align=PP_ALIGN.LEFT,
         space=1.22, anchor=MSO_ANCHOR.TOP, italic=False):
    """runs: a string, or a list of (string, {overrides}) for mixed styling, one paragraph each."""
    box = s.shapes.add_textbox(Emu(int(x)), Emu(int(y)), Emu(int(w)), Emu(int(h)))
    tf = box.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    items = runs if isinstance(runs, list) else [(runs, {})]
    for i, item in enumerate(items):
        txt, over = item if isinstance(item, tuple) else (item, {})
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = over.get("align", align)
        p.line_spacing = over.get("space", space)
        if i:
            p.space_before = Pt(over.get("before", 5))
        r = p.add_run()
        r.text = txt
        f = r.font
        f.name = over.get("font", font)
        f.size = Pt(over.get("size", size))
        f.bold = over.get("bold", bold)
        f.italic = over.get("italic", italic)
        f.color.rgb = over.get("colour", colour)
    return box


def panel(s, x, y, w, h, fill=PANEL, edge=None):
    sh = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Emu(int(x)), Emu(int(y)), Emu(int(w)), Emu(int(h)))
    sh.adjustments[0] = 0.025
    sh.fill.solid()
    sh.fill.fore_color.rgb = fill
    if edge:
        sh.line.color.rgb = edge
        sh.line.width = Pt(1.5)
    else:
        sh.line.fill.background()
    sh.shadow.inherit = False
    return sh


def rule(s, x, y, w, colour=LINE, weight=1.25):
    ln = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Emu(int(x)), Emu(int(y)), Emu(int(w)), Emu(int(weight * 12700)))
    ln.fill.solid()
    ln.fill.fore_color.rgb = colour
    ln.line.fill.background()
    ln.shadow.inherit = False
    return ln


def head(s, n, title, kicker=""):
    text(s, MARGIN, 0.62 * IN, 1.1 * IN, 0.6 * IN, n, size=30, bold=True, font=DISP, colour=LINE)
    text(s, MARGIN + int(0.95 * IN), 0.66 * IN, 12 * IN, 0.7 * IN, title, size=27, bold=True, font=DISP)
    if kicker:
        text(s, W - MARGIN - int(8 * IN), 0.78 * IN, 8 * IN, 0.5 * IN, kicker, size=13,
             colour=MUTED, italic=True, align=PP_ALIGN.RIGHT)
    rule(s, MARGIN, 1.46 * IN, W - 2 * MARGIN)


def foot(s, n):
    rule(s, MARGIN, H - int(0.72 * IN), W - 2 * MARGIN)
    text(s, MARGIN, H - int(0.58 * IN), 12 * IN, 0.3 * IN, FOOT, size=8.5, colour=MUTED)
    text(s, W - MARGIN - int(6 * IN), H - int(0.58 * IN), 6 * IN, 0.3 * IN,
         f"DHAGA · धागा   {n:02d}", size=8.5, colour=MUTED, align=PP_ALIGN.RIGHT)


def cap(s, x, y, w, t, colour=MUTED):
    text(s, x, y, w, 0.26 * IN, t.upper(), size=9, bold=True, colour=colour, space=1)


def stat(s, x, y, w, value, label, colour=RUST, size=38):
    text(s, x, y, w, 0.62 * IN, value, size=size, bold=True, font=DISP, colour=colour)
    text(s, x, y + int(0.58 * IN), w, 0.5 * IN, label, size=10.5, colour=MUTED, space=1.18)


def table(s, x, y, w, rows, widths, size=10.5, header=True, rowh=0.33):
    """A quiet table: no boxes, one hairline under the header and between rows."""
    cy = y
    for i, row in enumerate(rows):
        cx = x
        for j, cell in enumerate(row):
            bold = header and i == 0
            colour = INK if (bold or j == 0) else MUTED
            text(s, cx, cy + int(0.05 * IN), widths[j] * w, rowh * IN, str(cell),
                 size=size, bold=bold, colour=colour, space=1.1)
            cx += widths[j] * w
        cy += int(rowh * IN)
        if i == 0 and header:
            rule(s, x, cy - int(0.04 * IN), w, LINE)
        elif i < len(rows) - 1:
            rule(s, x, cy - int(0.04 * IN), w, RGBColor(0xEE, 0xE7, 0xDB), 0.75)
    return cy


def pic(s, name, x, y, w=None, h=None):
    f = SHOTS / f"{name}.png"
    if not f.exists():
        return None
    kw = {}
    if w:
        kw["width"] = Emu(int(w))
    if h:
        kw["height"] = Emu(int(h))
    return s.shapes.add_picture(str(f), Emu(int(x)), Emu(int(y)), **kw)


def chip(s, x, y, label, colour=RUST):
    t = text(s, x, y, 3 * IN, 0.26 * IN, label.upper(), size=8.5, bold=True, colour=colour, space=1)
    return t


lab = M["lab_test"]["accuracy"] * 100
fld = M["field_test"]["accuracy"] * 100
thr = int(M["threshold"] * 100)

# ------------------------------------------------------------------ 1 title

s = slide()
panel(s, 0, 0, W, 4.55 * IN, RGBColor(0x2B, 0x23, 0x1D))
text(s, MARGIN, 0.95 * IN, 13 * IN, 0.4 * IN,
     "VISHWANOVA 2.0  ·  MIT WORLD PEACE UNIVERSITY, PUNE  ·  ROUND 1", size=11, bold=True,
     colour=RGBColor(0xB8, 0xA6, 0x90), space=1)
text(s, MARGIN, 1.4 * IN, 14 * IN, 1.7 * IN, "Dhaga · धागा", size=74, bold=True, font=DISP, colour=PAPER)
text(s, MARGIN, 2.92 * IN, 13 * IN, 0.6 * IN, "One thread from leaf to mandi.", size=22, italic=True,
     font=DISP, colour=RGBColor(0xE4, 0xD9, 0xC8))
text(s, MARGIN, 3.42 * IN, 13 * IN, 0.5 * IN, "पानापासून बाजारापर्यंत एकच धागा.", size=17,
     colour=RGBColor(0xB8, 0xA6, 0x90))
text(s, W - MARGIN - int(5.4 * IN), 1.45 * IN, 5.4 * IN, 2.8 * IN,
     "A working prototype for Niphad taluka, Nashik: smart crop advisory, on-device disease "
     "detection, Marathi query support, a measured practice layer and pooled harvest transport — "
     "on one farmer record.",
     size=12.5, colour=RGBColor(0xC9, 0xBD, 0xAC), space=1.45, align=PP_ALIGN.RIGHT)

# ---- the links, front and centre
cap(s, MARGIN, 4.95 * IN, 6 * IN, "Everything, in one place")
LINKS = [
    ("Prototype — run it in two commands", "github.com/shreyascoder2006/vishwanova",
     "npm install  ·  npm run dev  →  localhost:5180.  No server, no database, no API key."),
    ("Demo video — 4 min 50 s, narrated", "2 Demo video / Dhaga_Demo_TeamOutliers.mp4",
     "Recorded against the running prototype, not slides. Also in the repository under docs/."),
    ("Project report — 26 pages", "3 Project report / Dhaga_Project_Report_TeamOutliers.pdf",
     "Problem, method, every measurement, the provenance table, and the honest limits."),
    ("This presentation", "1 Presentation / Dhaga_VishwaNova_TeamOutliers.pptx",
     "Twelve slides. The PDF alongside it is the same deck."),
    ("Screenshots", "4 Screenshots /",
     "Every screen of both surfaces at full resolution."),
]
for i, (title, where, note) in enumerate(LINKS):
    y = 5.4 * IN + i * 0.98 * IN
    panel(s, MARGIN, y, 12.1 * IN, 0.86 * IN, PANEL if i % 2 == 0 else RGBColor(0xF8, 0xF4, 0xEC))
    text(s, MARGIN + int(0.35 * IN), y + int(0.13 * IN), 4.6 * IN, 0.3 * IN, title, size=12.5, bold=True)
    text(s, MARGIN + int(0.35 * IN), y + int(0.46 * IN), 4.6 * IN, 0.3 * IN, where, size=10, colour=RUST, bold=True)
    text(s, MARGIN + int(5.3 * IN), y + int(0.26 * IN), 6.5 * IN, 0.5 * IN, note, size=10.5, colour=MUTED, space=1.2)

pic(s, "qr-repo", MARGIN + int(12.55 * IN), 5.4 * IN, w=1.5 * IN)
text(s, MARGIN + int(12.55 * IN), 7.02 * IN, 1.5 * IN, 0.5 * IN, "Source and\nprototype", size=9,
     colour=MUTED, align=PP_ALIGN.CENTER, space=1.2)

panel(s, MARGIN + int(14.4 * IN), 4.85 * IN, 3.9 * IN, 5.4 * IN, RGBColor(0x2B, 0x23, 0x1D))
cap(s, MARGIN + int(14.75 * IN), 5.15 * IN, 3.2 * IN, "Team Outliers", RGBColor(0xB8, 0xA6, 0x90))
for i, (name, link) in enumerate([
    ("Jeevesh Bodhani", "github.com/vizsh"),
    ("Shreyas Kale", "github.com/shreyascoder2006"),
    ("Swayam Panchal", "github.com/SDP42"),
    ("Rishit Lahoti", "github.com/Rishit1105"),
]):
    y = 5.6 * IN + i * 0.78 * IN
    text(s, MARGIN + int(14.75 * IN), y, 3.3 * IN, 0.3 * IN, name, size=13, bold=True, font=DISP, colour=PAPER)
    text(s, MARGIN + int(14.75 * IN), y + int(0.28 * IN), 3.3 * IN, 0.3 * IN, link, size=9.5,
         colour=RGBColor(0xB8, 0xA6, 0x90))
rule(s, MARGIN + int(14.75 * IN), 8.95 * IN, 3.2 * IN, RGBColor(0x4A, 0x3E, 0x34))
text(s, MARGIN + int(14.75 * IN), 9.15 * IN, 3.3 * IN, 1 * IN,
     "B.Tech, AI & Data Science\nDwarkadas J. Sanghvi College of Engineering, Mumbai",
     size=10, colour=RGBColor(0xB8, 0xA6, 0x90), space=1.35)
foot(s, 1)

# ------------------------------------------------------------------ 2 problem in numbers

s = slide()
head(s, "01", "The problem, in numbers", "Nashik district, and the six statements this answers")
stats = [
    ("86%", "of Indian farm holdings are small or marginal. Advice written for 10 acres does not fit 1.2."),
    ("30–40%", "of horticultural produce is lost between field and buyer for want of timing and transport."),
    ("15–30%", "is what a leaf model trained on lab photographs actually scores on real field photographs."),
    ("1 : 1,162", "extension workers to farmers in Maharashtra. A question asked is rarely a question answered."),
]
for i, (v, l) in enumerate(stats):
    x = MARGIN + i * int(4.52 * IN)
    panel(s, x, 1.95 * IN, 4.25 * IN, 2.35 * IN)
    stat(s, x + int(0.35 * IN), 2.3 * IN, 3.6 * IN, v, l)

panel(s, MARGIN, 4.65 * IN, 8.9 * IN, 5.3 * IN)
cap(s, MARGIN + int(0.4 * IN), 4.95 * IN, 6 * IN, "What actually happens to one tomato crop")
seq = [
    ("Leaves spot over", "She photographs it, or asks a neighbour. Nobody is certain."),
    ("She sprays something", "Often the wrong group, often the wrong dose, often before rain."),
    ("Rain washes it off", "Nothing records that it did, so the failure teaches nobody anything."),
    ("It spreads downwind", "The next village finds out when their own leaves go."),
    ("Everyone picks the same week", "The rate collapses on the one day everybody arrives."),
    ("Transport is whatever turns up", "No reserved space, no agreed fare, no record of who held the lot."),
    ("The patti is not checked", "Deductions are taken on trust because nobody has the rate card."),
]
for i, (a, b) in enumerate(seq):
    y = 5.35 * IN + i * 0.63 * IN
    text(s, MARGIN + int(0.4 * IN), y, 0.4 * IN, 0.3 * IN, f"{i + 1}", size=11, bold=True, colour=RUST)
    text(s, MARGIN + int(0.78 * IN), y, 3.1 * IN, 0.3 * IN, a, size=12, bold=True)
    text(s, MARGIN + int(3.95 * IN), y, 5.2 * IN, 0.45 * IN, b, size=10.5, colour=MUTED, space=1.14)

panel(s, MARGIN + int(9.35 * IN), 4.65 * IN, 8.9 * IN, 5.3 * IN)
cap(s, MARGIN + int(9.75 * IN), 4.95 * IN, 6 * IN, "Six statements, one farmer")
rows = [
    ("Statement", "What it asks for", "Where it lands"),
    ("Punjab · smart crop advisory", "per-farm, stage-aware, voice-first", "Today, Ask"),
    ("Kerala · farming assistant", "one assistant that knows the plot", "the whole record"),
    ("Kerala · sustainable practices", "measured, not pledged", "Grow"),
    ("Kerala · query support", "clarify, escalate, link outcomes", "Ask"),
    ("Qualcomm 26257 · on-device", "detection with honest confidence", "Scan"),
    ("Team Outliers · harvest logistics", "capacity, fare split, custody", "Market, Board"),
]
table(s, MARGIN + int(9.75 * IN), 5.3 * IN, 8.1 * IN, rows, [0.34, 0.38, 0.28], size=10.5, rowh=0.52)
text(s, MARGIN + int(9.75 * IN), 9.3 * IN, 8.1 * IN, 0.5 * IN,
     "They are not six products. They are six questions one farmer asks in one season, which is why "
     "they share one record rather than six databases.", size=10.5, colour=RUST, italic=True, space=1.3)
foot(s, 2)

# ------------------------------------------------------------------ 3 why the tools miss

s = slide()
head(s, "02", "Why the tools that exist miss", "and the one thing each of them is missing")
rows = [
    ("What exists today", "What it does well", "Where it stops"),
    ("Kisan Call Centre", "a human answers", "no plot record, so the same question is asked again next season"),
    ("Generic advisory SMS", "reaches everyone", "same text to a 1.2-acre tomato plot and a 10-acre grape block"),
    ("Plant-disease apps", "names a disease instantly", "trained on lab photographs; silent about being wrong"),
    ("Agmarknet / e-NAM", "yesterday's rates", "tells you the glut after you have already picked into it"),
    ("Transport aggregators", "a vehicle arrives", "no reserved capacity per lot, fare agreed at the gate"),
    ("Scheme portals", "the scheme exists", "the farmer never learns the day they became eligible"),
]
table(s, MARGIN, 1.95 * IN, 10.6 * IN, rows, [0.26, 0.24, 0.5], size=11, rowh=0.72)

panel(s, MARGIN + int(11.1 * IN), 1.95 * IN, 7.15 * IN, 8 * IN)
cap(s, MARGIN + int(11.5 * IN), 2.25 * IN, 6 * IN, "The root cause, in one line")
text(s, MARGIN + int(11.5 * IN), 2.62 * IN, 6.4 * IN, 1.5 * IN,
     "Every one of them keeps an answer. None of them keeps the farmer's record.",
     size=21, bold=True, font=DISP, space=1.22)
rule(s, MARGIN + int(11.5 * IN), 4.0 * IN, 6.4 * IN)
for i, (a, b) in enumerate([
    ("No memory", "An advisory that cannot see last week's spray cannot explain why it failed."),
    ("No geography", "Disease moves on wind across a taluka. A per-farmer app cannot see that."),
    ("No honesty", "A model that always answers is worse than one that sometimes refuses."),
    ("No handover", "Loss happens between people. Without a record, nobody is answerable."),
    ("No link to outcome", "Nobody can tell which advice actually worked, so nothing improves."),
]):
    y = 4.25 * IN + i * 1.1 * IN
    text(s, MARGIN + int(11.5 * IN), y, 6.4 * IN, 0.3 * IN, a, size=13, bold=True, colour=RUST)
    text(s, MARGIN + int(11.5 * IN), y + int(0.3 * IN), 6.4 * IN, 0.7 * IN, b, size=11, colour=MUTED, space=1.3)
foot(s, 3)

# ------------------------------------------------------------------ 4 the solution

s = slide()
head(s, "03", "The solution: one thread", "every module writes to the same record, so each one makes the others better")
panel(s, MARGIN, 1.95 * IN, 18.3 * IN, 3.5 * IN, RGBColor(0x2B, 0x23, 0x1D))
text(s, MARGIN + int(0.55 * IN), 2.3 * IN, 17 * IN, 0.4 * IN, "ONE EVENT LOG PER PLOT", size=10,
     bold=True, colour=RGBColor(0xB8, 0xA6, 0x90), space=1)
chain = [
    ("Scan", "on the phone,\nno signal needed"),
    ("Advisory", "product, dose,\ndry window"),
    ("Radar", "2 km cell on the\ntaluka board"),
    ("Spread", "72 h plume on\nlive wind"),
    ("Warn", "villages downwind\nget it first"),
    ("Harvest", "waiting period\nmoves the date"),
    ("Transport", "space reserved,\nfare agreed"),
    ("Patti", "slip checked\nline by line"),
]
for i, (a, b) in enumerate(chain):
    x = MARGIN + int(0.55 * IN) + i * int(2.16 * IN)
    text(s, x, 2.85 * IN, 2 * IN, 0.4 * IN, a, size=17, bold=True, font=DISP, colour=PAPER)
    text(s, x, 3.3 * IN, 2 * IN, 0.9 * IN, b, size=10.5, colour=RGBColor(0xB8, 0xA6, 0x90), space=1.3)
    if i < len(chain) - 1:
        text(s, x + int(1.82 * IN), 2.88 * IN, 0.4 * IN, 0.4 * IN, "→", size=17, colour=RUST)
text(s, MARGIN + int(0.55 * IN), 4.45 * IN, 17 * IN, 0.5 * IN,
     "Nothing in this chain is a separate feature calling another feature. Each step reads the same "
     "log and writes one more event to it, which is why the waiting period on a spray can reach the "
     "picking date without either of them knowing the other exists.",
     size=11.5, colour=RGBColor(0xC9, 0xBD, 0xAC), italic=True, space=1.35)

for i, (a, b, c) in enumerate([
    ("Today", "She is told the one thing that matters today, with the reason attached",
     "Not a feed. One card, ranked by what the record and the weather say is most urgent."),
    ("With memory", "“Your spray on 13 August was washed off by 3.3 mm of rain”",
     "Answered from her own events, never generated. The evidence is listed under the answer."),
    ("With geography", "“Blight reported 3 km upwind; the wind turns this way tonight”",
     "Reports are rolled to 2 km cells first, so no neighbour's plot is ever on a shared map."),
]):
    x = MARGIN + i * int(6.15 * IN)
    panel(s, x, 5.7 * IN, 5.85 * IN, 4.25 * IN)
    cap(s, x + int(0.4 * IN), 6.0 * IN, 4 * IN, a, RUST)
    text(s, x + int(0.4 * IN), 6.4 * IN, 5.05 * IN, 1.5 * IN, b, size=15, bold=True, font=DISP, space=1.3)
    text(s, x + int(0.4 * IN), 8.2 * IN, 5.05 * IN, 1.4 * IN, c, size=11, colour=MUTED, space=1.35)
foot(s, 4)

# ------------------------------------------------------------------ 5 the two surfaces

s = slide()
head(s, "04", "Two surfaces, one record", "the phone is for one plot; the board is for the taluka, and never for one plot")
pic(s, "phone-today", MARGIN, 1.95 * IN, h=7.9 * IN)
panel(s, MARGIN + int(4.6 * IN), 1.95 * IN, 6.1 * IN, 7.9 * IN)
cap(s, MARGIN + int(5.0 * IN), 2.25 * IN, 5 * IN, "The farmer's phone")
for i, (a, b) in enumerate([
    ("Paper, not a dashboard", "Bone-white, near-black ink, one accent. Readable in sun, one-handed."),
    ("Marathi at full size", "Not shrunk under the English. Same size, same weight, read aloud on tap."),
    ("54 px targets, 17 px type", "Minimums, not averages. Nothing on this screen is decorative."),
    ("The season as one thread", "Every scan, spray, watering, picking and sale is a knot you can touch."),
    ("Offline first", "Everything is written locally and sent later. Nothing waits for a signal."),
    ("Provenance on every panel", "Live, recorded, simulated or on-device — the screen says which."),
]):
    y = 2.7 * IN + i * 1.18 * IN
    text(s, MARGIN + int(5.0 * IN), y, 5.3 * IN, 0.3 * IN, a, size=13, bold=True)
    text(s, MARGIN + int(5.0 * IN), y + int(0.3 * IN), 5.3 * IN, 0.8 * IN, b, size=11, colour=MUTED, space=1.3)

pic(s, "board-radar", MARGIN + int(11.1 * IN), 1.95 * IN, w=7.2 * IN)
panel(s, MARGIN + int(11.1 * IN), 6.5 * IN, 7.2 * IN, 3.35 * IN)
cap(s, MARGIN + int(11.5 * IN), 6.8 * IN, 5 * IN, "The taluka board")
text(s, MARGIN + int(11.5 * IN), 7.2 * IN, 6.4 * IN, 2.3 * IN,
     "Deliberately the opposite: near-black, luminous, dense, for a desk. Real boundary, villages, "
     "the Godavari and the Madhyameshwar canals from OpenStreetMap. Reports are aggregated to 2 km "
     "cells before they arrive, so the question it answers is “where is this going next”, never "
     "“whose field is it”.", size=11.5, colour=MUTED, space=1.4)
foot(s, 5)

# ------------------------------------------------------------------ 6 what is new

s = slide()
head(s, "05", "What is new here", "five things we could not find together in any one product")
items = [
    ("A model that refuses", f"Lab accuracy {lab:.1f}%. Held-out field accuracy {fld:.1f}%. Below {thr}% it puts no name to the leaf and sends the photograph to the extension officer. The gap is published on the screen, not hidden."),
    ("Doses nothing invented", "Every product, dose, water volume and waiting period is copied from the CIB&RC registered label lists of 30 September 2026, each row carrying its source line. No language model may add to or change a number in that table."),
    ("Wind, not a heat map", "A Gaussian plume on the 2 km grid, stepped hour by hour on the live wind and rain, releasing where leaves are wet and landing where the next cell is receptive. It names the villages and the hour."),
    ("Capacity that is really held", "Booking reserves kilograms against one named vehicle, is idempotent on retry so an offline phone cannot double-book, and refuses if the fare moved after the farmer agreed to it."),
    ("The record answers back", "“Why did my spray fail?” is answered from her own events and the recorded rain, with the evidence listed. When the router is not confident it escalates instead of guessing."),
]
for i, (a, b) in enumerate(items):
    y = 1.95 * IN + i * 1.57 * IN
    text(s, MARGIN, y, 0.7 * IN, 0.5 * IN, f"0{i + 1}", size=22, bold=True, font=DISP, colour=LINE)
    text(s, MARGIN + int(0.85 * IN), y + int(0.02 * IN), 5.2 * IN, 0.5 * IN, a, size=17, bold=True, font=DISP)
    text(s, MARGIN + int(6.3 * IN), y, 10.6 * IN, 1.3 * IN, b, size=13.5, colour=MUTED, space=1.5)
    if i < len(items) - 1:
        rule(s, MARGIN, y + int(1.38 * IN), W - 2 * MARGIN, RGBColor(0xEE, 0xE7, 0xDB), 0.75)
foot(s, 6)

# ------------------------------------------------------------------ 7 the model, honestly

s = slide()
head(s, "06", "The model, honestly", "the number most demos leave out is the only one that matters")
panel(s, MARGIN, 1.95 * IN, 8.6 * IN, 4.1 * IN)
cap(s, MARGIN + int(0.4 * IN), 2.25 * IN, 6 * IN, "Measured, not claimed")
rows = [
    ("Split", "n", "Top-1", "Top-2", "ECE after"),
    ("PlantVillage lab test", M["lab_test"]["n"], f"{lab:.1f}%", f"{M['lab_test']['top2'] * 100:.1f}%", f"{M['lab_test']['ece_after']:.3f}"),
    ("PlantDoc field, held out", M["field_test"]["n"], f"{fld:.1f}%", f"{M['field_test']['top2'] * 100:.1f}%", f"{M['field_test']['ece_after']:.3f}"),
]
table(s, MARGIN + int(0.4 * IN), 2.7 * IN, 7.8 * IN, rows, [0.4, 0.12, 0.16, 0.16, 0.16], size=12, rowh=0.55)
text(s, MARGIN + int(0.4 * IN), 4.55 * IN, 7.8 * IN, 1.3 * IN,
     "A leaf model trained on single leaves against a plain background collapses on a photograph "
     "taken in a real field. Published PlantVillage → PlantDoc transfer is 15–30% (Singh et al., 2020); "
     "ours sits in that band. We found and discarded an earlier 85.5% that came from splitting "
     "several crops of the same photograph across train and validation.",
     size=11, colour=MUTED, space=1.38)

panel(s, MARGIN + int(9.05 * IN), 1.95 * IN, 9.25 * IN, 4.1 * IN, RGBColor(0x2B, 0x23, 0x1D))
cap(s, MARGIN + int(9.45 * IN), 2.25 * IN, 6 * IN, "So the product is built to be wrong safely", RGBColor(0xB8, 0xA6, 0x90))
for i, t in enumerate([
    f"Below {thr}% confidence it names nothing and routes the photograph to the extension officer.",
    "It shows what else it was weighing, and the heat map of where in the leaf it was looking.",
    "Temperature scaling (Guo et al., 2017) on a held-out split, so the number means something.",
    "Photo quality is judged before the shutter, not after: blur, light, framing, in Marathi.",
]):
    text(s, MARGIN + int(9.45 * IN), 2.75 * IN + i * 0.78 * IN, 8.4 * IN, 0.7 * IN, f"·   {t}",
         size=12, colour=RGBColor(0xE4, 0xD9, 0xC8), space=1.35)

panel(s, MARGIN, 6.35 * IN, 18.3 * IN, 3.6 * IN)
cap(s, MARGIN + int(0.4 * IN), 6.65 * IN, 6 * IN, "How it was built")
build = [
    ("Backbone", "MobileNetV3-Large with a single linear head, so the class activation map falls out of the same forward pass (Zhou et al., 2016) — no second model to explain the first."),
    ("Data", "PlantVillage lab photographs plus 823 leaf crops cut from PlantDoc bounding boxes; 14 classes across tomato and grape."),
    ("Runtime", "Exported to ONNX, opset 17, dual outputs. 11.9 MB, parity with PyTorch to 1.4e-6, 80–180 ms in the browser on WebAssembly."),
    ("Honesty", "Temperature scaling, expected calibration error before and after, and a threshold curve published with the model."),
]
for i, (a, b) in enumerate(build):
    x = MARGIN + int(0.4 * IN) + i * int(4.45 * IN)
    text(s, x, 7.1 * IN, 4 * IN, 0.3 * IN, a, size=13, bold=True, colour=RUST)
    text(s, x, 7.5 * IN, 4.05 * IN, 2 * IN, b, size=11, colour=MUTED, space=1.38)
foot(s, 7)

# ------------------------------------------------------------------ 8 architecture

s = slide()
head(s, "07", "How it is built", "one engine, two surfaces, nothing derived ever stored")
layers = [
    ("Surfaces", "Farmer phone (React 19, Vite 8)  ·  Taluka board  ·  Lot passport page", RUST),
    ("On the device", "ONNX Runtime Web (leaf model)  ·  Tesseract (sale slip)  ·  Web Speech (Marathi)  ·  IndexedDB outbox", LEAF),
    ("The engine (shared/)", "season · advisory · spread · transport · patti · ask · practice · rules · events · geo · weather", GOLD),
    ("The record", "Append-only events, hybrid logical clocks, merge by id, SHA-256 hash chain, supersede never edit", MUTED),
    ("Ground truth", "OpenStreetMap (boundary, 26 villages, canals, rail)  ·  Open-Meteo ERA5 + live forecast  ·  CIB&RC label lists", INK),
]
for i, (a, b, c) in enumerate(layers):
    y = 1.95 * IN + i * 1.12 * IN
    panel(s, MARGIN, y, 10.9 * IN, 0.95 * IN, PANEL)
    text(s, MARGIN + int(0.35 * IN), y + int(0.17 * IN), 2.6 * IN, 0.3 * IN, a, size=13, bold=True, colour=c)
    text(s, MARGIN + int(3.1 * IN), y + int(0.18 * IN), 7.5 * IN, 0.6 * IN, b, size=10.5, colour=MUTED, space=1.25)

panel(s, MARGIN + int(11.35 * IN), 1.95 * IN, 6.95 * IN, 5.5 * IN, RGBColor(0x2B, 0x23, 0x1D))
cap(s, MARGIN + int(11.75 * IN), 2.25 * IN, 6 * IN, "The one rule", RGBColor(0xB8, 0xA6, 0x90))
text(s, MARGIN + int(11.75 * IN), 2.65 * IN, 6.2 * IN, 1.5 * IN,
     "Nothing derived is ever stored.", size=22, bold=True, font=DISP, colour=PAPER, space=1.2)
text(s, MARGIN + int(11.75 * IN), 3.5 * IN, 6.2 * IN, 3.6 * IN,
     "The phone and the board each hold the same three inputs — the map, the weather and the events — "
     "and rebuild the entire season from them whenever any one changes.\n\n"
     "That is why a scan taken offline in an orchard becomes a changed cell on the taluka board the "
     "moment it syncs, with no code anywhere that updates a cell. It is also why the time machine "
     "works: move the day and every screen recomputes, including what was known then.",
     size=11.5, colour=RGBColor(0xC9, 0xBD, 0xAC), space=1.45)

panel(s, MARGIN + int(11.35 * IN), 7.7 * IN, 6.95 * IN, 2.25 * IN)
cap(s, MARGIN + int(11.75 * IN), 7.95 * IN, 6 * IN, "Prototype → production")
table(s, MARGIN + int(11.75 * IN), 8.3 * IN, 6.2 * IN, [
    ("Now", "In a pilot"),
    ("Browser, IndexedDB", "Android app, SQLite"),
    ("Simulated rates", "Agmarknet via data.gov.in"),
    ("214 synthetic plots", "real enrolment at the taluka office"),
], [0.42, 0.58], size=10, rowh=0.38)
foot(s, 8)

# ------------------------------------------------------------------ 9 the flow

s = slide()
head(s, "08", "One flow, end to end", "the demo video follows exactly this, in five minutes")
steps = [
    ("09:10", "Kavita photographs a spotted leaf", "No signal. The model runs on the phone in 80 ms and returns early blight with a confidence and a heat map of where it looked."),
    ("09:10", "The advisory is written from her plot", "Azoxystrobin 23% SC, 202 ml for her 1.2 acres in 202 litres, in the 15:00 dry window, waiting period 3 days, FRAC 11 — do not repeat the group."),
    ("09:12", "The record changes the picking date", "Three days of waiting period move her picking, so the Market screen blocks both open lots until 20 September."),
    ("09:40", "Signal returns; the outbox drains", "The scan reaches the board and becomes one report inside a 2 km cell. Her name and her plot do not."),
    ("09:41", "The plume is recomputed", "72 hours of live wind and rain, hour by hour. Four villages downwind cross the warning line; the officer taps once and they are warned."),
    ("11:05", "She asks why August's spray failed", "Answered from her own record: sprayed 13 August, 3.3 mm of rain before it had dried. The evidence is listed under the answer."),
    ("16:20", "She books space on a run", "Nine crates reserved against one named vehicle, with the fare split shown — hers, the driver's, the platform's — before she agrees."),
    ("Next day", "The patti is read on the phone", "Tesseract reads the slip offline; the commission, hamali and weighment are checked against the agreed rate card."),
]
for i, (t0, a, b) in enumerate(steps):
    col, row = i % 4, i // 4
    x = MARGIN + col * int(4.58 * IN)
    y = 1.95 * IN + row * 3.95 * IN
    panel(s, x, y, 4.3 * IN, 3.65 * IN)
    text(s, x + int(0.35 * IN), y + int(0.3 * IN), 2 * IN, 0.3 * IN, t0, size=10.5, bold=True, colour=RUST)
    text(s, x + int(0.35 * IN), y + int(0.65 * IN), 3.6 * IN, 1.1 * IN, a, size=14, bold=True, font=DISP, space=1.25)
    text(s, x + int(0.35 * IN), y + int(1.85 * IN), 3.6 * IN, 1.6 * IN, b, size=10.5, colour=MUTED, space=1.35)
foot(s, 9)

# ------------------------------------------------------------------ 10 privacy and the board

s = slide()
head(s, "09", "Spread, and what the board may not see", "a shared map is a privacy decision before it is a feature")
pic(s, "board-wave", MARGIN, 1.95 * IN, w=9.1 * IN)
pic(s, "board-water", MARGIN + int(9.2 * IN), 1.95 * IN, w=9.1 * IN)
y0 = 7.6 * IN
panel(s, MARGIN, y0, 5.95 * IN, 2.35 * IN)
cap(s, MARGIN + int(0.35 * IN), y0 + int(0.25 * IN), 5 * IN, "2 km cells, never a plot")
text(s, MARGIN + int(0.35 * IN), y0 + int(0.6 * IN), 5.25 * IN, 1.6 * IN,
     "Reports are aggregated before they reach the board, and the response the board receives does "
     "not contain plot identifiers. The officer can act on a pocket of disease without being able to "
     "name whose field reported it.", size=11, colour=MUTED, space=1.38)

panel(s, MARGIN + int(6.2 * IN), y0, 5.95 * IN, 2.35 * IN)
cap(s, MARGIN + int(6.55 * IN), y0 + int(0.25 * IN), 5 * IN, "Harvest wave")
text(s, MARGIN + int(6.55 * IN), y0 + int(0.6 * IN), 5.25 * IN, 1.6 * IN,
     "Crates coming due by village and week, from real stage arithmetic on real sowing dates. A glut "
     "week is flagged before anybody picks into it, which is the only moment the information is worth "
     "anything.", size=11, colour=MUTED, space=1.38)

panel(s, MARGIN + int(12.4 * IN), y0, 5.9 * IN, 2.35 * IN)
cap(s, MARGIN + int(12.75 * IN), y0 + int(0.25 * IN), 5 * IN, "Water commons")
text(s, MARGIN + int(12.75 * IN), y0 + int(0.6 * IN), 5.2 * IN, 1.6 * IN,
     "Counted from irrigations skipped when rain was forecast and then fell — measured, not pledged. "
     "Reported for the village, because the aquifer is shared. There is no leaderboard of farmers and "
     "there are no points.", size=11, colour=MUTED, space=1.38)
foot(s, 10)

# ------------------------------------------------------------------ 11 impact, feasibility, roadmap

s = slide()
head(s, "10", "Impact, feasibility, what next", "one taluka first, properly, before a second")
panel(s, MARGIN, 1.95 * IN, 5.9 * IN, 4.0 * IN)
cap(s, MARGIN + int(0.4 * IN), 2.25 * IN, 5 * IN, "What a pilot would measure")
for i, (a, b) in enumerate([
    ("Sprays that stick", "share of sprays inside a dry window, before and after"),
    ("Residue violations", "lots blocked by waiting period instead of sold through it"),
    ("Water", "megalitres not pumped, counted per village"),
    ("Price", "realised rate in a glut week vs the taluka median"),
    ("Answerability", "share of lots with a complete chain of custody"),
]):
    y = 2.7 * IN + i * 0.62 * IN
    text(s, MARGIN + int(0.4 * IN), y, 2.3 * IN, 0.3 * IN, a, size=11.5, bold=True)
    text(s, MARGIN + int(2.8 * IN), y, 2.8 * IN, 0.5 * IN, b, size=10, colour=MUTED, space=1.2)

panel(s, MARGIN + int(6.35 * IN), 1.95 * IN, 5.9 * IN, 4.0 * IN)
cap(s, MARGIN + int(6.75 * IN), 2.25 * IN, 5 * IN, "Why this is feasible")
text(s, MARGIN + int(6.75 * IN), 2.7 * IN, 5.2 * IN, 3.0 * IN,
     "The model is 11.9 MB and runs on the handset, so the recurring cost per farmer is a sync, not an "
     "inference. The map and the weather are free and open. The dose table is a government document. "
     "The only thing that needs money is enrolment and the extension officer's time — which the "
     "department already spends, less well.", size=11.5, colour=MUTED, space=1.42)

panel(s, MARGIN + int(12.7 * IN), 1.95 * IN, 5.6 * IN, 4.0 * IN, RGBColor(0x2B, 0x23, 0x1D))
cap(s, MARGIN + int(13.1 * IN), 2.25 * IN, 5 * IN, "Honest limits", RGBColor(0xB8, 0xA6, 0x90))
text(s, MARGIN + int(13.1 * IN), 2.7 * IN, 4.9 * IN, 3.0 * IN,
     f"Field accuracy is {fld:.1f}%, and closing it needs photographs from Niphad's own fields. "
     "The 214 farmers are synthetic. Market rates are simulated. The dose table must be signed off by "
     "an agronomist before any real farmer sees it. None of this is hidden in the product: each screen "
     "says what it is showing.", size=11.5, colour=RGBColor(0xC9, 0xBD, 0xAC), space=1.42)

cap(s, MARGIN, 6.4 * IN, 6 * IN, "From here")
road = [
    ("Weeks 1–4", "Collect 3,000 field photographs across Niphad; retrain; publish the new field number."),
    ("Weeks 5–8", "Android build, SMS fallback for the advisory, Agmarknet rates through data.gov.in."),
    ("Weeks 9–12", "Twenty plots, two villages, one extension officer. Measure the five numbers above."),
    ("Season 2", "Second taluka only if the first one's numbers hold. Grape first, because it is already in the model."),
]
for i, (a, b) in enumerate(road):
    x = MARGIN + i * int(4.58 * IN)
    panel(s, x, 6.85 * IN, 4.3 * IN, 3.1 * IN)
    text(s, x + int(0.35 * IN), 7.15 * IN, 3.6 * IN, 0.3 * IN, a, size=12, bold=True, colour=RUST)
    text(s, x + int(0.35 * IN), 7.6 * IN, 3.6 * IN, 2.1 * IN, b, size=11, colour=MUTED, space=1.4)
foot(s, 11)

# ------------------------------------------------------------------ 12 references

s = slide()
head(s, "11", "Research and references", "what we read, and where every number on these slides came from")
refs = [
    "Mohanty, S. P., Hughes, D. P. & Salathé, M. (2016). Using deep learning for image-based plant disease detection. Frontiers in Plant Science 7, 1419. doi:10.3389/fpls.2016.01419",
    "Singh, D., Jain, N., Jain, P., Kayal, P., Kumawat, S. & Batra, N. (2020). PlantDoc: a dataset for visual plant disease detection. CoDS-COMAD 2020, 249–253. doi:10.1145/3371158.3371196",
    "Barbedo, J. G. A. (2018). Factors influencing the use of deep learning for plant disease recognition. Biosystems Engineering 172, 84–91. doi:10.1016/j.biosystemseng.2018.05.013",
    "Barbedo, J. G. A. (2019). Plant disease identification from individual lesions and spots using deep learning. Biosystems Engineering 180, 96–107. doi:10.1016/j.biosystemseng.2019.02.002",
    "Howard, A. et al. (2019). Searching for MobileNetV3. ICCV 2019, 1314–1324. doi:10.1109/ICCV.2019.00140",
    "Zhou, B., Khosla, A., Lapedriza, A., Oliva, A. & Torralba, A. (2016). Learning deep features for discriminative localization. CVPR 2016, 2921–2929. doi:10.1109/CVPR.2016.319",
    "Guo, C., Pleiss, G., Sun, Y. & Weinberger, K. Q. (2017). On calibration of modern neural networks. ICML 2017, 1321–1330.",
    "Aylor, D. E. (2003). Spread of plant disease on a continental scale: role of aerial dispersal of pathogens. Ecology 84(8), 1989–1997. doi:10.1890/01-0619",
    "Brown, J. K. M. & Hovmøller, M. S. (2002). Aerial dispersal of pathogens on the global and continental scales. Science 297(5581), 537–541. doi:10.1126/science.1072678",
    "Kulkarni, S. S., Demirbas, M., Madappa, D., Avva, B. & Leone, M. (2014). Logical physical clocks. OPODIS 2014, 17–32. doi:10.1007/978-3-319-14472-6_2",
    "Jensen, R. (2007). The digital provide: information technology, market performance and welfare in the South Indian fisheries sector. QJE 122(3), 879–924. doi:10.1162/qjec.122.3.879",
    "Aker, J. C. (2010). Information from markets near and far: mobile phones and agricultural markets in Niger. AEJ: Applied Economics 2(3), 46–59. doi:10.1257/app.2.3.46",
    "Fabregas, R., Kremer, M. & Schilbach, F. (2019). Realising the potential of digital development: the case of agricultural advice. Science 366(6471), eaay3038. doi:10.1126/science.aay3038",
]
sources = [
    ("CIB&RC, Government of India", "Major Uses of Pesticides — fungicides and insecticides, as on 30.09.2026. ppqs.gov.in. Every dose, water volume and waiting period in the product."),
    ("OpenStreetMap contributors", "Niphad taluka boundary, 26 villages, highways, rail, the Godavari and the Madhyameshwar canals. ODbL."),
    ("Open-Meteo / ECMWF ERA5", "4,968 recorded hourly rows for 20.12 N, 74.05 E, 1 June – 24 December 2026, plus the live forecast. CC BY 4.0."),
    ("MPKV Rahuri", "300:150:150 NPK kg/ha with 20 t FYM for semi-determinate hybrid tomato, used in the nutrient panel."),
    ("PlantVillage · PlantDoc", "Training and held-out evaluation photographs for the 14-class leaf model."),
]
for i, r in enumerate(refs):
    col = i // 7
    row = i % 7
    x = MARGIN + col * int(9.15 * IN)
    text(s, x, 1.95 * IN + row * 0.63 * IN, 0.4 * IN, 0.3 * IN, f"{i + 1}.", size=10, bold=True, colour=RUST)
    text(s, x + int(0.42 * IN), 1.95 * IN + row * 0.63 * IN, 8.3 * IN, 0.6 * IN, r, size=9.5, colour=MUTED, space=1.3)

rule(s, MARGIN, 6.6 * IN, W - 2 * MARGIN)
cap(s, MARGIN, 6.8 * IN, 6 * IN, "Data and authorities used in the build")
for i, (a, b) in enumerate(sources):
    y = 7.2 * IN + i * 0.55 * IN
    text(s, MARGIN, y, 3.6 * IN, 0.3 * IN, a, size=11, bold=True)
    text(s, MARGIN + int(3.8 * IN), y, 14.4 * IN, 0.45 * IN, b, size=10, colour=MUTED, space=1.2)
foot(s, 12)

OUT.parent.mkdir(parents=True, exist_ok=True)
prs.save(str(OUT))
print("wrote", OUT, len(prs.slides.__iter__.__self__._sldIdLst), "slides")
