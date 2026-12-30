"""Build the Round 1 deck on the organisers' own VishwaNova 2.0 template.

  python tools/deck.py docs/Dhaga_VishwaNova_TeamOutliers.pptx

The template was given as a PDF, so tools/tpl/cover.png and tools/tpl/slide.png are its own pages,
used as slide backgrounds; the palette and fonts are written into the theme, so every shape stays
editable in PowerPoint. The template allows ten slides and names the sections it wants:
introduction, research gap, proposed solution, feasibility and viability, conclusion.

Screens come from docs/shots (tools/shots.mjs), the leaf model's figures from
web/public/model/metrics.json, and the rain chart from data/season-weather.json. The other numbers
are what the app shows on its demo day, 18 September 2026.
"""
from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE as S

sys.path.insert(0, str(Path(__file__).parent))
from deckkit import TIGHT, Deck, bars, card, disc, glyph, hotspot, join, label, number, picture, pill, shape, stat, text  # noqa: E402

OUT = Path(sys.argv[1])
TPL = Path(__file__).parent / "tpl"
REPO = "https://github.com/shreyascoder2006/vishwanova"
LIVE = "https://dhaga-flame.vercel.app/"       # the prototype itself, on Vercel
PAGES = "https://shreyascoder2006.github.io/vishwanova/"
VIDEO = f"{PAGES}Dhaga_Demo_TeamOutliers.mp4"  # the film sits on the Pages mirror, where it plays in the browser
REPORT = f"{REPO}/blob/main/docs/Dhaga_Project_Report_TeamOutliers.pdf"
VIDEO_LENGTH = "4 min 54 s"

M = json.loads(Path("web/public/model/metrics.json").read_text(encoding="utf-8"))
LAB, FIELD = M["lab_test"], M["field_test"]
pct = lambda v, d=1: f"{v * 100:.{d}f}%"

W = json.loads(Path("data/season-weather.json").read_text(encoding="utf-8"))
_t0 = dt.datetime.fromisoformat(W["start"])
rain_at = lambda day, hour: W["rain"][int((dt.datetime.fromisoformat(day) + dt.timedelta(hours=hour) - _t0).total_seconds() // 3600)]

PEOPLE = [("Jeevesh", "Bodhani", "vizsh", "https://jeevesh.isonewho.codes/", "jeevesh.isonewho.codes"),
          ("Shreyas", "Kale", "shreyascoder2006", "https://shreyas-six.vercel.app/", "shreyas-six.vercel.app"),
          ("Swayam", "Panchal", "SDP42", "https://stadium-portfolio.vercel.app/", "stadium-portfolio.vercel.app"),
          ("Rishit", "Lahoti", "Rishit1105", "https://portfolio-three-taupe-llq3096yy7.vercel.app/", "portfolio-three-taupe…app")]
FACES = {f: Path(f"docs/faces/{f.lower()}.png") for f, *_ in PEOPLE}
LINKS = [("circle-play", "qr-video", "DEMO VIDEO", f"{VIDEO_LENGTH}, with a voice-over", VIDEO, "…/vishwanova/Dhaga_Demo…mp4", "rust"),
         ("globe", "qr-live", "LIVE PROTOTYPE", "Opens in any browser, nothing to install", LIVE, "dhaga-flame.vercel.app", "ink"),
         ("file-text", "qr-report", "PROJECT REPORT", "33 pages: method, measurements, sources", REPORT, "Dhaga_Project_Report.pdf", "paper"),
         ("code", "qr-repo", "SOURCE CODE", "npm install, then npm run dev", REPO, "github.com/…/vishwanova", "paper")]

prs = Presentation()
deck = Deck(prs, TPL / "cover.png", TPL / "slide.png")

# ================================================================== 1  cover

s = deck.slide(say=f"[~20 s] Dhaga means thread. One farm record in Niphad taluka, Nashik, runs from a photographed leaf all the way to a checked sale slip. "
                   f"Everything is one tap away on this page: the {VIDEO_LENGTH} video, the live prototype, the report and the source code.")
shape(s, S.ROUNDED_RECTANGLE, 0.55, 1.97, 18.9, 0.88, "ink", radius=0.14)
pill(s, 0.74, 2.14, 2.05, 0.54, "TEAM OUTLIERS", "rust", size=12.5)
disc(s, 3.0, 2.12, 0.58, "target", "paper", "rust")
text(s, 3.8, 1.97, 15.45, 0.88, [[("PROBLEM STATEMENT:  ", {"colour": "gold"}), "Smart Crop Advisory and Harvest Logistics"]],
     size=24, bold=True, colour="paper", anchor="m")

text(s, 0.55, 3.1, 6.6, 1.95, [[("Dhaga · धागा", {"size": 48})], [("One thread from leaf to mandi", {"italic": True, "colour": "rust", "size": 27})]],
     serif=True, colour="paper", space=1.0)
text(s, 0.55, 5.02, 6.5, 1.0, "One record for a farm plot in Niphad, Nashik. A photographed leaf becomes a dose, a dry hour to spray, a safe picking date, "
     "a warning for the villages downwind and a place on a truck — in Marathi and English.", size=13.5, colour="line", space=1.05)
pill(s, 0.55, 6.08, 6.5, 0.44, "Jeevesh Bodhani · Shreyas Kale · Swayam Panchal · Rishit Lahoti", "ink", size=12, colour="paper")

for i, (n, v, t) in enumerate([("layers", "6 → 1", "briefs in the statement, one working system"), ("layout-dashboard", "18 screens", "13 for the officer, 5 for the farmer"),
                               ("wifi-off", "11.9 MB", "leaf model that runs with no signal"), ("map-pin", "26 villages", "on the real map of Niphad taluka")]):
    stat(s, 12.95 + (i % 2) * 3.35, 3.1 + (i // 2) * 1.72, 3.15, 1.52, n, v, t, "paper" if i else "ink", size=17, d=0.44, body=11.5)

for i, (n, qr, head, line, url, words, tone) in enumerate(LINKS):
    x = 1.35 + i * 4.02
    dark = tone in ("ink", "rust")
    hotspot(shape(s, S.ROUNDED_RECTANGLE, x, 9.72, 3.9, 1.18, tone, None if dark else "line", radius=0.12), url)
    shape(s, S.ROUNDED_RECTANGLE, x + 0.09, 9.81, 1.0, 1.0, "paper", radius=0.06)
    picture(s, qr, x + 0.13, 9.85, 0.92, 0.92, alt=f"QR code: {url}", round_=0, px=1100)
    glyph(s, n, x + 1.2, 9.92, 0.3, "paper" if dark else "rust")
    text(s, x + 1.58, 9.86, 2.2, 0.42, head, size=13, bold=True, colour="paper" if dark else "rust", anchor="m")
    text(s, x + 1.2, 10.3, 2.6, 0.3, line, size=10.5, colour="line" if dark else "soft")
    text(s, x + 1.2, 10.58, 2.6, 0.26, words, size=10.5, bold=True, colour="paper" if dark else "rust")

# ================================================================== 2  team and problem statement

s = deck.slide("Team Outliers", "Four students, one taluka, one record",
               "[~20 s] We are Team Outliers, four B.Tech students of Artificial Intelligence and Data Science at Dwarkadas J. Sanghvi College of Engineering, Mumbai. "
               "Our problem statement is smart crop advisory and harvest logistics, and these four codes open the video, the live prototype, the report and the source.")
for i, (k, v, sub) in enumerate([
        ("Team Name", "Outliers", ""),
        ("Leader Name", "Shreyas Kale", "Jeevesh Bodhani · Swayam Panchal · Rishit Lahoti"),
        ("College Name", "Dwarkadas J. Sanghvi College of Engineering, Mumbai", "B.Tech, Artificial Intelligence and Data Science"),
        ("Problem Statement", "Smart Crop Advisory and Harvest Logistics", "Six briefs, 5.1 to 5.6, answered as one system"),
        ("Domain", "Agriculture and Rural Development · AI / ML", "On-device vision, a rules engine, and logistics")]):
    y = 2.05 + i * 1.46
    shape(s, S.ROUNDED_RECTANGLE, 0.55, y, 0.1, 1.2, "rust", radius=0.05)
    text(s, 0.9, y, 8.6, 0.3, k.upper(), size=11.5, bold=True, colour="sand", track=160)
    text(s, 0.9, y + 0.3, 8.6, 0.52, v, size=21, bold=True, colour="paper")
    if sub:
        text(s, 0.9, y + 0.86, 8.6, 0.3, sub, size=12.5, italic=True, colour="line")

for i, (f, l, gh, site, site_words) in enumerate(PEOPLE):
    x = 0.55 + i * 2.3
    card(s, x, 9.36, 2.15, 1.5)
    picture(s, FACES[f], x + 0.12, 9.48, 1.26, 1.26, (0, 0.06, 1), f"{f} {l}", round_=0.63, px=400)
    text(s, x + 1.46, 9.52, 0.64, 1.2, [f, l], size=11.5, bold=True, space=1.1)

for i, (n, qr, head, line, url, words, tone) in enumerate(LINKS):
    x, y = 10.1 + (i % 2) * 4.73, 2.45 + (i // 2) * 4.22   # below the template's own triangle marker
    dark = tone in ("ink", "rust")
    hotspot(shape(s, S.ROUNDED_RECTANGLE, x, y, 4.62, 4.0, tone, None if dark else "line", radius=0.14), url)
    shape(s, S.ROUNDED_RECTANGLE, x + 0.56, y + 0.52, 3.5, 2.92, "paper", radius=0.08)
    picture(s, qr, x + 0.94, y + 0.61, 2.74, 2.74, alt=f"QR code: {url}", round_=0, px=1100)
    glyph(s, n, x + 0.22, y + 0.15, 0.3, "paper" if dark else "rust")
    text(s, x + 0.6, y + 0.09, 2.6, 0.42, head, size=13.5, bold=True, colour="paper" if dark else "rust", anchor="m")
    text(s, x + 2.9, y + 0.09, 1.55, 0.42, line.split(",")[0], size=11, italic=True, colour="line" if dark else "soft", align="r", anchor="m")
    text(s, x + 0.3, y + 3.5, 4.02, 0.42, words, size=12.5, bold=True, colour="paper" if dark else "rust", align="c", anchor="m")

# ================================================================== 3  introduction

s = deck.slide("Introduction", "The problem, in numbers — and one wasted spray",
               "[~30 s] Most Indian holdings are small, and one extension worker covers more than a thousand of them. A tomato farmer in Niphad asks six different people and nobody holds the whole picture. "
               "In our demo season one spray is rained on within three hours, nobody notices, and the picking that follows has to be held back.")
for i, (n, v, t, src, tone) in enumerate([
        ("tractor", "86%", "of India's farm holdings are smaller than two hectares", "Agriculture Census, 2015-16", "ink"),
        ("users-round", "1 : 1,162", "one extension worker for 1,162 holdings; 750 is the norm", "Farmers' Income Committee, 2017", "paper"),
        ("package-x", "11.6%", "of India's tomatoes are lost after the harvest", "NABCONS, 2022", "paper"),
        ("flask-conical", "20–31%", "right on field photos, for leaf models taught only on lab photos", "PlantDoc paper, 2020", "paper"),
        ("cloud-rain", "17 hours", "of wet leaves in Niphad on 18 Sept 2026: blight weather", "Open-Meteo ERA5, recorded", "paper"),
        ("scan-line", pct(FIELD["accuracy"], 0), f"is all our own model scores on {FIELD['n']:,} field leaves", "our test, see slide 8", "rust")]):
    stat(s, 0.55 + (i % 2) * 2.88, 1.97 + (i // 2) * 1.87, 2.72, 1.74, n, v, t, tone, src, size=21, d=0.46, body=11.5)
shape(s, S.ROUNDED_RECTANGLE, 0.55, 7.62, 5.6, 3.25, "ink", radius=0.14)
label(s, 0.8, 7.78, "What the statement asks for", "sand", 5)
for i, t in enumerate(["Advice for each farm and crop stage", "Disease found on the phone itself", "Questions in the farmer's language", "Good practices that pay, and schemes",
                       "Pooled transport at a fair, open fare", "All of it working as one system"]):
    y = 8.14 + i * 0.45
    number(s, 0.8, y, 0.34, i + 1, "rust", 11)
    text(s, 1.3, y, 4.6, 0.34, t, size=12.5, colour="paper", anchor="m")

card(s, 6.35, 1.97, 6.85, 4.9)
label(s, 6.6, 2.12, "Today: one farmer, six places to ask", w=6.4)
mid = (9.775, 4.47)
for x, y, n, t, sub, tone in [(6.6, 2.62, "graduation-cap", "Extension officer", "visits when there is time", "leaf"), (10.9, 2.62, "store", "Input shop", "recommends, and sells", "brown"),
                              (6.6, 4.17, "cloud-sun", "Weather app", "for the district, not the plot", "sand"), (10.9, 4.17, "message-circle", "WhatsApp group", "photos and guesses", "sand"),
                              (6.6, 5.72, "truck", "Driver", "fare settled by phone", "gold"), (10.9, 5.72, "receipt-text", "Commission agent", "a paper slip at the end", "brown")]:
    join(s, x + (2.05 if x < 9 else 0), y + 0.26, mid[0] + (-0.7 if x < 9 else 0.7), mid[1] + (y - 4.17) * 0.35, "sand", 1.5, dash=True)
    pill(s, x, y, 2.05, 0.52, t, tone, size=12, name=n)
    text(s, x, y + 0.57, 2.05, 0.26, sub, size=11.5, italic=True, colour="soft", align="c")
shape(s, S.OVAL, mid[0] - 0.9, mid[1] - 0.9, 1.8, 1.8, "line")
shape(s, S.OVAL, mid[0] - 0.78, mid[1] - 0.78, 1.56, 1.56, "rust")
glyph(s, "user-round", mid[0] - 0.2, mid[1] - 0.6, 0.4)
text(s, mid[0] - 0.73, mid[1] - 0.15, 1.46, 0.76, [[("The farmer", {"bold": True, "size": 13})], "carries it all", "by memory"], size=11.5, colour="paper", align="c")

card(s, 13.36, 1.97, 6.09, 4.9)
label(s, 13.6, 2.12, "Who needs which fact", w=5)
cols = [16.45, 17.3, 18.15, 19.0]
for x, n, t, tone in zip(cols, ["sprout", "graduation-cap", "truck", "store"], ["Farmer", "Officer", "Driver", "Mandi"], ["rust", "leaf", "gold", "brown"]):
    disc(s, x - 0.19, 2.1, 0.38, n, tone)
    text(s, x - 0.42, 2.51, 0.84, 0.24, t, size=11, bold=True, align="c")
for i, (t, marks) in enumerate([("Disease on the leaf", "AB.."), ("Spray and dose", "AB.C"), ("Rain after the spray", "CC.."), ("Waiting period", "C..B"), ("Picking date", "A.BB"),
                                ("Crates and weight", "A.BB"), ("Fare for the trip", "B.A."), ("Yard charges", "B..A")]):
    y = 2.81 + i * 0.42
    if i % 2 == 0:
        shape(s, S.ROUNDED_RECTANGLE, 13.5, y, 5.81, 0.42, "tan", radius=0.06)
    text(s, 13.65, y, 2.4, 0.42, t, size=12.5, anchor="m")
    for x, m in zip(cols, marks):
        if m == "A":
            shape(s, S.OVAL, x - 0.11, y + 0.1, 0.22, 0.22, "rust")
        elif m == "B":
            shape(s, S.OVAL, x - 0.1, y + 0.11, 0.2, 0.2, "paper", "rust", 1.75)
        elif m == "C":
            shape(s, S.OVAL, x - 0.06, y + 0.15, 0.12, 0.12, "sand")
for x, m, t in [(13.65, "A", "knows it first"), (15.5, "B", "has to ask again"), (17.55, "C", "needs it, rarely gets it")]:
    if m == "A":
        shape(s, S.OVAL, x, 6.37, 0.2, 0.2, "rust")
    elif m == "B":
        shape(s, S.OVAL, x, 6.37, 0.2, 0.2, "paper", "rust", 1.75)
    else:
        shape(s, S.OVAL, x + 0.04, 6.41, 0.12, 0.12, "sand")
    text(s, x + 0.27, 6.34, 1.75, 0.26, t, size=11, colour="soft", anchor="m")

card(s, 6.35, 7.0, 13.1, 3.87)
label(s, 6.6, 7.15, "How one spray goes to waste: the demo season, on recorded weather")
steps = [("spray-can", "11 August", "Mancozeb goes on at one in the afternoon.", "in the field", "line"), ("cloud-rain", "2.9 mm of rain", "falls within three hours. It needed four dry ones.", "by 16:00", "sand"),
         ("eye-off", "Nobody notices", "The notebook says “sprayed”, so the blight looks stubborn.", "for weeks", "brown"), ("repeat", "15 September", "She sprays again. This one has a five-day wait.", "five weeks on", "rust"),
         ("lock", "16 September", "180 kg is picked a day later, and cannot be sold until the 20th.", "at the mandi", "ink")]
for i, (n, head, body, tag, tone) in enumerate(steps):
    x = 6.55 + i * 1.86
    c = shape(s, S.PENTAGON if i == 0 else S.CHEVRON, x, 7.5, 1.95, 0.64, tone)
    c.adjustments[0] = 0.3
    glyph(s, n, x + 0.8, 7.65, 0.32, "ink" if tone in ("line", "sand") else "paper")
    text(s, x + 0.05, 8.26, 1.75, 0.3, head, size=13, bold=True, serif=True, colour="rust" if i > 2 else "ink")
    text(s, x + 0.05, 8.58, 1.72, 1.0, body, size=12, colour="soft")
    pill(s, x + 0.05, 9.64, 1.66, 0.36, tag, "rust" if i > 2 else "tan", size=11)
shape(s, S.ROUNDED_RECTANGLE, 6.6, 10.19, 9.2, 0.58, "leaf", radius=0.12)
glyph(s, "circle-check", 6.8, 10.32, 0.32)
text(s, 7.27, 10.19, 8.45, 0.58, [[("With one record", {"bold": True}), " the rain, the wait and the picking date are checked as soon as a spray is logged."]], size=13, colour="paper", anchor="m")
text(s, 16.1, 7.15, 3.2, 0.28, "RAIN AFTER THAT SPRAY", size=11.5, bold=True, colour="brown", track=150)
hours = list(range(13, 19))
bars(s, 16.0, 7.5, 3.35, 2.45, [f"{h}h" for h in hours], [rain_at("2026-08-11", h) for h in hours], "sand", across=False, fmt="0.0", size=11, gap=45, mark=[0, 1, 2])
text(s, 16.1, 9.98, 3.2, 0.72, [[("2.9 mm", {"bold": True, "colour": "rust"}), " in the first three hours."], "Millimetres an hour, recorded (ERA5)."], size=11.5, colour="soft")

# ================================================================== 4  research gap

s = deck.slide("Research Gap", "The facts exist. They never reach the plot together.",
               "[~25 s] Six root causes sit behind a wasted spray or a held lot, and each one has a direct fix in the prototype. Good tools already exist, but each sees one slice of the season. "
               "The public data we need is open; what is missing is one record for the plot that all of them read from and write to.")
card(s, 0.55, 1.97, 18.9, 4.7)
label(s, 0.8, 2.12, "Fishbone: why good tomatoes end as a bad sale")
spine = 4.45
join(s, 0.95, spine, 14.6, spine, "ink", 3)
join(s, 0.75, spine - 0.4, 0.98, spine, "ink", 3)
join(s, 0.75, spine + 0.4, 0.98, spine, "ink", 3)
for i, (n, head, body, fix) in enumerate([
        ("notebook-pen", "Memory", "Nobody writes down which spray went on, or that it rained.", "one record for each plot"),
        ("wind", "Distance", "Blight rides the wind from village to village. Advice is given one plot at a time.", "a 72-hour spread forecast"),
        ("badge-check", "Honesty", "A score from lab photos hides how often a leaf model is wrong in a field.", "both scores shown, and a 70% bar"),
        ("languages", "Language", "Labels and portals speak English. Questions come in Marathi.", "every answer in both languages"),
        ("clock", "Timing", "The dry hour, the wait and the picking date live in different places.", "one card with all three"),
        ("handshake", "Handover", "Weight and spray history are argued about at the yard.", "custody written down at each leg")]):
    x, top = 1.35 + (i % 3) * 4.55, i < 3
    y = 2.5 if top else 5.08
    join(s, x + 1.4, y + 1.42 if top else y, x + 2.3, spine, "brown", 1.75)
    shape(s, S.OVAL, x + 2.21, spine - 0.09, 0.18, 0.18, "rust")
    card(s, x, y, 4.2, 1.45, "tan")
    disc(s, x + 0.15, y + 0.13, 0.42, n, "rust" if top else "brown")
    text(s, x + 0.7, y + 0.11, 3.37, 0.3, head, size=14.5, bold=True, serif=True)
    text(s, x + 0.7, y + 0.42, 3.37, 0.6, body, size=12, colour="soft")
    text(s, x + 0.7, y + 1.06, 3.37, 0.28, [[("Fix  ", {"colour": "rust"}), (fix, {"bold": True})]], size=12)
c = shape(s, S.PENTAGON, 14.95, 3.2, 4.3, 2.5, "ink")
c.adjustments[0] = 0.28
disc(s, 15.2, 3.44, 0.5, "triangle-alert")
text(s, 15.85, 3.44, 2.5, 0.5, "EFFECT", size=11.5, bold=True, colour="sand", track=150, anchor="m")
text(s, 15.2, 4.06, 3.3, 1.5, "Sprays that wash off, lots held back, and no way to argue at the mandi", size=16, bold=True, serif=True, colour="paper")

card(s, 0.55, 6.83, 9.6, 4.04)
label(s, 0.8, 6.98, "Today's tools, and the gap that matters")
for x, t in [(1.3, "Tool"), (3.75, "Does well"), (6.6, "What it cannot see")]:
    text(s, x, 7.3, 3, 0.26, t, size=12, italic=True, colour="rust", serif=True)
for i, (n, a, b, c_) in enumerate([
        ("scan-line", "Leaf-photo apps", "Fast first guess", "Her past sprays, or the rain since"), ("cloud-sun", "Weather apps", "Hourly forecasts", "When she last sprayed, and what"),
        ("phone", "Call centres, SMS", "Reach, local language", "The plot being asked about"), ("indian-rupee", "Agmarknet, e-NAM", "Official market rates", "Anything before the sale"),
        ("message-circle", "WhatsApp groups", "Everyone is there", "Last week's answer, once it scrolls"), ("book-open", "Notebook, paper slip", "Always works", "Its own mistakes")]):
    y = 7.6 + i * 0.53
    if i % 2 == 0:
        shape(s, S.ROUNDED_RECTANGLE, 0.7, y, 9.3, 0.5, "tan", radius=0.08)
    glyph(s, n, 0.86, y + 0.1, 0.3, "rust")
    text(s, 1.3, y, 2.35, 0.5, a, size=13, bold=True, anchor="m")
    glyph(s, "circle-check", 3.75, y + 0.13, 0.24, "leaf")
    text(s, 4.07, y, 2.4, 0.5, b, size=12.5, colour="soft", anchor="m")
    glyph(s, "circle-x", 6.6, y + 0.13, 0.24, "rust")
    text(s, 6.92, y, 3.05, 0.5, c_, size=12.5, bold=True, colour="rust", anchor="m")

label(s, 10.35, 6.9, "Open sources we build on")
for i, (n, head, body, tone) in enumerate([
        ("flask-conical", "CIB&RC labels", "27 registered sprays: dose, water, waiting days", "ink"), ("map", "OpenStreetMap", "taluka boundary, 26 villages, roads, rivers", "paper"),
        ("cloud-rain", "ERA5 weather", "4,968 recorded hours for Niphad, 2026", "paper"), ("leaf", "PlantVillage, PlantDoc", "lab and field photos of diseased leaves", "paper"),
        ("sprout", "MPKV Rahuri", "fertiliser schedule for hybrid tomato", "paper"), ("indian-rupee", "Agmarknet", "next: market rates are simulated today", "paper")]):
    x, y = 10.35 + (i % 3) * 3.09, 7.26 + (i // 3) * 1.3
    card(s, x, y, 2.92, 1.18, tone)
    disc(s, x + 0.14, y + 0.13, 0.4, n, "paper" if tone == "ink" else "leaf")
    text(s, x + 0.64, y + 0.11, 2.2, 0.44, head, size=13, bold=True, serif=True, colour="paper" if tone == "ink" else "ink", anchor="m")
    text(s, x + 0.16, y + 0.62, 2.65, 0.5, body, size=11.5, colour="line" if tone == "ink" else "soft")
shape(s, S.ROUNDED_RECTANGLE, 10.35, 9.92, 9.1, 0.95, "rust", radius=0.14)
disc(s, 10.55, 10.13, 0.52, "puzzle", "paper", "rust")
text(s, 11.28, 9.92, 7.97, 0.95, [[("The missing piece: ", {"bold": True}), "one record for the plot that the leaf photo, the rain, the spray label and the truck all read from and write to."]],
     size=13.5, colour="paper", anchor="m")

# ================================================================== 5  proposed solution

s = deck.slide("Proposed Solution", "One record for the plot. Everyone writes to it; every answer comes from it.",
               "[~30 s] In the middle is one record for the plot. The farmer, the officer, the driver and the mandi all write to it, and six tools read from it: the leaf scan, the Marathi questions, "
               "the spray window, the pest radar, the shared truck and the slip check. On the right is what changes for the farmer, line by line.")
card(s, 0.55, 1.97, 9.2, 8.9)
label(s, 0.8, 2.12, "How it fits together")
cx, cy = 5.15, 6.6
shape(s, S.OVAL, cx - 3.6, cy - 3.6, 7.2, 7.2, "tan", "sand", 1.0, dash=True)
shape(s, S.OVAL, cx - 2.3, cy - 2.3, 4.6, 4.6, "line", "sand", 1.0, dash=True)
tools = [("scan-line", "Leaf scan", "the disease, how sure, and where it looked", 0.8, 2.6), ("message-circle", "Ask in Marathi", "answered from her own record", 6.55, 2.6),
         ("spray-can", "Spray window", "the next dry, calm hours", 0.8, 6.07), ("radar", "Pest radar", "72 hours ahead, in 2 km squares", 6.55, 6.07),
         ("truck", "Shared truck", "space, route and fare up front", 0.8, 9.54), ("receipt-text", "Slip check", "every charge against the agreed rate", 6.55, 9.54)]
for n, head, body, x, y in tools:
    side = -1 if x < 5 else 1
    if 5.5 < y < 7:
        join(s, x + (2.95 if x < 5 else 0), y + 0.52, cx + side * 1.2, y + 0.52, "sand", 1.25)
    else:
        join(s, cx + side * 2.45, y + 1.05 if y < 5 else y, cx + side * 1.95, cy - 2.58 if y < 5 else cy + 2.58, "sand", 1.25)
for (dx, dy), n, t, tone in [((-1, -1), "sprout", "Farmer", "rust"), ((1, -1), "graduation-cap", "Officer", "leaf"), ((-1, 1), "truck", "Driver", "gold"), ((1, 1), "store", "Mandi", "brown")]:
    px, py = cx + dx * 1.72, cy + dy * 1.72
    join(s, px, py, cx + dx * 0.7, cy + dy * 0.7, tone, 3)
    shape(s, S.OVAL, px - 0.46, py - 0.46, 0.92, 0.92, "paper")
    disc(s, px - 0.4, py - 0.4, 0.8, n, tone)
    pill(s, px - 0.75, py - 0.86 if dy < 0 else py + 0.5, 1.5, 0.36, t, "paper", size=12, line=tone)
shape(s, S.OVAL, cx - 1.24, cy - 1.24, 2.48, 2.48, "sand")
shape(s, S.OVAL, cx - 1.12, cy - 1.12, 2.24, 2.24, "ink")
glyph(s, "sprout", cx - 0.25, cy - 0.82, 0.5)
text(s, cx - 1.0, cy - 0.22, 2.0, 0.95, [[("ONE PLOT", {})], [("RECORD", {})], [("scans, sprays, water, sales", {"size": 11, "bold": False, "colour": "sand"})]],
     size=15, bold=True, colour="paper", align="c")
for n, head, body, x, y in tools:
    card(s, x, y, 2.95, 1.05)
    disc(s, x + 0.14, y + 0.26, 0.52, n)
    text(s, x + 0.8, y + 0.13, 2.1, 0.3, head, size=13.5, bold=True, serif=True)
    text(s, x + 0.8, y + 0.44, 2.1, 0.52, body, size=11.5, colour="soft")
pill(s, cx - 1.25, 2.7, 2.5, 0.42, "Everyone writes to it", "ink", size=12, name="pencil")
pill(s, cx - 1.25, 10.3, 2.5, 0.42, "Every answer reads it", "ink", size=12, name="eye")

card(s, 9.95, 1.97, 9.5, 4.2)
disc(s, 10.15, 2.11, 0.42, "circle-x")
text(s, 10.7, 2.11, 3, 0.42, "TODAY", size=11.5, bold=True, colour="rust", track=150, anchor="m")
disc(s, 14.55, 2.11, 0.42, "circle-check", "leaf")
text(s, 15.1, 2.11, 3, 0.42, "WITH DHAGA", size=11.5, bold=True, colour="leaf", track=150, anchor="m")
for i, (a, b) in enumerate([("A guess from a photo", "A name, how sure it is, or “ask the officer”"), ("Spray when there is time", "Spray in the next four dry, calm hours"),
                            ("Pick when it looks ready", "Pick once the waiting period has passed"), ("Hear of blight from a neighbour", "See it coming, village by village"),
                            ("Hire a whole vehicle", "Share one, and see the fare first"), ("Accept the slip at the yard", "Check each charge against the agreed rate")]):
    y = 2.62 + i * 0.57
    shape(s, S.ROUNDED_RECTANGLE, 10.15, y, 3.65, 0.48, "tan", radius=0.08)
    text(s, 10.33, y, 3.4, 0.48, a, size=12.5, colour="soft", anchor="m")
    join(s, 13.93, y + 0.24, 14.38, y + 0.24, "rust", 2, arrow=True)
    shape(s, S.ROUNDED_RECTANGLE, 14.5, y, 4.75, 0.48, "leaf", radius=0.08)
    text(s, 14.68, y, 4.5, 0.48, b, size=12.5, bold=True, colour="paper", anchor="m")
for x, src, crop, tag, alt in [(9.95, "both", (0.049, 0, 0.734), "Farmer and officer, side by side", "The farmer's phone beside the officer's map"),
                               (14.78, "questions", (0.165, 0, 0.5), "Marathi questions reach the officer", "The officer's list of farmer questions, in Marathi")]:
    card(s, x, 6.37, 4.67, 3.1)
    picture(s, src, x + 0.09, 6.46, 4.49, 2.92, crop, alt, 0.1)
    pill(s, x + 0.25, 8.95, 3.1, 0.36, tag, "ink", size=11)
for i, (n, v, t, tone) in enumerate([("refresh-cw", "1 → all", "one entry updates every screen", "ink"), ("shield-check", "70%", "below this it names nothing", "paper"),
                                     ("spray-can", "27 sprays", "each with its dose and its wait", "paper"), ("wind", "72 hours", "of spread, on recorded wind", "paper")]):
    stat(s, 9.95 + i * 2.415, 9.62, 2.255, 1.25, n, v, t, tone, size=17, d=0.42, body=11.5)

# ================================================================== 6  the product

s = deck.slide("The Product", "Eighteen screens: thirteen officer pages, five farmer tabs",
               "[~30 s] These are real screens from the running prototype, not mock-ups. The officer works from a sidebar of thirteen pages: the dashboard, the pest radar, weather and spraying, lots and custody and the rest. "
               "The farmer has five tabs in Marathi and English. Both sides are rebuilt from the same 534 events, so they cannot disagree.")
for i, (src, n, head, body, tag) in enumerate([
        ("overview", "layout-dashboard", "Dashboard", "What needs attention today: outbreak, questions, the glut week and free truck space.", "The officer starts the day here"),
        ("board-radar", "radar", "Pest radar", "Reports in 2 km squares, with the wind and a 72-hour forecast of where blight may go.", "Six villages offered for a warning"),
        ("weather", "cloud-sun", "Weather and spraying", "Spray windows for three days, hours of wet leaves, and disease pressure for each crop.", "Next window: 06:00, 18 September"),
        ("lots", "warehouse", "Lots and custody", "Every picked lot, whether its waiting period has passed, and weight at each handover.", "One lot arrived 4 kg short")]):
    x = 0.55 + i * 4.765
    card(s, x, 1.97, 4.605, 4.3)
    picture(s, src, x + 0.1, 2.07, 4.405, 2.45, (0, 0, 1), f"{head} page", 0.1)
    disc(s, x + 0.15, 4.67, 0.44, n)
    text(s, x + 0.72, 4.67, 3.75, 0.44, head, size=14.5, bold=True, serif=True, anchor="m")
    text(s, x + 0.17, 5.17, 4.3, 0.5, body, size=12, colour="soft")
    pill(s, x + 0.15, 5.8, 4.305, 0.36, tag, "tan", size=11.5, colour="rust", italic=True)
shape(s, S.ROUNDED_RECTANGLE, 0.55, 6.42, 18.9, 0.5, "ink", radius=0.25)
glyph(s, "database", 0.8, 6.53, 0.28)
text(s, 1.2, 6.42, 18, 0.5, [[("ONE RECORD  ", {"bold": True, "track": 100}), ("→  every screen is rebuilt from the same 534 events, so no two of them can disagree", {"colour": "line"})]],
     size=13, colour="paper", anchor="m")
for i, (src, n, head, body) in enumerate([("phone-today", "sun", "Today", "Her season on one thread, and the one thing to do now."),
                                          ("phone-scan", "scan-line", "Scan", "Names the disease, says how sure it is, and shows where it looked."),
                                          ("phone-ask", "message-circle", "Ask", "“Why did my spray fail?” answered from her own record."),
                                          ("phone-grow", "sprout", "Grow", "What each good habit saved on this plot, with no ranking."),
                                          ("phone-market", "store", "Market", "Rates, what may be sold, a place on a truck, and the slip check.")]):
    x = 0.55 + i * 2.75
    card(s, x, 7.02, 2.61, 3.85)
    picture(s, src, x + 0.1, 7.12, 2.41, 2.6, (0, 0, 1), f"The farmer's {head} tab", 0.1, px=230)
    disc(s, x + 0.13, 9.82, 0.36, n)
    text(s, x + 0.59, 9.82, 1.9, 0.36, head, size=14, bold=True, serif=True, anchor="m")
    text(s, x + 0.14, 10.24, 2.37, 0.58, body, size=11.5, colour="soft")
shape(s, S.ROUNDED_RECTANGLE, 14.3, 7.02, 5.15, 3.85, "ink", radius=0.14)
label(s, 14.55, 7.17, "Two people, one truth", "sand", 4.5)
for y, n, tone, head, body in [(7.52, "sprout", "rust", "The farmer sees her own plot", "by name, survey number and every spray"),
                               (8.3, "graduation-cap", "leaf", "The officer sees villages", "in 2 km squares, never a farmer or a plot")]:
    disc(s, 14.55, y, 0.52, n, tone)
    text(s, 15.25, y - 0.02, 4.0, 0.3, head, size=13.5, bold=True, colour="paper")
    text(s, 15.25, y + 0.27, 4.0, 0.28, body, size=12, colour="sand")
label(s, 14.55, 9.1, "Also in the sidebar", "sand", 4.5)
text(s, 14.55, 9.42, 4.7, 1.4, "Harvest wave · Water commons · Pooled transport · Mandi rates · Farmer questions · Warnings · Crop protection library · Government schemes · Data and sources, "
     "plus a side-by-side view of both apps", size=12, colour="line", space=1.06)

# ================================================================== 7  implementation

s = deck.slide("Implementation", "A plain engine at the core; every dose, date and map is worked out from it",
               "[~25 s] Seven layers. Public data and the plot's own events go into a plain rules engine; the leaf model and the slip reader run on the phone itself; the screens only draw what the engine works out. "
               "The table on the right says plainly what is a prototype today and what production would need.")
card(s, 0.55, 1.97, 10.0, 8.9)
label(s, 0.8, 2.12, "How it works, layer by layer")
layers = [("users-round", "People", ["Farmer, on her phone", "Extension officer, at a desk"], "line"),
          ("globe", "Open data", ["OpenStreetMap", "ERA5 weather", "CIB&RC labels", "Leaf photos"], "line"),
          ("database", "Event record", ["Scan", "Spray", "Water", "Picking", "Handover", "Sale"], "tan"),
          ("cpu", "Engine", ["Season rebuild", "Spray windows", "Wind spread", "Fares, custody"], "ink"),
          ("brain", "On the phone", ["Leaf model", "Heat map", "Slip reader", "Marathi Q&A"], "rust"),
          ("layout-dashboard", "Screens", ["5 phone tabs", "13 officer pages", "Side by side"], "line"),
          ("shield-check", "Trust", ["Label doses only", "70% bar", "2 km squares", "Named sources"], "leaf")]
for i, (n, head, items, tone) in enumerate(layers):
    y = 2.5 + i * 1.19
    dark = tone in ("ink", "rust", "leaf")
    shape(s, S.ROUNDED_RECTANGLE, 0.75, y, 9.6, 0.98, tone, "sand" if tone == "tan" else None, 1.0, 0.12, dash=tone == "tan")
    disc(s, 0.95, y + 0.19, 0.6, n, "paper" if dark else "ink", "rust" if dark else None)
    text(s, 1.72, y, 1.7, 0.98, head, size=15, bold=True, serif=True, colour="paper" if dark else "ink", anchor="m")
    wide = (6.75 - (len(items) - 1) * 0.12) / len(items)
    for k, t in enumerate(items):
        pill(s, 3.45 + k * (wide + 0.12), y + 0.23, wide, 0.52, t, "paper", size=12, bold=dark)
    if i:
        join(s, 5.55, y - 0.21, 5.55, y - 0.02, "rust", 1.5, arrow=True)

card(s, 10.71, 1.97, 8.74, 4.3)
label(s, 10.96, 2.12, "Tech stack in the prototype")
for i, (head, items) in enumerate([
        ("Interface", [("atom", "React 19"), ("braces", "TypeScript 5"), ("zap", "Vite 8"), ("map", "SVG map"), ("chart-column", "SVG charts")]),
        ("On device", [("cpu", "ONNX Runtime"), ("brain", "MobileNetV3"), ("scan-text", "Tesseract.js"), ("mic", "Web Speech"), ("hard-drive", "IndexedDB")]),
        ("Engine", [("database", "Event record"), ("cloud-rain", "Weather"), ("wind", "Spread"), ("truck", "Transport"), ("receipt-text", "Slip check")]),
        ("Workshop", [("flame", "PyTorch"), ("terminal", "Python"), ("film", "Puppeteer"), ("palette", "Lucide icons"), ("git-merge", "Git")])]):
    y = 2.48 + i * 0.93
    text(s, 10.96, y, 1.25, 0.82, head, size=14, bold=True, serif=True, colour="rust", anchor="m")
    for k, (n, t) in enumerate(items):
        x = 12.2 + k * 1.415
        shape(s, S.ROUNDED_RECTANGLE, x, y, 1.31, 0.82, "tan", "line", 1.0, 0.09)
        glyph(s, n, x + 0.5, y + 0.1, 0.3, "ink")
        text(s, x, y + 0.48, 1.31, 0.26, t, size=11.5, bold=True, align="c")

card(s, 10.71, 6.47, 8.74, 2.95)
label(s, 10.96, 6.6, "Prototype today → what production needs")
for i, (head, now, then) in enumerate([("Storage", "kept in the browser", "sync server with an event log"), ("Weather", "recorded, 2026", "live hourly forecast"),
                                       ("Rates", "simulated", "Agmarknet through data.gov.in"), ("Warnings", "logged on the record", "SMS and WhatsApp in Marathi"),
                                       ("Leaf model", "22% on field photos", "retrained on right names, local photos"), ("Doses", "label list, 30 Sept 2026", "signed off by an agronomist")]):
    y = 6.93 + i * 0.41
    text(s, 10.96, y, 1.2, 0.35, head, size=12, colour="soft", anchor="m")
    pill(s, 12.2, y, 2.85, 0.35, now, "line", size=12, bold=False)
    join(s, 15.13, y + 0.175, 15.5, y + 0.175, "rust", 1.5, arrow=True)
    pill(s, 15.58, y, 3.67, 0.35, then, "ink", size=12)
for i, (n, v, t, tone) in enumerate([("server-off", "0 servers", "needed to run the prototype", "ink"), ("binary", "11.9 MB", "leaf model, downloaded once", "paper"),
                                     ("rotate-ccw", "534 events", "rebuild the whole taluka", "paper")]):
    stat(s, 10.71 + i * 2.967, 9.62, 2.806, 1.25, n, v, t, tone, size=18, d=0.44, body=12)

# ================================================================== 8  the leaf model

classes = {"tomato_septoria": "Septoria leaf spot", "tomato_early_blight": "Early blight", "grape_black_rot": "Grape black rot", "tomato_leaf_mold": "Leaf mould",
           "tomato_leaf_curl_virus": "Leaf curl virus", "tomato_healthy": "Healthy tomato", "tomato_bacterial_spot": "Bacterial spot", "tomato_late_blight": "Late blight",
           "grape_healthy": "Healthy grape", "tomato_mosaic_virus": "Mosaic virus"}
named_right = ("tomato_septoria", "tomato_early_blight", "tomato_leaf_mold")
by = FIELD["by_class"]
share = lambda ks: sum(by[k]["n"] * by[k]["right"] for k in ks) / sum(by[k]["n"] for k in ks)
good, swapped = share(named_right), share([k for k in classes if k not in named_right])

s = deck.slide("The Leaf Model, Honestly", "Good in the lab, poor in the field — and the app says so",
               f"[~30 s] The model is right on {pct(LAB['accuracy'], 0)} of lab photos and only {pct(FIELD['accuracy'], 0)} of field leaves. Part of that gap is well known in the literature. "
               "Part of it is our own mistake: seven of the ten names were swapped in the field photos we trained on. We found it, we print both scores inside the app, and retraining with the right names is the first thing we do next.")
for x, tone, head, v, a, b in [(0.55, "paper", "Lab photos", pct(LAB["accuracy"]), f"of {LAB['n']} leaves on plain backgrounds", f"{pct(LAB['top2'])} in its first two guesses"),
                               (3.58, "rust", "Field photos", pct(FIELD["accuracy"]), f"of {FIELD['n']:,} leaves it never trained on", f"{pct(FIELD['top2'])} in its first two guesses")]:
    card(s, x, 1.97, 2.87, 2.45, tone)
    dark = tone == "rust"
    label(s, x + 0.2, 2.12, head, "line" if dark else "brown", 2.5)
    text(s, x + 0.2, 2.42, 2.5, 0.72, v, size=34, bold=True, serif=True, colour="paper" if dark else "leaf")
    text(s, x + 0.2, 3.2, 2.5, 0.5, a, size=12.5, colour="paper" if dark else "ink")
    text(s, x + 0.2, 3.94, 2.5, 0.3, b, size=11.5, italic=True, colour="line" if dark else "soft")
card(s, 0.55, 4.58, 5.9, 2.5)
label(s, 0.8, 4.73, "When it says it is 70% sure", w=5.4)
lab70 = {"answered": LAB["at_threshold"]["answered"], "right_when_answered": LAB["at_threshold"]["right_when_answered"]}
for x, t in [(2.3, "it answers"), (4.15, "and is right")]:
    text(s, x, 5.04, 1.8, 0.26, t, size=12, italic=True, serif=True, colour="rust")
for y, t, c in [(5.32, "Lab", lab70), (5.78, "Field", FIELD["at_threshold"])]:
    shape(s, S.ROUNDED_RECTANGLE, 0.7, y, 5.6, 0.42, "tan", radius=0.07)
    text(s, 0.9, y, 1.3, 0.42, t, size=13, bold=True, anchor="m")
    text(s, 2.3, y, 1.5, 0.42, pct(c["answered"]), size=15, bold=True, serif=True, anchor="m")
    text(s, 4.15, y, 1.9, 0.42, pct(c["right_when_answered"]), size=15, bold=True, serif=True, colour="rust" if t == "Field" else "leaf", anchor="m")
text(s, 0.8, 6.3, 5.45, 0.7, "The bar works in the lab. In a field it does not protect anyone yet, so the app tells her to confirm with the officer.", size=12.5, colour="soft")
shape(s, S.ROUNDED_RECTANGLE, 0.55, 7.2, 5.9, 3.67, "ink", radius=0.14)
label(s, 0.8, 7.36, "What the app does about it", "sand", 5)
for i, (n, a, b) in enumerate([("ban", "Names nothing below 70%", "it says so and points to the officer"), ("eye", "Shows where it looked", "in purple, on her own photo"),
                               ("percent", "Prints both scores", "on the scan screen, under every result"),
                               ("graduation-cap", "Asks for a second opinion", "“confirm with the officer before you spray”")]):
    y = 7.74 + i * 0.78
    disc(s, 0.8, y + 0.03, 0.5, n)
    text(s, 1.48, y, 4.77, 0.3, a, size=13.5, bold=True, colour="paper")
    text(s, 1.48, y + 0.29, 4.77, 0.28, b, size=12, colour="sand")

card(s, 6.61, 1.97, 6.3, 5.5)
label(s, 6.86, 2.12, "Right answers on field leaves, by class", w=5.9)
order = sorted(classes, key=lambda k: -by[k]["right"])
bars(s, 6.7, 2.4, 6.1, 4.1, [classes[k] for k in order], [round(by[k]["right"] * 100, 1) for k in order], "sand", fmt='0"%"', size=12, gap=45,
     mark=[order.index(k) for k in named_right], mark_tone="leaf", top=88)
for x, tone, t in [(6.95, "leaf", f"right name in training: {pct(good, 0)} right"), (10.0, "sand", f"swapped name: {pct(swapped, 0)} right")]:
    shape(s, S.ROUNDED_RECTANGLE, x, 6.63, 0.24, 0.24, tone, radius=0.04)
    text(s, x + 0.34, 6.59, 2.75, 0.32, t, size=12.5, bold=True, anchor="m")
text(s, 6.95, 6.96, 5.8, 0.4, "Spider mites are left out: there were only two photos.", size=11.5, italic=True, colour="soft")
card(s, 6.61, 7.62, 6.3, 3.25)
label(s, 6.86, 7.77, "The same test in the literature, % right", w=5.9)
ax0, ax1 = 9.45, 12.55
for v in (0, 25, 50, 75):
    x = ax0 + (ax1 - ax0) * v / 75
    join(s, x, 8.15, x, 10.1, "line", 0.75)
    text(s, x - 0.3, 10.13, 0.6, 0.24, str(v), size=11, colour="soft", align="c")
lo, hi = FIELD["range95"]
for i, (t, a, b, tone, words) in enumerate([("Lab photos only", 19.73, 30.78, "sand", "20–31"), ("Field photos only", 44.5, 46.7, "sand", "45–47"),
                                            ("Lab, then field", 60.4, 62.1, "sand", "60–62"), ("Ours, today", lo * 100, hi * 100, "rust", f"{FIELD['accuracy'] * 100:.0f}")]):
    y = 8.2 + i * 0.48
    text(s, 6.86, y, 2.5, 0.4, t, size=13, bold=tone == "rust", anchor="m")
    xa, xb = ax0 + (ax1 - ax0) * a / 75, ax0 + (ax1 - ax0) * b / 75
    shape(s, S.ROUNDED_RECTANGLE, xa, y + 0.07, max(0.14, xb - xa), 0.26, tone, radius=0.06)
    text(s, xb + 0.1 if xb < 11.8 else xa - 0.8, y, 0.7, 0.4, words, size=12.5, bold=True, colour="rust" if tone == "rust" else "ink", anchor="m", align="l" if xb < 11.8 else "r")
text(s, 6.86, 10.4, 5.9, 0.4, "Singh et al., PlantDoc, 2020. Bars show the range reported; ours is the 95% range.", size=11.5, italic=True, colour="soft")

card(s, 13.07, 1.97, 6.38, 5.5)
label(s, 13.32, 2.12, "What went wrong: seven of ten names", w=6)
text(s, 13.32, 2.45, 2.7, 0.26, "The photo showed", size=12, italic=True, serif=True, colour="rust")
text(s, 16.5, 2.45, 2.7, 0.26, "Our copy called it", size=12, italic=True, serif=True, colour="rust")
for i, (a, b) in enumerate([("Healthy tomato", "Bacterial spot"), ("Leaf curl virus", "Healthy tomato"), ("Late blight", "Mosaic virus"), ("Bacterial spot", "Late blight"),
                            ("Mosaic virus", "Leaf curl virus"), ("Healthy grape", "Grape black rot"), ("Grape black rot", "Healthy grape")]):
    y = 2.77 + i * 0.48
    shape(s, S.ROUNDED_RECTANGLE, 13.22, y, 2.65, 0.4, "tan", radius=0.07)
    text(s, 13.4, y, 2.4, 0.4, a, size=13, anchor="m")
    join(s, 15.98, y + 0.2, 16.32, y + 0.2, "rust", 1.75, arrow=True)
    shape(s, S.ROUNDED_RECTANGLE, 16.42, y, 2.85, 0.4, "rust", radius=0.07)
    text(s, 16.6, y, 2.6, 0.4, b, size=13, bold=True, colour="paper", anchor="m")
text(s, 13.32, 6.25, 5.9, 1.1, "823 field photos with these names went into training, from a mirror of PlantDoc. We found it when we checked that copy against the original, and withdrew the score we had first reported.",
     size=12.5, colour="soft")
card(s, 13.07, 7.62, 6.38, 3.25, "tan", "line")
label(s, 13.32, 7.77, "What comes next", w=6)
for i, (a, b) in enumerate([("Retrain with the right names", "the corrected photo list is already in the code"), ("Add photos from Niphad's own fields", "3,000 of them, in the first month of the pilot"),
                            ("Publish the new score the same way", "same test photos, same script, whatever it says")]):
    y = 8.2 + i * 0.88
    number(s, 13.32, y, 0.5, i + 1, "leaf", 14)
    text(s, 14.0, y - 0.05, 5.3, 0.32, a, size=14, bold=True)
    text(s, 14.0, y + 0.26, 5.3, 0.3, b, size=12.5, colour="soft")

# ================================================================== 9  feasibility and viability

s = deck.slide("Feasibility and Viability", "Software only. Two villages first, then the taluka.",
               "[~25 s] Each person gains something they can check for themselves. It needs no sensors and no server to start, because the map, the weather and the label list are open data. "
               "The pilot is twelve weeks, two villages and one officer, and it measures five numbers. The limits are on the slide, because a farmer would be relying on this.")
card(s, 0.55, 1.97, 6.1, 5.4)
label(s, 0.8, 2.12, "What each person gains", w=5.6)
for i, (n, a, b, tone) in enumerate([("sprout", "Farmer", "sprays that hold, no surprise at the mandi, a checked slip", "rust"),
                                     ("graduation-cap", "Extension officer", "26 villages on one page, and whom to call first", "leaf"),
                                     ("truck", "Driver", "a fuller vehicle and a fare agreed in advance", "gold"),
                                     ("store", "Mandi and buyer", "spray history and weight arrive with the lot", "brown"),
                                     ("users-round", "Farmers' company", "a crate count weeks before the harvest", "ink"),
                                     ("landmark", "Agriculture department", "blight and water by village, with nobody named", "brown")]):
    y = 2.5 + i * 0.8
    if i % 2 == 0:
        shape(s, S.ROUNDED_RECTANGLE, 0.7, y, 5.8, 0.74, "tan", radius=0.1)
    disc(s, 0.85, y + 0.12, 0.5, n, tone)
    text(s, 1.52, y + 0.06, 4.9, 0.3, a, size=13.5, bold=True)
    text(s, 1.52, y + 0.36, 4.9, 0.28, b, size=12, colour="soft")
shape(s, S.ROUNDED_RECTANGLE, 0.55, 7.57, 6.1, 3.3, "ink", radius=0.14)
label(s, 0.8, 7.72, "Honest limits today", "sand", 5)
for i, t in enumerate(["The leaf model is right on 22% of field photos", "All 214 farms and their histories are invented", "Weather is recorded; market rates are simulated",
                       "Warnings are logged, not yet sent to any phone", "Two phones do not share a record yet: no server", "Doses need an agronomist's signature before use"]):
    y = 8.08 + i * 0.45
    glyph(s, "triangle-alert", 0.82, y + 0.05, 0.26, "gold")
    text(s, 1.22, y, 5.28, 0.36, t, size=12.5, colour="paper", anchor="m")

for i, (n, head, body, tag, tone) in enumerate([
        ("cpu", "Technical", "Runs in a browser today. The leaf model works on the phone, with no signal.", "live prototype", "tan"),
        ("globe", "Data", "The map, the weather and the label list are open and free to use.", "already in use", "paper"),
        ("users-round", "People", "One officer and twenty plots are enough to learn from.", "two villages", "paper"),
        ("banknote", "Cost", "No sensors, and no fee for each scan. Enrolment is the real work.", "software only", "tan")]):
    x, y = 6.81 + (i % 2) * 3.08, 1.97 + (i // 2) * 2.36
    card(s, x, y, 2.94, 2.22, tone, "line")
    disc(s, x + 0.16, y + 0.15, 0.46, n, ["rust", "leaf", "brown", "gold"][i])
    text(s, x + 0.76, y + 0.15, 2.0, 0.46, head, size=15, bold=True, serif=True, anchor="m")
    text(s, x + 0.18, y + 0.74, 2.62, 0.92, body, size=12, colour="soft")
    pill(s, x + 0.16, y + 1.72, 2.62, 0.36, tag, "leaf", size=11.5, name="circle-check")
card(s, 6.81, 6.75, 6.02, 4.12)
label(s, 7.06, 6.9, "Five numbers the pilot will measure", w=5.6)
for i, (n, a, b) in enumerate([("spray-can", "Sprays that hold", "share with four dry hours after them"), ("calendar-check", "Lots clear on the day", "share past their wait when loaded"),
                               ("droplets", "Water not pumped", "kilolitres, counted by village"), ("truck", "Truck fill", "kilograms carried against capacity"),
                               ("leaf", "Leaf score in Niphad", "on photos from its own fields")]):
    y = 7.3 + i * 0.73
    disc(s, 7.06, y, 0.5, n, "rust")
    text(s, 7.76, y - 0.03, 4.9, 0.3, a, size=13.5, bold=True)
    text(s, 7.76, y + 0.26, 4.9, 0.28, b, size=12.5, colour="soft")

card(s, 12.99, 1.97, 6.46, 5.25)
label(s, 13.24, 2.12, "12-week pilot, as planned", w=6)
join(s, 13.52, 2.72, 13.52, 5.9, "sand", 2.25)
for i, (a, b, tag, tone) in enumerate([("Weeks 1 to 4", "Collect 3,000 leaf photos in Niphad, retrain with the right names, and publish the new field score.", "a leaf score we can stand behind", "rust"),
                                       ("Weeks 5 to 8", "Sync server, Android app, SMS in Marathi, live forecast, and Agmarknet rates.", "warnings reach a phone", "brown"),
                                       ("Weeks 9 to 12", "Twenty plots, two villages and one officer, through a real picking season.", "five numbers, measured", "leaf")]):
    y = 2.5 + i * 1.56
    number(s, 13.24, y, 0.54, i + 1, tone, 15)
    text(s, 14.03, y - 0.03, 5.2, 0.32, a, size=14.5, bold=True, serif=True, colour="rust")
    text(s, 14.03, y + 0.3, 5.2, 0.5, b, size=12.5, colour="soft")
    pill(s, 14.03, y + 0.88, 3.5, 0.34, tag, "leaf", size=11.5, name="target")
card(s, 12.99, 7.42, 6.46, 3.45)
label(s, 13.24, 7.57, "Scale path", w=6)
for i, (a, b, h, tone) in enumerate([("Two villages", "20 plots", 1.0, "line"), ("Niphad", "26 villages mapped", 1.5, "sand"), ("Nashik", "and onion next", 2.0, "brown"),
                                     ("Any taluka", "with a map and a label list", 2.55, "rust")]):
    x, base = 13.24 + i * 1.52, 10.7
    shape(s, S.ROUNDED_RECTANGLE, x, base - h, 1.42, h, tone, radius=0.08)
    fg = "paper" if tone in ("brown", "rust") else "ink"
    text(s, x + 0.12, base - h + 0.1, 1.0, 0.34, str(i + 1), size=16, bold=True, serif=True, colour=fg)
    text(s, x + 0.12, base - (0.5 if i < 3 else 0.68), 1.26, 0.58, [[(a, {"bold": True, "size": 12.5})], b], size=11, colour=fg)

# ================================================================== 10  conclusion

s = deck.slide("Conclusion", "One leaf, one record, one fair sale",
               "[~20 s] Dhaga keeps one record for a plot, and everything else is worked out from it: the dose from the government's own label list, the dry hour from recorded weather, the picking date from the waiting period, "
               "and the fare before the farmer agrees. We are Team Outliers, and every paper, dataset and statistic we used is listed on the right. Thank you.")
for i, (f, l, gh, site, site_words) in enumerate(PEOPLE):
    x, y = 0.55 + (i % 2) * 5.76, 1.97 + (i // 2) * 3.0
    card(s, x, y, 5.6, 2.86)
    picture(s, FACES[f], x + 0.1, y + 0.1, 2.17, 2.66, alt=f"{f} {l}", round_=0.1, px=260)
    pill(s, x + 2.45, y + 0.14, 1.7, 0.32, "TEAM OUTLIERS", "rust", size=10.5)
    text(s, x + 2.45, y + 0.5, 3.05, 0.44, f"{f} {l}", size=19, bold=True, serif=True)
    text(s, x + 2.45, y + 0.96, 3.05, 0.28, "B.Tech, AI and Data Science", size=12, colour="soft")
    for k, (icon_, words, url) in enumerate([("mark", f"github.com/{gh}", f"https://github.com/{gh}"), ("globe", site_words, site)]):
        yy = y + 1.38 + k * 0.68
        shape(s, S.ROUNDED_RECTANGLE, x + 2.42, yy, 3.03, 0.56, "tan", radius=0.08)
        if icon_ == "mark":
            picture(s, Path("docs/faces/github.png"), x + 2.56, yy + 0.12, 0.32, 0.32, alt="GitHub", round_=0, px=1000, behind="tan")
        else:
            glyph(s, icon_, x + 2.56, yy + 0.12, 0.32, "ink")
        text(s, x + 3.0, yy, 2.42, 0.56, words, size=11.5, bold=True, colour="rust", anchor="m", link=url)

shape(s, S.ROUNDED_RECTANGLE, 0.55, 8.0, 11.36, 2.87, "ink", radius=0.14)
text(s, 0.9, 8.08, 5.0, 0.86, "Thank You!", size=40, italic=True, serif=True, colour="paper", anchor="m")
text(s, 0.9, 8.95, 8.5, 0.62, "One photographed leaf becomes a dose, a dry hour, a safe picking date and a fair sale — on one record, offline, in Marathi and English.",
     size=14, italic=True, serif=True, colour="sand", space=1.05)
for i, (n, t) in enumerate([("sprout", "1 record a plot"), ("layout-dashboard", "18 screens"), ("map-pin", "26 villages"), ("languages", "2 languages")]):
    pill(s, 0.9 + i * 2.06, 9.66, 1.94, 0.46, t, "brown", size=12.5, name=n)
text(s, 0.9, 10.24, 8.5, 0.6, ["Dwarkadas J. Sanghvi College of Engineering, Mumbai.", f"Submitted to VishwaNova 2.0, MIT World Peace University, with a {VIDEO_LENGTH} film and a 33-page report."],
     size=11.5, italic=True, colour="sand")
shape(s, S.ROUNDED_RECTANGLE, 9.75, 8.2, 1.9, 1.9, "paper", radius=0.1)
picture(s, "qr-live", 9.83, 8.28, 1.74, 1.74, alt=f"QR code: {LIVE}", round_=0, px=1000)
text(s, 9.45, 10.2, 2.5, 0.55, [[("Open the prototype", {"bold": True, "size": 12.5, "colour": "paper"})], "nothing to install"], size=11, colour="sand", align="c")

card(s, 12.07, 1.97, 7.38, 8.9)
label(s, 12.32, 2.12, "Research we built on: each line opens its source", w=7)
doi = "https://doi.org/"
papers = [("Mohanty et al. 2016", "Deep learning for plant disease detection. Front. Plant Sci.", doi + "10.3389/fpls.2016.01419"),
          ("Singh et al. 2020", "PlantDoc: visual plant disease detection. CoDS-COMAD", doi + "10.1145/3371158.3371196"),
          ("Barbedo 2018", "What influences deep learning for plant disease. Biosyst. Eng.", doi + "10.1016/j.biosystemseng.2018.05.013"),
          ("Barbedo 2019", "Disease from individual lesions and spots. Biosyst. Eng.", doi + "10.1016/j.biosystemseng.2019.02.002"),
          ("Howard et al. 2019", "Searching for MobileNetV3. ICCV", doi + "10.1109/ICCV.2019.00140"),
          ("Zhou et al. 2016", "Deep features for discriminative localization. CVPR", doi + "10.1109/CVPR.2016.319"),
          ("Guo et al. 2017", "On calibration of modern neural networks. ICML", "https://proceedings.mlr.press/v70/guo17a.html"),
          ("Aylor 2003", "Spread of plant disease on a continental scale. Ecology", doi + "10.1890/01-0619"),
          ("Brown, Hovmøller 2002", "Aerial dispersal of pathogens. Science", doi + "10.1126/science.1072678"),
          ("Kulkarni et al. 2014", "Logical physical clocks. OPODIS", doi + "10.1007/978-3-319-14472-6_2"),
          ("Jensen 2007", "The digital provide: information and markets. QJE", doi + "10.1162/qjec.122.3.879"),
          ("Aker 2010", "Mobile phones and grain markets in Niger. AEJ Applied", doi + "10.1257/app.2.3.46"),
          ("Fabregas et al. 2019", "Digital development and farm advice. Science", doi + "10.1126/science.aay3038")]
sources = [("Agriculture Census 2015-16", "86.2% of holdings under two hectares", "https://business-standard.com/article/economy-policy/indian-farm-size-shrank-further-by-6-in-5-years-to-2015-16-census-shows-118100101057_1.html"),
           ("Farmers' Income Comm. 2017", "Vol. XI: one worker for 1,162 holdings", "https://www.scribd.com/document/524789826/DFI-Volume-11"),
           ("NABCONS 2022, by WRI India", "11.61% of tomatoes lost after harvest", "https://wri-india.org/node/45201"),
           ("CIB&RC, 30 Sept 2026", "Major uses of pesticides: doses and waits", "https://ppqs.gov.in"),
           ("Open-Meteo, ECMWF ERA5", "Hourly weather for Niphad, CC BY 4.0", "https://open-meteo.com"),
           ("OpenStreetMap", "Boundary, villages, roads, rivers, ODbL", "https://www.openstreetmap.org/copyright"),
           ("MPKV Rahuri", "Fertiliser schedule for hybrid tomato", "https://mpkv.ac.in")]
for y0, items, first, step in [(2.45, papers, 1, 0.36), (7.62, sources, 14, 0.37)]:
    for i, (a, b, url) in enumerate(items):
        y = y0 + i * step
        text(s, 12.32, y, 0.42, 0.32, f"{first + i}.", size=11.5, bold=True, colour="brown", anchor="m")
        text(s, 12.74, y, 2.2, 0.32, a, size=11.5, bold=True, anchor="m", link=url)
        text(s, 14.97, y, 4.4, 0.32, b, size=11.5, colour="soft", anchor="m")
label(s, 12.32, 7.3, "Data and statistics", w=7)
text(s, 12.32, 10.35, 6.9, 0.5, "Every dose, wait and water volume in the app is copied from the CIB&RC list. The leaf photos come from PlantVillage and PlantDoc. Full citations are in the project report.",
     size=12, italic=True, colour="soft")

OUT.parent.mkdir(parents=True, exist_ok=True)
prs.save(str(OUT))
print("wrote", OUT, "with", deck.n, "slides")
for t in TIGHT:
    print("  too tight:", t)
