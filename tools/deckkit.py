"""The template's look, as building blocks: cards, icon discs, pills, labels, connectors and charts.

Everything is drawn with the template's own theme colours and fonts, so changing the theme in
PowerPoint recolours the whole deck, and every shape, table and chart stays editable.
"""
from __future__ import annotations

import io
import re
from pathlib import Path

import pymupdf
from lxml import etree
from PIL import Image, ImageFont
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_TICK_LABEL_POSITION, XL_TICK_MARK
from pptx.enum.dml import MSO_THEME_COLOR as T
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE as S
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.oxml.ns import qn
from pptx.util import Emu, Pt

COLOURS = dict(ink=T.TEXT_1, paper=T.BACKGROUND_1, tan=T.BACKGROUND_2, soft=T.TEXT_2, rust=T.ACCENT_1, brown=T.ACCENT_2,
               leaf=T.ACCENT_3, gold=T.ACCENT_4, sand=T.ACCENT_5, line=T.ACCENT_6)
HEX = dict(ink="1D1A3C", paper="FAF9FE", tan="EAE7F6", soft="5B5780", rust="E0295B", brown="6F6AA0", leaf="1F9E92", gold="E2922B", sand="9C98C6", line="DFDCEF")
DARK = {"ink", "rust", "leaf", "brown", "gold"}
ICONS = Path("node_modules/lucide-react/dist/esm/icons")
SHOTS = Path("docs/shots")
RADIUS = 0.14


TIGHT: list[str] = []
WHERE = ["-"]


def E(inches: float) -> Emu:
    return Emu(int(round(inches * 914400)))


def paint(fill, colour):
    if colour is None:
        fill.background()
    else:
        fill.solid()
        fill.fore_color.theme_color = COLOURS[colour]


# ---------------------------------------------------------------------------------- shapes

def shape(s, kind, x, y, w, h, fill=None, line=None, weight=1.0, radius=None, shadow=False, dash=False):
    sh = s.shapes.add_shape(kind, E(x), E(y), E(w), E(h))
    style = sh._element.find(qn("p:style"))
    if style is not None:
        sh._element.remove(style)
    if radius is not None:
        sh.adjustments[0] = min(0.5, radius / min(w, h))
    paint(sh.fill, fill)
    if line:
        sh.line.color.theme_color = COLOURS[line]
        sh.line.width = Pt(weight)
        if dash:
            etree.SubElement(sh.line._get_or_add_ln(), qn("a:prstDash")).set("val", "dash")
    else:
        sh.line.fill.background()
    if shadow:
        sh._element.spPr.append(etree.fromstring(
            '<a:effectLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:outerShdw blurRad="152400" dist="50800" dir="5400000" '
            'algn="bl" rotWithShape="0"><a:srgbClr val="100D28"><a:alpha val="34000"/></a:srgbClr></a:outerShdw></a:effectLst>'))
    return sh


def card(s, x, y, w, h, tone="paper", line=None):
    plain = tone == "paper"
    return shape(s, S.ROUNDED_RECTANGLE, x, y, w, h, tone, line or ("line" if plain else None), 1.0, RADIUS, shadow=plain)


def join(s, x1, y1, x2, y2, colour="sand", weight=1.5, dash=False, arrow=False):
    c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, E(x1), E(y1), E(x2), E(y2))
    style = c._element.find(qn("p:style"))
    if style is not None:
        c._element.remove(style)
    c.line.color.theme_color = COLOURS[colour]
    c.line.width = Pt(weight)
    ln = c.line._get_or_add_ln()
    if dash:
        etree.SubElement(ln, qn("a:prstDash")).set("val", "dash")
    if arrow:
        end = etree.SubElement(ln, qn("a:tailEnd"))
        end.set("type", "triangle"), end.set("w", "med"), end.set("len", "med")
    return c


# ---------------------------------------------------------------------------------- words

FONT_FILES = {(0, 0, 0): "calibri.ttf", (0, 1, 0): "calibrib.ttf", (0, 0, 1): "calibrii.ttf", (0, 1, 1): "calibriz.ttf",
              (1, 0, 0): "cambria.ttc", (1, 1, 0): "cambriab.ttf", (1, 0, 1): "cambriai.ttf", (1, 1, 1): "cambriaz.ttf"}
FONTS: dict = {}


def advance(t: str, serif: bool, bold: bool, italic: bool, size: float, track: float = 0) -> float:
    """Width of a piece of text in inches, from the real font files."""
    key = (int(bool(serif)), int(bool(bold)), int(bool(italic)))
    f = FONTS.setdefault(key, ImageFont.truetype(f"C:/Windows/Fonts/{FONT_FILES[key]}", 200))
    return (f.getlength(t) / 200 * size + len(t) * (track or 0) / 100) / 72


def needs(what, w: float, size, bold, italic, serif, track, space, gap) -> tuple[float, float]:
    """The height the text will take when wrapped to `w`, and its widest unbroken piece."""
    tall, widest = 0.0, 0.0
    for i, para in enumerate(what if isinstance(what, list) else [what]):
        x, lines, big = 0.0, 1, 0.0
        for part in (para if isinstance(para, list) else [(para, {})]):
            t, o = part if isinstance(part, tuple) else (part, {})
            z = o.get("size", size)
            big = max(big, z)
            for word in re.findall(r"\S+\s*|\s+", t):
                full = advance(word, o.get("serif", serif), o.get("bold", bold), o.get("italic", italic), z, o.get("track", track))
                bare = advance(word.rstrip(), o.get("serif", serif), o.get("bold", bold), o.get("italic", italic), z, o.get("track", track))
                if x and x + bare > w:
                    lines, x = lines + 1, 0.0
                x += full
                widest = max(widest, bare)
        tall += lines * big * 1.2 * (space or 1.0) / 72 + (gap / 72 if i else 0)
    return tall, widest


def text(s, x, y, w, h, what, size=12.5, colour="ink", bold=False, italic=False, serif=False, align="l", anchor="t", space=None, track=None, gap=0, link=None, mono=False):
    """`what` is a string, or a list of paragraphs; a paragraph is a string or a list of (string, {overrides})."""
    tall, widest = needs(what, w, size, bold, italic, serif, track, space, gap)
    if tall > h + 0.04 or widest > w + 0.02:
        TIGHT.append(f"slide {WHERE[0]}: needs {tall:.2f} x {widest:.2f} in, has {h:.2f} x {w:.2f}: {str(what)[:70]}")
    box = s.shapes.add_textbox(E(x), E(y), E(w), E(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = {"t": MSO_ANCHOR.TOP, "m": MSO_ANCHOR.MIDDLE, "b": MSO_ANCHOR.BOTTOM}[anchor]
    for i, para in enumerate(what if isinstance(what, list) else [what]):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = {"l": PP_ALIGN.LEFT, "c": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}[align]
        if space:
            p.line_spacing = space
        if i and gap:
            p.space_before = Pt(gap)
        for part in (para if isinstance(para, list) else [(para, {})]):
            t, o = part if isinstance(part, tuple) else (part, {})
            r = p.add_run()
            r.text = t
            f = r.font
            f.size = Pt(o.get("size", size))
            f.bold = o.get("bold", bold)
            f.italic = o.get("italic", italic)
            f.color.theme_color = COLOURS[o.get("colour", colour)]
            rpr = r._r.get_or_add_rPr()
            to = o.get("link", link)
            if to:
                r.hyperlink.address = to
            if o.get("track", track):
                rpr.set("spc", str(o.get("track", track)))
            face = "+mj-lt" if o.get("serif", serif) else "Courier New" if o.get("mono", mono) else None
            if face:
                etree.SubElement(rpr, qn("a:latin")).set("typeface", face)
            if re.search("[\u0900-\u097f]", t):
                etree.SubElement(rpr, qn("a:cs")).set("typeface", "Nirmala UI")
            # Schema order inside rPr: fill, latin, cs, then the hyperlink.
            for tag in ("a:latin", "a:cs", "a:hlinkClick"):
                for e in rpr.findall(qn(tag)):
                    rpr.remove(e), rpr.append(e)
    return box


def label(s, x, y, t, colour="brown", w=9.0):
    """The small spaced capitals that head every card."""
    return text(s, x, y, w, 0.28, t.upper(), size=11.5, bold=True, colour=colour, track=150)


def icon(name: str, colour: str, px: int = 224) -> io.BytesIO:
    src = (ICONS / f"{name}.mjs").read_text(encoding="utf-8")
    if alias := re.search(r"export \{ default \} from '\./([\w-]+)\.mjs'", src):   # an old name for a renamed icon
        return icon(alias[1], colour, px)
    parts = re.findall(r'\[\s*"(\w+)",\s*\{(.*?)\}\s*\]', src, re.S)
    if not parts or len(parts) != len(re.findall(r"\bkey:", src)):
        raise SystemExit(f"icon {name}: read {len(parts)} of its {len(re.findall(r'key:', src))} strokes")
    body = "".join(f"<{tag} " + " ".join(f'{k}="{v}"' for k, v in re.findall(r'(\w+): "([^"]*)"', attrs) if k != "key") + "/>" for tag, attrs in parts)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{px}" height="{px}" viewBox="0 0 24 24" fill="none" stroke="#{HEX[colour]}" '
           f'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{body}</svg>')
    return io.BytesIO(pymupdf.open(stream=svg.encode(), filetype="svg")[0].get_pixmap(alpha=True).tobytes("png"))


def glyph(s, name, x, y, d, colour="paper"):
    return s.shapes.add_picture(icon(name, colour), E(x), E(y), E(d), E(d))


def disc(s, x, y, d, name, tone="rust", fg=None):
    shape(s, S.OVAL, x, y, d, d, tone)
    i = d * 0.54
    glyph(s, name, x + (d - i) / 2, y + (d - i) / 2, i, fg or ("paper" if tone in DARK else "rust"))


def number(s, x, y, d, n, tone="rust", size=13.5):
    shape(s, S.OVAL, x, y, d, d, tone)
    text(s, x, y, d, d, str(n), size=size, bold=True, serif=True, colour="paper", align="c", anchor="m")


def pill(s, x, y, w, h, t, tone="paper", size=12, colour=None, bold=True, italic=False, name=None, line=None, align="c", link=None):
    shape(s, S.ROUNDED_RECTANGLE, x, y, w, h, tone, line or ("line" if tone in ("paper", "tan") else None), 1.0, h / 2)
    fg = colour or ("paper" if tone in DARK else "ink")
    pad = 0.18
    if name:
        i = h * 0.52
        glyph(s, name, x + pad, y + (h - i) / 2, i, "rust" if tone in ("paper", "tan") else "paper")
        text(s, x + pad + i + 0.1, y, w - pad * 2 - i - 0.1, h, t, size=size, bold=bold, italic=italic, colour=fg, anchor="m", align="l", link=link)
    else:
        text(s, x + pad, y, w - pad * 2, h, t, size=size, bold=bold, italic=italic, colour=fg, anchor="m", align=align, link=link)


def stat(s, x, y, w, h, name, value, words, tone="paper", source=None, size=23, d=0.5, body=12):
    """A number with its icon, what it means, and where it comes from."""
    card(s, x, y, w, h, tone)
    dark = tone in DARK
    disc(s, x + 0.18, y + 0.18, d, name, "paper" if dark else "rust")
    text(s, x + 0.18 + d + 0.14, y + 0.12, w - d - 0.42, d + 0.12, value, size=size, bold=True, serif=True, colour="paper" if dark else "rust", anchor="m")
    text(s, x + 0.2, y + d + 0.3, w - 0.4, h - d - 0.4, words, size=body, colour="paper" if dark else "ink", space=1.0)
    if source:
        text(s, x + 0.2, y + h - 0.32, w - 0.4, 0.24, source, size=10, italic=True, colour="line" if tone == "rust" else "sand" if dark else "brown")


# ---------------------------------------------------------------------------------- pictures

def picture(s, src, x, y, w, h, crop=(0, 0, 1), alt="", round_=0.1, px=170, behind="paper"):
    """`crop` is the left, top and width of the part to show, as fractions of the picture's width; the height follows from the box."""
    im = (Image.open(SHOTS / f"{src}.png") if isinstance(src, str) else
          Image.open(src) if isinstance(src, Path) else Image.open(io.BytesIO(src)))
    left, top, wide = (c * im.width for c in crop)
    tall = wide * h / w
    if top + tall > im.height + 1:
        raise SystemExit(f"{src}: the crop runs {top + tall - im.height:.0f} px below the picture")
    if "A" in im.getbands():                                   # see-through logos sit on the tile behind them
        im = Image.alpha_composite(Image.new("RGBA", im.size, f"#{HEX[behind]}"), im.convert("RGBA"))
    im = im.convert("RGB").crop((round(left), round(top), round(left + wide), round(top + tall)))
    most = round(w * px)
    if im.width > most:
        im = im.resize((most, round(most * h / w)), Image.LANCZOS)
    out = io.BytesIO()
    im.save(out, "PNG", optimize=True) if im.width < 900 else im.save(out, "JPEG", quality=92, subsampling=0)
    out.seek(0)
    pic = s.shapes.add_picture(out, E(x), E(y), E(w), E(h))
    if round_:
        pic.auto_shape_type = S.ROUNDED_RECTANGLE
        pic._element.spPr.find(qn("a:prstGeom")).find(qn("a:avLst")).append(
            etree.fromstring(f'<a:gd xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="adj" fmla="val {round(round_ / min(w, h) * 100000)}"/>'))
    pic._element.nvPicPr.cNvPr.set("descr", alt)
    return pic


def hotspot(sh, url):
    """A link on the shape itself. A link on a run would be repainted with the theme's hyperlink colour."""
    sh.click_action.hyperlink.address = url
    return sh


def near(slide, words, least=0.0):
    """The template's picture directly to the left of some words on one of its slides."""
    t = next(sh for sh in slide.shapes if sh.has_text_frame and sh.text_frame.text.replace("\n", " ").strip() == words)
    row = t.top + t.height / 2
    pics = [p for p in slide.shapes if p.shape_type == 13 and p.width >= least * 914400 and p.top <= row <= p.top + p.height and p.left + p.width / 2 < t.left]
    return max(pics, key=lambda p: p.left).image.blob


# ---------------------------------------------------------------------------------- charts

def bars(s, x, y, w, h, names, values, tone="brown", across=True, fmt="0", size=12, gap=60, mark=None, mark_tone="rust", top=None, bold_names=False):
    """One series, one hue, a value on every bar; `mark` singles out the bars the slide is about."""
    data = CategoryChartData()
    data.categories = names
    data.add_series("Value", values)
    ch = s.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED if across else XL_CHART_TYPE.COLUMN_CLUSTERED, E(x), E(y), E(w), E(h), data).chart
    ch.has_legend = ch.has_title = False
    ch.font.size = Pt(size)
    ch.font.color.theme_color = COLOURS["ink"]
    va, ca = ch.value_axis, ch.category_axis
    va.visible = va.has_major_gridlines = False
    va.minimum_scale = 0
    va.maximum_scale = top or max(values) * 1.16
    ca.major_tick_mark = XL_TICK_MARK.NONE
    ca.tick_label_position = XL_TICK_LABEL_POSITION.LOW
    ca.format.line.color.theme_color = COLOURS["line"]
    ca.tick_labels.font.size = Pt(size)
    ca.tick_labels.font.bold = bold_names
    ca.reverse_order = across
    plot = ch.plots[0]
    plot.gap_width = gap
    plot.has_data_labels = True
    dl = plot.data_labels
    dl.number_format, dl.number_format_is_linked = fmt, False
    dl.position = XL_LABEL_POSITION.OUTSIDE_END
    dl.font.size, dl.font.bold = Pt(size), True
    series = plot.series[0]
    paint(series.format.fill, tone)
    for i in mark or []:
        paint(series.points[i].format.fill, mark_tone)
    return ch


# ---------------------------------------------------------------------------------- slides

def repaint(prs):
    """Put our palette and fonts into the presentation's theme, so every theme colour the kit uses lands right."""
    part = prs.slide_masters[0].part.part_related_by(RT.THEME)
    xml = part.blob.decode("utf-8")
    scheme = ("<a:clrScheme name=\"Dhaga\">"
              f'<a:dk1><a:srgbClr val="{HEX["ink"]}"/></a:dk1><a:lt1><a:srgbClr val="{HEX["paper"]}"/></a:lt1>'
              f'<a:dk2><a:srgbClr val="{HEX["soft"]}"/></a:dk2><a:lt2><a:srgbClr val="{HEX["tan"]}"/></a:lt2>'
              f'<a:accent1><a:srgbClr val="{HEX["rust"]}"/></a:accent1><a:accent2><a:srgbClr val="{HEX["brown"]}"/></a:accent2>'
              f'<a:accent3><a:srgbClr val="{HEX["leaf"]}"/></a:accent3><a:accent4><a:srgbClr val="{HEX["gold"]}"/></a:accent4>'
              f'<a:accent5><a:srgbClr val="{HEX["sand"]}"/></a:accent5><a:accent6><a:srgbClr val="{HEX["line"]}"/></a:accent6>'
              f'<a:hlink><a:srgbClr val="{HEX["rust"]}"/></a:hlink><a:folHlink><a:srgbClr val="{HEX["brown"]}"/></a:folHlink>'
              "</a:clrScheme>")
    xml = re.sub(r"<a:clrScheme.*?</a:clrScheme>", scheme, xml, count=1, flags=re.S)
    xml = xml.replace('<a:majorFont><a:latin typeface="Calibri"/>', '<a:majorFont><a:latin typeface="Cambria"/>', 1)
    part._blob = xml.encode("utf-8")


class Deck:
    """Slides drawn on the organisers' own template, which comes as a PDF: each page is the background."""

    def __init__(self, prs, cover: Path, body: Path):
        self.prs, self.n = prs, 0
        self.blank = prs.slide_layouts[6]
        self.cover, self.body = str(cover), str(body)
        prs.slide_width, prs.slide_height = E(20), E(11.25)
        repaint(prs)

    def slide(self, title=None, tagline="", say=""):
        """The template keeps the top 1.85 in for its own logos and rule, so a slide's title goes in that band."""
        self.n += 1
        WHERE[0] = self.n
        s = self.prs.slides.add_slide(self.blank)
        s.shapes.add_picture(self.cover if title is None else self.body, 0, 0, self.prs.slide_width, self.prs.slide_height)
        if title:
            shape(s, S.OVAL, 4.42, 0.82, 0.56, 0.56, "rust")
            text(s, 4.42, 0.82, 0.56, 0.56, f"{self.n:02d}", size=14, bold=True, colour="paper", align="c", anchor="m")
            text(s, 5.16, 0.55, 4.5, 1.1, title.upper(), size=23, bold=True, colour="paper", track=90, anchor="m")
            text(s, 10.95, 0.55, 5.5, 1.1, tagline, size=13.5, italic=True, colour="line", align="r", anchor="m")
        s.notes_slide.notes_text_frame.text = say
        return s
