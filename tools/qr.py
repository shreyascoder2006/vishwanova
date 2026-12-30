"""Draw the four QR codes the deck prints, in the deck's own colours.

    python tools/qr.py

Each one is written to docs/shots/qr-*.png and read from there by tools/deck.py. The codes are
plain URLs, so a phone camera opens them with nothing in between.
"""
from __future__ import annotations

from pathlib import Path

import qrcode
from qrcode.constants import ERROR_CORRECT_M

INK, PAPER = "#1D1A3C", "#FAF9FE"          # the deck's palette, so the codes sit on its cards
OUT = Path("docs/shots")
CODES = {
    "qr-live": "https://dhaga-flame.vercel.app/",
    "qr-video": "https://shreyascoder2006.github.io/vishwanova/Dhaga_Demo_TeamOutliers.mp4",
    "qr-report": "https://github.com/shreyascoder2006/vishwanova/blob/main/docs/Dhaga_Project_Report_TeamOutliers.pdf",
    "qr-repo": "https://github.com/shreyascoder2006/vishwanova",
}

for name, url in CODES.items():
    q = qrcode.QRCode(error_correction=ERROR_CORRECT_M, box_size=16, border=4)
    q.add_data(url)
    q.make(fit=True)
    im = q.make_image(fill_color=INK, back_color=PAPER).convert("RGB")
    im.save(OUT / f"{name}.png", optimize=True)
    print(f"{name:10} v{q.version}  {im.width}px  {url}")
